"use client";

import { SprayCan } from "lucide-react";
import { Button, EmptyState, PhoneListRow, StatusGlyph, durMinutes } from "@/components/wf";
import { CLINICAL_VALUES } from "@/components/ward-management/ward-clinical-values";
import type { Instant } from "@/components/ward-management/ward-clock";
import type { BedRelease } from "@/components/ward-management/ward-model";
import { ListPrintButton } from "@/components/ward-management/ward-list-print-button";
import styles from "./ward-make-ready-list.module.css";

/*
 * "Beds to make ready" (mock-up, item 123, Josh 14 Dec 2026): the Ward's Every bed filter "Being
 * made ready", as a list: only those beds, oldest first, each with how long it has waited. It reads
 * the same release the ward's own one-hour reminder reads (`stalePreparingReleases`), timed from the
 * release's last recorded change. Read only: it opens nothing and changes no count. Printing is the
 * page's own print; the printed bed list switches to the same beds (`WardBedListPrint`).
 */

export type MakeReadyRow = {
  bedNumber: number;
  bedLabel: string;
  /** When the bed was last recorded as vacated or changed (the release's `confirmedAt`). */
  since: Instant;
  minutes: number;
  note: string | null;
};

type BedLike = { bedNumber: number | string; bedLabel: string; preparing?: boolean; preparingReleaseId?: string };

/** Beds being made ready (any other bed is skipped), longest waiting first. */
export function makeReadyRows(beds: readonly BedLike[], releases: readonly BedRelease[], now: Instant): MakeReadyRow[] {
  const byId = new Map(releases.map((release) => [release.id, release]));
  return beds
    .flatMap((bed) => {
      const release =
        bed.preparing !== true || bed.preparingReleaseId === undefined ? undefined : byId.get(bed.preparingReleaseId);
      if (!release) return [];
      return [
        {
          bedNumber: Number(bed.bedNumber),
          bedLabel: bed.bedLabel,
          since: release.confirmedAt,
          minutes: Math.max(0, now - release.confirmedAt),
          note: release.preparationNote,
        },
      ];
    })
    .sort((a, b) => b.minutes - a.minutes || a.bedNumber - b.bedNumber);
}

/** The list's name and rows from the Ward's own bed rows (kept here so the Ward home tab stays short). */
export function makeReadyListProps(
  unitName: string,
  bedRows: readonly { bed: BedLike }[],
  releases: readonly BedRelease[],
  now: Instant,
): { unitName: string; rows: MakeReadyRow[] } {
  return {
    unitName,
    rows: makeReadyRows(
      bedRows.map((row) => row.bed),
      releases,
      now,
    ),
  };
}

export function WardMakeReadyList({
  unitName,
  rows,
  onShowAll,
}: {
  unitName: string;
  rows: readonly MakeReadyRow[];
  /** Phone only (no highlight row there): back to every bed. */
  onShowAll?: (filter: "all") => void;
}) {
  return (
    <section className={styles.list} aria-label="Beds to make ready" data-testid="ward-make-ready-list">
      <div className={styles.head}>
        <h3 className={styles.title}>
          Beds to make ready <span className={styles.where}>{unitName}</span>
        </h3>
        <span className={styles.sub}>Longest waiting first</span>
        {onShowAll ? (
          <Button variant="ghost" size="sm" onClick={() => onShowAll("all")} data-testid="ward-make-ready-all">
            All beds
          </Button>
        ) : null}
        <ListPrintButton disabled={rows.length === 0} testId="ward-make-ready-print" />
      </div>
      {rows.length === 0 ? (
        <EmptyState icon={SprayCan} title="No bed is being made ready" meta="Every empty bed here is ready or held." />
      ) : (
        <ol className={styles.rows}>
          {rows.map((row) => {
            const late = row.minutes >= CLINICAL_VALUES.preparingBedStale.value;
            return (
              <PhoneListRow
                key={row.bedNumber}
                as="li"
                leading={<StatusGlyph tone={late ? "warning" : "neutral"} size={12} />}
                name={row.bedLabel}
                // Review fix (18 Dec 2026): the row says its time once, as how long it has waited.
                meta={row.note ?? "Being made ready"}
                value={durMinutes(row.minutes)}
                time="waiting"
              />
            );
          })}
        </ol>
      )}
    </section>
  );
}
