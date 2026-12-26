import type { Instant } from "@/components/ward-management/ward-clock";
import type { Movement } from "@/components/ward-management/ward-model";
import { inEdTierOverdue, tierOverdueAfterMinutes } from "@/components/ward-management/ward-shared-figures";

/**
 * THE ONE WAIT-COLOUR RULE (clinical sitting 26 Dec 2026, Q15: "Waits are never red").
 *
 * How long somebody has waited has no colour, mark or tinted row on any screen, however long it is.
 * A wait is bold and plain, the longest comes first, and the clock is named ("in ED"). Red and amber
 * belong only to something with a time that is due or overdue: a form's typed end, a pull limit, an
 * arrival, a tier's window. A screen that prints a wait gives it no tone (`WAIT_TONE`); a screen
 * that marks something due passes `dueTone`, or the words from `moveLateWords`.
 */
export const WAIT_TONE = undefined;

export type DueTone = "danger" | "warning" | undefined;

/** Red once a due time has passed, amber within `soonMinutes` of it, nothing otherwise or with no time. */
export function dueTone(dueAt: Instant | undefined, now: Instant, soonMinutes = 0): DueTone {
  if (dueAt === undefined) return undefined;
  if (now >= dueAt) return "danger";
  return dueAt - now <= soonMinutes ? "warning" : undefined;
}

/**
 * "Move late for T1, over 1 h" (Q15, DA-067): the words that always stand beside the amber mark of a
 * person still in an ED whose tier window has passed. Read from the one tier rule (`inEdTierOverdue`,
 * counted from the referral, D-210), so it agrees with Home's Overdue waits. Undefined once they left.
 */
export function moveLateWords(movement: Movement, now: Instant): string | undefined {
  if (!inEdTierOverdue(movement, now)) return undefined;
  return `Move late for T${movement.urgency}, over ${tierOverdueAfterMinutes(movement.urgency) / 60} h`;
}
