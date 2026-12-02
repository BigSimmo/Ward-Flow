"use client";

// The Referrals board's desktop hero words and highlight pills, one place for every desk's
// branches (Josh, 31 Oct 2026): the coordinator, the nurse in charge (ward), the ED clinician, the
// community clinician and the site bed manager. Moved out of `referral-board.tsx` for its line cap.
import type { ReactNode } from "react";

import { dayOf, minuteOfDay, type Instant } from "@/components/ward-management/ward-clock";
import type { Referral } from "@/components/ward-management/ward-model";
import { cx } from "@/components/wf";

import { communityEyebrow, communityQueueTitle, type CommunityDesk } from "./referral-community-desk";
import { EdHeroMeta } from "./referral-ed-raised-section";
import type { EdDeskView } from "./referral-ed-desk";
import { wardDeskTitle } from "./referral-ward-desk";
import a from "./referral-board.module.css";
import panel from "./referral-panel.module.css";

export type DeskHeroInput = {
  queuedCount: number;
  /** ED desk view only. */
  ed?: EdDeskView;
  /** Community desk only. */
  community?: CommunityDesk;
  /** ROLE BRANCH (ward): the ward's own name when the desk is a ward's. */
  ward?: { name: string | undefined; empty: boolean };
  /** ROLE BRANCH (bed_manager): the site's name, and whether its queue is empty. */
  site?: { name: string | undefined; empty: boolean };
  oldest: string | undefined;
  /** Coordinator's desktop hero: the oldest wait is its own figure, so the line says only the median. */
  oldestAsFigure?: boolean;
  medianDecision: number | undefined;
  decidedCount: number;
};

/** The hero's eyebrow, title and the line beside the title, worded for the desk. */
export function deskHeroWords(input: DeskHeroInput): { eyebrow: string; title: string; titleMeta: ReactNode } {
  const { queuedCount, ed, community, ward, site, oldest, oldestAsFigure } = input;
  const awaiting = `${queuedCount} awaiting decision`;
  // ROLE BRANCH (bed_manager): headed with the site; read only is said once, in the detail pane.
  const eyebrow = ed
    ? ed.eyebrow
    : community
      ? communityEyebrow(community)
      : site?.name
        ? `Referrals · ${site.name} wards`
        : "Referrals";
  // ROLE BRANCH (bed_manager): the phone's wording for an empty queue. ROLE BRANCH (ward): by name.
  const title = ed
    ? ed.heroTitle
    : community
      ? communityQueueTitle(queuedCount)
      : ward
        ? (wardDeskTitle(ward.name, queuedCount) ?? awaiting)
        : site?.empty
          ? "Nothing awaiting a decision"
          : awaiting;
  let titleMeta: ReactNode;
  if (ed) {
    // ED desk view: its longest wait and the ED reviews asked of it; no median.
    titleMeta = <EdHeroMeta className={cx(a.heroMeta, panel.heroMeta)} oldest={ed.oldestWait} asked={queuedCount} />;
  } else if (ward?.empty) {
    // ROLE BRANCH (ward): "Oldest none" only repeats an empty ward queue.
    titleMeta = undefined;
  } else if (site?.empty || (community && oldest === undefined) || oldestAsFigure) {
    // Community desk and ROLE BRANCH (bed_manager): no "Oldest none" over an empty list.
    // Simplification 26 Nov 2026: the coordinator's oldest wait is a hero figure, said once.
    // Audit two (#62): the median "Decided in" is on the History tab head, not under the title.
    titleMeta = undefined;
  } else {
    titleMeta = (
      <span className={cx(a.heroMeta, panel.heroMeta)}>
        {/* Item 9 (D-330): one name for the longest referral wait, at every width. */}
        Longest referral wait <b>{oldest ?? "none"}</b>
      </span>
    );
  }
  return { eyebrow, title, titleMeta };
}

/** Decision times across every decided referral: the sorted minutes, the median and today's by hour. */
export function decisionStats(
  allDecided: readonly Referral[],
  decidedAtFor: (referral: Referral) => Instant | undefined,
  now: Instant,
) {
  const decidedToday = allDecided.filter((r) => {
    const at = decidedAtFor(r);
    return at !== undefined && dayOf(at) === dayOf(now);
  });
  const decisionMinutes = allDecided
    .map((r) => {
      const at = decidedAtFor(r);
      return at === undefined ? undefined : Math.max(0, at - r.raisedAt);
    })
    .filter((minutes): minutes is number => minutes !== undefined)
    .sort((a, b) => a - b);
  const medianDecision =
    decisionMinutes.length === 0
      ? undefined
      : decisionMinutes.length % 2 === 1
        ? decisionMinutes[(decisionMinutes.length - 1) / 2]!
        : Math.round(
            (decisionMinutes[decisionMinutes.length / 2 - 1]! + decisionMinutes[decisionMinutes.length / 2]!) / 2,
          );
  const nowHour = Math.floor(minuteOfDay(now) / 60);
  const decisionHours = Array.from({ length: 8 }, (_, index) => nowHour - 7 + index).filter((hour) => hour >= 0);
  const decisionsByHour = decisionHours.map((hour) => ({
    id: `h${hour}`,
    label: String(hour).padStart(2, "0"),
    value: decidedToday.filter((r) => Math.floor(minuteOfDay(decidedAtFor(r)!) / 60) === hour).length,
  }));
  return { decidedToday, decisionMinutes, medianDecision, decisionsByHour };
}
