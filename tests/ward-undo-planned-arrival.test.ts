// Item 93 (18 Dec 2026, the D-421 pattern): a planned arrival recorded by mistake comes back from the
// standard Undo, exactly, and is refused once the ward, the new stay or its bed has changed since,
// including when the bed has been taken by someone else. Synthetic data only.
import { describe, expect, it } from "vitest";

import type { WardFlowEvent } from "@/components/ward-management/ward-flow-events";
import { seedWardFlowState, wardFlowReducer, type WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { isValidStoredWardFlowState } from "@/components/ward-management/ward-flow-storage-validation";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { WARD_CLOSURE_REASON_IDS } from "@/components/ward-management/capacity/ward-closure";
import { wardStaySeats } from "@/components/ward-management/ward/ward-bed-layout";
import { undoRecordSeqFor, undoStepSubjectId } from "@/components/ward-management/ward-undo";

const NOW = NOW_ANCHOR;
const SLICES = ["units", "admissions", "plannedAdmissions", "bedReleases", "movements", "patients"] as const;
const strip = (value: unknown): unknown =>
  JSON.parse(JSON.stringify(value ?? null, (key, item: unknown) => (key === "revision" ? undefined : item)));
const world = (state: WardFlowState) =>
  Object.fromEntries(SLICES.map((slice) => [slice, strip((state as Record<string, unknown>)[slice])]));

function arrival() {
  const state = seedWardFlowState();
  const booking = state.plannedAdmissions.find((planned) => planned.id === "PA-SEED-03")!;
  const convert: WardFlowEvent = {
    type: "CONVERT_PLANNED_ADMISSION",
    role: "ward",
    actingUnitId: booking.unitId,
    now: NOW,
    plannedAdmissionId: booking.id,
    unitId: booking.unitId,
  };
  const undo = (now: number, extra: Partial<Extract<WardFlowEvent, { type: "UNDO_RELEASE_STEP" }>> = {}) =>
    ({
      type: "UNDO_RELEASE_STEP",
      role: "ward",
      actingUnitId: booking.unitId,
      now,
      plannedAdmissionId: booking.id,
      ...extra,
    }) as WardFlowEvent;
  const arrived = wardFlowReducer(state, convert);
  expect(arrived.rejections).toEqual(state.rejections);
  const stayId = arrived.plannedAdmissions.find((planned) => planned.id === booking.id)!.admissionId!;
  const stay = arrived.admissions.find((admission) => admission.id === stayId)!;
  return { state, booking, convert, undo, arrived, stay };
}

describe("Undo for a planned arrival (item 93)", () => {
  it("takes the arrival back exactly: no stay, the bed free, the booking booked again", () => {
    const { state, convert, undo, arrived, booking } = arrival();
    expect(undoStepSubjectId(convert)).toBe(`planned:${booking.id}`);
    const recordSeq = undoRecordSeqFor(arrived.undoRecords, "UNDO_RELEASE_STEP", `planned:${booking.id}`);
    expect(recordSeq).toBeDefined();
    const undone = wardFlowReducer(arrived, undo(NOW + 1, { recordSeq }));
    expect(undone.rejections).toEqual(state.rejections);
    for (const slice of SLICES) expect(world(undone)[slice], `Undo restores ${slice}`).toEqual(world(state)[slice]);
    expect(undone.auditEvents.at(-1)).toMatchObject({ action: "UNDO_RELEASE_STEP", outcome: "accepted" });
    expect(isValidStoredWardFlowState(JSON.parse(JSON.stringify({ ...undone, rejections: [] })))).toBe(true);
    // A second Undo has nothing to take back; the booking can arrive again, as a new stay id.
    expect(wardFlowReducer(undone, undo(NOW + 2)).rejections.length).toBe(state.rejections.length + 1);
    const again = wardFlowReducer(undone, { ...convert, now: NOW + 3 });
    expect(again.rejections).toEqual(state.rejections);
    const newStay = again.plannedAdmissions.find((planned) => planned.id === booking.id)!.admissionId;
    expect(newStay).not.toBe(arrived.plannedAdmissions.find((planned) => planned.id === booking.id)!.admissionId);
  });

  it("is refused when the bed has since been taken by someone else", () => {
    const { state, undo, arrived, stay } = arrival();
    expect(stay.bedNumber).toBeDefined();
    const unit = arrived.units.find((candidate) => candidate.id === stay.unitId)!;
    const taken = new Set(
      arrived.admissions
        .filter((admission) => admission.unitId === unit.id && admission.bedNumber !== undefined)
        .map((admission) => admission.bedNumber!),
    );
    const freeBed = Array.from({ length: unit.beds }, (_, index) => index + 1).find((bed) => !taken.has(bed));
    const other = arrived.admissions.find(
      (admission) => admission.unitId === unit.id && admission.state === "occupied" && admission.id !== stay.id,
    )!;
    expect(freeBed).toBeDefined();
    expect(other).toBeDefined();
    // The arrival is moved to another bed, and another stay is placed in the bed it arrived in.
    const place = (admissionId: string, bedNumber: number, now: number): WardFlowEvent => ({
      type: "PLACE_IN_BED",
      role: "coordinator",
      now,
      admissionId,
      bedNumber,
    });
    const moved = wardFlowReducer(arrived, place(stay.id, freeBed!, NOW + 1));
    expect(moved.rejections).toEqual(state.rejections);
    const takenBy = wardFlowReducer(moved, place(other.id, stay.bedNumber!, NOW + 2));
    expect(takenBy.rejections).toEqual(state.rejections);
    expect(takenBy.admissions.find((admission) => admission.id === other.id)!.bedNumber).toBe(stay.bedNumber);
    const refused = wardFlowReducer(takenBy, undo(NOW + 3));
    expect(refused.rejections.length).toBe(state.rejections.length + 1);
    expect(world(refused)).toEqual(world(takenBy));
  });

  it("is refused once anything else has changed the ward or the new stay", () => {
    const { state, undo, arrived, stay } = arrival();
    const dated = wardFlowReducer(arrived, {
      type: "UPDATE_EXPECTED_DISCHARGE",
      role: "coordinator",
      now: NOW + 1,
      admissionId: stay.id,
      expectedDischargeAt: NOW + 3 * 24 * 60,
    });
    expect(dated.rejections).toEqual(state.rejections);
    expect(wardFlowReducer(dated, undo(NOW + 2)).rejections.at(-1)?.reason).toBe(
      "This has changed since, so it cannot be undone",
    );
    // Another desk closes a bed on the same ward: the ward has changed, so the arrival stays.
    // Review fix: asserted unconditionally, so a refused close can no longer skip the check.
    const unit = arrived.units.find((candidate) => candidate.id === stay.unitId)!;
    const seated = wardStaySeats(unit, arrived.admissions);
    const occupiedBeds = new Set(
      arrived.admissions
        .filter((admission) => admission.unitId === unit.id)
        .map((admission) => admission.bedNumber ?? seated.get(admission.id)),
    );
    const spare = Array.from({ length: unit.beds }, (_, index) => index + 1).find((bed) => !occupiedBeds.has(bed));
    expect(spare, "the seeded ward has an empty bed to close").toBeDefined();
    const closed = wardFlowReducer(arrived, {
      type: "SET_BED_CLOSED",
      role: "ward",
      now: NOW + 1,
      unitId: unit.id,
      actingUnitId: unit.id,
      bedNumber: spare!,
      closed: true,
      reason: WARD_CLOSURE_REASON_IDS[0],
    } as WardFlowEvent);
    expect(closed.rejections, "the bed closes").toEqual(state.rejections);
    const refused = wardFlowReducer(closed, undo(NOW + 2));
    expect(refused.rejections.length).toBe(state.rejections.length + 1);
    expect(refused.rejections.at(-1)?.reason).toBe("This has changed since, so it cannot be undone");
    expect(world(refused)).toEqual(world(closed));
  });

  it("is refused when a record in another slice was since filed against the new stay (review fix)", () => {
    const { state, undo, arrived, stay } = arrival();
    // A carer callback on the new stay lives in its own slice, outside the arrival's own records.
    const callback = wardFlowReducer(arrived, {
      type: "RECORD_CARER_CALLBACK",
      role: "ward",
      now: NOW + 1,
      admissionId: stay.id,
      bestAfter: NOW + 60,
      actingUnitId: stay.unitId,
    } as WardFlowEvent);
    expect(callback.rejections, "the callback is recorded").toEqual(state.rejections);
    const refused = wardFlowReducer(callback, undo(NOW + 2));
    expect(refused.rejections.length).toBe(state.rejections.length + 1);
    expect(refused.rejections.at(-1)?.reason).toBe("This has changed since, so it cannot be undone");
    // Nothing moved: the stay, its bed and the callback all stay as they were.
    expect(world(refused)).toEqual(world(callback));
    expect(JSON.stringify(refused)).toContain(JSON.stringify(stay.id));
    expect(refused.admissions.some((admission) => admission.id === stay.id)).toBe(true);
  });

  it("refuses another ward's Undo and after the Undo window", () => {
    const { state, undo, arrived } = arrival();
    expect(wardFlowReducer(arrived, undo(NOW + 1, { actingUnitId: "another-ward" })).rejections.length).toBe(
      state.rejections.length + 1,
    );
    expect(wardFlowReducer(arrived, undo(NOW + 60 * 24)).rejections.length).toBe(state.rejections.length + 1);
  });
});
