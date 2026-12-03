import { afterEach, describe, expect, it } from "vitest";
import { SharedWorkspaceClient, type SharedSnapshot } from "../src/components/ward-management/ward-shared-client";
import {
  markOwnSave,
  pinToBoard,
  type QueuedCommand,
  type SheetSeen,
} from "../src/components/ward-management/ward-shared-pending-command";
import type { WardFlowEvent } from "../src/components/ward-management/ward-flow-events";
import { seedWardFlowStateAt } from "../src/components/ward-management/ward-flow-reducer";
import { popSheet, pushSheet } from "../src/components/wf/sheet-focus";

const state = JSON.parse(JSON.stringify(seedWardFlowStateAt(0))) as SharedSnapshot["payload"]["state"];
const snapshot = (revision: number): SharedSnapshot => ({
  dataMode: "prototype",
  revision,
  now: 642,
  payload: { version: 1, state, dayZero: "2026-10-07T00:00:00Z", startedAt: "2026-10-07T10:00:00Z" },
});
const event = { type: "REQUEST_CAPACITY_REFRESH", role: "coordinator", now: 642, unitId: "ward-test" } as WardFlowEvent;
const record = "0123456789abcdef";

const opened: string[] = [];
afterEach(() => {
  for (const id of opened.splice(0).reverse()) popSheet(id);
});
function openPopup(id: string) {
  opened.push(id);
  pushSheet(id);
}

