"use client";

import { ownWardIdsOf } from "@/components/ward-management/ward-own-reminders";
import { fieldsMatchEveryWord } from "@/components/ward-management/search/search-text";
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";

import { taskItems } from "@/components/ward-management/ward-act-now-items";
import {
  acceptedPullTaskRows,
  alertGroupOfId,
  alertsNowFigures,
} from "@/components/ward-management/ward-alerts-figures";
import { acceptedReferralsAwaitingPull } from "@/components/ward-management/referrals/accepted-awaiting-pull";
import { deskCanReadRow, deskCountsAlert, deskHasAlertsBell } from "@/components/ward-management/ward-alert-owners";
import { noticeIsForWardChrome, type WardChromeRole } from "@/components/ward-management/ward-chrome-role";
import type { Instant } from "@/components/ward-management/ward-clock";
import {
  useDueSoonThresholds,
  useOptionalWardFlowSelect,
  useWardFlowSelect,
  useWardNetwork,
} from "@/components/ward-management/ward-flow-provider";
import { partitionSnoozed } from "@/components/ward-management/ward-inbox-snooze";
import { resolveWardScreenTitle } from "@/components/ward-management/ward-nav";
import { withUmrnInPlaceOfMovementIds } from "@/components/ward-management/ward-patient-resolver";

import { useEffectiveWardAccess } from "./ward-access-store";
import { deriveCommandActivity } from "./ward-command-activity";
import { useActivityFromAudit } from "./ward-desk-audit";
import {
  activityChangeCategory,
  isPendingNavigation,
  type ActivityCategoryFilter,
  type ActivityPart,
} from "./ward-bar-model";
import type { WardActivityContent } from "./ward-shell-types";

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
        ? acceptedPullTaskRows(acceptedReferralsAwaitingPull(referrals, units, movements), now, {
            patients,
            referrals,
            movements,
          })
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
  ]);
  const tasksItems = useMemo(
    () =>
      everyItem.filter(
        (item) => alertGroupOfId(item.id) !== "running" && deskCountsAlert(item, access, inboxOwnership),
      ),
    [everyItem, access, inboxOwnership],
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
  placeId,
  now,
  notices,
}: Pick<WardBarData, "notices"> & { role: WardChromeRole; placeId: string | undefined; now: Instant }) {
  const scopedNotices = useMemo(
    () => notices.filter((notice) => noticeIsForWardChrome(notice, role, placeId, now)),
    [notices, now, placeId, role],
  );
  // Item 48, Q2 (owner answer 48, 2026-09-17): "counts show unread only".
  const unreadNoticeCount = useMemo(
    () => scopedNotices.filter((notice) => notice.readAt === undefined).length,
    [scopedNotices],
  );
  return { scopedNotices, unreadNoticeCount };
}

/**
 * The old Activity drawer: the page's tally (or Command's derived feed), its notices and its
 * filters. The app bar no longer uses it (Q99); the mock-up viewer's preview bars still do.
 */
