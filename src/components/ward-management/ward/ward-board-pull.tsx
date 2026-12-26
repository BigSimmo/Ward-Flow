"use client";

import { useEffect, useRef } from "react";

import { usePullBedStep } from "@/components/ward-management/pull-bed-step";

/** A bed pressed on the Bed board for an accepted person whose journey can start. */
export type BoardPull = { referralId: string; bedNumber: number };

/**
 * P-611: the Bed board's pull for an ED, ambulance or community referral opens the same Pull the bed
 * sheet as Home and Referrals. It asks for the observation level (D-188) and starts the movement, so
 * the person stays on the ED and coordinator lists. A bed named on the referral alone did neither.
 * It passes ids only: the ward page never takes the full referral record (FD-23).
 */
export function WardBoardPull({ request, unitId }: { request: BoardPull; unitId: string }) {
  const { openFor, sheet } = usePullBedStep();
  const opened = useRef<BoardPull | null>(null);
  useEffect(() => {
    // Just accepted: the acceptance may reach this page a moment after its answer does.
    if (opened.current !== request && openFor(request.referralId, unitId, request.bedNumber)) opened.current = request;
  }, [request, unitId, openFor]);
  return sheet;
}
