"use client";

import { useMemo } from "react";

import { acceptedReferralsAwaitingPull } from "@/components/ward-management/referrals/accepted-awaiting-pull";
import { useAccessShellRole, useEffectiveWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { useCanOpenHref } from "@/components/ward-management/shell/ward-access";
import { movementHref } from "@/components/ward-management/shell/ward-facade";
import { activeTaskItems, inboxItemsForRole } from "@/components/ward-management/ward-act-now-items";
import { acceptedPullTaskRows } from "@/components/ward-management/ward-alerts-figures";
import { WARD_SHELL_ROLE } from "@/components/ward-management/ward-chrome-role";
import type { InboxItem } from "@/components/ward-management/ward-derivations";
import { useOptionalWardFlowSelect, useWardFlowClock } from "@/components/ward-management/ward-flow-provider";
import { WARD_ALERTS_HREF } from "@/components/ward-management/ward-nav";

/**
 * P36 (Josh, 5 Dec 2026, "The top Act now item"): where the welcome's "Show me my first job" goes.
 * The desk's most urgent red row (the one that has waited longest) opens its own page; with none, or
 * where this desk may not open that page, it opens Act now itself (Alerts).
 */
export function firstJobHref(items: readonly InboxItem[], canOpen: (href: string) => boolean): string {
  const urgent = items
    .filter((item) => item.tone === "danger")
    .sort((a, b) => (a.since ?? Number.POSITIVE_INFINITY) - (b.since ?? Number.POSITIVE_INFINITY));
  for (const item of urgent) {
    const target = item.href ?? (item.movementId ? movementHref(item.movementId) : undefined);
    if (target !== undefined && canOpen(target)) return target;
    // The oldest row is the first job: a page this desk cannot open sends it to Act now, not to the next row.
    break;
  }
  return WARD_ALERTS_HREF;
}

/** This desk's first job link, read from the same task list the bell and Alerts read. */
export function useFirstJobHref(): string {
  const shellRole = useAccessShellRole(WARD_SHELL_ROLE);
  const access = useEffectiveWardAccess();
  const canOpen = useCanOpenHref();
  const state = useOptionalWardFlowSelect(
    "movements",
    "units",
    "configuration",
    "inboxSnoozes",
    "leaveBeds",
    "homeServiceReturns",
    "admissions",
    "patients",
    "referrals",
    "supportNotifications",
    "plannedAdmissions",
    "broadcastAlerts",
  );
  // Outside a provider there is no state and the clock is never read (the memo returns Act now first).
  const now = useWardFlowClock(0);
  return useMemo(() => {
    if (!state) return WARD_ALERTS_HREF;
    const rows = activeTaskItems(
      { ...state, stuckHandoverMinutes: state.configuration.transportBookedTargetMinutes },
      now,
    );
    const pulls = acceptedReferralsAwaitingPull(state.referrals, state.units, state.movements).filter(
      (entry) => access.role !== "ward" || access.scope.kind !== "ward" || access.scope.unitIds.includes(entry.unitId),
    );
    const wardNames = state.units.map((unit) => unit.name);
    const mine = inboxItemsForRole([...rows, ...acceptedPullTaskRows(pulls, now)], shellRole, wardNames);
    return firstJobHref(mine, canOpen);
  }, [state, now, shellRole, access, canOpen]);
}
