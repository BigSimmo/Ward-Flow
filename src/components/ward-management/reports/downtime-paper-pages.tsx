"use client";

import { useMemo } from "react";

import {
  KEY_LINE_IDS,
  buildOnCallDirectory,
  hhmm24,
  keyLineLabel,
  type DirectoryEntry,
} from "@/components/ward-management/on-call/on-call-directory";
import { useWardNetwork } from "@/components/ward-management/ward-flow-provider";
import { edById } from "@/components/ward-management/ward-sites";
import { useEffectiveWardAccess } from "@/components/ward-management/shell/ward-access-store";
import type { Site } from "@/components/ward-management/ward-model";
import { tableClasses } from "@/components/wf";

import styles from "./reports.module.css";
import paper from "./downtime-paper-pages.module.css";

/** Hospital lines a desk rings; a desk covering many hospitals prints the first two only. */
const SITE_KINDS: readonly DirectoryEntry["kind"][] = [
  "switchboard",
  "epic",
  "edLiaison",
  "registrar",
  "consultant",
  "afterHours",
];
const MANY_SITES = 3;
const CHANGE_LINES = 16;

export type DowntimePhoneLine = { id: string; who: string; place: string; numbers: string };

function numbersOf(entry: DirectoryEntry): string {
  return entry.lines
    .filter((line) => line.number !== null)
    .map(
      (line) =>
        `${line.number} (${line.window ? `${hhmm24(line.window[0])} to ${hhmm24(line.window[1])}` : "24 hours"})`,
    )
    .join(", ");
}

/**
 * R2-50-08 (clinical sitting 26 Dec 2026, Q7): the numbers a desk needs when the system is down, from
 * the On-call directory: its own wards and hospitals first, then the bed desks. A line with no
 * number recorded says so.
 */
export function downtimePhoneLines(
  unitIds: readonly string[],
  edSiteCode: string | undefined,
  sites?: readonly Site[],
): DowntimePhoneLine[] {
  const entries = buildOnCallDirectory(sites);
  const wards = unitIds.flatMap((id) => entries.find((entry) => entry.id === `${id}-nic`) ?? []);
  const codes = new Set([...wards.map((entry) => entry.siteCode), edSiteCode].filter(Boolean));
  const kinds = codes.size > MANY_SITES ? SITE_KINDS.slice(0, 2) : SITE_KINDS;
  const hospital = entries.filter(
    (entry) => entry.section === "hospitals" && codes.has(entry.siteCode) && kinds.includes(entry.kind),
  );
  const key = KEY_LINE_IDS.flatMap((id) => entries.find((entry) => entry.id === id) ?? []);
  const line = (entry: DirectoryEntry, who: string): DowntimePhoneLine => ({
    id: entry.id,
    who,
    place: entry.groupTitle,
    numbers: numbersOf(entry) || "Not recorded",
  });
  return [
    ...wards.map((entry) => line(entry, `${entry.name}, nurse in charge`)),
    ...hospital.map((entry) => line(entry, entry.name)),
    ...key.map((entry) => line(entry, keyLineLabel(entry))),
  ];
}

/** Paper only: phone numbers, then a ruled page to write changes on until the system is back. */
export function DowntimePaperPages({ unitIds }: { unitIds: readonly string[] }) {
  const network = useWardNetwork();
  const access = useEffectiveWardAccess();
  const edSite = access.scope.kind === "ed" ? edById(access.scope.edId)?.siteCode : undefined;
  const lines = useMemo(() => downtimePhoneLines(unitIds, edSite, network.sites), [unitIds, edSite, network.sites]);
  return (
    <>
      <section aria-labelledby="downtime-phones-title" data-testid="ward-downtime-phones">
        <h2 id="downtime-phones-title">Phone numbers</h2>
        <p className={styles.cardNote}>Sample numbers. Do not ring them.</p>
        <table className={`${tableClasses.table} ${styles.table}`}>
          <thead>
            <tr>
              <th scope="col">Who</th>
              <th scope="col">Where</th>
              <th scope="col">Number and hours</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((line) => (
              <tr key={line.id}>
                <th scope="row">{line.who}</th>
                <td>{line.place}</td>
                <td>{line.numbers}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section className={paper.changes} aria-labelledby="downtime-changes-title" data-testid="ward-downtime-changes">
        <h2 id="downtime-changes-title">Changes while the system is down</h2>
        <p className={styles.cardNote}>Write each change here, then enter it in BedChart when the system is back.</p>
        <table className={`${tableClasses.table} ${styles.table}`}>
          <thead>
            <tr>
              <th scope="col">Time</th>
              <th scope="col">Patient and UMRN</th>
              <th scope="col">What changed</th>
              <th scope="col">Recorded by</th>
              <th scope="col">Entered</th>
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: CHANGE_LINES }, (_, index) => (
              <tr key={index} className={paper.blank}>
                <td />
                <td />
                <td />
                <td />
                <td />
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}
