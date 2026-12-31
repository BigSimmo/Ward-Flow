import { describe, expect, it } from "vitest";

import { DIVERSION_REASONS, TRANSPORT_WHEREABOUTS } from "../src/components/ward-management/ward-change-reasons";
import {
  STAGE_TRANSITION_BLOCKERS,
  seedWardFlowState,
  wardFlowReducer,
  type WardFlowState,
} from "../src/components/ward-management/ward-flow-reducer";
import {
  DESTINATION_NOT_RECORDED,
  diversionDestinationOptions,
  newDestinationLine,
} from "../src/components/ward-management/ward-diversion-destination";
import { transportLegWord, transportStatusLabel } from "../src/components/ward-management/ward-derivations";
import { isValidStoredWardFlowState } from "../src/components/ward-management/ward-flow-storage-validation";
import { NOW_ANCHOR } from "../src/components/ward-management/ward-sites";

const NOW = NOW_ANCHOR;

/**
 * Build plan item 29 (T4a, 2026-09-17) / R2-7 / OA-29: a collected journey may be diverted; the
 * bed stays held until the coordinator, the accepting ward or the referring ED releases it.
 */

function movement(state: WardFlowState, id: string) {
  const found = state.movements.find((candidate) => candidate.id === id);
  if (!found) throw new Error(`state is missing movement ${id}`);
  return found;
}

function anOpenReferralWithCapacity(state: WardFlowState) {
  const found = state.movements.find(
    (candidate) =>
      candidate.referredUnitIds.length > 0 &&
      !candidate.acceptedUnitId &&
      !candidate.closure &&
      (state.units.find((unit) => unit.id === candidate.referredUnitIds[0])?.allocatable.value ?? 0) > 0,
  );
  if (!found) throw new Error("the seed contains no live, unaccepted referral at a unit with room to pull");
  return found;
}

function collected(state: WardFlowState) {
  const open = anOpenReferralWithCapacity(state);
  const unitId = open.referredUnitIds[0]!;
  const accepted = wardFlowReducer(state, {
    type: "ACCEPT_IN_PRINCIPLE",
    role: "ward",
    now: NOW,
    movementId: open.id,
    unitId,
    actingUnitId: unitId,
    overrideReason: "The bed information is known to be out of date",
  });
  expect(accepted.rejections).toHaveLength(0);
  const pulled = wardFlowReducer(accepted, {
    type: "PULL_PATIENT",
    role: "ward",
    now: NOW + 1,
    movementId: open.id,
    unitId,
    actingUnitId: unitId,
  });
  expect(pulled.rejections).toHaveLength(0);
  const booked = wardFlowReducer(pulled, {
    type: "BOOK_TRANSPORT",
    role: "ed",
    now: NOW + 2,
    movementId: open.id,
    provider: "Ambulance service",
    escortRequired: false,
    cadNumber: "CAD-DIV-0001",
    transportLegalStatus: "voluntary",
    estimatedAt: 0,
  });
  expect(booked.rejections).toHaveLength(0);
  const ready = wardFlowReducer(booked, { type: "HANDOVER_READY", role: "ed", now: NOW + 3, movementId: open.id });
  expect(ready.rejections).toHaveLength(0);
  const transportAccepted = wardFlowReducer(ready, {
    type: "TRANSPORT_ACCEPTED",
    role: "officer",
    now: NOW + 4,
    movementId: open.id,
  });
  expect(transportAccepted.rejections).toHaveLength(0);
  const enRoute = wardFlowReducer(transportAccepted, {
    type: "TRANSPORT_EN_ROUTE",
    role: "officer",
    now: NOW + 5,
    movementId: open.id,
  });
  expect(enRoute.rejections).toHaveLength(0);
  const patientCollected = wardFlowReducer(enRoute, {
    type: "PATIENT_COLLECTED",
    identityChecked: true,
    role: "officer",
    now: NOW + 6,
    movementId: open.id,
  });
  expect(patientCollected.rejections).toHaveLength(0);
  return { state: patientCollected, movementId: open.id, unitId };
}

