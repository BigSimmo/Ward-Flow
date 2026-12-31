import { AFTER_EXAMINATION_LABEL } from "@/components/ward-management/ward-after-examination";
import { newDestinationLine } from "@/components/ward-management/ward-diversion-destination";
import { acceptedByPhone, withWardRang } from "@/components/ward-management/ward-rang";
import {
  observationSummary,
  sameObservation,
  type Observation,
  type ObservationChange,
} from "@/components/ward-management/ward-observation";
import type { Admission } from "@/components/ward-management/ward-admissions";
import { isHistoryLine, type AuditEvent } from "@/components/ward-management/ward-audit";
import { historyActorLabel, historyLineWording } from "@/components/ward-management/ward-history-lines";
import {
  historyFactsText,
  lineFactsOf,
  typedHistoryFacts,
  type HistoryFact,
} from "@/components/ward-management/ward-history-facts";
import {
  TRANSPORT_EXCEPTION_GAP_LABELS,
  TRANSPORT_EXCEPTION_REASON_LABELS,
} from "@/components/ward-management/ward-transport-checks";
import {
  changeReasonLabels,
  legalFormReceiptCorrectionReasonLabels,
  withdrawalReasonLabels,
} from "@/components/ward-management/ward-change-reasons";
import {
  clockZoneLabel,
  formatSheetMoment,
  perthDayLabel,
  type ClockZoneLabel,
  type Instant,
} from "@/components/ward-management/ward-clock";
import { enteredOfflineNote, type EventLogEntry } from "@/components/ward-management/ward-event-log";
import { arrivalTimeCheckWords, crewArrivalWords } from "@/components/ward-management/ward-crew-arrival-time";
import { correctionReasonLabel } from "@/components/ward-management/ward-correction-lines";
import { EXAMINER_LABEL } from "@/components/ward-management/ward-examination-record";
import { enteredLateNote, readHappenedAt, readLateReason } from "@/components/ward-management/ward-entered-late";
import { WARD_FLOW_ROLE_LABELS, type WardFlowRole } from "@/components/ward-management/ward-flow-roles";
import {
  eventHistoryWording,
  isTransportDelivery,
  transportDeliveredWording,
} from "@/components/ward-management/ward-history";
import { legalFormName } from "@/components/ward-management/ward-legal-forms";
import { stepBackReasonLabels, type Movement, type Referral, type Unit } from "@/components/ward-management/ward-model";
import { escortText } from "@/components/ward-management/ward-model-movement-parts";
import type { Patient } from "@/components/ward-management/ward-patients";
import { COMMUNITY_DECLINE_REASON_LABELS, DECLINE_REASON_LABELS } from "@/components/ward-management/ward-referrals";
import { createPatientResolver } from "@/components/ward-management/ward-patient-resolver";
import { stageCopy } from "@/components/ward-management/ward-stage-copy";
import { declineReasonLabels } from "@/components/ward-management/movements/movement-workspace-derivations";
import { csvCell } from "@/components/ward-management/statistics/statistics-csv";
import { originName } from "@/components/ward-management/ward-movement-origin";

/**
 * PIR CHRONOLOGY (Reports build, 9 Oct 2026, #157): every recorded fact about one synthetic person, in time order, for a
 * post-incident review. Read-only. It joins the person to their own referrals, movements and
 * admissions, then reads three sources that already exist:
 *
 *   - "Record": the history arrays the reducer keeps on each record (stage, legal status, urgency,
 *     declines, overrides, withdrawals, unwinds, typed legal-form times, ward stay facts). These
 *     include the seeded history, so the chronology is not empty before anyone acts.
 *   - "Audit": the coordinator-only session audit trail, which adds refusals and before/after state.
 *     `null` when the reader may not see it; the screen says so.
 *   - "Session log": the in-memory event log, for an act this session that neither source above
 *     already shows at the same moment (a refused attempt, a transport step).
 *
 * Times are only ever ones the prototype recorded or a person typed. Nothing is computed, and a
 * fact with no time says "Not recorded".
 */

export type ChronologySource = "Record" | "Audit" | "Session log";

export type ChronologyRow = {
  key: string;
  /** When it happened, if that differs from when it was written down or is a typed time. */
  occurredAt: Instant | null;
  /** When the prototype wrote it down. */
  recordedAt: Instant | null;
  who: string;
  action: string;
  /** The kind of record it belongs to: Movement, Referral or Admission. Never an id on screen. */
  record: string;
  before: string;
  after: string;
  /** A chosen override or change reason. Empty when none applies. */
  reason: string;
  source: ChronologySource;
};

export type ChronologyInput = {
  personId: string;
  patients: readonly Patient[];
  movements: readonly Movement[];
  referrals: readonly Referral[];
  admissions: readonly Admission[];
  units: readonly Unit[];
  /** The coordinator's audit read, or `null` when it was denied. */
  auditEvents: readonly AuditEvent[] | null;
  eventLog: readonly EventLogEntry[];
  /** Day 0 of the session, so a typed time can be written as a date. */
  dayZero: Date;
  /** The board's clock words (`useClockZoneLabel`, F-113); the demo's "demo time" when not given. */
  zone?: ClockZoneLabel;
};

export type PatientChronology = {
  patient: Patient | undefined;
  recordIds: { movements: string[]; referrals: string[]; admissions: string[] };
  rows: ChronologyRow[];
  auditIncluded: boolean;
};

const NOT_RECORDED = "Not recorded";

function whoLabel(by: string | null | undefined): string {
  if (!by) return NOT_RECORDED;
  return WARD_FLOW_ROLE_LABELS[by as WardFlowRole] ?? by;
}

/** Every reason code's words, as one `Map`, so a recorded string is looked up, never used as a key. */
const REASON_LABELS: ReadonlyMap<string, string> = new Map(
  [
    COMMUNITY_DECLINE_REASON_LABELS,
    DECLINE_REASON_LABELS,
    withdrawalReasonLabels,
    stepBackReasonLabels,
    declineReasonLabels,
    legalFormReceiptCorrectionReasonLabels,
    changeReasonLabels,
  ].flatMap((labels): [string, string][] => Object.entries(labels)),
);

/** A reason code in words. A reason that is already a sentence (override reasons) is returned as is. */
export function reasonLabel(reason: string | null | undefined): string {
  if (!reason) return "";
  return REASON_LABELS.get(reason) ?? reason;
}

function finite(value: Instant | null | undefined): Instant | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

const UNWIND_LABELS: Record<Movement["unwinds"][number]["kind"], string> = {
  pull_released: "Pulled bed released",
  transport_cancelled: "Transport cancelled",
  stage_corrected: "Stage stepped back",
  acceptance_withdrawn: "Acceptance withdrawn",
};

