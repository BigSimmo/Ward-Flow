/** The applied filters with no other home on screen, each with a remove (moved out of `delays-board.tsx`). */
import { edById, edShortName } from "@/components/ward-management/ward-sites";
import { formatInstantWithDay, type Instant } from "@/components/ward-management/ward-clock";
import {
  WAIT_THRESHOLD_LABELS,
  catchmentName,
  type BoardFilters,
  type BoardRow,
  type RunwayBin,
} from "./delays-board-model";
import type { WaitingDesk } from "./waiting-desk-words";

export type FilterChip = { key: string; label: string; clear: () => void };

export function filterChips({
  filters,
  desk,
  dueSoonLabel,
  rows,
  bins,
  now,
  set,
}: {
  filters: BoardFilters;
  desk: WaitingDesk;
  dueSoonLabel: string;
  rows: readonly BoardRow[];
  bins: readonly RunwayBin[];
  now: Instant;
  set: (patch: Partial<BoardFilters>) => void;
}): FilterChip[] {
  const chips: FilterChip[] = [];
  if (filters.edId != null)
    chips.push({
      key: "ed",
      // Perfection (26 Nov mock-up): the short name ("Rockingham ED"), so the chip fits the tab row
      // beside the views when Home's ED tiles open this list filtered.
      label: (() => {
        const ed = edById(filters.edId);
        return ed ? edShortName(ed) : filters.edId;
      })(),
      clear: () => {
        set({ edId: null });
      },
    });
  if (filters.origin !== null)
    chips.push({
      key: "origin",
      label: catchmentName(filters.origin),
      clear: () => {
        set({ origin: null });
      },
    });
  if (filters.cause !== null)
    chips.push({
      key: "cause",
      label: desk.causeTitle(filters.cause),
      clear: () => {
        set({ cause: null });
      },
    });
  if (filters.dueSoon)
    chips.push({
      key: "due",
      label: dueSoonLabel,
      clear: () => {
        set({ dueSoon: false });
      },
    });
  if (filters.severe)
    chips.push({
      key: "severe",
      label: `At a time limit or nowhere to go · ${rows.filter((row) => row.severe).length}`,
      clear: () => {
        set({ severe: false });
      },
    });
  if (filters.breached)
    chips.push({
      key: "breached",
      label: "Form past its time",
      clear: () => {
        set({ breached: false });
      },
    });
  // The 12h step has no control of its own (overall review, 20 Oct 2026), so when a link turns it on
  // it shows here, with a remove.
  if (filters.threshold === 2)
    chips.push({
      key: "threshold",
      label: `Waited ${WAIT_THRESHOLD_LABELS[2]}`,
      clear: () => {
        set({ threshold: 0 });
      },
    });
  if (filters.bin !== null) {
    const bin = bins[filters.bin];
    chips.push({
      key: "bin",
      label: `Crossing ${formatInstantWithDay(now + bin.from, now)} to ${formatInstantWithDay(now + bin.to, now)}`,
      clear: () => {
        set({ bin: null });
      },
    });
  }
  return chips;
}
