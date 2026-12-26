import {
  DEFAULT_DUE_SOON_THRESHOLDS,
  formatInstantWithDay,
  isTimePassed,
  splitDuration,
  type DueSoonThresholds,
  type Instant,
} from "@/components/ward-management/ward-clock";
import { DUE_SOON_URGENT_MINUTES } from "@/components/ward-management/ward-operational-defaults";
import type { Movement } from "@/components/ward-management/ward-model";
import { RELEASE_PULL_REASONS, type ReleasePullReason } from "@/components/ward-management/ward-change-reasons";

/**
 * ONE BED-HOLD RULE for every page that shows a pulled bed (audit A4-4, A4-1, A1-3, A1-4, A4-3;
 * 13 Oct 2026). Movement detail, ED, Handover, the Ward page and the Home patient sheet each used
 * to word a hold their own way, so one patient could read "4h hold clock active" on one page and
 * "expired 10m ago" on another. They all read this instead.
 *
 * Read from the stored `Movement.pullExpiresAt` only, never an invented hold length:
 * - `lapsed`: the hold time has passed (`isTimePassed`: strictly after its minute, as a legal breach
 *   is). Act now: the coral overdue marker, and the ward's Act now.
 * - `at-risk`: the Settings "act now" warning or less left (`thresholds.urgentMinutes`, inclusive, as
 *   `clockState` reads it). The round amber dot only, never Act now, so Act now keeps to what
 *   genuinely needs doing now (alarm fatigue).
 * - `held`: more time than that left. Plain.
 *
 * Audit L2 and L3, D-210 (Josh, 14 Nov 2026): the warning was a fixed hour that ignored Settings and
 * turned amber one minute later than the legal clocks, and the pull lapsed a minute earlier than a
 * legal form ends. Both now follow the one clock rule.
 */
/** Josh's one-hour warning default, the same one the legal clocks use (Settings can change it). */
export const BED_HOLD_AT_RISK_MINUTES = DUE_SOON_URGENT_MINUTES;

type BedHoldState = "held" | "at-risk" | "lapsed";

export type BedHold = {
  state: BedHoldState;
  expiresAt: Instant;
  /** Minutes left (held, at risk) or minutes since it lapsed (lapsed). Never negative. */
  minutes: number;
  /** The sentence: "Pull expired 10m ago", "Pull 27m left". Screens say pull, never hold (Task 7). */
  label: string;
  /** The same without the noun, for a row already about the hold: "Expired 10m ago", "27m left". */
  short: string;
  /** The next step the hold asks for. */
  nextStep: string;
};

/**
 * `thresholds` are the Settings warnings (`useDueSoonThresholds()`). Every screen that shows the
 * running-out mark (the `at-risk` state) passes them; a caller that reads only the label or the
 * lapsed state may leave them out, because neither depends on a warning.
 */
export function bedHold(
  pullExpiresAt: Instant | undefined,
  now: Instant,
  thresholds: DueSoonThresholds = DEFAULT_DUE_SOON_THRESHOLDS,
): BedHold | null {
  if (pullExpiresAt === undefined || !Number.isFinite(pullExpiresAt)) return null;
  const left = pullExpiresAt - now;
  if (isTimePassed(pullExpiresAt, now)) {
    const over = splitDuration(Math.max(0, -left));
    return {
      state: "lapsed",
      expiresAt: pullExpiresAt,
      minutes: Math.max(0, -left),
      label: `Pull expired ${over} ago`,
      short: `Expired ${over} ago`,
      nextStep: "Move or release",
    };
  }
  // At its end minute exactly, "0m left": still held, the same minute a legal form still "Ends".
  const remaining = splitDuration(left);
  return {
    state: left <= thresholds.urgentMinutes ? "at-risk" : "held",
    expiresAt: pullExpiresAt,
    minutes: left,
    label: `Pull ${remaining} left`,
    short: `${remaining} left`,
    nextStep: "Record transport booking",
  };
}

