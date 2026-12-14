"use client";

/*
 * ROLES-10 (D-443): the Midland team home's discharges-due and dates-passed figures come from the
 * same sample admissions, and the same counting, as the Statistics community page for the team, so
 * the two screens always agree. Nothing here is typed in.
 */

import { useMemo } from "react";
import {
  useOptionalCommunityScopedReferrals,
  useOptionalWardFlowSelect,
  useWardFlowClock,
} from "@/components/ward-management/ward-flow-provider";
import {
  communityHubLists,
  communityTeamById,
  type TeamReferral,
} from "@/components/ward-management/community/community-derivations";
import { dayOf } from "@/components/ward-management/ward-clock";
import type { Admission } from "@/components/ward-management/ward-admissions";

export type MidlandLiveFigures = { readonly homeIn7Days: number; readonly datesPassed: number };

/** The two counts exactly as the Statistics community page makes them. */
export function midlandLiveFigures(
  admissions: readonly Admission[],
  referrals: readonly TeamReferral[],
  now: number,
  teamId = "midland",
): MidlandLiveFigures {
  const team = communityTeamById(teamId);
  if (!team) return { homeIn7Days: 0, datesPassed: 0 };
  const { expectedBack } = communityHubLists(admissions, team, referrals);
  // By Perth calendar day, the same rule as the Statistics page's isDueWithinDays / isPastDate.
  const today = dayOf(now);
  const offsets = expectedBack
    .filter((admission) => admission.expectedDischargeAt !== null)
    .map((admission) => dayOf(admission.expectedDischargeAt!) - today);
  return {
    homeIn7Days: offsets.filter((offset) => offset >= 0 && offset < 7).length,
    datesPassed: offsets.filter((offset) => offset < 0).length,
  };
}

export function useMidlandLiveFigures(): MidlandLiveFigures {
  const admissions = useOptionalWardFlowSelect("admissions")?.admissions;
  const referrals = useOptionalCommunityScopedReferrals();
  const now = useWardFlowClock(0);
  return useMemo(() => midlandLiveFigures(admissions ?? [], referrals, now), [admissions, referrals, now]);
}
