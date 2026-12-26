import { Fragment, type CSSProperties } from "react";

import { wardSexRule } from "@/components/ward-management/ward-admission-rules";
import type { Unit } from "@/components/ward-management/ward-model";
import { Badge, SrOnly, StatusGlyph, cx } from "@/components/wf";

import { overnightLeaveCount, type LeaveBed } from "@/components/ward-management/ward-model-leave";
import styles from "./bed-squares.module.css";

/**
 * BedSquares: one ward's beds as a line of squares (shared pattern v1, wave 4, ruling 7, D-191).
 *
 * Used by the Capacity bed map, the Executive "Beds by ward" table, the Ward "Every bed" head and
 * the All wards cards, so the pages stay one part. It replaces Capacity's 4 Nov coloured discharge
 * cells (C4): held up is said in words on the note line, never as a colour. Lives in page files
 * until it moves into the kit after the demo.
 *
 * Props (all plain data; the caller derives the counts from its own selectors):
 * - `counts`  squares by state, drawn left to right in this order:
 *     `ready`  ready and offered (leaves out named and being-made-ready beds), green fill, the head figure
 *     `prep`   being made ready, not offered yet, hollow green
 *     `free`   in use, discharge due today and not held up ("may move"), hatch
 *     `use`    in use: occupied, on leave, pulled, held up
 *     `closed` closed
 *   The ward's beds are the sum. Use `bedSquareCounts()` to build them from ward figures.
 * - `tag`     neutral cohort and lock tag from the record ("Adult · Locked"). Never a service colour.
 * - `notes`   the note line, already in order (build it with `bedSquaresNotes()`); none = no line.
 * - `size`    `"map"` 8 px squares (Capacity, All wards, default) or `"board"` 12 px (Ward "Every
 *             bed" head). Phones draw 10 px squares that fill the row whatever the size.
 *             `"table"` draws one fixed square size that never shrinks with the bed count, and a
 *             ward over 20 beds on two rows (Find Wards table, Josh 28 Nov 2026, amending D-191
 *             ruling 7's single line for that table only).
 * - `figure`  `"md"` 15 px head figure (default) or `"lg"` 20 px where the card is the page's focal strip.
 * - `head`    false draws the strip (and notes) without the head line, e.g. in a table row whose
 *             cells already say the figures.
 * - `tagAfter` true sets the tag straight after "ready of N beds" (the Ward page's mock-up) instead of
 *             at the line's right end (Capacity and All wards cards, the default).
 * - `className`, `testId` for the caller's layout and tests.
 *
 * The strip is decorative (`aria-hidden`); the head and note line say it in words, so a screen
 * reader hears "1 ready of 20 beds, Adult · Locked. 2 expected to leave today, 1 held up, 1 closed."
 */
export type BedSquareState = "ready" | "prep" | "free" | "use" | "closed";

export type BedSquareCounts = Readonly<Record<BedSquareState, number>>;

export type BedSquaresNote = {
  text: string;
  /** Warning ink and an 8 px warning dot (a stale count, a closed bed past review). */
  tone?: "warning";
};

export type BedSquaresProps = {
  counts: BedSquareCounts;
  tag?: string;
  notes?: readonly BedSquaresNote[];
  size?: "map" | "board" | "table";
  figure?: "md" | "lg";
  head?: boolean;
  /** The tag straight after the words, not at the line's end (Ward "Every bed"). */
  tagAfter?: boolean;
  className?: string;
  testId?: string;
};

/** Left-to-right order of the squares. */
const BED_SQUARE_ORDER: readonly BedSquareState[] = ["ready", "prep", "free", "use", "closed"];

/** The key's words for each square, in order. */
export const BED_SQUARE_LABELS: Readonly<Record<BedSquareState, string>> = {
  ready: "Ready",
  prep: "Being made ready",
  free: "Expected to leave today",
  use: "In use",
  closed: "Closed",
};

const clamp = (n: number) => (Number.isFinite(n) && n > 0 ? Math.floor(n) : 0);

/**
 * Squares from ward figures. `beds` is the ward's bed total; what is not ready, being made ready,
 * freeing today or closed is in use. Discharges today can never colour more squares than are in use.
 * `beingMadeReady` is the shared figure of that name (`bedStates`, from `bedsPendingPreparation`),
 * drawn as hollow squares beside Ready rather than counted in it (D-179 item 8).
 */
