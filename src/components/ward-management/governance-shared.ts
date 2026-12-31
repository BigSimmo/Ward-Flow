// The governance workbench's shared types, label tables and small formatters, split out of
// `governance-registers.tsx` (18 October 2026) to keep that file under the line cap.

import { formatInstantWithDay, type Instant } from "@/components/ward-management/ward-clock";
import type { Movement, Unit } from "@/components/ward-management/ward-model";
import { usePatientOf } from "@/components/ward-management/ward-patient-name";
import type { useWardFlow } from "./ward-flow-provider";
import { STALE_OUTCOME_LABEL } from "./ward-refusal-words";
import { isHistoryLine, type AuditEvent } from "./ward-audit";
import {
  AUDIT_CATEGORY,
  isReviewableCategory,
  NEW_HISTORY_CATEGORY_LABELS,
  type HistoryCategory,
} from "./ward-audit-categories";
import type { WardFlowEvent } from "./ward-flow-events";
import { historyLineWording } from "./ward-history-lines";
import { LEAVING_DESTINATIONS } from "./ward-admissions";
import type { WfTone } from "@/components/wf";

/** The hero's Overrides figure counts this session's override events waiting in Review; the register
 *  below lists overrides saved on a movement. Say so in the register, so the two never read as one
 *  figure that disagrees with itself (audit settings-2, 13 Oct 2026). */
/**
 * An override that was actually recorded (NEW-42). The record files every pull and acceptance under
 * "override", refused and ordinary ones too; only these are overrides, as the register lists them.
 */
export function isRecordedOverride(event: AuditEvent): boolean {
  return event.category === "override" && event.details.overrideFactRecorded === true;
}

export function sessionOverrideSentence(count: number): string {
  return count === 0
    ? "No override event from this session waits in Review."
    : `${count} override ${count === 1 ? "event" : "events"} from this session ${count === 1 ? "waits" : "wait"} in Review.`;
}

export type GovernanceApi = Pick<
  ReturnType<typeof useWardFlow>,
  "worldGeneration" | "readAuditEvents" | "readAuditReviews" | "dispatch" | "admissions" | "bedReleases"
> &
  Partial<Pick<ReturnType<typeof useWardFlow>, "readGovernanceAuditEvents" | "rejections">>;

/** Governance reads the captured log plus the synthetic seeded entries (pass 2 engine), so the
 *  Review tab has something to review on a fresh seed. Older hand-built contexts fall back. */
export function readGovernanceEvents(api: GovernanceApi | undefined) {
  return api?.readGovernanceAuditEvents?.(actor) ?? api?.readAuditEvents(actor);
}
export type WorkbenchProps = {
  movements: Movement[];
  units: Unit[];
  now: Instant;
  api?: GovernanceApi;
  sampleData?: boolean;
};
export const actor = { role: "coordinator" } as const;
/**
 * D-222: the Review list keeps the lines it always had. A review is never reviewed, and History
 * lines (the new categories, and every save without a typed capture) never join it, so the counts
 * stay as they were.
 */
