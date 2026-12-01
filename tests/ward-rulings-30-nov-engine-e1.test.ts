// Items 3, 5, 30, 31, 32 and 33 of the 30 Nov 2026 rulings (FINAL-51), engine and shared rules.
// Synthetic seed records only.
import { describe, expect, it } from "vitest";

import { wardPlaceLookup } from "@/components/ward-management/ward-access-places";
import { alertKindLabel, admissionIdOfInboxId } from "@/components/ward-management/alerts/alerts-model";
import {
  collectedBlockedReason,
  COLLECTION_IDENTITY_NEEDED,
} from "@/components/ward-management/officer/officer-screen-helpers";
import { leaveReturnPassedInboxItems } from "@/components/ward-management/ward-absence-tasks";
import { taskItems } from "@/components/ward-management/ward-act-now-items";
import {
  INBOX_CATEGORIES,
  inboxItemIsActNow,
  seedWardFlowState,
  wardFlowReducer,
  type WardFlowState,
} from "@/components/ward-management/ward-flow-reducer";
import { inboxRowExists } from "@/components/ward-management/ward-inbox-reducer";
import type { Movement } from "@/components/ward-management/ward-model";
import { OUTSIDE_PLACE, placeRuleRefusal } from "@/components/ward-management/ward-permit-place-rules";
import { OPEN_BED_REQUEST_REFUSAL, refusalReasonText } from "@/components/ward-management/ward-refusal-words";
import type { WardAccess } from "@/components/ward-management/ward-role-access";
import { NOW_ANCHOR, allEmergencyDepartments } from "@/components/ward-management/ward-sites";
import { acceptedReferralsAwaitingPull } from "@/components/ward-management/referrals/accepted-ward-referral";
import { startsAcceptedJourneyAtEd } from "@/components/ward-management/referrals/accepted-awaiting-pull";
import { acceptedAddressing } from "@/components/ward-management/ward-referrals";
import { COLLECTION_IDENTITY_REFUSAL } from "@/components/ward-management/ward-transport-collection-events";
import { refusalDeclines } from "@/components/ward-management/ward-waitlist";
import { toHandoverRow } from "@/components/ward-management/handover/handover-model";
import { buildActionInbox } from "@/components/ward-management/ward-derivations";
import { createUndoTapLockout, UNDO_TAP_LOCKOUT_MS } from "@/components/wf/undo-tap-lockout";
import { GENERAL_OBSERVATION } from "@/components/ward-management/ward-observation";
import {
  ED_ARRIVAL_NOT_RECORDED,
  edWaitPast,
  edWaitStart,
  inEdOver,
  minutesInEd,
} from "@/components/ward-management/ward-shared-figures";
import { FIXTURE_HISTORY } from "./helpers/ward-referral-history";

const NOW = NOW_ANCHOR;

describe("item 30: repeat Undo taps are ignored for half a second", () => {
  it("lets the first Undo act, ignores every other within the window, and allows one after", () => {
    let clock = 1_000;
    const lockout = createUndoTapLockout(() => clock);
    expect(lockout.claim()).toBe(true);
    clock += 1;
    expect(lockout.claim()).toBe(false);
    clock += UNDO_TAP_LOCKOUT_MS - 2;
    expect(lockout.claim()).toBe(false);
    clock += 1;
    expect(lockout.claim()).toBe(true);
  });
});

describe("item 5: identity check required at transport collection", () => {
  /** A seed journey taken to en route, ready for collection. */
  function enRoute(): { state: WardFlowState; movementId: string } {
    let state = seedWardFlowState();
    const movement = state.movements.find(
      (candidate) =>
        candidate.stage === "handover_ready" &&
        candidate.transport?.acceptedAt !== undefined &&
        candidate.transport.enRouteAt === undefined,
    )!;
    state = wardFlowReducer(state, { type: "TRANSPORT_EN_ROUTE", role: "officer", now: NOW, movementId: movement.id });
    expect(state.rejections).toEqual([]);
    return { state, movementId: movement.id };
  }

  it("refuses a collection with no identity check and leaves the journey en route", () => {
    const { state, movementId } = enRoute();
    const next = wardFlowReducer(state, { type: "PATIENT_COLLECTED", role: "officer", now: NOW, movementId });
    expect(next.rejections.at(-1)?.reason).toBe(COLLECTION_IDENTITY_REFUSAL);
    expect(next.movements.find((movement) => movement.id === movementId)?.stage).toBe("handover_ready");
  });

  it("collects with the check and records who and when", () => {
    const { state, movementId } = enRoute();
    const next = wardFlowReducer(state, {
      type: "PATIENT_COLLECTED",
      role: "officer",
      now: NOW,
      movementId,
      identityChecked: true,
    });
    expect(next.rejections).toEqual([]);
    const moved = next.movements.find((movement) => movement.id === movementId)!;
    expect(moved.stage).toBe("moving");
    expect(moved.transport?.identityChecked).toEqual({ at: NOW, by: "officer" });
  });

  it("the officer screen holds Collected until the tick, so it never offers a refused step", () => {
    const { state, movementId } = enRoute();
    const movement = state.movements.find((candidate) => candidate.id === movementId)!;
    expect(collectedBlockedReason(movement, undefined, false)).toBe(COLLECTION_IDENTITY_NEEDED);
    expect(collectedBlockedReason(movement, undefined, true)).toBeUndefined();
  });
});

