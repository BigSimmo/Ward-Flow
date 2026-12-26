"use client";

import { useContext } from "react";
import {
  useDueSoonThresholds,
  useWardFlowClock,
  useWardFlowSelect,
  useWardNetwork,
} from "@/components/ward-management/ward-flow-provider";
import { useEffectiveWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { SharedSessionContext } from "@/components/ward-management/shell/ward-shared-session-context";
import type { WardAccessScope } from "@/components/ward-management/ward-role-access";
import { useServiceScope } from "@/components/ward-management/shell/ward-service-store";
import { wardNavCounts, type WardNavCounts } from "@/components/ward-management/ward-nav-counts";
import { useMidlandDecisions } from "@/components/ward-management/community/team-2026/midland-decisions";
import {
  MIDLAND_DEMO_TEAM,
  teamReferralsToAnswer,
} from "@/components/ward-management/community/team-2026/team-referral-count";

/** The Midland demo page's "Referrals to answer"; undefined for any other desk and on the signed-in site. */
export function useMidlandDemoReferrals(scope: WardAccessScope): number | undefined {
  const decided = useMidlandDecisions();
  const signedIn = useContext(SharedSessionContext) !== null || process.env.NEXT_PUBLIC_WARD_SHARED_ENABLED === "true";
  return !signedIn && scope.kind === "team" && MIDLAND_DEMO_TEAM.test(scope.teamName)
    ? teamReferralsToAnswer(decided)
    : undefined;
}

/**
 * The rail's counts for the signed-in desk: `wardNavCounts` over the board, the chosen service and
 * the desk's access scope. The Midland demo desk passes its page's own referral figure, so its
 * Referrals badge reads what that page reads; every other desk counts its own queue (FE-18).
 */
export function useDeskNavCounts(): WardNavCounts {
  const { movements, units, referrals, bedReleases, leaveBeds, admissions } = useWardFlowSelect(
    "movements",
    "units",
    "referrals",
    "bedReleases",
    "leaveBeds",
    "admissions",
  );
  const now = useWardFlowClock();
  const thresholds = useDueSoonThresholds();
  const network = useWardNetwork();
  const service = useServiceScope();
  const { scope } = useEffectiveWardAccess();
  const teamReferrals = useMidlandDemoReferrals(scope);
  return wardNavCounts({
    movements,
    units,
    sites: network.sites,
    referrals,
    bedReleases,
    leaveBeds,
    admissions,
    now,
    thresholds,
    service,
    scope,
    teamReferrals,
  });
}