const EXAMINATION_LABELS: Record<NonNullable<Movement["examination"]>["outcome"], string> = {
  inpatient_order: "Inpatient order",
  community_order: "Community order",
  // D-170 item 3: an examination is never "revoked"; the stored code stays.
  revoked: "No treatment order made",
  further_examination_ordered: "Further examination ordered",
};

function stageLabel(stage: Movement["stage"] | undefined): string {
  return stage ? (stageCopy[stage]?.label ?? stage) : "";
}

/**
 * The person's own records. Identity is resolved only through the archived D-14-authorised resolver
 * (`ward-patient-resolver.ts`), which attributes a record to a person through its explicit,
 * unambiguous links and nothing else; this module never reads the patient link itself.
 */
export function patientRecordIds(
  patientId: string,
  patients: readonly Patient[],
  movements: readonly Movement[],
  referrals: readonly Referral[],
  admissions: readonly Admission[],
): PatientChronology["recordIds"] {
  const resolve = createPatientResolver({ patients, referrals, movements });
  const belongs = (record: Movement | Referral | Admission) => resolve(record).patient?.id === patientId;
  return {
    movements: movements.filter(belongs).map((movement) => movement.id),
    referrals: referrals.filter(belongs).map((referral) => referral.id),
    admissions: admissions.filter(belongs).map((admission) => admission.id),
  };
}

/** The ids of everyone with at least one record of their own, resolving each record once. */
export function patientIdsWithRecords(
  patients: readonly Patient[],
  movements: readonly Movement[],
  referrals: readonly Referral[],
  admissions: readonly Admission[],
): ReadonlySet<string> {
  const resolve = createPatientResolver({ patients, referrals, movements });
  const ids = new Set<string>();
  for (const record of [...movements, ...referrals, ...admissions]) {
    const id = resolve(record).patient?.id;
    if (id !== undefined) ids.add(id);
  }
  return ids;
}

/** Internally a draft's `record` is "<kind> <id>", so rows can be matched to their record. */
type RowDraft = Omit<ChronologyRow, "key" | "source" | "before" | "after" | "reason" | "occurredAt"> &
  Partial<Pick<ChronologyRow, "before" | "after" | "reason" | "occurredAt">> & {
    /** The event types that write this row, so a session-log entry for the same act is not repeated. */
    eventTypes?: readonly string[];
    matchingRecords?: readonly string[];
    observationAccepted?: boolean;
  };

/** Every reducer case that appends to `Movement.stageChanges` (`ward-flow-reducer.ts`). */
const STAGE_EVENTS = [
  "REFER_TO_UNITS",
  "ACCEPT_IN_PRINCIPLE",
  "PULL_PATIENT",
  "DECLINE",
  "HANDOVER_READY",
  "PATIENT_COLLECTED",
  "PATIENT_ARRIVED",
  "RELEASE_PULL",
  "STEP_BACK_STAGE",
  "WITHDRAW_ACCEPTANCE",
  "RECORD_ED_MEDICAL_DETERIORATION",
] as const;

/**
 * Which event types write each record row, by the row's action. A session-log entry is a repeat
 * only when it is the same record, the same minute AND one of these types: a different act in the
 * same minute (a transport step beside a stage change) still gets its own row.
 */
const ACTION_EVENT_TYPES: ReadonlyMap<string, readonly string[]> = new Map<string, readonly string[]>(
  Object.entries({
    "Placement request opened": ["RAISE_REFERRAL", "RECORD_ARRIVED_IN_DEPARTMENT"],
    "Referred to wards": ["REFER_TO_UNITS"],
    "Stage changed": STAGE_EVENTS,
    "Hold-up note removed": ["PULL_PATIENT"],
    "Legal status changed": ["CHANGE_LEGAL_STATUS"],
    "Urgency changed": ["CHANGE_URGENCY"],
    "Marked urgent": ["FLAG_MOVEMENT_URGENT"],
    "Urgent mark cleared": ["CLEAR_MOVEMENT_URGENT_FLAG"],
    "Placement override": ["REFER_TO_UNITS", "PULL_PATIENT", "ACCEPT_IN_PRINCIPLE", "ACCEPT_REFERRAL"],
    "Placed after checking with the ward": ["REFER_TO_UNITS", "PULL_PATIENT", "ACCEPT_IN_PRINCIPLE"],
    "Ward declined": ["DECLINE"],
    "Ward request withdrawn": ["WITHDRAW_REFERRAL", "WITHDRAW_WARD_REQUEST"],
    Accepted: ["ACCEPT_IN_PRINCIPLE"],
    "Pulled bed released": ["RELEASE_PULL", "RELEASE_AND_REOPEN_SEARCH"],
    "Transport cancelled": ["CANCEL_TRANSPORT"],
    "Stage stepped back": ["STEP_BACK_STAGE"],
    "Acceptance withdrawn": ["WITHDRAW_ACCEPTANCE"],
    Escalated: ["RECORD_ESCALATION"],
    "Examination outcome recorded": ["RECORD_EXAMINATION"],
    "Decision after the examination recorded": ["RECORD_AFTER_EXAMINATION"],
    "Medical clearance recorded": ["RECORD_MOVEMENT_MEDICAL_CLEARANCE", "RECORD_MEDICAL_CLEARANCE"],
    "Form extension recorded": ["RECORD_COUNTRY_EXTENSION", "RECORD_LEGAL_FORM_EXPIRY"],
    "Form end time recorded": ["RECORD_LEGAL_FORM_EXPIRY", "RECORD_LEGAL_FORM_CONTINUATION"],
    "Form receipt time corrected": ["CORRECT_LEGAL_FORM_RECEIPT"],
    "Arrival details recorded": ["SET_ARRIVAL_DETAILS"],
    "Arrival details updated": ["SET_ARRIVAL_DETAILS"],
    "Left the emergency department": ["RECORD_LEFT_DEPARTMENT"],
    "Movement closed": ["PATIENT_ARRIVED", "WITHDRAW_REFERRAL", "RECORD_ED_OUTCOME"],
    "Referral raised": ["RECEIVE_REFERRAL", "RAISE_REFERRAL"],
    "Referral accepted": ["ACCEPT_REFERRAL"],
    "Referral declined": ["DECLINE_REFERRAL"],
    "Referral cancelled": ["ACCEPT_REFERRAL"],
    "Transport need recorded": ["RECORD_TRANSPORT_NEED"],
    "Transport booked": ["BOOK_TRANSPORT"],
    "Transport accepted": ["TRANSPORT_ACCEPTED"],
    "Transport on the way to collect": ["TRANSPORT_EN_ROUTE"],
    "Patient collected by transport": ["PATIENT_COLLECTED"],
    "Transport diverted": ["RECORD_DIVERSION"],
    "Transport stopped": ["STOP_TRANSPORT"],
    "Person lost on the way found": ["RECORD_FOUND_AFTER_TRANSPORT"],
    "Transport job closed": [
      "WITHDRAW_REFERRAL",
      "RECORD_EXAMINATION",
      "RECORD_AFTER_EXAMINATION",
      "STOP_TRANSPORT",
      "RELEASE_DIVERTED_BED",
    ],
    "Document recorded": ["UPLOAD_PATIENT_FORM"],
    "Referral withdrawn by referrer": ["RECORD_REFERRER_WITHDRAWAL"],
    "Bed pulled": ["PULL_PATIENT"],
    "Arrived on ward": ["PATIENT_ARRIVED"],
    "Expected discharge date set": ["UPDATE_EXPECTED_DISCHARGE"],
    "Expected discharge date changed": ["UPDATE_EXPECTED_DISCHARGE"],
    "Discharge confirmed": ["RECORD_PATIENT_DISCHARGE"],
    "Follow-up recorded": ["RECORD_ADMISSION_FOLLOW_UP"],
    "Left the ward": ["RECORD_LEAVING", "RECORD_PATIENT_DISCHARGE"],
  }),
);

