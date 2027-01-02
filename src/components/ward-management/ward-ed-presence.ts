import { isCommunityReferral } from "./search/community-referral";
import { startsAcceptedJourneyAtEd } from "./ward-accepted-awaiting-pull";
import type { Instant } from "./ward-clock";
import type { Movement, Referral } from "./ward-model";
import { hasArrivedInDepartment } from "./ward-referrals";
import { backInEd } from "./ward-stage-copy";

/**
 * A ward transfer may retain an ED routing id; it never originated as an ED wait. D-76: nor did a
 * journey from an accepted community referral, which has no ED at all.
 */
export function isEdOriginJourney(movement: Pick<Movement, "sourceAdmissionId" | "originEdId">): boolean {
  return movement.sourceAdmissionId === undefined && movement.originEdId !== undefined;
}

/**
 * Ward Lead audit (2026-09-17): the two exact `closure.reason` strings `WITHDRAW_REFERRAL`
 * (`ward-flow-reducer.ts`) writes when the REFERRER (this department, dispatching as `"ed"`)
 * withdraws or revokes — never when the coordinator does (`"The coordinator revoked the accepted
 * referral"`), and never any other closure (`RECORD_ED_OUTCOME`, `REFER_TO_COMMUNITY_TEAM`,
 * arrival). This department raised the withdrawal, so it stays accountable for knowing it
 * happened — a coordinator-driven revocation or any other closure is somebody else's decision and
 * stays off this board, exactly like every other closed movement.
 */
const ED_INITIATED_WITHDRAWAL_REASONS = [
  "The referrer withdrew the referral",
  "The referrer revoked the accepted referral",
] as const;

export function isEdInitiatedWithdrawal(movement: Movement): boolean {
  return (
    movement.closure !== undefined &&
    (ED_INITIATED_WITHDRAWAL_REASONS as readonly string[]).includes(movement.closure.reason)
  );
}

type DepartureRecord = Pick<Movement, "leftDepartmentAt" | "transport"> & Partial<Pick<Movement, "stageChanges">>;

/**
 * Recorded physical departure only. Acceptance and closure alone do not establish departure. A person
 * brought back to this ED has not left it, so their wait runs on from when they first arrived.
 */
export function recordedEdDeparture(movement: DepartureRecord): Instant | undefined {
  if (backInEd(movement)) return undefined;
  // Brought back and since recorded as left: the trip that failed was not their departure.
  if (backInEd({ transport: movement.transport })) return movement.leftDepartmentAt;
  const times = [
    movement.leftDepartmentAt,
    movement.transport?.collectedAt,
    ...(movement.stageChanges ?? [])
      .filter((change) => change.to === "moving" || change.to === "arrived")
      .map((change) => change.at),
  ].filter((at): at is Instant => at !== undefined && Number.isFinite(at));
  return times.length ? Math.min(...times) : undefined;
}

/** Gone from the ED: a departure is recorded, or the journey is on the road with no time for it. */
export function hasLeftEd(movement: DepartureRecord & Pick<Movement, "stage">): boolean {
  return recordedEdDeparture(movement) !== undefined || (movement.stage === "moving" && !backInEd(movement));
}

/** Physical ED presence while still awaiting an inpatient bed, rather than transit accountability. */
export function isWaitingInEd(movement: Movement): boolean {
  return (
    isEdOriginJourney(movement) &&
    !movement.closure &&
    movement.edOutcome === undefined &&
    movement.stage !== "arrived" &&
    !hasLeftEd(movement)
  );
}

/** Recorded ED departure, with closure as a fallback. Unknown transit departure stays unknown. */
export function edInpatientWaitEnd(movement: Movement, now: Instant): Instant | null {
  const departure = recordedEdDeparture(movement);
  if (departure !== undefined) return departure;
  if (movement.closure) return movement.closure.at;
  if (movement.stage === "arrived" || hasLeftEd(movement)) return null;
  return now;
}

/**
 * Review 20 Dec 2026 (ED desk, demo and live): ONE answer to "is this referral's person in the
 * emergency department at its origin site now?", read by the ED board's "Asked for a ward bed" list
 * and by Find (the Patients census), so the two never disagree about who is at an ED.
 *
 * In the department: one whose person is recorded as arrived (`hasArrivedInDepartment`), even if
 * community-sourced, or a referral made from inside the ED (an ED or ambulance referral, A9-13,
 * `startsAcceptedJourneyAtEd`).
 * Not in the department: a community referral with no recorded arrival (D-76), and any other referral whose person has not
 * arrived yet, such as a crisis service's expect, which the ED screen lists under Expects.
 */
export function referralPersonInEd(
  referral: Pick<Referral, "source" | "originSiteCode" | "inDepartmentAt" | "triagedAt">,
): boolean {
  if (referral.originSiteCode === undefined) return false;
  // A recorded arrival is a physical fact and wins over the source: a community-sourced ED expect
  // that has arrived (`RECORD_ARRIVED_IN_DEPARTMENT`) is in the ED. A direct community-to-ward
  // referral never records an arrival, so it stays out.
  if (hasArrivedInDepartment(referral)) return true;
  if (isCommunityReferral(referral)) return false;
  return startsAcceptedJourneyAtEd(referral.source);
}
