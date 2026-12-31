import type { Instant } from "@/components/ward-management/ward-clock";
import type { WardReferralInboxEntry } from "@/components/ward-management/referrals/referral-inbox";
import type { Admission } from "@/components/ward-management/ward-admissions";
import type { Movement, Unit } from "@/components/ward-management/ward-model";
import type { ResolvedPatientInfo, resolveSubjectPatient } from "@/components/ward-management/ward-patient-resolver";
import { startsAcceptedJourney } from "@/components/ward-management/ward-accepted-awaiting-pull";
import { wardTransferNeedsCoordinator } from "@/components/ward-management/ward-referrals";
import type { WaitingReferral } from "./ward-bed-board";
import { queueWaitStartedAt } from "@/components/ward-management/ward-priority";
import { byRecordOrder } from "@/components/ward-management/ward-record-order";

/**
 * The Bed board's waiting list: the referrals waiting for this ward that it can place, straight from
 * the inbox, then (v10 pass 3) the people the coordinator referred here, placed with
 * ACCEPT_IN_PRINCIPLE. REG-29 (26 Dec 2026): people already accepted with no bed pulled come first,
 * and every row says "Accepted" or "Not decided yet". Split out of `ward-screen.tsx` to keep it under its line cap.
 */
export function boardWaitingReferrals({
  inboxEntries,
  movements,
  admissions,
  incoming,
  accepted = [],
  unitId,
  units,
  now,
  resolvePatientIdentity,
}: {
  inboxEntries: readonly WardReferralInboxEntry[];
  movements: readonly Movement[];
  admissions: readonly Admission[];
  incoming: readonly Movement[];
  /** The movements this ward accepted, whatever their stage. */
  accepted?: readonly Movement[];
  unitId: string;
  units: readonly Unit[];
  now: Instant;
  resolvePatientIdentity: (subject: Parameters<typeof resolveSubjectPatient>[0]) => ResolvedPatientInfo;
}): WaitingReferral[] {
  const movementRow = (movement: Movement): WaitingReferral => ({
    kind: "movement",
    id: movement.id,
    name: resolvePatientIdentity(movement).formalName,
    umrn: resolvePatientIdentity(movement).umrn,
    sex: movement.sex === "Female" ? "F" : movement.sex === "Male" ? "M" : "Not recorded",
    waitedMinutes: Math.max(0, now - queueWaitStartedAt(movement)),
    ...(movement.referredAt === undefined ? { waitClock: "since the request" as const } : {}),
    secureBedNeeded: movement.security === "Secure",
  });
  const waiting: WaitingReferral[] = [
    ...accepted
      .filter((movement) => movement.stage === "accepted_awaiting_bed")
      .map((movement) => ({ ...movementRow(movement), accepted: true, heldBed: movement.heldBedNumber })),
    ...inboxEntries
      .filter(
        (entry) =>
          (entry.state === "queued" || entry.state === "accepted") &&
          entry.withdrawnAt === undefined &&
          !movements.some(
            (movement) =>
              movement.referralId === entry.id &&
              // PJ-02: a transfer whose bed pull was released waits here for a bed again.
              !(entry.source === "psychiatric_ward" && movement.closure?.outcome === "did_not_proceed"),
          ) &&
          !admissions.some(
            (admission) =>
              admission.referralId === entry.id &&
              (admission.state === "pulled" || admission.state === "occupied" || admission.state === "departed"),
          ),
      )
      .map((entry) => ({
        id: entry.id,
        accepted: entry.state === "accepted",
        startsJourney: startsAcceptedJourney(entry),
        // An ED or community pull names its bed on the Pull the bed sheet instead.
        heldBed: entry.source === "psychiatric_ward" ? entry.heldBedNumber : undefined,
        name: resolvePatientIdentity(entry).formalName,
        umrn: resolvePatientIdentity(entry).umrn,
        sex: entry.destination.sex === "Female" ? "F" : entry.destination.sex === "Male" ? "M" : entry.destination.sex,
        waitedMinutes: Math.max(0, now - entry.raisedAt),
        secureBedNeeded: entry.destination.secureBedNeeded === true,
        blockedReason:
          entry.state === "queued" && wardTransferNeedsCoordinator(entry, unitId, units)
            ? "Coordinator accepts transfers from another hospital"
            : undefined,
      })),
    ...incoming.map(movementRow),
  ];
  // R2-10-15: longest wait first (D-71 item 3, D-602 item 2). REG-29: people already accepted come first.
  waiting.sort((a, b) => b.waitedMinutes - a.waitedMinutes || byRecordOrder(a, b));
  return [...waiting.filter((row) => row.accepted), ...waiting.filter((row) => !row.accepted)];
}
