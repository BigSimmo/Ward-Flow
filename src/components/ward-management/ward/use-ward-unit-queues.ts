import { byRecordOrder } from "@/components/ward-management/ward-record-order";
import { useMemo } from "react";
import type { Admission } from "@/components/ward-management/ward-admissions";
import type { Instant } from "@/components/ward-management/ward-clock";
import { isOpen, isStoppedTransportAwaitingRelease } from "@/components/ward-management/ward-derivations";
import {
  awaitingWardAnswer,
  isWaitlistReason,
  recordedWithoutPlace,
  waitlistAnswersWithoutDecline,
} from "@/components/ward-management/ward-waitlist";
import { isStayStandIn } from "@/components/ward-management/ward-stay-form-movement";
import { repeatedAcceptanceIds } from "@/components/ward-management/ward-undone-pull";
import type { BedRelease, DeclineReason, LeaveBed, Movement, Unit } from "@/components/ward-management/ward-model";

/**
 * R2-10-10: pulled beds read oldest pull first. The pull time is the bed's own `pulledAt`, else the
 * journey's latest change to "pulled"; with neither recorded it sorts after the known ones. People
 * with no bed pulled yet keep their order.
 */
export function oldestPullFirst(rows: readonly Movement[], admissions: readonly Admission[] = []): Movement[] {
  const pulledAt = (movement: Movement) => {
    if (movement.stage === "accepted_awaiting_bed") return Number.MAX_SAFE_INTEGER;
    return (
      admissions.find((admission) => admission.id === movement.admissionId)?.pulledAt ??
      movement.stageChanges.findLast((change) => change.to === "pulled")?.at ??
      Number.MAX_SAFE_INTEGER
    );
  };
  return [...rows].sort((left, right) => pulledAt(left) - pulledAt(right));
}

/**
 * The ward's own lists, read from the shared board: releases still on the ward, beds held for leave,
 * referrals waiting on this ward, accepted and stopped transfers, this ward's recent answers and
 * withdrawn referrals. Moved unchanged from `ward-screen.tsx` (H-0283); every list is empty while
 * the ward is not found.
 */
export function useWardUnitQueues({
  unit,
  bedReleases,
  leaveBeds,
  movements,
  admissions,
}: {
  unit: Unit | undefined;
  bedReleases: readonly BedRelease[];
  leaveBeds: readonly LeaveBed[];
  movements: readonly Movement[];
  /** The stays, for each pulled bed's own pull time. */
  admissions?: readonly Admission[];
}) {
  const pendingBedReleases = useMemo(
    () => (!unit ? [] : bedReleases.filter((release) => release.unitId === unit.id && release.state !== "discharged")),
    [bedReleases, unit],
  );
  const unitLeaveBeds = useMemo(
    () => (!unit ? [] : leaveBeds.filter((bed) => bed.unitId === unit.id)),
    [leaveBeds, unit],
  );
  const incoming = useMemo(
    () =>
      !unit
        ? []
        : movements
            .filter(
              (movement) =>
                isOpen(movement) && movement.stage === "destination_review" && awaitingWardAnswer(movement, unit.id),
            )
            .sort((left, right) => left.openedAt - right.openedAt || byRecordOrder(left, right)),
    [movements, unit],
  );
  const accepted = useMemo(
    () =>
      !unit
        ? []
        : oldestPullFirst(
            movements.filter((movement) => isOpen(movement) && movement.acceptedUnitId === unit.id),
            admissions,
          ),
    [movements, unit, admissions],
  );
  const heldAfterStop = useMemo(
    () =>
      !unit
        ? []
        : movements.filter(
            (movement) => isStoppedTransportAwaitingRelease(movement) && movement.acceptedUnitId === unit.id,
          ),
    [movements, unit],
  );
  const recentAnswers = useMemo(() => {
    if (!unit) return [];
    // FLOW-3: an undone pull is not a second acceptance; one acceptance shows once.
    const repeated = repeatedAcceptanceIds(movements, unit.id);
    return movements
      .flatMap((movement) => {
        // REG-211: a form recorded on a stay makes a stand-in journey; the ward answered nothing.
        if (isStayStandIn(movement.id)) return [];
        const wardAnswers: Array<{
          key: string;
          movementId: string;
          outcome: "Accepted" | "Declined" | "Waitlisted" | "No bed yet";
          at?: Instant;
          reason?: DeclineReason;
        }> = [];

        if (movement.acceptedUnitId === unit.id && !repeated.has(movement.id)) {
          wardAnswers.push({
            key: `${movement.id}-accepted`,
            movementId: movement.id,
            outcome: "Accepted",
            at: movement.acceptedAt,
          });
        }

        movement.declines
          .filter((decline) => decline.unitId === unit.id)
          .forEach((decline, index) => {
            wardAnswers.push({
              key: `${movement.id}-declined-${index}`,
              movementId: movement.id,
              // A9-05: "No suitable bed" puts the referral on this ward's wait list.
              outcome: recordedWithoutPlace(movement, decline)
                ? "No bed yet"
                : isWaitlistReason(decline.reason)
                  ? "Waitlisted"
                  : "Declined",
              at: decline.at,
              reason: decline.reason,
            });
          });

        waitlistAnswersWithoutDecline(movement, unit.id).forEach((entry, index) => {
          wardAnswers.push({
            key: `${movement.id}-waitlisted-${index}`,
            movementId: movement.id,
            outcome: "Waitlisted",
            at: entry.at,
          });
        });

        return wardAnswers;
      })
      .sort((left, right) => (right.at ?? Number.NEGATIVE_INFINITY) - (left.at ?? Number.NEGATIVE_INFINITY));
  }, [movements, unit]);
  const withdrawn = useMemo(
    () =>
      !unit
        ? []
        : movements.filter((movement) => movement.withdrawnReferrals.some((entry) => entry.unitId === unit.id)),
    [movements, unit],
  );
  return { pendingBedReleases, unitLeaveBeds, incoming, accepted, heldAfterStop, recentAnswers, withdrawn };
}
