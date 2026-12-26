"use client";

import { useEffect, useRef } from "react";

import { usePullBedStep } from "@/components/ward-management/pull-bed-step";
import { acceptedReferralsAwaitingPull } from "@/components/ward-management/ward-accepted-awaiting-pull";
import { useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";

/** A bed pressed on the Bed board for an accepted person whose journey can start. */
export type BoardPull = { referralId: string; bedNumber: number };

/**
 * P-611: the Bed board's pull for an ED, ambulance or community referral opens the same Pull the bed
 * sheet as Home and Referrals. It asks for the observation level (D-188) and starts the movement, so
 * the person stays on the ED and coordinator lists. A bed named on the referral alone did neither.
 */
export function WardBoardPull({ request }: { request: BoardPull }) {
  const { referrals, units, movements } = useWardFlowSelect("referrals", "units", "movements");
  const { setPulling, sheet } = usePullBedStep();
  const opened = useRef<BoardPull | null>(null);
  useEffect(() => {
    if (opened.current === request) return;
    // Just accepted: the acceptance may reach this page a moment after its answer does.
    const entry = acceptedReferralsAwaitingPull(referrals, units, movements).find(
      (item) => item.referral.id === request.referralId,
    );
    if (!entry) return;
    opened.current = request;
    setPulling(entry, request.bedNumber);
  }, [request, referrals, units, movements, setPulling]);
  return sheet;
}
