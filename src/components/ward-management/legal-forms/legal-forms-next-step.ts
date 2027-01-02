import { isBackInEdAfterClosure } from "@/components/ward-management/ward-still-listed";
import type { Instant } from "@/components/ward-management/ward-clock";
import type { Movement } from "@/components/ward-management/ward-model";

import {
  currentLegalPosition,
  formProgression,
  formProgressionPhrase,
  legalEndMissing,
  NEXT_FORM_TO_RECORD,
} from "./legal-form-progression";
import { RECORDED_END_TIME_PASSED, stillCurrentWords } from "@/components/ward-management/ward-legal-end-time";
import { isLegalDeadlineBreached } from "./legal-forms-derivations";
import { hasGap, isOwnedLegalFormCode, type RecordGap } from "./legal-forms-view";

/**
 * THE ONE NEXT STEP FOR A CHOSEN FORM (Forms side panel, Josh 1 Nov 2026: "fill the Now tab").
 *
 * It reads only what the record holds, in the order a person meets it on the paper: a form that has
 * moved on, a typed end time already gone by, then the facts still to record on this page. It names
 * the step and the control that does it. It computes no legal time and cites no section: a typed
 * time is repeated as typed, and the caveat beside it says it is not legally checked.
 */
export type NextStepAction = RecordGap | "next-form" | "extend" | "end-time" | "none";

export type NextStep = {
  action: NextStepAction;
  /** The step in a few words: "Mark Form 1A received". */
  title: string;
  /** One plain sentence on why, from the record. */
  detail: string;
};

const BACK_IN_ED_STEP = "Back in ED, bed request ended";
export const BACK_IN_ED_STEP_DETAIL = "Start a new bed request to record more about this form.";

export function nextStep(movement: Movement, now: Instant): NextStep {
  const position = currentLegalPosition(movement);
  const form = position.formWords ?? "The form";
  // Gap list item 5: a form a person recorded as ended asks for nothing more on this page.
  if (position.ended) {
    return {
      action: "none",
      title: "Form ended, as recorded",
      detail: "Record the next form here when it is made.",
    };
  }
  // Back in the ED after transport and the bed request has ended: the record takes no more form steps.
  if (isBackInEdAfterClosure(movement)) {
    return { action: "none", title: BACK_IN_ED_STEP, detail: BACK_IN_ED_STEP_DETAIL };
  }
  // D-170 item 1: "Next form to record", with no form number; the form stays as recorded (A1).
  const progression = formProgression(movement);
  if (progression) {
    return {
      action: "next-form",
      title: NEXT_FORM_TO_RECORD,
      detail: isLegalDeadlineBreached(movement, now)
        ? `${formProgressionPhrase(progression)}. ${RECORDED_END_TIME_PASSED}`
        : `${formProgressionPhrase(progression)}.`,
    };
  }
  // Clinical sitting 26 Dec 2026, Q10: the one sentence every page says, and that the form still counts.
  if (isLegalDeadlineBreached(movement, now)) {
    return { action: "extend", title: RECORDED_END_TIME_PASSED, detail: stillCurrentWords(form) };
  }
  if (isOwnedLegalFormCode(position.form?.code) && hasGap(movement, "written")) {
    return {
      action: "written",
      title: "Add the time written",
      detail: `Type the date and time written on ${form}.`,
    };
  }
  // P-251 (Josh, 26 Dec 2026): both times come off the same paper, so the end time follows the time
  // written. Typed only, never worked out; the steps below stay open in the panel meanwhile.
  if (legalEndMissing(movement)) {
    return {
      action: "end-time",
      title: "Add the end time",
      detail: `Type the end time written on ${form}.`,
    };
  }
  if (hasGap(movement, "received")) {
    return {
      action: "received",
      title: `Mark ${form} received`,
      detail: "Mark it when the paper form reaches you.",
    };
  }
  if (hasGap(movement, "examination")) {
    return {
      action: "examination",
      title: "Record the examination",
      detail: "The examination is recorded on the emergency department screen.",
    };
  }
  return {
    action: "none",
    title: "Nothing to record now",
    detail: "Record the next form here when it is made.",
  };
}
