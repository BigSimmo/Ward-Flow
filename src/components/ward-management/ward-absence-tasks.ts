import { Clock, UserX } from "lucide-react";

import type { Admission } from "@/components/ward-management/ward-admissions";
import { formatInstantWithDay, type Instant } from "@/components/ward-management/ward-clock";
import type { InboxItem } from "@/components/ward-management/ward-derivations";
import { INBOX_CATEGORIES } from "@/components/ward-management/ward-inbox-reducer";
import type { LeaveBed, Movement, Referral, Unit } from "@/components/ward-management/ward-model";
import { leaveReturnPassed } from "@/components/ward-management/ward-model-leave";
import { resolveSubjectPatient } from "@/components/ward-management/ward-patient-resolver";
import {
  awayStayCountsAsOnOrder,
  leaveReturnPassedApplies,
  type StayLegalSource,
} from "@/components/ward-management/ward-stay-legal";
import type { Patient } from "@/components/ward-management/ward-patients";
import { patientHref } from "@/components/ward-management/shell/ward-patient-href";

/**
 * ABSENT WITHOUT LEAVE ON AN ORDER IS ACT NOW (audit A3-1, 13 Oct 2026).
 *
 * Marking an involuntary patient absent used to raise nothing outside their own Patient page. This
 * derives one red task per absence from the record itself (`LeaveBed.absentWithoutLeave`), so Home
 * exceptions, Alerts, the Tasks badge and the phone push all read it through `taskItems`. It leaves
 * the list when the return is recorded (`END_LEAVE_BED`), like every other fact row. A voluntary
 * patient's absence is not added: only genuinely act-now things go in Act now.
 */
export type AbsenceTaskSource = {
  leaveBeds?: readonly LeaveBed[];
  admissions?: readonly Admission[];
  movements?: readonly Movement[];
  patients?: readonly Patient[];
  referrals?: readonly Referral[];
  plannedAdmissions?: StayLegalSource["plannedAdmissions"];
  units?: readonly Pick<Unit, "id" | "name">[];
};

/** The absent stays whose person is on an order (or has no status recorded), newest absence first. */
export function absentOnOrder(source: AbsenceTaskSource): {
  leaveBed: LeaveBed & { absentWithoutLeave: NonNullable<LeaveBed["absentWithoutLeave"]> };
  admission: Admission;
}[] {
  const rows = [];
  for (const leaveBed of source.leaveBeds ?? []) {
    const absence = leaveBed.absentWithoutLeave;
    if (!absence) continue;
    const admission = source.admissions?.find((stay) => stay.id === leaveBed.admissionId);
    if (!admission || admission.state === "departed") continue;
    // D-332 item 2: fail-safe, as the return-passed row; only a recorded Voluntary is left out.
    if (!awayStayCountsAsOnOrder(admission, source)) continue;
    rows.push({ leaveBed: { ...leaveBed, absentWithoutLeave: absence }, admission });
  }
  return rows.sort((a, b) => b.leaveBed.absentWithoutLeave.since - a.leaveBed.absentWithoutLeave.since);
}

export function absenceInboxItems(source: AbsenceTaskSource, now: Instant): InboxItem[] {
  return absentOnOrder(source).map(({ leaveBed, admission }) => {
    const ward = source.units?.find((unit) => unit.id === leaveBed.unitId)?.name ?? "the ward";
    const patient = resolveSubjectPatient(admission, source).patient;
    return {
      id: `${INBOX_CATEGORIES.absent_without_leave.idPrefix}${admission.id}`,
      tone: "danger",
      icon: UserX,
      title: "Absent without leave on an order",
      detail: `Missing from ${ward} since ${formatInstantWithDay(leaveBed.absentWithoutLeave.since, now)}`,
      owner: "Nurse in charge",
      movementId: admission.movementId ?? "",
      ...(patient ? { href: patientHref(patient.id) } : {}),
      kind: "fact",
      since: leaveBed.absentWithoutLeave.since,
    };
  });
}

/**
 * RETURN TIME HAS PASSED — item 3 (30 Nov 2026 rulings, CLIN Q3, hazard H-25).
 *
 * A person on leave whose typed return time has gone by, with no return and no absence recorded,
 * raises one red Act now row for the ward, read from the typed time alone (D-139, D-93: no duration,
 * no "overdue by"). Only for a person on an order; "legal status not recorded" (including a blank
 * status) counts as on an order, so only a recorded Voluntary is left out. It leaves when the return
 * is recorded (`END_LEAVE_BED`) or the absence is (the absence has its own row, D-38).
 */
/**
 * The people on an order (fail-safe: only a recorded Voluntary is left out) whose typed return time
 * has passed (`leaveReturnPassed`, the Tools > Due back rule), oldest return time first. The task row
 * below and the ward desk's own Act now both read this, so the two cannot disagree.
 */
export function onOrderLeaveReturnPassed(
  source: AbsenceTaskSource,
  now: Instant,
): { leaveBed: LeaveBed; admission: Admission }[] {
  const rows: { leaveBed: LeaveBed; admission: Admission }[] = [];
  for (const leaveBed of source.leaveBeds ?? []) {
    if (!leaveReturnPassed(leaveBed, now)) continue;
    const admission = source.admissions?.find((stay) => stay.id === leaveBed.admissionId);
    if (!leaveReturnPassedApplies(leaveBed, admission, source)) continue;
    rows.push({ leaveBed, admission });
  }
  return rows.sort((a, b) => a.leaveBed.expectedReturn - b.leaveBed.expectedReturn);
}

export function leaveReturnPassedInboxItems(source: AbsenceTaskSource, now: Instant): InboxItem[] {
  const rows: InboxItem[] = [];
  for (const { leaveBed, admission } of onOrderLeaveReturnPassed(source, now)) {
    const ward = source.units?.find((unit) => unit.id === leaveBed.unitId)?.name ?? "the ward";
    const patient = resolveSubjectPatient(admission, source).patient;
    rows.push({
      id: `${INBOX_CATEGORIES.leave_return_passed.idPrefix}${admission.id}`,
      tone: "danger",
      icon: Clock,
      title: "Return time has passed",
      detail: `Due back at ${ward} ${formatInstantWithDay(leaveBed.expectedReturn, now)}, as typed by the ward. No return recorded.`,
      owner: "Nurse in charge",
      movementId: admission.movementId ?? "",
      ...(patient ? { href: patientHref(patient.id) } : {}),
      kind: "fact",
      since: leaveBed.expectedReturn,
    });
  }
  return rows.sort((a, b) => (a.since ?? 0) - (b.since ?? 0));
}

/**
 * D-332 (Josh, 2 Dec 2026), item 12: a VOLUNTARY person whose typed leave return time has passed,
 * with no return and no absence recorded. Amber on the ward desk, never act now: the person on an
 * order gets the red row above. Read from the typed time alone (D-93). Oldest return time first.
 */
export function voluntaryLeaveReturnPassed(
  source: AbsenceTaskSource,
  now: Instant,
): { leaveBed: LeaveBed; admission: Admission }[] {
  const rows: { leaveBed: LeaveBed; admission: Admission }[] = [];
  for (const leaveBed of source.leaveBeds ?? []) {
    if (!leaveReturnPassed(leaveBed, now)) continue;
    const admission = source.admissions?.find((stay) => stay.id === leaveBed.admissionId);
    if (!admission || admission.state === "departed" || awayStayCountsAsOnOrder(admission, source)) continue;
    rows.push({ leaveBed, admission });
  }
  return rows.sort((a, b) => a.leaveBed.expectedReturn - b.leaveBed.expectedReturn);
}
