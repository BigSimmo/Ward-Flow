// After an examination that made no treatment order (Josh, 26 Dec 2026, replacing D-170 item 3): the
// bed search stays open until staff record what happens next, chosen from this list. A leaf module, so
// the reducer slices and the screens read one rule.
import type { Movement } from "@/components/ward-management/ward-model";

export const AFTER_EXAMINATION_DECISIONS = ["going_ahead_voluntary", "not_going_ahead"] as const;
export type AfterExaminationDecision = (typeof AFTER_EXAMINATION_DECISIONS)[number];

export const AFTER_EXAMINATION_LABEL: Record<AfterExaminationDecision, string> = {
  going_ahead_voluntary: "Going ahead as voluntary",
  not_going_ahead: "Not going ahead",
};

type Examined = Pick<Movement, "examination" | "closure">;

/** The search is still open after "No treatment order made", so what happens next can be recorded or changed. */
export function canDecideAfterExamination(movement: Examined): boolean {
  return movement.closure === undefined && movement.examination?.outcome === "revoked";
}

/** No treatment order was made, the search is open, and nobody has recorded what happens next. */
export function awaitingAfterExaminationDecision(movement: Examined): boolean {
  return canDecideAfterExamination(movement) && movement.examination?.afterwards === undefined;
}

/**
 * The current outcome stops the move: a community treatment order, or no treatment order unless
 * "Going ahead as voluntary" is recorded. With a bed held, a person releases it or records that.
 */
export function examinationStopsMove(movement: Pick<Movement, "examination">): boolean {
  const examination = movement.examination;
  if (examination?.outcome === "community_order") return true;
  return examination?.outcome === "revoked" && examination.afterwards?.decision !== "going_ahead_voluntary";
}
