"use client";

import { useEffect, useMemo, useRef } from "react";

import { taskItems } from "@/components/ward-management/ward-act-now-items";
import { acceptedPullTaskRows, alertsNowFigures } from "@/components/ward-management/ward-alerts-figures";
import { acceptedReferralsAwaitingPull } from "@/components/ward-management/referrals/accepted-awaiting-pull";
import {
  noticeIsForWardChrome,
  type NoticePlaces,
  wardTasksAreActionableForRole,
  type WardChromeRole,
} from "@/components/ward-management/ward-chrome-role";
import type { Instant } from "@/components/ward-management/ward-clock";
import { useOptionalWardFlowSelect, useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { partitionSnoozed } from "@/components/ward-management/ward-inbox-snooze";

import { isPendingNavigation } from "./ward-bar-model";

/*
 * The bar's state that draws nothing: the Activity drawer's feed, notices and filters, the Tasks
 * list, and the pending-navigation flag. Moved out of `ward-bar.tsx` (H-0906, 27 Oct 2026) so that
 * file is the bar's layout and drawer wiring. Each hook body is the bar's own code, unchanged.
 */

type WardBarData = ReturnType<
  typeof useWardFlowSelect<
    | "movements"
    | "patients"
    | "units"
    | "admissions"
    | "referrals"
    | "rejections"
    | "bedReleases"
    | "leaveBeds"
    | "refreshRequests"
    | "staffRequests"
    | "notices"
    | "dispatch"
    | "plannedAdmissions"
    | "broadcastAlerts"
    | "inboxSnoozes"
    | "configuration"
    | "supportNotifications"
  >
>;

/** The Tasks list (the Alerts queue for the bed coordinator), and its unsnoozed rows for the badge. */
export function useWardBarTasks({
  shellRole,
  now,
  movements,
  units,
  configuration,
  inboxSnoozes,
  admissions,
  patients,
  referrals,
  supportNotifications,
  plannedAdmissions,
  broadcastAlerts,
  leaveBeds,
}: Pick<
  WardBarData,
  | "movements"
  | "units"
  | "configuration"
  | "inboxSnoozes"
  | "admissions"
  | "patients"
  | "referrals"
  | "supportNotifications"
  | "plannedAdmissions"
  | "broadcastAlerts"
  | "leaveBeds"
> & { shellRole: WardChromeRole; now: Instant }) {
  const dayZero = useOptionalWardFlowSelect("dayZero")?.dayZero;
  const homeServiceReturns = useOptionalWardFlowSelect("homeServiceReturns")?.homeServiceReturns;
  // ⚠️ Audit finding STILL-06 (ward-flow-task-ledger.md §6.3 item 5, 2026-09-16): `buildActionInbox` returns the WHOLE network's
  // outstanding work, and `ACKNOWLEDGE_INBOX_ITEM`/`COMPLETE_INBOX_ITEM`/`REOPEN_INBOX_ITEM` are all
  // `EVENT_ROLE`-gated to `"coordinator"` alone (`ward-flow-events.ts`). `WardTasksDrawer` trusts its
  // caller and does not re-check role before dispatching (its own doc comment says so), so this is
  // the one place that must gate — `wardTasksAreActionableForRole` exists in `ward-chrome-role.ts`
  // for exactly this call. A ward/ED/officer route gets an empty inbox: zero badge, and the drawer's
  // own "No outstanding work right now." empty state, never a network list with every action refused.
  // Device audit item 6 (11 Oct 2026): Tasks is the signed-in person's count on every page, so it
  // is gated on `shellRole`, not the route — it no longer drops to 0 on ED, team and officer pages.
  // L1 (site review, 12 Oct 2026): the one task list (`taskItems`, `ward-act-now-items.ts`) that
  // Alerts and Home Exceptions read too, so the badge and those lists cannot disagree.
  // The quick look is the Alerts list for the bed coordinator, so it words a stuck handover as the
  // Alerts screen does (same rows, tones and counts either way).
  const tasksItems = useMemo(() => {
    if (!wardTasksAreActionableForRole(shellRole)) return [];
    // Q260 review (#1296): a ward's acceptance with no bed pulled is a row here, as the badge counts it.
    const pullRows = acceptedPullTaskRows(acceptedReferralsAwaitingPull(referrals, units, movements), now);
    const rows = taskItems(
      {
        movements,
        units,
        configuration,
        inboxSnoozes,
        admissions,
        patients,
        referrals,
        supportNotifications,
        plannedAdmissions,
        broadcastAlerts,
        leaveBeds,
        homeServiceReturns,
        stuckHandoverMinutes: configuration.transportBookedTargetMinutes,
        dayZero,
      },
      now,
    );
    return [...rows, ...pullRows];
  }, [
    dayZero,
    movements,
    now,
    units,
    shellRole,
    plannedAdmissions,
    broadcastAlerts,
    admissions,
    patients,
    referrals,
    supportNotifications,
    configuration,
    inboxSnoozes,
    leaveBeds,
    homeServiceReturns,
  ]);
  // Snoozed rows stay in the drawer's own Snoozed section and leave the badge until they return.
  const tasksActiveItems = useMemo(
    () => partitionSnoozed(tasksItems, inboxSnoozes, now).active,
    [tasksItems, inboxSnoozes, now],
  );
  // Q260 (pre-launch review T1, 2 Nov 2026): the bell and the Tasks dock show the Alerts heading's
  // figure, act now plus waiting. The accepted-referral rows are in the list above, so a running
  // countdown (not yet late) is the only row it leaves out, as the drawer's header does.
  const tasksFigures = alertsNowFigures(tasksActiveItems, 0);
  const tasksActiveCount = tasksFigures.outstanding;
  // Item 85: the bell counts act now plus waiting; Home's Needs you is act now plus referrals. The bell's
  // hover title says its split so the two numbers are never read as one.
  return { tasksItems, tasksActiveItems, tasksActiveCount, tasksActNowCount: tasksFigures.actNow };
}

/**
 * The Activity button's unread dot and the phone dock's count: this desk's notices. Since Q99
 * (1 Nov 2026) the bar opens Home's Activity panel (`coordinator/activity-panel.tsx`, loaded on
 * demand), which reads its own feed, changes and notices, so the bar keeps only this count.
 */
export function useWardBarNotices({
  role,
  noticePlaces,
  now,
  notices,
}: Pick<WardBarData, "notices"> & { role: WardChromeRole; noticePlaces: NoticePlaces; now: Instant }) {
  const scopedNotices = useMemo(
    () => notices.filter((notice) => noticeIsForWardChrome(notice, role, noticePlaces, now)),
    [notices, now, noticePlaces, role],
  );
  // Item 48, Q2 (owner answer 48, 2026-09-17): "counts show unread only".
  const unreadNoticeCount = useMemo(
    () => scopedNotices.filter((notice) => notice.readAt === undefined).length,
    [scopedNotices],
  );
  return { scopedNotices, unreadNoticeCount };
}

/**
 * True from a chrome link click until its page arrives, so a drawer close in between does not step
 * back through history.
 */
export function useNavigationPendingRef(pathname: string) {
  // A link was followed from inside the chrome and its page has not arrived yet. While that is
  // true, closing a drawer must not step back through history: the drawer's own history entry is
  // still the current one until the new page commits, so history.back() would cancel the page the
  // person just chose (seen on slow loads, 26 Sept 2026). Cleared whenever the pathname changes.
  const navigationPendingRef = useRef(false);
  useEffect(() => {
    navigationPendingRef.current = false;
  }, [pathname]);
  useEffect(() => {
    if (typeof document === "undefined") return undefined;
    const onClick = (event: MouseEvent) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!(anchor instanceof HTMLAnchorElement) || anchor.target === "_blank") return;
      if (isPendingNavigation(anchor.href, window.location.href)) navigationPendingRef.current = true;
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);
  return navigationPendingRef;
}