export function isReviewableEvent(event: AuditEvent): boolean {
  return isReviewableCategory(event.category) && !isHistoryLine(event);
}
export const categoryLabels: Record<HistoryCategory, string> = {
  ...NEW_HISTORY_CATEGORY_LABELS,
  referral: "Referral",
  override: "Override",
  "legal-status": "Legal status",
  "legal-form": "Legal form",
  discharge: "Discharge",
  "record-access": "Record access",
  review: "Review",
  configuration: "Configuration",
  inbox: "Action item",
  undo: "Undo",
  "bed-placement": "Bed move",
  "patient-record": "Patient record",
  "referral-answer": "Referral answer",
  arrival: "Arrival",
};
export const outcomeLabels = {
  accepted: "Accepted",
  partial: "Partly accepted",
  denied: "Refused",
  stale: STALE_OUTCOME_LABEL,
} as const;
export const reasonLabels: Record<AuditEvent["reasonCode"], string> = {
  none: "None",
  "late-post-downtime": "Late post-downtime entry",
  role: "Role not permitted",
  scope: "Outside permitted scope",
  "missing-or-inaccessible": "Missing or inaccessible record",
  "invalid-payload": "Invalid request",
  "identity-link": "Patient link did not match",
  generation: "Session changed",
  revision: "Record changed",
  transition: "Transition not permitted",
};
/** D-222: every change type's plain wording, so a History line of any type has a label. */
const historyActionLabels = Object.fromEntries(
  Object.keys(AUDIT_CATEGORY).map((type) => [type, historyLineWording(type as WardFlowEvent["type"])]),
) as Record<WardFlowEvent["type"], string>;
export const actionLabels: Record<AuditEvent["action"], string> = {
  ...historyActionLabels,
  RECORD_OBSERVATION_LEVEL: "Observation level changed",
  REFER_TO_UNITS: "Refer to wards",
  PULL_PATIENT: "Pull the bed",
  ACCEPT_IN_PRINCIPLE: "Accept in principle",
  ACCEPT_REFERRAL: "Accept referral",
  HOLD_REFERRAL_BED: "Hold referral bed",
  RELEASE_REFERRAL_BED: "Release referral bed",
  DECLINE: "Decline referral",
  DECLINE_REFERRAL: "Decline referral",
  PATIENT_ARRIVED: "Checked in at ward",
  CHANGE_LEGAL_STATUS: "Change legal status",
  RAISE_REFERRAL: "Record legal form",
  // T2 (2026-09-17 build plan). Covers both the first typed expiry and a later extension — see
  // `legalFormOperationLabels` below for which of the two this row was.
  RECORD_COUNTRY_EXTENSION: "Country paper extension",
  RECORD_LEGAL_FORM_CONTINUATION: "Paper continuation",
  RECORD_LEGAL_FORM_EXPIRY: "Record legal form end time",
  // T4 (2026-09-17 build plan).
  CORRECT_LEGAL_FORM_RECEIPT: "Correct legal form receipt",
  FLAG_BED_RELEASE: "Plan bed release",
  CONFIRM_BED_RELEASE: "Confirm bed release",
  REVERT_BED_RELEASE: "Revert bed release",
  BLOCK_BED_RELEASE: "Record release blocker",
  CLEAR_BED_RELEASE_BLOCK: "Clear release blocker",
  SET_BED_PREPARATION: "Update bed preparation",
  RELEASE_BED: "Release bed",
  SEND_RELEASE_SUPPORT_NOTICE: "Send discharge support notice",
  RECORD_LEAVING: "Record discharge",
  RECORD_ADMISSION_CARE: "Care journey fact",
  RECORD_ADMISSION_FOLLOW_UP: "Record follow-up arrangement",
  RECORD_PATIENT_DISCHARGE: "Record patient discharge",
  OPEN_DISCHARGE_RECORD: "Open discharge record",
  BREAK_GLASS: "Break glass",
  ACCESS_COVER: "Cover given",
  REVIEW_AUDIT_EVENT: "Review event",
  SET_CONFIGURATION: "Change configuration",
  ACKNOWLEDGE_INBOX_ITEM: "Acknowledge action item",
  TAKE_INBOX_ITEM_OWNERSHIP: "Take action item",
  RELEASE_INBOX_ITEM_OWNERSHIP: "Release action item",
  SNOOZE_INBOX_ITEM: "Snooze action item",
  UNSNOOZE_INBOX_ITEM: "Return snoozed action item",
  UNDO_REFERRAL_DECISION: "Undo referral decision",
  UNDO_AUDIT_REVIEW: "Undo review",
  PLACE_IN_BED: "Move to bed",
  UNDO_PLACE_IN_BED: "Undo bed move",
  UNDO_REFER_TO_UNITS: "Undo referral to wards",
  UNDO_ASK_MORE_WARDS: "Undo ask more wards",
  UNDO_ACCEPT_IN_PRINCIPLE: "Undo acceptance",
  UNDO_WARD_DECLINE: "Undo decline",
  UNDO_LEGAL_FORM_RECORD: "Undo legal form record",
  UNDO_SUPPORT_NOTIFICATION: "Undo Tell record",
  UNDO_REPATRIATION: "Undo repatriation",
  UNDO_FLAG_RETURN_EARLY: "Undo early return flag",
  UNDO_HANDOVER_SIGN_OFF: "Undo handover sign-off",
  UNDO_SITE_HANDOVER_SIGN_OFF: "Undo site handover sign-off",
  UNDO_ED_STEP: "Undo ED step",
  UNDO_TRANSPORT_STEP: "Undo transport step",
  UNDO_DEPARTURE: "Undo departure",
  UNDO_ABSENT_WITHOUT_LEAVE: "Undo mark absent",
  UNDO_BED_MEETING_ACTION: "Undo bed meeting action done",
  UNDO_BED_STEP: "Undo a bed, leave, hold-up, discharge date, seclusion, weekend review or escalation step",
  UNDO_RELEASE_STEP: "Undo release, cancellation or planned arrival",
  UNDO_PATIENT_RECORD: "Undo order or archive",
  ARCHIVE_PATIENT: "Archive record added in error",
};
/** v10 pass 3: the step an undo took back, in words. */
export const UNDONE_STEP_LABELS: Partial<Record<string, string>> = {
  REFER_TO_UNITS: "Refer to wards",
  ASK_MORE_WARDS: "Ask more wards",
  ACCEPT_IN_PRINCIPLE: "Accept in principle",
  RECORD_LEGAL_FORM_WRITTEN: "Record form written",
  RECORD_LEGAL_FORM_CODE: "Record form, time not entered",
  RECORD_ED_PRESENTATION: "Record ED presentation",
  RECORD_LEGAL_FORM_DETAILS: "Record form details",
  RECORD_LEGAL_FORM_RECEIVED: "Mark form received",
  RECORD_SUPPORT_NOTIFICATION: "Carer, PSP or MHAS record",
  RECORD_ABSENT_WITHOUT_LEAVE: "Mark absent",
  COMPLETE_BED_MEETING_ACTION: "Mark bed meeting action done",
  RECORD_REPATRIATION: "Repatriation record",
  FLAG_RETURN_EARLY: "Flag early return",
  RECORD_OUT_OF_AREA_REASON: "Out of area reason",
  RECORD_HANDOVER_SIGN_OFF: "Handover sign-off",
  RECORD_SITE_HANDOVER_SIGN_OFF: "Site handover sign-off",
  RECORD_ARRIVED_IN_DEPARTMENT: "Arrived in the department",
  RECORD_EXAMINATION: "Examination recorded",
  CORRECT_EXAMINATION: "Examination corrected",
  RECORD_AFTER_EXAMINATION: "What happens after the examination recorded",
  CORRECT_RESTRICTIVE_PRACTICE: "Seclusion or restraint corrected",
  CORRECT_WARD_INCIDENT: "Ward incident corrected",
  RECORD_MEDICAL_CLEARANCE: "Medical clearance",
  RECORD_TRANSPORT_NEED: "Transport need",
  HANDOVER_READY: "Ready to move",
  TRANSPORT_ACCEPTED: "Transport accepted",
  TRANSPORT_EN_ROUTE: "Transport on the way to collect",
  PATIENT_COLLECTED: "Patient collected",
  PATIENT_ARRIVED: "Patient arrived",
  CONFIRM_BED_RELEASE: "Discharge sign-off",
  WITHDRAW_ACCEPTANCE: "Withdraw acceptance",
};
export const reviewLabels = { reviewed: "Reviewed", "follow-up-required": "Follow-up required" } as const;
export const display = (value: string | number | boolean | null | undefined) =>
  // H-04: a blank (empty or spaces-only) text is not a fact, so it reads like null: "Not recorded".
  value === null || value === undefined || (typeof value === "string" && value.trim() === "")
    ? "Not recorded"
    : typeof value === "boolean"
      ? value
        ? "Yes"
        : "No"
      : String(value);
