import { WAITLIST_INSTEAD_OF_DECLINE_REASONS } from "@/components/ward-management/ward-legal-clock";
import { PARALLEL_REFERRAL_CAP, type Movement } from "@/components/ward-management/ward-model";

const WAITLIST_REASONS: readonly string[] = WAITLIST_INSTEAD_OF_DECLINE_REASONS;

/** A decline reason the engine records as a wait list answer, not a refusal (A9-05). */
export function isWaitlistReason(reason: string | undefined): boolean {
  return reason !== undefined && WAITLIST_REASONS.includes(reason);
}

/**
 * A9-05: a ward's live referral that is still waiting on its answer. A ward that waitlisted keeps
 * its live referral (so it can still accept when a bed frees), but it has answered: the referral
 * sits on its Wait list, not under "Awaiting your answer".
 */
export function awaitingWardAnswer(movement: Movement, unitId: string): boolean {
  return movement.referredUnitIds.includes(unitId) && !noBedAnswerStands(movement, unitId);
}

/** The wards asked that still owe an answer: a live request with no standing wait-list answer (D-677). */
export function wardsOwingAnswer(movement: Movement): string[] {
  return movement.referredUnitIds.filter((unitId) => awaitingWardAnswer(movement, unitId));
}

/**
 * This ward's waitlist answer still stands. The reducer keeps the marker after the request ends, so
 * a withdrawal or an ordinary decline newer than the last waitlist answer means the marker is left
 * over from an earlier request, and a re-referral to this ward is waiting on a fresh answer.
 */
/** What `waitlistStands` reads; an eligibility subject without the referral lists has no waitlist. */
type WaitlistSubject = Pick<Movement, "declines"> &
  Partial<Pick<Movement, "referredUnitIds" | "waitlistedUnitIds" | "withdrawnReferrals" | "referralAnswerHistory">>;

export function waitlistStands(movement: WaitlistSubject, unitId: string): boolean {
  if (!(movement.waitlistedUnitIds ?? []).includes(unitId)) return false;
  let waitlistedAt = Number.NEGATIVE_INFINITY;
  let endedAt = Number.NEGATIVE_INFINITY;
  for (const decline of movement.declines) {
    if (decline.unitId !== unitId) continue;
    if (decline.reason !== undefined && WAITLIST_REASONS.includes(decline.reason))
      waitlistedAt = Math.max(waitlistedAt, decline.at);
    else endedAt = Math.max(endedAt, decline.at);
  }
  for (const withdrawal of movement.withdrawnReferrals ?? []) {
    if (withdrawal.unitId === unitId) endedAt = Math.max(endedAt, withdrawal.at);
  }

  // The reducer appends ward answers in order, which settles answers recorded in the same clock
  // minute. An ending newer than the last recorded answer still ends the waitlist, in case a path
  // wrote the ending without adding to the history.
  const latestAnswer = movement.referralAnswerHistory?.filter((answer) => answer.unitId === unitId).at(-1);
  if (latestAnswer) return endedAt <= latestAnswer.at && latestAnswer.answer === "waitlisted";

  // Records from before the answer history go by timestamps alone.
  if (endedAt === Number.NEGATIVE_INFINITY) return true;
  if (endedAt !== waitlistedAt) return endedAt < waitlistedAt;
  // Same minute on the clock. A waitlist answer keeps the ward's live referral and a withdrawal or
  // ordinary decline removes it, so the referral still being live means the waitlist came last.
  return (movement.referredUnitIds ?? []).includes(unitId);
}

/**
 * R2-7-14 (Josh, 26 Dec 2026): this ward's "No suitable bed" still stands without a wait list place,
 * because the person was already on as many wait lists as allowed (D-122 item 4). Such an answer is
 * always in the ordered history, and an ending newer than it ends it, as for a wait list answer.
 */
export function noBedWithoutPlaceStands(movement: WaitlistSubject, unitId: string): boolean {
  const latest = movement.referralAnswerHistory?.filter((answer) => answer.unitId === unitId).at(-1);
  return latest?.answer === "no_bed" && !(movement.waitlistedUnitIds ?? []).includes(unitId);
}

/** This ward has answered "no bed yet" and it still stands, with or without a wait list place. */
export function noBedAnswerStands(movement: WaitlistSubject, unitId: string): boolean {
  return waitlistStands(movement, unitId) || noBedWithoutPlaceStands(movement, unitId);
}

/** Whether this decline row is a "no bed yet" answer recorded without a wait list place. */
export function recordedWithoutPlace(movement: WaitlistSubject, decline: { unitId: string; at: number }): boolean {
  return (movement.referralAnswerHistory ?? []).some(
    (answer) => answer.answer === "no_bed" && answer.unitId === decline.unitId && answer.at === decline.at,
  );
}

/**
 * N-29: wait list answers this ward recorded in its answer history alone. The reducer also writes a
 * decline row in the same minute; those are left out here so no answer is counted twice.
 */
export function waitlistAnswersWithoutDecline(movement: Movement, unitId: string): { at: number }[] {
  return (movement.referralAnswerHistory ?? []).filter(
    (entry) =>
      entry.unitId === unitId &&
      entry.answer === "waitlisted" &&
      !movement.declines.some(
        (decline) => decline.unitId === unitId && decline.at === entry.at && isWaitlistReason(decline.reason),
      ),
  );
}

/**
 * The declines that are refusals: every decline row except a "no bed yet" (wait list) answer that
 * still stands. The patient status card's count (A9-05); item 33 (30 Nov 2026 rulings, MECH-4)
 * makes the coordinator queue and shortlist count the same way, so a waitlisting ward is never
 * read as a decline in one place and not in another.
 */
export function refusalDeclines<T extends WaitlistSubject>(movement: T): T["declines"] {
  return movement.declines.filter(
    (decline) => !isWaitlistReason(decline.reason) || !noBedAnswerStands(movement, decline.unitId),
  );
}

/**
 * L17-7: when the "Multiple destinations declined" row began, read from the declines alone: the time
 * of the refusal that took the count to the cap (the earliest that many refusals reached it). Absent
 * when fewer than the cap are recorded. Never a guess: every refusal carries its own recorded time.
 */
export function declinedByManySince<T extends WaitlistSubject>(movement: T): number | undefined {
  const times = refusalDeclines(movement)
    .map((decline) => decline.at)
    .sort((a, c) => a - c);
  return times.length >= PARALLEL_REFERRAL_CAP ? times[PARALLEL_REFERRAL_CAP - 1] : undefined;
}
