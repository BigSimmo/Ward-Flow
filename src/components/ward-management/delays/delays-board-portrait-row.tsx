import { waitPlaceWords } from "@/components/ward-management/ward-movement-origin";
import type { PortraitGroup } from "@/components/wf";
import { splitDuration, type Instant } from "@/components/ward-management/ward-clock";
import type { usePatientOf } from "@/components/ward-management/ward-patient-name";
import { patientAgeText } from "@/components/ward-management/ward-patients";
import { OVER_24H, waitText, waitTone, type BoardRow } from "./delays-board-model";
import { phoneUpdate } from "./delays-board-rows";
import { rowReason, transitNoteBeside } from "./delays-board-stores";
import { originCode } from "./wait-bands";
import polish from "./waiting-polish.module.css";

/** One person's row on Waiting's portrait tablet list. */
export function waitingPortraitRow(
  row: BoardRow,
  view: {
    patientOf: ReturnType<typeof usePatientOf>;
    now: Instant;
    dayZero: Parameters<typeof patientAgeText>[1];
    edDesk: boolean;
    causeTitle: Parameters<typeof rowReason>[2];
    selectedId: string | null;
  },
): PortraitGroup["rows"][number] {
  const { patientOf, now, dayZero, edDesk, causeTitle, selectedId } = view;
  const patient = patientOf(row.movement);
  return {
    id: row.movement.id,
    name: patient.formalName,
    // Audit two B15 (T18): at 820 "In transit since …" leads the line, so the end that a narrow
    // column cuts is the UMRN, which the person's panel repeats, never the transit words.
    sub: [
      transitNoteBeside(row, now),
      `${patient.umrn}${patientAgeText(patient.patient, dayZero, now)}`,
      // U48 (30 Nov 2026): the place keeps its words together ("FSH ED"), so a lone "ED" never
      // drops to a line of its own at 820.
      edDesk ? undefined : originCode(row.movement).replace(/ /gu, "\u00a0"),
    ]
      .filter(Boolean)
      .join(" · "),
    // The in-transit row's figure is long ("5 h 06 min since referral · 8 h 00 min in ED"), so it
    // takes two lines and leaves the name column its width (final look, 26 Nov 2026).
    figure:
      row.sinceReferral !== undefined ? (
        <>
          <span className={polish.figLine}>{waitText(row, ` ${waitPlaceWords(row.movement)}`)}</span>
          <span className={polish.figLine}>{`${splitDuration(row.sinceReferral)} since referral`}</span>
        </>
      ) : (
        waitText(row, ` ${waitPlaceWords(row.movement)}`)
      ),
    figureNote: phoneUpdate(row),
    tone: waitTone(row.waited),
    next: rowReason(row, now, causeTitle),
    actNow:
      row.owner === "yours" &&
      (row.cause === "legal_expiring" || row.cause === "legal_breached" || row.waited > OVER_24H),
    selected: selectedId === row.movement.id,
  };
}
