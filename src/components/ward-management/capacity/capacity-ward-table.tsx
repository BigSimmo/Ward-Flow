"use client";

// C-02 (5 Dec 2026, D-375): All wards' table view, now the bed map's second view on Capacity.
// One row per ward from the same `BedMapWard` rows the cards draw, so a number here is the card's
// number. Leaving today uses the cards' own rule (`wardExtras`); coming today counts accepted
// movements for the ward, as All wards did.

import Link from "next/link";
import { ChevronRight } from "lucide-react";

import { cx, tableClasses } from "@/components/wf";
import { SpelledCodes } from "@/components/ward-management/ward-abbreviations";
import { designationSummary, wardCategory } from "@/components/ward-management/ward-bed-designation";
import { useCanOpenHref } from "@/components/ward-management/shell/ward-access";
import { useOptionalWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { occupancyText } from "@/components/ward-management/statistics/statistics-occupancy";
import type { BedMapWard } from "./bed-map";
import type { WardExtra } from "./capacity-bed-map-cards";
import { WardCountAge } from "./ward-count-age";
import ageStyles from "./ward-count-age.module.css";
import styles from "./capacity-page.module.css";

export function CapacityWardTable({
  wards,
  extras,
  now,
  onAskWard,
  askedToConfirm,
}: {
  now: number;
  onAskWard?: (unitId: string) => void;
  askedToConfirm?: (unit: BedMapWard["unit"]) => number | undefined;
  wards: readonly BedMapWard[];
  extras: ReadonlyMap<string, WardExtra>;
}) {
  const canOpen = useCanOpenHref();
  const movements = useOptionalWardFlowSelect("movements")?.movements ?? [];
  const coming = (unitId: string) =>
    movements.filter(
      (movement) =>
        (movement.stage === "moving" || movement.stage === "accepted_awaiting_bed") &&
        movement.acceptedUnitId === unitId,
    ).length;
  return (
    <div className={styles.wardTableWrap} data-testid="capacity-ward-table" data-ward-primitive="table">
      <table className={cx(tableClasses.table, styles.wardTable)}>
        <caption className="sr-only">
          Every ward: bed type, ready (and any being made ready), in use, leaving today and coming today
        </caption>
        <thead>
          <tr>
            <th scope="col" className={tableClasses.th}>
              Ward
            </th>
            <th scope="col" className={tableClasses.th}>
              Bed type
            </th>
            <th scope="col" className={cx(tableClasses.th, tableClasses.num)}>
              Ready
            </th>
            <th scope="col" className={cx(tableClasses.th, tableClasses.num)}>
              In use
            </th>
            <th scope="col" className={cx(tableClasses.th, tableClasses.num)}>
              Leaving
            </th>
            <th scope="col" className={cx(tableClasses.th, tableClasses.num)}>
              Coming
            </th>
            <th scope="col" className={tableClasses.th}>
              <span className="sr-only">Open ward</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {wards.map((ward) => {
            const href = `/bedchart/ward/${ward.unit.id}`;
            const inUse = occupancyText({ beds: ward.unit.beds, inUse: ward.inUse });
            return (
              <tr key={ward.unit.id}>
                <th scope="row" className={styles.wardTableName}>
                  <SpelledCodes text={ward.unit.name} />
                </th>
                <td title={designationSummary(ward.unit)}>
                  <span className={styles.wardTableNoWrap}>
                    {ward.unit.cohort} · {wardCategory(ward.unit)}
                  </span>
                </td>
                <td className={tableClasses.num}>
                  {ward.ready} <span className={styles.muted}>of {ward.unit.beds}</span>
                  {/* D-179 item 8: a bed being made ready is not Ready, so the table says how many are. */}
                  {ward.beingMadeReady > 0 ? (
                    <span className={cx(styles.mutedXs, styles.wardTablePrep)}>
                      {ward.beingMadeReady} being made ready
                    </span>
                  ) : null}
                  <span className={ageStyles.line}>
                    <WardCountAge unit={ward.unit} now={now} onAsk={onAskWard} askedAt={askedToConfirm?.(ward.unit)} />
                  </span>
                </td>
                <td className={tableClasses.num}>{inUse}</td>
                <td className={tableClasses.num}>{extras.get(ward.unit.id)?.dischargesToday ?? 0}</td>
                <td className={tableClasses.num}>{coming(ward.unit.id)}</td>
                <td className={styles.wardTableLast}>
                  {canOpen(href) ? (
                    <Link href={href} className={styles.wardTableLink}>
                      Open ward
                      <ChevronRight size={14} strokeWidth={1.75} aria-hidden="true" />
                    </Link>
                  ) : null}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