export function useWardBarActivity({
  activity,
  pathname,
  role,
  placeId,
  now,
  movements,
  patients,
  units,
  referrals,
  rejections,
  bedReleases,
  admissions,
  leaveBeds,
  refreshRequests,
  staffRequests,
  notices,
  dispatch,
}: Pick<
  WardBarData,
  | "movements"
  | "patients"
  | "units"
  | "referrals"
  | "rejections"
  | "bedReleases"
  | "admissions"
  | "leaveBeds"
  | "refreshRequests"
  | "staffRequests"
  | "notices"
  | "dispatch"
> & {
  activity: WardActivityContent | undefined;
  pathname: string;
  role: WardChromeRole;
  placeId: string | undefined;
  now: Instant;
}) {
  const network = useWardNetwork();
  const thresholds = useDueSoonThresholds();
  const [activityQuery, setActivityQuery] = useState("");
  const deferredActivityQuery = useDeferredValue(activityQuery);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [activityPart, setActivityPart] = useState<ActivityPart>("activity");
  const [activityCategoryFilter, setActivityCategoryFilter] = useState<ActivityCategoryFilter>("all");
  const derivedActivity = useMemo(
    () =>
      deriveCommandActivity({
        movements,
        patients,
        units,
        referrals,
        rejections,
        bedReleases,
        admissions,
        leaveBeds,
        refreshRequests,
        staffRequests,
        now,
        sites: network.sites,
        thresholds,
      }),
    [
      movements,
      patients,
      units,
      referrals,
      rejections,
      bedReleases,
      admissions,
      leaveBeds,
      refreshRequests,
      staffRequests,
      now,
      thresholds,
      network,
    ],
  );
  // P056: the feed's events come from the server audit once read (`ward-desk-audit.ts`).
  const commandActivity = useActivityFromAudit(derivedActivity, now);
  const usesDerivedActivity = activity === undefined;
  const currentScreenTitle = useMemo(() => resolveWardScreenTitle(pathname, units), [pathname, units]);
  const defaultActivity = useMemo(
    (): WardActivityContent => ({
      ...commandActivity.content,
      pageTitle: currentScreenTitle,
    }),
    [commandActivity.content, currentScreenTitle],
  );
  const shownActivity = activity ?? defaultActivity;
  const lastActivityAt = usesDerivedActivity ? commandActivity.lastEventAt : undefined;
  const activityCategoryCounts = useMemo(() => {
    const counts: Record<ActivityCategoryFilter, number> = {
      all: 0,
      escalation: 0,
      decline: 0,
      referral: 0,
      transfer: 0,
    };
    for (const change of shownActivity?.changes ?? []) {
      counts.all += 1;
      const category = activityChangeCategory(change);
      if (category !== "other") counts[category] += 1;
    }
    return counts;
  }, [shownActivity?.changes]);
  const filteredActivityChanges = useMemo(() => {
    const changes = shownActivity?.changes ?? [];
    const query = deferredActivityQuery.trim().toLowerCase();
    return changes.filter(
      (change) =>
        (activityCategoryFilter === "all" || activityChangeCategory(change) === activityCategoryFilter) &&
        (query === "" || fieldsMatchEveryWord(query, [change.text, change.time])),
    );
  }, [shownActivity?.changes, activityCategoryFilter, deferredActivityQuery]);
  const scopedNotices = useMemo(
    () =>
      notices
        .filter((notice) => noticeIsForWardChrome(notice, role, placeId, now))
        .sort((left, right) => right.raisedAt - left.raisedAt),
    [notices, now, placeId, role],
  );
  // D-39: a notice names the patient by UMRN, never by the WF journey number it was raised on.
  const umrnLookup = useMemo(() => ({ patients, referrals, movements }), [patients, referrals, movements]);
  const noticeText = (sentence: string) => withUmrnInPlaceOfMovementIds(sentence, umrnLookup);
  const visibleNotices = scopedNotices.filter(
    (notice) =>
      (!unreadOnly || notice.readAt === undefined) &&
      (deferredActivityQuery.trim() === "" ||
        fieldsMatchEveryWord(deferredActivityQuery, [noticeText(notice.sentence)])),
  );
  // Item 48, Q2 (owner answer 48, 2026-09-17): "counts show unread only" — `scopedNotices` itself
  // still carries every notice this chrome may see, read or not (read notices stay in the list),
  // so the unread tally is a separate derived count rather than a second filtered array.
  const unreadNoticeCount = useMemo(
    () => scopedNotices.filter((notice) => notice.readAt === undefined).length,
    [scopedNotices],
  );

  // Item 48, Q2: the only dispatcher of `MARK_NOTICE_READ` (`ward-flow-events.ts`). `role` here is
  // `WardChromeRole`, a subset of `WardFlowRole` by construction, so it is passed straight through
  // — the reducer's own addressee check is what actually gates the write, exactly as
  // `noticeIsMarkableByChrome`'s own doc comment says a UI-side check never needs to duplicate.
  const markNoticeRead = useCallback(
    (noticeId: string) => {
      dispatch({ type: "MARK_NOTICE_READ", role, now, noticeId, actingPlaceId: placeId });
    },
    [dispatch, now, placeId, role],
  );
  return {
    activityQuery,
    setActivityQuery,
    unreadOnly,
    setUnreadOnly,
    activityPart,
    setActivityPart,
    activityCategoryFilter,
    setActivityCategoryFilter,
    commandActivity,
    usesDerivedActivity,
    shownActivity,
    lastActivityAt,
    activityCategoryCounts,
    filteredActivityChanges,
    scopedNotices,
    noticeText,
    visibleNotices,
    unreadNoticeCount,
    markNoticeRead,
  };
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