export function bedSquareCounts(figures: {
  beds: number;
  ready: number;
  beingMadeReady?: number;
  dischargesToday?: number;
  closed?: number;
}): BedSquareCounts {
  const { beds, ready, dischargesToday = 0, closed = 0 } = figures;
  const total = clamp(beds);
  const readyN = Math.min(clamp(ready), total);
  const prepN = Math.min(clamp(figures.beingMadeReady ?? 0), total - readyN);
  const closedN = Math.min(clamp(closed), total - readyN - prepN);
  const inUse = total - readyN - prepN - closedN;
  const free = Math.min(clamp(dischargesToday), inUse);
  return { ready: readyN, prep: prepN, free, use: inUse - free, closed: closedN };
}

/**
 * The note line in the shared order: stale count first, then discharges today, held up, pulled,
 * being made ready, closed, on leave, staff requested, then any `extra` items. Zeros are left out.
 */
export function bedSquaresNotes({
  staleFor,
  dischargesToday = 0,
  heldUp = 0,
  pulled = 0,
  prep = 0,
  closed = 0,
  onLeave = 0,
  absent = 0,
  overBy = 0,
  staffRequested,
  closedToAdmissions,
  extra = [],
}: {
  /** `wardClosedLine`: a closed ward says so first, never reading as an ordinary full ward (MR-19). */
  closedToAdmissions?: string | null;
  /** Age of an unconfirmed count, e.g. "5h"; drawn as "Count 5h old" in warning ink. */
  staleFor?: string;
  dischargesToday?: number;
  heldUp?: number;
  pulled?: number;
  prep?: number;
  closed?: number;
  /** A count, or the leave beds themselves: then Overnight ones are said once, "3 on leave, 1 overnight". */
  onLeave?: number | readonly Pick<LeaveBed, "span" | "confirmedAt" | "expectedReturn">[];
  /** People recorded absent, never inside `onLeave` (D-332 item 10). */
  absent?: number;
  /** People beyond the ward's beds (B7): a full ward shows "0 ready", so say by how many it is over. */
  overBy?: number;
  /** The open staff request's reasons in words, e.g. "high acuity". */
  staffRequested?: string;
  extra?: readonly BedSquaresNote[];
}): BedSquaresNote[] {
  const notes: BedSquaresNote[] = [];
  if (closedToAdmissions) notes.push({ text: closedToAdmissions, tone: "warning" });
  if (staleFor) notes.push({ text: `Count ${staleFor} old`, tone: "warning" });
  if (dischargesToday > 0) notes.push({ text: `${dischargesToday} expected to leave today` });
  if (heldUp > 0) notes.push({ text: `${heldUp} held up` });
  if (pulled > 0) notes.push({ text: `${pulled} pulled` });
  if (prep > 0) notes.push({ text: `${prep} being made ready` });
  if (closed > 0) notes.push({ text: `${closed} closed` });
  const leaveCount = typeof onLeave === "number" ? onLeave : onLeave.length;
  const overnight = typeof onLeave === "number" ? 0 : overnightLeaveCount(onLeave);
  if (leaveCount > 0) notes.push({ text: `${leaveCount} on leave${overnight > 0 ? `, ${overnight} overnight` : ""}` });
  if (absent > 0) notes.push({ text: `${absent} absent` });
  if (overBy > 0) notes.push({ text: `over by ${overBy}`, tone: "warning" });
  if (staffRequested) notes.push({ text: `Staff requested: ${staffRequested}` });
  return [...notes, ...extra];
}

/**
 * The neutral cohort and lock tag from the record: "Adult · Locked", "Older adult · Open",
 * "Adult · open and locked beds". Never a service colour (F-78). FE-63 (26 Dec 2026): "Mixed" read as
 * men and women, so a ward with both kinds names its beds.
 */