function divert(state: WardFlowState, movementId: string, role: "officer" | "coordinator" = "officer") {
  return wardFlowReducer(state, {
    type: "RECORD_DIVERSION",
    role,
    now: NOW + 7,
    movementId,
    reason: DIVERSION_REASONS[0],
    place: TRANSPORT_WHEREABOUTS[1],
  });
}

describe("RECORD_DIVERSION — build plan item 29 / R2-7", () => {
  describe.each(["officer", "coordinator"] as const)("%s records a diversion", (role) => {
    it("keeps the bed and admission, leaves the movement open, notifies ward and ED", () => {
      const { state: patientCollected, movementId, unitId } = collected(seedWardFlowState());
      const unitBefore = patientCollected.units.find((candidate) => candidate.id === unitId)!;
      const admissionsBefore = patientCollected.admissions.length;
      const admissionIdBefore = movement(patientCollected, movementId).admissionId;

      const diverted = divert(patientCollected, movementId, role);
      expect(diverted.rejections, `${role} was refused: ${diverted.rejections.at(-1)?.reason}`).toHaveLength(0);

      const after = movement(diverted, movementId);
      const unitAfter = diverted.units.find((candidate) => candidate.id === unitId)!;
      expect(unitAfter.allocatable.value).toBe(unitBefore.allocatable.value);
      expect(diverted.admissions.length).toBe(admissionsBefore);
      expect(after.admissionId).toBe(admissionIdBefore);
      expect(after.closure).toBeUndefined();
      expect(after.blocker).toBe(STAGE_TRANSITION_BLOCKERS.divertedAwaitingRelease);
      expect(after.transport?.diversion).toEqual({
        at: NOW + 7,
        by: role,
        place: TRANSPORT_WHEREABOUTS[1],
        reason: DIVERSION_REASONS[0],
      });

      const wardNotice = diverted.notices.find((candidate) => candidate.kind === "diversion_recorded_ward");
      expect(wardNotice, "no notice reached the receiving ward").toBeDefined();
      expect(wardNotice?.to).toEqual({ role: "ward", placeId: unitId });

      const edNotice = diverted.notices.find((candidate) => candidate.kind === "diversion_recorded_ed");
      expect(edNotice, "no notice reached the referring ED").toBeDefined();
      expect(edNotice?.to.role).toBe("ed");
    });
  });

  it("refuses before collection", () => {
    const open = anOpenReferralWithCapacity(seedWardFlowState());
    const unitId = open.referredUnitIds[0]!;
    let state = seedWardFlowState();
    state = wardFlowReducer(state, {
      type: "ACCEPT_IN_PRINCIPLE",
      role: "ward",
      now: NOW,
      movementId: open.id,
      unitId,
      actingUnitId: unitId,
      overrideReason: "The bed information is known to be out of date",
    });
    expect(state.rejections).toHaveLength(0);
    state = wardFlowReducer(state, {
      type: "PULL_PATIENT",
      role: "ward",
      now: NOW + 1,
      movementId: open.id,
      unitId,
      actingUnitId: unitId,
    });
    expect(state.rejections).toHaveLength(0);
    state = wardFlowReducer(state, {
      type: "BOOK_TRANSPORT",
      role: "ed",
      now: NOW + 2,
      movementId: open.id,
      provider: "Ambulance service",
      escortRequired: false,
      cadNumber: "CAD-DIV-0002",
      transportLegalStatus: "voluntary",
      estimatedAt: 0,
    });
    expect(state.rejections).toHaveLength(0);
    const next = wardFlowReducer(state, {
      type: "RECORD_DIVERSION",
      role: "officer",
      now: NOW + 3,
      movementId: open.id,
      reason: DIVERSION_REASONS[0],
      place: TRANSPORT_WHEREABOUTS[0],
    });
    expect(next.rejections.at(-1)?.reason).toMatch(/not been collected/i);
  });

  it("refuses after arrival", () => {
    const { state: patientCollected, movementId } = collected(seedWardFlowState());
    const arrived = wardFlowReducer(patientCollected, {
      type: "PATIENT_ARRIVED",
      role: "officer",
      now: NOW + 7,
      movementId,
    });
    expect(arrived.rejections).toHaveLength(0);
    const next = divert(arrived, movementId);
    expect(next.rejections.at(-1)?.reason).toMatch(/already arrived|closed/i);
  });

  it("refuses when already diverted", () => {
    const { state: patientCollected, movementId } = collected(seedWardFlowState());
    const diverted = divert(patientCollected, movementId);
    expect(diverted.rejections).toHaveLength(0);
    const again = divert(diverted, movementId);
    expect(again.rejections.at(-1)?.reason).toMatch(/already diverted/i);
  });

  it("refuses an unlisted reason", () => {
    const { state: patientCollected, movementId } = collected(seedWardFlowState());
    const next = wardFlowReducer(patientCollected, {
      type: "RECORD_DIVERSION",
      role: "officer",
      now: NOW + 7,
      movementId,
      reason: "the patient improved" as (typeof DIVERSION_REASONS)[number],
      place: TRANSPORT_WHEREABOUTS[0],
    });
    expect(next.rejections.at(-1)?.reason).toMatch(/DIVERSION_REASONS/);
  });

  it("refuses a ward caller by role", () => {
    const { state: patientCollected, movementId } = collected(seedWardFlowState());
    const next = wardFlowReducer(patientCollected, {
      type: "RECORD_DIVERSION",
      role: "ward",
      now: NOW + 7,
      movementId,
      reason: DIVERSION_REASONS[0],
      place: TRANSPORT_WHEREABOUTS[0],
    });
    expect(next.rejections.at(-1)?.reason).toMatch(/not permitted|role/i);
  });

  it("refuses PATIENT_ARRIVED and STOP_TRANSPORT after a diversion", () => {
    const { state: patientCollected, movementId } = collected(seedWardFlowState());
    const diverted = divert(patientCollected, movementId);
    expect(diverted.rejections).toHaveLength(0);

    const arrived = wardFlowReducer(diverted, {
      type: "PATIENT_ARRIVED",
      role: "officer",
      now: NOW + 8,
      movementId,
    });
    expect(arrived.rejections.at(-1)?.reason).toMatch(/diverted/i);

    const stopped = wardFlowReducer(diverted, {
      type: "STOP_TRANSPORT",
      role: "coordinator",
      now: NOW + 8,
      movementId,
      reason: "The examination made no treatment order",
      whereabouts: TRANSPORT_WHEREABOUTS[0],
    });
    expect(stopped.rejections.at(-1)?.reason).toMatch(/diverted/i);
  });

  it("refuses RECORD_MOVEMENT_BLOCKER and CLEAR_MOVEMENT_BLOCKER while a diverted movement holds a bed", () => {
    const { state: patientCollected, movementId } = collected(seedWardFlowState());
    const diverted = divert(patientCollected, movementId);
    expect(diverted.rejections).toHaveLength(0);
    expect(movement(diverted, movementId).blocker).toBe(STAGE_TRANSITION_BLOCKERS.divertedAwaitingRelease);

    const overwritten = wardFlowReducer(diverted, {
      type: "RECORD_MOVEMENT_BLOCKER",
      role: "coordinator",
      now: NOW + 8,
      movementId,
      blocker: "Awaiting clinical review",
    });
    expect(overwritten.rejections.at(-1)?.reason).toMatch(/RELEASE_DIVERTED_BED/);
    expect(movement(overwritten, movementId).blocker).toBe(STAGE_TRANSITION_BLOCKERS.divertedAwaitingRelease);

    const cleared = wardFlowReducer(diverted, {
      type: "CLEAR_MOVEMENT_BLOCKER",
      role: "coordinator",
      now: NOW + 8,
      movementId,
    });
    expect(cleared.rejections.at(-1)?.reason).toMatch(/RELEASE_DIVERTED_BED/);
    expect(movement(cleared, movementId).blocker).toBe(STAGE_TRANSITION_BLOCKERS.divertedAwaitingRelease);
  });
});

