"use client";

import { useMemo } from "react";

import { activeTaskItems } from "@/components/ward-management/ward-act-now-items";
import type { InboxItem } from "@/components/ward-management/ward-derivations";
import { useOptionalWardFlowSelect, useWardFlowClock } from "@/components/ward-management/ward-flow-provider";

/**
 * Item 51 (mock-up): the one line under a person's name, "Next step: <step> · Waiting on: <who>".
 * It reads the same task rows Home's Open next and Alerts read: the row's title is the step and its
 * owner is who it waits on. "Waiting on" is read from that row, never worked out afresh, so it is
 * only as right as the row. With no row for this person, the step is the journey's own next step and
 * nobody is named.
 */
export function nextStepLine(
  items: readonly InboxItem[],
  movementId: string,
  fallbackStep: string | undefined,
): string | null {
  const mine = items
    .filter((item) => item.movementId === movementId)
    // Red first, then the one that has waited longest, as Open next takes them.
    .sort(
      (a, b) =>
        Number(b.tone === "danger") - Number(a.tone === "danger") ||
        (a.since ?? Number.POSITIVE_INFINITY) - (b.since ?? Number.POSITIVE_INFINITY),
    )[0];
  if (mine) return `Next step: ${mine.title} · Waiting on: ${mine.owner}`;
  return fallbackStep ? `Next step: ${fallbackStep} · Waiting on: no one named` : null;
}

/** This person's next-step line, from the shared task rows. Null outside a ward provider. */
export function usePersonNextLine(movementId: string | undefined, fallbackStep: string | undefined): string | null {
  const state = useOptionalWardFlowSelect(
    "movements",
    "units",
    "configuration",
    "inboxSnoozes",
    "leaveBeds",
    "admissions",
    "patients",
    "referrals",
    "supportNotifications",
    "plannedAdmissions",
    "broadcastAlerts",
  );
  const now = useWardFlowClock(0);
  return useMemo(() => {
    if (!state || !movementId) return null;
    const rows = activeTaskItems(
      { ...state, stuckHandoverMinutes: state.configuration.transportBookedTargetMinutes },
      now,
    );
    return nextStepLine(rows, movementId, fallbackStep);
  }, [state, movementId, fallbackStep, now]);
}
