/**
 * Item 94 (D-471, Josh's clinical sign-off 19 Dec 2026): "Record outcome" keeps its second question,
 * then goes through the standard Undo (UNDO_ED_STEP, the exact-or-nothing Undo "Withdraw referral"
 * already has, D-330).
 *
 * What the engine puts back (`ward-undo.ts`): the step's undo record holds the exact before and after
 * of every record the outcome changed: the journey with its live ward requests and any uncollected
 * transport job, a pulled bed's stay and the ward's bed count. Undo restores all of them, or none:
 * once any has changed since (another desk pulled a bed on that ward, the journey moved on), the Undo
 * is refused with the usual "This has changed since" words and nothing moves. The notices the step
 * raised are withdrawn (one already read stays, marked "Withdrawn"); a phone alert already sent is
 * not recalled, and the toast says so. Undo lasts five minutes (`UNDO_WINDOW_MINUTES`).
 */
import type { Instant } from "@/components/ward-management/ward-clock";
import type { WardFlowEvent, WardFlowRole } from "@/components/ward-management/ward-flow-events";
import { ED_OUTCOME_LABELS, type EdOutcome } from "@/components/ward-management/ward-model";
import type { UndoableStep } from "@/components/ward-management/use-undoable-step";

/** The Record outcome event and its Undo toast, for the ED board's `run` (`useUndoableStep`). */
export function edOutcomeStep(input: {
  movementId: string;
  outcome: EdOutcome;
  now: Instant;
  who: string;
  /** The ED route's own role, as the board's other steps raise it. */
  role: WardFlowRole;
}): {
  event: WardFlowEvent;
  step: UndoableStep;
} {
  const { movementId, outcome, now, who, role } = input;
  return {
    event: { type: "RECORD_ED_OUTCOME", role, now, movementId, outcome },
    step: {
      success: `Recorded ${ED_OUTCOME_LABELS[outcome].toLowerCase()} for ${who}`,
      undo: (at) => ({ type: "UNDO_ED_STEP", role, now: at, movementId }),
      undone: `Outcome undone for ${who}. The bed search, ward requests, pulled bed and transport job are back as they were; notices already read are marked withdrawn.`,
    },
  };
}