describe("RELEASE_DIVERTED_BED — build plan item 29 / OA-29", () => {
  it.each(["coordinator", "ward", "ed"] as const)("%s can release a diverted bed once", (role) => {
    const { state: patientCollected, movementId, unitId } = collected(seedWardFlowState());
    const diverted = divert(patientCollected, movementId);
    expect(diverted.rejections).toHaveLength(0);
    const unitBefore = diverted.units.find((candidate) => candidate.id === unitId)!;
    const admissionsBefore = diverted.admissions.length;

    const released = wardFlowReducer(diverted, {
      type: "RELEASE_DIVERTED_BED",
      role,
      now: NOW + 8,
      movementId,
      actingUnitId: role === "ward" ? unitId : undefined,
    });
    expect(released.rejections, `${role} was refused: ${released.rejections.at(-1)?.reason}`).toHaveLength(0);

    const after = movement(released, movementId);
    const unitAfter = released.units.find((candidate) => candidate.id === unitId)!;
    expect(after.admissionId).toBeUndefined();
    expect(after.closure?.outcome).toBe("did_not_proceed");
    expect(after.closure?.reason).toBe(DIVERSION_REASONS[0]);
    expect(after.blocker).toBe(STAGE_TRANSITION_BLOCKERS.didNotProceed);
    // Ledger L3-06: the closed journey no longer lingers as live at any ward.
    expect(after.acceptedUnitId).toBeUndefined();
    expect(after.referredUnitIds).toEqual([]);
    expect(unitAfter.allocatable.value).toBe(unitBefore.allocatable.value + 1);
    expect(released.admissions.length).toBe(admissionsBefore - 1);

    if (role === "ward") {
      expect(released.notices.find((candidate) => candidate.kind === "diversion_bed_released_ward")).toBeUndefined();
    } else {
      const notice = released.notices.find((candidate) => candidate.kind === "diversion_bed_released_ward");
      expect(notice, "ward should be told when someone else releases").toBeDefined();
    }

    const again = wardFlowReducer(released, {
      type: "RELEASE_DIVERTED_BED",
      role: "coordinator",
      now: NOW + 9,
      movementId,
    });
    expect(again.rejections.at(-1)?.reason).toMatch(/has no bed pulled|already/i);
  });

  it("refuses another ward releasing", () => {
    const { state: patientCollected, movementId, unitId } = collected(seedWardFlowState());
    const diverted = divert(patientCollected, movementId);
    expect(diverted.rejections).toHaveLength(0);
    const otherUnit = diverted.units.find((candidate) => candidate.id !== unitId)?.id;
    expect(otherUnit).toBeDefined();
    const next = wardFlowReducer(diverted, {
      type: "RELEASE_DIVERTED_BED",
      role: "ward",
      now: NOW + 8,
      movementId,
      actingUnitId: otherUnit,
    });
    expect(next.rejections.at(-1)?.reason).toMatch(/acting as unit/);
  });

  it("refuses a release with no diversion", () => {
    const { state: patientCollected, movementId } = collected(seedWardFlowState());
    const next = wardFlowReducer(patientCollected, {
      type: "RELEASE_DIVERTED_BED",
      role: "coordinator",
      now: NOW + 7,
      movementId,
    });
    expect(next.rejections.at(-1)?.reason).toMatch(/was not diverted/);
  });
});

