import type { WfTone } from "@/components/wf";
import type { DueSoonThresholds, Instant } from "@/components/ward-management/ward-clock";
import { RECORDED_END_TIME_PASSED } from "@/components/ward-management/ward-legal-end-time";
import type { Movement } from "@/components/ward-management/ward-model";

import { currentLegalDueAt } from "./legal-forms-derivations";
import {
  STANDING_TONE,
  clockStanding,
  isActNow,
  standingSuffix,
  typedTimeStanding,
  type ClockStanding,
} from "./legal-forms-view";
import { typedClock, typedTimeLine } from "./legal-time-as-typed";

/**
 * ONE RULE FOR A FORM'S TIME LEFT (audit A3-3/A3-4/S-28, 13 Oct 2026). The Patient page, the Forms
 * page and the Delays board read the same typed expiry (`legalForm.dueAt`) through the same
 * `clockState` thresholds, so a form never reads act now on one page and at risk on another. D5
 * still holds: nothing here computes a legal limit; with no typed expiry there is no time left.
 *
 * Legal times only as typed (Josh, 31 Oct 2026, replacing D-71 item 5): the text is the typed time
 * in words, "Ends 15:42 as typed" or "Ended 15:42 as typed", never a running "1h 00m left".
 */
export type FormTimeLeft = {
  /** Form short name, "Form 4A". */
  code: string;
  /** "Ends 15:42 as typed", or "Ended 15:42 as typed" once the typed time has gone by. */
  text: string;
  /** The typed expiry as a wall clock, with the day when it is not today. */
  at: string;
  standing: ClockStanding;
  /** Glyph tone only, never text colour. */
  tone: WfTone;
  actNow: boolean;
};

export function formTimeLeft(
  movement: Movement | undefined,
  now: Instant,
  thresholds: DueSoonThresholds,
  dayZero?: Date,
): FormTimeLeft | undefined {
  const form = movement?.legalForm;
  const dueAt = movement ? currentLegalDueAt(movement) : undefined;
  if (!movement || !form || dueAt === undefined) return undefined;
  const standing = clockStanding(movement, now, thresholds);
  return {
    code: `Form ${form.code}`,
    text: typedTimeLine(dueAt, now, dayZero),
    at: typedClock(dueAt, now, dayZero),
    standing,
    tone: STANDING_TONE[standing],
    actNow: isActNow(standing),
  };
}

/**
 * The typed end beside a form whose next form is still to record, or that the ward recorded: "Ends
 * 3:42 pm · within 1 h", and the one sentence once it has passed (D-544). Undefined when none was typed.
 */
export function typedEndMark(
  movement: Movement,
  now: Instant,
  thresholds: DueSoonThresholds,
  dayZero?: Date,
): { text: string; tone: WfTone } | undefined {
  const left = formTimeLeft(movement, now, thresholds, dayZero);
  if (!left) return undefined;
  const standing = typedTimeStanding(movement, now, thresholds);
  return {
    text:
      left.standing === "passed"
        ? `${left.text}. ${RECORDED_END_TIME_PASSED}`
        : `${left.text}${standingSuffix(standing)}`,
    tone: standing.tone,
  };
}
