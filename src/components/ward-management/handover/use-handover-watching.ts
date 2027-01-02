"use client";

import { useMemo } from "react";

import { activeTaskItems, type TaskSource } from "@/components/ward-management/ward-act-now-items";
import { useEffectiveWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { ownWardIdsOf } from "@/components/ward-management/ward-own-reminders";
import type { Instant } from "@/components/ward-management/ward-clock";
import { INBOX_CATEGORIES } from "@/components/ward-management/ward-inbox-reducer";
import { needsWatching, type WatchRow } from "./needs-watching";

/** Every record Alerts reads. Each is named here, so none can be left out of Handover by accident. */
type ActNowRecords = {
  [Key in keyof Required<Omit<TaskSource, "stuckHandoverMinutes" | "ownWardIds">>]: TaskSource[Key];
};

/**
 * Handover's Act now, read from the shared list Alerts and Tasks show (`ward-act-now-items.ts`).
 * Clinical sitting 26 Dec 2026, Q7: it is handed every record Alerts reads, so the two count alike.
 */
export function useHandoverActNow(records: ActNowRecords, now: Instant) {
  const { movements, units, configuration, inboxSnoozes, admissions, patients, referrals } = records;
  const { supportNotifications, plannedAdmissions, leaveBeds, broadcastAlerts, dayZero } = records;
  const { morningRollupConfirmations, homeServiceReturns } = records;
  // The nurse in charge's own rows are for the wards this desk runs, as on Alerts.
  const ownWardIds = ownWardIdsOf(useEffectiveWardAccess());
  const openAlerts = useMemo(
    () =>
      activeTaskItems(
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
          leaveBeds,
          broadcastAlerts,
          stuckHandoverMinutes: configuration.transportBookedTargetMinutes,
          dayZero,
          morningRollupConfirmations,
          homeServiceReturns,
          ownWardIds,
        },
        now,
      ),
    [
      movements,
      units,
      configuration,
      inboxSnoozes,
      admissions,
      patients,
      referrals,
      supportNotifications,
      plannedAdmissions,
      leaveBeds,
      broadcastAlerts,
      dayZero,
      morningRollupConfirmations,
      homeServiceReturns,
      ownWardIds,
      now,
    ],
  );
  const actNowItems = useMemo(() => openAlerts.filter((item) => item.tone === "danger"), [openAlerts]);
  const actNowMovementIds = useMemo(() => new Set(actNowItems.map((item) => item.movementId)), [actNowItems]);
  // L11-6: the people Home lists as "No eligible bed" (amber since the clinical sitting of 26 Dec 2026),
  // so Handover never tells the next shift to ask a ward.
  const noEligibleMovementIds = useMemo(
    () =>
      new Set(
        openAlerts
          .filter((item) => item.id.startsWith(INBOX_CATEGORIES.no_eligible_bed.idPrefix))
          .map((item) => item.movementId),
      ),
    [openAlerts],
  );
  return { actNowItems, actNowMovementIds, noEligibleMovementIds };
}

type WatchingSource = Omit<Parameters<typeof needsWatching>[0], "stays"> & {
  /** False for an ED or team handover, which covers no ward's stays. */
  coversWards: boolean;
  wards: readonly { id: string }[];
  admissions: Parameters<typeof needsWatching>[0]["stays"];
};

/**
 * Clinical sitting 26 Dec 2026, Q7: everyone who needs watching, from every recorded stay in these
 * wards as well as the open journeys.
 */
export function useHandoverWatching(source: WatchingSource): WatchRow[] {
  const { coversWards, wards, admissions, rows, units, leaveBeds, movements } = source;
  const { patients, referrals, plannedAdmissions, bedReleases, now, dayZero, thresholds } = source;
  return useMemo(
    () =>
      needsWatching({
        stays: coversWards ? admissions.filter((stay) => wards.some((ward) => ward.id === stay.unitId)) : [],
        rows,
        units,
        leaveBeds,
        movements,
        patients,
        referrals,
        plannedAdmissions,
        bedReleases,
        now,
        dayZero,
        thresholds,
      }),
    [
      coversWards,
      admissions,
      wards,
      rows,
      units,
      leaveBeds,
      movements,
      patients,
      referrals,
      plannedAdmissions,
      bedReleases,
      now,
      dayZero,
      thresholds,
    ],
  );
}

/** The sign-off's open names: the Act now rows, then anyone else in red under Needs watching. */
export function openActNowNames(
  actRows: readonly { id: string; name: string; personId?: string }[],
  watching: readonly WatchRow[],
): string[] {
  const listed = (person: WatchRow) =>
    actRows.some((row) => row.id === person.movementId || (row.personId && row.personId === person.personId));
  return [
    ...actRows.map((row) => row.name),
    ...watching
      .filter((person) => person.reasons.some((reason) => reason.tone === "danger") && !listed(person))
      .map((person) => person.name),
  ];
}
