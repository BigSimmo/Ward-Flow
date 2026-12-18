"use client";

/**
 * The four "whose move" tiles above the Waiting table. Round 5 (Josh, 31 Oct 2026): clearer on a
 * laptop. Each tile says how long its longest wait is, names its key fact and how many are over 8h,
 * and one quiet key under the tiles says what the bar's colours mean and that a tile filters the
 * list. No coloured edges: tone is the status glyph by the fact. The phone keeps its sliding chips.
 */
import { splitDuration } from "@/components/ward-management/ward-clock";
import { H8, isOver8hInEd, WAIT_BANDS, waitBand, type OwnerTile } from "./delays-board-model";
import { BandBar, Glyph } from "./delays-board-parts";
import type { DelayOwnerId } from "./delays-derivations";
import { phoneRows } from "@/components/wf";
import { usePatientOf } from "@/components/ward-management/ward-patient-name";
import board from "./delays-board.module.css";
import waitingKeys from "./waiting.module.css";
import styles from "./waiting-polish.module.css";

export function WaitingOwnerTiles({
  tiles,
  pressed,
  isPhone,
  bannerOwner,
  onPress,
}: {
  tiles: OwnerTile[];
  pressed: DelayOwnerId | null;
  isPhone: boolean;
  /** The tile whose longest wait the hero banner already names, so the tile does not repeat it (V3-38). */
  bannerOwner?: DelayOwnerId | undefined;
  onPress: (owner: DelayOwnerId) => void;
}) {
  const patientOf = usePatientOf();
  return (
    <section
      // Phone (Josh, 31 Oct 2026): one sliding row with Home's fade, in place of two by two.
      className={`${board.card} ${phoneRows.chipRow} ${isPhone ? board.owners : styles.owners}`}
      aria-label="Whose move"
      data-ward-primitive="panel"
    >
      {/* BA-14 (front-end audit, 5 Nov 2026): a heading, so heading navigation reaches this group. */}
      <h2 className="sr-only">Whose move</h2>
      <div className={isPhone ? styles.ownContents : styles.ownGrid}>
        {tiles.map((tile) => {
          const longest = tile.rows.reduce((most, row) => Math.max(most, row.waited), 0);
          // Diagnosed issues W2 (Josh, 3 Nov 2026): each tile names who has waited longest, so the
          // coordinator sees the first person to act on before opening the group.
          const first = tile.rows.reduce<(typeof tile.rows)[number] | undefined>(
            (top, row) => (top === undefined || row.waited > top.waited ? row : top),
            undefined,
          );
          const pressedHere = pressed === tile.owner;
          // BUGFIX (item 76): the hero's "over 8h in ED" rule, so the tile and the figure agree.
          const over8 = tile.rows.filter(isOver8hInEd).length;
          return (
            <button
              key={tile.owner}
              type="button"
              className={`${board.own} ${phoneRows.chip} ${styles.own} ${tile.rows.length === 0 ? phoneRows.zero : ""}`}
              aria-pressed={pressed === tile.owner}
              onClick={() => onPress(tile.owner)}
              data-testid={`delays-owner-${tile.owner}`}
            >
              <span className={`${board.ownTop} ${waitingKeys.countFirst} ${styles.ownTop}`}>
                <b className={board.num}>{tile.rows.length}</b>
                <span className={board.ownName}>{tile.name}</span>
                {isPhone || tile.rows.length === 0 ? null : (
                  <span className={styles.ownCta} aria-hidden="true">
                    {pressedHere ? "Showing" : "Show"}
                  </span>
                )}
              </span>
              <BandBar bands={tile.bands} className={isPhone ? undefined : styles.ownBar} />
              {isPhone || first === undefined || bannerOwner === tile.owner ? null : (
                <span className={styles.ownFirst}>
                  <span className={styles.ownFirstLabel}>Longest</span>{" "}
                  <span className={styles.ownFirstName}>{patientOf(first.movement).formalName}</span>
                  {/* Note 8, issue 1 (Josh, 8-9 Nov 2026): the longest wait sits beside the person it
                      belongs to, toned by its band, so the tile reads in three short lines. */}
                  <b className={`${board.num} ${styles.ownLongest}`} data-band={waitBand(longest)}>
                    <span className="sr-only">waited </span>
                    {splitDuration(longest)}
                  </b>
                </span>
              )}
              {/* Audit 11 Oct 2026, phone: one count per chip; the glyph alone flags the sub fact. */}
              {isPhone ? (
                tile.sub.count > 0 ? (
                  <small>
                    <Glyph tone={tile.sub.tone} />
                    <span className="sr-only">{`${tile.sub.count} ${tile.sub.text}`}</span>
                  </small>
                ) : null
              ) : (
                <small className={styles.ownFacts}>
                  <span>
                    <Glyph tone={tile.sub.count > 0 ? tile.sub.tone : undefined} />
                    <b className={board.ownSubCount}>{tile.sub.count}</b>
                    {` ${tile.sub.text}`}
                  </span>
                  {tile.sub.text === `over ${H8}` || tile.sub.text === "waiting" || over8 === 0 ? null : (
                    <span>
                      <Glyph tone="warning" />
                      <b className={board.ownSubCount}>{over8}</b>
                      {` over ${H8}`}
                    </span>
                  )}
                </small>
              )}
            </button>
          );
        })}
      </div>
      {isPhone ? null : (
        <p className={styles.ownKey}>
          <span className={styles.ownKeyBands} aria-hidden="true">
            {WAIT_BANDS.map((band, index) => (
              <span key={band}>
                <i className={board[`band${index}`]} />
                {band}
              </span>
            ))}
          </span>
        </p>
      )}
    </section>
  );
}
