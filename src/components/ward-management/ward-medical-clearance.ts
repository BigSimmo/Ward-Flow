import { NOT_CLEARED_PULL_REASONS } from "./ward-clinical-reasons";
import type { Movement, Referral } from "./ward-model";
import { movementPatientIdentityMatchesRecord } from "./ward-patient-resolver";

/** Read a recorded fact, never a screen-only clearance draft or an inferred status. */
export function recordedMovementMedicalClearance(
  movement: Movement,
  referrals: readonly Pick<Referral, "id" | "patientId" | "medicalClearance">[],
) {
  const linked =
    movement.referralId === undefined
      ? undefined
      : referrals.find(
          (referral) => referral.id === movement.referralId && movementPatientIdentityMatchesRecord(movement, referral),
        )?.medicalClearance;
  const own = movement.medicalClearance;
  if (own === undefined) return linked;
  if (linked === undefined || own.at >= linked.at) return own;
  return linked;
}

/** What the clearance words and the pull warning read from the referral a movement came from. */
export type ClearanceReferral = Pick<Referral, "id" | "patientId" | "medicalClearance" | "intake" | "raisedAt">;

/**
 * True when someone recorded "Not medically cleared" (clinical sitting 26 Dec 2026, Q27a). A referral
 * sent with clearance still pending is carried onto its journey as not cleared at the time it was
 * sent; that is an answer not given yet, never a recorded "Not medically cleared" (D-211).
 */
export function recordedNotMedicallyCleared(movement: Movement, referrals: readonly ClearanceReferral[]): boolean {
  const recorded = recordedMovementMedicalClearance(movement, referrals);
  return recorded?.cleared === false && !clearancePendingAtReferral(movement, recorded, referrals);
}

export function clearancePendingAtReferral(
  movement: Pick<Movement, "referralId">,
  recorded: { cleared: boolean; at: number } | undefined,
  referrals: readonly ClearanceReferral[],
): boolean {
  if (recorded?.cleared !== false || movement.referralId === undefined) return false;
  const referral = referrals.find((item) => item.id === movement.referralId);
  return (
    referral !== undefined &&
    referral.medicalClearance === undefined &&
    referral.intake?.medicalClearance?.cleared === false &&
    recorded.at === referral.raisedAt
  );
}

/** The refusal when a bed is pulled over a recorded "Not medically cleared" with no reason chosen. */
export const PULL_NEEDS_NOT_CLEARED_REASON =
  "ED has recorded this person as not medically cleared. You can still pull the bed. A reason is needed.";

/** Why a pull is refused for clearance, or null. The reason comes from the fixed list, never typed. */
export function notClearedPullRefusal(
  movement: Movement,
  referrals: readonly ClearanceReferral[],
  reason: unknown,
): string | null {
  const listed = (NOT_CLEARED_PULL_REASONS as readonly unknown[]).includes(reason);
  if (reason !== undefined && !listed) return "The reason for pulling the bed must be chosen from the list";
  return !listed && recordedNotMedicallyCleared(movement, referrals) ? PULL_NEEDS_NOT_CLEARED_REASON : null;
}