/** Preserve typed review changes as well as level changes. */
function observationText(observation: Observation, dayZero: Date, zone: ClockZoneLabel): string {
  return `${observationSummary(observation)}; review ${observation.reviewAt === null ? "not recorded" : formatSheetMoment(observation.reviewAt, dayZero, { includeYearAndZone: true, zone })}`;
}

function observationRows(
  movements: readonly Movement[],
  admissions: readonly Admission[],
  dayZero: Date,
  zone: ClockZoneLabel,
): RowDraft[] {
  const rows: RowDraft[] = [];
  const sameChange = (a: ObservationChange, b: ObservationChange) =>
    a.at === b.at && sameObservation(a.from, b.from) && sameObservation(a.to, b.to);
  const add = (record: string, change: ObservationChange, matchingRecords: string[] = [record]) =>
    rows.push({
      record,
      matchingRecords,
      recordedAt: finite(change.at),
      who: NOT_RECORDED,
      action: "Observation level changed",
      before: observationText(change.from, dayZero, zone),
      after: observationText(change.to, dayZero, zone),
      eventTypes: ["RECORD_OBSERVATION_LEVEL"],
    });
  for (const movement of movements) {
    for (const change of movement.observationChanges ?? []) add(`Movement ${movement.id}`, change);
  }
  for (const admission of admissions) {
    const movement = movements.find(
      (candidate) => candidate.admissionId === admission.id || admission.movementId === candidate.id,
    );
    // Pair mirrored entries one for one. Equal transitions repeated in one minute remain separate changes.
    const unmatched = [...(movement?.observationChanges ?? [])];
    for (const change of admission.observationChanges ?? []) {
      const index = unmatched.findIndex((candidate) => sameChange(candidate, change));
      if (index < 0 || !movement) add(`Admission ${admission.id}`, change);
      else {
        unmatched.splice(index, 1);
        const row = rows.find(
          (candidate) =>
            candidate.record === `Movement ${movement.id}` &&
            candidate.recordedAt === change.at &&
            candidate.before === observationText(change.from, dayZero, zone) &&
            candidate.after === observationText(change.to, dayZero, zone) &&
            !candidate.matchingRecords?.includes(`Admission ${admission.id}`),
        );
        if (row) row.matchingRecords = [...(row.matchingRecords ?? []), `Admission ${admission.id}`];
      }
    }
  }
  return rows;
}

