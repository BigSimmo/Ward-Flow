"use client";

/**
 * "Whose move" above the Waiting list on a laptop or tablet (the phone has the hero's Whose move band).
 * Item 76 (Josh, 19 Dec 2026, built from mock-up 76): the four owner tiles became one row of filter
 * chips, so each owner's count shows once. Each chip keeps the tile's wait bar, its act-now glyph
 * when a form is due or no bed fits, and one quiet "Longest" line: the group's longest wait and how
 * many are over 8h in ED. The bar's colour key sits at the row's end. A chip filters the list.
 */
import { splitDuration } from "@/components/ward-management/ward-clock";
import { H8, isOver8hInEd, WAIT_BANDS, type OwnerTile } from "./delays-board-model";
import { BandBar } from "./delays-board-parts";
import type { DelayOwnerId } from "./delays-derivations";
import { ChipGroup, FilterChip } from "@/components/wf";
import board from "./delays-board.module.css";
import styles from "./waiting-polish.module.css";

/** The chip's second line: the longest wait in the owner's group, and how many are over 8h in ED. */
function chipLongest(tile: OwnerTile): string | null {
  if (tile.rows.length === 0) return null;
  const longest = tile.rows.reduce((most, row) => Math.max(most, row.waited), 0);
  // BUGFIX (item 76): the hero's "over 8h in ED" rule, so the chip and the figure agree.
  const over8 = tile.rows.filter(isOver8hInEd).length;
  return `Longest ${splitDuration(longest)}${over8 > 0 ? ` · ${over8} over ${H8}` : ""}`;
}

export function WaitingOwnerTiles({
  tiles,
  pressed,
  onPress,
}: {
  tiles: OwnerTile[];
  pressed: DelayOwnerId | null;
  onPress: (owner: DelayOwnerId) => void;
}) {
  return (
    <section className={styles.ownChips} aria-labelledby="delays-owner-chips-label" data-testid="delays-owners">
      {/* BA-14 (front-end audit, 5 Nov 2026): a heading, so heading navigation reaches this group. */}
      <h2 id="delays-owner-chips-label" className={styles.ownChipsLabel}>
        Whose move
      </h2>
      <ChipGroup label="Whose move" labelledBy="delays-owner-chips-label">
        {tiles.map((tile) => {
          const longest = chipLongest(tile);
          // A control never carries the triangle, so an overdue owner's chip takes the neutral glyph.
          const overdue = tile.sub.tone === "danger" && tile.sub.count > 0;
          return (
            <FilterChip
              key={tile.owner}
              testId={`delays-owner-${tile.owner}`}
              pressed={pressed === tile.owner}
              onPressedChange={() => onPress(tile.owner)}
              count={tile.rows.length}
              tone={overdue ? "neutral" : undefined}
            >
              <span className={styles.ownChipText}>
                <span className={styles.ownChipTop}>
                  {tile.name}
                  <BandBar bands={tile.bands} className={styles.ownChipBar} />
                </span>
                {longest === null ? null : <span className={styles.ownChipLongest}>{longest}</span>}
                {overdue ? <span className="sr-only">{`, ${tile.sub.count} ${tile.sub.text}`}</span> : null}
              </span>
            </FilterChip>
          );
        })}
      </ChipGroup>
      <span className={styles.ownKeyBands} aria-hidden="true">
        {WAIT_BANDS.map((band, index) => (
          <span key={band}>
            <i className={board[`band${index}`]} />
            {band}
          </span>
        ))}
      </span>
    </section>
  );
}