describe("other screens honour a recorded diversion (Together-X1b-3, 14 Nov 2026)", () => {
  it("the ward, ED and coordinator derivations stop saying on the way, and the ward is not asked to confirm arrival", async () => {
    const { movementStatusLabel, divertedAwaitingRelease, DIVERTED_STATUS_LABEL } =
      await import("../src/components/ward-management/ward-stage-copy");
    const { arrivalRows, arrivalTransportLine } =
      await import("../src/components/ward-management/ward/ward-coming-and-going-rows");
    const { edReferralStatus } = await import("../src/components/ward-management/ed/ed-referral-status");
    const { bookTransportBlockedReason, handoverBlockedReason } =
      await import("../src/components/ward-management/ed/ed-blocked-reasons");
    const { state: collectedState, movementId, unitId } = collected(seedWardFlowState());
    const before = movement(collectedState, movementId);
    expect(divertedAwaitingRelease(before)).toBe(false);
    expect(movementStatusLabel(before)).toBe("Moving");

    const diverted = divert(collectedState, movementId);
    expect(diverted.rejections).toHaveLength(0);
    const after = movement(diverted, movementId);
    expect(after.stage).toBe("moving");
    expect(divertedAwaitingRelease(after)).toBe(true);
    expect(movementStatusLabel(after)).toBe(DIVERTED_STATUS_LABEL);

    const unit = diverted.units.find((candidate) => candidate.id === unitId)!;
    const [row] = arrivalRows({
      accepted: [after],
      beds: [],
      unit,
      now: NOW + 8,
      nameOf: () => "Synthetic",
      desk: "ward",
    });
    // R-MOVE-1 (design lane C): not Confirm arrival; the one button releases the pulled bed, on the
    // ward desk and the coordinator's view alike.
    expect(row.action).toBe("release-diverted");
    expect(row.releaseLabel).toMatch(/^Release (bed \d{2}|pulled bed)$/u);
    expect(row.arriveReason).toBeUndefined();
    const [coordinatorRow] = arrivalRows({
      accepted: [after],
      beds: [],
      unit,
      now: NOW + 8,
      nameOf: () => "Synthetic",
      desk: "coordinator",
    });
    expect(coordinatorRow.action).toBe("release-diverted");
    expect(row.lines[0]).toContain(DIVERTED_STATUS_LABEL);
    expect(arrivalTransportLine(after, NOW + 8).text).toContain(TRANSPORT_WHEREABOUTS[1]);

    const ed = edReferralStatus(after, {
      acceptedUnitName: unit.name,
      fallback: "",
      referredTo: undefined,
      now: NOW + 8,
    });
    expect(ed.line).not.toMatch(/on the way/u);
    expect(ed.line).toMatch(/diverted/u);
    expect(ed.steps?.at(-1)?.detail).toBe("Diverted");
    expect(bookTransportBlockedReason(after)).toMatch(/diverted/u);
    expect(handoverBlockedReason(after)).toMatch(/diverted/u);

    // Released, the journey is closed and no longer reads as diverted-awaiting-release.
    const released = wardFlowReducer(diverted, {
      type: "RELEASE_DIVERTED_BED",
      role: "coordinator",
      now: NOW + 9,
      movementId,
    });
    expect(released.rejections).toHaveLength(0);
    expect(divertedAwaitingRelease(movement(released, movementId))).toBe(false);
  });
});

