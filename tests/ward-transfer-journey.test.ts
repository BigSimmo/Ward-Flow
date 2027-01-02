// tests/ward-transfer-journey.test.ts
//
// PJ-02 (26 Dec 2026): an accepted ward to ward transfer gets the normal steps: pull the bed, book
// transport, leave, arrive. The sending ward keeps its patient until they leave, and the receiving
// ward's bed is held from the pull to the arrival.
import { tripEndedFor } from "@/components/ward-management/patients/patient-open-work";
import {
  ABSCONDED_IN_TRANSIT,
  OVERRIDE_REASONS,
  STOP_TRANSPORT_REASONS,
  TRANSPORT_WHEREABOUTS,
} from "@/components/ward-management/ward-change-reasons";
import { pullReasonNeeded } from "@/components/ward-management/ward-pull-reason";
import { describe, expect, it } from "vitest";

import { applyCommand, seedWorld } from "../backend/ward-flow/engine";
import { storedStateRestoreProblem } from "@/components/ward-management/ward-flow-storage-validation";
import { boardArrivalAllowed } from "@/components/ward-management/board/ward-board-model";
import {
  acceptedBlockedReason,
  collectedBlockedReason,
  enRouteBlockedReason,
} from "@/components/ward-management/officer/officer-screen-helpers";
import { acceptedAddressing, referralState } from "@/components/ward-management/ward-referrals";
import { acceptedReferralsAwaitingPull } from "@/components/ward-management/ward-accepted-awaiting-pull";
import { wardPlaceLookup } from "@/components/ward-management/ward-access-places";
import { scopeWorkspace } from "@/components/ward-management/ward-access-scope";
import { commandScopeRefusal } from "@/components/ward-management/ward-access-state";
import type { WardAccess } from "@/components/ward-management/ward-role-access";
import { seedWardFlowState, wardFlowReducer } from "@/components/ward-management/ward-flow-reducer";
import { bedFits, type BoardPick } from "@/components/ward-management/ward/ward-bed-board-logic";
import { unitById } from "@/components/ward-management/ward-sites";

import { NOW, reloaded, SENDER, type TestEvent, World } from "./helpers/ward-stay-journey";

/** Another hospital's open adult ward that takes this transfer and has a numbered bed to pull. */
const RECEIVER = (() => {
  const state = seedWardFlowState();
  const found = state.units.find((unit) => {
    if (unit.id === SENDER || unit.siteCode === unitById(SENDER)!.siteCode) return false;
    try {
      const world = new World();
      const person = world.admitted();
      const referralId = accept(world, person.patientId, unit.id);
      pull(world, referralId, unit.id);
      return true;
    } catch {
      return false;
    }
  });
  if (!found) throw new Error("no synthetic ward can take the transfer");
  return found.id;
})();

function accept(world: World, patientId: string, unitId: string): string {
  world.send({
    type: "RECEIVE_REFERRAL",
    role: "coordinator",
    source: "psychiatric_ward",
    originUnitId: SENDER,
    originSiteCode: "SCGH",
    patientId,
    urgency: 2,
    ageBand: "Adult",
    destinations: [
      {
        kind: "psychiatric_ward",
        unitId,
        sex: "Female",
        gender: "Female",
        secureBedNeeded: false,
        involuntaryBedNeeded: false,
        highAcuityNursingNeeded: false,
      },
    ],
    homeRegion: "Perth Metropolitan",
    suburb: { kind: "named", name: "Bentley" },
    transportNeeded: true,
    history: "Synthetic.",
  } as TestEvent);
  const referralId = world.state.referrals.at(-1)!.id;
  world.send({
    type: "ACCEPT_REFERRAL",
    role: "coordinator",
    referralId,
    destinationKind: "psychiatric_ward",
    unitId,
  });
  return referralId;
}

function holdEvent(referralId: string, unitId: string, bedNumber: number) {
  return {
    type: "HOLD_REFERRAL_BED" as const,
    role: "ward" as const,
    referralId,
    unitId,
    actingUnitId: unitId,
    bedNumber,
  };
}

/** The first bed of this ward the engine lets this transfer have. */
function freeBed(world: World, referralId: string, unitId: string): number {
  const beds = world.state.units.find((unit) => unit.id === unitId)!.beds;
  for (let bed = 1; bed <= beds; bed += 1) {
    const next = wardFlowReducer(world.state, { ...holdEvent(referralId, unitId, bed), now: world.now + 1 });
    if (next.rejections.length === world.state.rejections.length) return bed;
  }
  throw new Error("no free bed");
}

