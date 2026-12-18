"use client";

import { useSyncExternalStore } from "react";
import { formatSheetMoment, type Instant } from "@/components/ward-management/ward-clock";
import type { Unit } from "@/components/ward-management/ward-model";

import { bedListRow } from "@/components/ward-management/ward-bed-list-rows";
import type { WardScreenBed } from "./ward-screen-derivations";
import styles from "./ward-bed-list-print.module.css";
import type { MakeReadyRow } from "./ward-make-ready-model";
import { durMinutes } from "@/components/wf";
import { useClockZoneLabel } from "@/components/ward-management/use-clock-zone-label";

const subscribePrintReadiness = () => () => {};
const clientPrintReady = () => true;
const serverPrintReady = () => false;

/**
 * THE PRINTED BED LIST (Tier 1 item 9, Josh 4 Nov 2026: "Yes to all recommendations").
 *
 * The downtime fallback for one ward: every bed, with who is in it, its state, the
 * legal status and the form's end time as typed, observations and the expected date out. If the
 * app is down, the last printout keeps the ward running.
 *
 * Paper only. It is hidden on screen, where the Every bed card already says all of this. On paper
 * the card's tiles collapse at page width, so before this the ward page printed with no beds at
 * all. It reads the same `bedsList` the Every bed card draws, so the two cannot disagree.
 *
 * Legal times are only as typed (Josh, 31 Oct 2026): "Ends 15:42 as typed", never a running
 * figure. Names are shown in full (D-83). Synthetic data only.
 */
export function WardBedListPrint({
  unit,
  beds,
  now,
  dayZero,
  makeReady,
}: {
  unit: Unit;
  /** Item 123 (mock-up): when the "Being made ready" filter is on, the sheet lists only those beds, oldest first. */
  makeReady?: readonly MakeReadyRow[];
  beds: readonly WardScreenBed[];
  now: Instant;
  /** Anchors every time on the sheet to a calendar date: a printout outlives the day it was taken. */
  dayZero: Date;
}) {
  const zone = useClockZoneLabel();
  // A streamed server table may still be hidden; only its own hydration proves it is printable.
  const ready = useSyncExternalStore(subscribePrintReadiness, clientPrintReady, serverPrintReady);
  const waits = makeReady ? new Map(makeReady.map((row, index) => [row.bedNumber, { row, index }])) : null;
  const shown = waits
    ? beds
        .filter((bed) => waits.has(Number(bed.bedNumber)))
        .sort((a, b) => waits.get(Number(a.bedNumber))!.index - waits.get(Number(b.bedNumber))!.index)
    : beds;
  if (beds.length === 0) return null;
  return (
    <section
      className={styles.sheet}
      aria-label={`${unit.name} bed list for printing`}
      data-testid="ward-bed-list-print"
      data-print-ready={ready ? "" : undefined}
    >
      <div className={styles.head}>
        <h2 className={styles.title}>{waits ? `${unit.name} beds to make ready` : `${unit.name} bed list`}</h2>
        <p className={styles.meta}>
          As at {formatSheetMoment(now, dayZero, { includeYearAndZone: true, zone })}.{" "}
          {waits ? `${shown.length} beds, longest waiting first` : `${beds.length} beds`}. Synthetic data.
        </p>
      </div>
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">Bed</th>
            <th scope="col">Patient</th>
            <th scope="col">State</th>
            <th scope="col">Days</th>
            <th scope="col">Legal status</th>
            <th scope="col">Form end</th>
            <th scope="col">Observations</th>
            <th scope="col">Expected out</th>
          </tr>
        </thead>
        <tbody>
          {shown.map((bed) => {
            const row = bedListRow(bed, now, dayZero);
            const wait = waits?.get(Number(bed.bedNumber))?.row;
            if (wait) row.note = `Waiting ${durMinutes(wait.minutes)}`;
            return (
              <tr key={String(bed.bedNumber)} data-testid={`ward-bed-list-print-${bed.bedNumber}`}>
                <th scope="row">{row.bed}</th>
                <td>
                  {row.person}
                  {row.umrn ? <span className={styles.sub}>{row.umrn}</span> : null}
                </td>
                <td>
                  {row.state}
                  {row.note ? <span className={styles.sub}>{row.note}</span> : null}
                </td>
                <td className={styles.num}>{row.days}</td>
                <td>{row.legalStatus}</td>
                <td>{row.formEnd}</td>
                <td>{row.observation}</td>
                <td>{row.expectedOut}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
