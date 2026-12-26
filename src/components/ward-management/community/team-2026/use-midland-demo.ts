"use client";

/*
 * The Midland demo data with its dates on the board clock (CL-1, 5 Nov 2026). Outside a provider
 * (a part rendered alone in a test) the dates stay as the mock-up wrote them.
 */

import { useOptionalWardFlowSelect, useWardFlowClock } from "@/components/ward-management/ward-flow-provider";
import { MIDLAND_AUTHORED_DAY, midlandBoardDay, rebaseMidlandData, rebaseMidlandText } from "./midland-dates";
import { formatInstantWithDay } from "@/components/ward-management/ward-clock";
import * as demo from "./midland-demo";
import {
  CLINICAL_FOLLOW_UP_WORDS,
  latestFollowUps,
  type ClinicalFollowUpResult,
} from "@/components/ward-management/ward-clinical-follow-up";

/** The board's own day (`midlandBoardDay`), so the dates follow the board clock past midnight. */
function useBoardDayZero(): Date {
  const dayZero = useOptionalWardFlowSelect("dayZero")?.dayZero;
  const now = useWardFlowClock(0);
  return dayZero === undefined ? MIDLAND_AUTHORED_DAY : midlandBoardDay(dayZero, now);
}

/** Rebases a written date in fixed copy ("Wed 4 Nov") onto the board's day. */
export function useMidlandDay(): (text: string) => string {
  const dayZero = useBoardDayZero();
  return (text) => rebaseMidlandText(text, dayZero);
}

/** The demo lists whose text carries dates, rebased onto the board's day. */
export function useMidlandDemo() {
  const dayZero = useBoardDayZero();
  return {
    STAFF: rebaseMidlandData(demo.STAFF, dayZero),
    CLIENTS: rebaseMidlandData(demo.CLIENTS, dayZero),
    INPATIENTS: rebaseMidlandData(demo.INPATIENTS, dayZero),
    IN_BED: rebaseMidlandData(demo.IN_BED, dayZero),
    DISCHARGED: rebaseMidlandData(demo.DISCHARGED, dayZero),
    REFERRALS: rebaseMidlandData(demo.REFERRALS, dayZero),
    ANSWERED: rebaseMidlandData(demo.ANSWERED, dayZero),
    EXTRA: rebaseMidlandData(demo.EXTRA, dayZero),
  };
}

/**
 * The 7-day strip with recorded follow-up results laid over it (item 120). A recorded result wins
 * over the seeded one; "Did not attend" gets its own state so the strip shows a quiet warning chip.
 */
export function useMidlandDischarged() {
  const { DISCHARGED } = useMidlandDemo();
  const day = useMidlandDay();
  const now = useWardFlowClock(0);
  // Item 120: results saved on the team's own contact records (shared when the board is shared).
  const contacts = useOptionalWardFlowSelect("clinicalContacts")?.clinicalContacts;
  const recorded = latestFollowUps(contacts ?? []);
  return DISCHARGED.map((d) => {
    const hit = recorded.get(d.u);
    const seeded = demo.FOLLOW_UP_SEED[d.u];
    const result = hit?.result ?? seeded?.result;
    if (!result) return { ...d, followUp: undefined as ClinicalFollowUpResult | undefined };
    // Review fix (18 Dec 2026): the seeded miss names its own past visit date, short enough for 820.
    const detail = hit
      ? `Recorded ${formatInstantWithDay(hit.at, now)}`
      : result === "dna" && seeded
        ? `${day(seeded.visit)} · not rebooked`
        : d.detail;
    // Q25 (clinical sitting 26 Dec 2026): a phone call clears the person from due; the label says how.
    const state: string = result === "seen" || result === "phone" ? "seen" : result === "rebooked" ? "booked" : "dna";
    return {
      ...d,
      state,
      label: CLINICAL_FOLLOW_UP_WORDS[result],
      detail,
      followUp: result as ClinicalFollowUpResult | undefined,
    };
  });
}