function pull(world: World, referralId: string, unitId: string): string {
  world.send(holdEvent(referralId, unitId, freeBed(world, referralId, unitId)));
  return world.state.movements.at(-1)!.id;
}

function accepted() {
  const world = new World();
  const { patientId, admissionId } = world.admitted();
  const referralId = accept(world, patientId, RECEIVER);
  const start = { sender: world.held(SENDER), receiver: world.held(RECEIVER) };
  return { world, patientId, admissionId, referralId, start };
}

const undoPull = (world: World) => {
  const movement = world.state.movements.at(-1)!;
  return {
    type: "RELEASE_PULL" as const,
    role: "ward" as const,
    movementId: movement.id,
    actingUnitId: RECEIVER,
    reason: "pull_made_in_error" as const,
    expectedPull: { unitId: RECEIVER, stageIndex: movement.stageChanges.findIndex((row) => row.to === "pulled") },
    endsStartedJourney: true as const,
  };
};

const undoDeparture = (admissionId: string) => () => ({
  type: "UNDO_DEPARTURE" as const,
  role: "ward" as const,
  admissionId,
  actingUnitId: SENDER,
});

const undoTransport = (movementId: string) => () => ({
  type: "UNDO_TRANSPORT_STEP" as const,
  role: "officer" as const,
  movementId,
});

function leaving(
  admissionId: string,
  leavingDestination: "transferred-to-another-psychiatric-ward" | "discharged-to-the-community",
) {
  return {
    type: "RECORD_LEAVING" as const,
    role: "ward" as const,
    actingUnitId: SENDER,
    admissionId,
    leavingDestination,
  };
}

function book(world: World, movementId: string) {
  return {
    type: "BOOK_TRANSPORT" as const,
    role: "ward" as const,
    actingUnitId: SENDER,
    movementId,
    provider: "Ambulance service" as const,
    escortRequired: false,
    cadNumber: "SYN-CAD-TRANSFER-01",
    transportLegalStatus: "voluntary" as const,
    estimatedAt: world.now + 60,
  };
}

function ready(movementId: string) {
  return { type: "HANDOVER_READY" as const, role: "ward" as const, actingUnitId: SENDER, movementId };
}

