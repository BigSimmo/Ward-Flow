"use client";

/**
 * THE ONE "FIND A WARD" LIST (D-91, Josh, 31 Oct 2026: "the two Find a ward lists" become one).
 * Referrals' "Ask more wards" (a community referral, D-76) and the patient record's Destination
 * sheet ("Ask wards", D-77) each drew their own search and ward rows. Both now draw this list, so
 * the same search, groups and rows appear in each; each host keeps its own action (Ask more wards'
 * footer, the Destination sheet's Ask button) and its own rules for what may be ticked.
 *
 * - One page search field (`parts/search-field.tsx`): ward or hospital, with a count line.
 * - Listed in the network's fixed order, never ranked (D-71, REG-131): wards already asked first (when the host has them), then
 *   "Fits, bed ready", then "Does not fit: ask only with a reason" and "Not suitable" (R-BEDS-10). No ward is suggested or pre-ticked.
 * - Each row: a checkbox, the ward name and its hospital in full (they wrap, never "…"), then the
 *   ready beds for a fit or the reason for a review. A fitting ward can be ticked, with or without a
 *   bed ready now (D-328).
 * - Needs review opens on its first three, then the one Show more (`parts/show-more-row.tsx`). A
 *   search shows every match.
 *
 * Synthetic data only. Typed words stay in memory.
 *
 * Example (the patient record):
 *
 *     <FindAWard query={q} onQueryChange={setQ} rows={rows} chosen={ids} onToggle={toggle}
 *       note="Usually up to 3 wards at once." testIdPrefix="ward-ask-ward" />
 */
import { useId, type ReactNode } from "react";

