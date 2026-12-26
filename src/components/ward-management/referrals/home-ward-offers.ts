import { byRecordOrder } from "@/components/ward-management/ward-record-order";
import { isOpen, referralForMovement } from "@/components/ward-management/ward-derivations";
import type { Movement, Referral } from "@/components/ward-management/ward-model";
import { referralQueueOrder } from "@/components/ward-management/ward-referrals";
import { openRaisedFromEd } from "@/components/ward-management/referrals/referral-ed-raised";
import { awaitingWardAnswer } from "@/components/ward-management/ward-waitlist";
import { queueWaitStartedAt } from "@/components/ward-management/ward-priority";

/**
 * S-8 (audit 13 Oct 2026): ward offers made straight from Home (`REFER_TO_UNITS`: Offer on a
 * bedflow row, or Override on the placement shortlist) never reached the Referrals board, because
 * the board lists `Referral` records and a direct offer writes only the movement's
 * `referredUnitIds`. This is the list of those offers: an open movement with a ward still asked
 * and none accepted.
 *
 * Counted once: a movement whose own referral is still in the coordinator queue is already a row
 * on the board, so it is left out here. Longest wait first, as the queue is.
 */
export function wardOffersOutsideQueue(movements: readonly Movement[], referrals: Referral[]): Movement[] {
  const queuedIds = new Set(referralQueueOrder(referrals).map((referral) => referral.id));
  return movements
    .filter(
      (movement) =>
        isOpen(movement) &&
        movement.referredUnitIds.length > 0 &&
        movement.acceptedUnitId === undefined &&
        !queuedIds.has(referralForMovement(movement, referrals)?.id ?? ""),
    )
    .sort((a, b) => queueWaitStartedAt(a) - queueWaitStartedAt(b) || byRecordOrder(a, b));
}

/**
 * A9-30 (F-27, 13 Nov 2026): what a WARD desk has to answer, one count for the Referrals title, the
 * dock and menu badge and the empty line: the referrals queued for it plus the beds offered straight
 * to it (`wardOffersOutsideQueue`). The board used to say "Nothing for <ward> to answer" and badge 0
 * above "Offered to your ward 1, waiting on your answer". Off the ward desk an offer waits on a
 * ward, not on the reader, so other desks keep the queue count alone.
 */
export function wardDeskAnswerCount(
  queued: number,
  movements: readonly Movement[],
  referrals: Referral[],
  deskUnitIds?: readonly string[],
): number {
  const offers = wardOffersOutsideQueue(movements, referrals);
  return queued + (deskUnitIds === undefined ? offers : offersAwaitingDeskAnswer(offers, deskUnitIds)).length;
}

/**
 * PJ-21: a referral one of the desk's own wards sent, with no line still asking one of those wards.
 * Another ward answers it, so it is listed under "You asked" and never counted as this desk's to answer.
 */
export function askedByDeskWards(referral: Referral, deskUnitIds: readonly string[]): boolean {
  return (
    referral.source === "psychiatric_ward" &&
    referral.originUnitId !== undefined &&
    deskUnitIds.includes(referral.originUnitId) &&
    !referral.destinations.some(
      (line) =>
        line.state === "queued" &&
        line.withdrawnAt === undefined &&
        line.destination.kind === "psychiatric_ward" &&
        line.destination.unitId !== undefined &&
        deskUnitIds.includes(line.destination.unitId),
    )
  );
}

/** The desks whose Referrals figure differs in formula (B3, 5 Dec 2026). */
export type ReferralDeskCount =
  | { kind: "ward"; deskUnitIds?: readonly string[] }
  | { kind: "site" }
  | { kind: "ed"; edId: string | undefined }
  | { kind: "queue" };

/**
 * B3 (mechanism review 1 Dec 2026): the one Referrals figure per desk, read by the rail, dock and
 * menu badge (`ward-nav-counts.ts`) and by the Referrals page (`referral-board.tsx`), so the badge
 * and the page title cannot drift. `queued` is the number of referrals waiting on the desk's answer.
 * Ward: the queue plus the offers still awaiting one of the desk's wards (items 24 and 41). Site
 * (D-285): the queue plus every ward offer. ED (D-285): what the ED raised and is still open, plus
 * the ED reviews asked of it. Any other desk: the queue alone.
 */
export function referralDeskCount(
  desk: ReferralDeskCount,
  queued: number,
  movements: readonly Movement[],
  referrals: Referral[],
): number {
  switch (desk.kind) {
    case "ward":
      return wardDeskAnswerCount(queued, movements, referrals, desk.deskUnitIds);
    case "site":
      return wardDeskAnswerCount(queued, movements, referrals);
    case "ed":
      return openRaisedFromEd(movements, desk.edId).length + queued;
    default:
      return queued;
  }
}

/**
 * Items 24 and 41 (30 Nov 2026 rulings, C2): on a ward desk an offer is the ward's to answer only
 * while it still awaits one of the desk's own wards (`awaitingWardAnswer`), the rule the ward page's
 * Referrals tab counts by. A ward that put the person on its wait list has answered, so the offer
 * leaves the rail, dock and title figure. The row stays in the offers table; only the count changes.
 */
export function offersAwaitingDeskAnswer(offers: readonly Movement[], deskUnitIds: readonly string[]): Movement[] {
  return offers.filter((movement) =>
    movement.referredUnitIds.some((unitId) => deskUnitIds.includes(unitId) && awaitingWardAnswer(movement, unitId)),
  );
}
