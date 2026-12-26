"use client";

// Ward home's bed tile words (WH5, 3 Nov 2026). Wave 4 (D-191) retired the This shift and today's bed
// flow strip that lived here: Coming and going and the hero's "Open this shift" replace it.

import { BED_STATE_LABELS } from "@/components/ward-management/ward-bed-states";
import type { MovementStage } from "@/components/ward-management/ward-model";
import { stageCopy } from "@/components/ward-management/ward-stage-copy";
import { nameParts } from "./ward-bed-board-logic";
import styles from "./ward-home-tab.module.css";
import outageTag from "./ward-outage-bed-tag.module.css";
import { NOT_CONFIRMED_SINCE_OUTAGE } from "@/components/ward-management/use-outage-catch-up";
import { observationRatio } from "@/components/ward-management/ward-observation";
import type { BedItem } from "./ward-bed-tone";

/**
 * WH5 (3 Nov 2026): a bed tile's words, as the bed board draws a bed. Surname, then the given name on
 * its own line, then one short state line ("210d", "On leave · 12d"). `name` is null for a free bed.
 * Audit B16 (5 Nov 2026): the formal name reads in full, with its comma ("Ferrowmoor," then
 * "Gareth"), as the phone round list and the board show it; every given name is kept.
 */
/** "Surname, Given Names" as its two parts, every given name kept; a plain "Given Surname" is read too. */
function formalParts(name: string): { last: string; given: string } | null {
  const comma = name.indexOf(",");
  if (comma > 0) {
    const last = name.slice(0, comma).trim();
    const given = name.slice(comma + 1).trim();
    return last && given ? { last, given } : null;
  }
  return nameParts(name);
}

/**
 * FM-11 (Ward notes item 9): a pulled bed's state line, "Pulled · moving" or "Pulled · ready to move",
 * then its hold time (Audit A1-3). The stage word is the journey's own short label (`stageCopy`), in
 * lower case after "Pulled"; a journey still at the pulled stage adds nothing to "Pulled".
 */
export function pulledTileNote(
  stage: MovementStage | undefined,
  holdShort: string | undefined,
  diverted = false,
): string {
  // R-MOVE-1: a diverted journey's bed says so, so the ward knows to release it.
  const stageWord = diverted
    ? "diverted"
    : stage === undefined || stage === "pulled"
      ? ""
      : stageCopy[stage].shortLabel.toLowerCase();
  return [BED_STATE_LABELS.pulled, stageWord, holdShort ?? ""].filter(Boolean).join(" · ");
}

/**
 * U1 (site review, 12 Oct 2026): the tile's short status word, so it never truncates ("Held up", not
 * "Held up, Awaiti…"). The full `note` stays in the accessible name, the list view and the bed panel.
 * Moved out of ward-home-tab.tsx (13 Dec 2026) to keep that file under its line cap.
 */
export function tileShortNote(
  bed: BedItem,
  state: { hold: { short: string } | null; delivered: boolean; awayAtEd: boolean; leaving: boolean; note: string },
): string {
  const { hold, delivered, awayAtEd, leaving, note } = state;
  if (hold) return hold.short;
  if (delivered) return "Check in";
  if (awayAtEd) return `At ED ${bed.awayAtEdHours} h`;
  if (bed.status === "occupied" && bed.inUse) return bed.inUse.what;
  if (bed.blockReason) return "Held up";
  if (bed.pastDate) return "Past date";
  if (bed.dischargeBarrier) return "Held up";
  if (leaving) return bed.dischargeConfirmed ? "Confirmed out" : "Discharge due";
  if (bed.isSpecialling && bed.observation) return `Constant ${observationRatio(bed.observation.level)}`;
  return note;
}

/** The tile's plain state word is left out: the tile's colour and name already say it. */
function tileNoteShown(note: string): string {
  return note === BED_STATE_LABELS.occupied ? "" : note;
}

/**
 * The tile's state line as drawn and spoken ("210d · Held up"). Audit V5-3 (13 Dec 2026): the length
 * of stay leads, in the same bottom-left spot on every tile, and the note follows it as a small chip.
 */
export function tileStateLine(note: string, days: string): string {
  return [days, tileNoteShown(note)].filter(Boolean).join(" · ");
}

export function WardHomeTileText({
  name,
  label,
  note,
  days,
  outage = false,
  pulledFor = false,
  umrn,
}: {
  name: string | null;
  label: string;
  note: string;
  days: string;
  /** Batch 4 item 25 (D-142): the bed is not confirmed since the recorded outage. */
  outage?: boolean;
  /** FM-11: a pulled bed is held for the person named, so "For" sits above the name. */
  pulledFor?: boolean;
  /** Shown after the given name when someone else on the ward shares the surname. */
  umrn?: string;
}) {
  const parts = name === null ? null : formalParts(name);
  const shownNote = tileNoteShown(note);
  return (
    <>
      {pulledFor && parts ? (
        <span className={styles.bedTileFor} aria-hidden="true">
          For
        </span>
      ) : null}{" "}
      <span className={styles.bedTileName} data-wrap={parts ? undefined : "true"} aria-hidden="true">
        {parts ? `${parts.last},` : label}
      </span>{" "}
      {parts ? (
        <span className={styles.bedTileGiven} aria-hidden="true">
          {` ${parts.given}`}
          {umrn ? ` · ${umrn}` : null}
        </span>
      ) : null}{" "}
      <span className={styles.bedTileState} aria-hidden="true">
        {days ? <span className={styles.bedTileDays}>{days}</span> : null}
        {days && shownNote ? " " : null}
        {shownNote ? <span className={styles.bedTileNote}>{shownNote}</span> : null}
      </span>
      {outage ? (
        <span className={outageTag.tile} aria-hidden="true">
          {NOT_CONFIRMED_SINCE_OUTAGE}
        </span>
      ) : null}
    </>
  );
}