function movementRows(movement: Movement, units: readonly Unit[], dayZero: Date, zone: ClockZoneLabel): RowDraft[] {
  const unitName = (id: string | undefined) => (id ? (units.find((unit) => unit.id === id)?.name ?? id) : "");
  const record = `Movement ${movement.id}`;
  const rows: RowDraft[] = [];
  const add = (row: Omit<RowDraft, "record">) => rows.push({ record, ...row });

  add({
    recordedAt: finite(movement.openedAt),
    who: NOT_RECORDED,
    action: "Placement request opened",
    after: originName(movement) ?? movement.originEdId,
  });
  if (finite(movement.referredAt) !== null && movement.referredUnitIds.length > 0) {
    add({
      recordedAt: finite(movement.referredAt),
      who: NOT_RECORDED,
      action: "Referred to wards",
      after: movement.referredUnitIds.map(unitName).join(", "),
    });
  }
  for (const change of movement.stageChanges) {
    add({
      recordedAt: finite(change.at),
      who: whoLabel(change.by),
      action: "Stage changed",
      before: stageLabel(change.from),
      after: stageLabel(change.to),
      reason: reasonLabel(change.reason),
    });
    if (change.clearedHoldUp !== undefined)
      add({
        recordedAt: finite(change.at),
        who: whoLabel(change.by),
        action: "Hold-up note removed",
        before: change.clearedHoldUp,
      });
  }
  for (const change of movement.statusChanges) {
    add({
      ...(change.recordedAt === undefined ? {} : { occurredAt: finite(change.at) }),
      recordedAt: finite(change.recordedAt ?? change.at),
      who: whoLabel(change.by),
      action: "Legal status changed",
      before: change.from,
      after: change.to,
      reason: reasonLabel(change.reason),
    });
  }
  for (const change of movement.urgencyChanges) {
    add({
      recordedAt: finite(change.at),
      who: whoLabel(change.by),
      action: "Urgency changed",
      before: `Urgency ${change.from}`,
      after: `Urgency ${change.to}`,
      reason: reasonLabel(change.reason),
    });
  }
  for (const flag of movement.urgentFlagHistory ?? []) {
    add({
      recordedAt: finite(flag.raisedAt),
      who: whoLabel(flag.raisedBy),
      action: "Marked urgent",
      reason: reasonLabel(flag.reason),
    });
    if (finite(flag.clearedAt) !== null) {
      add({ recordedAt: finite(flag.clearedAt), who: whoLabel(flag.clearedBy), action: "Urgent mark cleared" });
    }
  }
  for (const override of movement.overrides) {
    add({
      recordedAt: finite(override.at),
      who: whoLabel(override.by),
      action: "Placement override",
      after: override.unitIds.map(unitName).join(", "),
      reason: override.reason,
    });
  }
  for (const placement of movement.genderPlacements ?? []) {
    add({
      recordedAt: finite(placement.at),
      who: whoLabel(placement.by),
      action: "Placed after checking with the ward",
      after: placement.unitIds.map(unitName).join(", "),
      reason: reasonLabel(placement.reason),
    });
  }
  for (const decline of movement.declines) {
    add({
      recordedAt: finite(decline.at),
      who: NOT_RECORDED,
      action: "Ward declined",
      after: unitName(decline.unitId),
      reason: reasonLabel(decline.reason),
    });
  }
  for (const withdrawal of movement.withdrawnReferrals) {
    add({
      recordedAt: finite(withdrawal.at),
      who: NOT_RECORDED,
      action: "Ward request withdrawn",
      after: unitName(withdrawal.unitId),
      reason: reasonLabel(withdrawal.detail ?? withdrawal.reason),
    });
  }
  if (movement.acceptedUnitId && finite(movement.acceptedAt) !== null) {
    add({
      recordedAt: finite(movement.acceptedAt),
      who: NOT_RECORDED,
      action: "Accepted",
      after: withWardRang(unitName(movement.acceptedUnitId), acceptedByPhone(movement)),
    });
  }
  for (const unwind of movement.unwinds) {
    add({
      recordedAt: finite(unwind.at),
      who: whoLabel(unwind.by),
      action: UNWIND_LABELS[unwind.kind],
      after: unitName(unwind.unitId),
      reason: reasonLabel(unwind.reason),
    });
  }
  if (movement.escalation) {
    add({
      recordedAt: finite(movement.escalation.at),
      who: NOT_RECORDED,
      action: "Escalated",
      after: movement.escalation.contact,
    });
  }
  for (const examination of [
    ...(movement.supersededExaminations ?? []),
    ...(movement.examination ? [movement.examination] : []),
  ]) {
    add({
      ...(examination.recordedAt === undefined ? {} : { occurredAt: finite(examination.at) }),
      recordedAt: finite(examination.recordedAt ?? examination.at),
      who: examination.enteredBy ? whoLabel(examination.enteredBy.by) : NOT_RECORDED,
      action: "Examination outcome recorded",
      after: [
        EXAMINATION_LABELS[examination.outcome],
        ...(examination.examined?.by ? [`examined by: ${EXAMINER_LABEL[examination.examined.by]}`] : []),
        ...(examination.examined?.at === undefined
          ? []
          : [`examined at ${chronologyTime(finite(examination.examined.at), dayZero, zone)}`]),
      ].join(", "),
      ...(examination.lateReason ? { reason: examination.lateReason } : {}),
    });
    if (examination.afterwards)
      add({
        recordedAt: finite(examination.afterwards.at),
        who: whoLabel(examination.afterwards.by),
        action: "Decision after the examination recorded",
        after: AFTER_EXAMINATION_LABEL[examination.afterwards.decision],
      });
  }
  // Q11 (clinical sitting 26 Dec 2026): each correction with what the entry said before.
  for (const [index, correction] of (movement.examinationCorrections ?? []).entries()) {
    const next = movement.examinationCorrections?.[index + 1]?.previous ?? movement.examination;
    const words = (facts: typeof next) =>
      facts ? `${EXAMINATION_LABELS[facts.outcome]}, ${chronologyTime(finite(facts.at), dayZero, zone)}` : undefined;
    add({
      recordedAt: finite(correction.at),
      who: whoLabel(correction.by),
      action: "Examination corrected",
      before: words(correction.previous),
      after: words(next),
      reason: correction.reason,
    });
  }
  if (movement.medicalClearance) {
    add({
      recordedAt: finite(movement.medicalClearance.at),
      who: NOT_RECORDED,
      action: "Medical clearance recorded",
      after: movement.medicalClearance.cleared ? "Cleared" : "Not cleared",
    });
  }
  if (movement.legalForm) {
    const form = legalFormName(movement.legalForm);
    if (finite(movement.formedAt) !== null) {
      add({
        occurredAt: finite(movement.formedAt),
        recordedAt: null,
        who: NOT_RECORDED,
        action: "Legal form made (typed time)",
        after: form,
      });
    }
    if (finite(movement.legalFormReceivedAt) !== null) {
      add({
        occurredAt: finite(movement.legalFormReceivedAt),
        recordedAt: null,
        who: NOT_RECORDED,
        action: "Legal form received (typed time)",
        after: form,
      });
    }
  }
  for (const expiry of movement.legalFormExpiryHistory ?? []) {
    // MR-09 and R2-14-8 (26 Dec 2026): a corrected end time shows the old one and why.
    const corrected =
      expiry.basis === "correction"
        ? movement.legalFormExpiryCorrections?.find((row) => row.at === expiry.at && row.dueAt === expiry.dueAt)
        : undefined;
    add({
      recordedAt: finite(expiry.at),
      who: whoLabel(expiry.by),
      action:
        expiry.basis === "correction"
          ? "Form end time corrected"
          : expiry.basis === "extension"
            ? "Form extension recorded"
            : "Form end time recorded",
      ...(corrected
        ? {
            before: `Typed end time ${formatSheetMoment(corrected.previousDueAt, dayZero, { includeYearAndZone: true, zone })}`,
            reason: correctionReasonLabel(corrected.reason),
          }
        : {}),
      after: `Typed end time ${formatSheetMoment(expiry.dueAt, dayZero, { includeYearAndZone: true, zone })}`,
    });
  }
  for (const correction of movement.legalFormReceiptCorrections ?? []) {
    add({
      recordedAt: finite(correction.at),
      who: whoLabel(correction.by),
      action: "Form receipt time corrected",
      before: chronologyTime(finite(correction.receivedAt), dayZero, zone),
      after: "Cleared",
      reason: reasonLabel(correction.reason),
    });
  }
  if (movement.arrivalDetails) {
    add({
      recordedAt: finite(movement.arrivalDetails.recordedAt),
      who: whoLabel(movement.arrivalDetails.recordedBy),
      action: "Arrival details recorded",
    });
    // Only the latest edit is kept on the record, so earlier edits between the two are not listed.
    if (movement.arrivalDetails.updatedAt !== undefined) {
      add({
        recordedAt: finite(movement.arrivalDetails.updatedAt),
        who: whoLabel(movement.arrivalDetails.updatedBy),
        action: "Arrival details updated",
      });
    }
  }
  if (movement.transportNeed) {
    add({
      recordedAt: finite(movement.transportNeed.at),
      who: NOT_RECORDED,
      action: "Transport need recorded",
      after: movement.transportNeed.needed ? "Needed" : "Not needed",
    });
  }
  rows.push(...transportRows(movement, record, dayZero, unitName(movement.acceptedUnitId), zone));
  for (const form of movement.uploadedForms ?? []) {
    add({
      recordedAt: finite(form.uploadedAt),
      who: whoLabel(form.uploadedBy),
      action: "Document recorded",
      after: form.formName,
    });
  }
  if (finite(movement.leftDepartmentAt) !== null) {
    add({ recordedAt: finite(movement.leftDepartmentAt), who: NOT_RECORDED, action: "Left the emergency department" });
  }
  if (movement.arrivalTimeCheck) {
    add({
      recordedAt: finite(movement.arrivalTimeCheck.at),
      who: whoLabel(movement.arrivalTimeCheck.by),
      action: arrivalTimeCheckWords(movement.arrivalTimeCheck),
      after: crewArrivalWords(movement.arrivalTimeCheck.crewArrivedAt, movement.arrivalTimeCheck.at),
    });
  }
  // R2-15-01: checked in with fit to travel open, and the reason chosen for it.
  if (movement.arrivalException)
    add({
      recordedAt: finite(movement.arrivalException.at),
      who: whoLabel(movement.arrivalException.by),
      action: `Checked in with: ${movement.arrivalException.gaps
        .map((gap) => TRANSPORT_EXCEPTION_GAP_LABELS[gap])
        .join("; ")}`,
      reason: TRANSPORT_EXCEPTION_REASON_LABELS[movement.arrivalException.reason],
    });
  if (movement.closure) {
    add({
      recordedAt: finite(movement.closure.at),
      who: NOT_RECORDED,
      action: "Movement closed",
      after: movement.closure.outcome === "arrived" ? "Arrived" : "Did not proceed",
    });
  }
  return rows;
}

