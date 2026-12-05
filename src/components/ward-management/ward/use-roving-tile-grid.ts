"use client";

import { useCallback, useState, type KeyboardEvent } from "react";

/**
 * One Tab stop for a grid of buttons (friction challenge K3). Only the active tile is in the Tab
 * order; the arrow keys, Home and End move between tiles. Enter and Space still open a tile, as a
 * button does. Up and Down go to the tile nearest above or below, so a wrapped grid moves as it looks.
 */
export function useRovingTileGrid(keys: readonly string[]) {
  const [active, setActive] = useState<string | null>(null);
  const current = active !== null && keys.includes(active) ? active : (keys[0] ?? null);

  const onKeyDown = useCallback((event: KeyboardEvent<HTMLElement>) => {
    const { key } = event;
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(key)) return;
    const tiles = Array.from(event.currentTarget.querySelectorAll<HTMLElement>("[data-roving-tile]"));
    const from = tiles.findIndex((tile) => tile === document.activeElement);
    if (from < 0 || tiles.length === 0) return;
    let to = from;
    if (key === "ArrowLeft") to = Math.max(0, from - 1);
    else if (key === "ArrowRight") to = Math.min(tiles.length - 1, from + 1);
    else if (key === "Home") to = 0;
    else if (key === "End") to = tiles.length - 1;
    else {
      const box = tiles[from]!.getBoundingClientRect();
      const down = key === "ArrowDown";
      let best = -1;
      let bestScore = Infinity;
      tiles.forEach((tile, index) => {
        const other = tile.getBoundingClientRect();
        const rowGap = down ? other.top - box.top : box.top - other.top;
        if (rowGap < 1) return;
        const score = rowGap * 1000 + Math.abs(other.left - box.left);
        if (score < bestScore) {
          bestScore = score;
          best = index;
        }
      });
      if (best < 0) return;
      to = best;
    }
    event.preventDefault();
    const target = tiles[to]!;
    setActive(target.dataset.rovingTile ?? null);
    target.focus();
  }, []);

  const tileProps = useCallback(
    (key: string) => ({
      "data-roving-tile": key,
      tabIndex: key === current ? 0 : -1,
      onFocus: () => setActive(key),
    }),
    [current],
  );

  return { listProps: { onKeyDown }, tileProps };
}