describe("an accepted ward to ward transfer gets the normal steps", () => {
  it("runs pull, book, ready, leave and arrive, each undone and redone, saved and reloaded", () => {
    const { world, patientId, admissionId, referralId, start } = accepted();
    const bed = freeBed(world, referralId, RECEIVER);

    // Pull the bed. Its Undo leaves only the ended journey in the record.
    world.send(holdEvent(referralId, RECEIVER, bed));
    const first = world.state.movements.at(-1)!;
    world.send(undoPull(world));
    expect(world.movement(first.id).closure?.outcome).toBe("did_not_proceed");
    expect(world.held(RECEIVER)).toEqual(start.receiver);
    expect(
      acceptedReferralsAwaitingPull(world.state.referrals, world.state.units, world.state.movements).some(
        (row) => row.referral.id === referralId,
      ),
    ).toBe(true);
    world.send(holdEvent(referralId, RECEIVER, bed));
    const movementId = world.state.movements.at(-1)!.id;
    expect(movementId).not.toBe(first.id);
    expect(world.movement(movementId)).toMatchObject({
      patientId,
      originUnitId: SENDER,
      sourceAdmissionId: admissionId,
      referralId,
      acceptedUnitId: RECEIVER,
      stage: "pulled",
    });
    expect(world.movement(movementId).originEdId).toBeUndefined();
    expect(world.held(RECEIVER)).toEqual({ ...start.receiver, pulled: start.receiver.pulled + 1 });
    expect(world.held(SENDER)).toEqual(start.sender);

    // Book, cancel and book again: the bed stays pulled, and the cancelled job stays in the record.
    world.send(book(world, movementId));
    world.send({
      type: "CANCEL_TRANSPORT",
      role: "ward",
      actingUnitId: SENDER,
      movementId,
      reason: "job_created_in_error",
    });
    expect(world.movement(movementId).stage).toBe("pulled");
    expect(world.held(RECEIVER).pulled).toBe(start.receiver.pulled + 1);
    world.send(book(world, movementId));
    world.step(ready(movementId), () => ({ type: "UNDO_ED_STEP", role: "ward", actingUnitId: SENDER, movementId }));
    world.step({ type: "TRANSPORT_ACCEPTED", role: "officer", movementId }, undoTransport(movementId));
    world.step({ type: "TRANSPORT_EN_ROUTE", role: "officer", movementId }, undoTransport(movementId));

    // Leave: on the way, the receiving bed stays pulled, the sending bed is free.
    world.step(leaving(admissionId, "transferred-to-another-psychiatric-ward"), undoDeparture(admissionId));
    expect(world.movement(movementId)).toMatchObject({ stage: "moving", sendingWardLeftAt: world.now });
    expect(world.stay(admissionId).state).toBe("departed");
    expect(world.held(SENDER).occupied).toBe(start.sender.occupied - 1);
    expect(world.held(RECEIVER)).toEqual({ ...start.receiver, pulled: start.receiver.pulled + 1 });
    expect(referralState(world.state.referrals.find((row) => row.id === referralId)!)).toBe("accepted");
    expect(world.notices("transfer_on_the_way_ward").at(-1)).toMatchObject({
      to: { role: "ward", placeId: RECEIVER },
      sentence: `The patient for ${movementId} has left ${unitById(SENDER)!.name} and is on the way to you.`,
    });
    expect(
      world.refused({
        type: "CANCEL_TRANSPORT",
        role: "coordinator",
        movementId,
        reason: "job_created_in_error",
      } as never),
    ).toBeTruthy();

    // The crew can still record the collection, and the ward can check the patient in either way.
    expect(boardArrivalAllowed(world.movement(movementId))).toBe(true);
    expect(collectedBlockedReason(world.movement(movementId))).toBeUndefined();
    world.step(
      { type: "PATIENT_COLLECTED", role: "officer", movementId, identityChecked: true },
      undoTransport(movementId),
    );
    world.step({ type: "PATIENT_ARRIVED", role: "ward", movementId, actingUnitId: RECEIVER }, () => ({
      type: "UNDO_TRANSPORT_STEP",
      role: "ward",
      actingUnitId: RECEIVER,
      movementId,
    }));
    const stay = world.stay(world.movement(movementId).admissionId!);
    expect(stay).toMatchObject({ state: "occupied", unitId: RECEIVER, patientId });
    expect(world.movement(movementId).closure?.outcome).toBe("arrived");
    expect(world.held(SENDER).occupied).toBe(start.sender.occupied - 1);
    expect(world.held(RECEIVER)).toEqual({ occupied: start.receiver.occupied + 1, pulled: start.receiver.pulled });
    const stays = world.state.admissions.filter((row) => row.patientId === patientId && row.state === "occupied");
    expect(stays).toHaveLength(1);
  });

  it("checks the patient in when the ward recorded leaving and nobody recorded the crew's steps", () => {
    const { world, admissionId, referralId, start } = accepted();
    const movementId = pull(world, referralId, RECEIVER);
    world.send(book(world, movementId));
    world.send(ready(movementId));
    world.send(leaving(admissionId, "transferred-to-another-psychiatric-ward"));
    expect(acceptedBlockedReason(world.movement(movementId))).toBeUndefined();
    expect(enRouteBlockedReason(world.movement(movementId))).toBeTruthy();
    world.step({ type: "PATIENT_ARRIVED", role: "ward", movementId, actingUnitId: RECEIVER }, () => ({
      type: "UNDO_TRANSPORT_STEP",
      role: "ward",
      actingUnitId: RECEIVER,
      movementId,
    }));
    expect(world.movement(movementId).transport?.collectedAt).toBeUndefined();
    expect(world.held(RECEIVER)).toEqual({ occupied: start.receiver.occupied + 1, pulled: start.receiver.pulled });
  });

  it("closes the transfer, frees the bed and cancels the job when the patient leaves for somewhere else (D-335)", () => {
    const { world, admissionId, referralId, start } = accepted();
    const movementId = pull(world, referralId, RECEIVER);
    world.send(book(world, movementId));
    world.step(leaving(admissionId, "discharged-to-the-community"), undoDeparture(admissionId));
    expect(world.movement(movementId).closure).toBeDefined();
    expect(world.held(RECEIVER)).toEqual(start.receiver);
    expect(world.held(SENDER).occupied).toBe(start.sender.occupied - 1);
    expect(world.notices("transport_cancelled_officer")).not.toHaveLength(0);
    expect(world.notices("transfer_on_the_way_ward")).toHaveLength(0);
    const arm = world.state.referrals.find((row) => row.id === referralId)!.destinations[0]!;
    expect(arm.heldBedNumber).toBeUndefined();
    expect(arm.withdrawnAt).toBeDefined();
  });

  it("still closes an accepted transfer with no bed pulled when the patient leaves (D-335)", () => {
    const { world, admissionId, referralId } = accepted();
    world.send(leaving(admissionId, "transferred-to-another-psychiatric-ward"));
    expect(world.state.movements.some((row) => row.referralId === referralId)).toBe(false);
    expect(world.state.referrals.find((row) => row.id === referralId)!.destinations[0]!.withdrawnAt).toBeDefined();
  });

  it("takes the acceptance back with its pulled bed (D-334), and not once the patient is on the way", () => {
    const { world, admissionId, referralId, start } = accepted();
    const movementId = pull(world, referralId, RECEIVER);
    const withdraw = {
      type: "WITHDRAW_REFERRAL_ACCEPTANCE" as const,
      role: "coordinator" as const,
      referralId,
      reason: "the_decision_changed" as const,
    };
    const before = world.state;
    world.send(withdraw);
    expect(world.held(RECEIVER)).toEqual(start.receiver);
    expect(world.movement(movementId).closure?.outcome).toBe("did_not_proceed");
    expect(referralState(world.state.referrals.find((row) => row.id === referralId)!)).toBe("queued");
    world.state = before;
    world.send(leaving(admissionId, "transferred-to-another-psychiatric-ward"));
    expect(world.refused(withdraw)).toBeTruthy();
  });
});