/**
 * The current transport job's recorded steps. The job keeps no booking time, so the booking row
 * carries none (the session log shows when it was logged in this browser); every other row uses the
 * step's own recorded instant. A job replaced by CANCEL_TRANSPORT appears as its unwind row.
 */
/*
 * The officer's Delivered and the ward's arrival are both PATIENT_ARRIVED, often in the same minute.
 * Keyed apart, a delivery is only ever folded into the delivery row and an arrival into the closure.
 */
const OFFICER_DELIVERY_KEY = "PATIENT_ARRIVED:officer";
function dedupeType(type: string, role: string | null | undefined): string {
  return isTransportDelivery(type, role) ? OFFICER_DELIVERY_KEY : type;
}

function transportRows(
  movement: Movement,
  record: string,
  dayZero: Date,
  wardName: string,
  zone: ClockZoneLabel,
): RowDraft[] {
  const job = movement.transport;
  if (!job) return [];
  const rows: RowDraft[] = [];
  const legal = job.transportLegalStatus
    ? `, ${job.transportLegalStatus === "involuntary" ? "Involuntary" : "Voluntary"}`
    : "";
  const eta =
    finite(job.estimatedAt) !== null
      ? `, typed ETA ${formatSheetMoment(job.estimatedAt!, dayZero, { includeYearAndZone: true, zone })}`
      : "";
  rows.push({
    record,
    recordedAt: null,
    who: whoLabel(job.bookedBy?.role ?? job.bookedByRole),
    action: "Transport booked",
    after: `${job.provider}, ${escortText(job).toLowerCase()}${legal}${eta}`,
  });
  // The ward's own arrival also stamps arrivedAt when no officer pressed Delivered; that instant is the
  // closure itself, so only a different instant is the officer's delivery.
  // R2-7-17: the ward is only asked about a crew time, so the delivery is the crew's even when both match.
  const officerDelivered =
    job.arrivedAt !== undefined && (movement.arrivalTimeCheck !== undefined || job.arrivedAt !== movement.closure?.at);
  const steps: [string, Instant | undefined][] = [
    ["Transport accepted", job.acceptedAt],
    ["Transport on the way to collect", job.enRouteAt],
    ["Patient collected by transport", job.collectedAt],
    [officerDelivered ? transportDeliveredWording(wardName) : "Transport arrived", job.arrivedAt],
  ];
  for (const [action, at] of steps) {
    if (finite(at) === null) continue;
    // The delivery row stands for the officer's PATIENT_ARRIVED, so that session-log entry is not repeated.
    const eventTypes = officerDelivered && at === job.arrivedAt ? [OFFICER_DELIVERY_KEY] : undefined;
    rows.push({ record, recordedAt: finite(at), who: NOT_RECORDED, action, ...(eventTypes ? { eventTypes } : {}) });
  }
  if (job.diversion) {
    rows.push({
      record,
      recordedAt: finite(job.diversion.at),
      who: whoLabel(job.diversion.by),
      action: "Transport diverted",
      after: `${job.diversion.place}. ${newDestinationLine({
        newDestination: job.diversion.destinationChanges?.length
          ? job.diversion.destinationChanges[0]!.previous
          : job.diversion.newDestination,
      })}`,
      reason: job.diversion.reason,
    });
    for (const change of job.diversion.destinationChanges ?? []) {
      rows.push({
        record,
        recordedAt: finite(change.at),
        who: whoLabel(change.by),
        action: "Transport diverted",
        after: newDestinationLine(change),
      });
    }
  }
  if (finite(job.stoppedAt) !== null) {
    rows.push({
      record,
      recordedAt: finite(job.stoppedAt),
      who: whoLabel(job.stoppedBy),
      action: "Transport stopped",
      after: job.stoppedWhereabouts ?? "",
      reason: job.stopReason ?? "",
    });
    if (job.found) {
      rows.push({
        record,
        recordedAt: finite(job.found.at),
        who: whoLabel(job.found.by),
        action: "Person lost on the way found",
        after: job.found.place,
      });
    }
  } else if (finite(job.cancelledAt) !== null) {
    rows.push({ record, recordedAt: finite(job.cancelledAt), who: NOT_RECORDED, action: "Transport job closed" });
  }
  return rows;
}

