import { absenceWords } from "@/components/ward-management/ward-absence-words";
import { admittedStayForArrival, type Admission, type BedRelease, type PlannedAdmission } from "../ward-admissions";
import {
  formatClock24WithDay,
  formatInstantWithDay,
  splitDuration,
  type DueSoonThresholds,
  type Instant,
} from "../ward-clock";
import { isOpen } from "../ward-derivations";
import { admittedOnAForm } from "../ward-legal-admitted";
import { legalEndMarks } from "../ward-legal-end-time";
import { typedClock, type LegalClockFace } from "../ward-legal-time-as-typed";
import type { LeaveBed, Movement, Referral, Unit } from "../ward-model";
import { leaveStateWords, leaveTimeWords } from "../ward-model-leave";
import { isConstantObservation } from "../ward-observation";
import { resolveSubjectPatient } from "../ward-patient-resolver";
import type { Patient } from "../ward-patients";
import { awayStayCountsAsOnOrder, stayAbsenceVoluntary } from "../ward-stay-legal";
import { wardStaySeats } from "../ward/ward-bed-layout";
import { staysWithNoBed } from "../ward/ward-ready-bed-numbers";
import { restrictivePracticeInUse } from "../seclusion-in-use";
import type { HandoverRow } from "./handover-model";

/**
 * NEEDS WATCHING (clinical sitting 26 Dec 2026, Q7). The people the next shift must know about first:
 * absent without leave, late from leave, a form past its typed time, seclusion or restraint in use,
 * constant observation, and away at an ED. One row a person, however many reasons they have, read
 * from every recorded stay as well as the open journeys. Handover, its print, its copied text and
 * the sign-off all read this one list. Times are the typed ones; nothing here works out a legal limit.
 */
type WatchKind = "absent" | "late" | "form" | "practice" | "constant" | "ed";
const RANK: Record<WatchKind, number> = { absent: 0, late: 1, form: 2, practice: 3, constant: 4, ed: 5 };

export type WatchReason = {
  kind: WatchKind;
  words: string;
  tone: "danger" | "warning" | "neutral";
  /** "since 10:42 am", in the screen's or the paper's clock. */
  detail: (face: LegalClockFace) => string;
};

export type WatchRow = {
  key: string;
  name: string;
  umrn: string;
  /** The resolved patient record: one row per person, and the page the row opens. */
  personId?: string;
  /** The open journey, when they have one. */
  movementId?: string;
  /** "Bed 03", "Dabakarn, Bed 03" or "FSH ED". */
  place: string;
  /** Most urgent first; never empty. */
  reasons: WatchReason[];
};

