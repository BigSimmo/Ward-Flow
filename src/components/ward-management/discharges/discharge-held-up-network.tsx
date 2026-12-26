"use client";

import { useState } from "react";
import { ChevronRight, Network } from "lucide-react";
import { Card, cx, IconTile, Popover } from "@/components/wf";
import { usePrinting } from "@/components/ward-management/use-printing";
import { formatSheetMoment, type Instant } from "@/components/ward-management/ward-clock";
import { WARD_FLOW_ROLE_LABELS, recordedByWords } from "@/components/ward-management/ward-flow-roles";
import type { BedRelease, Unit } from "@/components/ward-management/ward-model";
import { siteByCode } from "@/components/ward-management/ward-sites";
import { BLOCKER_CATEGORIES, barrierCategory, barrierLabel, type HeldUpStay, unitLabel } from "./discharge-board-model";
import { releaseHoldUps } from "./discharge-hold-ups";
import styles from "./discharge-held-up-network.module.css";
import strip from "./discharge-weekend-prep.module.css";

/*
 * One network view of people ready to leave but held up (mock-up, item 122, Josh 14 Dec 2026).
 *
 * Every open release with a recorded hold-up, across every site the desk may read, grouped by the
 * existing held-up reasons (`barrierCategory`), with a quiet count of who recorded each hold-up by
 * role only, never a ward name (R2-29-04, D-756). One short row (DA-100, 26 Dec 2026), drawn as the
 * closed-services strip above it. No new page, rule or count: it reads the same releases as the Held up
 * chip above it, whatever their date. Review fix (18 Dec 2026): counts first; names sit behind one
 * tap on a reason, so the page's own held-up list is not repeated.
 *
 * Names: the coordinator and bed manager desks (`showNames`) can open a reason to see its people. The executive desk gets counts by reason only and never a name (D-137). The CSV is in
 * the page's Share menu and never carries a name.
 */

/** Item 122: the network card, with its names, is for the coordinator and bed manager desks only. */
export function heldUpNetworkNamesShown(role: string | undefined): boolean {
  return role === "coordinator" || role === "bed_manager";
}

/** One held-up person here: from a bed release, or from the stay alone when it has none (N-07). */
export type HeldUpPerson = Pick<BedRelease, "id" | "admissionId" | "unitId" | "blocker" | "waitingOn" | "blockedBy"> & {
  /** Every listed reason (PJ-11, D-764); the first names the group, so a person counts once. */
  holdUps: readonly string[];
  /** `null` when the ward has recorded no expected discharge date. */
  expectedAt: Instant | null;
  stay?: HeldUpStay;
};

export type HeldUpReasonCount = { id: string; label: string; count: number };

/** R2-29-04 (D-756): the role alone. A saved "NUM <ward>" is the nurse in charge; no ward name shows. */
function recorderRole(by: string | null): string {
  if (by === null) return "Not recorded";
  if (/^NUM\b/u.test(by)) return WARD_FLOW_ROLE_LABELS.ward;
  const words = recordedByWords(by);
  return Object.values(WARD_FLOW_ROLE_LABELS).includes(words) ? words : "Not recorded";
}

/** "Nurse in charge 3 · Not recorded 2": one count a role, largest first. */
function recorderTally(people: readonly HeldUpPerson[]): string {
  const tally = new Map<string, number>();
  for (const person of people) {
    const who = recorderRole(person.blockedBy);
    tally.set(who, (tally.get(who) ?? 0) + 1);
  }
  return [...tally]
    .sort(([a, x], [b, y]) => y - x || a.localeCompare(b))
    .map(([who, count]) => `${who} ${count}`)
    .join(" · ");
}

const reasonOf = (person: HeldUpPerson) => barrierCategory(person.holdUps[0] ?? "");

/** The open releases held up by any listed reason, whatever their date. */
export function heldUpReleasePeople(
  releases: readonly BedRelease[],
  holdUpsOf: (release: BedRelease) => readonly string[],
): (BedRelease & { holdUps: readonly string[] })[] {
  return releases
    .filter((release) => release.state !== "discharged")
    .map((release) => ({ ...release, holdUps: holdUpsOf(release) }))
    .filter((release) => release.holdUps.length > 0);
}

/** Counts by reason, largest first; reasons with none are left out. */
function heldUpReasonCounts(releases: readonly HeldUpPerson[]): HeldUpReasonCount[] {
  return [...BLOCKER_CATEGORIES.map((category) => category.id as string), "other"]
    .map((id) => ({
      id,
      label: barrierLabel(id),
      count: releases.filter((release) => reasonOf(release) === id).length,
    }))
    .filter((reason) => reason.count > 0)
    .sort((a, b) => b.count - a.count);
}

