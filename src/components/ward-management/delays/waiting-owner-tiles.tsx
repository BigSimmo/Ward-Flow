"use client";

/**
 * "Whose move" above the Waiting list on a laptop or tablet (the phone has the hero's Whose move band).
 * A-21 (Josh, 26 Dec 2026): four equal boxes, in place of item 76's chips. Each has the owner, a large
 * count, the wait bar, then the group's longest wait and how many are over 8h in ED. The bar's colour
 * key sits under the boxes. A box filters the list.
 */
import { splitDuration } from "@/components/ward-management/ward-clock";
import { H8, isOver8hInEd, WAIT_BANDS, type OwnerTile } from "./delays-board-model";
import { BandBar } from "./delays-board-parts";
import type { DelayOwnerId } from "./delays-derivations";
import board from "./delays-board.module.css";
import styles from "./waiting-polish.module.css";

/** The box's last line: the longest wait in the owner's group, and how many are over 8h in ED. */
function tileLongest(tile: OwnerTile): string | null {
  if (tile.rows.length === 0) return null;
  const longest = tile.rows.reduce((most, row) => Math.max(most, row.waited), 0);
  // BUGFIX (item 76): the hero's "over 8h in ED" rule, so the chip and the figure agree.
  const over8 = tile.rows.filter(isOver8hInEd).length;
  return `Longest ${splitDuration(longest)}${over8 > 0 ? ` · ${over8} over ${H8.replace(" ", "\u00a0")}` : ""}`;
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
      <div className={styles.ownTiles} role="group" aria-labelledby="delays-owner-chips-label">
        {tiles.map((tile) => {
          const longest = tileLongest(tile);
          return (
            <button
              key={tile.owner}
              type="button"
              className={styles.ownTile}
              aria-pressed={pressed === tile.owner}
              onClick={() => onPress(tile.owner)}
              data-testid={`delays-owner-${tile.owner}`}
            >
              <span className={styles.ownTileTop}>
                {tile.name} <b>{tile.rows.length}</b>
              </span>
              <BandBar bands={tile.bands} unrecorded={tile.unrecorded} className={styles.ownTileBar} />
              {longest === null ? null : <span className={styles.ownTileLongest}>{longest}</span>}
              {tile.sub.tone === "danger" && tile.sub.count > 0 ? (
                <span className="sr-only">{`, ${tile.sub.count} ${tile.sub.text}`}</span>
              ) : null}
            </button>
          );
        })}
      </div>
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