/**
 * D-187 (F-46, Q34, Josh 13 Nov 2026): a pulled bed with no `pullExpiresAt` says so, never nothing
 * and never the configured default. A pull past its limit keeps the display above and stays pulled
 * until a person releases it: nothing releases a pull on its own (only a person's `RELEASE_PULL`).
 */
export const PULL_NO_LIMIT_RECORDED = "No limit recorded";

/** D-187 (F-46): a pulled bed's status line when no limit is recorded; undefined otherwise. */
export function pulledWithoutLimitLabel(movement: Pick<Movement, "stage" | "pullExpiresAt">): string | undefined {
  return movement.stage === "pulled" && movement.pullExpiresAt === undefined
    ? `Bed pulled · ${PULL_NO_LIMIT_RECORDED}`
    : undefined;
}

/**
 * Clinical hazard H-06 (5 Dec 2026): on an extended pull, the time the bed was FIRST pulled, so a
 * limit that was moved later never hides how long the bed has been held. The latest "pulled" stage
 * entry is the current pull (`PULL_PATIENT` clears the extensions of an earlier one). Undefined when
 * the pull was never extended; a journey that predates stage entries says the time is not recorded.
 */
export function firstPulledLine(
  movement: Pick<Movement, "pullExtensions"> & { stageChanges?: readonly { at: Instant; to: string }[] },
  now: Instant,
): string | undefined {
  if (!movement.pullExtensions?.length) return undefined;
  const entry = movement.stageChanges?.findLast((change) => change.to === "pulled");
  // A journey that predates stage entries says so, never nothing (as D-187 does for a missing limit).
  return entry ? `first pulled at ${formatInstantWithDay(entry.at, now)}` : "first pull time not recorded";
}

/** The detailed pull clock on a movement that still holds the bed. */
export function pullHoldStatusLine(
  movement: Pick<Movement, "stage" | "pullExpiresAt" | "pullExtensions"> & {
    stageChanges?: readonly { at: Instant; to: string }[];
  },
  now: Instant,
): string | undefined {
  const { pullExpiresAt, pullExtensions } = movement;
  if (pullExpiresAt === undefined) return pulledWithoutLimitLabel(movement);
  const first = firstPulledLine(movement, now);
  // Review fix (5 Dec 2026): a "·" never starts a wrapped line. It is glued to the word before it, and
  // "first pulled at ..." follows "extended" with a no-break gap.
  const NB = "\u00a0";
  const firstText = first ? `${NB}·${NB}${first}` : "";
  if (bedHoldLapsed(pullExpiresAt, now))
    return `Pull time limit passed. The bed stays pulled until released or given a new limit.${first ? ` Extended; ${first}.` : ""}`;
  return `Bed pulled${NB}· ${splitDuration(pullExpiresAt - now)} left${NB}· Pull time limit ${formatInstantWithDay(pullExpiresAt, now)}${pullExtensions?.length ? `${NB}· extended` : ""}${firstText}`;
}

/** True when the hold has lapsed: the one bed-hold condition that belongs in Act now. */
export function bedHoldLapsed(pullExpiresAt: Instant | undefined, now: Instant): boolean {
  return isTimePassed(pullExpiresAt, now);
}

/**
 * REG-254 (D-700): the reasons to offer for releasing this pull. "Pull time ran out" is one only once
 * this pull's recorded limit has passed, so a pull with time left, or with no limit recorded, never
 * offers it. The engine refuses it by the same rule (`releasePullReasonTooEarly`).
 */
export function releasePullReasonsFor(
  movement: Pick<Movement, "pullExpiresAt"> | undefined,
  now: Instant,
): readonly ReleasePullReason[] {
  return RELEASE_PULL_REASONS.filter((reason) => !releasePullReasonTooEarly(reason, movement, now));
}

