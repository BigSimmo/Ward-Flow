// Item 27 (18 Dec 2026): a D-421 stay step shows on its row at once while the shared save goes, its
// bed tile says it is waiting to save, and the row goes back to the board if the save fails.
// Accept, decline and collect are never shown early. Synthetic board; fetch is faked.
import { describe, expect, it, vi } from "vitest";
import {
  SharedWorkspaceClient,
  type SharedSnapshot,
  type SharedView,
} from "../src/components/ward-management/ward-shared-client";
import type { WardFlowEvent } from "../src/components/ward-management/ward-flow-events";
import { seedWardFlowStateAt, wardFlowReducer } from "../src/components/ward-management/ward-flow-reducer";
import {
  applyOptimisticSteps,
  OPTIMISTIC_STEP_TYPES,
  optimisticStepEvents,
} from "../src/components/ward-management/ward-optimistic-steps";
import { waitingBedKeys } from "../src/components/ward-management/ward-shared-pending-command";

const state = JSON.parse(JSON.stringify(seedWardFlowStateAt(0))) as SharedSnapshot["payload"]["state"];
const stay = state.admissions.find((entry) => entry.state === "occupied" && typeof entry.bedNumber === "number")!;
const bedKey = `${stay.unitId}:${stay.bedNumber}`;
const snapshot = (revision: number): SharedSnapshot => ({
  dataMode: "prototype",
  revision,
  now: 642,
  payload: { version: 1, state, dayZero: "2026-10-07T00:00:00Z", startedAt: "2026-10-07T10:00:00Z" },
});
const dateStep = {
  type: "UPDATE_EXPECTED_DISCHARGE",
  role: "ward",
  now: 642,
  admissionId: stay.id,
  actingUnitId: stay.unitId,
  expectedDischargeAt: 642 + 24 * 60,
} as WardFlowEvent;

function setup(answer: () => Response) {
  let view: SharedView | undefined;
  let release: (() => void) | undefined;
  const client = new SharedWorkspaceClient({
    baseUrl: "https://example.test",
    token: async () => "synthetic-token",
    manageDrafts: false,
    changed: (next) => {
      view = next;
    },
    fetch: async (_url, options) => {
      if (!options?.body) return Response.json({ snapshot: snapshot(1), accessUntil: Date.now() + 3_600_000 });
      await new Promise<void>((resolve) => (release = resolve));
      return answer();
    },
  });
  return {
    client,
    view: () => view,
    release: async () => {
      await vi.waitFor(() => expect(release).toBeDefined());
      release!();
    },
  };
}

describe("item 27: early rows for D-421 stay steps", () => {
  it("shows the date change at once with its bed waiting to save, then drops it when the save fails", async () => {
    const { client, view, release } = setup(() => Response.json({ error: "Synthetic server fault" }, { status: 500 }));
    await client.refresh();
    const outcome = client.dispatch(dateStep);
    await vi.waitFor(() => expect(view()?.optimisticEvents?.length).toBe(1));
    expect(view()?.optimisticEvents).toEqual([dateStep]);
    expect(view()?.waitingBeds).toContain(bedKey);
    const shown = applyOptimisticSteps(state, view()!.optimisticEvents!, wardFlowReducer);
    expect(shown.admissions.find((entry) => entry.id === stay.id)?.expectedDischargeAt).toBe(642 + 24 * 60);
    expect(shown.rejections).toEqual(state.rejections);
    await release();
    expect((await outcome).status).toBe("failed");
    // The row goes back to the board; the save still waits on the shared Retry.
    expect(view()?.optimisticEvents).toEqual([]);
  });

  it("drops the early row once the accepted board arrives", async () => {
    const { client, view, release } = setup(() => Response.json({ snapshot: snapshot(2) }));
    await client.refresh();
    const outcome = client.dispatch(dateStep);
    await vi.waitFor(() => expect(view()?.optimisticEvents?.length).toBe(1));
    expect(view()?.optimisticEvents).toHaveLength(1);
    await release();
    expect((await outcome).status).toBe("accepted");
    expect(view()?.optimisticEvents).toEqual([]);
  });

  it("never shows accept, decline or collect early", () => {
    for (const type of [
      "ACCEPT_IN_PRINCIPLE",
      "DECLINE",
      "TRANSPORT_ACCEPTED",
      "PATIENT_COLLECTED",
      "MARK_TRANSPORT_COLLECTED",
    ])
      expect(OPTIMISTIC_STEP_TYPES.has(type)).toBe(false);
    const decline = { ...dateStep, type: "DECLINE" } as unknown as WardFlowEvent;
    expect(optimisticStepEvents([{ event: decline, commandId: "c-1" }], new Set(), snapshot(1))).toEqual([]);
  });

  it("leaves out a failed save and a step with no bed tile to say it is saving", () => {
    const board = snapshot(1);
    expect(optimisticStepEvents([{ event: dateStep, commandId: "c-1" }], new Set(["c-1"]), board)).toEqual([]);
    const noStay = { ...dateStep, admissionId: "adm-synthetic-none" } as WardFlowEvent;
    expect(optimisticStepEvents([{ event: noStay, commandId: "c-2" }], new Set(), board)).toEqual([]);
    expect(optimisticStepEvents([null, { event: dateStep, commandId: "c-3" }], new Set(), board)).toEqual([dateStep]);
  });

  it("skips a step the engine would refuse, so no early refusal shows", () => {
    const refusing = (current: typeof state) => ({
      ...current,
      rejections: [
        ...current.rejections,
        { id: "r", reason: "synthetic refusal" } as (typeof state.rejections)[number],
      ],
    });
    expect(applyOptimisticSteps(state, [dateStep], refusing)).toBe(state);
    const throwing = () => {
      throw new Error("synthetic");
    };
    expect(applyOptimisticSteps(state, [dateStep], throwing)).toBe(state);
  });

  it("marks the bed of a waiting leave start (D-151)", () => {
    const leave = {
      type: "RECORD_LEAVE_BED",
      role: "ward",
      now: 642,
      unitId: stay.unitId,
      actingUnitId: stay.unitId,
      admissionId: stay.id,
      expectedReturn: 700,
    } as WardFlowEvent;
    expect(waitingBedKeys([{ event: leave }], snapshot(1))).toEqual([bedKey]);
  });
});