describe("a transfer saved before journeys existed", () => {
  /** The old record: only a bed number on the accepted answer. */
  function legacy() {
    const built = accepted();
    const bed = freeBed(built.world, built.referralId, RECEIVER);
    const saved = {
      ...built.world.state,
      referrals: built.world.state.referrals.map((row) =>
        row.id === built.referralId
          ? { ...row, destinations: row.destinations.map((line) => ({ ...line, heldBedNumber: bed })) }
          : row,
      ),
    };
    built.world.state = { ...reloaded(saved), rejections: [] };
    return { ...built, bed };
  }

  it("loads, is listed as still to pull, and its own bed can be pulled for it", () => {
    const { world, referralId, bed, start } = legacy();
    const listed = () =>
      acceptedReferralsAwaitingPull(world.state.referrals, world.state.units, world.state.movements).some(
        (row) => row.referral.id === referralId,
      );
    expect(listed()).toBe(true);
    const pick: BoardPick = {
      name: "Synthetic",
      kind: "referral",
      referralId,
      secureBedNeeded: false,
      accepted: true,
      heldBed: bed,
    };
    const tile = { bedNumber: bed, status: "ready", heldFor: "Synthetic" } as Parameters<typeof bedFits>[0];
    expect(bedFits(tile, pick, false)).toBe(true);
    expect(bedFits({ ...tile, heldFor: "Someone else" }, { ...pick, heldBed: bed + 1 }, false)).toBe(false);
    world.send(holdEvent(referralId, RECEIVER, bed));
    expect(listed()).toBe(false);
    expect(world.state.movements.at(-1)).toMatchObject({ referralId, stage: "pulled", originUnitId: SENDER });
    expect(world.held(RECEIVER).pulled).toBe(start.receiver.pulled + 1);
  });

  it("goes on the way, bed kept, when the sending ward records leaving first", () => {
    const { world, admissionId, referralId, start } = legacy();
    world.step(leaving(admissionId, "transferred-to-another-psychiatric-ward"), undoDeparture(admissionId));
    const movement = world.state.movements.at(-1)!;
    expect(movement).toMatchObject({ referralId, stage: "moving" });
    expect(world.held(RECEIVER).pulled).toBe(start.receiver.pulled + 1);
    world.send({ type: "PATIENT_ARRIVED", role: "ward", movementId: movement.id, actingUnitId: RECEIVER });
    expect(world.held(RECEIVER)).toEqual({ occupied: start.receiver.occupied + 1, pulled: start.receiver.pulled });
  });
});

