"use client";

// Ward page parts a person opens on purpose: the accept dialog, the Decisions jobs strip, the overrides
// register. Each arrives as its own chunk when first shown, so the phone's first load stays inside
// its script budget (4 Nov 2026, #1360). Nothing here renders before it is asked for.

import dynamic from "next/dynamic";
import { withLoadRetry } from "@/components/ward-management/load-retry";
import { StateLine } from "@/components/wf";
import { preloadWhenIdle } from "@/components/ward-management/preload-when-idle";

export const WardAcceptDialog = dynamic(
  withLoadRetry(() => import("./ward-answer-accept-dialog").then((m) => m.WardAcceptDialog)),
  {
    ssr: false,
  },
);
export const WardScreenDecisionJobs = dynamic(
  withLoadRetry(() => import("./ward-screen-decision-jobs").then((m) => m.WardScreenDecisionJobs)),
  { ssr: false },
);
export const OverrideRegister = dynamic(
  withLoadRetry(() => import("@/components/ward-management/override-register").then((m) => m.OverrideRegister)),
  { ssr: false, loading: () => <StateLine kind="loading" compact title="Loading overrides" /> },
);

// Phone script budget (28 Nov 2026): the decline reasons draw only after Decline is pressed. Fetched
// when the browser is idle, so a press normally finds the code already there.
const loadDeclineReasons = () => import("./ward-decline-reasons");
export const WardDeclineReasons = dynamic(
  withLoadRetry(() => loadDeclineReasons().then((m) => m.WardDeclineReasons)),
  { ssr: false },
);
preloadWhenIdle(loadDeclineReasons);

// Ward page trim (14 Dec 2026): one more part that draws nothing until a person asks for it, fetched
// when the browser is idle so the first press normally finds the code already there: the bed-move
// reason form, which opens when a stay is moved to an open bed. (The Referrals tab body is lazy in
// ward-screen-lazy.tsx.)
const loadBedMoveReasonForm = () => import("./ward-bed-move-reason-form");
export const WardBedMoveReasonForm = dynamic(
  withLoadRetry(() => loadBedMoveReasonForm().then((m) => m.WardBedMoveReasonForm)),
  { ssr: false },
);
preloadWhenIdle(loadBedMoveReasonForm);
