"use client";

// Wave 4 (D-191, notes 2, ruling 7): the bed squares at the head of Every bed (and at the top of the
// phone page and the Bed board phone sheet). It replaces the "Ward figures, right now" strip: the
// figures that strip listed (held up, pulled, closed, on leave) are the squares' note line now.
// The squares are drawn from the same bed list as the tiles, so a tile's mark and its square agree.

import { heldUpBeside } from "@/components/ward-management/ward-releases-expected-to-free";
import type { ReactNode } from "react";
import {
  BedSquares,
  bedSquaresNotes,
  bedSquaresTag,
  type BedSquareCounts,
  type BedSquareState,
} from "@/components/ward-management/bed-squares";
import type { Unit } from "@/components/ward-management/ward-model";
import { overnightLeaveCount } from "@/components/ward-management/ward-model-leave";
import { ChipGroup, FilterChip } from "@/components/wf";
import type { BedItem } from "./ward-bed-tone";
import styles from "./ward-every-bed-squares.module.css";

/**
 * One bed's square. Ready leaves out beds being made ready and beds named for a referral (F-24,
 * F-26); "may move" is a bed in use whose discharge is due today and not held up.
 */
export function bedSquareFor(bed: BedItem, dischargeToday: boolean): BedSquareState {
  if (bed.status === "closed") return "closed";
  if (bed.status === "ready") {
    if (bed.preparing === true) return "prep";
    return bed.heldFor === undefined ? "ready" : "use";
  }
  if (bed.status === "occupied" && dischargeToday && !bed.blockReason && !bed.dischargeBarrier) return "free";
  return "use";
}

export function squareCounts(states: readonly BedSquareState[]): BedSquareCounts {
  const counts = { ready: 0, prep: 0, free: 0, use: 0, closed: 0 };
  for (const state of states) counts[state] += 1;
  return counts;
}

/** The counts under the phone's squares that narrow the bed list to their own beds. */
export type PhoneBedChip = "heldUp" | "closed" | "onLeave";
export const PHONE_BED_CHIPS: readonly { id: PhoneBedChip; word: string }[] = [
  { id: "heldUp", word: "Held up" },
  { id: "closed", word: "Closed" },
  { id: "onLeave", word: "On leave" },
];

export function WardEverySquares({
  unit,
  squares,
  leavingToday,
  heldUpToday = 0,
  chips,
  onLeave,
  pulled,
  after,
  testId = "ward-unit-beds",
}: {
  unit: Pick<Unit, "cohort" | "beds" | "lockedBeds" | "sexDesignation">;
  /** One square per bed, from `bedSquareFor`. */
  squares: readonly BedSquareState[];
  /** Everyone expected to leave today (`wardDischargesDueToday`), on leave or held up as well (R2-23-3). */
  leavingToday: number;
  /** N-18: due today but held up, said beside `leavingToday` and never in it. */
  heldUpToday?: number;
  /** Held up, Closed and On leave with their counts; one with nothing in it is left out. */
  chips: readonly {
    id: PhoneBedChip;
    word: string;
    count: number;
    pressed: boolean;
    onPressedChange: (on: boolean) => void;
  }[];
  /** The approved leave beds: On leave is a chip, so only the overnight ones are noted here. */
  onLeave: Parameters<typeof overnightLeaveCount>[0];
  pulled: number;
  /** A quiet line after the note (the coordinator's refresh request). */
  after?: ReactNode;
  testId?: string;
}) {
  const counts = squareCounts(squares);
  const overnight = overnightLeaveCount(onLeave);
  const shown = chips.filter((chip) => chip.count > 0 || chip.pressed);
  const notes = bedSquaresNotes({
    dischargesToday: leavingToday,
    pulled,
    prep: counts.prep,
    extra: overnight > 0 ? [{ text: `${overnight} on leave overnight` }] : [],
  });
  const heldUp = heldUpBeside(heldUpToday);
  // The leaving figure is the first note whenever there is one, so this sits beside it.
  if (heldUp && leavingToday > 0) notes.splice(1, 0, { text: heldUp });
  return (
    <div className={styles.wrap}>
      <BedSquares
        size="board"
        figure="lg"
        counts={counts}
        tag={bedSquaresTag(unit)}
        // Mock-up (main-*): "1 ready of 20 beds  Adult · Locked", the tag after the words.
        tagAfter
        notes={notes}
        testId={testId}
      />
      {shown.length > 0 ? (
        <ChipGroup label="Show only" className={styles.chips}>
          {shown.map((chip) => (
            <FilterChip
              key={chip.id}
              className={styles.chip}
              pressed={chip.pressed}
              count={chip.count}
              onPressedChange={chip.onPressedChange}
            >
              {chip.word}
            </FilterChip>
          ))}
        </ChipGroup>
      ) : null}
      {after}
    </div>
  );
}