export function DischargeHeldUpNetwork({
  releases,
  stays = [],
  units,
  holdUpsOf = (release) => releaseHoldUps(release, null),
  showNames,
  nameFor,
  umrnFor,
  dayZero,
  foldable = false,
  onOpen,
}: {
  releases: readonly BedRelease[];
  /** Held-up stays with no release, so the total is everyone held up (N-07). */
  stays?: readonly HeldUpPerson[];
  units: readonly Unit[];
  /** PJ-11 (D-764): the page's own reasons for a release. Left out, its blocker alone. */
  holdUpsOf?: (release: BedRelease) => readonly string[];
  /** Coordinator and bed manager desks only. Never the executive desk (D-137). */
  showNames: boolean;
  nameFor?: (release: HeldUpPerson) => string | null;
  umrnFor?: (release: HeldUpPerson) => string | null;
  dayZero: Date;
  /** Phone: one line that opens its reasons in place. */
  foldable?: boolean;
  onOpen?: (person: HeldUpPerson, opener: HTMLElement) => void;
}) {
  // D-254: am/pm on screen, 24-hour on paper.
  const amPm = !usePrinting();
  const [phoneOpen, setPhoneOpen] = useState(false);
  // Everyone with a recorded hold-up, any date or none, the same set as the Held up chip.
  const all: HeldUpPerson[] = [...heldUpReleasePeople(releases, holdUpsOf), ...stays];
  const counts = heldUpReasonCounts(all);
  const siteCount = new Set(all.map((release) => units.find((unit) => unit.id === release.unitId)?.siteCode)).size;
  const siteName = (unitId: string) => siteByCode(units.find((unit) => unit.id === unitId)?.siteCode)?.name ?? "";
  const summary = `${all.length} ${all.length === 1 ? "person" : "people"} · ${siteCount} ${siteCount === 1 ? "site" : "sites"}${showNames ? "" : " · counts only, no names"}`;
  const rowsFor = (reasonId: string, close?: () => void) => (
    <ul className={styles.rows}>
      {all
        .filter((release) => reasonOf(release) === reasonId)
        .map((release) => {
          const unit = units.find((candidate) => candidate.id === release.unitId);
          const umrn = umrnFor?.(release) ?? null;
          return (
            <li key={release.id}>
              <button
                type="button"
                className={styles.row}
                onClick={(event) => {
                  const opener = event.currentTarget;
                  close?.();
                  onOpen?.(release, opener);
                }}
              >
                <span className={styles.rowName}>{nameFor?.(release) ?? "Name not recorded"}</span>
                <span className={styles.rowMeta}>
                  {umrn ? <span className={styles.mono}>{umrn} · </span> : null}
                  {unitLabel(unit, release.unitId)} · {siteName(release.unitId)}
                </span>
                <span className={styles.rowSide}>
                  {release.expectedAt === null
                    ? "No date"
                    : `Out ${formatSheetMoment(release.expectedAt, dayZero, { amPm })}`}
                </span>
              </button>
            </li>
          );
        })}
    </ul>
  );
  const reasons = (
    <ul className={strip.pills} aria-label="Held up by reason" data-testid="ward-network-counts">
      {counts.map((item) => {
        const countText = item.count === 1 ? "person" : "people";
        const words = (
          <>
            <span className={strip.pillName}>{item.label}</span>{" "}
            <span className={strip.pillCount}>
              {item.count}
              <span className="sr-only"> {countText}</span>
            </span>
          </>
        );
        return (
          <li key={item.id}>
            {showNames ? (
              <Popover
                label={`${item.label}, ${item.count} ${countText} held up`}
                align="end"
                panelClassName={strip.pillPanel}
                trigger={(props) => (
                  <button
                    type="button"
                    {...props}
                    className={cx(strip.pill, styles.reasonPill)}
                    data-testid={`ward-network-reason-${item.id}`}
                  >
                    {words}
                  </button>
                )}
              >
                {(close) => <div className={strip.pillBody}>{rowsFor(item.id, () => close(false))}</div>}
              </Popover>
            ) : (
              <span className={cx(strip.pill, styles.reasonPill, styles.reasonStill)}>{words}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
  return (
    <Card
      as="section"
      className={styles.card}
      aria-label="Held up across the network"
      data-testid="ward-discharge-network"
    >
      {foldable ? (
        <h2 className={styles.foldHead}>
          <button
            type="button"
            className={strip.fold}
            aria-expanded={phoneOpen}
            onClick={() => setPhoneOpen((was) => !was)}
          >
            <IconTile icon={Network} className={strip.headTile} />
            <span className={styles.foldText}>
              <span className={styles.foldTitle}>Held up</span> <span className={strip.summary}>{summary}</span>
            </span>
            <ChevronRight size={16} aria-hidden="true" className={styles.foldChevron} />
          </button>
        </h2>
      ) : (
        <header className={styles.head}>
          <IconTile icon={Network} className={strip.headTile} />
          <div className={styles.headText}>
            <h2 className={strip.title}>Held up</h2>
            <p className={strip.summary}>{summary}</p>
          </div>
          {reasons}
        </header>
      )}
      {foldable && phoneOpen && counts.length > 0 ? (
        <div className={styles.phoneReasons}>
          {counts.map((item) => (
            <section key={item.id} aria-label={item.label}>
              <h3 className={styles.phoneReason}>
                {item.label} <span className={strip.pillCount}>{item.count}</span>
              </h3>
              {showNames ? rowsFor(item.id) : null}
            </section>
          ))}
        </div>
      ) : null}
      {all.length > 0 && (!foldable || phoneOpen) ? (
        <p className={styles.foot} data-testid="ward-network-recorded-by">
          Recorded by: {recorderTally(all)}
        </p>
      ) : null}
    </Card>
  );
}