describe("H2: offline board-pinned queue avoids self-conflict while keeping live popups isolated", () => {
  it("drains multiple offline-held commands across an unrelated foreign save without 409 self-conflict (R -> R+1 foreign -> R+2 cmd1 -> R+3 cmd2 -> R+4 cmd3)", async () => {
    const sent: { commandId: string; expectedRevision: number; seen?: Record<string, number> }[] = [];
    let online = true;
    let boardRevision = 1;
    let recordRevision = 1;
    let nextCmd = 0;

    const client = new SharedWorkspaceClient({
      baseUrl: "https://example.test",
      token: async () => "test",
      changed: () => undefined,
      commandId: () => `cmd-${++nextCmd}`,
      fetch: async (_url, options) => {
        if (!online) throw new TypeError("Failed to fetch");
        if (!options?.body) return Response.json({ snapshot: snapshot(boardRevision) });
        const body = JSON.parse(String(options.body));
        sent.push({ commandId: body.commandId, expectedRevision: body.expectedRevision, seen: body.seen });
        const checkedFrom = Math.max(
          body.expectedRevision,
          Math.min(body.seen?.[record] ?? body.expectedRevision, boardRevision),
        );
        if (recordRevision > checkedFrom) {
          return Response.json(
            {
              outcome: "stale",
              code: "stale",
              recordType: "movement",
              commandRevision: boardRevision,
              snapshot: snapshot(boardRevision),
              error: "stale",
            },
            { status: 409 },
          );
        }
        boardRevision += 1;
        recordRevision = boardRevision;
        return Response.json({
          outcome: "accepted",
          commandRevision: boardRevision,
          covered: [record],
          ...(body.reply === "revision" ? {} : { snapshot: snapshot(boardRevision) }),
        });
      },
    });

    await client.refresh();

    // Go offline: cmd-1 fails in flight (entering offlineHold), cmd-2 & cmd-3 are enqueued offline
    // (hitting pinToBoard via enqueue's offlineHold branch on separate calls!).
    online = false;
    const p1 = client.dispatch(event);
    const r1Offline = await p1;
    expect(r1Offline.status).toBe("failed");

    const p2 = client.dispatch(event);
    const p3 = client.dispatch(event);

    // Another desk saves an unrelated record while we are offline (R=1 -> R+1=2).
    boardRevision = 2;

    // Reconnect: refresh reads board at R=2 and drains cmd-1 (2->3), cmd-2 (3->4), cmd-3 (4->5).
    online = true;
    await client.refresh();
    const [o2, o3] = await Promise.all([p2, p3]);
    expect(o2.status).toBe("accepted");
    expect(o3.status).toBe("accepted");

    expect(sent).toEqual([
      { commandId: "cmd-1", expectedRevision: 1, seen: undefined },
      { commandId: "cmd-2", expectedRevision: 1, seen: { [record]: 3 } },
      { commandId: "cmd-3", expectedRevision: 1, seen: { [record]: 4 } },
    ]);
    client.dispose();
  });

  it("drains same-batch holdQueued commands across an unrelated foreign save without 409 self-conflict", async () => {
    const sent: { commandId: string; expectedRevision: number; seen?: Record<string, number> }[] = [];
    let releaseFirst!: () => void;
    const firstInFlight = new Promise<void>((resolve) => (releaseFirst = resolve));
    let failFirst = true;
    let boardRevision = 1;
    let recordRevision = 1;
    let nextCmd = 0;

    const client = new SharedWorkspaceClient({
      baseUrl: "https://example.test",
      token: async () => "test",
      changed: () => undefined,
      commandId: () => `batch-${++nextCmd}`,
      fetch: async (_url, options) => {
        if (!options?.body) return Response.json({ snapshot: snapshot(boardRevision) });
        const body = JSON.parse(String(options.body));
        if (failFirst) {
          await firstInFlight;
          failFirst = false;
          throw new TypeError("Network dropped");
        }
        sent.push({ commandId: body.commandId, expectedRevision: body.expectedRevision, seen: body.seen });
        const checkedFrom = Math.max(
          body.expectedRevision,
          Math.min(body.seen?.[record] ?? body.expectedRevision, boardRevision),
        );
        if (recordRevision > checkedFrom) {
          return Response.json(
            {
              outcome: "stale",
              code: "stale",
              recordType: "movement",
              commandRevision: boardRevision,
              snapshot: snapshot(boardRevision),
              error: "stale",
            },
            { status: 409 },
          );
        }
        boardRevision += 1;
        recordRevision = boardRevision;
        return Response.json({
          outcome: "accepted",
          commandRevision: boardRevision,
          covered: [record],
          ...(body.reply === "revision" ? {} : { snapshot: snapshot(boardRevision) }),
        });
      },
    });

    await client.refresh();

    // Queue three commands together before network drops: batch-1 is pending (pendingSheets=undefined),
    // batch-2 and batch-3 are pinned together in holdQueued().
    const p1 = client.dispatch(event);
    const p2 = client.dispatch(event);
    const p3 = client.dispatch(event);
    releaseFirst();
    expect((await p1).status).toBe("failed");
    expect((await p2).status).toBe("failed");
    expect((await p3).status).toBe("failed");

    // Unrelated foreign save moves board to R=2.
    boardRevision = 2;
    await client.refresh();
    // Wait for drain to settle all three confirmations.
    const c1 = await (await p1).confirmation;
    const c2 = await (await p2).confirmation;
    const c3 = await (await p3).confirmation;
    expect([c1?.status, c2?.status, c3?.status]).toEqual(["accepted", "accepted", "accepted"]);

    expect(sent).toEqual([
      { commandId: "batch-1", expectedRevision: 1, seen: undefined },
      { commandId: "batch-2", expectedRevision: 1, seen: { [record]: 3 } },
      { commandId: "batch-3", expectedRevision: 1, seen: { [record]: 4 } },
    ]);
    client.dispose();
  });

  it("keeps live open popups isolated from this.ownSeen so a concurrent foreign edit + board refresh is never silently overwritten", async () => {
    const sent: { commandId: string; expectedRevision: number; seen?: Record<string, number> }[] = [];
    let releaseBoardSave!: () => void;
    const boardSaveInFlight = new Promise<void>((resolve) => (releaseBoardSave = resolve));
    let boardRevision = 1;
    let recordRevision = 1;
    let nextCmd = 0;

    const client = new SharedWorkspaceClient({
      baseUrl: "https://example.test",
      token: async () => "test",
      changed: () => undefined,
      commandId: () => `iso-${++nextCmd}`,
      fetch: async (_url, options) => {
        if (!options?.body) return Response.json({ snapshot: snapshot(boardRevision) });
        const body = JSON.parse(String(options.body));
        sent.push({ commandId: body.commandId, expectedRevision: body.expectedRevision, seen: body.seen });
        if (body.commandId === "iso-1") {
          await boardSaveInFlight;
          // Another desk saved at R=3 while iso-1 was in flight, so iso-1 lands at R=4 (`to !== from + 1`),
          // populating `this.ownSeen = { [record]: 4 }` without advancing `stale-edit-popup` from R=2.
          boardRevision = 4;
          recordRevision = 4;
          return Response.json({
            outcome: "accepted",
            commandRevision: 4,
            covered: [record],
            snapshot: snapshot(4),
          });
        }
        const checkedFrom = Math.max(
          body.expectedRevision,
          Math.min(body.seen?.[record] ?? body.expectedRevision, boardRevision),
        );
        if (recordRevision > checkedFrom) {
          return Response.json(
            {
              outcome: "stale",
              code: "stale",
              recordType: "movement",
              commandRevision: boardRevision,
              snapshot: snapshot(boardRevision),
              error: "stale",
            },
            { status: 409 },
          );
        }
        boardRevision += 1;
        recordRevision = boardRevision;
        return Response.json({
          outcome: "accepted",
          commandRevision: boardRevision,
          covered: [record],
          snapshot: snapshot(boardRevision),
        });
      },
    });

    await client.refresh();

    // Another desk saves at R=2 and board refreshes to R=2.
    boardRevision = 2;
    recordRevision = 2;
    await client.refresh();

    // Start a board-level save (iso-1, no popup) at R=2, then open a real popup while iso-1 is in flight.
    const boardSave = client.dispatch(event);
    await Promise.resolve();
    openPopup("stale-edit-popup"); // pinned to R=2 (`boardPin` is undefined)
    releaseBoardSave();
    expect((await boardSave).status).toBe("accepted");

    // Now `this.ownSeen` holds `{ [record]: 4 }` while `stale-edit-popup` is still at R=2 (foreign save at R=3).
    // Submitting from `stale-edit-popup` MUST NOT inherit `this.ownSeen` (`seen` must stay undefined)
    // and MUST be refused with 409 rather than overwriting!
    const popupOutcome = await client.dispatch(event);
    expect(popupOutcome.status).toBe("refused");
    expect(sent).toEqual([
      { commandId: "iso-1", expectedRevision: 2, seen: undefined },
      { commandId: "iso-2", expectedRevision: 2, seen: undefined },
    ]);
    client.dispose();
  });

  it("never propagates covered tokens to real open popups or to older board pins from before a newer save's basis", () => {
    const sheetSeen = new WeakMap<object, SheetSeen>();
    const livePopup = {};
    sheetSeen.set(livePopup, { revision: 1, records: new Map() });

    const oldQueue: QueuedCommand[] = [{ event, commandId: "old", confirmed: false, worldEpoch: 0 }];
    pinToBoard(oldQueue, sheetSeen, 1, true);
    const sameBasisQueue: QueuedCommand[] = [{ event, commandId: "same", confirmed: false, worldEpoch: 0 }];
    pinToBoard(sameBasisQueue, sheetSeen, 2, true);

    const tracked = () => new Set<object>([livePopup, ...oldQueue[0]!.sheets!, ...sameBasisQueue[0]!.sheets!]);

    // A save based on R=2 (after seeing a foreign edit at R=2) lands at R=4 covering `record`.
    markOwnSave(sheetSeen, tracked, 2, 4, undefined, [record]);

    // Live popup (not in sheets, not a boardPin) must stay untouched.
    expect(sheetSeen.get(livePopup)!.records.size).toBe(0);
    // Older board pin (revision 1 < from 2) must NOT receive `record => 4`, preserving foreign-edit 409.
    expect(sheetSeen.get(oldQueue[0]!.sheets![0]!)!.records.size).toBe(0);
    // Same-basis board pin (revision 2 === from 2) DOES receive `record => 4`.
    expect(sheetSeen.get(sameBasisQueue[0]!.sheets![0]!)!.records.get(record)).toBe(4);
  });
});
