"use client";

import { DeclineAskWardsPrompt } from "@/components/ward-management/patients/decline-ask-wards-prompt";
import { WardCoverWatcher } from "./ward-cover-watcher";
import { WardLastViewBody } from "./ward-last-view-body";

/** The code the gates in ward-last-view-gate.tsx load after the page. */
export function WardLateWatchers({ which }: { which: "lastView" | "decline" }) {
  "use no memo";
  return which === "lastView" ? (
    <>
      <WardLastViewBody />
      <WardCoverWatcher />
    </>
  ) : (
    <DeclineAskWardsPrompt />
  );
}
