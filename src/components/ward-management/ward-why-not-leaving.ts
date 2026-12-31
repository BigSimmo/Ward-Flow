/**
 * A2 / CP 23a (Josh, 5 Dec 2026: "Yes, one picker, mock-up first"): ONE answer to "why isn't this
 * person leaving", chosen in one picker on the bed record and shown read-only everywhere else.
 *
 * No new words. The picker offers the words already on the owner-approved lists, with each
 * near-synonym pair said once by the word kept here. Every choice still writes through the
 * handlers that exist today, into the field and closed list that field already accepts:
 *
 *   - a long-stay word writes the stay's long-stay reason (`SET_DISCHARGE_BARRIER`, `DISCHARGE_BARRIERS`);
 *   - a bed hold-up word writes the stay's hold-up (`RECORD_STAY_DISCHARGE_BLOCKER`, `BED_RELEASE_BLOCKERS`).
 *
 * So nothing stored changes shape, nothing needs a migration, and an old stored value still shows:
 * a value off every list (or "Awaiting clean", which belongs to an empty bed) is shown as stored.
 */
import {
  DELAYED_DISCHARGE_REASONS,
  DISCHARGE_BARRIERS,
  type DelayedDischargeReason,
  type DischargeBarrier,
} from "./ward-admissions";
import { BED_RELEASE_BLOCKERS, type BedReleaseBlocker } from "./ward-change-reasons";
import { BED_RELEASE_WAITING_ON } from "./ward-model-bed-release";

export type WhyNotLeavingChoice = {
  /** The word the picker shows: always a word from one of the approved lists, unchanged. */
  word: string;
  /** What it writes as the long-stay reason, when the word is on that list. */
  barrier: DischargeBarrier | null;
  /** What it writes as the stay's hold-up, when the word (or its pair) is on that list. */
  blocker: BedReleaseBlocker | null;
};

/**
 * The one list, in the long-stay list's order with the bed hold-up words that have no pair after
 * it, and "Several" last as the catch-all. Two pairs fold into one word each:
 * "Awaiting accommodation" into "Accommodation / Housing", and "Awaiting family or carer
 * arrangement" into "Social / Family".
 */
export const WHY_NOT_LEAVING: readonly WhyNotLeavingChoice[] = [
  { word: "Accommodation / Housing", barrier: "Accommodation / Housing", blocker: "Awaiting accommodation" },
  { word: "NDIS", barrier: "NDIS", blocker: null },
  { word: "SAT / Public Guardian", barrier: "SAT / Public Guardian", blocker: null },
  { word: "RACF / Aged Care", barrier: "RACF / Aged Care", blocker: null },
  { word: "Clinical / Treatment", barrier: "Clinical / Treatment", blocker: null },
  { word: "Social / Family", barrier: "Social / Family", blocker: "Awaiting family or carer arrangement" },
  { word: "Supported accommodation vacancy", barrier: "Supported accommodation vacancy", blocker: null },
  { word: "MH step-up / step-down place", barrier: "MH step-up / step-down place", blocker: null },
  { word: "Forensic / locked bed elsewhere", barrier: "Forensic / locked bed elsewhere", blocker: null },
  { word: "Interstate / regional transfer", barrier: "Interstate / regional transfer", blocker: null },
  { word: "Awaiting pharmacy", barrier: null, blocker: "Awaiting pharmacy" },
  { word: "Awaiting placement confirmation", barrier: null, blocker: "Awaiting placement confirmation" },
  { word: "Awaiting service coordination", barrier: null, blocker: "Awaiting service coordination" },
  { word: "Awaiting transport", barrier: null, blocker: "Awaiting transport" },
  { word: "Awaiting receiving-service acceptance", barrier: null, blocker: "Awaiting receiving-service acceptance" },
  { word: "Funding or plan decision pending", barrier: null, blocker: "Funding or plan decision pending" },
  // Josh, 5 Dec 2026, one picker: add both. The two Discharges waiting-on words, so that list can go read-only.
  { word: "Awaiting ward round", barrier: null, blocker: "Awaiting ward round" },
  {
    word: "Awaiting legal or Mental Health Act process",
    barrier: null,
    blocker: "Awaiting legal or Mental Health Act process",
  },
  { word: "Several", barrier: "Several", blocker: null },
];

/**
 * Words on the four lists that the picker does not offer, and why. They keep their own home.
 * "Awaiting clean" is an empty bed's hold-up (D-181 item 6), not a reason a person stays. The two
 * Discharges "waiting on" words with no pair were added to the picker on Josh's ruling (5 Dec 2026).
 */
export const WHY_NOT_LEAVING_NOT_OFFERED: Readonly<Record<string, string>> = {
  "Awaiting clean": "Empty bed only (D-181 item 6)",
  "Nothing outstanding": "The empty answer: Clear",
};

/**
 * Every old word on the four lists, and the word the one list keeps for it. A word kept as itself
 * maps to itself. The mapping table for Josh is this record, read top to bottom.
 */
export const WHY_NOT_LEAVING_KEPT_WORD: Readonly<Record<string, string>> = {
  ...Object.fromEntries(DISCHARGE_BARRIERS.map((word) => [word, word])),
  "Awaiting accommodation": "Accommodation / Housing",
  "Awaiting family or carer arrangement": "Social / Family",
  "Awaiting family or carer agreement": "Social / Family",
  "Awaiting community team acceptance": "Awaiting receiving-service acceptance",
  "Awaiting pharmacy": "Awaiting pharmacy",
  "Awaiting placement confirmation": "Awaiting placement confirmation",
  "Awaiting service coordination": "Awaiting service coordination",
  "Awaiting transport": "Awaiting transport",
  "Awaiting receiving-service acceptance": "Awaiting receiving-service acceptance",
  "Funding or plan decision pending": "Funding or plan decision pending",
  "Awaiting ward round": "Awaiting ward round",
  "Awaiting legal or Mental Health Act process": "Awaiting legal or Mental Health Act process",
};