export function bedSquaresTag(unit: {
  cohort: string;
  beds: number;
  lockedBeds: number;
  sexDesignation?: Unit["sexDesignation"];
}): string {
  const sexRule = unit.sexDesignation ? wardSexRule({ sexDesignation: unit.sexDesignation }) : null;
  const lock = unit.lockedBeds >= unit.beds ? "Locked" : unit.lockedBeds <= 0 ? "Open" : "open and locked beds";
  return [unit.cohort, lock, sexRule].filter(Boolean).join(" · ");
}

/** Keeps a note's words together so a wrapped line never starts with a dot. */
const nbsp = (text: string) => text.replace(/ /g, " ");

/** One square of a state: the key's swatch and the Ward tiles' bed-number mark. Decorative. */
export function BedSquare({ state, className }: { state: BedSquareState; className?: string }) {
  return <i className={cx(styles.swatch, className)} data-s={state} aria-hidden="true" />;
}

/** Over this many beds, a `twoRows` strip draws on two rows (Josh, 28 Nov 2026). */
const TWO_ROWS_OVER = 20;

/** The squares alone (decorative). `twoRows` puts a ward over 20 beds on two rows. */
export function BedSquaresStrip({
  counts,
  className,
  twoRows = false,
}: {
  counts: BedSquareCounts;
  className?: string;
  twoRows?: boolean;
}) {
  const states = BED_SQUARE_ORDER.flatMap((state) => Array.from({ length: clamp(counts[state]) }, () => state));
  const columns = twoRows && states.length > TWO_ROWS_OVER ? Math.ceil(states.length / 2) : states.length;
  return (
    <span
      className={cx(styles.strip, className)}
      aria-hidden="true"
      data-testid="bed-squares-strip"
      style={{ "--sq-n": Math.max(columns, 1) } as CSSProperties}
    >
      {states.map((state, index) => (
        <i key={index} data-s={state} />
      ))}
    </span>
  );
}

/** The key: one swatch and word per square state, in strip order. */
export function BedSquaresKey({ className, label = "Bed squares key" }: { className?: string; label?: string }) {
  return (
    <div className={cx(styles.key, className)} role="group" aria-label={label}>
      {BED_SQUARE_ORDER.map((state) => (
        <span key={state} className={styles.keyItem}>
          <BedSquare state={state} />
          {BED_SQUARE_LABELS[state]}
        </span>
      ))}
    </div>
  );
}

export function BedSquares({
  counts,
  tag,
  notes = [],
  size = "map",
  figure = "md",
  head = true,
  tagAfter = false,
  className,
  testId,
}: BedSquaresProps) {
  const beds = BED_SQUARE_ORDER.reduce((sum, state) => sum + clamp(counts[state]), 0);
  const ready = clamp(counts.ready);
  return (
    <div
      className={cx(
        styles.bedSquares,
        size === "board" && styles.board,
        size === "table" && styles.fixed,
        figure === "lg" && styles.lg,
        className,
      )}
      data-testid={testId}
    >
      {head ? (
        <p className={styles.head}>
          {/* Zero is written as 0 (Josh, 3 Nov 2026), in quiet ink. */}
          <b
            className={styles.n}
            data-zero={ready === 0 ? "true" : "false"}
            data-testid={testId ? `${testId}-ready` : undefined}
          >
            {ready}
          </b>{" "}
          <span className={styles.of}>
            ready of {beds} {beds === 1 ? "bed" : "beds"}
          </span>
          {tag ? (
            <>
              <SrOnly>, </SrOnly>
              <Badge size="sm" className={cx(styles.tag, tagAfter && styles.tagAfter)}>
                {tag}
              </Badge>
            </>
          ) : null}
          <SrOnly>.</SrOnly>
        </p>
      ) : null}
      <BedSquaresStrip counts={counts} twoRows={size === "table"} />
      {notes.length > 0 ? (
        <p className={styles.note} data-testid={testId ? `${testId}-note` : undefined}>
          {notes.map((note, index) => (
            <Fragment key={`${index}-${note.text}`}>
              {index > 0 ? " · " : null}
              {note.tone === "warning" ? (
                <span className={styles.warn}>
                  <StatusGlyph tone="warning" size={8} /> {nbsp(note.text)}
                </span>
              ) : (
                <span>{nbsp(note.text)}</span>
              )}
            </Fragment>
          ))}
        </p>
      ) : null}
    </div>
  );
}
