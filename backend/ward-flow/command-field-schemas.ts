import { z } from "zod";
import type { WardFlowEvent } from "../../src/components/ward-management/ward-flow-events";
import { REFERRED_BY_KINDS } from "../../src/components/ward-management/ward-model-referral-parts";
import {
  ALREADY_LEFT_REASONS,
  ENTRY_CORRECTION_REASONS,
  LATE_ENTRY_REASONS,
} from "../../src/components/ward-management/ward-clinical-reasons";
import { PLACE_WISHES, PLACE_WISH_SIDES } from "../../src/components/ward-management/ward-place-wish-choices";
import { CLINICAL_FOLLOW_UP_RESULTS } from "../../src/components/ward-management/ward-clinical-follow-up";

const text = z.string();
const number = z.number();
const flag = z.boolean();
const object = z.record(z.string(), z.unknown());

/** Q12 (clinical sitting 26 Dec 2026): the real time typed later, and why when it is over 24 hours. */
const lateEntry = { happenedAt: number.optional(), lateReason: z.enum(LATE_ENTRY_REASONS).optional() };

const observation = z.looseObject({
  level: text,
  intervalMinutes: number.nullable(),
  reviewAt: number.nullable(),
});
const transportException = z.looseObject({ gaps: z.array(text), reason: text });
const overrideSignOff = z.looseObject({ role: text, name: text });
const bedMeetingSubject = z.looseObject({ kind: text, id: text });
const observationTarget = z.discriminatedUnion("kind", [
  z.looseObject({ kind: z.literal("movement"), movementId: text, actingUnitId: text.optional() }),
  z.looseObject({ kind: z.literal("admission"), admissionId: text, actingUnitId: text }),
]);
const referralContactTarget = z.discriminatedUnion("kind", [
  z.looseObject({ kind: z.literal("psychiatric_ward"), unitId: text }),
  z.looseObject({ kind: z.literal("community_team"), teamId: text }),
  z.looseObject({ kind: z.literal("referrer") }),
]);
const handoverItem = z.discriminatedUnion("kind", [
  z.looseObject({ kind: z.literal("referral"), referralId: text }),
  z.looseObject({ kind: z.literal("callback"), callbackId: text }),
  z.looseObject({ kind: z.literal("chase"), action: text, movementId: text.optional(), admissionId: text.optional() }),
]);
const legalExpiryCorrection = z.looseObject({
  expectedFormCode: text,
  expectedFormWrittenAt: number.nullable(),
  expectedDueAt: number,
  reason: text,
});
const clinicallyReady = z.looseObject({ since: number, reason: text });
const intakeWindow = z.looseObject({ from: number, to: number });
const lateRestrictivePracticeEntry = z.literal("late-post-downtime").optional();

/**
 * Wire field types for commands previously covered only by the envelope bounds.
 * The outer validator owns the role, plain JSON and allocation limits; handlers still
 * own the choice lists, record references, conditional requirements and nested domain rules.
 * Unknown fields pass through so newer clients can send additive fields to this backend.
 * The wire omits now on some commands; the server owns the applied time.
 */
