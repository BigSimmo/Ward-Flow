import { dayOf, workingDayOf, type Instant } from "@/components/ward-management/ward-clock";
import type { BedRelease } from "@/components/ward-management/ward-model";
import { isFreeingCalendarDay } from "@/components/ward-management/ward-releases-expected-to-free";

/*
 * R-FIGS-12 (D-216, Josh 14 Nov 2026): "Discharges today" was one word for two figures. A
 * coordinator plans beds on the expected ones and reports on the ones that happened, so each has its
 * own name and its own rule. A leaf module, so any screen can read it without the derivations.
 */

/** What happened: stays recorded as ended since 7:00 am today. */
export const LEFT_TODAY_LABEL = "Left today";
/** Statistics keep calendar days (D-338 item 3), so their figure says "since midnight", not "today". */
export const LEFT_SINCE_MIDNIGHT_LABEL = "Left since midnight";
/** What is expected: a planned discharge still to happen later today. */
export const EXPECTED_TO_LEAVE_TODAY_LABEL = "Expected to leave today";
/** Statistics' own words for it, as its day ends at midnight (N-22, 26 Dec 2026). */
export const EXPECTED_TO_LEAVE_BY_MIDNIGHT_LABEL = "Expected to leave by midnight";

/** The fields `leftToday` reads, so a count-only row can be counted too. */
type EndedStay = { readonly leftAt: Instant | null };

/** Stays recorded as ended on the board's day, from 7:00 am to now (`workingDayOf`, D-338 item 3). */
export function leftToday<T extends EndedStay>(stays: readonly T[], now: Instant): T[] {
  return stays.filter((stay) => stay.leftAt !== null && workingDayOf(stay.leftAt) === workingDayOf(now));
}

/** Stays recorded as ended since midnight, for Statistics, which keep calendar days (D-338 item 3). */
export function leftSinceMidnight<T extends EndedStay>(stays: readonly T[], now: Instant): T[] {
  return stays.filter((stay) => stay.leftAt !== null && dayOf(stay.leftAt) === dayOf(now));
}

/**
 * Planned discharges still to happen today, for Statistics, which keeps calendar days (D-338 item 3):
 * the "freeing today" rule on the midnight to midnight day (`isFreeingCalendarDay`), while the boards
 * read `isFreeingToday` on the 07:00 working day. A time already passed is overdue, not expected, and
 * somebody held up is counted beside it (`heldUpBeforeMidnight`), never in it (N-18, 26 Dec 2026).
 */
export function expectedToLeaveToday(releases: readonly BedRelease[], now: Instant): BedRelease[] {
  return releases.filter((release) => !release.blocker && isFreeingCalendarDay(release, now));
}

/** Due out before midnight but held up: "+1 held up" beside the Statistics figure. */
export function heldUpBeforeMidnight(releases: readonly BedRelease[], now: Instant): BedRelease[] {
  return releases.filter((release) => Boolean(release.blocker) && isFreeingCalendarDay(release, now));
}