describe("a pull the ward cannot staff", () => {
  it("is refused with a way on: the reason form's answer pulls the bed and is recorded", () => {
    const { world, admissionId, referralId } = accepted();
    const bed = freeBed(world, referralId, RECEIVER);
    world.state = {
      ...world.state,
      units: world.state.units.map((unit) => (unit.id === RECEIVER ? { ...unit, speciallingCapacity: 0 } : unit)),
      admissions: world.state.admissions.map((stay) =>
        stay.id === admissionId
          ? { ...stay, observation: { level: "arms_length", intervalMinutes: null, reviewAt: null } }
          : stay,
      ) as typeof world.state.admissions,
    };
    const refusal = world.refused(holdEvent(referralId, RECEIVER, bed));
    expect(pullReasonNeeded(String(refusal))).toEqual({ nurseUnitManager: false });
    world.send({ ...holdEvent(referralId, RECEIVER, bed), overrideReason: OVERRIDE_REASONS[0] });
    expect(world.state.movements.at(-1)).toMatchObject({ referralId, stage: "pulled" });
    expect(world.state.movements.at(-1)!.overrides.at(-1)).toMatchObject({ reason: OVERRIDE_REASONS[0] });
    expect(pullReasonNeeded("Bed 4 is taken")).toBeUndefined();
  });
});

describe("the pull keeps every bed safety refusal", () => {
  const changedUnit = (world: World, change: object) => {
    world.state = {
      ...world.state,
      units: world.state.units.map((unit) => (unit.id === RECEIVER ? { ...unit, ...change } : unit)),
    };
  };

  it("refuses a taken bed, a closed bed and a ward of the wrong sex or age", () => {
    const { world, referralId } = accepted();
    const bed = freeBed(world, referralId, RECEIVER);
    const original = world.state;
    changedUnit(world, { closedBeds: [{ bedNumber: bed, at: NOW, by: "ward" }] });
    expect(world.refused(holdEvent(referralId, RECEIVER, bed))).toBeTruthy();
    world.state = original;
    changedUnit(world, { cohort: "Older Adult" });
    expect(world.refused(holdEvent(referralId, RECEIVER, bed))).toBeTruthy();
    world.state = original;
    changedUnit(world, { sexDesignation: "Male" });
    expect(world.refused(holdEvent(referralId, RECEIVER, bed))).toBeTruthy();
    world.state = original;
    const movementId = pull(world, referralId, RECEIVER);
    expect(world.refused(holdEvent(referralId, RECEIVER, bed))).toBeTruthy();
    expect(world.movement(movementId).stage).toBe("pulled");
  });
});

describe("who may see and do each step", () => {
  it("is the two wards' and the coordinator's, never an ED's", () => {
    const { world, admissionId, referralId } = accepted();
    const movementId = pull(world, referralId, RECEIVER);
    const options = { now: world.now, places: wardPlaceLookup(world.state.units) };
    const ward = (unitId: string): WardAccess => ({ role: "ward", scope: { kind: "ward", unitIds: [unitId] } });
    const ed: WardAccess = { role: "ed", scope: { kind: "ed", edId: "scgh-ed" } };
    const third = world.state.units.find((unit) => unit.id !== SENDER && unit.id !== RECEIVER)!.id;
    const sees = (access: WardAccess) =>
      scopeWorkspace(world.state, access, options).movements.some((row) => row.id === movementId);
    expect([sees(ward(SENDER)), sees(ward(RECEIVER)), sees(ed), sees(ward(third))]).toEqual([true, true, false, false]);
    const step = { type: "HANDOVER_READY", role: "ward", movementId };
    expect(commandScopeRefusal(world.state, ward(SENDER), step, options)).toBeNull();
    expect(commandScopeRefusal(world.state, ward(RECEIVER), step, options)).not.toBeNull();
    expect(commandScopeRefusal(world.state, ed, { ...step, role: "ed" }, options)).not.toBeNull();
    expect(world.refused({ ...ready(movementId), actingUnitId: RECEIVER })).toContain(
      "only the ward that has the patient",
    );

    world.send(leaving(admissionId, "transferred-to-another-psychiatric-ward"));
    const arrive = { type: "PATIENT_ARRIVED", role: "ward", movementId };
    expect(commandScopeRefusal(world.state, ward(RECEIVER), arrive, options)).toBeNull();
    expect(commandScopeRefusal(world.state, ward(third), arrive, options)).not.toBeNull();
    const seen = scopeWorkspace(world.state, ward(RECEIVER), options).movements.find((row) => row.id === movementId);
    expect(seen?.sendingWardLeftAt).toBe(world.now);
    expect(
      acceptedAddressing(world.state.referrals.find((row) => row.id === referralId)!)?.acceptedUnitId ?? RECEIVER,
    ).toBe(RECEIVER);
  });
});

