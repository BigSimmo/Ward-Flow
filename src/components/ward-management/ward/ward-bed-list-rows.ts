import { BED_STATE_LABELS, bedStates, networkNamedHolds } from "@/components/ward-management/ward-bed-states";
import { formatSheetMoment, type Instant, isClockBreached } from "@/components/ward-management/ward-clock";
import { isOpen } from "@/components/ward-management/ward-derivations";
import type { LeaveBed, Unit } from "@/components/ward-management/ward-model";
import { observationSummary } from "@/components/ward-management/ward-observation";

import { wardBedRoster, type WardScreenBed } from "./ward-screen-derivations";

/**
 * One printed bed list row, in words (Tier 1 item 9). The ward's printed bed list and the downtime
 * pack's bed-by-bed list (D-331 item 7) both read these, so the two papers cannot disagree. Every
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
  days: string;
  legalStatus: string;
  formEnd: string;
  observation: string;
  expectedOut: string;
};

export function bedListRow(bed: WardScreenBed, now: Instant, dayZero: Date): BedListRow {
  const person = bedHasPerson(bed);
  const note = bedNote(bed);
  return {
    bedNumber: Number(bed.bedNumber),
    bed: String(bed.bedNumber).padStart(2, "0"),
    person: bedPerson(bed),
    ...(bed.umrn && person ? { umrn: bed.umrn } : {}),
    state: bedState(bed),
    ...(note ? { note } : {}),
    days: typeof bed.stayDays === "number" ? String(bed.stayDays) : "",
    legalStatus: person ? (bed.legalStatusLabel ?? "Not recorded") : "",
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
  if (bed.status === "ready") return bed.preparing ? BED_STATE_LABELS.beingMadeReady : "Ready";
  if (bed.status === "leave") return bed.statusText === "Absent without leave" ? "Absent without leave" : "On leave";
  if (bed.status === "incoming") return typeof bed.deliveredAt === "number" ? "Arrived at ward" : "Pulled";
  if (bed.status === "closed") return "Closed";
  return "Occupied";
}

/** The one thing to look at for this bed, in words. */
function bedNote(bed: WardScreenBed): string | undefined {
  if (bed.status === "incoming") return bed.bedHold?.label;
  if (bed.awayAtEdHours != null) return `Away at an ED ${bed.awayAtEdHours}h`;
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

/** The current form's end time as typed. A form the stay has moved on from shows nothing here. */
function formEnd(bed: WardScreenBed, now: Instant, dayZero: Date): string {
  const form = bed.legalForm as { code?: string; dueAt?: Instant; endedBy?: unknown } | undefined;
  if (!bedHasPerson(bed) || !form?.code || typeof form.dueAt !== "number") return "";
  // An explicitly ended form keeps its due time as history, not a current end.
  if (form.endedBy !== undefined) return "";
  // The label names the form to record next when this one has ended, so its old time is history.
  if (!bed.legalStatusLabel?.startsWith(`Form ${form.code}`)) return "";
  // A dated time, never "tomorrow": the paper copy may be read days later.
  return `${isClockBreached(form.dueAt, now) ? "Ended" : "Ends"} ${formatSheetMoment(form.dueAt, dayZero)}`;
}

type WardBedListInputs = Omit<Parameters<typeof wardBedRoster>[0], "unit" | "unitLeaveBeds" | "states" | "accepted"> & {
  unit: Unit;
  leaveBeds: readonly LeaveBed[];
};

/**
 * D-331 item 7: the bed-by-bed rows for one ward, from the same roster the ward's Every bed card
 * and printed bed list read (`wardBedRoster`), with the ward's own lists picked as its screen picks
 * them (`useWardUnitQueues`, `useWardScreenFigures`). For the downtime pack, kept in tab memory only.
 */
export function wardBedListRows(inputs: WardBedListInputs): BedListRow[] {
  const { unit, admissions, bedReleases, leaveBeds, movements, wardReferralInbox, now, dayZero } = inputs;
  const unitLeaveBeds = leaveBeds.filter((bed) => bed.unitId === unit.id);
  const accepted = movements.filter((movement) => isOpen(movement) && movement.acceptedUnitId === unit.id);
  const states = bedStates(
    unit,
    admissions,
    bedReleases,
    leaveBeds,
    networkNamedHolds(movements, wardReferralInbox?.(unit.id) ?? []),
  );
  const { bedsList } = wardBedRoster({ ...inputs, unitLeaveBeds, states, accepted });
  return bedsList.map((bed) => bedListRow(bed, now, dayZero));
}
