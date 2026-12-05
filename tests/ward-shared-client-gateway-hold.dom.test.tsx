import { describe, expect, it } from "vitest";
import { SharedWorkspaceClient, type SharedSnapshot } from "../src/components/ward-management/ward-shared-client";
import type { WardFlowEvent } from "../src/components/ward-management/ward-flow-events";
import { seedWardFlowStateAt } from "../src/components/ward-management/ward-flow-reducer";

const state = JSON.parse(JSON.stringify(seedWardFlowStateAt(0))) as SharedSnapshot["payload"]["state"];
const snapshot = (revision: number): SharedSnapshot => ({
  dataMode: "prototype",
  revision,
  now: 642,
  payload: { version: 1, state, dayZero: "2026-10-07T00:00:00Z", startedAt: "2026-10-07T10:00:00Z" },
});
const event = { type: "REQUEST_CAPACITY_REFRESH", role: "coordinator", now: 642, unitId: "ward-test" } as WardFlowEvent;

/** R15 (30 Nov 2026 audit): a gateway fault during a release holds queued saves; the server's own 5xx still cancels. */
async function run(failure: () => Response) {
  let failing = true;
  let revision = 1;
  const sent: string[] = [];
  const client = new SharedWorkspaceClient({
    baseUrl: "https://example.test",
    token: async () => "test",
    changed: () => undefined,
    commandId: (() => {
      let n = 0;
      return () => `gw-${++n}`;
    })(),
    fetch: async (_url, options) => {
      if (!options?.body) return Response.json({ snapshot: snapshot(revision) });
      const body = JSON.parse(String(options.body));
      sent.push(body.commandId);
      if (failing) return failure();
      revision += 1;
      return Response.json({ outcome: "accepted", commandRevision: revision, snapshot: snapshot(revision) });
    },
  });
  await client.refresh();
  const first = client.dispatch(event);
  const second = client.dispatch(event);
  const firstDone = await first;
  const secondDone = await second;
  return {
    client,
    sent,
    firstDone,
    secondDone,
    recover: async () => {
      failing = false;
      await client.refresh();
    },
  };
}

describe("R15: a gateway fault during a release holds queued saves", () => {
  for (const status of [502, 503, 504]) {
    it(`holds and resends the queued save after a gateway ${status} with a web page body`, async () => {
      const t = await run(() => new Response("<html>Bad gateway</html>", { status }));
      expect(t.firstDone.status).toBe("failed");
      expect(t.secondDone.status).toBe("failed");
      await t.recover();
      expect((await t.secondDone.confirmation)?.status).toBe("accepted");
      expect(t.sent).toContain("gw-2");
      t.client.dispose();
    });
  }

  it("holds a queued save behind a JSON gateway 502 too", async () => {
    const t = await run(() =>
      Response.json({ status: "error", message: "Application failed to respond" }, { status: 502 }),
    );
    await t.recover();
    expect((await t.secondDone.confirmation)?.status).toBe("accepted");
    t.client.dispose();
  });

  it("still cancels the queued save when the server itself answers 500 with its own JSON", async () => {
    const t = await run(() => Response.json({ error: "Internal error" }, { status: 500 }));
    expect(t.secondDone.status).toBe("cancelled");
    await t.recover();
    expect(t.sent).not.toContain("gw-2");
    t.client.dispose();
  });
});
