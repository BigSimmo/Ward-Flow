import {
  clockState,
  isClockBreached,
  splitDuration,
  type DueSoonThresholds,
  type Instant,
} from "@/components/ward-management/ward-clock";
import { currentLegalPosition, ORDER_ENDING_FORM_CODE } from "@/components/ward-management/ward-legal-form-progression";
import { typedClock } from "@/components/ward-management/ward-legal-time-as-typed";
import type { Movement } from "@/components/ward-management/ward-model";

/**
 * A FORM ENDING SOON, AND A RECORDED END TIME THAT HAS PASSED (clinical sitting 26 Dec 2026, Q9 and
 * Q10). The one rule and the one sentence every screen reads.
 *
 * Only times staff typed from the paper are read (D-70, D-93). A passed time never ends a form: it
 * counts as current until a person records how it ended (D-176 item 1). A form replaced by a later
 * one keeps its own line for the same reason (REG-8).
 */

/** Q10: what every page says once a typed end time has passed. */
export const RECORDED_END_TIME_PASSED = "Recorded end time passed. Check the paper form.";

/** The same words for a chip, a filter or a count, where a sentence does not fit. */
export const RECORDED_END_TIME_PASSED_SHORT = "Recorded end time passed";

/** "Form 4A still counts as current until someone records how it ended." */
export function stillCurrentWords(formWords: string): string {
  return `${formWords} still counts as current until someone records how it ended.`;
}

/** "Form ends within 1 h" or "Form ends within 3 h", from the Settings warnings. */
export function formEndsWithinWords(standing: "urgent" | "soon", thresholds: DueSoonThresholds): string {
  return `Form ends within ${splitDuration(standing === "urgent" ? thresholds.urgentMinutes : thresholds.soonMinutes)}`;
}

export type LegalEndStanding = "passed" | "urgent" | "soon";

export type LegalEndMark = {
  movement: Movement;
  /** "4A". */
  formCode: string;
  /** "Form 4A", or "Earlier Form 1A" for a form a later one replaced. */
  formWords: string;
  /** The end time as typed. */
  dueAt: Instant;
  /** "passed" and "urgent" are red, "soon" is amber. */
  standing: LegalEndStanding;
  /** Set for a replaced form: its place in `legalForm.earlierForms`. */
  earlierIndex?: number;
};

/** A form replaced by a later one, whose end nobody has recorded, with the end time typed from it. */
export type OpenEarlierForm = { index: number; formCode: string; formWords: string; dueAt: Instant };

/**
 * The replaced forms still waiting for someone to record how they ended. Left out: a form recorded
 * as ended, one with no typed end time, one a Form 3E ended, and one followed by the same form with
 * its own typed end time (that later end time is the one watched).
 */
export function openEarlierForms(movement: Pick<Movement, "legalForm">): OpenEarlierForm[] {
  const current = currentLegalPosition(movement).form;
  const earlier = current?.earlierForms ?? [];
  return earlier.flatMap((form, index): OpenEarlierForm[] => {
    if (form.endedBy !== undefined || typeof form.dueAt !== "number" || !Number.isFinite(form.dueAt)) return [];
    const later = [...earlier.slice(index + 1), current!];
    if (later.some((next) => next.code === ORDER_ENDING_FORM_CODE)) return [];
    if (later.some((next) => next.code === form.code && typeof next.dueAt === "number")) return [];
    return [{ index, formCode: form.code, formWords: `Earlier Form ${form.code}`, dueAt: form.dueAt }];
  });
}

function standingOf(dueAt: Instant, now: Instant, thresholds: DueSoonThresholds): LegalEndStanding | undefined {
  const state = clockState(dueAt, now, thresholds);
  if (state === "breached") return "passed";
  if (state === "critical") return "urgent";
  return state === "due" ? "soon" : undefined;
}

/**
 * Every typed end time on one journey that is near or past: the form on file first, then each
 * replaced form nobody has recorded as ended. Beyond the soon warning, nothing.
 */
export function legalEndMarks(movement: Movement, now: Instant, thresholds: DueSoonThresholds): LegalEndMark[] {
  const position = currentLegalPosition(movement);
  const candidates: Omit<LegalEndMark, "movement" | "standing">[] = [
    ...(position.dueAt !== undefined && position.form && position.formWords
      ? [{ formCode: position.form.code, formWords: position.formWords, dueAt: position.dueAt }]
      : []),
    ...openEarlierForms(movement).map(({ index, ...form }) => ({ ...form, earlierIndex: index })),
  ];
  return candidates.flatMap((candidate) => {
    const standing = standingOf(candidate.dueAt, now, thresholds);
    return standing ? [{ movement, ...candidate, standing }] : [];
  });
}

/** Q10: whether a typed end time is already past, so the screen asks "Check the date" before saving. */
export function endTimeAlreadyPassed(typedEnd: Instant | undefined, now: Instant): boolean {
  return typedEnd !== undefined && Number.isFinite(typedEnd) && isClockBreached(typedEnd, now);
}

export const CHECK_THE_DATE = "Check the date";

/** REG-6: the day and time a person typed from the form, for a row or details: "Written 9:10 am yesterday". */
export function formWrittenWords(
  movement: Pick<Movement, "legalForm" | "formedAt">,
  now: Instant,
  dayZero: Date | undefined,
): string | undefined {
  if (!movement.legalForm || movement.formedAt === undefined || !Number.isFinite(movement.formedAt)) return undefined;
  return `Written ${typedClock(movement.formedAt, now, dayZero)}`;
}