describe("item 33: a ward's 'no bed yet' is not a decline, and a repeat answer counts once", () => {
  function referred(): { state: WardFlowState; movement: Movement; unitId: string } {
    const state = seedWardFlowState();
    const movement = state.movements.find(
      (candidate) =>
        candidate.stage === "destination_review" &&
        candidate.referredUnitIds.length > 0 &&
        !candidate.closure &&
        (candidate.waitlistedUnitIds ?? []).length === 0,
    )!;
    return { state, movement, unitId: movement.referredUnitIds[0]! };
  }
  const waitlist = (state: WardFlowState, movementId: string, unitId: string) =>
    wardFlowReducer(state, {
      type: "DECLINE",
      role: "coordinator",
      now: NOW,
      movementId,
      unitId,
      reason: "no_suitable_bed",
    } as never);

  it("a repeat waitlist answer from the same ward is refused and adds no second row", () => {
    const { state, movement, unitId } = referred();
    const once = waitlist(state, movement.id, unitId);
    expect(once.rejections.slice(state.rejections.length).map((rejection) => rejection.reason)).toEqual([]);
    const rowsAfterOne = once.movements.find((candidate) => candidate.id === movement.id)!.declines.length;
    const twice = waitlist(once, movement.id, unitId);
    expect(twice.rejections.at(-1)?.reason).toMatch(/already answered "no bed yet"/);
    expect(twice.movements.find((candidate) => candidate.id === movement.id)!.declines).toHaveLength(rowsAfterOne);
  });

  it("Fable M1: three standing 'no bed yet' answers raise no declined alert; three refusals do", () => {
    const seed = seedWardFlowState();
    const base = seed.movements.find(
      (candidate) => candidate.stage === "destination_review" && !candidate.closure && !candidate.acceptedUnitId,
    )!;
    const wards = seed.units.slice(0, 3).map((unit) => unit.id);
    const waitlisted: Movement = {
      ...base,
      acceptedUnitId: undefined,
      referredUnitIds: wards,
      waitlistedUnitIds: wards,
      declines: wards.map((unitId) => ({ unitId, at: NOW, reason: "no_suitable_bed" as const })),
      referralAnswerHistory: wards.map((unitId) => ({ unitId, at: NOW, answer: "waitlisted" as const })),
    } as Movement;
    const refused: Movement = {
      ...waitlisted,
      referredUnitIds: [],
      waitlistedUnitIds: [],
      referralAnswerHistory: [],
      declines: wards.map((unitId) => ({ unitId, at: NOW, reason: "acuity_mix" as const })),
    } as Movement;
    const declinedRow = (movement: Movement) =>
      buildActionInbox([movement], NOW, seed.units).some(
        (item) => item.id === `${INBOX_CATEGORIES.destinations_declined.idPrefix}${movement.id}`,
      );
    expect(refusalDeclines(waitlisted)).toHaveLength(0);
    expect(declinedRow(waitlisted)).toBe(false);
    expect(declinedRow(refused)).toBe(true);
  });

  it("Fable S4: the handover row leaves out a standing waitlist answer", () => {
    const { state, movement, unitId } = referred();
    const once = waitlist(state, movement.id, unitId);
    const after = once.movements.find((candidate) => candidate.id === movement.id)!;
    const row = toHandoverRow(after, once.units, once.patients, once.referrals, once.admissions);
    expect(row.declines).toHaveLength(refusalDeclines(movement).length);
    expect(row.declines.some((decline) => decline.unitId === unitId)).toBe(false);
  });

  it("the coordinator counts leave out a standing waitlist answer, as the status card does", () => {
    const { state, movement, unitId } = referred();
    const once = waitlist(state, movement.id, unitId);
    const after = once.movements.find((candidate) => candidate.id === movement.id)!;
    expect(after.declines.length).toBe(movement.declines.length + 1);
    expect(refusalDeclines(after)).toHaveLength(refusalDeclines(movement).length);
  });
});

