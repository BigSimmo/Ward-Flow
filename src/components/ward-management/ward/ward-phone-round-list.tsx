"use client";

// My ward's phone bed list (the round list), split out of `ward-home-tab.tsx` (31 October 2026) to
// keep that file under its line cap. The redesign (approved 31 Oct 2026) shows the first beds in
// bed order, then Show more.

import type { CriteriaLedChip } from "@/components/ward-management/ward-discharge-criteria";
import { ShowMoreRow, StatusGlyph, type WfTone } from "@/components/wf";

import type { BedItem } from "./ward-bed-tone";
import { CriteriaLedTag, DateMovedTag } from "./ward-criteria-led-tag";
import styles from "./ward-home-tab.module.css";
import outageTag from "./ward-outage-bed-tag.module.css";
import { NOT_CONFIRMED_SINCE_OUTAGE } from "@/components/ward-management/use-outage-catch-up";
import { WalkRoundRowMarks, WalkRoundTick, type WalkRoundMark } from "./ward-walk-round";
import { useShowAll } from "@/components/ward-management/use-printing";

/** Beds the phone round list shows before Show more. */
const ROUND_FIRST = 8;

/** The parts of a Home bed row the phone list draws. */
export type PhoneRoundRow = {
  bed: BedItem;
  free: boolean;
  stateWord: string;
  days: string;
  note: string;
  criteriaTag: CriteriaLedChip | null;
  /** R2-3-18: "Date moved N times", when the ward keeps moving the discharge date. */
  dateMoved?: string | null;
  glyph: WfTone | null | undefined;
  number: string;
  name: string;
  accessibleName: string;
  /** The UMRN, when someone else on the ward shares the surname. */
  sameNameUmrn?: string;
};

/**
 * The note line's words: the arrival, the ready or closed word, or the row's own note. "Arrived
 * today" is by the Perth calendar day, as Day N is (audit L5, D-210 (Josh, 14 Nov 2026), F-29):
 * an arrival at 23:00 yesterday is not "today" at 10:00.
 */
function roundNote(row: PhoneRoundRow): string {
  if (row.bed.arrivedToday === true && row.note === row.stateWord) return "Arrived today";
  if (row.note !== row.name) return row.note;
  if (row.free) return "Ready";
  return row.bed.status === "closed" ? "Not offered" : row.stateWord;
}

/** A ready bed whose name line already reads "Ready": no second note line and no "Ready" days column. */
function readyOnce(row: PhoneRoundRow): boolean {
  return row.free && row.name === "Ready" && row.note === row.name && !row.criteriaTag;
}

