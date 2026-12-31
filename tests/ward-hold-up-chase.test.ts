import { describe, expect, it } from "vitest";

import { validSharedCommand } from "../backend/ward-flow/command-schemas";
import type { Admission } from "@/components/ward-management/ward-admissions";
import { MINUTES_PER_DAY } from "@/components/ward-management/ward-clock";
import { delayChaseText, holdUpChaseOf } from "@/components/ward-management/ward-delayed-discharge";
import type { WardFlowEvent } from "@/components/ward-management/ward-flow-events";
import { seedWardFlowState, wardFlowReducer, type WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { isValidStoredWardFlowState } from "@/components/ward-management/ward-flow-storage-validation";

/** FR-18 (D-708): a hold-up can carry who chases it (a listed role) and the day to chase it by. */
const DAY = MINUTES_PER_DAY;
const NOW = 10 * 60;
type ChaseEvent = Extract<WardFlowEvent, { type: "SET_HOLD_UP_CHASE" }>;

function heldUp(patch: Partial<Admission> = {}) {
  const seeded = seedWardFlowState();
  // No bed release, so the hold-up is on the stay itself.
  const stay = seeded.admissions.find(
    (row) => row.state === "occupied" && !seeded.bedReleases.some((release) => release.admissionId === row.id),
  )!;
  const state: WardFlowState = {
    ...seeded,
    admissions: seeded.admissions.map((row) =>
      row.id === stay.id
        ? {
            ...row,
            blockReason: "Awaiting accommodation",
            dischargeBarrier: null,
            clinicallyReadySince: null,
            delayedDischargeReason: null,
            delayedDischargeOwner: null,
            delayedDischargeChaseBy: null,
            ...patch,
          }
        : row,
    ),
  };
  const stayOf = (from: WardFlowState) => from.admissions.find((row) => row.id === stay.id)!;
  const base = { role: "ward", now: NOW, admissionId: stay.id, actingUnitId: stay.unitId } as const;
  const set = (from: WardFlowState, over: Partial<ChaseEvent> = {}) =>
    wardFlowReducer(from, { type: "SET_HOLD_UP_CHASE", ...base, owner: "social_work", chaseBy: DAY, ...over });
  return { state, stayOf, base, set };
}

describe("who chases a hold-up, and by when", () => {
  it("is recorded on the hold-up, stores safely and reads as one line", () => {
    const { state, stayOf, set } = heldUp();
    expect(holdUpChaseOf(stayOf(state), NOW)).toBeNull();
    const next = set(state);
    const chase = holdUpChaseOf(stayOf(next), NOW)!;
    expect(chase).toEqual({ owner: "social_work", chaseBy: DAY, chaseOverdue: false });
    expect(delayChaseText(chase, null)).toBe("Social work");
    expect(holdUpChaseOf(stayOf(next), 3 * DAY)?.chaseOverdue).toBe(true);
    expect(isValidStoredWardFlowState(JSON.parse(JSON.stringify(next)))).toBe(true);
  });

  it("takes either one alone, and clears either one", () => {
    const { state, stayOf, set } = heldUp();
    expect(holdUpChaseOf(stayOf(set(state, { chaseBy: null })), NOW)).toEqual({ owner: "social_work" });
    const cleared = set(set(state), { owner: null, chaseBy: null });
    expect(holdUpChaseOf(stayOf(cleared), NOW)).toBeNull();
  });

  it.each([
    ["a typed owner", { owner: "Somebody typed" as never }],
    ["a day already gone", { chaseBy: -DAY }],
    ["another ward", { actingUnitId: "another-ward" }],
    ["an ED role", { role: "ed" as const }],
  ])("refuses %s", (_name, over) => {
    const { state, stayOf, set } = heldUp();
    const next = set(state, over);
    expect(stayOf(next)).toEqual(stayOf(state));
    expect(next.rejections.length).toBeGreaterThan(state.rejections.length);
  });

  it("is refused when nothing is recorded holding them up", () => {
    const { state, stayOf, set } = heldUp({ blockReason: null });
    expect(stayOf(set(state))).toEqual(stayOf(state));
  });

  it("goes when the hold-up is cleared, and Undo brings both back", () => {
    const { state, stayOf, base, set } = heldUp();
    const chased = set(state);
    const cleared = wardFlowReducer(chased, { type: "CLEAR_STAY_DISCHARGE_BLOCKER", ...base });
    expect(stayOf(cleared)).toMatchObject({ blockReason: null, delayedDischargeOwner: null });
    const undone = wardFlowReducer(cleared, { type: "UNDO_BED_STEP", ...base, stayStep: "hold-up" });
    expect(stayOf(undone)).toEqual(stayOf(chased));
  });

  it("stays while a long-stay reason still stands, and is put back by its own Undo", () => {
    const { state, stayOf, base, set } = heldUp({ dischargeBarrier: "NDIS" });
    const chased = set(state);
    const cleared = wardFlowReducer(chased, { type: "CLEAR_STAY_DISCHARGE_BLOCKER", ...base });
    expect(holdUpChaseOf(stayOf(cleared), NOW)?.owner).toBe("social_work");
    const undone = wardFlowReducer(chased, { type: "UNDO_BED_STEP", ...base, stayStep: "hold-up" });
    expect(holdUpChaseOf(stayOf(undone), NOW)).toBeNull();
  });

  it("passes the shared command schema, and a malformed one does not", () => {
    const command = { type: "SET_HOLD_UP_CHASE", role: "ward", admissionId: "AD-01", actingUnitId: "unit-1" };
    expect(validSharedCommand({ ...command, owner: "ward", chaseBy: null })).toBe(true);
    expect(validSharedCommand({ ...command, owner: "ward", chaseBy: "tomorrow" })).toBe(false);
  });

  it("records a chase with its time, drops it for a new owner, and Undo takes it back (FE-06)", () => {
    const { state, stayOf, base, set } = heldUp();
    const chase = (from: WardFlowState, over: Partial<typeof base> | { role: "ed" | "bed_manager" } = {}) =>
      wardFlowReducer(from, { type: "RECORD_HOLD_UP_CHASED", ...base, ...over });
    const owned = set(state);
    const chased = chase(owned, { role: "bed_manager" });
    expect(stayOf(chased).delayedDischargeChasedAt).toBe(NOW);
    expect(delayChaseText(holdUpChaseOf(stayOf(chased), NOW)!, null)).toMatch(/^Social work · chased /);
    expect(isValidStoredWardFlowState(JSON.parse(JSON.stringify(chased)))).toBe(true);
    expect(stayOf(set(chased)).delayedDischargeChasedAt).toBe(NOW);
    expect(stayOf(set(chased, { owner: "ward" })).delayedDischargeChasedAt).toBeNull();
    const cleared = wardFlowReducer(chased, { type: "CLEAR_STAY_DISCHARGE_BLOCKER", ...base });
    expect(stayOf(cleared).delayedDischargeChasedAt).toBeNull();
    const undo = { type: "UNDO_BED_STEP", ...base, role: "bed_manager", stayStep: "hold-up-chased" } as const;
    const undone = wardFlowReducer(chased, undo);
    expect(stayOf(undone)).toEqual(stayOf(owned));
    for (const refused of [chase(state, { role: "ed" }), chase(state, { actingUnitId: "another-ward" })])
      expect(stayOf(refused)).toEqual(stayOf(state));
    expect(validSharedCommand({ ...base, type: "RECORD_HOLD_UP_CHASED" })).toBe(true);
  });
});
