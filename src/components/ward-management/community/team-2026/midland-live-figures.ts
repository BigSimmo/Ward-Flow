"use client";

/*
 * ROLES-10 (D-443): the Midland team home's discharges-due and dates-passed figures come from the
 * same sample admissions, and the same counting, as the Statistics community page for the team, so
 * the two screens always agree. Nothing here is typed in.
 */

import { useMemo } from "react";
import { useOptionalWardFlowSelect, useWardFlowClock } from "@/components/ward-management/ward-flow-provider";
import {
  communityHubLists,
  communityTeamById,
  type TeamReferral,
} from "@/components/ward-management/community/community-derivations";
import { isDueWithinDays, isPastDate } from "@/components/ward-management/statistics/statistics-dates";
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
  const dated = expectedBack.filter((admission) => admission.expectedDischargeAt !== null);
  return {
    homeIn7Days: dated.filter((a) => isDueWithinDays(a.expectedDischargeAt!, now, 7)).length,
    datesPassed: dated.filter((a) => isPastDate(a.expectedDischargeAt!, now)).length,
  };
}

export function useMidlandLiveFigures(): MidlandLiveFigures {
  const picked = useOptionalWardFlowSelect("admissions", "referrals");
  const now = useWardFlowClock(0);
  const admissions = picked?.admissions;
  const referrals = picked?.referrals;
  return useMemo(() => midlandLiveFigures(admissions ?? [], referrals ?? [], now), [admissions, referrals, now]);
}