export const commandFieldSchemas = {
  ACCEPT_HANDED_ITEM: z.looseObject({
    handedItemId: text,
    actingUnitId: text.optional(),
  }),
  ACCEPT_IN_PRINCIPLE: z.looseObject({
    movementId: text,
    unitId: text,
    overrideReason: text.optional(),
    overrideSignOff: overrideSignOff.optional(),
    bedNumber: number.optional(),
    extendedHold: flag.optional(),
    bedFromAt: number.optional(),
    wardRang: z.literal(true).optional(),
    actingUnitId: text.optional(),
  }),
  ACKNOWLEDGE_BROADCAST_ALERT: z.looseObject({
    alertId: text,
    unitId: text,
  }),
  ACKNOWLEDGE_INBOX_ITEM: z.looseObject({ inboxItemId: text }),
  ADD_BROADCAST_ALERT_UNITS: z.looseObject({
    alertId: text,
    unitIds: z.array(text),
  }),
  // FE-19 (clinical sitting 26 Dec 2026).
  RAISE_REFERRAL_URGENCY: z.looseObject({
    referralId: text,
    urgency: z.union([z.literal(1), z.literal(2), z.literal(3)]),
    reason: text.optional(),
    actingPlaceId: text.optional(),
  }),
  ADD_REFERRAL_CORRECTION: z.looseObject({
    referralId: text,
    actingPlaceId: text.optional(),
    note: text,
  }),
  // FLOW-15 (D-441 item 4): either or both; the reducer refuses a change that changes nothing.
  AMEND_TRANSPORT_BOOKING: z.looseObject({
    movementId: text,
    cadNumber: text.optional(),
    estimatedAt: number.optional(),
    actingUnitId: text.optional(),
  }),
  ASSIGN_REFERRAL: z.looseObject({
    referralId: text,
    owner: text,
  }),
  BLOCK_BED_RELEASE: z.looseObject({
    releaseId: text,
    actingUnitId: text,
    blocker: text,
  }),
  BOOK_PLANNED_ADMISSION: z.looseObject({
    patientId: text.nullable().optional(),
    initials: text.nullable().optional(),
    sex: text,
    gender: text.optional(),
    reason: text,
    unitId: text,
    // D-701: null is "not known yet", never a missing field.
    expectedArrivalAt: number.nullable(),
    arrivalTimeNotKnown: z.literal(true).optional(),
    expectedStayDays: number.nullable(),
    legalStatus: text,
    ageBand: text,
    overrideReason: text.optional(),
    calendarDate: text.optional(),
    actingUnitId: text.optional(),
  }),
  BOOK_TRANSPORT: z.looseObject({
    movementId: text,
    provider: text,
    escortRequired: flag,
    bedStillHeldConfirmed: flag.optional(),
    escortType: text.optional(),
    actingUnitId: text.optional(),
    actingPlaceId: text.optional(),
    // Legacy bookings may omit CAD until the provider gives it.
    cadNumber: text.optional(),
    transportLegalStatus: text,
    estimatedAt: number.optional(),
    exception: transportException.optional(),
  }),
  CANCEL_PLANNED_ADMISSION: z.looseObject({
    plannedAdmissionId: text,
    unitId: text,
    reason: text,
    actingUnitId: text.optional(),
  }),
  CANCEL_TRANSPORT: z.looseObject({
    movementId: text,
    reason: text,
    actingUnitId: text.optional(),
    actingPlaceId: text.optional(),
  }),
  CHANGE_LEGAL_STATUS: z.looseObject({
    movementId: text,
    legalStatus: text,
    reason: text,
    ...lateEntry,
  }),
  CHANGE_PLANNED_ADMISSION: z.looseObject({
    plannedAdmissionId: text,
    gender: text.optional(),
    reason: text,
    unitId: text,
    // D-701: null is "not known yet", never a missing field.
    expectedArrivalAt: number.nullable(),
    arrivalTimeNotKnown: z.literal(true).optional(),
    expectedStayDays: number.nullable(),
    legalStatus: text,
    calendarDate: text.optional(),
    overrideReason: text.optional(),
    actingUnitId: text.optional(),
  }),
  CLEAR_BED_RELEASE_BLOCK: z.looseObject({
    releaseId: text,
    actingUnitId: text,
    reason: text.optional(),
    endsDelay: z.literal(true).optional(),
  }),
  CLEAR_EXPECT_FLAG: z.looseObject({ movementId: text }),
  CLEAR_MOVEMENT_BLOCKER: z.looseObject({ movementId: text }),
  CLEAR_MOVEMENT_URGENT_FLAG: z.looseObject({ movementId: text }),
  CLEAR_STAY_DISCHARGE_BLOCKER: z.looseObject({
    admissionId: text,
    actingUnitId: text,
    reason: text.optional(),
  }),
  CLOSE_WARD_STAFF_REQUEST: z.looseObject({
    requestId: text,
    unitId: text,
    actingUnitId: text.optional(),
    outcome: text,
  }),
  CLOSE_WARD_TO_ADMISSIONS: z.looseObject({
    unitId: text,
    actingUnitId: text.optional(),
    reason: text,
    until: number.optional(),
  }),
  COMPLETE_BED_MEETING_ACTION: z.looseObject({
    subject: bedMeetingSubject,
    action: text,
    actingUnitId: text.optional(),
  }),
  COMPLETE_INBOX_ITEM: z.looseObject({ inboxItemId: text }),
  CONFIRM_BED_RELEASE: z.looseObject({
    releaseId: text,
    actingUnitId: text,
  }),
  CONFIRM_MORNING_ROLLUP: z.looseObject({
    unitId: text,
    actingUnitId: text.optional(),
    expectedDischarges: number,
  }),
  CONVERT_PLANNED_ADMISSION: z.looseObject({
    plannedAdmissionId: text,
    unitId: text,
    actingUnitId: text.optional(),
    overrideReason: text.optional(),
  }),
  CORRECT_LEGAL_FORM_RECEIPT: z.looseObject({
    movementId: text,
    reason: text,
  }),
  DECLINE: z.looseObject({
    movementId: text,
    unitId: text,
    reason: text,
    actingUnitId: text.optional(),
  }),
  DISPATCH_BROADCAST_ALERT: z.looseObject({
    title: text,
    message: text,
    severity: text,
    category: text,
    targetScope: text,
    targetScopeLabel: text,
    durationMinutes: number,
    // Older broadcasts omit the display name; the handler supplies its legacy label.
    dispatchedByName: text.optional(),
    criticalReason: text.optional(),
    kind: text.optional(),
    targetUnitIds: z.array(text).optional(),
  }),
  END_COMMUNITY_TREATMENT_ORDER: z.looseObject({ patientId: text }),
  END_LEAVE_BED: z.looseObject({
    leaveBedId: text,
    actingUnitId: text,
    ...lateEntry,
  }),
  EVALUATE_LEAVE_BED_WARNINGS: z.looseObject({}),
  EXTEND_BROADCAST_ALERT: z.looseObject({ alertId: text }),
  EXTEND_PULL: z.looseObject({
    movementId: text,
    minutes: number,
    actingUnitId: text.optional(),
  }),
  FLAG_BED_RELEASE: z.looseObject({
    unitId: text,
    actingUnitId: text,
    admissionId: text,
    waitingOn: text,
    expectedAt: number,
    blocker: text.optional(),
  }),
  FLAG_LEGAL_MISMATCH: z.looseObject({
    movementId: text,
    unitId: text,
    kind: text,
  }),
  FLAG_MOVEMENT_URGENT: z.looseObject({
    movementId: text,
    reason: text,
  }),
  HAND_OVER_ITEM: z.looseObject({
    item: handoverItem,
    toRole: text,
    actingUnitId: text.optional(),
  }),
  HANDOVER_READY: z.looseObject({
    movementId: text,
    actingUnitId: text.optional(),
    provider: text.optional(),
    exception: transportException.optional(),
  }),
  HOLD_REFERRAL_BED: z.looseObject({
    referralId: text,
    unitId: text,
    actingUnitId: text,
    bedNumber: number,
    overrideReason: text.optional(),
    numConsulted: z.literal(true).optional(),
  }),
  LOG_REFERRAL_CONTACT: z.looseObject({
    referralId: text,
    contact: referralContactTarget,
    outcome: text,
  }),
  MARK_ACCEPTANCE_CONDITION_MET: z.looseObject({
    movementId: text,
    actingUnitId: text.optional(),
    condition: text,
  }),
  MARK_CANCELLED_MOVE_CHECK: z.looseObject({
    movementId: text,
    actingUnitId: text.optional(),
    item: text,
    mark: text,
  }),
  MARK_CARER_CALLBACK_MADE: z.looseObject({
    callbackId: text,
    actingUnitId: text.optional(),
  }),
  MARK_CLOSURE_TRANSITION_ITEM: z.looseObject({
    unitId: text,
    actingUnitId: text.optional(),
    item: text,
    movementId: text.optional(),
    referralId: text.optional(),
    plannedAdmissionId: text.optional(),
  }),
  MARK_NOTICE_READ: z.looseObject({
    noticeId: text,
    actingPlaceId: text.optional(),
  }),
  MARK_REFERRAL_OPENED: z.looseObject({
    referralId: text,
    unitId: text,
    actingUnitId: text,
  }),
  // R2-14-7 (Josh, 26 Dec 2026): a departure recorded in error.
  CORRECT_DEPARTURE: z.looseObject({
    admissionId: text,
    actingUnitId: text,
  }),
  MARK_TRANSPORT_COLLECTED: z.looseObject({
    admissionId: text,
    actingUnitId: text,
  }),
  CLOSE_TRANSFER_ARRIVAL_CHECK: z.looseObject({
    admissionId: text,
    actingUnitId: text,
  }),
  MARK_WARD_READY_FOR_NEXT: z.looseObject({
    unitId: text,
    actingUnitId: text.optional(),
    cancel: flag.optional(),
  }),
  MARK_STAY_ESCALATED: z.looseObject({
    actingUnitId: text.optional(),
    admissionId: text,
    escalatedTo: z.enum(["bed_manager", "executive", "coordinator"]),
  }),
  MARK_WEEKEND_DISCHARGE_REVIEWED: z.looseObject({
    actingUnitId: text.optional(),
    admissionId: text,
    weekendStart: number,
  }),
  PLACE_IN_BED: z.looseObject({
    admissionId: text,
    bedNumber: number,
    actingUnitId: text.optional(),
    overrideReason: text.optional(),
  }),
  RAISE_EXPECT_FLAG: z.looseObject({
    movementId: text,
    kind: text,
  }),
  RAISE_PULL_NOW: z.looseObject({ movementId: text }),
  RAISE_REFERRAL: z.looseObject({
    edId: text.optional(),
    draft: object,
    acceptedUnitId: text.optional(),
    pullBed: flag.optional(),
    changedOnPull: z.array(text).optional(),
    notClearedReason: text.optional(),
    actingUnitId: text.optional(),
    referralId: text.optional(),
    patientId: text.optional(),
    edArrivedAt: number.optional(),
  }),
  RECORD_ABSENCE_STEP: z.looseObject({
    admissionId: text,
    actingUnitId: text,
    step: text,
  }),
  RECORD_ABSENT_WITHOUT_LEAVE: z.looseObject({
    admissionId: text,
    actingUnitId: text,
    ...lateEntry,
  }),
  RECORD_ACCEPTANCE_CONDITION: z.looseObject({
    movementId: text,
    actingUnitId: text.optional(),
    condition: text,
    agreedWith: text,
    readyAt: number.optional(),
  }),
  // Item 119: the ward's "Bed from about" whole clock hour.
  RECORD_EXPECTED_BED_TIME: z.looseObject({
    movementId: text,
    actingUnitId: text.optional(),
    at: number,
  }),
  // Item 116: who referred the person, from REFERRED_BY_KINDS.
  RECORD_REFERRED_BY: z.looseObject({
    movementId: text,
    referredBy: z.enum(REFERRED_BY_KINDS),
  }),
  RECORD_ADMISSION_CARE: z.looseObject({
    actingUnitId: text.optional(),
    actingTeamId: text.optional(),
    admissionId: text,
    patientId: text,
    expectedGeneration: number,
    expectedRevision: number,
    change: object,
    ...lateEntry,
  }),
  RECORD_ADMISSION_FOLLOW_UP: z.looseObject({
    actingUnitId: text.optional(),
    admissionId: text,
    patientId: text,
    expectedGeneration: number,
    expectedRevision: number,
    followUpState: text,
  }),
  RECORD_ARRIVAL_CHECK: z.looseObject({
    movementId: text,
    check: text,
    done: flag,
  }),
  RECORD_ARRIVAL_MODE: z.looseObject({
    movementId: text,
    arrivalMode: text,
  }),
  RECORD_AWAY_AT_EMERGENCY_DEPARTMENT: z.looseObject({
    admissionId: text,
    actingUnitId: text,
  }),
  RECORD_BED_MEETING_ACTION: z.looseObject({
    subject: bedMeetingSubject,
    action: text,
    owner: text,
    unitId: text.optional(),
    dueAt: number,
  }),
  RECORD_CARE_PLAN: z.looseObject({
    patientId: text,
    plan: object,
  }),
  RECORD_CARER_CALLBACK: z.looseObject({
    admissionId: text.optional(),
    movementId: text.optional(),
    bestAfter: number,
    actingUnitId: text.optional(),
  }),
  RECORD_CHIEF_PSYCHIATRIST_NOTIFIED: z.looseObject({
    actingUnitId: text.optional(),
    admissionId: text,
    notifiedAt: number,
  }),
  // Item 120: an optional 7-day follow-up result with the contact.
  RECORD_CLINICAL_CONTACT: z.looseObject({
    teamId: text,
    followUp: z.strictObject({ umrn: text, result: z.enum(CLINICAL_FOLLOW_UP_RESULTS) }).optional(),
  }),
  RECORD_COMMUNITY_TREATMENT_ORDER: z.looseObject({ patientId: text }),
  RECORD_COUNTRY_EXTENSION: z.looseObject({
    paperExpiresAt: number.optional(),
    movementId: text,
  }),
  RECORD_CREW_TIMES: z.looseObject({
    movementId: text,
    crewArrivedAt: number.optional(),
    crewHandedOverAt: number.optional(),
    crewReleasedAt: number.optional(),
  }),
  RECORD_DIRECTORY_CHECK: z.looseObject({ entryId: text }),
  // Clinical sitting 26 Dec 2026, Q13: where a person lost on the way was found.
  RECORD_FOUND_AFTER_TRANSPORT: z.looseObject({ movementId: text, place: text }),
  RECORD_DISCHARGE_CHECK: z.looseObject({
    actingUnitId: text.optional(),
    admissionId: text,
    item: text,
    state: text,
  }),
  RECORD_DISCHARGE_DEPENDENCY: z.looseObject({
    releaseId: text,
    actingUnitId: text,
    kind: text,
    owner: text,
    state: text,
  }),
  RECORD_DISCHARGE_PLAN_CHANGE: z.looseObject({
    releaseId: text,
    actingUnitId: text,
    expectedAt: number.optional(),
    leavingDestination: text.optional(),
  }),
  RECORD_DIVERSION: z.looseObject({
    movementId: text,
    reason: text,
    place: text,
    // FE-02: the new destination, and the flag that changes it on a journey already diverted.
    destination: text.optional(),
    changeDestination: z.literal(true).optional(),
  }),
  RECORD_DOWNTIME_PACK_PRINTED: z.looseObject({ unitIds: z.array(text) }),
  RECORD_ED_MEDICAL_DETERIORATION: z.looseObject({
    movementId: text,
    actingPlaceId: text,
  }),
  RECORD_ED_OUTCOME: z.looseObject({
    movementId: text,
    outcome: text,
  }),
  RECORD_ED_PRESENTATION: z.looseObject({
    movementId: text,
    presentations: z.array(text),
  }),
  RECORD_ESCALATION_CALL: z.looseObject({
    movementId: text,
    step: number,
    roleCalled: text,
    outcome: text,
    planOwner: text.optional(),
  }),
  RECORD_EXAMINATION: z.looseObject({
    movementId: text,
    outcome: text,
    examined: object.optional(),
    ...lateEntry,
  }),
  RECORD_AFTER_EXAMINATION: z.looseObject({
    movementId: text,
    decision: text,
  }),
  // Clinical sitting 26 Dec 2026, Q11: corrections. The reducer checks the desk, the list and the times.
  CORRECT_EXAMINATION: z.looseObject({
    movementId: text,
    expectedAt: number,
    expectedOutcome: text,
    outcome: text,
    at: number,
    examined: object.optional(),
    reason: z.enum(ENTRY_CORRECTION_REASONS),
  }),
  CORRECT_RESTRICTIVE_PRACTICE: z.looseObject({
    unitId: text,
    actingUnitId: text.optional(),
    episodeId: text,
    expectedStartedAt: number,
    expectedEndedAt: number.nullable(),
    practice: text,
    startedAt: number,
    endedAt: number.optional(),
    reason: z.enum(ENTRY_CORRECTION_REASONS),
  }),
  CORRECT_WARD_INCIDENT: z.looseObject({
    unitId: text,
    actingUnitId: text.optional(),
    incidentId: text,
    expectedAt: number,
    category: text,
    at: number,
    reason: z.enum(ENTRY_CORRECTION_REASONS),
  }),
  // Q28g: where the person, or their family, want them to be.
  RECORD_PLACE_WISH: z.looseObject({
    patientId: text,
    side: z.enum(PLACE_WISH_SIDES),
    choice: z.enum(PLACE_WISHES),
  }),
  RECORD_FOLLOW_UP_REPLY: z.looseObject({
    actingTeamId: text.optional(),
    admissionId: text,
    reply: text,
    declineReason: text.optional(),
  }),
  RECORD_HANDOVER_SIGN_OFF: z.looseObject({
    unitId: text.optional(),
    network: flag.optional(),
    openChecks: number.optional(),
  }),
  RECORD_HOME_SERVICE_RETURN: z.looseObject({
    admissionId: text,
    step: text,
    homeHospital: text.optional(),
    answer: text.optional(),
    prerequisites: z.array(text).optional(),
    nextReviewAt: number.optional(),
  }),
  RECORD_LEAVING: z.looseObject({
    admissionId: text,
    actingUnitId: text,
    leavingDestination: text,
    awaitingTransport: flag.optional(),
    alreadyLeftReason: z.enum(ALREADY_LEFT_REASONS).optional(),
    receivingUnitId: text.optional(),
    bedReadyNow: flag.optional(),
  }),
  RECORD_LEFT_DEPARTMENT: z.looseObject({ movementId: text }),
  RECORD_LEGAL_FORM_CODE: z.looseObject({
    movementId: text,
    formCode: text,
    after3EReason: text.optional(),
  }),
  RECORD_LEGAL_FORM_CONTINUATION: z.looseObject({
    movementId: text,
    actingUnitId: text.optional(),
    formCode: text,
    startedAt: number,
    region: text.optional(),
    ageBand: text.optional(),
    paperExpiresAt: number.optional(),
    after3EReason: text.optional(),
  }),
  RECORD_LEGAL_FORM_DETAILS: z.looseObject({
    movementId: text,
    formCode: text,
    madeBy: text.nullable().optional(),
    copyGiven: text.nullable().optional(),
    endedBy: text.nullable().optional(),
    consent: text.nullable().optional(),
    reviewBy: number.nullable().optional(),
    earlierFormIndex: number.optional(),
  }),
  RECORD_LEGAL_FORM_EXPIRY: z.looseObject({
    movementId: text,
    dueAt: number,
    correction: legalExpiryCorrection.optional(),
  }),
  RECORD_LEGAL_FORM_RECEIVED: z.looseObject({
    movementId: text,
    region: text.optional(),
    receivedAt: number.optional(),
    lateReason: z.enum(LATE_ENTRY_REASONS).optional(),
  }),
  RECORD_LEGAL_FORM_WRITTEN: z.looseObject({
    movementId: text,
    formCode: text,
    writtenAt: number,
    region: text.optional(),
    ageBand: text.nullable().optional(),
    paperExpiresAt: number.optional(),
    after3EReason: text.optional(),
    correctsEndedForm: z.boolean().optional(),
  }),
  RECORD_LOCAL_BED_SOUGHT: z.looseObject({ referralId: text }),
  RECORD_MOVEMENT_BLOCKER: z.looseObject({
    movementId: text,
    blocker: text,
  }),
  RECORD_MOVEMENT_GENDER: z.looseObject({
    movementId: text,
    gender: text,
  }),
  RECORD_MOVEMENT_MEDICAL_CLEARANCE: z.looseObject({
    movementId: text,
    cleared: flag,
    actingPlaceId: text.optional(),
  }),
  RECORD_NO_REFERRAL: z.looseObject({ movementId: text }),
  RECORD_OBSERVATION_LEVEL: z.looseObject({
    target: observationTarget,
    observation,
    expected: text.optional(),
  }),
  RECORD_OUTAGE_ENTRIES: z.looseObject({
    unitId: text,
    actingUnitId: text,
    item: z.enum(["admissions", "discharges", "moves", "beds"]),
    answer: z.enum(["entered", "none"]),
  }),
  RECORD_OUTAGE_WINDOW: z.looseObject({
    from: number,
    to: number,
  }),
  RECORD_PATIENT_DISCHARGE: z.looseObject({
    actingUnitId: text,
    admissionId: text,
    patientId: text,
    expectedGeneration: number,
    expectedRevision: number,
    leavingDestination: text,
    awaitingTransport: flag.optional(),
    alreadyLeftReason: z.enum(ALREADY_LEFT_REASONS).optional(),
    receivingUnitId: text.optional(),
    bedReadyNow: flag.optional(),
    ...lateEntry,
  }),
  // FLOW-17 (D-441 item 5): a UMRN that was to allocate later.
  RECORD_PATIENT_UMRN: z.looseObject({
    patientId: text,
    umrn: text,
  }),
  // R2-14-6 (Josh, 26 Dec 2026): a saved identity detail corrected.
  CORRECT_PATIENT_IDENTITY: z.looseObject({
    patientId: text,
    umrn: text,
    givenName: text,
    familyName: text,
    dateOfBirth: text,
    demoToday: text.optional(),
  }),
  RECORD_PSYCH_REVIEW_SEEN: z.looseObject({
    movementId: text,
    grade: text,
  }),
  RECORD_REFERRAL_COMMITMENT: z.looseObject({
    referralId: text,
    unitId: text,
    actingUnitId: text.optional(),
    step: text.optional(),
    promisedFor: number.optional(),
    nextCallbackAt: number.optional(),
  }),
  RECORD_REFERRER_WITHDRAWAL: z.looseObject({
    referralId: text,
    actingUnitId: text.optional(),
    actingPlaceId: text.optional(),
    destinationKind: text.optional(),
    reason: text.optional(),
  }),
  RECORD_RESTRICTION_REVIEW: z.looseObject({
    unitId: text,
    actingUnitId: text.optional(),
    restriction: text,
    reviewer: text,
    expectedAt: number,
  }),
  RECORD_RESTRICTIVE_PRACTICE_END: z.looseObject({
    unitId: text,
    actingUnitId: text.optional(),
    episodeId: text,
    endedAt: number,
    lateEntryReason: lateRestrictivePracticeEntry,
  }),
  RECORD_RESTRICTIVE_PRACTICE_FOLLOW_UP: z.looseObject({
    unitId: text,
    actingUnitId: text.optional(),
    episodeId: text,
    task: text,
    done: flag,
  }),
  RECORD_RESTRICTIVE_PRACTICE_START: z.looseObject({
    unitId: text,
    actingUnitId: text.optional(),
    admissionId: text,
    practice: text,
    startedAt: number,
    lateEntryReason: lateRestrictivePracticeEntry,
  }),
  RECORD_RETURNED_FROM_EMERGENCY_DEPARTMENT: z.looseObject({
    admissionId: text,
    actingUnitId: text,
  }),
  RECORD_SITE_HANDOVER_SIGN_OFF: z.looseObject({
    siteCode: text,
    shiftAt: number,
  }),
  RECORD_STAY_DISCHARGE_BLOCKER: z.looseObject({
    admissionId: text,
    actingUnitId: text,
    blocker: text,
  }),
  RECORD_SUPPORT_NOTIFICATION: z.looseObject({
    occasion: text,
    movementId: text.optional(),
    admissionId: text.optional(),
    party: text,
    outcome: text,
    who: text.optional(),
    contactedAt: number.optional(),
    reason: text.optional(),
  }),
  RECORD_TRANSPORT_CAD: z.looseObject({
    movementId: text,
    cadNumber: text,
    actingUnitId: text.optional(),
  }),
  // H-31 (5 Dec 2026): the reducer trims the name and holds it to 60 characters.
  RECORD_ORDER_SIGHTED: z.looseObject({
    movementId: text,
    formId: text,
    name: text.max(200),
  }),
  RECORD_TRANSPORT_NEED: z.looseObject({
    actingUnitId: text.optional(),
    actingPlaceId: text.optional(),
    movementId: text,
    needed: flag,
  }),
  RECORD_TRIAGE_SIGNED: z.looseObject({
    patientId: text,
    urgency: text,
    outcome: text,
    legal: text,
    review: text,
    riskFlags: z.array(text),
    problems: z.array(text),
    actions: z.array(text),
    venue: text.nullable(),
    referralType: text.nullable(),
  }),
  RECORD_TRIBUNAL_HEARING: z.looseObject({
    patientId: text,
    date: text,
    time: text.optional(),
  }),
  RECORD_TRIBUNAL_OUTCOME: z.looseObject({
    patientId: text,
    outcome: text,
  }),
  RECORD_WARD_DIAGNOSIS: z.looseObject({
    actingUnitId: text.optional(),
    admissionId: text,
    block: text,
  }),
  RECORD_WARD_INCIDENT: z.looseObject({
    unitId: text,
    actingUnitId: text.optional(),
    category: text,
    at: number,
  }),
  RECORD_WARD_INTAKE_CONSTRAINTS: z.looseObject({
    unitId: text,
    actingUnitId: text,
    codes: z.array(text),
  }),
  REFER_TO_COMMUNITY_TEAM: z.looseObject({
    movementId: text,
    team: text,
    reason: text.optional(),
    purpose: text.optional(),
  }),
  REFER_TO_UNITS: z.looseObject({
    movementId: text,
    unitIds: z.array(text),
    overrideReason: text.optional(),
    overrideSignOff: overrideSignOff.optional(),
    genderPlacementReason: text.optional(),
    genderPlacementChecked: flag.optional(),
    overCapReason: text.optional(),
  }),
  RELEASE_AND_REOPEN_SEARCH: z.looseObject({
    movementId: text,
    actingUnitId: text,
    reason: text,
  }),
  RELEASE_DIVERTED_BED: z.looseObject({
    movementId: text,
    actingUnitId: text.optional(),
  }),
  RELEASE_HELD_BED: z.looseObject({
    movementId: text,
    actingUnitId: text.optional(),
  }),
  RELEASE_INBOX_ITEM_OWNERSHIP: z.looseObject({ inboxItemId: text }),
  RELEASE_REFERRAL_BED: z.looseObject({
    referralId: text,
    unitId: text,
    actingUnitId: text.optional(),
  }),
  REOPEN_INBOX_ITEM: z.looseObject({ inboxItemId: text }),
  REOPEN_WARD_TO_ADMISSIONS: z.looseObject({
    unitId: text,
    actingUnitId: text.optional(),
  }),
  REPLY_BROADCAST_ALERT: z.looseObject({
    alertId: text,
    unitId: text,
    answer: text,
    beds: number.optional(),
    readyAt: number.optional(),
    reason: text.optional(),
  }),
  REQUEST_PSYCH_REVIEW: z.looseObject({ movementId: text }),
  REQUEST_REFERRAL_INFORMATION: z.looseObject({
    referralId: text,
    unitId: text,
    actingUnitId: text.optional(),
    needs: z.array(text),
  }),
  REVERT_BED_RELEASE: z.looseObject({
    releaseId: text,
    actingUnitId: text,
    waitingOn: text,
  }),
  SEND_RELEASE_SUPPORT_NOTICE: z.looseObject({
    releaseId: text,
    service: text,
    actingUnitId: text,
  }),
  SEND_WARD_BUZZ: z.looseObject({
    unitId: text,
    message: text,
    urgent: flag.optional(),
  }),
  SET_ARRIVAL_DETAILS: z.looseObject({
    actingUnitId: text.optional(),
    movementId: text,
    arrivalMode: text,
    trackingNumber: text.optional(),
    estimatedArrivalAt: number,
  }),
  SET_BED_PREPARATION: z.looseObject({
    releaseId: text,
    actingUnitId: text,
    preparing: flag,
    note: text.optional(),
  }),
  SET_CLINICALLY_READY: z.looseObject({
    actingUnitId: text.optional(),
    admissionId: text,
    ready: clinicallyReady.nullable(),
  }),
  SET_CULTURAL_SUPPORT_REQUEST: z.looseObject({
    patientId: text,
    request: text.nullable(),
  }),
  SET_DISCHARGE_BARRIER: z.looseObject({
    actingUnitId: text.optional(),
    admissionId: text,
    barrier: text.nullable(),
    blocker: text.nullable().optional(),
    readyReason: text.optional(),
  }),
  SET_HOLD_UP_CHASE: z.looseObject({
    actingUnitId: text,
    admissionId: text,
    owner: text.nullable(),
    chaseBy: number.nullable(),
  }),
  RECORD_HOLD_UP_CHASED: z.looseObject({ actingUnitId: text, admissionId: text }),
  SET_INTAKE_WINDOW: z.looseObject({
    unitId: text,
    actingUnitId: text.optional(),
    intake: intakeWindow.nullable(),
  }),
  SET_SECLUSION_ROOM_STATUS: z.looseObject({
    unitId: text,
    actingUnitId: text.optional(),
    status: text,
  }),
  SET_SITE_FEATURE_SWITCH: z.looseObject({
    siteCode: text,
    feature: text,
    off: flag,
    byAccessAdmin: flag.optional(),
  }),
  SET_STEP_DOWN_CANDIDATE: z.looseObject({
    actingUnitId: text.optional(),
    admissionId: text,
    stepDownCandidate: flag,
  }),
  SNOOZE_INBOX_ITEM: z.looseObject({
    inboxItemId: text,
    until: number,
    reason: text,
  }),
  STAND_DOWN_BROADCAST_ALERT: z.looseObject({
    alertId: text,
    stoodDownByRole: text.optional(),
  }),
  STEP_BACK_STAGE: z.looseObject({
    movementId: text,
    to: text,
    reason: text,
  }),
  STOP_TRANSPORT: z.looseObject({
    movementId: text,
    reason: text,
    whereabouts: text,
  }),
  TAKE_INBOX_ITEM_OWNERSHIP: z.looseObject({ inboxItemId: text }),
  TRANSPORT_ACCEPTED: z.looseObject({ movementId: text, happenedAt: number.optional() }),
  UNDO_ABSENT_WITHOUT_LEAVE: z.looseObject({
    recordSeq: number.optional(),
    admissionId: text,
    actingUnitId: text.optional(),
  }),
  UNDO_ACCEPT_IN_PRINCIPLE: z.looseObject({
    recordSeq: number.optional(),
    movementId: text,
    actingUnitId: text.optional(),
  }),
  UNDO_AUDIT_REVIEW: z.looseObject({
    reviewId: text,
    expectedGeneration: number,
  }),
  UNDO_BED_MEETING_ACTION: z.looseObject({
    recordSeq: number.optional(),
    subject: bedMeetingSubject,
    action: text,
    actingUnitId: text.optional(),
  }),
  UNDO_BED_STEP: z.looseObject({
    recordSeq: number.optional(),
    actingUnitId: text.optional(),
    leaveBedId: text.optional(),
    unitId: text.optional(),
    bedNumber: number.optional(),
    episodeId: text.optional(),
  }),
  UNDO_DEPARTURE: z.looseObject({
    recordSeq: number.optional(),
    admissionId: text,
    actingUnitId: text.optional(),
  }),
  UNDO_ED_STEP: z.looseObject({
    recordSeq: number.optional(),
    movementId: text.optional(),
    referralId: text.optional(),
    actingUnitId: text.optional(),
  }),
  UNDO_FLAG_RETURN_EARLY: z.looseObject({
    recordSeq: number.optional(),
    admissionId: text,
  }),
  UNDO_HANDOVER_SIGN_OFF: z.looseObject({
    unitId: text.optional(),
    recordSeq: number.optional(),
  }),
  UNDO_LEGAL_FORM_RECORD: z.looseObject({
    recordSeq: number.optional(),
    movementId: text,
  }),
  UNDO_PATIENT_RECORD: z.looseObject({
    recordSeq: number.optional(),
    patientId: text,
  }),
  UNDO_PLACE_IN_BED: z.looseObject({
    recordSeq: number.optional(),
    admissionId: text,
    actingUnitId: text.optional(),
  }),
  UNDO_ASK_MORE_WARDS: z.looseObject({
    recordSeq: number.optional(),
    referralId: text,
  }),
  UNDO_REFER_TO_UNITS: z.looseObject({
    recordSeq: number.optional(),
    movementId: text,
  }),
  UNDO_REFERRAL_DECISION: z.looseObject({
    recordSeq: number.optional(),
    referralId: text,
    actingUnitId: text.optional(),
  }),
  UNDO_RELEASE_STEP: z.looseObject({
    recordSeq: number.optional(),
    actingUnitId: text.optional(),
    movementId: text.optional(),
    plannedAdmissionId: text.optional(),
    releaseId: text.optional(),
  }),
  UNDO_REPATRIATION: z.looseObject({
    recordSeq: number.optional(),
    admissionId: text,
  }),
  UNDO_SITE_HANDOVER_SIGN_OFF: z.looseObject({
    siteCode: text,
    recordSeq: number.optional(),
  }),
  UNDO_SUPPORT_NOTIFICATION: z.looseObject({
    recordSeq: number.optional(),
    movementId: text.optional(),
    admissionId: text.optional(),
  }),
  UNDO_TRANSPORT_STEP: z.looseObject({
    recordSeq: number.optional(),
    movementId: text,
    actingUnitId: text.optional(),
  }),
  UNDO_WARD_DECLINE: z.looseObject({
    recordSeq: number.optional(),
    movementId: text,
    actingUnitId: text.optional(),
  }),
  UNSNOOZE_INBOX_ITEM: z.looseObject({ inboxItemId: text }),
  UPLOAD_PATIENT_FORM: z.looseObject({
    movementId: text,
    formName: text,
    fileType: text.optional(),
    fileName: text.optional(),
    sizeBytes: number.optional(),
  }),
  WITHDRAW_ACCEPTANCE: z.looseObject({
    movementId: text,
    reason: text,
  }),
  WITHDRAW_REFERRAL: z.looseObject({
    movementId: text,
    actingPlaceId: text.optional(),
  }),
  WITHDRAW_WARD_REQUEST: z.looseObject({
    movementId: text,
    unitId: text,
    reason: text,
  }),
} satisfies Partial<Record<WardFlowEvent["type"], z.ZodType>>;