/** Every word on the four source lists, for the tests that pin the mapping. */
export const WHY_NOT_LEAVING_SOURCE_WORDS: readonly string[] = [
  ...new Set<string>([
    ...DISCHARGE_BARRIERS,
    ...DELAYED_DISCHARGE_REASONS,
    ...BED_RELEASE_BLOCKERS,
    ...BED_RELEASE_WAITING_ON,
  ]),
];

/** The kept word for a stored value, or the stored value itself when it is on no list (never lost). */
export function whyNotLeavingWord(stored: string): string {
  return WHY_NOT_LEAVING_KEPT_WORD[stored] ?? stored;
}

export function whyNotLeavingChoice(word: string): WhyNotLeavingChoice | undefined {
  return WHY_NOT_LEAVING.find((choice) => choice.word === word);
}

export type WhyNotLeavingStored = {
  blockReason?: string | null;
  dischargeBarrier?: string | null;
};

/**
 * The answer as the screens show it: the kept word for each stored value, once. Usually one word;
 * two only when a stay recorded a hold-up and a different long-stay reason before the one picker.
 */
export function whyNotLeavingAnswer(stored: WhyNotLeavingStored): string[] {
  const words = [stored.dischargeBarrier, stored.blockReason]
    .filter((value): value is string => typeof value === "string" && value !== "")
    .map(whyNotLeavingWord);
  return [...new Set(words)];
}

/**
 * FE-40 (D-763, Josh, 26 Dec 2026): the answer as the bed panel shows it, READ ONLY: the picker's
 * answer, plus the reason on the clinically ready record when it says something else. The picker, what
 * it writes and `readyLinkedReason` still read the two stored fields alone.
 */
export function whyNotLeavingShown(stored: WhyNotLeavingStored, readyDelayReason?: string | null): string[] {
  const words = whyNotLeavingAnswer(stored);
  const delay = readyDelayReason ? whyNotLeavingWord(readyDelayReason) : null;
  return delay === null || words.includes(delay) ? words : [...words, delay];
}

/** The delay reason the clinically ready record takes from the answer, when the word is on that list. */
export function whyNotLeavingDelayReason(stored: WhyNotLeavingStored): DelayedDischargeReason | null {
  for (const word of whyNotLeavingAnswer(stored)) {
    const reason = (DELAYED_DISCHARGE_REASONS as readonly string[]).includes(word)
      ? (word as DelayedDischargeReason)
      : null;
    if (reason) return reason;
  }
  return null;
}

/**
 * CARE-1 (D-394 item 6): the ready form's reason. A delay-list answer is shown read-only;
 * an answer that is not on the list (undefined) lets the form ask which delay reason applies;
 * no answer yet (null) keeps "Record why they are not leaving first".
 */
export function readyLinkedReason(stored: WhyNotLeavingStored): DelayedDischargeReason | null | undefined {
  const reason = whyNotLeavingDelayReason(stored);
  if (reason) return reason;
  return whyNotLeavingAnswer(stored).length > 0 ? undefined : null;
}

export type WhyNotLeavingWrites = {
  /** Absent: leave the long-stay reason as it is. */
  barrier?: DischargeBarrier | null;
  /** Absent: leave the hold-up as it is. */
  blocker?: BedReleaseBlocker | null;
};

/**
 * What one choice (or Clear, `null`) sends. One answer: the word goes into its own field, and the
 * other field is cleared only when it holds a DIFFERENT word, so a synonym already stored stays.
 * A word with a pair goes into the long-stay field, or into the hold-up when this desk can only
 * record hold-ups. Nothing is sent for a field this desk cannot write.
 */
export function whyNotLeavingWrites(
  choice: WhyNotLeavingChoice | null,
  stored: WhyNotLeavingStored,
  can: { barrier: boolean; blocker: boolean },
): WhyNotLeavingWrites {
  const writes: WhyNotLeavingWrites = {};
  const barrierNow = stored.dischargeBarrier ?? null;
  const blockerNow = stored.blockReason ?? null;
  const target: "barrier" | "blocker" | null =
    choice === null
      ? null
      : choice.barrier && can.barrier
        ? "barrier"
        : choice.blocker && can.blocker
          ? "blocker"
          : null;
  if (choice !== null && target === null) return writes;
  if (target === "barrier" && choice?.barrier && barrierNow !== choice.barrier) writes.barrier = choice.barrier;
  if (target === "blocker" && choice?.blocker && blockerNow !== choice.blocker) writes.blocker = choice.blocker;
  const keeps = (value: string | null) => value !== null && choice !== null && whyNotLeavingWord(value) === choice.word;
  if (target !== "barrier" && can.barrier && barrierNow !== null && !keeps(barrierNow)) writes.barrier = null;
  if (target !== "blocker" && can.blocker && blockerNow !== null && !keeps(blockerNow)) writes.blocker = null;
  return writes;
}

/** The choices this desk can record: a word is offered only when one of its fields can be written. */
export function whyNotLeavingChoicesFor(can: { barrier: boolean; blocker: boolean }): WhyNotLeavingChoice[] {
  return WHY_NOT_LEAVING.filter((choice) => (choice.barrier && can.barrier) || (choice.blocker && can.blocker));
}
