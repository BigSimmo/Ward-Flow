"use client";

import { Fragment, useMemo, useState } from "react";
import Link from "next/link";
import { BedSingle, ChevronDown, ChevronRight } from "lucide-react";

import { Badge, Card, CardHead, StatusGlyph } from "@/components/wf";
import { bedKindGaps, bedKindTotals } from "@/components/ward-management/capacity/capacity-derivations";
import {
  bedsFitWords,
  gapRangeWord,
  gapShortWords,
  gapWord,
} from "@/components/ward-management/capacity/capacity-gap-words";
import { forecastByKind, type KindForecast } from "@/components/ward-management/forecast/forecast-by-kind";
import { bookingsNotTimedNote } from "@/components/ward-management/ward-admissions";
import { forecastLead, runsShortToSpare } from "@/components/ward-management/ward-forecast-range";
import { useEffectiveWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { useServiceScope } from "@/components/ward-management/shell/ward-service-store";
import { deskServiceOf, gapUnits } from "@/components/ward-management/ward-own-units";
import { useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import type { Instant } from "@/components/ward-management/ward-clock";

import styles from "./home-cards.module.css";

/** Beds that fit's From ward dates link opens the forecast panel on Capacity itself. */
export const HOME_FORECAST_HREF = "/bedchart/capacity#capacity-forecast";

/**
 * Josh's notes 4 (9 Nov 2026): a bed type opens to the discharges behind tomorrow's figure, so the
 * shortfall becomes a list of discharges to chase. Counts only, from the forecast; nothing is proposed.
 */
function waysToFree(kind: KindForecast): { count: number; text: string }[] {
  return [
    { count: kind.confirmed, text: kind.confirmed === 1 ? "discharge confirmed" : "discharges confirmed" },
    { count: kind.expected, text: kind.expected === 1 ? "discharge expected" : "discharges expected" },
    { count: kind.overdue, text: "past the planned time" },
    { count: kind.heldUp, text: "held up by a blocker" },
    { count: kind.plannedNotFlagged, text: "planned but not confirmed by the ward" },
  ].filter((way) => way.count > 0);
}

/** "A locked adult bed" reads "Locked adult" in a row heading. */
function shortNeed(need: string): string {
  // Home mock-up: the bed type reads "Older adult", as Capacity names it, not the hyphenated need.
  const words = need
    .replace(/^(a|an)\s+/i, "")
    .replace(/\s+bed$/i, "")
    .replace(/\bolder-adult\b/iu, "older adult");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/**
 * Beds that fit (Home and Activity design, approved by Josh 31 Oct 2026): a small table by bed kind,
 * so no label is cut off. It folds to one line while someone is chosen, so Placement sits high in
 * the column instead of under the four-row table. The line
 * keeps the totals ("23 short now · 14 short tomorrow"); the table opens in place.
 */
export function BedsGapCard({
  now,
  statewide = false,
}: {
  now: Instant;
  bedsReady?: number;
  condensed?: boolean;
  /** DA-038: a service is chosen on Home and this card still covers every service. */
  statewide?: boolean;
}) {
  const { movements, units, admissions, bedReleases, plannedAdmissions, referrals } = useWardFlowSelect(
    "movements",
    "units",
    "admissions",
    "bedReleases",
    "plannedAdmissions",
    "referrals",
  );
  // D-672: a site or service desk's waiting list is set against its own wards only, never the network's
  // beds; the network-wide count that fits stands beside it. With a service only chosen, both sides
  // are the network's, and the card says so.
  const access = useEffectiveWardAccess();
  const chosen = useServiceScope();
  const wards = useMemo(() => [...gapUnits(access, units)], [access, units]);
  const deskService = deskServiceOf(access);
  // WF-FIG-017: a referral holding a named bed takes it off the beds that fit, as on Capacity.
  const rows = useMemo(
    () => bedKindGaps(movements, wards, now, admissions, referrals, bedReleases),
    [movements, wards, now, admissions, referrals, bedReleases],
  );
  const totals = useMemo(() => bedKindTotals(rows), [rows]);
  const networkFit = useMemo(
    () =>
      deskService === null
        ? null
        : bedKindTotals(bedKindGaps(movements, units, now, admissions, referrals, bedReleases)).bedsThatFit,
    [deskService, movements, units, now, admissions, referrals, bedReleases],
  );
  const tomorrow = useMemo(
    () => forecastByKind(wards, bedReleases, admissions, movements, now, 1, plannedAdmissions ?? [], referrals),
    [wards, bedReleases, admissions, movements, now, plannedAdmissions, referrals],
  );
  const tomorrowById = new Map(tomorrow.kinds.map((kind) => [kind.id, kind]));
  const [open, setOpen] = useState(false);
  const [lever, setLever] = useState<string | undefined>(undefined);
  // Simplification mock-up (area 2 item 5): the card rests on its one line on every width, and the
  // "23 Ready · whole network" meta that repeated the hero is gone. The table still opens in place,
  // so the "beds that could free by tomorrow" detail stays reachable until Capacity carries it.
  const folded = !open;
  const capacityLink = (
    <Link href="/bedchart/capacity" className={styles.headLink}>
      Capacity
      <ChevronRight size={14} aria-hidden="true" />
    </Link>
  );
  return (
    <Card
      data-testid="home-beds-fit"
      data-folded={folded ? "true" : undefined}
      className={folded ? styles.folded : undefined}
      aria-labelledby="home-beds-fit-title"
    >
      <CardHead
        id="home-beds-fit-title"
        title="Beds that fit"
        // Audit two #85 (T12): the "N short" figure takes the warning ink it has on Capacity.
        meta={
          <>
            {statewide ? <Badge size="sm">Statewide</Badge> : null}
            <span className={totals.gap < 0 ? styles.warnInk : undefined}>{`${gapRangeWord(totals.gap)} now`}</span>
            {` · ${forecastLead(tomorrow.total, gapRangeWord)} tomorrow`}
            {deskService !== null
              ? ` · ${deskService}, ${networkFit} fit network-wide`
              : chosen !== null && access.scope.kind !== "site"
                ? " · network-wide"
                : null}
          </>
        }
        icon={BedSingle}
        iconPlain
        action={
          <span className={styles.foldActions}>
            {/* Audit two #50 (P9): the folded line keeps only its chevron; Capacity shows once opened. */}
            {folded ? null : capacityLink}
            <button
              type="button"
              className={styles.foldToggle}
              aria-expanded={!folded}
              aria-controls={folded ? undefined : "home-beds-fit-table"}
              aria-label={folded ? "Show the beds that fit table" : "Fold the beds that fit table"}
              onClick={() => setOpen((value) => !value)}
            >
              <ChevronDown size={16} aria-hidden="true" />
            </button>
          </span>
        }
      />
      {folded ? null : (
        <div id="home-beds-fit-table">
          <table className={styles.fitTable}>
            <thead>
              <tr>
                <th scope="col">Bed type</th>
                <th scope="col">Now</th>
                <th scope="col">Tomorrow</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const nowWord = gapWord(row.gap);
                const next = tomorrowById.get(row.id);
                const nextWide = next !== undefined && runsShortToSpare(next);
                const nextWord = next ? gapWord(next.likely) : undefined;
                const ways = next ? waysToFree(next) : [];
                const expanded = lever === row.id && ways.length > 0;
                return (
                  <Fragment key={row.id}>
                    <tr data-expanded={expanded ? "true" : undefined}>
                      <th scope="row">
                        {ways.length > 0 ? (
                          <button
                            type="button"
                            className={styles.leverToggle}
                            aria-expanded={expanded}
                            aria-controls={expanded ? `home-beds-ways-${row.id}` : undefined}
                            onClick={() => setLever(expanded ? undefined : row.id)}
                          >
                            {shortNeed(row.need)}
                            <ChevronDown size={14} aria-hidden="true" className={styles.leverChevron} />
                          </button>
                        ) : (
                          shortNeed(row.need)
                        )}
                        <span>
                          {row.waiting} waiting · {bedsFitWords(row.bedsThatFit)}
                        </span>
                      </th>
                      <td>
                        <StatusGlyph tone={nowWord.tone} size={9} /> <b>{Math.abs(row.gap) || "Enough"}</b>{" "}
                        {row.gap ? nowWord.text : ""}
                      </td>
                      <td
                        className={nextWide ? styles.fitRange : next && next.likely < 0 ? styles.warnInk : styles.okInk}
                      >
                        {next ? forecastLead(next, nextWide ? gapShortWords : gapRangeWord) : "Not known"}
                        {nextWord && !nextWide ? <span className={styles.srOnly}> ({nextWord.text})</span> : null}
                      </td>
                    </tr>
                    {expanded ? (
                      <tr className={styles.waysRow}>
                        <td colSpan={3} id={`home-beds-ways-${row.id}`}>
                          <span className={styles.waysHead}>Beds that could free by tomorrow</span>
                          <ul className={styles.ways}>
                            {ways.map((way) => (
                              <li key={way.text}>
                                <b>{way.count}</b> {way.text}
                              </li>
                            ))}
                          </ul>
                          <Link href="/bedchart/capacity" className={styles.headLink}>
                            Chase on Capacity
                            <ChevronRight size={14} aria-hidden="true" />
                          </Link>
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
          <p className={styles.fitFoot} data-testid="home-beds-gap-foot">
            {/* Words (shared design parts item 11, 13 Nov 2026): no "likely" or "Forecast"; the figures
                come from the wards' dates, so the link says so. */}
            <b>{gapRangeWord(totals.gap)}</b> across all four. Tomorrow{" "}
            <b>{forecastLead(tomorrow.total, gapRangeWord)}</b>
            {/* FE-60 (D-710): a range from short to spare already leads, so it is not said twice. */}
            {runsShortToSpare(tomorrow.total)
              ? null
              : `, range ${gapRangeWord(tomorrow.total.low)} to ${gapRangeWord(tomorrow.total.high)}`}
            . {tomorrow.notTimed > 0 ? `${bookingsNotTimedNote(tomorrow.notTimed)} ` : null}
            <Link href={HOME_FORECAST_HREF} className={styles.headLink} data-testid="home-beds-gap-forecast-link">
              From ward dates
              <ChevronRight size={14} aria-hidden="true" />
            </Link>
          </p>
        </div>
      )}
    </Card>
  );
}
