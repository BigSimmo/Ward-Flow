"use client";

import { useEffect, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";

import { WARD_SHELL_ROLE, wardTasksAreActionableForRole } from "@/components/ward-management/ward-chrome-role";
import { useAccessShellRole, useEffectiveWardAccess } from "./ward-access-store";
import { acceptedPullTaskRows } from "@/components/ward-management/ward-alerts-figures";
import { acceptedReferralsAwaitingPull } from "@/components/ward-management/referrals/accepted-awaiting-pull";
import { useCanOpenHref } from "./ward-access";
import { movementHref, unitHref } from "./ward-facade";
import { alertsToShow, deskSeesStaffRequests, extraAlertAllowed, useAlertPreferences } from "./ward-alert-preferences";
import { openStaffRequests, staffRequestReasonText } from "@/components/ward-management/staffing/staff-requests";

import { activeTaskItems } from "@/components/ward-management/ward-act-now-items";
import { minuteOfDay } from "@/components/ward-management/ward-clock";
import type { InboxItem } from "@/components/ward-management/ward-derivations";
import { useWardFlowClock, useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { navigateWithDirtyGuard } from "@/components/ward-management/use-dirty-state-guard";
import { WARD_ALERTS_HREF } from "@/components/ward-management/ward-nav";

import {
  notificationSupport,
  setActNowAppBadge,
  showActNowNotification,
  useActNowNotificationPreference,
} from "./ward-act-now-notifications";

/** Desks other than the coordinator whose own red rows are notified in an open tab (L17-4). */
const NOTIFIER_DESKS: ReadonlySet<string> = new Set(["ward", "ed", "bed_manager"]);

/**
 * Sends a browser notification when a new act-now (red) alert appears in this tab, including an
 * overdue decision target. Renders nothing. The first reading is taken as the baseline, so opening
 * the app or turning the setting on never floods the screen with alerts that were already there.
 * Snoozed rows are off the active list; one that returns after its snooze counts as new. Also keeps
 * the installed app's icon badge at the act-now count, where the browser supports it.
 */
export function WardActNowNotifier() {
  const router = useRouter();
  // Same gate as the Tasks drawer (shell/ward-bar.tsx): the signed-in person's list, on every page.
  const shellRole = useAccessShellRole(WARD_SHELL_ROLE);
  // L17-4 (approved 1 Dec 2026): the ward, ED and bed manager desks hear their own red rows here too,
  // the ones their Alerts screen lists. The bell's gate (`ward-bar-state.ts`) is unchanged.
  const actionable = wardTasksAreActionableForRole(shellRole) || NOTIFIER_DESKS.has(shellRole);
  const access = useEffectiveWardAccess();
  const ownPullUnitIds = useMemo(
    () => (access.role === "ward" && access.scope.kind === "ward" ? access.scope.unitIds : undefined),
    [access],
  );
  // Item 20 (9 Nov 2026): this desk's choices on this device, and where a tap on one alert goes.
  const [preferences] = useAlertPreferences(shellRole);
  const {
    dueSoon: wantsDueSoon,
    quiet: { on: quietOn, start: quietStart, end: quietEnd },
  } = preferences;
  const canOpen = useCanOpenHref();
  const {
    movements,
    units,
    configuration,
    inboxSnoozes,
    sessionAdopted,
    worldGeneration,
    leaveBeds,
    admissions,
    patients,
    referrals,
    supportNotifications,
    plannedAdmissions,
    broadcastAlerts,
    staffRequests,
  } = useWardFlowSelect(
    "movements",
    "units",
    "configuration",
    "inboxSnoozes",
    "sessionAdopted",
    "worldGeneration",
    "leaveBeds",
    "admissions",
    "patients",
    "referrals",
    "supportNotifications",
    "plannedAdmissions",
    "broadcastAlerts",
    "staffRequests",
  );
  const now = useWardFlowClock();
  const [enabled] = useActNowNotificationPreference();
  // The baseline belongs to one adopted world: the seed shown before a saved session is restored,
  // or a world that was reset, must not make every restored alert look new.
  const previous = useRef<{ generation: number; ids: Set<string> } | null>(null);

  const active = useMemo(() => {
    if (!actionable) return [];
    // Audit A3-1: with the stays and leave beds, so an absence on an order is pushed too. The bar's
    // task source exactly, so this reuses the bar's list rather than building another on every page
    // load (F-11); the extra records add only warning rows, which the act-now filter drops.
    // L17-1: a ward's acceptance with no bed pulled is red on Alerts, so it is notified and counted
    // on the icon too: every one for the coordinator, the ward's own for a ward desk (D-197 item 7).
    const toPull =
      shellRole === "coordinator"
        ? acceptedReferralsAwaitingPull(referrals, units, movements)
        : ownPullUnitIds === undefined
          ? []
          : acceptedReferralsAwaitingPull(referrals, units, movements).filter((entry) =>
              ownPullUnitIds.includes(entry.unitId),
            );
    const rows = activeTaskItems(
      {
        movements,
        units,
        configuration,
        inboxSnoozes,
        leaveBeds,
        admissions,
        patients,
        referrals,
        supportNotifications,
        plannedAdmissions,
        broadcastAlerts,
        stuckHandoverMinutes: configuration.transportBookedTargetMinutes,
      },
      now,
    );
    return [...rows, ...acceptedPullTaskRows(toPull, now)];
  }, [
    actionable,
    shellRole,
    ownPullUnitIds,
    movements,
    units,
    configuration,
    inboxSnoozes,
    leaveBeds,
    admissions,
    patients,
    referrals,
    supportNotifications,
    plannedAdmissions,
    broadcastAlerts,
    now,
  ]);
  const actNow = useMemo(() => active.filter((item) => item.tone === "danger"), [active]);

  useEffect(() => {
    if (!sessionAdopted) {
      previous.current = null;
      return;
    }
    const prior = previous.current;
    const ids = new Set(active.map((item) => item.id));
    previous.current = { generation: worldGeneration, ids };
    if (prior === null || prior.generation !== worldGeneration || !enabled) return;
    const fresh = active.filter((item) => !prior.ids.has(item.id));
    const quiet = { on: quietOn, start: quietStart, end: quietEnd };
    const shown = alertsToShow(fresh, { dueSoon: wantsDueSoon, staffRequests: false, quiet }, minuteOfDay(now));
    // Quiet hours hold due-soon alerts rather than drop them: left unseen, they come through after.
    if (shown.held > 0) for (const item of fresh) if (item.tone === "warning") ids.delete(item.id);
    // One tap opens the one alert's own page where this desk may open it; a batch opens Alerts.
    const open = (only: InboxItem | undefined) => {
      const target = only?.href ?? (only?.movementId ? movementHref(only.movementId) : undefined);
      const href = target !== undefined && canOpen(target) ? target : WARD_ALERTS_HREF;
      navigateWithDirtyGuard(() => router.push(href));
    };
    showActNowNotification(shown.actNow, open, "act-now");
    showActNowNotification(shown.dueSoon, open, "due-soon");
  }, [
    active,
    enabled,
    router,
    sessionAdopted,
    worldGeneration,
    wantsDueSoon,
    quietOn,
    quietStart,
    quietEnd,
    canOpen,
    now,
  ]);

  // Item 20 (9 Nov 2026): a new staff request from a ward, for desks that chose it. Quiet hours hold it.
  const wantsStaff = preferences.staffRequests && deskSeesStaffRequests(shellRole);
  const openStaff = useMemo(() => openStaffRequests({ staffRequests }, now), [staffRequests, now]);
  const staffSeen = useRef<{ generation: number; ids: Set<string> } | null>(null);
  useEffect(() => {
    if (!sessionAdopted) {
      staffSeen.current = null;
      return;
    }
    const prior = staffSeen.current;
    const ids = new Set(openStaff.map((record) => record.id));
    staffSeen.current = { generation: worldGeneration, ids };
    if (prior === null || prior.generation !== worldGeneration || !enabled || !wantsStaff) return;
    const fresh = openStaff.filter((record) => !prior.ids.has(record.id));
    if (
      !extraAlertAllowed(minuteOfDay(now), {
        dueSoon: false,
        staffRequests: true,
        quiet: { on: quietOn, start: quietStart, end: quietEnd },
      })
    ) {
      // Held, not dropped: still unseen when quiet hours end.
      for (const record of fresh) ids.delete(record.id);
      return;
    }
    const wards = [...new Set(fresh.map((record) => record.unitId))];
    const [only] = fresh;
    if (!only || notificationSupport() !== "granted") return;
    try {
      // Ward, chosen reasons and count only: never a patient. Tap opens the ward.
      const ward = units.find((unit) => unit.id === only.unitId)?.name ?? "A ward";
      const body =
        wards.length === 1
          ? `${ward} asked for more staff: ${staffRequestReasonText(only)}`
          : `${wards.length} wards asked for more staff`;
      const notification = new window.Notification("BedChart: staff requested", {
        body: `${body}. Synthetic demo data.`,
        tag: "ward-flow-staff",
      });
      notification.onclick = () => {
        window.focus();
        const href = wards.length === 1 ? unitHref(only.unitId) : WARD_ALERTS_HREF;
        navigateWithDirtyGuard(() => router.push(canOpen(href) ? href : WARD_ALERTS_HREF));
        notification.close();
      };
    } catch {
      // No notification here; the request still shows on the ward and Capacity.
    }
  }, [
    openStaff,
    enabled,
    wantsStaff,
    sessionAdopted,
    worldGeneration,
    quietOn,
    quietStart,
    quietEnd,
    now,
    units,
    router,
    canOpen,
  ]);

  // PWA plan item 8: the same act-now count on the Home Screen icon. A count only, never names.
  const actNowCount = actNow.length;
  useEffect(() => {
    if (sessionAdopted) setActNowAppBadge(actNowCount);
  }, [actNowCount, sessionAdopted]);

  return null;
}
