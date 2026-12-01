import { formatInstantWithDay, splitDuration, type Instant } from "@/components/ward-management/ward-clock";
import type { Movement } from "@/components/ward-management/ward-model";

/**
 * PSYCHIATRY REVIEW TRACKER (Josh, 9 Nov 2026): where a person on the ED "Awaiting review" list
 * stands, from the times recorded on `Movement.psychReview`. Words and elapsed time only: it never
 * scores, ranks or re-orders anyone, and the list keeps its own order.
 */
export type PsychReviewStage = {
  /** "Review asked 09:10 · 2h 05m", "Consultant pending · 2h 05m", or "Review not asked for". */
  line: string;
  /** Minutes since the review was asked for, or since arrival when it has not been. Undefined
   *  when it has not been asked for and no ED arrival is recorded (item 2c, D-296). */
  waitedMinutes: number | undefined;
  /** What the minutes count from, for the column and screen readers. */
  from: "request" | "arrival";
  /** The next one-tap step, if any: ask, or record who has seen the person. */
  next: readonly ("ask" | "registrar" | "consultant")[];
};

/** The list's word for a person no one has asked a psychiatrist to see. */
const REVIEW_NOT_ASKED = "Review not asked for";

/** `minutesInDepartment` is the wait shown only before a review is asked for; once asked, the wait runs from the request. */
export function psychReviewStage(
  movement: Movement,
  now: Instant,
  minutesInDepartment: number | undefined,
): PsychReviewStage {
  const review = movement.psychReview;
  if (!review)
    return {
      line: REVIEW_NOT_ASKED,
      waitedMinutes: minutesInDepartment,
      from: "arrival",
      next: ["ask"],
    };
  const waitedMinutes = Math.max(0, now - review.requestedAt);
  if (review.consultantSeenAt !== undefined)
    return {
      line: `Consultant seen ${formatInstantWithDay(review.consultantSeenAt, now)}`,
      waitedMinutes,
      from: "request",
      next: [],
    };
  if (review.registrarSeenAt !== undefined)
    return {
      line: `Consultant pending${waitText(waitedMinutes)}`,
      waitedMinutes,
      from: "request",
      next: ["consultant"],
    };
  return {
    line: `Review asked ${formatInstantWithDay(review.requestedAt, now)}${waitText(waitedMinutes)}`,
    waitedMinutes,
    from: "request",
    next: ["registrar", "consultant"],
  };
}

/** " · 2h 05m" (kept on one line), or nothing in the first minute, so a fresh request never reads "waiting 0m". */
function waitText(minutes: number): string {
  return minutes < 1 ? "" : ` · ${splitDuration(minutes).replaceAll(" ", "\u00a0")}`;
}

/**
 * R-STRUCT-28 (Josh, 14 Nov 2026; Desks-R4-3) and R-LEGAL-16: the psychiatric review status for the
 * row sheet and its header, in the list's own words (`psychReviewStage`), so list, row and sheet read
 * one word set. A review only reads as asked once someone asked for it.
 */
export function psychReviewStatusWords(movement: Pick<Movement, "examination" | "psychReview">): string {
  if (movement.examination) return "Examination recorded";
  const review = movement.psychReview;
  if (!review) return REVIEW_NOT_ASKED;
  if (review.consultantSeenAt !== undefined) return "Consultant seen";
  if (review.registrarSeenAt !== undefined) return "Consultant pending";
  return "Review asked";
}
