"use client";

import { useCallback, useEffect, useRef } from "react";

import {
  useDueSoonThresholds,
  useWardFlowClock,
  useWardFlowSelect,
} from "@/components/ward-management/ward-flow-provider";
import { useWardFeatureFlag } from "@/components/ward-management/shell/ward-feature-flag-store";
import type { Unit } from "@/components/ward-management/ward-model";
import { wardBedListRows } from "@/components/ward-management/ward/ward-bed-list-rows";
import type { Instant } from "@/components/ward-management/ward-clock";
import { usePatientOf } from "@/components/ward-management/ward-patient-name";
import { patientIdentityLine } from "@/components/ward-management/ward-patient-resolver";
import { useOnlineStatus } from "@/components/ward-management/use-online-status";
import { useWardSharedReceivedAt } from "@/components/ward-management/ward-shared-freshness";
import { currentWardExportRevision } from "@/components/ward-management/ward-export-log";

import { downtimePack, lastDowntimeSyncAt, noteDowntimeSync, rememberDowntimePack } from "./downtime-pack";
import { useDowntimePackAccess } from "./downtime-pack-context";
import { useOwnUnits } from "./use-own-units";

/**
 * Takes a downtime pack of the desk's current scope and remembers it in this tab's memory (D-18).
 * Shared by the downtime screen ("New snapshot", first opening) and the shell's hourly and shift
 * change schedule, so both build the same pack from the same records. Offline, the pack is marked
 * "taken offline" with the last sync time, and never replaces one taken online (owner, 22 Oct 2026).
 */
export function useTakeDowntimePack(): (options?: { shiftChangeAt?: Instant | null }) => void {
  const now = useWardFlowClock();
  const {
    units,
    admissions,
    bedReleases,
    leaveBeds,
    movements,
    referrals,
    worldGeneration,
    shared,
    resolvePatientIdentity,
    wardReferralInbox,
    patients,
    plannedAdmissions,
    dayZero,
  } = useWardFlowSelect(
    "units",
    "admissions",
    "bedReleases",
    "leaveBeds",
    "movements",
    "referrals",
    "worldGeneration",
    "shared",
    "resolvePatientIdentity",
    "wardReferralInbox",
    "patients",
    "plannedAdmissions",
    "dayZero",
  );
  // D-330 item 7: the bed-by-bed list reads the ward screen's own roster inputs.
  const thresholds = useDueSoonThresholds();
  const criteriaLedOn = useWardFeatureFlag("top25-criteria-led-discharge");
  // Beds of the desk's own wards only (issue #628): another ward's stays are not in this desk's
  // records. Every ward still names a destination.
  const bedUnits = useOwnUnits(units);
  const patientOf = usePatientOf();
  const { owner, ready } = useDowntimePackAccess();
  const online = useOnlineStatus();
  const canTake = !shared?.enabled || shared.status === "ready";
  // Audit F-05: in shared mode "last sync" is the last successful workspace read, not every clock
  // tick while the browser says online. A dropped server with the browser still online, or a read
  // that has not come back yet, leaves it where it was. Without a shared workspace there is no
  // server to sync with, so the local board is in sync whenever the browser is online, as before.
  // The provider gives the read time in its own context (it moves on every poll); a hand-built test
  // context may still set it on `shared`.
  const freshness = useWardSharedReceivedAt();
  const receivedAt = shared?.enabled ? (freshness ?? shared.receivedAt ?? 0) : null;
  const notedRead = useRef<string | null>(null);
  useEffect(() => {
    if (!online || !canTake) return;
    if (receivedAt === null) {
      noteDowntimeSync(now, worldGeneration);
      return;
    }
    const read = `${receivedAt}:${worldGeneration}`;
    if (receivedAt > 0 && notedRead.current !== read) {
      notedRead.current = read;
      // `now` advances between reads. Recover the minute of receipt so remounting this hook
      // cannot stamp a cached answer with the current minute.
      const elapsed = Math.max(0, Math.floor((Date.now() - receivedAt) / 60_000));
      noteDowntimeSync(now - elapsed, worldGeneration);
    }
  }, [online, canTake, now, worldGeneration, receivedAt]);
  return useCallback(
    (options?: { shiftChangeAt?: Instant | null }): void => {
      if (!ready || !canTake) return;
      const pack = downtimePack({
        units,
        bedUnits,
        admissions,
        bedReleases,
        leaveBeds,
        movements,
        referrals,
        now,
        // Surname first (D-83): "Family, Given · UMRN", the one identity line (bug list row 17).
        identify: (subject) => patientIdentityLine(patientOf(subject)),
        // D-330 item 7: who is in each of the desk's own beds, as the ward's printed bed list shows.
        bedList: (unit: Unit) =>
          wardBedListRows({
            unit,
            admissions,
            bedReleases,
            leaveBeds,
            movements,
            resolvePatientIdentity,
            now,
            thresholds,
            criteriaLedOn,
            patients,
            plannedAdmissions,
            dayZero,
            wardReferralInbox,
          }),
      });
      if (!online) pack.offline = { lastSyncAt: lastDowntimeSyncAt(worldGeneration, now) };
      const revision = currentWardExportRevision();
      if (revision !== null) pack.revision = revision;
      const shiftChangeAt = options?.shiftChangeAt;
      rememberDowntimePack(
        typeof shiftChangeAt === "number" ? { ...pack, shiftChangeAt } : pack,
        worldGeneration,
        owner,
      );
    },
    [
      units,
      bedUnits,
      admissions,
      bedReleases,
      leaveBeds,
      movements,
      referrals,
      now,
      patientOf,
      resolvePatientIdentity,
      thresholds,
      criteriaLedOn,
      patients,
      plannedAdmissions,
      dayZero,
      wardReferralInbox,
      worldGeneration,
      owner,
      ready,
      online,
      canTake,
    ],
  );
}
