"use client";

import { useState } from "react";

import { WardAnswerView } from "@/components/ward-management/ward/ward-answer-view";
import { bedStates } from "@/components/ward-management/ward-bed-states";
import { isOpen } from "@/components/ward-management/ward-derivations";
import { useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";

import { useOpenOnLoad } from "./open-on-load";

// The request's own Accept opens the Accept referral box (a sheet on a phone).
const WARD_ANSWER_POPUPS = {
  "ward-accept": ["[data-testid^='ward-accept-WF-']"],
} as const;
const DEFAULT_WARD = "rph-adult-secure";

/**
 * Preview only: the bed request card of the ward page's Referrals tab (F69, 26 Dec 2026). It needs a
 * request waiting and a ready bed, so it draws the first ward with both. Nothing is recorded.
 */
export function WardAnswerPreview({ openOnLoad }: { openOnLoad?: string }) {
  const world = useWardFlowSelect("movements", "units", "admissions", "bedReleases", "leaveBeds");
  // Chosen once, so accepting in the pop-up does not move the page to another ward.
  const [unitId] = useState(() => {
    const answerable = world.units.find(
      (unit) =>
        bedStates(unit, world.admissions, world.bedReleases, world.leaveBeds, world.movements).ready > 0 &&
        world.movements.some(
          (movement) =>
            isOpen(movement) && movement.stage === "destination_review" && movement.referredUnitIds.includes(unit.id),
        ),
    );
    return answerable?.id ?? DEFAULT_WARD;
  });
  useOpenOnLoad(openOnLoad, WARD_ANSWER_POPUPS);
  return (
    <main id="main-content">
      <h1 className="sr-only">Bed request</h1>
      <WardAnswerView unitId={unitId} />
    </main>
  );
}