import { Badge, cx, SearchField, ShowMoreRow, StatusGlyph, EmptyState } from "@/components/wf";
import { confirmedByText } from "@/components/ward-management/ward-capacity-confirmer";
import type { Unit } from "@/components/ward-management/ward-model";
import { useOptionalWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { LOCKED_WARD_LABEL } from "@/components/ward-management/ward-choice-checks";
import { WardIntakeNote } from "@/components/ward-management/ward-intake-note";
import { bedCountMarker } from "@/components/ward-management/ward-bed-count-marker";
import { byNetworkOrder, siteByCode } from "@/components/ward-management/ward-sites";
import { NOT_RECORDED_LABEL, TRAVEL_BAND_LABELS, travelBand } from "@/components/ward-management/ward-distance";
import { type HomeCatchment, wardIsLocal } from "@/components/ward-management/ward-local";
import { fieldsMatchEveryWord, queryWords } from "@/components/ward-management/search/search-text";
import ph from "./referral-match-phone.module.css";

import styles from "./find-a-ward.module.css";
import { useShowAll } from "@/components/ward-management/use-printing";

/** Needs review and Not suitable open on this many rows, then Show more. */
const REVIEW_FIRST_ROWS = 3;

export type FindAWardRow = {
  unit: Unit;
  /** Whether the ward fits this referral now; only a fitting ward can be ticked. */
  fit: boolean;
  /** Why a ward needs review, in the engine's words. Ignored for a fit. */
  reason?: string;
  /**
   * PL6 / H7 (D-210 (Josh, 14 Nov 2026)): the shared Ready the host read (`readyBedsFor`), printed
   * as "N ready". Never the ward's raw allocatable figure, which ignores pulls, named holds and beds
   * being made ready.
   */
  ready: number;
  /**
   * H8: set when every check passes except that the ward's bed count is old, with the words to show
   * ("Bed count 75 min old, check with the ward"). Such a ward can still be asked, so it can be
   * ticked, and it is listed on its own under "Fits, bed count old".
   */
  stale?: string;
  /**
   * R-BEDS-10 (Josh, 14 Nov 2026): set when no recorded reason can place the person here (the shared
   * classifier's `not_suitable`, or a ward closed to admissions). Listed under "Not suitable", never
   * under "Does not fit: ask only with a reason". Display grouping only; who can be ticked is unchanged.
   */
  unsuitable?: boolean;
  /**
   * D-227: set when only the ward's beds fail (`acceptsWaitingForBed`). Listed under "Fits, no bed
   * now". D-328 (Josh, 1 Dec 2026): such a ward can be ticked and asked; it may accept and wait for
   * a bed, since wards run near full.
   */
  noBed?: boolean;
  /**
   * D-228 (Josh, 14 Nov 2026): a fitting ward whose every bed is locked, for a movement that needs an
   * open bed. Listed under "Fits, locked ward" with an amber "Locked", never as an equal fit. Still
   * tickable, with no reason needed.
   */
  locked?: boolean;
  /** R2-1-6: a fact about this ward and this person that does not change the fit ("Already declined this movement: Acuity mix"). */
  note?: string;
};

export type FindAWardProps = {
  /** The typed words, kept by the host (it may clear them when its action completes). */
  query: string;
  onQueryChange: (query: string) => void;
  /** Every ward not yet asked, in any order: the list puts them in network order and splits fit from review. */
  rows: readonly FindAWardRow[];
  /** The ward ids ticked. */
  chosen: readonly string[];
  onToggle: (unitId: string, on: boolean) => void;
  /** The host's own limit, for example Ask more wards' hard cap. Leave out for none. */
  canTick?: (unitId: string) => boolean;
  /** No ward can be ticked at all, for example once a ward has accepted. */
  disabled?: boolean;
  /**
   * U5 (friction review, 30 Nov 2026): no ward fits, so a ward under "Does not fit: ask only with a reason" can be
   * ticked and the host asks it with a recorded reason. "Not suitable" and "No bed now" stay unticked.
   */
  reasonTickable?: boolean;
  /** REG-115: false where the host takes no reason at all, so a misfit never says it can be asked with one. */
  reasonsTaken?: boolean;
  /** Wards already asked, each with the host's own answer or action, drawn first. */
  asked?: { count: number; rows: ReactNode };
  /** One quiet line at the foot, after the fixed order line. */
  note?: ReactNode;
  /** Where the person is from, for each row's travel time and "Local" mark (REG-131). */
  home?: HomeCatchment;
  /** Each row's test id is `${testIdPrefix}-${unit.id}`. */
  testIdPrefix: string;
};

/**
 * U5 (friction review, 30 Nov 2026): one plain line for when no ward fits, said once above the list
 * instead of on every row. `undefined` while any ward fits.
 */
export function noWardFitsLine(
  rows: readonly Pick<FindAWardRow, "fit" | "unsuitable" | "noBed">[],
  lockedBedNeeded: { needed: boolean; anyFree: boolean },
): string | undefined {
  if (rows.length === 0 || rows.some((row) => row.fit)) return undefined;
  const one = rows.length === 1;
  // D-328 (Josh, 1 Dec 2026): wards run near full, so "no bed" is the usual answer, not a dead end.
  if (rows.some((row) => row.noBed && !row.unsuitable)) {
    return `${one ? "This ward has" : "None of these wards has"} a ready bed now. A ward that fits can still be asked, and can accept and wait for a bed.`;
  }
  const why =
    lockedBedNeeded.needed && !lockedBedNeeded.anyFree
      ? `Needs a locked bed, and ${one ? "the one ward here has none" : `none of these ${rows.length} wards has one`} free.`
      : `${one ? "The one ward here does not" : `None of these ${rows.length} wards`} fit${one ? "" : "s"} every check.`;
  const reasonable = rows.some((row) => !row.unsuitable);
  return reasonable
    ? `${why} Tick a ward to ask it with a recorded reason, or find a bed elsewhere.`
    : `${why} Find a bed elsewhere.`;
}

/**
 * Which ticked wards a host may ask, and whether the ask needs a recorded reason. D-328 (Josh, 1 Dec
 * 2026): a ward that fits with no bed now is asked like a fit, with no reason. A ward under "Needs a
 * recorded reason" is askable only while no ward fits (`noWardFitsLine`), and then needs a reason.
 */
export function askTargets(
  selected: readonly string[],
  rows: readonly Pick<FindAWardRow, "unit" | "fit" | "unsuitable" | "noBed">[],
  host: { noFitLine: string | undefined; alreadyAsked: readonly string[]; eligible: (unitId: string) => boolean },
) {
  const reasonTickable = host.noFitLine !== undefined;
  const rowOf = (id: string) => rows.find((row) => row.unit.id === id);
  const needsReason = (id: string) => {
    const row = rowOf(id);
    return row !== undefined && !row.fit && !row.noBed && !row.unsuitable;
  };
  const selectedTargets = selected.filter((id) => {
    if (host.alreadyAsked.includes(id)) return false;
    const row = rowOf(id);
    if (row?.noBed && !row.unsuitable) return true;
    return host.eligible(id) || (reasonTickable && needsReason(id));
  });
  return { reasonTickable, selectedTargets, askWithReason: reasonTickable && selectedTargets.some(needsReason) };
}

/** The wards under "Fits, bed ready": a fit with a current count, outside the locked group. */
export function fitsBedReady(row: Pick<FindAWardRow, "fit" | "stale" | "locked">): boolean {
  return row.fit && row.stale === undefined && !row.locked;
}

const inNetworkOrder = (a: FindAWardRow, b: FindAWardRow) => byNetworkOrder(a.unit, b.unit);

/** Every typed word is found in the ward name or its hospital. A host filters its own asked rows with it. */
export function wardMatchesQuery(query: string, unit: Pick<Unit, "name" | "siteCode">): boolean {
  // No searchable word (empty, or only punctuation such as "-") narrows nothing.
  if (queryWords(query).length === 0) return true;
  // Search audit, 8 Nov 2026: folded like every other search, and the site code ("SCGH") counts too.
  return fieldsMatchEveryWord(query, [unit.name, siteByCode(unit.siteCode)?.name, unit.siteCode]);
}

export function FindAWard({
  query,
  onQueryChange,
  rows,
  chosen,
  onToggle,
  canTick,
  disabled = false,
  reasonTickable = false,
  reasonsTaken = true,
  asked,
  note,
  home,
  testIdPrefix,
}: FindAWardProps) {
  "use no memo";
  // R-BEDS-1: the clock, so a ready count says how old the ward's count is. None outside the provider.
  const now = useOptionalWardFlowSelect("now")?.now;
  const baseId = useId();
  const reviewTitle = reasonsTaken ? "Does not fit: ask only with a reason" : "Does not fit";
  const [showAllReview, setShowAllReview] = useShowAll();
  const [showAllUnsuitable, setShowAllUnsuitable] = useShowAll();
  const searching = query.trim().length > 0;
  const shown = rows.filter((row) => wardMatchesQuery(query, row.unit));
  const fits = shown.filter(fitsBedReady).sort(inNetworkOrder);
  const lockedRows = shown.filter((row) => row.fit && row.locked).sort(inNetworkOrder);
  const staleRows = shown.filter((row) => row.fit && row.stale !== undefined && !row.locked).sort(inNetworkOrder);
  const noBedRows = shown.filter((row) => !row.fit && !row.unsuitable && row.noBed).sort(inNetworkOrder);
  const review = shown.filter((row) => !row.fit && !row.unsuitable && !row.noBed).sort(inNetworkOrder);
  const notSuitable = shown.filter((row) => !row.fit && row.unsuitable).sort(inNetworkOrder);
  const reviewShown = showAllReview || searching ? review : review.slice(0, REVIEW_FIRST_ROWS);
  const unsuitableShown = showAllUnsuitable || searching ? notSuitable : notSuitable.slice(0, REVIEW_FIRST_ROWS);
  const askedCount = asked?.count ?? 0;

  const ageOf = (unit: Unit) =>
    now !== undefined && unit.allocatable
      ? ` (${bedCountMarker(unit.allocatable.confirmedAt, now).toLowerCase()}${confirmedByText(unit)})`
      : "";
  const bandWords = (unit: Unit) => {
    const band = travelBand(home?.region, unit.siteCode);
    return band && TRAVEL_BAND_LABELS[band];
  };
  // As the Decide sheet: when no ward has a travel time, that is said once instead of on every row.
  const noTravel = !!home && !rows.some(({ unit }) => bandWords(unit));
  const row = ({ unit, fit, reason, ready, stale, unsuitable, noBed, locked, note: fact }: FindAWardRow) => {
    const checked = chosen.includes(unit.id);
    const site = siteByCode(unit.siteCode)?.name;
    const askable = fit || (noBed && !unsuitable) || (reasonTickable && !unsuitable);
    const tickable = askable && !disabled && (checked || (canTick?.(unit.id) ?? true));
    return (
      <label
        key={unit.id}
        className={cx(ph.cand, styles.row)}
        data-kind={
          fit
            ? locked
              ? "locked"
              : stale === undefined
                ? "yes"
                : "stale"
            : unsuitable
              ? "unsuitable"
              : noBed
                ? "nobed"
                : "review"
        }
        data-testid={`${testIdPrefix}-${unit.id}`}
      >
        <input
          type="checkbox"
          className={styles.box}
          aria-label={unit.name}
          aria-describedby={`${baseId}-sub-${unit.id}`}
          checked={checked}
          disabled={!tickable}
          onChange={(event) => onToggle(unit.id, event.target.checked)}
        />
        <span className={ph.who}>
          <span className={cx(ph.nm, styles.wrap)}>
            {unit.name}
            {home && wardIsLocal(unit.siteCode, home) ? (
              <>
                {" "}
                <Badge size="sm">Local</Badge>
              </>
            ) : null}
          </span>
          <span className={cx(ph.sub, styles.wrap)} id={`${baseId}-sub-${unit.id}`}>
            {[
              site,
              home && !noTravel ? (bandWords(unit) ?? NOT_RECORDED_LABEL) : undefined,
              fit ? (stale ?? `${ready} ready${ageOf(unit)}`) : noBed ? `${ready} ready${ageOf(unit)}` : reason,
              // Q27d: a locked ward that is full or does not fit still says so.
              !fit && locked ? LOCKED_WARD_LABEL : undefined,
              fact === reason ? undefined : fact,
            ]
              .filter(Boolean)
              .join(" · ")}
          </span>
          <WardIntakeNote unit={unit} now={now} className={cx(ph.sub, styles.wrap)} />
        </span>
        <span className={ph.lab}>
          <StatusGlyph
            tone={fit ? (stale === undefined && !locked ? "success" : "warning") : noBed ? "warning" : "neutral"}
            size={9}
          />
          {fit
            ? locked
              ? "Locked"
              : stale === undefined
                ? "Fits"
                : // D-251: the tag says what its group heading says.
                  "Fits, bed count old"
            : unsuitable
              ? "Not suitable"
              : noBed
                ? "No bed now"
                : reasonsTaken
                  ? "Needs a recorded reason"
                  : "Does not fit"}
          {/* P17 (D-373): when no ward fits, ticking this row is how its reason is given. */}
          {!fit && !noBed && !unsuitable && askable ? <span className={ph.recordReason}>Record reason</span> : null}
        </span>
      </label>
    );
  };

  return (
    <div className={styles.finder} data-testid="find-a-ward">
      <SearchField
        className={styles.search}
        id={`${baseId}-search`}
        label="Find a ward"
        placeholder="Ward or hospital"
        value={query}
        onValueChange={onQueryChange}
        count={{ shown: shown.length, total: rows.length, noun: rows.length === 1 ? "ward" : "wards" }}
      />
      {askedCount +
        fits.length +
        lockedRows.length +
        staleRows.length +
        noBedRows.length +
        review.length +
        notSuitable.length ===
      0 ? (
        <EmptyState title="No ward matches that search." />
      ) : null}
      {asked && askedCount > 0 ? (
        <section className={styles.group} aria-labelledby={`${baseId}-asked`}>
          <p className={ph.ch} id={`${baseId}-asked`}>
            Asked <span className={ph.k}>{askedCount}</span>
          </p>
          <div className={styles.rows} role="list" aria-labelledby={`${baseId}-asked`}>
            {asked.rows}
          </div>
        </section>
      ) : null}
      {fits.length > 0 ? (
        <section className={styles.group} aria-labelledby={`${baseId}-fits`}>
          <p className={ph.ch} id={`${baseId}-fits`}>
            Fits, bed ready <span className={ph.k}>{fits.length}</span>
          </p>
          {/* Referrals redesign (31 Oct 2026): the group keeps today's name, without the count,
              as both hosts' lists had it, so a screen reader and the tests find it the same way. */}
          <div className={styles.rows} role="group" aria-label="Fits, bed ready">
            {fits.map(row)}
          </div>
        </section>
      ) : null}
      {lockedRows.length > 0 ? (
        <section className={styles.group} aria-labelledby={`${baseId}-locked`}>
          <p className={ph.ch} id={`${baseId}-locked`}>
            Fits, locked ward <span className={ph.k}>{lockedRows.length}</span>
          </p>
          <div className={styles.rows} role="group" aria-label="Fits, locked ward">
            {lockedRows.map(row)}
          </div>
        </section>
      ) : null}
      {staleRows.length > 0 ? (
        <section className={styles.group} aria-labelledby={`${baseId}-stale`}>
          <p className={ph.ch} id={`${baseId}-stale`}>
            Fits, bed count old <span className={ph.k}>{staleRows.length}</span>
          </p>
          <div className={styles.rows} role="group" aria-label="Fits, bed count old">
            {staleRows.map(row)}
          </div>
        </section>
      ) : null}
      {noBedRows.length > 0 ? (
        <section className={styles.group} aria-labelledby={`${baseId}-nobed`}>
          <p className={ph.ch} id={`${baseId}-nobed`}>
            Fits, no bed now <span className={ph.k}>{noBedRows.length}</span>
          </p>
          <div className={styles.rows} role="group" aria-label="Fits, no bed now">
            {noBedRows.map(row)}
          </div>
        </section>
      ) : null}
      {review.length > 0 ? (
        <section className={styles.group} aria-labelledby={`${baseId}-review`}>
          <p className={ph.ch} id={`${baseId}-review`}>
            {reviewTitle} <span className={ph.k}>{review.length}</span>
          </p>
          <div className={styles.rows} role="group" aria-label={reviewTitle} id={`${baseId}-review-rows`}>
            {reviewShown.map(row)}
          </div>
          {!searching && review.length > REVIEW_FIRST_ROWS ? (
            <ShowMoreRow
              onClick={() => setShowAllReview((all) => !all)}
              expanded={showAllReview}
              controls={`${baseId}-review-rows`}
            >
              {showAllReview ? "Show fewer" : `Show all ${review.length}`}
            </ShowMoreRow>
          ) : null}
        </section>
      ) : null}
      {notSuitable.length > 0 ? (
        <section className={styles.group} aria-labelledby={`${baseId}-unsuitable`}>
          <p className={ph.ch} id={`${baseId}-unsuitable`}>
            Not suitable <span className={ph.k}>{notSuitable.length}</span>
          </p>
          <div className={styles.rows} role="group" aria-label="Not suitable" id={`${baseId}-unsuitable-rows`}>
            {unsuitableShown.map(row)}
          </div>
          {!searching && notSuitable.length > REVIEW_FIRST_ROWS ? (
            <ShowMoreRow
              onClick={() => setShowAllUnsuitable((all) => !all)}
              expanded={showAllUnsuitable}
              controls={`${baseId}-unsuitable-rows`}
            >
              {showAllUnsuitable ? "Show fewer" : `Show all ${notSuitable.length}`}
            </ShowMoreRow>
          ) : null}
        </section>
      ) : null}
      <p className={styles.note}>
        Wards are in fixed network order in each group, not ranked.{noTravel ? ` ${NOT_RECORDED_LABEL}.` : ""}
        {note ? <> {note}</> : null}
      </p>
    </div>
  );
}