describe("the new destination of a diversion (FE-02, OA-29)", () => {
  const FIRST = "Rockingham General Hospital";

  function record(
    state: WardFlowState,
    movementId: string,
    fields: { destination?: string; changeDestination?: true; place?: (typeof TRANSPORT_WHEREABOUTS)[number] },
    now = NOW + 8,
  ) {
    return wardFlowReducer(state, {
      type: "RECORD_DIVERSION",
      role: "officer",
      now,
      movementId,
      reason: DIVERSION_REASONS[0],
      place: TRANSPORT_WHEREABOUTS[1],
      ...fields,
    });
  }

  it("lists hospitals, emergency departments and wards, without the ward they were going to", () => {
    const { unitId } = collected(seedWardFlowState());
    const all = diversionDestinationOptions();
    expect(new Set(all.map((option) => option.group))).toEqual(
      new Set(["Hospitals", "Emergency departments", "Wards"]),
    );
    expect(all.some((option) => option.value === FIRST)).toBe(true);
    expect(diversionDestinationOptions(unitId)).toHaveLength(all.length - 1);
  });

  it("records the destination with the diversion and tells the same ward and ED only", () => {
    const { state, movementId, unitId } = collected(seedWardFlowState());
    const next = record(state, movementId, { destination: FIRST });
    expect(next.rejections).toHaveLength(0);
    const job = movement(next, movementId).transport!;
    expect(job.diversion?.newDestination).toBe(FIRST);
    expect(transportLegWord(job)).toBe("Diverted");
    expect(transportStatusLabel(job)).toBe("Diverted");
    const sent = next.notices.filter((notice) => !state.notices.some((old) => old.id === notice.id));
    expect(sent.map((notice) => notice.kind).sort()).toEqual(["diversion_recorded_ed", "diversion_recorded_ward"]);
    expect(sent.find((notice) => notice.to.role === "ward")?.to.placeId).toBe(unitId);
    for (const notice of sent) expect(notice.sentence).toContain(`New destination: ${FIRST}.`);
  });

  it("says the destination is not recorded when it is left blank", () => {
    const { state, movementId } = collected(seedWardFlowState());
    const next = record(state, movementId, {});
    expect(newDestinationLine(movement(next, movementId).transport!.diversion!)).toBe(DESTINATION_NOT_RECORDED);
    expect(next.notices.find((notice) => notice.kind === "diversion_recorded_ward")?.sentence).toContain(
      `${DESTINATION_NOT_RECORDED}.`,
    );
  });

  it("adds, changes and clears the destination later, keeping who changed it and when", () => {
    const { state, movementId } = collected(seedWardFlowState());
    const second = diversionDestinationOptions().find((option) => option.group === "Emergency departments")!.value;
    const added = record(record(state, movementId, {}), movementId, { destination: FIRST, changeDestination: true });
    const changed = record(added, movementId, { destination: second, changeDestination: true }, NOW + 9);
    const cleared = record(changed, movementId, { changeDestination: true }, NOW + 10);
    expect(cleared.rejections).toHaveLength(0);
    expect(movement(changed, movementId).transport?.diversion?.newDestination).toBe(second);
    const diversion = movement(cleared, movementId).transport!.diversion!;
    expect(diversion.newDestination).toBeUndefined();
    expect(diversion.at).toBe(NOW + 8);
    expect(diversion.destinationChanges).toEqual([
      { at: NOW + 8, by: "officer", newDestination: FIRST },
      { at: NOW + 9, by: "officer", previous: FIRST, newDestination: second },
      { at: NOW + 10, by: "officer", previous: second },
    ]);
    // Older and newer saves both still load.
    for (const saved of [state, added, cleared])
      expect(isValidStoredWardFlowState(JSON.parse(JSON.stringify(saved)))).toBe(true);
  });

  it("refuses typed text, the original ward, an unchanged or stale change, and a change before a diversion", () => {
    const { state, movementId, unitId } = collected(seedWardFlowState());
    const original = diversionDestinationOptions().find(
      (option) => !diversionDestinationOptions(unitId).some((left) => left.value === option.value),
    )!.value;
    for (const destination of ["Somewhere typed", original])
      expect(record(state, movementId, { destination }).rejections.at(-1)?.reason).toMatch(/must be chosen from/);
    expect(
      record(state, movementId, { destination: FIRST, changeDestination: true }).rejections.at(-1)?.reason,
    ).toMatch(/was not diverted/);
    const diverted = record(state, movementId, { destination: FIRST });
    expect(
      record(diverted, movementId, { destination: FIRST, changeDestination: true }).rejections.at(-1)?.reason,
    ).toMatch(/Nothing changed/);
    expect(
      record(diverted, movementId, {
        changeDestination: true,
        place: TRANSPORT_WHEREABOUTS[0],
      }).rejections.at(-1)?.reason,
    ).toMatch(/has changed/);
  });

  it("takes back one destination change at a time with Undo", () => {
    const { state, movementId } = collected(seedWardFlowState());
    const diverted = record(state, movementId, {});
    const added = record(diverted, movementId, { destination: FIRST, changeDestination: true });
    const undone = wardFlowReducer(added, { type: "UNDO_TRANSPORT_STEP", role: "officer", now: NOW + 9, movementId });
    expect(undone.rejections).toHaveLength(0);
    expect(movement(undone, movementId)).toEqual(movement(diverted, movementId));
    expect(undone.notices).toEqual(diverted.notices);
  });
});
