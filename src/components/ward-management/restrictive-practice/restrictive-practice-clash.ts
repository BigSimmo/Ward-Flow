import { formatInstantWithDay, type Instant } from "../ward-clock";
import type { LeaveBed } from "../ward-model-leave";
import { restrictivePracticeLabel } from "./restrictive-practice-view";
import type { RestrictivePractice, RestrictivePracticeEpisode } from "./ward-restrictive-practice";

/**
 * Two records that cannot both be true (D-553 item 3): seclusion or restraint started while the person
 * is out on leave, and two periods of the same practice that overlap. Read only when an entry is
 * recorded or corrected, so anything already saved still loads. The screens and the engine share it.
 */

type Period = { practice: RestrictivePractice; startedAt: Instant; endedAt?: Instant };

/**
 * A start typed at or after the moment an open leave or absence began, or the person left for an emergency
 * department (D-569). An earlier start is a late true record.
 */
export function startWhileAwayRefusal(
  leave: Pick<LeaveBed, "confirmedAt" | "absentWithoutLeave"> | undefined,
  { practice, startedAt }: Period,
  atEdSince?: Instant | null,
): string | undefined {
  const onLeave = leave !== undefined && startedAt >= leave.confirmedAt;
  const atEd = typeof atEdSince === "number" && startedAt >= atEdSince;
  if (!onLeave && !atEd) return undefined;
  const what = practice === "seclusion" ? "Seclusion" : "Restraint";
  const where = !onLeave ? "away at an emergency department" : leave.absentWithoutLeave ? "absent" : "on leave";
  return `${what} cannot start while this patient is ${where}. Record their return first.`;
}

/**
 * The period already recorded for this stay and practice that this one overlaps. One with no end yet
 * counts only from its own start, so an earlier period missed at the time can still be recorded: its
 * end is what is checked against a later one.
 */
export function overlapRefusal(
  episodes: readonly RestrictivePracticeEpisode[],
  admissionId: string,
  { practice, startedAt, endedAt }: Period,
  now: Instant,
  /**
   * The entry being ended or corrected, never compared with itself. A start it already had is not
   * checked again, so an entry saved before this rule can still be ended.
   */
  self?: RestrictivePracticeEpisode,
): string | undefined {
  const startTyped = self?.startedAt !== startedAt || self.practice !== practice;
  const clash = episodes.find(
    (other) =>
      other.id !== self?.id &&
      other.admissionId === admissionId &&
      other.practice === practice &&
      ((startTyped && startedAt >= other.startedAt && startedAt < (other.endedAt ?? Infinity)) ||
        (endedAt !== undefined && other.startedAt > startedAt && other.startedAt < endedAt)),
  );
  if (!clash) return undefined;
  const to = clash.endedAt === undefined ? "" : ` to ${formatInstantWithDay(clash.endedAt, now)}`;
  return `${restrictivePracticeLabel(practice)} is already recorded for this patient from ${formatInstantWithDay(clash.startedAt, now)}${to}. Type a time outside that period, or correct that entry.`;
}
