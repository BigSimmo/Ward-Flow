import { describe, expect, it } from "vitest";

import { AFTER_EXAMINATION_LABEL } from "@/components/ward-management/ward-after-examination";
import { examinationRevokedWhileBedHeld } from "@/components/ward-management/ward-derivations";
import type { WardFlowEvent } from "@/components/ward-management/ward-flow-events";
import { seedWardFlowState, wardFlowReducer, type WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { isValidStoredWardFlowState } from "@/components/ward-management/ward-flow-storage-validation";
import { EXAMINATION_OUTCOME_LABEL } from "@/components/ward-management/ward-legal-forms";
import { NOW_ANCHOR as NOW } from "@/components/ward-management/ward-sites";
import { edStanding } from "@/components/ward-management/ward-still-listed";
import { validSharedCommand } from "../backend/ward-flow/command-schemas";

/**
 * Josh, 26 Dec 2026, replacing D-170 item 3: "No treatment order made" with no bed held keeps the bed
 * search open until staff record "Going ahead as voluntary" or "Not going ahead". Only the second
 * ends it and tells the ward. Synthetic data only.
 */
const seed = seedWardFlowState();
const WARD = "rph-adult-secure";
const target =
  seed.movements.find(
    (row) =>
      !row.closure && row.stage === "placement_requested" && row.originEdId && !row.examination && !row.referralId,
  ) ?? seed.movements.find((row) => !row.closure && row.stage === "placement_requested" && row.originEdId)!;
const id = target.id;

function send(state: WardFlowState, event: Record<string, unknown>): WardFlowState {
  return wardFlowReducer(state, { now: NOW, movementId: id, role: "ed", ...event } as unknown as WardFlowEvent);
}
const one = (state: WardFlowState) => state.movements.find((row) => row.id === id)!;
const examined = (state: WardFlowState) => send(state, { type: "RECORD_EXAMINATION", outcome: "revoked" });
const decide = (state: WardFlowState, decision: string, extra = {}) =>
  send(state, { type: "RECORD_AFTER_EXAMINATION", decision, ...extra });
/** The same journey accepted in principle at a ward, with or without its bed pulled. */
function accepted(pulled: boolean): WardFlowState {
  const patch = pulled
    ? { stage: "pulled" as const, acceptedUnitId: WARD, referredUnitIds: [] }
    : { stage: "accepted_awaiting_bed" as const, acceptedUnitId: WARD, referredUnitIds: [] };
  return { ...seed, movements: seed.movements.map((row) => (row.id === id ? { ...row, ...patch } : row)) };
}

describe("after No treatment order made", () => {
  it("uses the ruled words", () => {
    expect(EXAMINATION_OUTCOME_LABEL.revoked).toBe("No treatment order made");
    expect(Object.values(AFTER_EXAMINATION_LABEL)).toEqual(["Going ahead as voluntary", "Not going ahead"]);
  });

  it("keeps the search open and tells no ward the patient is not coming", () => {
    const before = accepted(false);
    const after = examined(before);
    expect(after.rejections).toEqual(before.rejections);
    expect(one(after).closure).toBeUndefined();
    expect(one(after)).toMatchObject({ stage: "accepted_awaiting_bed", acceptedUnitId: WARD });
    expect(after.notices).toHaveLength(before.notices.length);
    expect(edStanding(one(after))).toBeUndefined();
  });

  it("going ahead as voluntary keeps it open, changes no form or status, and survives a save", () => {
    const state = examined(accepted(false));
    const after = decide(state, "going_ahead_voluntary");
    expect(after.rejections).toEqual(state.rejections);
    expect(one(after).closure).toBeUndefined();
    expect(one(after).legalStatus).toBe(target.legalStatus);
    expect(one(after).legalForm).toEqual(target.legalForm);
    expect(one(after).examination?.afterwards).toEqual({ decision: "going_ahead_voluntary", at: NOW, by: "ed" });
    expect(after.notices).toHaveLength(state.notices.length);
    expect(isValidStoredWardFlowState(JSON.parse(JSON.stringify(after)) as WardFlowState)).toBe(true);
  });

  it("not going ahead ends it, tells the accepting ward, and keeps the person on the ED board", () => {
    const state = examined(accepted(false));
    const after = decide(state, "not_going_ahead");
    expect(one(after).closure).toBeDefined();
    expect(after.notices.slice(state.notices.length).map((notice) => notice.sentence)).toEqual([
      `The examination for ${id} made no treatment order. The patient is not coming.`,
    ]);
    expect(edStanding(one(after))).toBe("no_order");
  });

  it("Undo puts the open search back", () => {
    const state = examined(accepted(false));
    const after = send(decide(state, "not_going_ahead"), { type: "UNDO_ED_STEP" });
    expect(one(after).closure).toBeUndefined();
    expect(one(after).examination).toEqual(one(state).examination);
  });

  it("a held bed stays held, is released only by a person, and going ahead lifts the hold", () => {
    const state = examined(accepted(true));
    expect(examinationRevokedWhileBedHeld(one(state))).toBe(true);
    const refused = decide(state, "not_going_ahead");
    expect(refused.rejections.at(-1)?.reason).toBe("A bed is still pulled. Release the bed to end this search.");
    expect(one(refused)).toEqual(one(state));
    const going = decide(state, "going_ahead_voluntary");
    expect(examinationRevokedWhileBedHeld(one(going))).toBe(false);
    expect(one(going).stage).toBe("pulled");
    expect(going.units).toEqual(state.units);
  });

  it("refuses a choice not on the list, another outcome, and a ward", () => {
    const state = examined(accepted(false));
    const refusals = (next: WardFlowState) => next.rejections.length;
    expect(refusals(decide(state, "maybe"))).toBe(refusals(state) + 1);
    expect(refusals(decide(accepted(false), "not_going_ahead"))).toBe(seed.rejections.length + 1);
    expect(refusals(decide(state, "not_going_ahead", { role: "ward" }))).toBe(refusals(state) + 1);
  });

  it("is a command the shared server accepts", () => {
    const command = { type: "RECORD_AFTER_EXAMINATION", role: "ed", movementId: id, decision: "not_going_ahead" };
    expect(validSharedCommand(command)).toBe(true);
    expect(validSharedCommand({ ...command, role: "ward" })).toBe(false);
  });
});
