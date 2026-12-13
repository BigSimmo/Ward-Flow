"use client";

// The ED board's filter chips, in their own file so the phone list (ed-screen-phone.tsx) and the
// board (ed-screen-board.tsx) can both use them without importing each other.
import type { EdScreenContext } from "./ed-screen-context";
import styles from "./ed.module.css";

/**
 * The board's filter chips. One filter at a time; Everyone clears it. Inline above the board on wider
 * screens; on a phone they sit in the Filter sheet (C1, 19 Oct 2026), with the same behaviour.
 */
export function EdBoardChips({ ctx, className }: { ctx: EdScreenContext; className?: string }) {
  const {
    boardFilter,
    setBoardFilter,
    notReviewedCount,
    underFormCount,
    noDestCount,
    dischargeCount,
    withdrawnCount,
    isPhone,
  } = ctx;
  // Controls 16 (Josh): a zero-count chip is hidden on a phone and dimmed on desktop (data-zero).
  // Everyone and a pressed chip never hide. V2-10 (13 Dec 2026 audit): on desktop the dimmed zero
  // chips also move to the end of the row, after the ones with people in them.
  const hide = (n: number, id: string) => isPhone && n === 0 && boardFilter !== id;
  const chips = [
    { id: "not_reviewed", label: "Not reviewed", n: notReviewedCount },
    { id: "under_form", label: "Under a form", n: underFormCount },
    { id: "no_destination", label: "No bed yet", n: noDestCount },
    { id: "discharge", label: "For discharge", n: dischargeCount },
    { id: "withdrawn", label: "Withdrawn", n: withdrawnCount },
  ] as const;
  const quiet = (chip: (typeof chips)[number]) => chip.n === 0 && boardFilter !== chip.id;
  const ordered = [...chips.filter((chip) => !quiet(chip)), ...chips.filter(quiet)];
  return (
    <div
      className={className ? `${styles.boardChips} ${className}` : styles.boardChips}
      role="group"
      aria-label="Filter the board"
    >
      <button
        type="button"
        className={styles.boardChip}
        aria-pressed={boardFilter === "all"}
        onClick={() => setBoardFilter("all")}
      >
        Everyone
      </button>
      {ordered.map((chip) =>
        hide(chip.n, chip.id) ? null : (
          <button
            key={chip.id}
            type="button"
            className={styles.boardChip}
            aria-pressed={boardFilter === chip.id}
            data-zero={quiet(chip) ? "true" : undefined}
            onClick={() => setBoardFilter(chip.id)}
          >
            {chip.label}{" "}
            <span className={styles.c} data-zero={chip.n === 0 ? "true" : undefined}>
              {chip.n}
            </span>
          </button>
        ),
      )}
    </div>
  );
}
