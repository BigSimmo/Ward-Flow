import { describe, expect, it } from "vitest";

import {
  ED_OUTCOME_LABELS,
  ED_OUTCOMES,
  type EdOutcome,
} from "../src/components/ward-management/ward-model-movement-parts";
import { waitingSplit } from "../src/components/ward-management/ward-shared-figures";
import {
  seedWardFlowState,
  wardFlowReducer,
  type WardFlowState,
} from "../src/components/ward-management/ward-flow-reducer";
import { NOW_ANCHOR } from "../src/components/ward-management/ward-sites";

/*
 * Q3 (D-330): an ED bed request can also end as admitted to a medical bed, transferred to another
 * hospital, left before being seen, or died. Each frees the bed and transport as discharge does, and
 * only "for discharge" keeps the legal-form gate. Seeded journeys as in `ward-ed-outcomes.test.ts`.
 */
const OTHER: readonly EdOutcome[] = ["medical_admission", "transferred_other_hospital", "left_before_seen", "died"];

function record(state: WardFlowState, movementId: string, outcome: EdOutcome, now = NOW_ANCHOR + 10) {
  return wardFlowReducer(state, { type: "RECORD_ED_OUTCOME", role: "ed", now, movementId, outcome });
}

describe("Q3: the six ED endings", () => {
  it("lists the six labels in the screen's order", () => {
    expect(ED_OUTCOMES.map((outcome) => ED_OUTCOME_LABELS[outcome])).toEqual([
      "For discharge",
      "For community follow-up",
      "Admitted to a medical bed",
      "Transferred to another hospital",
      "Left before being seen",
      "Died",
    ]);
  });

  it.each(OTHER)("%s releases a pulled bed once and closes with its label", (outcome) => {
    const before = seedWardFlowState();
    const unitBefore = before.units.find((u) => u.id === "bty-adult-secure")!;
    const after = record(before, "WF-004", outcome);
    expect(after.rejections).toEqual(before.rejections);
    expect(after.units.find((u) => u.id === "bty-adult-secure")!.allocatable.value).toBe(
      unitBefore.allocatable.value + 1,
    );
    const updated = after.movements.find((m) => m.id === "WF-004")!;
    expect(updated.edOutcome).toBe(outcome);
    expect(updated.admissionId).toBeUndefined();
    expect(updated.closure?.reason).toBe(ED_OUTCOME_LABELS[outcome]);
    // The row stays on the board until "Left the department", as discharge does.
    expect(updated.leftDepartmentAt).toBeUndefined();
  });

  it.each(OTHER)("%s tells the accepting ward and every ward with a live request", (outcome) => {
    const accepted = record(seedWardFlowState(), "WF-003", outcome);
    expect(
      accepted.notices.some((n) => n.kind === "referral_revoked_ward" && n.to.placeId === "rph-adult-secure"),
    ).toBe(true);
    const requested = record(seedWardFlowState(), "WF-002", outcome);
    expect(
      requested.notices.some((n) => n.kind === "ward_request_withdrawn" && n.to.placeId === "fsh-older-adult"),
    ).toBe(true);
  });

  it.each(OTHER)("%s cancels a booked, uncollected transport job and tells the officer", (outcome) => {
    let state = seedWardFlowState();
    state = {
      ...state,
      movements: state.movements.map((m) => (m.id === "WF-009" ? { ...m, gender: "Male" as const } : m)),
    };
    for (const event of [
      { type: "REFER_TO_UNITS", role: "coordinator", unitIds: ["rph-adult-secure"] },
      { type: "ACCEPT_IN_PRINCIPLE", role: "ward", unitId: "rph-adult-secure", actingUnitId: "rph-adult-secure" },
      { type: "PULL_PATIENT", role: "ward", unitId: "rph-adult-secure", actingUnitId: "rph-adult-secure" },
      {
        type: "BOOK_TRANSPORT",
        role: "ed",
        provider: "Ambulance service",
        escortRequired: true,
        cadNumber: "CAD-STUB-0001",
        transportLegalStatus: "voluntary",
        estimatedAt: 0,
      },
    ] as const) {
      state = wardFlowReducer(state, { ...event, now: NOW_ANCHOR, movementId: "WF-009" } as never);
    }
    expect(state.rejections).toEqual([]);
    const after = record(state, "WF-009", outcome);
    expect(after.rejections).toEqual([]);
    expect(after.movements.find((m) => m.id === "WF-009")!.transport?.cancelledAt).toBe(NOW_ANCHOR + 10);
    expect(after.notices.some((n) => n.kind === "transport_cancelled_officer")).toBe(true);
  });

  it.each(OTHER)("%s is not held by the legal-form gate (for discharge only)", (outcome) => {
    const before = seedWardFlowState();
    expect(before.movements.find((m) => m.id === "WF-001")!.legalForm?.code).toBe("1A");
    const after = record(before, "WF-001", outcome);
    expect(after.rejections).toEqual(before.rejections);
    expect(after.movements.find((m) => m.id === "WF-001")!.edOutcome).toBe(outcome);
  });

  it("counts another ending as an other ED ending, never as withdrawn or waiting", () => {
    const after = record(seedWardFlowState(), "WF-002", "died");
    const split = waitingSplit(after.movements.filter((m) => m.id === "WF-002"));
    expect(split.waiting).toBe(0);
    expect(split.notWaiting.other_ending).toBe(1);
    expect(split.notWaiting.withdrawn).toBe(0);
  });
});
