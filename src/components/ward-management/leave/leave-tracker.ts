import { dayOf, type Instant } from "@/components/ward-management/ward-clock";
import { wardStaySeats } from "@/components/ward-management/ward/ward-bed-layout";
import type { Admission } from "@/components/ward-management/ward-admissions";
import type { BedRelease, LeaveBed, Movement, Referral, Unit } from "@/components/ward-management/ward-model";
import type { Patient } from "@/components/ward-management/ward-patients";
import { absenceWords, voluntaryAbsence } from "@/components/ward-management/ward-absence-words";
import { awayStayCountsAsOnOrder } from "@/components/ward-management/ward-stay-legal";
import type { PlannedAdmission } from "@/components/ward-management/ward-admissions";
import type { WfTone } from "@/components/wf";

import {
  leaveReturnPassed,
  leaveSpanOf,
  neverOnLeave,
  NOT_BACK_FROM_LEAVE,
} from "@/components/ward-management/ward-model-leave";
import { leaveOpenWarning } from "@/components/ward-management/ward-leave-open-warning";

import { LEAVE_BED_OPEN_WARNING_MINUTES } from "@/components/ward-management/ward-operational-defaults";

export { leaveOpenWarning };

/**
 * Leave, shared by the Tools sheet's "Leave due" and the Leave page (feature 23, Josh 9 Nov 2026).
 *
 * No new clinical threshold: a leave is Overdue once its recorded expected return has passed, Due
 * back today when that return falls on today, and Absent without leave while the ward's absence
 * record stands. These are the same reads the Leave due tool already made.
 */

/** Due back by the end of today, or already overdue. An absence without leave is not "due back". */
export function leaveDueToday(leave: LeaveBed, now: Instant): boolean {
  return !leave.absentWithoutLeave && dayOf(leave.expectedReturn) <= dayOf(now);
}

/** Said in place of a bed number when the stay has neither a recorded number nor a board seat. */
const BED_NOT_RECORDED = "Bed not recorded";

/**
 * The bed a leave record holds: the number the ward board shows for that stay. That is the stay's
 * recorded bed number, else its fixed seat (`wardStaySeats`, the same seat the board's layout uses).
 * A stay with neither reads "Bed not recorded", never a number worked out from list order (R-BEDS-6).
 */
export function leaveBedLabels(
  unit: Unit,
  unitLeave: readonly LeaveBed[],
  admissions: readonly Admission[],
): Map<string, string> {
  const labels = new Map<string, string>();
  const seats = wardStaySeats(
    unit,
    admissions.filter((admission) => admission.unitId === unit.id),
  );
  unitLeave.forEach((leave) => {
    const recorded = admissions.find((admission) => admission.id === leave.admissionId)?.bedNumber;
    const number = recorded ?? seats.get(leave.admissionId);
    labels.set(leave.id, number === undefined ? BED_NOT_RECORDED : `Bed ${String(number).padStart(2, "0")}`);
  });
  return labels;
}

export type LeaveStatus = "absent" | "overdue" | "due_today" | "on_leave";

const LEAVE_STATUS_LABEL: Record<LeaveStatus, string> = {
  absent: "Absent without leave",
  // MR-05 (26 Dec 2026): one name everywhere.
  overdue: NOT_BACK_FROM_LEAVE,
  due_today: "Due back today",
  on_leave: "On leave",
};

const STATUS_ORDER: Record<LeaveStatus, number> = { absent: 0, overdue: 1, due_today: 2, on_leave: 3 };

export function leaveStatus(leave: LeaveBed, now: Instant): LeaveStatus {
  if (leave.absentWithoutLeave) return "absent";
  // The one rule every screen reads (live ward desk review, 20 Dec 2026).
  if (leaveReturnPassed(leave, now)) return "overdue";
  if (dayOf(leave.expectedReturn) === dayOf(now)) return "due_today";
  return "on_leave";
}

