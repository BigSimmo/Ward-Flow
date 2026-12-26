import type { Instant } from "@/components/ward-management/ward-clock";
import { isHeldUpDueByTomorrow, releaseBand } from "@/components/ward-management/ward-bed-availability";
import type { BedRelease } from "@/components/ward-management/ward-model";
import {
  heldUpBeside,
  isFreeingToday,
  isHeldUpToday,
} from "@/components/ward-management/ward-releases-expected-to-free";

export type MorningDischargeCounts = {
  /** Due today only: the figure a ward confirms each morning. */
  dueToday: number;
  /** Due today but held up, so not in `dueToday` (N-18, 26 Dec 2026). */
  heldUpToday: number;
  overdue: number;
  dueTomorrow: number;
  /** A second look, by tomorrow (D-191 item 5): some are in the overdue or tomorrow numbers. */
  heldUp: number;
  heldUpOverdue: number;
  /** Overdue and due tomorrow. */
  notDueToday: number;
};

/** "today", "overdue" or "tomorrow" for one open release, or null when it is later than that. */
export function morningDischargeGroup(release: BedRelease, now: Instant): "today" | "overdue" | "tomorrow" | null {
  if (release.state === "discharged" || releaseBand(release, now) === "beyond-today") return null;
  if (release.expectedAt < now) return "overdue";
  return isFreeingToday(release, now) ? "today" : "tomorrow";
}

/**
 * Discharges today counts due today only; overdue, held up and due tomorrow each have their own
 * number (clinical sitting 26 Dec 2026, Q20). The day runs 07:00 to 07:00, as `isFreeingToday`.
 */
export function morningDischargeCounts(releases: readonly BedRelease[], now: Instant): MorningDischargeCounts {
  const groups = releases.map((release) => morningDischargeGroup(release, now));
  const count = (group: "today" | "overdue" | "tomorrow") => groups.filter((each) => each === group).length;
  const heldUpToday = releases.filter((release) => isHeldUpToday(release, now)).length;
  const heldUp = releases.filter((release) => isHeldUpDueByTomorrow(release, now));
  return {
    dueToday: count("today") - heldUpToday,
    heldUpToday,
    overdue: count("overdue"),
    dueTomorrow: count("tomorrow"),
    heldUp: heldUp.length,
    heldUpOverdue: heldUp.filter((release) => release.expectedAt < now).length,
    notDueToday: count("overdue") + count("tomorrow"),
  };
}

/** The held up label says when those people are already in the overdue number. */
export function heldUpCountLabel({ heldUp, heldUpOverdue }: MorningDischargeCounts): string {
  if (heldUp === 0 || heldUpOverdue === 0) return "held up";
  return heldUpOverdue === heldUp ? "held up, also overdue" : `held up, ${heldUpOverdue} also overdue`;
}

/** "+1 held up", "3 overdue" and "2 due tomorrow", each said only when there are some (N-03). */
export function notDueTodayWords({ heldUpToday, overdue, dueTomorrow }: MorningDischargeCounts): string[] {
  return [
    heldUpBeside(heldUpToday),
    overdue > 0 ? `${overdue} overdue` : undefined,
    dueTomorrow > 0 ? `${dueTomorrow} due tomorrow` : undefined,
  ].filter((words): words is string => words !== undefined);
}

/** One line for text and paper: "Expected to leave today: 2, +1 held up. Also 3 overdue, 4 due tomorrow." */
export function leavingTodayLine(counts: MorningDischargeCounts): string {
  const held = heldUpBeside(counts.heldUpToday);
  const also = notDueTodayWords({ ...counts, heldUpToday: 0 });
  return `Expected to leave today: ${counts.dueToday}${held ? `, ${held}` : ""}.${also.length > 0 ? ` Also ${also.join(", ")}.` : ""}`;
}
