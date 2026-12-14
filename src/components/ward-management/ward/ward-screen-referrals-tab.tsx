"use client";

// The ward page's Referrals tab (Josh, 3 Nov 2026, WH7 and WH9). It reverses CRIT-07 (27 Oct): the
// referral inbox no longer sits as a full-width strip above the ward band, shown even when empty.
// It has its own tab, which says how referrals reach this ward before listing them.
//
// Ward page trim (14 Dec 2026): the tab's contents (`ward-referrals-tab-body.tsx`) arrive as their
// own chunk when the tab is first chosen, fetched when the browser is idle, and hold the screen with
// the same placeholder as the ward's other tab bodies while they load.

import dynamic from "next/dynamic";
import { withLoadRetry } from "@/components/ward-management/load-retry";
import { preloadWhenIdle } from "../preload-when-idle";
import type { Unit } from "../ward-model";
import { WardTabBodyPlaceholder } from "./ward-screen-lazy";
import wardStyles from "./ward.module.css";

// Defined here, not in ward-screen-lazy.tsx, which the body imports: keeping the dynamic import in
// this file leaves no import cycle (tests/architecture-boundaries.test.ts).
const loadReferralsTabBody = () => import("./ward-referrals-tab-body");
const WardReferralsTabBody = dynamic(
  withLoadRetry(() => loadReferralsTabBody().then((m) => m.WardReferralsTabBody)),
  { ssr: false, loading: () => <WardTabBodyPlaceholder /> },
);
preloadWhenIdle(loadReferralsTabBody);

type WardScreenReferralsTabProps = {
  active: boolean;
  unit: Unit;
  /** Referrals still waiting for this ward's answer. */
  waiting: number;
  /** Bed requests from an emergency department, answered here one by one. */
  bedRequests: number;
  /** A request a link names (`?movement=`), opened in place of the longest wait. */
  namedMovementId?: string;
};

export function WardScreenReferralsTab({
  active,
  unit,
  waiting,
  bedRequests,
  namedMovementId,
}: WardScreenReferralsTabProps) {
  return (
    <section
      className={wardStyles.tabPanel}
      id="tab-referrals"
      role="tabpanel"
      aria-labelledby="tabBtn-referrals"
      data-active={active}
      data-testid="ward-referrals-tab"
    >
      {active ? (
        <WardReferralsTabBody
          unit={unit}
          waiting={waiting}
          bedRequests={bedRequests}
          namedMovementId={namedMovementId}
        />
      ) : null}
    </section>
  );
}
