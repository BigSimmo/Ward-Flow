import { dayOf, workingDayOf, type Instant } from "@/components/ward-management/ward-clock";
import type { Admission } from "@/components/ward-management/ward-admissions";
import type { BedRelease } from "@/components/ward-management/ward-model";

/*
 * A leaf module on purpose: `ward-board-time-features.ts` reads this rule, and importing it from
 * `ward-shared-figures.ts` (which reads the ED and reducer modules) made a runtime import cycle
 * (`architecture-boundaries.test.ts`). `ward-shared-figures.ts` re-exports it, so it stays listed
 * with the other shared figures.
 */

/**
 * BEDS EXPECTED TO FREE (A16-05, Audit 16, 13 Nov 2026): a bed release still to happen whose expected
 * time falls from `now` up to and including `until`. A release whose time has already passed is left
 * out: it is not about to free a bed, it is overdue, and Discharges counts it as "dates overdue"
 * (`expectedAt < now`). A discharged release is left out because its bed already counts as Ready.
 *
 * The one rule behind All wards' and the ward page's "ready by <shift end>", Capacity's and the
 * meeting sheet's "Beds freeing today", and the ward bed filter, so a past date is never added to
 * ready beds on one screen and left out on another ("65 ready by 15:00" was 25 ready plus 40 past
 * dates).
 */
export function isExpectedToFree(release: BedRelease, now: Instant, until: Instant): boolean {
  return release.state !== "discharged" && release.expectedAt >= now && release.expectedAt <= until;
}

/** `isExpectedToFree` over a list, optionally narrowed to some wards. */
export function releasesExpectedToFree(
  releases: readonly BedRelease[],
  now: Instant,
  until: Instant,
  unitIds?: ReadonlySet<string>,
): BedRelease[] {
  return releases.filter(
    (release) => isExpectedToFree(release, now, until) && (unitIds === undefined || unitIds.has(release.unitId)),
  );
}

/** Freeing later today: `isExpectedToFree` up to the end of today's 07:00 to 07:00 working day (`workingDayOf`, D-338 item 3). */
export function isFreeingToday(release: BedRelease, now: Instant): boolean {
  return (
    isExpectedToFree(release, now, Number.POSITIVE_INFINITY) && workingDayOf(release.expectedAt) === workingDayOf(now)
  );
}

/** Statistics keeps calendar days (D-338 item 3): `isExpectedToFree` up to the end of today's midnight to midnight day. */
export function isFreeingCalendarDay(release: BedRelease, now: Instant): boolean {
  return isExpectedToFree(release, now, Number.POSITIVE_INFINITY) && dayOf(release.expectedAt) === dayOf(now);
}

/**
 * EXPECTED TO LEAVE TODAY, the one rule (Josh, 26 Dec 2026: N-18, N-03, REG-134): freeing today and
 * not held up. A held-up person is never in the figure; `isHeldUpToday` counts them beside it.
 */
export function isLeavingToday(release: BedRelease, now: Instant): boolean {
  return !release.blocker && isFreeingToday(release, now);
}

/** Due today but held up: left out of "expected to leave today" and said beside it. */
export function isHeldUpToday(release: BedRelease, now: Instant): boolean {
  return Boolean(release.blocker) && isFreeingToday(release, now);
}

/** "+1 held up" beside an expected to leave today figure, or undefined when nobody due today is held up. */
export function heldUpBeside(count: number): string | undefined {
  return count > 0 ? `+${count} held up` : undefined;
}

/**
 * A stay's expected discharge, read one way (REG-134) by the bed meeting agenda and Capacity: the
 * open release's time when one is recorded, else the stay's own date. `heldUpReason` is the ward's
 * hold, else the D-101 delay reason of a clinically ready person.
 */
export function stayExpectedDischarge(admission: Admission, releases: readonly BedRelease[]) {
  const release = releases.find((each) => each.admissionId === admission.id && each.state !== "discharged");
  const expected = release?.expectedAt ?? admission.expectedDischargeAt;
  return {
    release,
    expected: expected === null || expected === undefined || !Number.isFinite(expected) ? undefined : expected,
    heldUpReason:
      release?.blocker ??
      admission.blockReason ??
      (admission.clinicallyReadySince != null ? (admission.delayedDischargeReason ?? null) : null),
  };
}

/**
 * Stays leaving later today with only a discharge date (no open release), not held up: the ones
 * `isLeavingToday` cannot see, counted beside it so Capacity and the agenda agree (REG-134).
 */
export function datedStaysLeavingToday(
  admissions: readonly Admission[],
  releases: readonly BedRelease[],
  now: Instant,
): Admission[] {
  return admissions.filter((admission) => {
    if (admission.state !== "occupied") return false;
    const { release, expected, heldUpReason } = stayExpectedDischarge(admission, releases);
    return (
      release === undefined &&
      !heldUpReason &&
      expected !== undefined &&
      expected >= now &&
      workingDayOf(expected) === workingDayOf(now)
    );
  });
}
