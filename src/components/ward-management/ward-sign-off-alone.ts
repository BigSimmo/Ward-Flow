import type { Instant } from "@/components/ward-management/ward-clock";
import {
  dischargeCriteriaStatus,
  type CriteriaEligibility,
  type DischargeCriteriaRecord,
} from "@/components/ward-management/ward-discharge-criteria";
import { admissionCriteriaEligibility } from "@/components/ward-management/ward-discharge-records";
import type { Admission } from "@/components/ward-management/ward-admissions";
import type { BedRelease } from "@/components/ward-management/ward-model";
import { voluntaryAbsence } from "@/components/ward-management/ward-absence-words";
import { leaveStateWords, type LeaveBed } from "@/components/ward-management/ward-model-leave";

export const SIGN_OFF_ALONE = "Sign this person off alone.";

/**
 * Why a person is left out of a group discharge sign-off, or null when they can be in it: on leave,
 * past their date, or with discharge criteria not met (clinical sitting 26 Dec 2026, Q27h). They can
 * still be signed off one at a time. The one rule for Decisions and Weekend discharges.
 */
export function signOffAloneReason({
  leave,
  voluntary = false,
  expectedAt,
  criteria,
  eligibility,
  now,
}: {
  leave: Pick<LeaveBed, "expectedReturn" | "absentWithoutLeave"> | undefined;
  /** D-493: the absence is a voluntary patient's (`voluntaryAbsence`), so it reads "Not back from leave". */
  voluntary?: boolean;
  expectedAt: Instant | null;
  criteria: DischargeCriteriaRecord | null | undefined;
  eligibility: CriteriaEligibility;
  now: Instant;
}): string | null {
  const reasons: string[] = [];
  if (leave) reasons.push(leaveStateWords(leave, now, voluntary));
  if (expectedAt !== null && expectedAt < now) reasons.push("Past their date");
  const status = dischargeCriteriaStatus(criteria, eligibility, now);
  if (status.kind === "in_progress") reasons.push(`Criteria ${status.met} of ${status.total} met`);
  if (status.kind === "lapsed") reasons.push("Criteria review due");
  if (status.kind === "paused") reasons.push("Criteria paused");
  if (reasons.length === 0) return null;
  // One sentence: only its first word keeps its capital.
  return reasons.map((reason, index) => (index === 0 ? reason : reason[0].toLowerCase() + reason.slice(1))).join(", ");
}

/** `signOffAloneReason` for one release, read from the ward's records. */
export function staySignOffAloneReason(
  records: Parameters<typeof admissionCriteriaEligibility>[0] & {
    admissions: readonly Admission[];
    leaveBeds: readonly LeaveBed[];
  },
  release: Pick<BedRelease, "admissionId" | "expectedAt">,
  now: Instant,
): string | undefined {
  const stay = records.admissions.find((admission) => admission.id === release.admissionId);
  if (!stay) return undefined;
  const leave = records.leaveBeds.find((leaveBed) => leaveBed.admissionId === stay.id);
  return (
    signOffAloneReason({
      leave,
      voluntary: leave !== undefined && voluntaryAbsence(leave, records),
      expectedAt: release.expectedAt,
      criteria: stay.dischargeCriteria,
      eligibility: admissionCriteriaEligibility(records, stay),
      now,
    }) ?? undefined
  );
}
