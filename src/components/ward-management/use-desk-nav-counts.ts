"use client";

import {
  useDueSoonThresholds,
  useWardFlowClock,
  useWardFlowSelect,
  useWardNetwork,
} from "@/components/ward-management/ward-flow-provider";
import { useEffectiveWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { useServiceScope } from "@/components/ward-management/shell/ward-service-store";
import { wardNavCounts, type WardNavCounts } from "@/components/ward-management/ward-nav-counts";
import { teamReferralsToAnswer } from "@/components/ward-management/community/team-referral-count";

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
    teamReferrals: scope.kind === "team" ? teamReferralsToAnswer(referrals, scope.teamName) : undefined,
  });
}