/** True when "Pull time ran out" is given for a pull whose limit has not passed. */
export function releasePullReasonTooEarly(
  reason: ReleasePullReason,
  movement: Pick<Movement, "pullExpiresAt"> | undefined,
  now: Instant,
): boolean {
  return reason === "pull_time_ran_out" && !bedHoldLapsed(movement?.pullExpiresAt, now);
}

/** The engine's refusal of that reason. */
export const PULL_TIME_NOT_RUN_OUT_REASON =
  "This pull's time limit has not passed, so choose another reason for the release";

/** Compact reservation status used alongside the destination and transport details. */
export function pullHoldSummary(pullExpiresAt: Instant | undefined, now: Instant): string {
  const hold = bedHold(pullExpiresAt, now);
  if (!hold) return "No pull expiry recorded";
  return hold.state === "lapsed" ? "Pull expired · review required" : `${splitDuration(hold.minutes)} remaining`;
}

/**
 * Josh, 5 Dec 2026 (audit): a pull past its time limit no longer blocks booking transport. A person
 * confirms the bed is still held, in the booking form, and the booking carries that confirmation
 * (`bedStillHeldConfirmed`). Nothing releases the bed on its own (D-336 stands). The booking form
 * and the reducer both read this one rule.
 */
export const BED_STILL_HELD_CONFIRM_LABEL = "I have checked with the receiving ward that the bed is still held";
/** The form's reason the booking waits: its own note above already says the limit has passed. */
export const BED_STILL_HELD_TICK_REASON = "Tick that you have checked the bed is still held, then record the booking.";
/** The engine's refusal, for a booking sent without the confirmation. */
export const BED_STILL_HELD_REQUIRED_REASON = `The pull time limit has passed. ${BED_STILL_HELD_TICK_REASON}`;

/** True when a booking needs the person's "bed still held" confirmation: the pull limit has passed. */
export function transportBookingNeedsHoldConfirmation(
  movement: Pick<Movement, "pullExpiresAt">,
  now: Instant,
): boolean {
  return bedHoldLapsed(movement.pullExpiresAt, now);
}

/**
 * Live ED desk review (20 Dec 2026): a pulled bed whose pull time limit has passed with no transport
 * booked. The ED board used to keep offering "Record booking" as the row's next step and raised only
 * an amber "Transport not booked" line, so a pull 20 hours past its limit read as routine. The row now
 * says the pull has expired and who can act on it: only the receiving ward and the coordinator may
 * extend or release a pull (`EVENT_ROLES`). Booking stays in the row menu behind the "bed still held"
 * tick (D-355), and nothing releases the bed on its own (D-336).
 */
export function pullLapsedBeforeBooking(
  movement: Pick<Movement, "stage" | "pullExpiresAt" | "transport" | "closure" | "edOutcome">,
  now: Instant,
): boolean {
  // A withdrawn journey or one with an ED outcome keeps its "pulled" stage and limit on the board,
  // but its bed is no longer held for this person, so it is never "Pull expired".
  return (
    movement.stage === "pulled" &&
    movement.transport === undefined &&
    movement.closure === undefined &&
    movement.edOutcome === undefined &&
    bedHoldLapsed(movement.pullExpiresAt, now)
  );
}

/** The sending desk's next step for `pullLapsedBeforeBooking`: it cannot extend or release itself. */
export const PULL_EXPIRED_SENDER_STEP = "Ask the ward or coordinator to extend or release the pull";

/**
 * RC 2.5 (F-35, 13 Nov 2026): a pull time limit's length, "4h" or "4h 30m", the one way Ward, ED
 * and the coordinator queue say it. Ward used `durMinutes` and ED a hand check on whole hours, so
 * the same setting could read two ways. The look is unchanged ("5h" vs "5h 00m" is the design
 * thread's call, F-35 question 10).
 */
export function pullHoldText(minutes: number): string {
  return minutes % 60 === 0 ? `${minutes / 60} h` : splitDuration(minutes);
}