function referralRows(referral: Referral, units: readonly Unit[]): RowDraft[] {
  const record = `Referral ${referral.id}`;
  const rows: RowDraft[] = [
    { record, recordedAt: finite(referral.raisedAt), who: NOT_RECORDED, action: "Referral raised" },
  ];
  for (const addressing of referral.destinations) {
    const destination = addressing.destination;
    const place =
      destination.kind === "psychiatric_ward" && destination.unitId
        ? (units.find((unit) => unit.id === destination.unitId)?.name ?? destination.unitId)
        : destination.kind.replaceAll("_", " ");
    if (addressing.state === "accepted" || addressing.state === "declined") {
      rows.push({
        record,
        recordedAt: finite(addressing.decidedAt),
        who: whoLabel(addressing.decidedBy),
        action: addressing.state === "accepted" ? "Referral accepted" : "Referral declined",
        after: withWardRang(place, addressing.wardRang),
        reason:
          addressing.state === "accepted"
            ? (addressing.acceptOverrideReason ?? "")
            : reasonLabel(addressing.declineReason),
      });
    }
    if (addressing.state === "cancelled") {
      // Nobody decided this: another destination accepted first (FD-22). `decidedBy` is absent by
      // design, so the row names no role rather than implying a refusal.
      rows.push({
        record,
        recordedAt: finite(addressing.decidedAt),
        who: "Nobody (automatic)",
        action: addressing.closedByEd === undefined ? "Referral cancelled" : "ED review closed",
        after: place,
        reason:
          addressing.closedByEd === "arrived"
            ? "Patient arrived in the department"
            : addressing.closedByEd === "bed_request"
              ? "Department asked for a ward bed"
              : "Accepted somewhere else",
      });
    }
    if (finite(addressing.withdrawnAt) !== null) {
      rows.push({
        record,
        recordedAt: finite(addressing.withdrawnAt),
        who: whoLabel(addressing.withdrawalRecordedBy),
        action: "Referral withdrawn by referrer",
        after: place,
      });
    }
  }
  return rows;
}

function admissionRows(admission: Admission, units: readonly Unit[], dayZero: Date): RowDraft[] {
  const record = `Admission ${admission.id}`;
  const ward = units.find((unit) => unit.id === admission.unitId)?.name ?? admission.unitId;
  const rows: RowDraft[] = [];
  if (finite(admission.pulledAt) !== null) {
    rows.push({ record, recordedAt: finite(admission.pulledAt), who: NOT_RECORDED, action: "Bed pulled", after: ward });
  }
  if (finite(admission.arrivedAt) !== null) {
    rows.push({
      record,
      recordedAt: finite(admission.arrivedAt),
      who: NOT_RECORDED,
      action: "Arrived on ward",
      after: ward,
    });
  }
  // R2-15-02: every kept move of the expected date, with the date before, the date after and the reason.
  const moves = admission.dischargeDateTrail?.revisions ?? [];
  for (const move of moves)
    rows.push({
      record,
      recordedAt: finite(move.at),
      who: move.at === admission.dischargeDateSetAt ? whoLabel(admission.dischargeDateSetBy) : NOT_RECORDED,
      action: "Expected discharge date changed",
      before: perthDayLabel(move.previousExpectedAt, dayZero),
      after: perthDayLabel(move.expectedAt, dayZero),
      reason: move.reason ?? "",
    });
  if (
    finite(admission.dischargeDateSetAt) !== null &&
    !moves.some((move) => move.at === admission.dischargeDateSetAt)
  ) {
    rows.push({
      record,
      recordedAt: finite(admission.dischargeDateSetAt),
      who: whoLabel(admission.dischargeDateSetBy),
      action: "Expected discharge date set",
      after: admission.expectedDischargeAt === null ? "" : perthDayLabel(admission.expectedDischargeAt, dayZero),
    });
  }
  if (finite(admission.dischargeConfirmedAt) !== null) {
    rows.push({
      record,
      recordedAt: finite(admission.dischargeConfirmedAt),
      who: whoLabel(admission.dischargeConfirmedBy),
      action: "Discharge confirmed",
    });
  }
  if (admission.followUp && finite(admission.followUp.recordedAt) !== null) {
    rows.push({
      record,
      recordedAt: finite(admission.followUp.recordedAt),
      who: whoLabel(admission.followUp.recordedBy),
      action: "Follow-up recorded",
      after: admission.followUp.state.replaceAll("_", " "),
    });
  }
  if (finite(admission.leftAt) !== null) {
    rows.push({
      record,
      recordedAt: finite(admission.leftAt),
      who: NOT_RECORDED,
      action: "Left the ward",
      after: admission.leavingDestination ? admission.leavingDestination.replaceAll("_", " ") : "",
    });
  }
  return rows;
}

function auditRecord(event: AuditEvent): string | null {
  const subject = event.subject;
  if (subject.kind === "movement") return `Movement ${subject.movementId}`;
  if (subject.kind === "referral") return `Referral ${subject.referralId}`;
  if (subject.kind === "admission") return `Admission ${subject.admissionId}`;
  return null;
}

/** A History line's stored facts in the chronology's own columns (R2-15-02). */
function lineColumns(
  facts: readonly HistoryFact[],
  dayZero: Date,
  zone: ClockZoneLabel,
  unitName: (id: string) => string | undefined,
): Pick<ChronologyRow, "before" | "after" | "reason"> {
  const when = (at: Instant, day: boolean) =>
    day ? perthDayLabel(at, dayZero) : formatSheetMoment(at, dayZero, { includeYearAndZone: true, zone });
  const moved = facts.find((fact) => fact.t === "when");
  const isReason = (fact: HistoryFact) => fact.t === "reason" || fact.t === "reason-given" || fact.t === "refused";
  return {
    before: moved?.t === "when" && moved.from !== null ? when(moved.from, moved.day === true) : "",
    after: [
      historyFactsText(
        facts.filter((fact) => fact.t !== "when" && !isReason(fact)),
        { unit: unitName },
      ),
      moved?.t === "when" ? when(moved.to, moved.day === true) : "",
    ]
      .filter(Boolean)
      .join(", "),
    reason: facts
      .flatMap((fact) =>
        fact.t === "reason" || fact.t === "refused" ? [fact.words] : fact.t === "reason-given" ? ["Reason given"] : [],
      )
      .join(". "),
  };
}

function auditBeforeAfter(
  event: AuditEvent,
  dayZero: Date,
  zone: ClockZoneLabel,
  unitName: (id: string) => string | undefined,
): Pick<ChronologyRow, "before" | "after" | "reason"> {
  if (event.details === undefined) return { before: "", after: "", reason: "" };
  if (isHistoryLine(event)) return lineColumns(lineFactsOf(event), dayZero, zone, unitName);
  switch (event.category) {
    case "patient-record":
      return event.action === "RECORD_OBSERVATION_LEVEL"
        ? {
            before: event.details.before ? observationText(event.details.before, dayZero, zone) : "",
            after: event.details.after ? observationText(event.details.after, dayZero, zone) : "",
            reason: "",
          }
        : { before: "", after: "", reason: "" };
    case "legal-status":
      return {
        before: event.details.before ?? "",
        after: event.details.after ?? "",
        reason: reasonLabel(event.details.reason),
      };
    case "override":
    case "referral":
      return {
        before: "",
        after: withWardRang(
          event.details.targets.map((target) => `${target.unitId ?? NOT_RECORDED} ${target.outcome}`).join(", "),
          event.details.wardRang,
        ),
        reason: event.details.reason ?? event.details.overCapReason ?? "",
      };
    case "discharge": {
      const details = event.details;
      if (details.kind === "follow-up" || details.kind === "departure") {
        return { before: details.before ?? "", after: details.after ?? "", reason: "" };
      }
      if (details.kind === "bed-release") {
        return { before: details.before?.state ?? "", after: details.after?.state ?? "", reason: "" };
      }
      return { before: "", after: details.operation ?? "", reason: "" };
    }
    case "legal-form":
      return lineColumns(typedHistoryFacts(event), dayZero, zone, unitName);
    case "arrival":
      return lineColumns(typedHistoryFacts(event), dayZero, zone, unitName);
    default:
      return { before: "", after: "", reason: "" };
  }
}