describe("item 32: one open bed request per identified person", () => {
  const draft = {
    cohort: "Adult",
    security: "Open",
    sex: "Female",
    gender: "Female",
    observation: GENERAL_OBSERVATION,
    highAcuity: false,
    legalStatus: "Voluntary",
    urgency: 2,
    legalFormCode: null,
  } as const;
  const raise = (state: WardFlowState, patientId?: string) =>
    wardFlowReducer(state, {
      type: "RAISE_REFERRAL",
      role: "ed",
      now: NOW,
      edId: "jhc-ed",
      ...(patientId ? { patientId } : {}),
      draft,
    } as never);

  it("refuses a second open bed request for the same person in plain words", () => {
    const seed = seedWardFlowState();
    const open = seed.movements.find(
      (movement) => movement.patientId !== undefined && !movement.closure && movement.stage !== "arrived",
    )!;
    const next = raise(seed, open.patientId);
    const reason = next.rejections.at(-1)?.reason;
    expect(reason).toContain(OPEN_BED_REQUEST_REFUSAL);
    // The line a person reads is plain and shows no journey id.
    expect(refusalReasonText(reason!)).toBe(
      "This person already has an open bed request. Open that request instead of asking again, or ask the bed coordinator.",
    );
    expect(next.movements).toHaveLength(seed.movements.length);
  });

  it("Fable S3: refuses starting an accepted placement for a person with an open bed request", () => {
    const seed = seedWardFlowState();
    const [item] = acceptedReferralsAwaitingPull(seed.referrals, seed.units, seed.movements);
    const { referral, unitId } = item!;
    const destination = acceptedAddressing(referral)!.destination;
    if (destination.kind !== "psychiatric_ward") throw new Error("seed referral was not accepted at a ward");
    const ed = startsAcceptedJourneyAtEd(referral.source)
      ? allEmergencyDepartments().find((place) => place.siteCode === referral.originSiteCode)
      : undefined;
    const open = seed.movements.find(
      (movement) => movement.patientId !== undefined && !movement.closure && movement.stage !== "arrived",
    )!;
    const patientId = referral.patientId ?? open.patientId!;
    // The same person already has an open bed request elsewhere (a synthetic link on the seed).
    const state: WardFlowState = {
      ...seed,
      movements: seed.movements.map((movement) => (movement.id === open.id ? { ...movement, patientId } : movement)),
    };
    const next = wardFlowReducer(state, {
      type: "RAISE_REFERRAL",
      role: "coordinator",
      now: NOW,
      ...(ed ? { edId: ed.id } : {}),
      ...(referral.patientId === undefined ? { patientId } : {}),
      referralId: referral.id,
      acceptedUnitId: unitId,
      pullBed: true,
      draft: {
        cohort: referral.ageBand!,
        security: destination.secureBedNeeded ? "Secure" : "Open",
        sex: destination.sex,
        gender: destination.gender,
        highAcuity: destination.highAcuityNursingNeeded === true,
        observation: GENERAL_OBSERVATION,
        legalStatus: "Voluntary",
        legalFormCode: null,
        urgency: referral.urgency,
        atsCategory: referral.atsCategory,
      },
    } as never);
    const reason = next.rejections.at(-1)?.reason;
    expect(reason).toContain(OPEN_BED_REQUEST_REFUSAL);
    expect(refusalReasonText(reason!)).toContain("or ask the bed coordinator");
    expect(next.movements).toHaveLength(state.movements.length);
  });

  it("still raises for a person with no open request, and for a person with no record on file", () => {
    const seed = seedWardFlowState();
    const openIds = new Set(
      seed.movements
        .filter((movement) => !movement.closure && movement.stage !== "arrived")
        .map((movement) => movement.patientId),
    );
    const free = seed.patients.find((patient) => !openIds.has(patient.id))!;
    const withPerson = raise(seed, free.id);
    expect(withPerson.rejections.slice(seed.rejections.length)).toEqual([]);
    const unidentified = raise(seed);
    expect(unidentified.rejections.slice(seed.rejections.length)).toEqual([]);
  });
});

