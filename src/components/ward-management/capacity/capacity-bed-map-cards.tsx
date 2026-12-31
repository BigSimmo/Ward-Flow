"use client";

import { wardClosedLine } from "@/components/ward-management/ward-closure";
import { useId, useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";

import { Badge, Button, Card, CardHead, FilterChip, Segmented, durMinutes, useIsPhone } from "@/components/wf";
import { wardsUnknownText } from "@/components/ward-management/ward-not-loaded";
import {
  BedSquares,
  BedSquaresKey,
  bedSquareCounts,
  bedSquaresNotes,
  bedSquaresTag,
  type BedSquaresNote,
} from "@/components/ward-management/bed-squares";
import { useLastReceivedAt } from "@/components/ward-management/use-last-received-at";
import { bedCountAgeWords, formatInstant, formatInstantWithDay } from "@/components/ward-management/ward-clock";
import { datedStaysLeavingToday, isLeavingToday } from "@/components/ward-management/ward-releases-expected-to-free";
import { closedBedsPastReview } from "@/components/ward-management/ward-bed-closure-review";
import { WardCountAge } from "./ward-count-age";
import ageStyles from "./ward-count-age.module.css";
import { CapacityWardTable } from "./capacity-ward-table";
import { CapacityMapFilterFold } from "./capacity-map-filter-fold-lazy";
import { SpelledCodes } from "@/components/ward-management/ward-abbreviations";
import { isConfirmationFresh } from "./capacity-gap-words";
import type { NetworkWardRow } from "./capacity-derivations";
import { NO_BEDS_TEXT, occupancyText } from "@/components/ward-management/statistics/statistics-occupancy";
import type { BedMapWard } from "./bed-map";

import { useOptionalWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { openStaffRequestFor, staffRequestReasonText } from "@/components/ward-management/staffing/staff-requests";
import type { Admission } from "@/components/ward-management/ward-admissions";
import type { BedRelease, Unit } from "@/components/ward-management/ward-model";
import { unitHealthService } from "@/components/ward-management/ward-service-scope";
import type { CapacityModel } from "./capacity-model";
import { UNCHANGED_SHIFTS_LISTED, type CountedFigure } from "./shift-confirmations";
import { heldUpByTomorrow } from "./capacity-held-up-rail";
import { tonightIntakeWindowList } from "./ward-intake-window-list";
import {
  BED_MAP_AGE_OPTIONS,
  BED_MAP_BED_OPTIONS,
  BED_MAP_GENDER_OPTIONS,
  NO_BED_MAP_FILTERS,
  bedMapFiltersOn,
  wardMatchesBedMapFilters,
  type BedMapFilters,
} from "./capacity-bed-map-filters";
import { useBedMapFilters } from "./use-bed-map-filters";
import styles from "./capacity-page.module.css";

// Area 3 item 17 (mock-up, 26 Nov 2026): Locked ready and Open ready are gone. The hero's bed-type
// band says the same per bed type and each cell opens who is waiting; the bed map key stays at the
// map's top, so a held bed never reads as ready.

export type Highlight = "any" | "stale";

const HIGHLIGHTS: readonly { id: Highlight; label: string; test: (row: NetworkWardRow, fresh: boolean) => boolean }[] =
  [
    { id: "any", label: "Has ready", test: (row) => row.ready > 0 },
    { id: "stale", label: "Count old", test: (_row, fresh) => !fresh },
  ];

/**
 * Phone only: services open on first view, the two with the most wards a metro coordinator moves
 * between. C11: counted among groups that hold wards, so a site bed manager's own service (the only
 * group with wards on that desk) opens rather than two empty ones ahead of it in network order.
 * On a tablet or desktop every service starts open (wave 4 mock-ups at 820, 1280 and 1440).
 */
const OPEN_FIRST = 2;

/**
 * The bed map's highlight chips: each lights the wards it matches and dims the rest; none hides a
 * ward. Under the map's title on a phone; in the map's head on wider screens.
 */
function BedMapHighlights({
  model,
  highlight,
  onHighlight,
  className,
  inScope,
  scopeTotal,
}: {
  model: Pick<CapacityModel, "networkRows" | "now">;
  highlight: Highlight | null;
  onHighlight: (highlight: Highlight | null) => void;
  className?: string;
  /** R2 (5 Dec 2026): while the filters narrow the map, the chips count within the narrowed wards. */
  inScope?: (unitId: string) => boolean;
  /** The narrowed set's size, said as "6 of 7 wards" when `inScope` is given. */
  scopeTotal?: number;
}) {
  const isPhone = useIsPhone();
  const { networkRows, now } = model;
  const wardsMatching = (entry: (typeof HIGHLIGHTS)[number]) =>
    networkRows.filter(
      (row) => (!inScope || inScope(row.unit.id)) && entry.test(row, isConfirmationFresh(row.unit, now)),
    ).length;
  return (
    <div className={className} role="group" aria-label="Highlight wards">
      {HIGHLIGHTS.map((entry) => {
        // Wave 4 (D-191): the label and a mono count of wards. The noun is shown as well (Josh,
        // 16 Nov 2026: "Any ready 19 wards"), so the count never reads as the hero's beds.
        const wards = wardsMatching(entry);
        // Controls 16 (Josh): a zero chip is hidden on a phone, dimmed on desktop (FilterChip dims on
        // count 0). A pressed chip never hides.
        // Count old at zero is hidden at every width (5 Dec 2026): an empty warning chip is noise.
        if ((isPhone || entry.id === "stale") && wards === 0 && highlight !== entry.id) return null;
        return (
          <FilterChip
            key={entry.id}
            pressed={highlight === entry.id}
            // Audit three #52: a chip at zero wards is dimmed and cannot be pressed on.
            unavailable={wards === 0 && highlight !== entry.id}
            onPressedChange={(pressed) => {
              if (wards === 0 && pressed) return;
              onHighlight(pressed ? entry.id : null);
            }}
            className={wards === 0 && highlight !== entry.id ? styles.chipZero : undefined}
          >
            <span className={styles.chipWords}>
              {entry.label} <b className={styles.chipN}>{wards}</b>
              {inScope && scopeTotal != null ? <span className={styles.chipNoun}> of {scopeTotal}</span> : null}{" "}
              <span className={styles.chipNoun}>
                {(inScope && scopeTotal != null ? scopeTotal : wards) === 1 ? "ward" : "wards"}
              </span>
            </span>
          </FilterChip>
        );
      })}
    </div>
  );
}

/** R2b: Age, Bed and Ward for narrow the map. One row of three small switches; Clear shows only while one is on. */
function BedMapFilterRow({
  filters,
  onChange,
  className,
}: {
  filters: BedMapFilters;
  onChange: (next: BedMapFilters) => void;
  className?: string;
}) {
  return (
    <div
      className={className ? `${styles.mapFilters} ${className}` : styles.mapFilters}
      role="group"
      aria-label="Filter wards"
      data-testid="capacity-map-filters"
    >
      <div className={styles.mapFilter}>
        <span className={styles.mapFilterLabel}>Age</span>
        <Segmented
          label="Age"
          items={BED_MAP_AGE_OPTIONS}
          value={filters.age}
          onChange={(age) => onChange({ ...filters, age })}
        />
      </div>
      <div className={styles.mapFilter}>
        <span className={styles.mapFilterLabel}>Bed</span>
        <Segmented
          label="Bed"
          items={BED_MAP_BED_OPTIONS}
          value={filters.bed}
          onChange={(bed) => onChange({ ...filters, bed })}
        />
      </div>
      <div className={styles.mapFilter}>
        <span className={styles.mapFilterLabel}>Ward for</span>
        <Segmented
          label="Ward for"
          items={BED_MAP_GENDER_OPTIONS}
          value={filters.gender}
          onChange={(gender) => onChange({ ...filters, gender })}
        />
      </div>
      {filters.bed === "locked" ? (
        <p className={styles.mapFilterHint} data-testid="capacity-map-filters-locked-hint">
          Locked includes mixed wards with locked beds.
        </p>
      ) : null}
      {bedMapFiltersOn(filters) ? (
        <Button
          size="sm"
          variant="ghost"
          onClick={() => onChange(NO_BED_MAP_FILTERS)}
          data-testid="capacity-map-filters-clear"
        >
          Clear filters
        </Button>
      ) : null}
    </div>
  );
}

/** Feature 10: a ward with an open "Staff needed" request says so, with its reasons, on the note line. */
export function useStaffAsked(now: number): (unitId: string) => string | undefined {
  const staffRequests = useOptionalWardFlowSelect("staffRequests")?.staffRequests;
  return (unitId) => {
    const open = openStaffRequestFor(staffRequests, unitId, now);
    return open ? staffRequestReasonText(open) : undefined;
  };
}

export function BedMapCards({
  model,
  onSelectWard,
  selectedUnitId,
  highlight,
  onHighlight,
  highlightsInCard = true,
  foldLater = false,
  onAskWard,
  askedToConfirm,
}: {
  onAskWard?: (unitId: string) => void;
  askedToConfirm?: (unit: Unit) => number | undefined;
  model: CapacityModel;
  onSelectWard: (unitId: string) => void;
  selectedUnitId?: string;
  /** False when the page draws the highlights itself, beside its tabs (desktop page top). */
  highlightsInCard?: boolean;
  /** Owned by the page, so the hero's ready figures can light the same wards. */
  highlight: Highlight | null;
  onHighlight: (highlight: Highlight | null) => void;
  /** Phone: only the first two services start open. A tablet or desktop opens every service. */
  foldLater?: boolean;
}) {
  const isPhone = useIsPhone();
  const { networkRows, now } = model;
  const updatedAt = useLastReceivedAt(now);
  const [filters, setFilters] = useBedMapFilters();
  // C-02 (5 Dec 2026, D-375): All wards' Table view is the bed map's second view, on a tablet or desktop.
  const [view, setView] = useState<"cards" | "table">("cards");
  const asTable = view === "table" && !isPhone;
  // The service groups as drawn: only the wards that pass the filters. An empty service is still said
  // in words from the whole list (`model.mapGroups`), so a filter never reads as "no such beds exist".
  const mapGroups = model.mapGroups.map((group) => ({
    ...group,
    wards: group.wards.filter((ward) => wardMatchesBedMapFilters(ward.unit, filters)),
  }));
  const totalWards = model.mapGroups.reduce((sum, group) => sum + group.wards.length, 0);
  // A model built without releases (a test's slice of it) draws no discharge squares.
  const bedReleases: readonly BedRelease[] = model.bedReleases ?? [];
  const rowOf = new Map(networkRows.map((row) => [row.unit.id, row]));
  const staffAsked = useStaffAsked(now);
  const units = mapGroups.flatMap((group) => group.wards.map((ward) => ward.unit));
  const extras = wardExtras(units, bedReleases, now, model.admissions);
  const lit = (unitId: string, id: Highlight | null) => {
    const row = rowOf.get(unitId);
    const rule = HIGHLIGHTS.find((entry) => entry.id === id);
    return !rule || (row !== undefined && rule.test(row, isConfirmationFresh(row.unit, now)));
  };
  const matches = (unitId: string) => lit(unitId, highlight);
  // Redesign (Josh, 30 Oct): turning a highlight on opens every service group that holds a lit
  // ward, so no match sits folded away. The coordinator can still fold a group afterwards.
  const groupsLitBy = (id: Highlight | null) =>
    id === null
      ? []
      : mapGroups.filter((group) => group.wards.some((ward) => lit(ward.unit.id, id))).map((group) => group.service);
  type Service = (typeof mapGroups)[number]["service"];
  // Only the coordinator's own folds and unfolds are kept; the starting state follows the layout,
  // so a phone layout learnt after the first draw still folds the later services.
  const firstOpen = new Set(
    mapGroups
      .filter((group) => group.wards.length > 0)
      .slice(0, OPEN_FIRST)
      .map((group) => group.service),
  );
  const [chosen, setChosen] = useState<ReadonlyMap<Service, boolean>>(
    () => new Map(groupsLitBy(highlight).map((service) => [service, true])),
  );
  const startsOpen = (service: Service) => !foldLater || firstOpen.has(service);
  const isGroupOpen = (service: Service) => chosen.get(service) ?? startsOpen(service);
  const [openedFor, setOpenedFor] = useState(highlight);
  if (openedFor !== highlight) {
    setOpenedFor(highlight);
    const toOpen = groupsLitBy(highlight);
    if (toOpen.length > 0)
      setChosen((current) => new Map([...current, ...toOpen.map((service) => [service, true] as const)]));
  }
  const toggleGroup = (service: Service) =>
    setChosen((current) => new Map([...current, [service, !(current.get(service) ?? startsOpen(service))]]));
  const wardCount = mapGroups.reduce((sum, group) => sum + group.wards.length, 0);
  const inFilteredSet = (unitId: string) => units.some((unit) => unit.id === unitId);

  const quickFilters = highlightsInCard ? (
    <BedMapHighlights
      className={styles.highlights}
      inScope={bedMapFiltersOn(filters) ? inFilteredSet : undefined}
      scopeTotal={wardCount}
      model={model}
      highlight={highlight}
      onHighlight={onHighlight}
    />
  ) : null;

  return (
    <Card aria-labelledby="capacity-map-title" className={styles.mapCard} id="capacity-bed-map">
      {/* D-436 item 6: Find a bed went back to the hero as its one filled button. The Grid and Rows
          switch is gone: the Wards tab is the ward directory, with its own table (area 3 item 1). */}
      <CardHead
        id="capacity-map-title"
        className={styles.mapHead}
        title="Bed map"
        meta={`${bedMapFiltersOn(filters) ? `${wardCount} of ${totalWards}` : wardCount} ${(bedMapFiltersOn(filters) ? totalWards : wardCount) === 1 ? "ward" : "wards"} · as at ${formatInstantWithDay(updatedAt, now)}`}
        action={
          isPhone ? undefined : (
            <div className={styles.mapHeadTools}>
              {quickFilters}
              <Segmented
                label="Bed map view"
                size="sm"
                items={[
                  { id: "cards" as const, label: "Cards" },
                  { id: "table" as const, label: "Table" },
                ]}
                value={view}
                onChange={setView}
              />
            </div>
          )
        }
      />
      {/* The quick filters and the view switch sit in the head; Age, Bed and Ward for take one row under it.
          A phone keeps the quick filters beside its Filter button. */}
      <div className={styles.mapControls}>
        {isPhone ? quickFilters : null}
        {isPhone ? (
          // Item 104 (Josh, 19 Dec 2026, built from mock-up 104): on a phone Age, Bed and Ward for fold into
          // one Filter sheet, as on Movements, so the map starts one row down; Has ready stays a chip on
          // the row. D-359 and D-360 keep the desktop line, which this leaves alone.
          <CapacityMapFilterFold
            count={[filters.age, filters.bed, filters.gender].filter((value) => value !== "any").length}
            title="Filter wards"
            description="Age, bed and gender narrow the map."
            className={styles.mapFilterFold}
            data-testid="capacity-map-filter-fold"
          >
            <BedMapFilterRow filters={filters} onChange={setFilters} className={styles.mapFiltersInSheet} />
          </CapacityMapFilterFold>
        ) : (
          <BedMapFilterRow filters={filters} onChange={setFilters} />
        )}
      </div>
      {/* The key sits at the top of the map, not the foot (wave 4, notes item 5). */}
      <div className={styles.mapKeyRow}>
        <BedSquaresKey label="Bed map key" className={styles.mapKey} />
      </div>
      {/* BL-23 (D-715): a ward that did not load is listed as unknown, in Cards and in Table. */}
      {model.notLoaded.length > 0 ? (
        <div className={styles.mapBody}>
          {model.notLoaded.map((unit) => (
            <p key={unit.id} className={styles.mapEmpty} data-testid="capacity-map-ward-unknown">
              <b>
                <SpelledCodes text={unit.name} />
              </b>{" "}
              · Beds unknown, this ward did not load.
            </p>
          ))}
        </div>
      ) : null}
      {asTable ? (
        <CapacityWardTable
          wards={mapGroups.flatMap((group) => group.wards)}
          extras={extras}
          now={now}
          onAskWard={onAskWard}
          askedToConfirm={askedToConfirm}
        />
      ) : null}
      {bedMapFiltersOn(filters) && wardCount === 0 ? (
        <p className={styles.mapNoMatch} role="status" data-testid="capacity-map-filters-empty">
          No ward matches these filters. Choose Any or clear the filters.
        </p>
      ) : null}
      <div className={styles.mapBody} hidden={asTable}>
        {mapGroups.map((group) => {
          // A service with no ward is said in words at the map's foot (below).
          if (group.wards.length === 0) return null;
          const groupRows = group.wards.map((ward) => rowOf.get(ward.unit.id)).filter((row) => row !== undefined);
          const ready = groupRows.reduce((sum, row) => sum + row.ready, 0);
          const closed = group.wards.reduce((sum, ward) => sum + ward.closed, 0);
          const beds = group.wards.reduce((sum, ward) => sum + ward.unit.beds, 0);
          const inUse = group.wards.reduce((sum, ward) => sum + ward.inUse, 0);
          const isOpen = isGroupOpen(group.service);
          const unknownWards = wardsUnknownText(
            model.notLoaded.filter((unit) => unitHealthService(unit) === group.service).length,
          );
          const panelId = `capacity-map-${group.service.replace(/\W+/g, "-").toLowerCase()}`;
          return (
            <section
              key={group.service}
              className={styles.mapGroup}
              aria-label={`${model.site ? `${model.site.code} site` : group.service} bed map`}
            >
              {/* F-78: the service is a plain heading in words, no colour or badge. */}
              <h3 className={styles.mapGroupHead}>
                <button
                  type="button"
                  className={styles.mapGroupToggle}
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  onClick={() => toggleGroup(group.service)}
                >
                  {isOpen ? (
                    <ChevronDown strokeWidth={1.75} size={14} aria-hidden="true" />
                  ) : (
                    <ChevronRight strokeWidth={1.75} size={14} aria-hidden="true" />
                  )}
                  <span className={styles.mapGroupName}>
                    {/* L11-8 (4 Dec 2026): a site bed manager's map holds its own site's wards, so the group
                        is titled by the site; "South Metro" is the region's figure on the rail. */}
                    <SpelledCodes text={model.site ? `${model.site.code} site` : group.service} />
                  </span>
                  <span className={styles.muted}>
                    {group.wards.length} {group.wards.length === 1 ? "ward" : "wards"}
                  </span>
                  <span className={styles.mapGroupFigures}>
                    <b>{ready}</b> ready ·{" "}
                    {beds > 0 ? (
                      <>
                        <b>{occupancyText({ beds, inUse })}</b> in use
                      </>
                    ) : (
                      NO_BEDS_TEXT
                    )}{" "}
                    · {closed} closed
                    {unknownWards ? ` · ${unknownWards}` : ""}
                  </span>
                </button>
              </h3>
              <div id={panelId} hidden={!isOpen} className={styles.mapGrid}>
                {group.wards.map((ward) => (
                  <span key={ward.unit.id} className={ageStyles.cell}>
                    <WardCard
                      ward={ward}
                      row={rowOf.get(ward.unit.id)}
                      now={now}
                      extra={extras.get(ward.unit.id)}
                      staffRequested={staffAsked(ward.unit.id)}
                      dimmed={!matches(ward.unit.id)}
                      selected={ward.unit.id === selectedUnitId}
                      onSelect={() => onSelectWard(ward.unit.id)}
                    />
                    <WardCountAge
                      unit={ward.unit}
                      now={now}
                      onAsk={onAskWard}
                      askedAt={askedToConfirm?.(ward.unit)}
                      ageSaid
                    />
                  </span>
                ))}
              </div>
            </section>
          );
        })}
        {/* An empty service is said in words, never dropped: a missing service reads as no such
            beds exist (census §8 and the old network table's sentence). It sits at the map's foot,
            after every service with wards (wave 4 mock-ups). A site bed manager's map holds its own
            site only; the other services are in Other sites. */}
        {model.site
          ? null
          : model.mapGroups
              .filter(
                (group) =>
                  group.wards.length === 0 &&
                  !model.notLoaded.some((unit) => unitHealthService(unit) === group.service),
              )
              .map((group) => (
                <p key={group.service} className={styles.mapEmpty}>
                  <SpelledCodes text={`${group.service} has no inpatient unit reporting to this board.`} />
                </p>
              ))}
      </div>
      {/* "Every ward as a table" left the foot (wave 4 mock-ups): All wards is in the menu. */}
    </Card>
  );
}

/** What a ward's squares and note line need beyond its bed partition. */
export type WardExtra = {
  /** Discharges due later today and not held up: the hatched "may move" squares. */
  dischargesToday: number;
  /** Held up, due by tomorrow (the rail's window), so the ward notes add up to the rail's figure. */
  heldUp: number;
  /** Closed beds past their review time, in warning words ("Bed 22 past review"). */
  pastReview: number[];
  /** Tonight's intake hours, "Admits 22:00 to 05:00". */
  intake?: string;
};

/**
 * Per ward: discharges today (the shared `isLeavingToday` rule, which leaves out held-up releases),
 * held up by tomorrow, closed beds past review and tonight's intake window. The last two were their
 * own cards before wave 4; they now sit on the ward's note line.
 */
export function wardExtras(
  units: readonly Unit[],
  releases: readonly BedRelease[],
  now: number,
  admissions: readonly Admission[] = [],
): Map<string, WardExtra> {
  const extras = new Map<string, WardExtra>();
  const of = (unitId: string) => {
    let extra = extras.get(unitId);
    if (!extra) {
      extra = { dischargesToday: 0, heldUp: 0, pastReview: [] };
      extras.set(unitId, extra);
    }
    return extra;
  };
  const ids = new Set(units.map((unit) => unit.id));
  for (const release of releases) {
    if (ids.has(release.unitId) && isLeavingToday(release, now)) of(release.unitId).dischargesToday += 1;
  }
  // REG-134: a stay with only a discharge date is leaving too, as the bed meeting agenda lists it.
  for (const stay of datedStaysLeavingToday(admissions, releases, now)) {
    if (ids.has(stay.unitId)) of(stay.unitId).dischargesToday += 1;
  }
  const own = releases.filter((release) => ids.has(release.unitId));
  for (const [unitId, count] of heldUpByTomorrow(own, now).byUnit) of(unitId).heldUp = count;
  for (const { unit, mark } of closedBedsPastReview(units, now)) of(unit.id).pastReview.push(mark.bedNumber);
  for (const { unit, intake } of tonightIntakeWindowList(units, now).set)
    of(unit.id).intake = `Admits ${formatInstant(intake.from)} to ${formatInstant(intake.to)}`;
  return extras;
}

/**
 * A ward's squares under the current ready rule. Since D-179 item 8 (PR C) `bedStates().ready` no
 * longer counts a bed being made ready: those are `beingMadeReady`, drawn hollow beside Ready, and
 * the strip still sums to the ward's beds. The solid squares are the ready figure.
 */
export function wardSquareCounts(ward: BedMapWard, dischargesToday: number) {
  return bedSquareCounts({
    beds: ward.unit.beds,
    ready: ward.ready,
    beingMadeReady: ward.beingMadeReady,
    dischargesToday,
    closed: ward.closed,
  });
}

/** The ward's note line, in the shared order (bed-squares.md v1). */
export function wardNotes(
  ward: BedMapWard,
  row: NetworkWardRow | undefined,
  now: number,
  extra: WardExtra | undefined,
  staffRequested?: string,
): BedSquaresNote[] {
  const stale = row !== undefined && !isConfirmationFresh(row.unit, now);
  // Josh's fifth notes (8 Nov 2026): a count confirmed unchanged shift after shift is flagged here.
  const sameShifts = (ward.unit.allocatable as CountedFigure).unchangedShifts ?? 0;
  // BL-32 (D-721): a recent count says its age too, in quiet ink; an old one keeps its amber mark.
  const age: BedSquaresNote[] = stale
    ? []
    : [{ text: `Count ${bedCountAgeWords(Math.max(0, now - ward.unit.allocatable.confirmedAt))} old` }];
  return [
    ...age,
    ...bedSquaresNotes({
      closedToAdmissions: wardClosedLine(ward.unit),
      staleFor: stale ? durMinutes(Math.max(0, now - row.confirmedAt)) : undefined,
      dischargesToday: extra?.dischargesToday ?? 0,
      heldUp: extra?.heldUp ?? 0,
      pulled: ward.pulled,
      prep: ward.pendingPreparation,
      closed: ward.closed,
      onLeave: ward.onLeave,
      absent: ward.absent,
      staffRequested,
      extra: [
        ...(sameShifts >= UNCHANGED_SHIFTS_LISTED
          ? [{ text: `Same count ${sameShifts} shifts`, tone: "warning" as const }]
          : []),
        ...(extra?.pastReview ?? []).map((bed) => ({ text: `Bed ${bed} past review`, tone: "warning" as const })),
        ...(extra?.intake ? [{ text: extra.intake }] : []),
      ],
    }),
  ];
}

function WardCard({
  ward,
  row,
  now,
  extra,
  dimmed,
  selected,
  onSelect,
  staffRequested,
}: {
  ward: BedMapWard;
  staffRequested?: string;
  extra: WardExtra | undefined;
  row: NetworkWardRow | undefined;
  now: number;
  dimmed: boolean;
  selected: boolean;
  onSelect: () => void;
}) {
  const detailId = useId();
  // Wave 4 (D-191, ruling 7): the shared bed squares. The ready figure leads the head (zero is 0,
  // Josh 3 Nov 2026), the neutral cohort and lock tag sits right, the squares take one line, and
  // the note line shows only what needs a look; held up is said there, never as a colour.
  return (
    <button
      type="button"
      className={`${styles.wardCard}${dimmed ? ` ${styles.dimmed}` : ""}`}
      aria-haspopup="dialog"
      // The card is named by its own text (WCAG 2.5.3, label in name): a shorter "Open <ward>" name
      // failed the label-in-name check, because the figures are visible text inside the button.
      data-unit-id={ward.unit.id}
      data-testid={`capacity-map-ward-${ward.unit.id}`}
      data-selected={selected ? "" : undefined}
      onClick={onSelect}
    >
      <span className={styles.wardName}>
        <SpelledCodes text={ward.unit.name} />
      </span>{" "}
      <Badge size="sm" className={styles.wardTag}>
        {bedSquaresTag(ward.unit)}
      </Badge>{" "}
      <span id={detailId} className={styles.cardDetail}>
        <BedSquares
          figure="lg"
          counts={wardSquareCounts(ward, extra?.dischargesToday ?? 0)}
          // D-179 item 8 (PR C): a bed being made ready is not Ready; it is drawn hollow beside it and
          // named on the note line.
          notes={wardNotes(ward, row, now, extra, staffRequested)}
          testId={`capacity-map-squares-${ward.unit.id}`}
        />
      </span>
    </button>
  );
}
