import { BED_STATE_LABELS } from "@/components/ward-management/ward-bed-states";
import { formatSheetMoment, type Instant, isClockBreached } from "@/components/ward-management/ward-clock";
import { observationSummary } from "@/components/ward-management/ward-observation";

import type { WardScreenBed } from "./ward/ward-screen-derivations";
import { leaveStateWord, namedBedWord } from "./ward/ward-bed-tone";

/**
 * One printed bed list row, in words (Tier 1 item 9). The ward's printed bed list and the downtime
 * pack's bed-by-bed list (D-339 item 7) both read these, so the two papers cannot disagree. Every
 * time is dated, never "tomorrow": a paper copy may be read days later. Legal times are only as
 * typed ("Ends 15:42"), never a running figure.
 */
export type BedListRow = {
  bedNumber: number;
  /** "03". */
  bed: string;
  person: string;
  umrn?: string;
  state: string;
  note?: string;
  /** R2-50-08 (26 Dec 2026): the referral's risks, on the downtime pack only. */
  risks?: string;
  days: string;
  legalStatus: string;
  formEnd: string;
  observation: string;
  expectedOut: string;
};

export function bedListRow(bed: WardScreenBed, now: Instant, dayZero: Date): BedListRow {
  const person = bedHasPerson(bed);
  const note = [practiceNote(bed, dayZero), leaveNote(bed, dayZero), bedNote(bed, dayZero)].filter(Boolean).join(" · ");
  return {
    bedNumber: Number(bed.bedNumber),
    bed: String(bed.bedNumber).padStart(2, "0"),
    person: bedPerson(bed),
    ...(bed.umrn && person ? { umrn: bed.umrn } : {}),
    state: bedState(bed),
    ...(note ? { note } : {}),
    days: typeof bed.stayDays === "number" ? String(bed.stayDays) : "",
    legalStatus: person ? legalWords(bed) : "",
    formEnd: formEnd(bed, now, dayZero),
    observation: bed.observation && person ? observationSummary(bed.observation) : "",
    expectedOut: person && bed.status !== "incoming" ? expectedOut(bed, dayZero) : "",
  };
}

/** A bed with a person on it: in the bed, on leave or pulled for someone on their way. */
function bedHasPerson(bed: WardScreenBed): boolean {
  return bed.status === "occupied" || bed.status === "leave" || bed.status === "incoming";
}

function bedPerson(bed: WardScreenBed): string {
  if (bedHasPerson(bed)) return bed.patientAlias ?? "Name not recorded";
  // A free bed held for an accepted referral names who it is held for.
  return bed.heldFor ? `Held for ${bed.heldFor}` : "";
}

/** The same state words as the Every bed card. */
function bedState(bed: WardScreenBed): string {
  if (bed.status === "ready" && bed.heldFor) return namedBedWord(bed)!;
  if (bed.status === "ready") return bed.preparing ? BED_STATE_LABELS.beingMadeReady : "Ready";
  if (bed.status === "leave") return leaveStateWord(bed);
  if (bed.status === "incoming") return typeof bed.deliveredAt === "number" ? "Arrived at ward" : "Pulled";
  if (bed.status === "closed") return "Closed";
  return "Occupied";
}

/** Clinical sitting 26 Dec 2026, Q8: seclusion or restraint in use, with the typed start. */
function practiceNote(bed: WardScreenBed, dayZero: Date): string | undefined {
  return bed.inUse && `${bed.inUse.title}, started ${formatSheetMoment(bed.inUse.startedAt, dayZero)}`;
}

/** R2-50-08 (26 Dec 2026): when someone on leave is due back, as typed. An absence has no time to say. */
function leaveNote(bed: WardScreenBed, dayZero: Date): string | undefined {
  const back = bed.leaveBack;
  if (!back || back.absentWithoutLeave || back.dueAt === undefined) return undefined;
  return `${back.returnTimeNotKnown ? "Check by" : "Due back"} ${formatSheetMoment(back.dueAt, dayZero)}`;
}

/**
 * The one thing to look at for this bed, in words. R2-50-09 (D-269 item 1): a pull's end and when
 * somebody left for an ED are dated times, never "20 min left", which is wrong a minute after printing.
 */
function bedNote(bed: WardScreenBed, dayZero: Date): string | undefined {
  if (bed.status === "incoming")
    return bed.bedHold ? `Pulled until ${formatSheetMoment(bed.bedHold.expiresAt, dayZero)}` : undefined;
  if (bed.awayAtEdHours != null)
    return typeof bed.awayAtEdSince === "number"
      ? `Away at an ED since ${formatSheetMoment(bed.awayAtEdSince, dayZero)}`
      : "Away at an ED";
  if (bed.blockReason) return `Held up, ${String(bed.blockReason)}`;
  if (bed.dischargeBarrier) return String(bed.dischargeBarrier);
  if (bed.pastDate) return "Past expected date";
  if (bed.dischargeConfirmed === true) return "Discharge confirmed";
  return undefined;
}

/** The expected discharge as a dated time, never "tomorrow": the paper copy may be read days later. */
function expectedOut(bed: WardScreenBed, dayZero: Date): string {
  if (typeof bed.expectedDischargeAt === "number") return formatSheetMoment(bed.expectedDischargeAt, dayZero);
  return bed.expectedDischargeLabel ?? "Not recorded";
}

/** The legal status, or both statuses with the patient page's warning when two are recorded and differ. */
function legalWords(bed: WardScreenBed): string {
  return bed.legalDiffers?.bothRecorded ? bed.legalDiffers.words : (bed.legalStatusLabel ?? "Not recorded");
}

/** The stay's form's end time as typed, in force until a person records how the form ended (D-544). */
function formEnd(bed: WardScreenBed, now: Instant, dayZero: Date): string {
  const form = bed.legalForm as { code?: string; dueAt?: Instant; endedBy?: unknown } | undefined;
  if (!bedHasPerson(bed) || !form?.code || typeof form.dueAt !== "number") return "";
  // An explicitly ended form keeps its due time as history, not a current end.
  if (form.endedBy !== undefined) return "";
  // A dated time, never "tomorrow": the paper copy may be read days later.
  const end = `${isClockBreached(form.dueAt, now) ? "Ended" : "Ends"} ${formatSheetMoment(form.dueAt, dayZero)}`;
  // The form is named here when the status beside it does not name it, so the time is never read as another's.
  const named = legalWords(bed).includes(`Form ${form.code}`);
  return named ? end : `Form ${form.code}: ${end}`;
}
