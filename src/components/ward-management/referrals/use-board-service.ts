"use client";

import { useMemo } from "react";

import { useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { movementOfferNoReplyWaits } from "@/components/ward-management/referrals/referral-no-reply";
import { askedByDeskWards, wardOffersOutsideQueue } from "@/components/ward-management/referrals/home-ward-offers";
import { referralAllWardsDeclined } from "@/components/ward-management/referrals/referral-board-model";
import { isOverdue } from "@/components/ward-management/referrals/referral-board-parts";
import type { ReplyRules } from "@/components/ward-management/referrals/referral-due";
import { useServiceScope } from "@/components/ward-management/shell/ward-service-store";
import type { Movement, Referral, Unit } from "@/components/ward-management/ward-model";
import { byRecordOrder } from "@/components/ward-management/ward-record-order";
import { movementBelongsToService, referralBelongsToService } from "@/components/ward-management/ward-service-scope";

/**
 * D-674: the Referrals lists follow the chosen service, and the bar above them says how many that
 * hides. A desk held to its own place (`ownPlace`) has no service to choose.
 */
export function useBoardService(ownPlace: boolean, movements: Movement[], units: Unit[]) {
  const chosen = useServiceScope();
  const service = ownPlace ? null : chosen;
  return {
    service,
    inService: (referral: Referral) => service === null || referralBelongsToService(referral, service, units),
    listedMovements:
      service === null ? movements : movements.filter((movement) => movementBelongsToService(movement, service, units)),
  };
}

/**
 * The queue this board lists, held to the chosen service. A ward's own requests to other wards
 * (`asked`) come last.
 *
 * R-BEDS-13: on the coordinator's desk (`keepDeclined`) a referral every asked ward declined stays in
 * the queue, in wait order, until it is placed, closed or handed back; History no longer lists it.
 */
export function boardQueues(
  lists: { queued: Referral[]; decided: Referral[] },
  keepDeclined: boolean,
  inService: (referral: Referral) => boolean,
  deskUnitIds: readonly string[],
) {
  const declinedStay = keepDeclined ? lists.decided.filter((referral) => referralAllWardsDeclined(referral)) : [];
  const allQueued = declinedStay.length
    ? [...lists.queued, ...declinedStay].sort((a, b) => a.raisedAt - b.raisedAt || byRecordOrder(a, b))
    : lists.queued;
  const listed = allQueued.filter(inService);
  const asked = listed.filter((referral) => askedByDeskWards(referral, deskUnitIds));
  const toAnswer = listed.filter((referral) => !asked.includes(referral));
  return {
    allQueued,
    asked,
    toAnswer,
    queued: [...toAnswer, ...asked],
    declinedStayIds: new Set(declinedStay.map((referral) => referral.id)),
  };
}

/**
 * D-674: nobody is lost silently. What the chosen service hides from the queue, History and the ward
 * offers, naming how many are overdue. Nothing with no service chosen.
 */
export function hiddenReferralsNote(
  service: string | null,
  hidden: Referral[],
  now: number,
  rules: ReplyRules,
  { offers, past }: { offers: number; past: number },
): string | undefined {
  if (service === null) return undefined;
  const overdue = hidden.filter((referral) => isOverdue(referral, now, rules)).length;
  const parts = [
    hidden.length > 0 ? `${hidden.length} to decide${overdue > 0 ? ` (${overdue} overdue)` : ""}` : undefined,
    offers > 0 ? `${offers} ward ${offers === 1 ? "offer" : "offers"}` : undefined,
    past > 0 ? `${past} in History` : undefined,
  ].filter(Boolean);
  return parts.length > 0 ? `Hidden outside ${service}: ${parts.join(", ")}.` : undefined;
}

/** The listed referral raised first. */
export function longestWaiting(listed: Referral[]): Referral | undefined {
  return listed.length > 0
    ? listed.reduce((oldest, referral) => (referral.raisedAt < oldest.raisedAt ? referral : oldest))
    : undefined;
}

/**
 * The next overdue referral after the chosen one in the queue, else the first overdue. With nothing
 * chosen, the one waiting longest, so the banner carries the longest wait (LE-08).
 */
export function nextOverdueAfter(
  selectedId: string | null | undefined,
  queued: Referral[],
  overdue: Referral[],
): Referral | undefined {
  const index = queued.findIndex((referral) => referral.id === selectedId);
  if (index === -1) return longestWaiting(overdue);
  return queued.slice(index + 1).find((referral) => overdue.includes(referral)) ?? overdue[0];
}

/** The beds offered straight to a ward, as a ward or site desk's Queue rows, and how many are past their limit. */
export function useDeskOffers(listed: boolean, now: number) {
  const { movements, referrals, units, configuration } = useWardFlowSelect(
    "movements",
    "referrals",
    "units",
    "configuration",
  );
  const deskOffers = useMemo(
    () => (listed ? wardOffersOutsideQueue(movements, referrals) : []),
    [listed, movements, referrals],
  );
  const deskOverdueOffers = deskOffers.filter((movement) =>
    movementOfferNoReplyWaits(movement, now, configuration, units).some((wait) => wait.pastLimit),
  ).length;
  return { deskOffers, deskOverdueOffers };
}