export function WardPhoneRoundList<Row extends PhoneRoundRow>({
  rows,
  unitName,
  mark,
  walkFrom,
  isLit,
  only,
  onOpenBed,
  registerTrigger,
  rowLabel,
  outage = false,
}: {
  rows: readonly Row[];
  unitName: string;
  mark: (bedNumber: number) => WalkRoundMark;
  walkFrom: (bedNumber: number) => void;
  isLit: (row: Row) => boolean;
  /** Shows just these beds (a count tapped under the squares). */
  only?: (row: Row) => boolean;
  /** An empty bed opens its own panel, never a round card: there is nobody in it to review. */
  onOpenBed?: (bedNumber: number) => void;
  registerTrigger?: (bedNumber: number, element: HTMLButtonElement | null) => void;
  rowLabel: (name: string, marks: WalkRoundMark) => string;
  /** Batch 4 item 25 (D-142): every bed reads "Not confirmed since the outage" until the ward confirms. */
  outage?: boolean;
}) {
  const [showAll, setShowAll] = useShowAll();
  const ordered = (only ? rows.filter(only) : [...rows]).sort(
    (left, right) => Number(left.bed.bedNumber) - Number(right.bed.bedNumber),
  );
  const hidden = showAll ? 0 : Math.max(0, ordered.length - ROUND_FIRST);
  return (
    <>
      <ul
        className={styles.phoneRows}
        aria-label={`Beds at ${unitName}, in bed order`}
        data-testid="ward-phone-round-list"
      >
        {ordered.slice(0, ordered.length - hidden).map((row) => {
          const marks = mark(Number(row.bed.bedNumber));
          const empty = onOpenBed !== undefined && (row.bed.status === "ready" || row.bed.status === "closed");
          const days = row.days || (row.free && !readyOnce(row) ? "Ready" : "");
          // axe 4.14 (label-content-name-mismatch): no aria-label, so the row is named by the words it
          // shows, in order, and a row cut by the screen's edge still matches its name. The round's own
          // words (and a tag's full phrase) follow for a screen reader only.
          const spoken = [
            row.criteriaTag?.phrase ?? "",
            row.dateMoved ?? "",
            empty ? "open the bed" : rowLabel("", { ...marks, changed: false }),
          ]
            .filter(Boolean)
            .join(", ");
          return (
            <li key={row.bed.bedNumber}>
              <button
                type="button"
                className={styles.phoneRow}
                data-act={row.glyph === "danger" ? "true" : undefined}
                data-dim={isLit(row) ? undefined : "true"}
                data-reviewed={marks.reviewed ? "true" : undefined}
                ref={empty ? (element) => registerTrigger?.(Number(row.bed.bedNumber), element) : undefined}
                aria-haspopup={empty ? "dialog" : undefined}
                onClick={() => {
                  if (empty) onOpenBed(Number(row.bed.bedNumber));
                  else walkFrom(Number(row.bed.bedNumber));
                }}
              >
                {/* The spaces keep the words apart; the row is a grid, where they take no room. */}
                <span className={styles.phoneRowNo}>
                  <span className="sr-only">Bed</span> {row.number}
                </span>{" "}
                <span className={styles.phoneRowText}>
                  <span className={styles.phoneRowName}>
                    {readyOnce(row) && row.glyph ? (
                      <>
                        <StatusGlyph tone={row.glyph} size={9} />{" "}
                      </>
                    ) : null}
                    {row.name}
                  </span>{" "}
                  <WalkRoundRowMarks mark={marks} />{" "}
                  {/* Phone audit (Josh, 1 Nov 2026): a ready bed says "Ready" once, in its name line. */}
                  {readyOnce(row) ? null : (
                    <span className={styles.phoneRowNote}>
                      {row.glyph ? <StatusGlyph tone={row.glyph} size={9} /> : null}
                      {/* V5-11 (D-436): "Occupied" repeats under every name, so it is said to a screen
                          reader only; any other note shows. */}
                      <span className={roundNote(row) === "Occupied" && !row.glyph ? "sr-only" : undefined}>
                        {roundNote(row)}
                      </span>{" "}
                      {row.criteriaTag ? <CriteriaLedTag chip={row.criteriaTag} /> : null}{" "}
                      {row.dateMoved ? <DateMovedTag badge={row.dateMoved} /> : null}
                    </span>
                  )}
                  {row.sameNameUmrn ? (
                    <>
                      {" "}
                      <span className={styles.phoneRowNote}>Same name · {row.sameNameUmrn}</span>
                    </>
                  ) : null}
                  {outage ? (
                    <>
                      {" "}
                      <span className={outageTag.row}>{NOT_CONFIRMED_SINCE_OUTAGE}</span>
                    </>
                  ) : null}
                </span>{" "}
                <span className={styles.phoneRowDays}>
                  {days}
                  {row.days && !row.free ? (
                    <>
                      {" "}
                      <span className="sr-only">stay</span>
                    </>
                  ) : null}
                  {spoken ? <span className="sr-only">{`, ${spoken}`}</span> : null}
                </span>
                <WalkRoundTick mark={marks} />
              </button>
            </li>
          );
        })}
      </ul>
      {ordered.length > ROUND_FIRST ? (
        <ShowMoreRow onClick={() => setShowAll((all) => !all)} expanded={showAll}>
          {showAll ? "Show fewer" : `Show all ${ordered.length}`}
        </ShowMoreRow>
      ) : null}
    </>
  );
}