describe("item 31: only the receiving side records a cross-service arrival", () => {
  const state = seedWardFlowState();
  const places = wardPlaceLookup(state.units);
  const movement = state.movements.find(
    (candidate) => candidate.acceptedUnitId !== undefined && !candidate.closure && candidate.stage === "moving",
  )!;
  const receivingService = places.unitService(movement.acceptedUnitId!)!;
  const otherService = state.units
    .map((unit) => places.unitService(unit.id))
    .find((service) => service !== undefined && service !== receivingService)!;
  const command = { type: "PATIENT_ARRIVED", movementId: movement.id };

  it("refuses a coordinator outside the accepting ward's service", () => {
    const sending: WardAccess = { role: "coordinator", scope: { kind: "service", service: otherService } };
    expect(placeRuleRefusal({ state, access: sending, command, places })?.refusal).toBe(OUTSIDE_PLACE);
  });

  it("lets the receiving service and the statewide coordinator record it", () => {
    const receiving: WardAccess = { role: "coordinator", scope: { kind: "service", service: receivingService } };
    expect(placeRuleRefusal({ state, access: receiving, command, places })).toBeNull();
    const statewide: WardAccess = { role: "coordinator", scope: { kind: "statewide" } };
    expect(placeRuleRefusal({ state, access: statewide, command, places })).toBeNull();
  });

  it("asks an Undo only when it would take back an arrival", () => {
    const sending: WardAccess = { role: "coordinator", scope: { kind: "service", service: otherService } };
    const undo = { type: "UNDO_TRANSPORT_STEP", movementId: movement.id };
    // Still moving: an earlier transport step's Undo is unchanged by this rule.
    expect(placeRuleRefusal({ state, access: sending, command: undo, places })?.rule.id).not.toBe(
      "arrival-receiving-side",
    );
    const arrived = {
      ...state,
      movements: state.movements.map((candidate) =>
        candidate.id === movement.id ? { ...candidate, stage: "arrived" as const } : candidate,
      ),
    };
    expect(placeRuleRefusal({ state: arrived, access: sending, command: undo, places })?.rule.id).toBe(
      "arrival-receiving-side",
    );
  });
});

describe("item 3: a passed typed leave return time raises Act now for a person on an order", () => {
  const seed = seedWardFlowState();
  const stay = seed.admissions.find(
    (admission) => admission.state === "occupied" && !seed.leaveBeds.some((bed) => bed.admissionId === admission.id),
  )!;
  function onLeave(legalStatus: string | undefined, expectedReturn: number): WardFlowState {
    return {
      ...seed,
      // The stay's legal status is read from its movement, else the patient; set both here.
      movements: seed.movements.map((movement) =>
        movement.admissionId === stay.id || movement.id === stay.movementId
          ? { ...movement, legalStatus: legalStatus as Movement["legalStatus"] }
          : movement,
      ),
      patients: seed.patients.map((patient) =>
        patient.id === stay.patientId ? { ...patient, legalStatus: legalStatus as never } : patient,
      ),
      leaveBeds: [
        ...seed.leaveBeds,
        {
          id: "LB-e1-test",
          unitId: stay.unitId,
          admissionId: stay.id,
          expectedReturn,
          confirmedAt: NOW - 120,
          confirmedBy: "ward",
        },
      ],
    };
  }
  const rowId = `${INBOX_CATEGORIES.leave_return_passed.idPrefix}${stay.id}`;
  const rows = (state: WardFlowState, now = NOW) =>
    leaveReturnPassedInboxItems(state, now).filter((row) => row.id === rowId);

  it("raises one red row from the typed time, with no duration, once the time has passed", () => {
    const state = onLeave("Involuntary inpatient order", NOW - 30);
    const [row, ...rest] = rows(state);
    expect(rest).toEqual([]);
    expect(row).toMatchObject({ title: "Return time has passed", tone: "danger", since: NOW - 30 });
    expect(row!.detail).toMatch(/as typed by the ward/);
    expect(row!.detail).not.toMatch(/\d+\s*(h|min|m)\b.*(ago|overdue|late)|overdue|late by/i);
    expect(inboxItemIsActNow(rowId)).toBe(true);
    expect(inboxRowExists(state, rowId)).toBe(true);
    expect(taskItems(state, NOW).some((item) => item.id === rowId)).toBe(true);
    expect(admissionIdOfInboxId(rowId)).toBe(stay.id);
    expect(alertKindLabel(rowId)).toBe("Return time has passed");
  });

  it("does not raise before the typed time", () => {
    expect(rows(onLeave("Involuntary inpatient order", NOW + 30))).toEqual([]);
  });

  it("counts legal status not recorded, and a blank status, as on an order", () => {
    expect(rows(onLeave("Not recorded", NOW - 30))).toHaveLength(1);
    expect(rows(onLeave(undefined, NOW - 30))).toHaveLength(1);
  });

  it("leaves out a recorded Voluntary, and an absence (which has its own row)", () => {
    expect(rows(onLeave("Voluntary", NOW - 30))).toEqual([]);
    const absent = onLeave("Involuntary inpatient order", NOW - 30);
    const marked = {
      ...absent,
      leaveBeds: absent.leaveBeds.map((bed) =>
        bed.id === "LB-e1-test" ? { ...bed, absentWithoutLeave: { since: NOW - 10, steps: [] } } : bed,
      ),
    };
    expect(rows(marked)).toEqual([]);
    expect(inboxRowExists(marked, rowId)).toBe(false);
  });
});

