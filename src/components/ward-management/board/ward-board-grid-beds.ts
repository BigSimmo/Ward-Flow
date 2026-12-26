import type { BedSquareState } from "@/components/ward-management/bed-squares";
import type { CriteriaLedChip } from "@/components/ward-management/ward-discharge-criteria";
import type { WfTone } from "@/components/wf";
import type { Tile } from "./ward-board-model";

/**
 * One bed as the Ward page's Picture view draws it, handed to the Grid so both views say the same
 * (bed number, state, tag). The board's own tiles carry no bed number; the Ward page's bed list does.
 */
export type GridBed = {
  bedNumber: number;
  /** Two digit bed number. */
  number: string;
  status: "occupied" | "leave" | "incoming" | "ready" | "closed";
  /** The stay in the bed, a live pull included. */
  stayId?: string;
  preparing: boolean;
  /** An empty bed already named for an accepted referral. */
  named: boolean;
  square: BedSquareState;
  glyph: WfTone | null;
  criteriaTag: CriteriaLedChip | null;
  bareTag: boolean;
  /** The Picture's short note ("Held up", "At ED 1 h", "On leave"), or "" when it has none. */
  note: string;
  look: boolean;
  /** On a pulled bed: who it is for. */
  pulledFor?: string;
  /** The person's UMRN when someone else on the ward shares their surname. */
  sameNameUmrn?: string;
};

function kindMatches(tile: Tile, bed: GridBed): boolean {
  switch (tile.kind) {
    case "occupied":
      return false;
    case "waiting":
      return bed.status === "incoming" || (bed.status === "ready" && bed.named);
    case "blocked":
    case "closed":
      return bed.status === "closed";
    case "empty":
      return bed.status === "ready" && !bed.named && bed.preparing === (tile.preparing === true);
  }
}

/**
 * Pairs each tile with one bed, never the same bed twice: a stay by its id, then the tiles that name
 * no stay by their state, in bed order. A tile with no matching bed is left out, never guessed.
 */
export function gridBedsByTile(tiles: readonly Tile[], beds: readonly GridBed[]): Map<string, GridBed> {
  const paired = new Map<string, GridBed>();
  const free = new Set(beds);
  for (const tile of tiles) {
    const bed = beds.find((candidate) => candidate.stayId === tile.key && free.has(candidate));
    if (!bed) continue;
    paired.set(tile.key, bed);
    free.delete(bed);
  }
  for (const tile of tiles) {
    if (paired.has(tile.key)) continue;
    const bed = beds.find((candidate) => free.has(candidate) && kindMatches(tile, candidate));
    if (!bed) continue;
    paired.set(tile.key, bed);
    free.delete(bed);
  }
  return paired;
}
