"use client";

// Redesign (approved 31 Oct 2026): the kit's segmented filters and select, names that wrap, and a
// phone that opens on the first 8 beds, then Show more.

// The bed board's middle column: the bed grid with its filter, order and legend, and the people
// count beneath it. Split out of ward-board.tsx to keep that file under the line cap; WardBoard
// still owns every value and passes it in.
import { wardClosedLine } from "@/components/ward-management/ward-closure";
import { useRovingTileGrid } from "@/components/ward-management/ward/use-roving-tile-grid";
import { holdLiveRowPress } from "../ward-live-row-press";
import { NOT_BACK_FROM_LEAVE } from "@/components/ward-management/ward-model-leave";
import { ArrowDownUp } from "lucide-react";
import { STAY_BANDS } from "@/components/ward-management/ward-admissions";
import { DATE_MOVED, eddMovedBadge } from "@/components/ward-management/ward/ward-bed-tone";
import { BED_STATE_LABELS } from "@/components/ward-management/ward-bed-states";
import type { Unit } from "@/components/ward-management/ward-model";
import { wardScrollBehavior } from "@/components/ward-management/ward-scroll";
import styles from "./board.module.css";
import { BAND_CLASS, tileClassName } from "./ward-board-tile-class";
import {
  BOARD_FILTERS,
  BOARD_FILTER_LABELS,
  BOARD_ORDERS,
  BOARD_ORDER_LABELS,
  BOARD_ORDER_NOTES,
  tileDomId,
  type BoardFilter,
  type BoardOrder,
  type Occupant,
  type Tile,
} from "./ward-board-model";

import { type Dispatch, type SetStateAction } from "react";
import { createPortal } from "react-dom";
import { Menu, Segmented, ShowMoreRow, StatusGlyph, type WfTone } from "@/components/wf";
import { CriteriaLedTag } from "@/components/ward-management/ward/ward-criteria-led-tag";
import type { GridBed } from "./ward-board-grid-beds";
import { BedSquare, BedSquares, bedSquaresNotes, bedSquaresTag } from "@/components/ward-management/bed-squares";
import redesign from "./ward-board-panels.module.css";
import { ReadmissionFlag } from "@/components/ward-management/ward-readmission-flag";
import { useShowAll } from "@/components/ward-management/use-printing";

/** Redesign (Josh, 30 Oct): a phone opens on this many beds, then Show more (owner rule: long lists fold). */
const PHONE_TILE_CAP = 8;

/** The Grid key's bed marks: the same glyphs and words as the tiles. */
const BED_MARKS: readonly { tone: WfTone; label: string }[] = [
  { tone: "danger", label: "Held up" },
  { tone: "warning", label: "Past date or away at an ED" },
  { tone: "info", label: "Moving" },
  { tone: "neutral", label: "On leave" },
  { tone: "success", label: "Ready" },
  { tone: "closed", label: "Closed" },
];

/** A Grid tile's top row, as Picture draws it: the bed's square and number, its tags, its mark. */
function GridBedTop({ bed }: { bed: GridBed }) {
  return (
    <span className={redesign.gridTop}>
      <span className={redesign.gridNumber}>
        <BedSquare state={bed.square} className={redesign.gridSquare} />
        <span className="sr-only">Bed </span>
        <b>{bed.number}</b>
      </span>{" "}
      {bed.sameNameUmrn !== undefined ? <span className={redesign.gridSameName}>Same name</span> : null}{" "}
      {bed.criteriaTag ? (
        <CriteriaLedTag
          chip={bed.criteriaTag}
          bare={bed.bareTag}
          title={`${bed.criteriaTag.label} (${bed.criteriaTag.short})`}
        />
      ) : null}
      {bed.glyph ? <StatusGlyph tone={bed.glyph} size={10} /> : null}
    </span>
  );
}