export const when = (at: Instant | null, now: Instant) =>
  at === null ? "Time unavailable" : formatInstantWithDay(at, now);
export const destination = (id: string | null) =>
  LEAVING_DESTINATIONS.find((entry) => entry.id === id)?.label ?? "Not recorded";
/**
 * The record's person and UMRN (v10: "No raw internal ids. Patients by UMRN."). A movement or a
 * referral resolves through its own episode link; an admission through its record. A record with no
 * linked person reads in words, never as an internal id.
 */
export function subjectPerson(
  event: AuditEvent,
  patientOf: ReturnType<typeof usePatientOf>,
): { name: string; umrn: string } | null {
  const subject = event.subject;
  // D-80 item 14: a break glass opening names its person directly.
  const info =
    event.action === "BREAK_GLASS"
      ? event.details.record === null
        ? null
        : patientOf({ patientId: event.details.record })
      : subject.kind === "movement"
        ? patientOf({ movementId: subject.movementId })
        : subject.kind === "referral"
          ? patientOf({ referralId: subject.referralId })
          : subject.kind === "admission"
            ? patientOf({ id: subject.admissionId })
            : null;
  if (!info) return null;
  return info.patient ? { name: info.formalName, umrn: info.umrn } : null;
}
export function subjectLabel(event: AuditEvent, patientOf: ReturnType<typeof usePatientOf>): string {
  const subject = event.subject;
  const person = subjectPerson(event, patientOf);
  if (person) return person.name;
  switch (subject.kind) {
    case "admission":
      return "Bed record, UMRN not recorded";
    case "movement": {
      // Owner, 26 Sept 2026: the patient's name, not the WF journey number.
      return patientOf({ movementId: subject.movementId }).formalName;
    }
    case "referral":
      return "Referral, UMRN not recorded";
    case "bed-release":
      return subject.releaseId;
    case "audit-event":
      return subject.eventId;
    case "configuration":
      return "Configuration";
    case "patient":
      return "Person";
    case "unit":
      return "Ward";
    case "alert":
      return "Bed call or broadcast";
    case "unresolved":
      if (event.action === "ARCHIVE_PATIENT")
        return event.details.umrn === null ? "Archived record" : `Archived record, UMRN ${event.details.umrn}`;
      // M58: a cover given is about a ward or ED, not a record.
      if (event.action === "ACCESS_COVER")
        return event.details.cover ? `Cover of ${event.details.cover}` : "Cover not in this view";
      return event.action === "BREAK_GLASS" ? "Record not in this view" : "Unresolved record";
  }
}

/**
 * GOVERNANCE (Tabs, owner pick 9 Oct 2026). Oversight across everyone, after the fact: what waits
 * for review, which sites have gaps on the form or in who was told, the audit trail, the registers
 * and the reports. No live clocks and no record buttons for forms here; a name opens Forms, where
 * the live work is.
 */
export type GovernanceTab = "review" | "gaps" | "audit" | "registers" | "reports";
export type ReviewChip = "override" | "refused" | "access" | "follow-up" | "pattern";

export const FORMS_HREF = "/bedchart/legal-forms";

export const REVIEWING_ROLES = [
  "Clinical Director",
  "Duty Consultant Psychiatrist",
  "Governance Lead Psychiatrist",
  "Executive Director of Clinical Services",
] as const;
export const OUTCOME_TONE: Record<keyof typeof outcomeLabels, WfTone> = {
  accepted: "success",
  partial: "warning",
  denied: "closed",
  stale: "neutral",
};

/** Item 5 (18 Dec 2026): the access admin's count of access requests still waiting, a count only. */
export function accessRequestsWaitingText(count: number): string {
  return `${count} access ${count === 1 ? "request" : "requests"} to review`;
}
