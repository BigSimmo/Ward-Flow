import { ABSCONDED_IN_TRANSIT, BACK_AT_SENDING_ED } from "@/components/ward-management/ward-change-reasons";
import {
  hasLeftEd,
  isEdInitiatedWithdrawal,
  isEdOriginJourney,
  referralPersonInEd,
} from "@/components/ward-management/ward-ed-presence";
import type { Instant } from "@/components/ward-management/ward-clock";
import type { Movement, Referral } from "@/components/ward-management/ward-model";
import { referralAllWardsDeclined, referralClocks } from "@/components/ward-management/ward-referrals";
import { BACK_IN_ED_WORDS, backInEd } from "@/components/ward-management/ward-stage-copy";
import { UMRN_NOT_RECORDED } from "@/components/ward-management/ward-patient-resolver";

/**
 * WHO STAYS LISTED, AND WHY (clinical sitting 26 Dec 2026, Q13: "Yes, they stay until closed").
 *
 * A person still in the department never drops off its board because a search or a journey ended, and
 * a person who has left is never counted as waiting there. The ED board, Waiting and the engine all
 * read these predicates, so no two of them can disagree about who is still here.
 */
export type EdStanding = "no_order" | "community_order" | "back_in_ed" | "left";

/**
 * Where a journey this ED started stands beyond the ordinary wait. Undefined for a person waiting in
 * the department, one with an ED outcome recorded, a withdrawal, and one who has gone for good.
 */
export function edStanding(movement: Movement): EdStanding | undefined {
  if (!isEdOriginJourney(movement) || movement.stage === "arrived" || movement.edOutcome !== undefined)
    return undefined;
  if (isEdInitiatedWithdrawal(movement)) return undefined;
  if (backInEd(movement)) return "back_in_ed";
  const departed = hasLeftEd(movement);
  if (!movement.closure) return departed ? "left" : undefined;
  if (departed) return undefined;
  if (movement.examination?.outcome === "revoked") return "no_order";
  if (movement.examination?.outcome === "community_order") return "community_order";
  return undefined;
}

/** The journey has ended and the person is still in the department: only a person closes the row. */
export function stillInEdAfterClosure(movement: Movement): boolean {
  const standing = edStanding(movement);
  return movement.closure !== undefined && standing !== undefined && standing !== "left";
}

/** Brought back to the ED, and the journey has since ended. */
export function isBackInEdAfterClosure(movement: Movement): boolean {
  return movement.closure !== undefined && edStanding(movement) === "back_in_ed";
}

/** Absconded on the way and nobody has recorded where they are. Releasing the bed does not end this. */
export function isLostOnTheWay(movement: Movement): boolean {
  return (
    isEdOriginJourney(movement) &&
    movement.transport?.stopReason === ABSCONDED_IN_TRANSIT &&
    movement.transport.found === undefined &&
    movement.transport.stoppedWhereabouts !== BACK_AT_SENDING_ED
  );
}

/** The board's groups after everybody waiting, in order. The first and last titles are the approved words. */
export const ED_STANDING_GROUPS: readonly { id: EdStanding; title: string }[] = [
  { id: "no_order", title: "No treatment order made, still in ED" },
  { id: "community_order", title: "Community order made, still in ED" },
  { id: "back_in_ed", title: BACK_IN_ED_WORDS },
  { id: "left", title: "Left, on the way" },
];

export const STAYS_UNTIL_CLOSED = "Stays here until someone closes this";

/**
 * The same person (`umrnOf`, the resolver's number) has a journey still open, or one that ended
 * later, so an ended one is not listed a second time.
 */
export function hasNewerJourney(
  movement: Movement,
  movements: readonly Movement[],
  umrnOf: (movement: Movement) => string,
): boolean {
  const umrn = umrnOf(movement);
  if (umrn === UMRN_NOT_RECORDED || movement.closure === undefined) return false;
  const endedAt = movement.closure.at;
  return movements.some(
    (other) =>
      other.id !== movement.id && (other.closure === undefined || other.closure.at > endedAt) && umrnOf(other) === umrn,
  );
}

/**
 * Brought back to the ED and the journey since ended: their legal form still counts (fault 6, 2 Jan
 * 2027). Everyone else whose journey ended drops out, as does this person once a newer journey holds them.
 */
export function inHospitalJourneys(movements: readonly Movement[], umrnOf: (movement: Movement) => string): Movement[] {
  return movements.filter(
    (movement) => !isBackInEdAfterClosure(movement) || !hasNewerJourney(movement, movements, umrnOf),
  );
}

/** One row of Waiting's "Stays until someone closes it" card. These people are never in its counts. */
export type StillListedRow =
  | { kind: "declined"; id: string; referral: Referral; minutesInEd: number | undefined }
  | { kind: "lost"; id: string; movement: Movement }
  | { kind: "back"; id: string; movement: Movement };

/**
 * Q13: everybody every asked ward declined, everybody lost on the way and everybody back in the ED
 * once their journey has ended, longest first in each. A person with a journey open again (or a newer one ended) is on the list elsewhere and not repeated.
 */
export function stillListedRows(
  referrals: readonly Referral[],
  movements: readonly Movement[],
  now: Instant,
  umrnOf: (subject: Movement | Referral) => string,
): StillListedRow[] {
  const openUmrns = new Set(movements.filter((movement) => movement.closure === undefined).map(umrnOf));
  const onAnotherJourney = (subject: Referral) => {
    const umrn = umrnOf(subject);
    return umrn !== UMRN_NOT_RECORDED && openUmrns.has(umrn);
  };
  const declined = referrals
    .filter((referral) => referralAllWardsDeclined(referral) && !onAnotherJourney(referral))
    .sort((a, b) => a.raisedAt - b.raisedAt)
    .map((referral) => ({
      kind: "declined" as const,
      id: referral.id,
      referral,
      minutesInEd: referralPersonInEd(referral) ? referralClocks(referral, now).inDepartment : undefined,
    }));
  const ended = <Kind extends "lost" | "back">(kind: Kind, listed: (movement: Movement) => boolean) =>
    movements
      .filter((movement) => listed(movement) && !hasNewerJourney(movement, movements, umrnOf))
      .sort((a, b) => (a.closure?.at ?? 0) - (b.closure?.at ?? 0))
      .map((movement) => ({ kind, id: movement.id, movement }));
  return [...declined, ...ended("lost", isLostOnTheWay), ...ended("back", isBackInEdAfterClosure)];
}
