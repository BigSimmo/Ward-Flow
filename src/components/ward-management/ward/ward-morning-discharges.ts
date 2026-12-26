import type { Instant } from "@/components/ward-management/ward-clock";
import { isHeldUpDueByTomorrow, releaseBand } from "@/components/ward-management/ward-bed-availability";
import type { BedRelease } from "@/components/ward-management/ward-model";
import { isFreeingToday } from "@/components/ward-management/ward-releases-expected-to-free";

export type MorningDischargeCounts = {
  /** Due today only: the figure a ward confirms each morning. */
  dueToday: number;
  overdue: number;
  dueTomorrow: number;
  /** A second look at the same people, never added to the three above. */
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
  const heldUp = releases.filter((release) => isHeldUpDueByTomorrow(release, now));
  return {
    dueToday: count("today"),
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