describe("item 2: the ED 24 hour clock starts at the recorded ED arrival", () => {
  const draft = {
    cohort: "Adult",
    security: "Open",
    sex: "Female",
    gender: "Female",
    observation: GENERAL_OBSERVATION,
    highAcuity: false,
    legalStatus: "Voluntary",
    urgency: 2,
    legalFormCode: null,
  } as const;

  it("a bed request with no arrival recorded keeps its clock for now, and the guard holds a flagged one", () => {
    const seed = seedWardFlowState();
    const next = wardFlowReducer(seed, {
      type: "RAISE_REFERRAL",
      role: "ed",
      now: NOW,
      edId: "jhc-ed",
      draft,
    } as never);
    expect(next.rejections.slice(seed.rejections.length)).toEqual([]);
    const unflagged = next.movements.at(-1)!;
    // Fable review (30 Nov 2026): the flag waits for an ED arrival field, so the clock still runs.
    expect(unflagged.edArrivalNotRecorded).toBeUndefined();
    expect(minutesInEd(unflagged, NOW + 30)).toBe(30);
    const raised = { ...unflagged, edArrivalNotRecorded: true as const };
    const later = NOW + 30 * 60;
    expect(edWaitStart(raised)).toBeUndefined();
    expect(minutesInEd(raised, later)).toBeUndefined();
    expect(edWaitPast(raised, later, 24 * 60)).toBe(false);
    expect(inEdOver(raised, later, 24 * 60)).toBe(false);
    expect(ED_ARRIVAL_NOT_RECORDED).toBe("ED arrival time not recorded");
  });

  it("a bed request raised from a referral that was not continued keeps the raise time for now", () => {
    let state = seedWardFlowState();
    state = wardFlowReducer(state, {
      type: "RECEIVE_REFERRAL",
      role: "community",
      now: NOW - 600,
      ageBand: "Adult",
      destinations: [{ kind: "emergency_department", edId: "jhc-ed", purpose: "psychiatric_review" }],
      homeRegion: "Perth Metropolitan",
      suburb: { kind: "named", name: "Armadale" },
      source: "community",
      urgency: 2,
      originSiteCode: "SCGH",
      transportNeeded: false,
      ...FIXTURE_HISTORY,
    } as never);
    const referral = state.referrals.at(-1)!;
    // The person is recorded in the department 8 hours before the bed request.
    const arrivedAt = NOW - 480;
    state = {
      ...state,
      referrals: state.referrals.map((candidate) =>
        candidate.id === referral.id ? { ...candidate, inDepartmentAt: arrivedAt } : candidate,
      ),
    };
    const next = wardFlowReducer(state, {
      type: "RAISE_REFERRAL",
      role: "ed",
      now: NOW,
      edId: "jhc-ed",
      referralId: referral.id,
      draft,
    } as never);
    expect(next.rejections.slice(state.rejections.length).map((rejection) => rejection.reason)).toEqual([]);
    const raised = next.movements.at(-1)!;
    expect(raised.edArrivalNotRecorded).toBeUndefined();
    // Fable review (30 Nov 2026): back-dating this path broke the missed-request and handover checks.
    expect(raised.openedAt).toBe(NOW);
    expect(arrivedAt).toBeLessThan(NOW);
  });

  it("seeded and older records keep counting from openedAt", () => {
    const seed = seedWardFlowState();
    const movement = seed.movements.find((candidate) => candidate.originEdId !== undefined)!;
    expect(movement.edArrivalNotRecorded).toBeUndefined();
    expect(minutesInEd(movement, NOW)).toBe(Math.max(0, NOW - movement.openedAt));
  });
});