export function needsWatching({
  stays,
  rows,
  units,
  leaveBeds,
  movements,
  patients,
  referrals,
  plannedAdmissions,
  bedReleases = [],
  now,
  dayZero,
  thresholds,
}: {
  /** The stays in this handover's wards. */
  stays: readonly Admission[];
  /** The open journeys in this handover. */
  rows: readonly HandoverRow[];
  units: readonly Unit[];
  leaveBeds: readonly LeaveBed[];
  movements: readonly Movement[];
  patients: readonly Patient[];
  referrals: readonly Referral[];
  plannedAdmissions?: readonly PlannedAdmission[];
  bedReleases?: BedRelease[];
  now: Instant;
  dayZero?: Date;
  thresholds: DueSoonThresholds;
}): WatchRow[] {
  const found = new Map<string, WatchRow>();
  const at = (instant: Instant) => (face: LegalClockFace) =>
    face === "sheet" ? formatClock24WithDay(instant, now) : formatInstantWithDay(instant, now);
  const add = (row: Omit<WatchRow, "key" | "reasons">, id: string, reasons: WatchReason[]) => {
    if (reasons.length === 0) return;
    const key = row.personId ?? id;
    const known = found.get(key);
    if (!known) {
      found.set(key, { ...row, key, reasons });
      return;
    }
    known.movementId ??= row.movementId;
    // The same reason from the stay and the journey is said once.
    known.reasons.push(...reasons.filter((reason) => !known.reasons.some((entry) => entry.words === reason.words)));
  };
  const formReasons = (movement: Movement): WatchReason[] =>
    legalEndMarks(movement, now, thresholds)
      .filter((mark) => mark.standing === "passed")
      .map((mark) => ({
        kind: "form",
        words: `${mark.formWords} time passed`,
        tone: "danger",
        detail: (face) => `typed end ${typedClock(mark.dueAt, now, dayZero, face)}`,
      }));

  const occupied = stays.filter((stay) => stay.state === "occupied");
  const manyWards = new Set(occupied.map((stay) => stay.unitId)).size > 1;
  const seats = new Map<string, number>();
  // MR-21: a person checked in without a bed has a replayed seat but no bed on the board.
  const noBed = new Set<string>();
  for (const unit of units) {
    // Every stay, as the bed board seats them: a pulled or past stay left out would shift the bed numbers.
    const own = stays.filter((stay) => stay.unitId === unit.id);
    if (own.length === 0) continue;
    for (const [stayId, bed] of wardStaySeats(unit, own)) seats.set(stayId, bed);
    for (const stayId of staysWithNoBed(unit, own, bedReleases, leaveBeds, movements, referrals)) noBed.add(stayId);
  }
  const formOf = new Map<string, Movement>();
  for (const movement of admittedOnAForm(movements, occupied)) {
    const stay = admittedStayForArrival(movement, occupied);
    if (stay) formOf.set(stay.id, movement);
  }
  for (const stay of occupied) {
    const unit = units.find((candidate) => candidate.id === stay.unitId);
    const leave = leaveBeds.find((candidate) => candidate.admissionId === stay.id);
    const reasons: WatchReason[] = [];
    if (leave?.absentWithoutLeave) {
      const since = at(leave.absentWithoutLeave.since);
      reasons.push({
        kind: "absent",
        // D-493: a patient recorded Voluntary is "Not back from leave", amber.
        ...absenceWords(stayAbsenceVoluntary(stay, { movements, patients })),
        detail: (face) => `since ${since(face)}`,
      });
    } else if (leave && leaveStateWords(leave, now) !== "On leave") {
      const due = at(leave.expectedReturn);
      const onOrder = awayStayCountsAsOnOrder(stay, {
        movements,
        patients,
        plannedAdmissions: plannedAdmissions ?? [],
      });
      reasons.push({
        kind: "late",
        words: leaveStateWords(leave, now),
        tone: onOrder ? "danger" : "warning",
        detail: (face) => leaveTimeWords(leave, due(face)),
      });
    }
    const form = formOf.get(stay.id);
    if (form) reasons.push(...formReasons(form));
    const inUse = restrictivePracticeInUse(unit?.restrictivePractice, stay.id);
    if (inUse) {
      const started = at(inUse.startedAt);
      reasons.push({
        kind: "practice",
        words: inUse.title,
        tone: "warning",
        detail: (face) => `started ${started(face)}`,
      });
    }
    if (isConstantObservation(stay.observation))
      reasons.push({ kind: "constant", words: "Constant observation", tone: "neutral", detail: () => "" });
    const edSince = stay.awayAtEmergencyDepartmentSince;
    if (typeof edSince === "number") {
      const away = Math.max(0, now - edSince);
      reasons.push({
        kind: "ed",
        words: "Away at an ED",
        tone: "neutral",
        detail: () => (away < 60 ? splitDuration(away) : `${Math.floor(away / 60)} h`),
      });
    }
    if (reasons.length === 0) continue;
    const info = resolveSubjectPatient(stay, { patients, referrals, movements });
    const bed = stay.bedNumber ?? seats.get(stay.id);
    const bedWords = noBed.has(stay.id)
      ? "No bed recorded"
      : bed === undefined
        ? "Bed not recorded"
        : `Bed ${String(bed).padStart(2, "0")}`;
    add(
      {
        name: info.formalName,
        umrn: info.umrn,
        personId: info.patient?.id,
        place: manyWards ? `${unit?.name ?? "Ward not recorded"}, ${bedWords}` : bedWords,
      },
      stay.id,
      reasons,
    );
  }
  for (const row of rows) {
    if (!isOpen(row.movement)) continue;
    const reasons = formReasons(row.movement);
    if (isConstantObservation(row.movement.observation))
      reasons.push({ kind: "constant", words: "Constant observation", tone: "neutral", detail: () => "" });
    add(
      {
        name: row.name,
        umrn: row.umrn,
        personId: resolveSubjectPatient(row.movement, { patients, referrals, movements }).patient?.id,
        movementId: row.id,
        place: row.edShort,
      },
      row.id,
      reasons,
    );
  }
  return [...found.values()]
    .map((row) => ({ ...row, reasons: [...row.reasons].sort((a, b) => RANK[a.kind] - RANK[b.kind]) }))
    .sort((a, b) => RANK[a.reasons[0]!.kind] - RANK[b.reasons[0]!.kind] || a.name.localeCompare(b.name));
}

/** The one line a print or a copied handover says for a person. */
export function watchLine(row: WatchRow, face: LegalClockFace = "sheet"): string {
  const reasons = row.reasons.map((reason) => [reason.words, reason.detail(face)].filter(Boolean).join(" "));
  return `${row.name} ${row.umrn}, ${row.place}, ${reasons.join(", ")}`;
}