/** Red for act now, as Due back marks it: missing or late back. Amber when recorded Voluntary (D-332, D-493). */
const LEAVE_STATUS_TONE: Record<LeaveStatus, WfTone> = {
  absent: "danger",
  overdue: "danger",
  due_today: "info",
  on_leave: "neutral",
};

const LEAVE_KIND_LABEL: Record<NonNullable<LeaveBed["kind"]>, string> = {
  off_ward: "Off-ward leave",
  medical_trip: "Medical trip",
};

export type LeaveTrackerRow = {
  id: string;
  unitId: string;
  wardName: string;
  bedLabel: string;
  admission: Admission | undefined;
  kind: string;
  /** Absent straight from the ward, so there is no return time to show. */
  noLeave: boolean;
  leftAt: Instant;
  expectedReturn: Instant;
  /** Q22 (26 Dec 2026): `expectedReturn` is a "Check by" time; nobody knew the return time. */
  returnTimeNotKnown: boolean;
  status: LeaveStatus;
  /** The status in words, and its tone: an absence follows the recorded legal status (D-493). */
  statusWords: string;
  statusTone: WfTone;
  /** The 24-hour "consider opening the bed" words, once that long on leave. */
  openWarning: string | undefined;
  /** Away at least the signed 24 hours (R-BEDS-7): the "Over 24 h" chip and the Open ward link. */
  over24h: boolean;
};

/** Everyone on leave on the given wards: the most pressing first, then by expected return. */
export function leaveTrackerRows(
  input: {
    leaveBeds: readonly LeaveBed[];
    units: readonly Unit[];
    admissions: readonly Admission[];
    bedReleases: BedRelease[];
    movements: readonly Movement[];
    referrals: readonly Referral[];
    /** Left out, a legal status only on the patient record is not known and keeps the stronger words. */
    patients?: readonly Patient[];
    plannedAdmissions?: readonly PlannedAdmission[];
  },
  now: Instant,
  includeUnit: (unitId: string) => boolean,
  wardName: (unit: Unit) => string = (unit) => unit.name,
): LeaveTrackerRow[] {
  const rows: LeaveTrackerRow[] = [];
  for (const unit of input.units) {
    if (!includeUnit(unit.id)) continue;
    const unitLeave = input.leaveBeds.filter((leave) => leave.unitId === unit.id);
    if (unitLeave.length === 0) continue;
    const labels = leaveBedLabels(unit, unitLeave, input.admissions);
    for (const leave of unitLeave) {
      const admission = input.admissions.find((candidate) => candidate.id === leave.admissionId);
      const status = leaveStatus(leave, now);
      const amber =
        status === "absent"
          ? voluntaryAbsence(leave, input)
          : status === "overdue" && admission !== undefined && !awayStayCountsAsOnOrder(admission, input);
      rows.push({
        id: leave.id,
        unitId: unit.id,
        wardName: wardName(unit),
        bedLabel: labels.get(leave.id) ?? "Bed on leave",
        admission,
        // MOCK-UP CARE-5: an overnight leave says so, as recorded.
        kind: neverOnLeave(leave)
          ? "No leave recorded"
          : LEAVE_KIND_LABEL[leave.kind ?? "off_ward"] + (leaveSpanOf(leave) === "overnight" ? " · Overnight" : ""),
        noLeave: neverOnLeave(leave),
        leftAt: leave.confirmedAt,
        expectedReturn: leave.expectedReturn,
        returnTimeNotKnown: leave.returnTimeNotKnown === true,
        status,
        statusWords: status === "absent" ? absenceWords(amber).words : LEAVE_STATUS_LABEL[status],
        statusTone: amber ? "warning" : LEAVE_STATUS_TONE[status],
        openWarning: leaveOpenWarning(leave, now),
        over24h: now - leave.confirmedAt >= LEAVE_BED_OPEN_WARNING_MINUTES,
      });
    }
  }
  return rows.sort(
    (left, right) =>
      STATUS_ORDER[left.status] - STATUS_ORDER[right.status] || left.expectedReturn - right.expectedReturn,
  );
}
