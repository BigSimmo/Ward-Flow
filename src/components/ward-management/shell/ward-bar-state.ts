"use client";

import { ownWardIdsOf } from "@/components/ward-management/ward-own-reminders";
import { useEffect, useMemo, useRef } from "react";

import { taskItems } from "@/components/ward-management/ward-act-now-items";
import {
  acceptedPullTaskRows,
  isRunningAlert,
  alertsNowFigures,
} from "@/components/ward-management/ward-alerts-figures";
import { acceptedReferralsAwaitingPull } from "@/components/ward-management/referrals/accepted-awaiting-pull";
import {
  bedManagerCountsAlert,
  deskCanReadRow,
  deskCountsAlert,
  deskHasAlertsBell,
} from "@/components/ward-management/ward-alert-owners";
import {
  noticeIsForWardChrome,
  type NoticePlaces,
  type WardChromeRole,
} from "@/components/ward-management/ward-chrome-role";
import type { Instant } from "@/components/ward-management/ward-clock";
import { useOptionalWardFlowSelect, useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { partitionSnoozed } from "@/components/ward-management/ward-inbox-snooze";

import { useEffectiveWardAccess } from "./ward-access-store";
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
  const access = useEffectiveWardAccess();
  // REG-31 and BL-31: a ward desk's own reminders.
  const morningRollupConfirmations =
    useOptionalWardFlowSelect("morningRollupConfirmations")?.morningRollupConfirmations;
  const ownWardIds = ownWardIdsOf(access);
  const inboxOwnership = useOptionalWardFlowSelect("inboxOwnership")?.inboxOwnership;
  // Clinical sitting 26 Dec 2026, Q17 (REG-276): every desk's bell counts the alerts that desk owns, by
  // the one owner table (`ward-alert-owners.ts`), one for each person. It used to be the coordinator's
  // alone, so other desks read a false 0. The rest of the desk's alerts stay on its Alerts page, and the
  // drawer says how many. Only the coordinator is offered an acknowledge or snooze (STILL-06).
  const everyItem = useMemo(() => {
    if (!deskHasAlertsBell(shellRole)) return [];
    // Q260 review (#1296): a ward's acceptance with no bed pulled is a row here, as the badge counts it.
    const pullRows =
      shellRole === "coordinator"
        ? acceptedPullTaskRows(
            acceptedReferralsAwaitingPull(referrals, units, movements, { referrals, movements, admissions }),
            now,
            {
              patients,
              referrals,
              movements,
            },
          )
        : [];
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
        ownWardIds,
        morningRollupConfirmations,
      },
      now,
    );
    return [...rows, ...pullRows].filter((item) => deskCanReadRow(item, access.role));
  }, [
    access.role,
    dayZero,
    ownWardIds,
    morningRollupConfirmations,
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
  // D-562 item 5: a site bed manager's bell counts the bed problems at their own hospital, view only.
  const tasksItems = useMemo(
    () =>
      everyItem.filter(
        (item) =>
          !isRunningAlert(item) &&
          (deskCountsAlert(item, access, inboxOwnership) ||
            bedManagerCountsAlert({ movements, units, configuration, admissions, leaveBeds }, item, access)),
      ),
    [everyItem, access, inboxOwnership, movements, units, configuration, admissions, leaveBeds],
  );
  // Snoozed rows stay in the drawer's own Snoozed section and leave the badge until they return.
  const tasksActiveItems = useMemo(
    () => partitionSnoozed(tasksItems, inboxSnoozes, now).active,
    [tasksItems, inboxSnoozes, now],
  );
  // The badge is the drawer's rows: one for each person, no countdown that is not yet late.
  const tasksFigures = alertsNowFigures(tasksActiveItems, 0);
  const tasksActiveCount = tasksFigures.outstanding;
  // Item 85: the bell counts act now plus waiting; Home's Needs you is act now plus referrals. The bell's
  // hover title says its split so the two numbers are never read as one.
  // People with an open alert this desk can read that is another desk's to act on.
  const tasksElsewhereCount =
    alertsNowFigures(partitionSnoozed(everyItem, inboxSnoozes, now).active, 0).outstanding - tasksActiveCount;
  return { tasksItems, tasksActiveItems, tasksActiveCount, tasksElsewhereCount, tasksActNowCount: tasksFigures.actNow };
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