function auditRows(
  events: readonly AuditEvent[],
  units: readonly Unit[],
  recordKeys: Set<string>,
  wardOfRecord: (record: string) => string | undefined,
  dayZero: Date,
  zone: ClockZoneLabel,
): RowDraft[] {
  const unitName = (id: string) => units.find((unit) => unit.id === id)?.name;
  const rows: RowDraft[] = [];
  for (const event of events) {
    const record = auditRecord(event);
    if (record === null || !recordKeys.has(record)) continue;
    const wording = isHistoryLine(event)
      ? historyLineWording(
          event.action,
          event.details.line && "facts" in event.details.line ? null : event.details.line,
          { unit: unitName },
        )
      : (eventHistoryWording(event.action, event.actor.role, wardOfRecord(record)) ?? event.action);
    const outcome =
      event.outcome === "accepted"
        ? ""
        : ` (${event.outcome}${event.reasonCode === "none" ? "" : `: ${event.reasonCode}`})`;
    rows.push({
      record,
      recordedAt: finite(event.at),
      who: historyActorLabel(event.actor, { unit: unitName }),
      action: `${wording}${outcome}${auditLateNote(event)}`,
      eventTypes: [dedupeType(event.action, event.actor.role)],
      ...(event.action === "RECORD_OBSERVATION_LEVEL" ? { observationAccepted: event.outcome === "accepted" } : {}),
      ...auditBeforeAfter(event, dayZero, zone, unitName),
    });
  }
  return rows;
}

/** D-339 item 3: an arrival or discharge entered late names when it really happened. */
function auditLateNote(event: AuditEvent): string {
  // A History line keeps its late time inside its own `line` (Q12, 26 Dec 2026).
  const details = isHistoryLine(event) ? event.details.line : event.details;
  const happenedAt = event.outcome === "accepted" ? readHappenedAt(details) : null;
  const at = finite(event.at);
  return happenedAt === null || at === null ? "" : `. ${enteredLateNote(happenedAt, at, readLateReason(details))}`;
}

function logRecord(entry: EventLogEntry, ids: PatientChronology["recordIds"], units: readonly Unit[]): string | null {
  if (entry.movementId && ids.movements.includes(entry.movementId)) return `Movement ${entry.movementId}`;
  if (entry.referralId && ids.referrals.includes(entry.referralId)) return `Referral ${entry.referralId}`;
  // D-72: an episode end names only its episode, so its stay is read from the ward's record. The
  // command must not name the stay, since a ward ends an episode after the patient has left its scope.
  const admissionId =
    entry.admissionId ??
    (entry.episodeId
      ? units
          .find((unit) => unit.id === entry.unitId)
          ?.restrictivePractice?.episodes.find((episode) => episode.id === entry.episodeId)?.admissionId
      : undefined);
  if (admissionId && ids.admissions.includes(admissionId)) return `Admission ${admissionId}`;
  return null;
}

function sortInstant(row: ChronologyRow): number {
  return row.occurredAt ?? row.recordedAt ?? Number.POSITIVE_INFINITY;
}