describe("stopping transport after a ward to ward transfer was collected", () => {
  const collected = () => {
    const setup = accepted();
    const { world, referralId } = setup;
    const movementId = pull(world, referralId, RECEIVER);
    world.send(book(world, movementId));
    world.send(ready(movementId));
    world.send({ type: "TRANSPORT_ACCEPTED", role: "officer", movementId });
    world.send({ type: "TRANSPORT_EN_ROUTE", role: "officer", movementId });
    world.send({ type: "PATIENT_COLLECTED", role: "officer", movementId, identityChecked: true });
    return { ...setup, movementId };
  };

  it("saves through the shared engine for every reason, reloads, and the bed can then be released", () => {
    const { world, movementId, admissionId, start } = collected();
    const at = new Date("2026-10-15T10:00:00.000Z");
    const shared = seedWorld(at);
    const dayZero = new Date(at.getTime() - (world.now + 1) * 60_000).toISOString();
    for (const reason of STOP_TRANSPORT_REASONS) {
      const result = applyCommand(
        { ...shared, dayZero, state: { ...world.state, clockOffsetMinutes: 0 } },
        { type: "STOP_TRANSPORT", role: "coordinator", movementId, reason, whereabouts: TRANSPORT_WHEREABOUTS[0] },
        at,
      );
      expect(result.outcome, reason).toBe("accepted");
      // The day saved with the stop still standing loads again, here and in the demo's own restore.
      expect(storedStateRestoreProblem(reloaded(result.world.state)), reason).toBeUndefined();
    }
    world.send({
      type: "STOP_TRANSPORT",
      role: "coordinator",
      movementId,
      reason: ABSCONDED_IN_TRANSIT,
      whereabouts: TRANSPORT_WHEREABOUTS[0],
    });
    expect(world.stay(admissionId).state).toBe("occupied");
    expect(world.held(RECEIVER).pulled).toBe(start.receiver.pulled + 1);
    world.send({ type: "RELEASE_HELD_BED", role: "coordinator", movementId });
    expect(world.held(RECEIVER)).toEqual(start.receiver);
    expect(world.held(SENDER)).toEqual(start.sender);
  });

  it("does not hold a second bed once the patient has left the sending ward (fault 4)", () => {
    const { world, referralId, movementId, admissionId } = collected();
    world.send({
      type: "STOP_TRANSPORT",
      role: "coordinator",
      movementId,
      reason: ABSCONDED_IN_TRANSIT,
      whereabouts: TRANSPORT_WHEREABOUTS[0],
    });
    world.send({ type: "RELEASE_HELD_BED", role: "coordinator", movementId });
    const left = {
      ...world.state,
      admissions: world.state.admissions.map((stay) =>
        stay.id === admissionId ? { ...stay, state: "departed" as const, leftAt: world.now } : stay,
      ),
    };
    const person = left.movements.find((each) => each.id === movementId)!.patientId!;
    expect(tripEndedFor(person, left.movements, left.admissions)?.words).toBe("Lost on the way");
    const again = wardFlowReducer(left, {
      type: "HOLD_REFERRAL_BED",
      role: "ward",
      actingUnitId: RECEIVER,
      unitId: RECEIVER,
      referralId,
      now: world.now + 1,
      bedNumber: 1,
    } as Parameters<typeof wardFlowReducer>[1]);
    expect(again.rejections.at(-1)?.reason).toMatch(/left the sending ward/);
    expect(again.referrals).toEqual(left.referrals);
  });

  it("still refuses two stays when the journey closed for another reason", () => {
    const { world, movementId } = collected();
    const broken = {
      ...world.state,
      movements: world.state.movements.map((row) =>
        row.id === movementId
          ? { ...row, closure: { at: world.now, outcome: "did_not_proceed" as const, reason: "Ended" } }
          : row,
      ),
    };
    expect(storedStateRestoreProblem(broken)).toContain("more than one active ward stay");
  });
});
