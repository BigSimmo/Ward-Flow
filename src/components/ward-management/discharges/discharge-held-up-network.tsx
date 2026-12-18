"use client";

import { useState } from "react";
import { Network } from "lucide-react";
import { Button, Card, CardHead, Field, Select } from "@/components/wf";
import { formatSheetMoment, type Instant } from "@/components/ward-management/ward-clock";
import type { BedRelease, Unit } from "@/components/ward-management/ward-model";
import { siteByCode } from "@/components/ward-management/ward-sites";
import { BLOCKER_CATEGORIES, barrierCategory, barrierLabel, unitLabel } from "./discharge-board-model";
import styles from "./discharge-held-up-network.module.css";

/*
 * One network view of people ready to leave but held up (mock-up, item 122, Josh 14 Dec 2026).
 *
 * Every open release with a recorded hold-up, across every site the desk may read, grouped by the
 * existing held-up reasons (`barrierCategory`) and filtered by reason and owner. The owner is the
 * role or unit that recorded the hold-up (`BedRelease.blockedBy`). No new page, rule or count: it
 * reads the same releases as the Held up chip above it, whatever their date.
 *
 * Names: the coordinator and bed manager desks (`showNames`) see each person's name under their
 * reason. The executive desk gets counts by reason only and never a name (D-137). The CSV is the
 * page's own export builder, which never carries a name.
 */

export type HeldUpNetworkPerson = { release: BedRelease; name: string | null; umrn: string | null };

const ALL = "all";

/** The open releases with a recorded hold-up, any date, the same set as the Held up chip. */
export function heldUpNetworkReleases(releases: readonly BedRelease[]): BedRelease[] {
  return releases.filter((release) => release.state !== "discharged" && release.blocker !== null);
}

export type HeldUpReasonCount = { id: string; label: string; count: number };

/** Counts by reason, largest first; reasons with none are left out. */
export function heldUpReasonCounts(releases: readonly BedRelease[]): HeldUpReasonCount[] {
  return [...BLOCKER_CATEGORIES.map((category) => category.id as string), "other"]
    .map((id) => ({
      id,
      label: barrierLabel(id),
      count: releases.filter((release) => release.blocker !== null && barrierCategory(release.blocker) === id).length,
    }))
    .filter((reason) => reason.count > 0)
    .sort((a, b) => b.count - a.count);
}

export function DischargeHeldUpNetwork({
  releases,
  units,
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
  /** Coordinator and bed manager desks only. Never the executive desk (D-137). */
  showNames: boolean;
  nameFor?: (release: BedRelease) => string | null;
  umrnFor?: (release: BedRelease) => string | null;
  now: Instant;
  dayZero: Date;
  onOpen?: (releaseId: string, opener: HTMLElement) => void;
  /** The page's own CSV, handed the people shown here. Left out on the executive desk. */
  onExport?: (releases: readonly BedRelease[]) => void;
}) {
  const [reason, setReason] = useState(ALL);
  const [owner, setOwner] = useState(ALL);
  const all = heldUpNetworkReleases(releases);
  const owners = [...new Set(all.map((release) => release.blockedBy ?? "Not recorded"))].sort();
  const shown = all.filter(
    (release) =>
      (reason === ALL || (release.blocker !== null && barrierCategory(release.blocker) === reason)) &&
      (owner === ALL || (release.blockedBy ?? "Not recorded") === owner),
  );
  const counts = heldUpReasonCounts(shown);
  const siteCount = new Set(shown.map((release) => units.find((unit) => unit.id === release.unitId)?.siteCode)).size;
  const siteName = (unitId: string) => siteByCode(units.find((unit) => unit.id === unitId)?.siteCode)?.name ?? "";
  const reasonOptions = heldUpReasonCounts(all);
  return (
    <Card className={styles.card} aria-label="Held up across the network" data-testid="ward-discharge-network">
      <CardHead
        icon={Network}
        title="Held up across the network"
        level={2}
        meta={
          <span>
            {shown.length} {shown.length === 1 ? "person" : "people"} · {siteCount} {siteCount === 1 ? "site" : "sites"}
            {showNames ? "" : " · counts only, no names"}
          </span>
        }
        action={
          onExport ? (
            <Button
              variant="sec"
              size="sm"
              disabled={shown.length === 0}
              onClick={() => onExport(shown)}
              data-testid="ward-discharge-network-export"
            >
              Export
            </Button>
          ) : undefined
        }
      />
      <div className={styles.filters}>
        <Field label="Reason" layout="stack">
          <Select value={reason} onChange={(event) => setReason(event.target.value)} data-testid="ward-network-reason">
            <option value={ALL}>All reasons</option>
            {reasonOptions.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Owner" layout="stack">
          <Select value={owner} onChange={(event) => setOwner(event.target.value)} data-testid="ward-network-owner">
            <option value={ALL}>All owners</option>
            {owners.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      {counts.length === 0 ? (
        <p className={styles.empty}>Nobody is held up with this choice.</p>
      ) : showNames ? (
        <div className={styles.groups}>
          {counts.map((item) => (
            <section key={item.id} className={styles.group} aria-label={`${item.label}, ${item.count}`}>
              <h3 className={styles.groupHead}>
                <span>{item.label}</span>
                <span className={styles.count}>{item.count}</span>
              </h3>
              <ul className={styles.rows}>
                {shown
                  .filter((release) => release.blocker !== null && barrierCategory(release.blocker) === item.id)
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
                            {release.blockedBy ?? "Owner not recorded"} · out{" "}
                            {formatSheetMoment(release.expectedAt, dayZero)}
                          </span>
                        </button>
                      </li>
                    );
                  })}
              </ul>
            </section>
          ))}
        </div>
      ) : (
        <table className={styles.table} data-testid="ward-network-counts">
          <caption className="sr-only">Held up by reason, counts only</caption>
          <thead>
            <tr>
              <th scope="col">Reason</th>
              <th scope="col" className={styles.num}>
                People
              </th>
            </tr>
          </thead>
          <tbody>
            {counts.map((item) => (
              <tr key={item.id}>
                <th scope="row">{item.label}</th>
                <td className={styles.num}>{item.count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className={styles.foot}>
        Every open discharge with a recorded hold-up, any date. As at {formatSheetMoment(now, dayZero)}.
      </p>
    </Card>
  );
}