export function patientChronology(input: ChronologyInput): PatientChronology {
  const zone = input.zone ?? clockZoneLabel(false);
  const { personId, units } = input;
  const patient = input.patients.find((candidate) => candidate.id === personId);
  const recordIds = patientRecordIds(personId, input.patients, input.movements, input.referrals, input.admissions);
  const pick = <T extends { id: string }>(list: readonly T[], ids: string[]) =>
    list.filter((item) => ids.includes(item.id));
  // The receiving ward of a movement record, for the officer's "Transport delivered to <ward>" row.
  const wardOfRecord = (record: string): string | undefined => {
    if (!record.startsWith("Movement ")) return undefined;
    const unitId = input.movements.find((movement) => `Movement ${movement.id}` === record)?.acceptedUnitId;
    return unitId ? (units.find((unit) => unit.id === unitId)?.name ?? unitId) : undefined;
  };

  const drafts: { draft: RowDraft; source: ChronologySource }[] = [
    ...pick(input.referrals, recordIds.referrals).flatMap((referral) => referralRows(referral, units)),
    ...pick(input.movements, recordIds.movements).flatMap((movement) =>
      movementRows(movement, units, input.dayZero, zone),
    ),
    ...pick(input.admissions, recordIds.admissions).flatMap((admission) =>
      admissionRows(admission, units, input.dayZero),
    ),
    ...observationRows(
      pick(input.movements, recordIds.movements),
      pick(input.admissions, recordIds.admissions),
      input.dayZero,
      zone,
    ),
  ].map((draft) => ({ draft, source: "Record" as const }));

  const recordKeys = new Set([
    ...recordIds.movements.map((id) => `Movement ${id}`),
    ...recordIds.referrals.map((id) => `Referral ${id}`),
    ...recordIds.admissions.map((id) => `Admission ${id}`),
  ]);
  if (input.auditEvents) {
    const attributed = new Set<RowDraft>();
    for (const draft of auditRows(input.auditEvents, units, recordKeys, wardOfRecord, input.dayZero, zone)) {
      const mirrored =
        draft.action === "Observation level changed"
          ? drafts.find(
              ({ draft: record }) =>
                !attributed.has(record) &&
                record.action === draft.action &&
                record.matchingRecords?.includes(draft.record) &&
                record.recordedAt === draft.recordedAt &&
                record.before === draft.before &&
                record.after === draft.after,
            )
          : undefined;
      if (mirrored) {
        mirrored.draft.who = draft.who;
        attributed.add(mirrored.draft);
      } else drafts.push({ draft, source: "Audit" });
    }
  }

  // A session act already shown on the same record, at the same moment, as the same act is not
  // repeated. A different act in the same minute keeps its own row.
  const seen = new Set(
    drafts
      .filter(({ draft }) => draft.observationAccepted !== false)
      .flatMap(({ draft }) =>
        (draft.eventTypes ?? ACTION_EVENT_TYPES.get(draft.action) ?? []).flatMap((type) =>
          (draft.matchingRecords ?? [draft.record]).map(
            (record) => `${record}@${draft.recordedAt ?? draft.occurredAt}@${type}`,
          ),
        ),
      ),
  );
  // Refused observation attempts are evidence too. Pair the two session sources one for one;
  // an accepted change in the same minute is never evidence of a refused attempt.
  const refusalKey = (record: string, at: Instant | null, role: string | null | undefined) =>
    JSON.stringify([record, at, role ?? null]);
  const auditedRefusals = new Map<string, number>();
  for (const event of input.auditEvents ?? []) {
    if (event.action !== "RECORD_OBSERVATION_LEVEL" || (event.outcome !== "denied" && event.outcome !== "stale"))
      continue;
    const record = auditRecord(event);
    if (record === null || !recordKeys.has(record)) continue;
    const key = refusalKey(record, finite(event.at), event.actor.role);
    auditedRefusals.set(key, (auditedRefusals.get(key) ?? 0) + 1);
  }
  for (const entry of input.eventLog) {
    const record = logRecord(entry, recordIds, units);
    const at = finite(entry.now);
    if (record === null) continue;
    if (entry.type === "RECORD_OBSERVATION_LEVEL" && !entry.accepted) {
      const key = refusalKey(record, at, entry.role);
      const count = auditedRefusals.get(key) ?? 0;
      if (count > 0) {
        auditedRefusals.set(key, count - 1);
        continue;
      }
    }
    if (entry.accepted && seen.has(`${record}@${at}@${dedupeType(entry.type, entry.role)}`)) continue;
    const wording = eventHistoryWording(entry.type, entry.role, wardOfRecord(record)) ?? entry.type;
    // H1 (D-210 (Josh, 14 Nov 2026), ruling 1): a step that waited happened when the person acted
    // and was written down when it reached the server.
    const sentAt = entry.accepted ? finite(entry.sentAt) : null;
    const late = entry.accepted && at !== null ? readHappenedAt(entry) : null;
    const action = !entry.accepted
      ? `${wording} (refused)`
      : `${sentAt !== null && at !== null ? `${wording} (${enteredOfflineNote(sentAt, at)})` : wording}${
          // D-339 item 3: a step typed in after an outage names when it really happened.
          late !== null && at !== null ? `. ${enteredLateNote(late, at, readLateReason(entry))}` : ""
        }`;
    drafts.push({
      draft: {
        record,
        ...(sentAt !== null && at !== null ? { occurredAt: at } : {}),
        recordedAt: sentAt !== null && at !== null ? sentAt : at,
        who: whoLabel(entry.role),
        action,
      },
      source: "Session log",
    });
  }

  // Identity follows the recorded event, so inserting an unrelated row cannot retarget an open
  // detail. Identical repeated entries retain separate keys without depending on other rows.
  const occurrences = new Map<string, number>();
  const rows = drafts
    .map(({ draft, source }) => {
      const identity = JSON.stringify([
        source,
        draft.record,
        draft.occurredAt,
        draft.recordedAt,
        draft.who,
        draft.action,
        draft.before,
        draft.after,
        draft.reason,
      ]);
      const occurrence = occurrences.get(identity) ?? 0;
      occurrences.set(identity, occurrence + 1);
      // Keep internal record identifiers and free text out of the rendered row key.
      let hash = 14695981039346656037n;
      for (let index = 0; index < identity.length; index += 1)
        hash = BigInt.asUintN(64, (hash ^ BigInt(identity.charCodeAt(index))) * 1099511628211n);
      return {
        key: `${source}-${hash.toString(16)}-${occurrence}`,
        occurredAt: draft.occurredAt ?? draft.recordedAt,
        recordedAt: draft.recordedAt,
        who: draft.who,
        action: draft.action,
        record: draft.record.split(" ")[0] ?? draft.record,
        before: draft.before ?? "",
        after: draft.after ?? "",
        reason: draft.reason ?? "",
        source,
      };
    })
    .map((row, index) => ({ row, index }))
    .sort((a, b) => sortInstant(a.row) - sortInstant(b.row) || a.index - b.index)
    .map(({ row }) => row);

  return { patient, recordIds, rows, auditIncluded: input.auditEvents !== null };
}

/** A time for paper or a spreadsheet: weekday, date and clock face, or "Not recorded". */
export function chronologyTime(
  instant: Instant | null,
  dayZero: Date,
  zone: ClockZoneLabel = clockZoneLabel(false),
): string {
  return instant === null ? NOT_RECORDED : formatSheetMoment(instant, dayZero, { includeYearAndZone: true, zone });
}

export const CHRONOLOGY_CSV_HEADER = [
  "Occurred",
  "Recorded",
  "Who (role)",
  "Action",
  "Record",
  "Before",
  "After",
  "Reason",
  "Source",
] as const;

/**
 * The chronology as CSV. The first line says it is synthetic demo data, so a downloaded copy can
 * never be mistaken for a real record.
 */
/**
 * `umrn` says whose chronology a downloaded copy is without naming them: D-122 extends D-102, so the
 * file carries the UMRN only, never the person's name or initials, like the patient-table export.
 */
export function chronologyCsv(
  rows: readonly ChronologyRow[],
  dayZero: Date,
  generatedAt: Instant,
  umrn?: string,
  zone: ClockZoneLabel = clockZoneLabel(false),
): string {
  const lines = [
    [
      csvCell("Synthetic demo data. Not a clinical record."),
      csvCell(`Generated ${formatSheetMoment(generatedAt, dayZero, { includeYearAndZone: true, zone })}`),
    ].join(","),
    ...(umrn ? [[csvCell("UMRN"), csvCell(umrn)].join(",")] : []),
    [csvCell("Scope"), csvCell("Selected patient's retained chronology")].join(","),
    [csvCell("Period"), csvCell("Recorded events in the exported view; no date-range restriction")].join(","),
    CHRONOLOGY_CSV_HEADER.map(csvCell).join(","),
    ...rows.map((row) =>
      [
        chronologyTime(row.occurredAt, dayZero, zone),
        chronologyTime(row.recordedAt, dayZero, zone),
        row.who,
        row.action,
        row.record,
        row.before,
        row.after,
        row.reason,
        row.source,
      ]
        .map(csvCell)
        .join(","),
    ),
  ];
  return `${lines.join("\r\n")}\r\n`;
}