export function WardBoardGridColumn({
  embedded,
  gridBeds,
  bedFilter,
  bedOrder,
  chooseFilter,
  closeDetail,
  filterCounts,
  filteredTiles,
  cardNameByKey,
  isPhone,
  occupantByKey,
  readmissionByAdmission,
  occupants,
  orderedTiles,
  selectedKey,
  setBedOrder,
  setSelectedKey,
  tileIndexMap,
  tileMatchesFilter,
  tiles,
  unit,
}: {
  /** Ward page Grid view: no heading of its own, and the desktop controls go to the card head. */
  embedded?: { controlsSlot: HTMLElement | null };
  /** Ward page Grid view: the page's own bed for each tile, by tile key. */
  gridBeds?: ReadonlyMap<string, GridBed>;
  bedFilter: BoardFilter;
  bedOrder: BoardOrder;
  /** Sets the filter, and closes a chosen bed the new filter would hide. */
  chooseFilter: (filter: BoardFilter) => void;
  closeDetail: () => void;
  filterCounts: Record<BoardFilter, number>;
  filteredTiles: Tile[];
  /** Lead line per occupied tile: the surname, so a bed is found without opening every card. */
  cardNameByKey: Map<string, string>;
  /** Phone: the filters and order fold into one row of two controls (D-77 change 10, option B). */
  isPhone: boolean;
  occupantByKey: Map<string, Occupant>;
  /** Feature 29: the ward's copy of the 28 day readmission flag, by stay. Absent when none. */
  readmissionByAdmission?: ReadonlyMap<string, { dischargedAt: number; daysBefore: number }>;
  occupants: Occupant[];
  orderedTiles: Tile[];
  selectedKey: string | null;
  setBedOrder: Dispatch<SetStateAction<BoardOrder>>;
  setSelectedKey: Dispatch<SetStateAction<string | null>>;
  tileIndexMap: Map<Tile, number>;
  tileMatchesFilter: (tile: Tile, filter: BoardFilter) => boolean;
  tiles: Tile[];
  unit: Unit;
}) {
  const [showAllBeds, setShowAllBeds] = useShowAll();
  // Redesign: on a phone only the first beds the filter keeps are drawn until Show more; a chosen bed
  // past the fold stays drawn so its sheet and the focus return still have a tile.
  const capped = isPhone && !showAllBeds;
  const drawnKeys = new Set<string>();
  for (const tile of orderedTiles) {
    if (!tileMatchesFilter(tile, bedFilter)) continue;
    if (!capped || drawnKeys.size < PHONE_TILE_CAP || tile.key === selectedKey) drawnKeys.add(tile.key);
  }
  // F16: the grid is one Tab stop; the arrow keys move between the beds drawn.
  const bedGrid = useRovingTileGrid([...drawnKeys]);
  const foldedCount = filteredTiles.length - drawnKeys.size;
  const bedsClass = `${styles.beds} ${redesign.beds}`;
  const countText = (filter: BoardFilter) => (filterCounts[filter] === 0 ? "none" : filterCounts[filter]);
  // MU5 (Josh, 5 Nov 2026): the toolbar's Order is three kit segments with short names. The phone
  // keeps its sort icon over the browser's own select, with the long names.
  const BOARD_ORDER_SHORT: Record<BoardOrder, string> = {
    stay: "Longest stay",
    leaving: "Soonest to leave",
    recorded: "Bed order",
  };
  // Wave 4 (D-191, notes 10, A5-09): on a phone the bed squares head the sheet, from the same tiles.
  // A bed being made ready is an empty tile with `preparing`; it is drawn hollow, never as Ready,
  // matching the hero and the Ready filter.
  const kinds = { ready: 0, prep: 0, use: 0, closed: 0, pulled: 0 };
  for (const tile of tiles) {
    if (tile.kind === "empty") {
      if (tile.preparing) kinds.prep += 1;
      else kinds.ready += 1;
    } else if (tile.kind === "closed" || tile.kind === "blocked") kinds.closed += 1;
    else kinds.use += 1;
    if (tile.kind === "waiting") kinds.pulled += 1;
  }
  const desktopBar = (
    <div className={redesign.boardBar}>
      <Segmented<BoardFilter>
        label="Narrow Bed board"
        size={embedded ? "sm" : "md"}
        value={bedFilter}
        onChange={chooseFilter}
        items={BOARD_FILTERS.map((filter) => ({
          id: filter,
          label: BOARD_FILTER_LABELS[filter],
          count: countText(filter),
        }))}
      />
      <Segmented<BoardOrder>
        label="Sort beds"
        size="sm"
        value={bedOrder}
        onChange={setBedOrder}
        items={BOARD_ORDERS.map((order) => ({ id: order, label: BOARD_ORDER_SHORT[order] }))}
      />
    </div>
  );
  const boardBar = embedded
    ? embedded.controlsSlot
      ? createPortal(desktopBar, embedded.controlsSlot)
      : null
    : desktopBar;
  return (
    <div className={styles.gridColumn}>
      {/* ✅ **THE GRID HAD NO HEADING AT ALL** — measured across the whole component, not inferred.
                The drawing names it, and a grid of twenty tiles with nothing above it is unreachable
                for anybody navigating this screen by heading. */}
      <header className={`${styles.sectionHeading} ${redesign.gridHead}`} hidden={embedded ? true : undefined}>
        <h2 id="ward-board-beds-heading">Every bed, and who is in it</h2>
        <span className={`${styles.sectionCount} ${redesign.gridCount}`}>
          Showing {drawnKeys.size} of {tiles.length} beds
        </span>
      </header>
      {isPhone ? (
        <>
          <BedSquares
            counts={{ ready: kinds.ready, prep: kinds.prep, free: 0, use: kinds.use, closed: kinds.closed }}
            tag={bedSquaresTag(unit)}
            notes={bedSquaresNotes({
              closedToAdmissions: wardClosedLine(unit),
              pulled: kinds.pulled,
              closed: kinds.closed,
            })}
            figure="lg"
            className={redesign.phoneSquares}
            testId="ward-board-squares"
          />
          {/* Wave 4 (notes 10, A5-09): kit chips (40 px) and a 44 px sort button replace the two
              browser selects, 16 px clear of the sheet edge. */}
          <div className={redesign.phoneBar}>
            <Segmented<BoardFilter>
              label="Show"
              size="md"
              value={bedFilter}
              onChange={chooseFilter}
              items={BOARD_FILTERS.map((filter) => ({
                id: filter,
                label: filter === "all" ? "All" : BOARD_FILTER_LABELS[filter],
                count: countText(filter),
              }))}
            />
            <Menu
              label="Sort beds"
              align="end"
              items={BOARD_ORDERS.map((order) => ({
                id: order,
                label: BOARD_ORDER_LABELS[order],
                checked: order === bedOrder,
                checkable: "radio" as const,
                onSelect: () => setBedOrder(order),
              }))}
              trigger={(props) => (
                <button {...props} type="button" className={redesign.phoneSortButton} aria-label="Sort beds">
                  <ArrowDownUp size={20} strokeWidth={1.75} aria-hidden="true" />
                </button>
              )}
            />
          </div>
        </>
      ) : (
        // Final polish (31 Oct 2026): the filters as the kit's segmented control and Order as the
        // kit's select, as the other redesigned pages, in place of the board's black pills.
        boardBar
      )}
      {/* The legend explains the shades. It is not what makes the board readable without colour —
              the day count on every tile does that — it just saves a reader working the ranges out. */}
      {embedded ? null : (
        <ul className={styles.legend} data-testid="ward-board-legend">
          {STAY_BANDS.map((band) => (
            <li key={band.id} className={styles.legendItem}>
              <span className={`${styles.legendSwatch} ${BAND_CLASS[band.id]}`} aria-hidden="true" />
              <span className="sr-only">Stay length: </span>
              {band.label}
            </li>
          ))}
          <li className={styles.legendItem}>
            <span className={`${styles.legendSwatch} ${styles.legendSwatchPast}`} aria-hidden="true">
              <StatusGlyph tone="warning" size={10} className={styles.legendGlyph} />
            </span>
            <span className="sr-only">Warning: </span>
            Past the ward&apos;s own expected date
          </li>
          {/* Listed beside the stay bands because a reader counting fillable beds needs to know
                this tile exists. The tile says so in words on its own face too — this is the index,
                not the explanation. */}
          <li className={styles.legendItem}>
            <span className={`${styles.legendSwatch} ${styles.legendSwatchBlocked}`} aria-hidden="true">
              <StatusGlyph tone="closed" size={10} className={styles.legendGlyph} />
            </span>
            <span className="sr-only">Out of service: </span>
            Out of service — not fillable
          </li>
          {/* Task B. Same reasoning as the blocked entry just above: the tile itself says
                "Closed" in words, this is only the index. (The `Held` style names predate the
                2026-09-01 ruling that renamed this box Closed; "Held" now means a leave bed only.) */}
          <li className={styles.legendItem}>
            <span className={`${styles.legendSwatch} ${styles.legendSwatchHeld}`} aria-hidden="true">
              <StatusGlyph tone="neutral" size={10} className={styles.legendGlyph} />
            </span>
            <span className="sr-only">{BED_STATE_LABELS.closed}: </span>
            Empty, not offered — not fillable
          </li>
        </ul>
      )}

      {/*
       * THE TILES ARE NOW BUTTONS, and two things follow that are not negotiable.
       *
       * **The print restore.** `globals.css`'s print reset carries `header, nav, button {
       * display: none !important }`, so an unrestored tile button vanishes from paper and the
       * printed board is an empty grid — the exact defect this branch spent today fixing on
       * four other surfaces. `board.module.css`'s print block forces `.bed` back to
       * `display: flex !important`; a class selector outranks the bare element selector, so the
       * restore holds without touching the global reset.
       *
       * **No bed identity of its own.** Only a tile the Ward page paired with one of its beds
       * (`gridBeds`) shows that bed's number. Otherwise the button's accessible name is the tile's own content — a
       * day count, or the word Ready / Pulled / Closed / Out of service — and never an ordinal. Nothing
       * numbers these tiles and nothing may. The chosen presentation order changes only the
       * scan order; “Recorded order” restores the source order and none is a floor plan.
       */}
      {/* 🔴 **`<ul>`, NOT `<ol>` — THE GRID ASSERTS NO ORDER BECAUSE IT HAS NONE.** The rule at
                the top of this component says a tile carries no bed identity and that nothing here
                ever has an ordinal to print. `buildTiles` pushes occupants in seed order and then
                `blocked-n`, `closed-n`, `empty-n` — **counts rendered as tiles, with keys that are
                literally `empty-3`.** Reordering two of them changes nothing a reader could read, so
                an ordered list was claiming what the data cannot support.

                ⚠️ **An `<ol>` supplies a position IMPLICITLY**, with no `aria-posinset` anywhere — which
                is how a census of those two attribute names once reported this defect absent from the
                codebase while the grid was it. **Still a list: the tile count is real and a screen
                reader should keep it. Unordered, not unlisted.**

                ⚠️ **The board's other lists are a different matter and were left alone** — the
                destinations and people lists ARE ordered and say so in visible prose. */}
      <ul className={bedsClass} data-testid="ward-board-beds" aria-label="Beds on this ward" {...bedGrid.listProps}>
        {orderedTiles.map((tile) => {
          const index = tileIndexMap.get(tile) ?? tiles.indexOf(tile);
          const selected = tile.key === selectedKey;
          const tileOccupant = occupantByKey.get(tile.key);
          // R2-3-18 (D-703): the bed card's own "Date moved" mark, short on the tile and spoken in full.
          const dateMoved = tileOccupant
            ? eddMovedBadge(tileOccupant.dischargeDateMoves, tileOccupant.dischargeDriftDays)
            : null;
          const bed = gridBeds?.get(tile.key);
          return (
            <li
              key={tile.key}
              className={styles.bedSlot}
              data-testid={`ward-board-bed-${index + 1}`}
              data-bed-kind={tile.kind}
              hidden={!drawnKeys.has(tile.key)}
            >
              <button
                type="button"
                id={tileDomId(tile.key)}
                className={tileClassName(tile, selected)}
                {...(drawnKeys.has(tile.key) ? bedGrid.tileProps(tile.key) : {})}
                data-act={bed?.glyph === "danger" ? "true" : undefined}
                aria-pressed={selected}
                aria-controls={selected ? "ward-board-detail" : undefined}
                onPointerDown={holdLiveRowPress}
                onClick={() => {
                  if (selected) return closeDetail();
                  setSelectedKey(tile.key);
                  // Layout sweep WARD-05: on a tablet the record sits under the whole grid, out of
                  // sight, so bring it into view once it has rendered.
                  if (!isPhone)
                    requestAnimationFrame(() => {
                      const detail = document.getElementById("ward-board-detail");
                      if (detail && detail.getBoundingClientRect().top > window.innerHeight)
                        detail.scrollIntoView({ behavior: wardScrollBehavior(), block: "start" });
                    });
                }}
              >
                {bed ? <GridBedTop bed={bed} /> : null}
                {tile.kind === "occupied" && (
                  <>
                    {/* UX audit, 21 Oct 2026 (Josh approved): the person leads the card. */}
                    {cardNameByKey.has(tile.key) && (
                      <span
                        className={`${styles.bedName} ${redesign.bedName}`}
                        data-testid={`ward-board-bed-${index + 1}-name`}
                      >
                        {cardNameByKey.get(tile.key)}
                      </span>
                    )}
                    {/* UX review (D-270): the name leads; the stay is the second line at body size,
                        and "Occupied" goes, since a tile with a name is occupied. */}
                    <span className={`${styles.bedFigureRow} ${styles.nameFirstFigureRow}`}>
                      <span
                        className={`${styles.days} ${styles.stayLine}`}
                        data-testid={`ward-board-bed-${index + 1}-days`}
                      >
                        {tileOccupant?.dayNumber === 1 ? (
                          "Today"
                        ) : (
                          <>
                            {tile.days}
                            <span className={styles.daysUnit}> day{tile.days === 1 ? "" : "s"}</span>
                          </>
                        )}
                      </span>{" "}
                      {tileOccupant !== undefined && (
                        <span className={styles.bedWho}>
                          {tileOccupant.sex} · {tileOccupant.homeRegion ?? "home region not recorded"}
                        </span>
                      )}
                    </span>
                    {/* The stay band as four steps, the legend's own scale. Audit two #59 (P54): the day
                        count above says the stay in words, so the band word ("Over 3 months") left
                        the tile; nothing is carried by the bar alone. */}
                    <span className={styles.stayBar} data-band={tile.bandId ?? "none"} aria-hidden="true">
                      <span />
                      <span />
                      <span />
                      <span />
                    </span>
                    {/* On its own line, so the number that tells two people apart is never cut off. */}
                    {bed?.sameNameUmrn ? <span className={redesign.gridNote}>{bed.sameNameUmrn}</span> : null}
                    {bed?.note ? (
                      <span
                        className={redesign.gridNote}
                        data-look={bed.look ? "true" : undefined}
                        data-testid={`ward-board-bed-${index + 1}-note`}
                      >
                        {bed.note}
                      </span>
                    ) : null}
                    {!bed && tile.pastDate && (
                      <span className={styles.pastMark} data-testid={`ward-board-bed-${index + 1}-past`}>
                        <StatusGlyph tone="warning" size={10} className={styles.statusGlyph} /> <span>Past date</span>
                      </span>
                    )}
                    {dateMoved && (
                      <span
                        className={styles.awayMark}
                        title={dateMoved}
                        data-testid={`ward-board-bed-${index + 1}-date-moved`}
                      >
                        {DATE_MOVED}
                        <span className="sr-only">{dateMoved.slice(DATE_MOVED.length)}</span>
                      </span>
                    )}
                    {/* Words, never a fill or a colour — the same rule the past-date badge
                            above follows, and for the same reader: greyscale, forced-colors, or
                            paper. The short form is what fits the tile; the full sentence, including
                            that the bed is still theirs, is in the person panel.

                            ⚠️ **This said "a 390px tile" too — same error as the band-label comment
                            above, and the same direction.** The tile is 80px on a phone, not 390px.
                            **Two comments in one component carried the same wrong width**, which is
                            how a number gets believed: it was consistent with itself. */}
                    {/* D-115 item 4: red, as the ward screen shows it (D-38). Never read as approved leave. */}
                    {!bed && tile.absentWithoutLeave && !tile.absenceVoluntary && (
                      <span className={styles.pastMark} data-testid={`ward-board-bed-${index + 1}-awol`}>
                        <StatusGlyph tone="danger" size={10} className={styles.statusGlyph} />{" "}
                        <span>Absent without leave</span>
                      </span>
                    )}
                    {/* D-493: a voluntary patient's absence, amber and never the red mark. */}
                    {!bed && tile.absenceVoluntary && (
                      <span className={styles.awayMark} data-testid={`ward-board-bed-${index + 1}-absent-voluntary`}>
                        <StatusGlyph tone="warning" size={10} className={styles.statusGlyph} />{" "}
                        <span>{NOT_BACK_FROM_LEAVE}</span>
                      </span>
                    )}
                    {tile.notBackFromLeave && (
                      <span className={styles.pastMark} data-testid={`ward-board-bed-${index + 1}-not-back`}>
                        <StatusGlyph tone="warning" size={10} className={styles.statusGlyph} />{" "}
                        <span>{NOT_BACK_FROM_LEAVE}</span>
                      </span>
                    )}
                    {/* Clinical sitting 26 Dec 2026, Q8: amber, because red is kept for things due or overdue. */}
                    {tile.inUse && (
                      <span className={styles.pastMark} data-testid={`ward-board-bed-${index + 1}-in-use`}>
                        <StatusGlyph tone="warning" size={10} className={styles.statusGlyph} />{" "}
                        <span>{tile.inUse}</span>
                      </span>
                    )}
                    {/* Feature 29 (Josh, 9 Nov 2026): the ward's copy of the readmission flag. The
                        tile is itself a button, so the detail is hover and screen-reader text. */}
                    {tileOccupant && readmissionByAdmission?.has(tileOccupant.admissionId) ? (
                      <ReadmissionFlag
                        flag={readmissionByAdmission.get(tileOccupant.admissionId) ?? null}
                        expandable={false}
                        wardCopy
                        testId={`ward-board-bed-${index + 1}-readmission`}
                      />
                    ) : null}
                    {!bed && tile.awayAtEd && (
                      <span className={styles.awayMark} data-testid={`ward-board-bed-${index + 1}-away`}>
                        <StatusGlyph tone="info" size={10} className={styles.statusGlyph} /> <span>At ED</span>
                      </span>
                    )}
                  </>
                )}
                {/* Rule 2 on screen: taken, but nobody is in it yet — the ruled Pulled box. */}
                {tile.kind === "waiting" && (
                  <>
                    <span className={styles.bedState}>{BED_STATE_LABELS.pulled}</span>
                    <span className={styles.bedNote}>
                      {bed?.pulledFor ? `For ${bed.pulledFor}` : "The ward has already given this bed away."}
                    </span>
                    {bed?.pulledFor && bed.note ? <span className={redesign.gridNote}>{bed.note}</span> : null}
                  </>
                )}
                {/* Rule 1 on screen for the third bed state: the words say it, not the fill. A
                        coordinator reading this board in greyscale, in forced-colors, or on paper
                        must still be able to tell an unfillable bed from a fillable one, and "Out of
                        service" is what does that — the hatched fill only makes it quicker. */}
                {tile.kind === "blocked" && (
                  <>
                    <span className={styles.bedState}>Out of service</span>
                    <span className={styles.bedNote}>Not fillable today.</span>
                  </>
                )}
                {/* Task B on screen: physically empty, but not one of the beds this ward is
                        offering — the ruled Closed box, a different fact from Ready (fillable now)
                        and from "Out of service". The word is what makes it unambiguous; the dotted
                        edge and dot pattern only make it quicker to spot. */}
                {tile.kind === "closed" && (
                  <>
                    <span className={styles.bedState}>{BED_STATE_LABELS.closed}</span>
                    <span className={styles.bedNote}>Empty, not offered.</span>
                    {bed?.note ? <span className={redesign.gridNote}>{bed.note}</span> : null}
                  </>
                )}
                {tile.kind === "empty" &&
                  (tile.preparing ? (
                    <>
                      <span className={styles.bedState}>{BED_STATE_LABELS.beingMadeReady}</span>
                      <span className={styles.bedNote}>Empty, not ready yet.</span>
                    </>
                  ) : (
                    <>
                      <span className={styles.bedState}>Ready</span>
                      <span className={styles.bedNote}>Empty and offered.</span>
                    </>
                  ))}
                {/* Selection in WORDS, beside the heavier edge that carries it visually. A sheet
                        that has made no decision must not show a filled element — a fill reads as a
                        decision taken — and a weight alone is a mark a greyscale reader can miss. */}
                {selected && <span className={styles.selectedMark}>Selected</span>}
              </button>
            </li>
          );
        })}
      </ul>
      {foldedCount > 0 || (isPhone && showAllBeds) ? (
        // Audit four #44: the kit words, and the fold closes again.
        <ShowMoreRow
          onClick={() => setShowAllBeds((open) => !open)}
          expanded={showAllBeds}
          total={filteredTiles.length}
        />
      ) : null}
      {filteredTiles.length === 0 && <p className={styles.filterEmpty}>No bed matches this filter.</p>}

      {/*
       * The arithmetic a ward can do in its head, kept ON SCREEN even though the per-person list
       * has moved to the slide-out and the printed sheet. "18 of this ward's 20 beds are taken"
       * beside a grid of 20 tiles is the check that catches a panel fed the wrong collection —
       * the sibling panel that shipped "Kimberley 28 people" on a twenty-bed ward this morning
       * was invisible in a list and would have been obvious here. Both numbers come from the
       * same two values the grid and the printed list are built from, so no third figure exists
       * to drift.
       */}
      <p className={styles.occupancy} data-testid="ward-board-people-count">
        {occupants.length} of this ward&apos;s {unit.beds} bed{unit.beds === 1 ? "" : "s"}{" "}
        {occupants.length === 1 ? "is" : "are"} taken.{" "}
        {gridBeds && bedOrder === "recorded" ? "Beds in number order." : BOARD_ORDER_NOTES[bedOrder]}
        {/* Ward page Grid (review fix): one footnote, not two split by a divider. */}
        {embedded ? " Any diagnosis shown is tentative: a broad category, not one this ward has confirmed." : null}
      </p>
      {/*
       * THE LINE THAT QUALIFIES EVERY DIAGNOSIS ON THIS PAGE, and it replaced — deliberately,
       * on 2026-08-29 — the sentence that used to stand here saying the record held none.
       *
       * The owner reversed that decision ("It can give a tentative diagnosis. This is because
       * most referrals will require a diagnosis"), so the honest line is no longer about an
       * absence; it is about what the values ARE. It stays in exactly this position, under the
       * grid rather than inside the slide-out, for the reason the old line was put here: it is
       * on the page whether or not anybody has selected a tile, and it prints.
       *
       * It is the ONE place the qualification is stated in full, and every per-person line
       * repeats the word "tentative" rather than relying on a reader having scrolled past this.
       */}
      {embedded ? (
        <div className={redesign.gridKey} data-testid="ward-board-legend">
          <span className={redesign.gridKeyTitle} id="ward-grid-key-stay">
            Length of stay
          </span>
          <ul aria-labelledby="ward-grid-key-stay">
            {STAY_BANDS.map((band) => (
              <li key={band.id}>
                <span className={`${styles.stayBar} ${styles.legendBar}`} data-band={band.id} aria-hidden="true">
                  <span />
                  <span />
                  <span />
                  <span />
                </span>
                {band.label}
              </li>
            ))}
          </ul>
          <span className={redesign.gridKeyTitle} id="ward-grid-key-marks">
            Bed marks
          </span>
          <ul aria-labelledby="ward-grid-key-marks">
            {BED_MARKS.map((mark) => (
              <li key={mark.label}>
                <StatusGlyph tone={mark.tone} size={9} />
                {mark.label}
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className={styles.peopleAbsence}>
          Any diagnosis shown is tentative: a broad category, not a diagnosis this ward has confirmed.
        </p>
      )}
    </div>
  );
}
