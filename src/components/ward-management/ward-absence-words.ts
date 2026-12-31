import type { Admission } from "@/components/ward-management/ward-admissions";
import { NOT_BACK_FROM_LEAVE, type LeaveBed } from "@/components/ward-management/ward-model-leave";
import { stayAbsenceVoluntary, type StayLegalSource } from "@/components/ward-management/ward-stay-legal";

/**
 * D-493 item 1, on every list: a recorded absence reads "Not back from leave" (amber) for a patient
 * recorded Voluntary and "Absent without leave" (red) for a person on an order. Only a recorded
 * Voluntary is voluntary: a stay that cannot be found, or a status not recorded, keeps the stronger
 * words (D-332). Words and tone only; the missing person steps are the same for both.
 */
export const ABSENT_WITHOUT_LEAVE = "Absent without leave";

export type AbsenceSource = StayLegalSource & { admissions: readonly Admission[] };

/** Whether the person this bed is held for is recorded absent and recorded Voluntary. */
export function voluntaryAbsence(
  leave: Pick<LeaveBed, "admissionId" | "absentWithoutLeave">,
  source: AbsenceSource | undefined,
): boolean {
  if (!leave.absentWithoutLeave || !source) return false;
  const stay = source.admissions.find((admission) => admission.id === leave.admissionId);
  return stay !== undefined && stayAbsenceVoluntary(stay, source);
}

/** The stays recorded absent whose patient is recorded Voluntary, for a list that marks many people. */
export function voluntaryAbsenceIds(
  leaveBeds: readonly Pick<LeaveBed, "admissionId" | "absentWithoutLeave">[],
  source: AbsenceSource,
): ReadonlySet<string> {
  return new Set(leaveBeds.filter((leave) => voluntaryAbsence(leave, source)).map((leave) => leave.admissionId));
}

/** The words and tone for one recorded absence. */
export function absenceWords(voluntary: boolean): {
  words: typeof ABSENT_WITHOUT_LEAVE | typeof NOT_BACK_FROM_LEAVE;
  tone: "danger" | "warning";
} {
  return voluntary ? { words: NOT_BACK_FROM_LEAVE, tone: "warning" } : { words: ABSENT_WITHOUT_LEAVE, tone: "danger" };
}

/** Recorded absences as two counts that add up to everyone absent, so nobody drops out of a figure. */
export function splitAbsences(
  leaveBeds: readonly Pick<LeaveBed, "admissionId" | "absentWithoutLeave">[],
  source: AbsenceSource | undefined,
): { absent: number; notBack: number } {
  const away = leaveBeds.filter((leave) => leave.absentWithoutLeave);
  const notBack = away.filter((leave) => voluntaryAbsence(leave, source)).length;
  return { absent: away.length - notBack, notBack };
}
