"use client";

// REG-131 (Josh, 26 Dec 2026): how near a listed ward is to where the person lives, for the step-down
// ward lists. A fact beside the ward, never an order: the lists keep the network's fixed order.

import { Badge } from "@/components/wf";
import type { Admission } from "@/components/ward-management/ward-admissions";
import { NOT_RECORDED_LABEL, TRAVEL_BAND_LABELS, travelBand } from "@/components/ward-management/ward-distance";
import { useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { type HomeCatchment, wardIsLocal } from "@/components/ward-management/ward-local";

import { homeCatchment } from "./referral-home-catchment";

/** Where the person in this stay is from, as far as their stay, referral and record say. */
export function useStayHome(admission: Admission): HomeCatchment {
  const { referrals, resolvePatientIdentity } = useWardFlowSelect("referrals", "resolvePatientIdentity");
  return homeCatchment(
    admission.homeRegion ?? undefined,
    referrals.find((referral) => referral.id === admission.referralId),
    resolvePatientIdentity(admission).patient,
  );
}

/** The "Local" mark and the travel time from home, each only when it is known. */
export function WardNearHome({ siteCode, home }: { siteCode: string; home: HomeCatchment }) {
  const band = travelBand(home.region, siteCode);
  return (
    <>
      {wardIsLocal(siteCode, home) ? (
        <>
          {" "}
          <Badge size="sm">Local</Badge>
        </>
      ) : null}
      {band ? ` ${TRAVEL_BAND_LABELS[band]}` : null}
    </>
  );
}

/** Says once, for the whole list, that some or all of its travel times are not known. */
export function travelTimeGap(siteCodes: readonly string[], home: HomeCatchment): string | undefined {
  const missing = siteCodes.filter((siteCode) => travelBand(home.region, siteCode) === undefined).length;
  if (missing === 0) return undefined;
  return missing === siteCodes.length ? NOT_RECORDED_LABEL : `${NOT_RECORDED_LABEL} for the other wards`;
}
