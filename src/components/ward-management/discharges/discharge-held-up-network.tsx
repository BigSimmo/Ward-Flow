"use client";

import { useState } from "react";
import { ChevronDown, ChevronRight, Network } from "lucide-react";
import { Button, Card, CardHead } from "@/components/wf";
import { usePrinting } from "@/components/ward-management/use-printing";
import { formatSheetMoment, type Instant } from "@/components/ward-management/ward-clock";
import { WARD_FLOW_ROLE_LABELS, recordedByWords } from "@/components/ward-management/ward-flow-roles";
import type { BedRelease, Unit } from "@/components/ward-management/ward-model";
import { siteByCode } from "@/components/ward-management/ward-sites";
import { BLOCKER_CATEGORIES, barrierCategory, barrierLabel, unitLabel } from "./discharge-board-model";
import { releaseHoldUps } from "./discharge-hold-ups";
import styles from "./discharge-held-up-network.module.css";

/*
 * One network view of people ready to leave but held up (mock-up, item 122, Josh 14 Dec 2026).
 *
 * Every open release with a recorded hold-up, across every site the desk may read, grouped by the
 * existing held-up reasons (`barrierCategory`), with a quiet count of who recorded each hold-up
 * (`BedRelease.blockedBy`), by role only, never a ward name (R2-29-04, D-756). No new page, rule or count: it reads the same releases as the Held up
 * chip above it, whatever their date. Review fix (18 Dec 2026): counts first; names sit behind one
 * tap on a reason, so the page's own held-up list is not repeated.
 *
 * Names: the coordinator and bed manager desks (`showNames`) can open a reason to see its people. The executive desk gets counts by reason only and never a name (D-137). The CSV is the
 * page's own export builder, which never carries a name.
 */

/** Item 122: the network card, with its names, is for the coordinator and bed manager desks only. */
export function heldUpNetworkNamesShown(role: string | undefined): boolean {
  return role === "coordinator" || role === "bed_manager";
}

export type HeldUpReasonCount = { id: string; label: string; count: number };

/** R2-29-04 (D-756): the role alone. A saved "NUM <ward>" is the nurse in charge; no ward name shows. */
function recorderRole(by: string | null): string {
  if (by === null) return "Not recorded";
  if (/^NUM\b/u.test(by)) return WARD_FLOW_ROLE_LABELS.ward;
  const words = recordedByWords(by);
  return Object.values(WARD_FLOW_ROLE_LABELS).includes(words) ? words : "Not recorded";
}

/** Counts by reason, largest first; reasons with none are left out. */
function heldUpReasonCounts(
  releases: readonly BedRelease[],
  categoryOf: (release: BedRelease) => string,
): HeldUpReasonCount[] {
  return [...BLOCKER_CATEGORIES.map((category) => category.id as string), "other"]
    .map((id) => ({
      id,
      label: barrierLabel(id),
      count: releases.filter((release) => categoryOf(release) === id).length,
    }))
    .filter((reason) => reason.count > 0)
    .sort((a, b) => b.count - a.count);
}

