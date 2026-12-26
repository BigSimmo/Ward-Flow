import { smallNumberParts } from "../ward-access-scope-records";
import type { Admission } from "../ward-admissions";
import { MINUTES_PER_DAY, type Instant } from "../ward-clock";
import { CLINICAL_VALUES } from "../ward-clinical-values";

/** Days counted back. A reporting window only; it is no legal or clinical limit. */
export const PAST_ABSENCE_DAYS: number = CLINICAL_VALUES.pastAbsenceWindow.value;

/**
 * Absences without leave that have ended (clinical sitting 26 Dec 2026, Q28k), from the ended leaves
 * kept on each stay. A person still absent is not counted here: they have their own current count.
 */
export function pastAbsences(admissions: readonly Pick<Admission, "endedLeaves">[], now: Instant): number {
  return admissions.reduce(
    (sum, stay) =>
      sum +
      (stay.endedLeaves ?? []).filter(
        (leave) =>
          leave.absentWithoutLeave !== undefined &&
          leave.endedAt <= now &&
          leave.endedAt > now - PAST_ABSENCE_DAYS * MINUTES_PER_DAY,
      ).length,
    0,
  );
}

export type PastAbsenceRow = { code: string; name: string; text: string };

/** One row a hospital with any, small counts hidden so one person cannot be picked out. */
export function pastAbsenceRows(
  sites: readonly { code: string; name: string; unitIds: readonly string[] }[],
  admissions: readonly Admission[],
  now: Instant,
): PastAbsenceRow[] {
  const counts = sites.map((site) =>
    pastAbsences(
      admissions.filter((stay) => site.unitIds.includes(stay.unitId)),
      now,
    ),
  );
  return smallNumberParts(counts).flatMap((part, index) =>
    part === 0 ? [] : [{ code: sites[index]!.code, name: sites[index]!.name, text: String(part) }],
  );
}