export function DischargeHeldUpNetwork({
  releases,
  units,
  holdUpsOf = (release) => releaseHoldUps(release, null),
  showNames,
  nameFor,
  umrnFor,
  now,
  dayZero,
  onOpen,
  onExport,
}: {
  releases: readonly BedRelease[];
  units: readonly Unit[];
  /** PJ-11 (D-764): the page's own reasons for a release. Left out, its blocker alone. */
  holdUpsOf?: (release: BedRelease) => readonly string[];
  /** Coordinator and bed manager desks only. Never the executive desk (D-137). */
  showNames: boolean;
  nameFor?: (release: BedRelease) => string | null;
  umrnFor?: (release: BedRelease) => string | null;
  now: Instant;
  dayZero: Date;
  onOpen?: (releaseId: string, opener: HTMLElement) => void;
  /** The page's own CSV, handed every person counted here. Left out on the executive desk. */
  onExport?: (releases: readonly BedRelease[]) => void;
}) {
  // Review fix (18 Dec 2026): counts by reason and by who recorded it; the names stay behind one tap
  // per reason, so the page never lists the same held-up people a third time by default.
  // D-254: am/pm on screen, 24-hour on paper.
  const amPm = !usePrinting();
  const [openReason, setOpenReason] = useState<string | null>(null);
  // The open releases with a recorded hold-up, any date, the same set as the Held up chip. Each
  // person counts once, under the first of their reasons.
  const all = releases.filter((release) => release.state !== "discharged" && holdUpsOf(release).length > 0);
  const categoryOf = (release: BedRelease) => barrierCategory(holdUpsOf(release)[0] ?? "");
  const counts = heldUpReasonCounts(all, categoryOf);
  const recorders = [...new Set(all.map((release) => recorderRole(release.blockedBy)))]
    .map((who) => ({ who, count: all.filter((release) => recorderRole(release.blockedBy) === who).length }))
    .sort((a, b) => b.count - a.count || a.who.localeCompare(b.who));
  const siteCount = new Set(all.map((release) => units.find((unit) => unit.id === release.unitId)?.siteCode)).size;
  const siteName = (unitId: string) => siteByCode(units.find((unit) => unit.id === unitId)?.siteCode)?.name ?? "";
  return (
    <Card className={styles.card} aria-label="Held up across the network" data-testid="ward-discharge-network">
      <CardHead
        icon={Network}
        title="Held up across the network"
        level={2}
        meta={
          <span>
            {all.length} {all.length === 1 ? "person" : "people"} · {siteCount} {siteCount === 1 ? "site" : "sites"}
            {showNames ? "" : " · counts only, no names"}
          </span>
        }
        action={
          onExport ? (
            <Button
              variant="sec"
              size="sm"
              disabled={all.length === 0}
              onClick={() => onExport(all)}
              data-testid="ward-discharge-network-export"
            >
              Export
            </Button>
          ) : undefined
        }
      />
      {counts.length === 0 ? (
        <p className={styles.empty}>Nobody is held up across the network.</p>
      ) : (
        // Not a table (review fix, 19 Dec 2026): the page's discharges worklist is its one table, so
        // this card is a list of reasons, each with its count and, on a names desk, its people.
        <>
          <div className={styles.reasonsHead} aria-hidden="true">
            <span>Reason</span>
            <span>People</span>
          </div>
          <ul
            className={styles.reasons}
            aria-label="Held up across the network by reason"
            data-testid="ward-network-counts"
          >
            {counts.map((item) => {
              const open = showNames && openReason === item.id;
              const countText = item.count === 1 ? "person" : "people";
              return (
                <li key={item.id} className={styles.reason}>
                  <div className={styles.reasonHead}>
                    {showNames ? (
                      <button
                        type="button"
                        className={styles.reasonToggle}
                        aria-expanded={open}
                        onClick={() => setOpenReason(open ? null : item.id)}
                        data-testid={`ward-network-reason-${item.id}`}
                      >
                        {open ? (
                          <ChevronDown size={14} aria-hidden="true" />
                        ) : (
                          <ChevronRight size={14} aria-hidden="true" />
                        )}
                        <span className={styles.reasonLabel}>{item.label}</span>
                        <span className={styles.num}>
                          {item.count}
                          <span className="sr-only"> {countText}</span>
                        </span>
                      </button>
                    ) : (
                      <>
                        <span className={styles.reasonLabel}>{item.label}</span>
                        <span className={styles.num}>
                          {item.count}
                          <span className="sr-only"> {countText}</span>
                        </span>
                      </>
                    )}
                  </div>
                  {open ? (
                    <ul className={styles.rows}>
                      {all
                        .filter((release) => categoryOf(release) === item.id)
                        .map((release) => {
                          const unit = units.find((candidate) => candidate.id === release.unitId);
                          const name = nameFor?.(release) ?? null;
                          const umrn = umrnFor?.(release) ?? null;
                          return (
                            <li key={release.id}>
                              <button
                                type="button"
                                className={styles.row}
                                onClick={(event) => onOpen?.(release.id, event.currentTarget)}
                              >
                                <span className={styles.rowName}>{name ?? "Name not recorded"}</span>
                                <span className={styles.rowMeta}>
                                  {umrn ? <span className={styles.mono}>{umrn} · </span> : null}
                                  {unitLabel(unit, release.unitId)} · {siteName(release.unitId)}
                                </span>
                                <span className={styles.rowSide}>
                                  Out {formatSheetMoment(release.expectedAt, dayZero, { amPm })}
                                </span>
                              </button>
                            </li>
                          );
                        })}
                    </ul>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </>
      )}
      {recorders.length > 0 ? (
        <p className={`${styles.foot} ${styles.footTight}`} data-testid="ward-network-recorded-by">
          Recorded by: {recorders.map((entry) => `${entry.who} ${entry.count}`).join(" · ")}
        </p>
      ) : null}
      <p className={styles.foot}>
        Every open discharge with a recorded hold-up, any date. As at {formatSheetMoment(now, dayZero, { amPm })}.
      </p>
    </Card>
  );
}
