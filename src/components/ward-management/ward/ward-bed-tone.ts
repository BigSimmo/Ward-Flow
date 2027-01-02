import type { RestrictivePracticeInUse } from "../seclusion-in-use";
import type { WfTone } from "@/components/wf";
import type { BedHold } from "@/components/ward-management/ward-bed-hold";
import { deriveEddDriftBadge } from "@/components/ward-management/ward-discharge-dates";
import { EDD_SLIP_FLAG_DAYS } from "@/components/ward-management/ward-operational-defaults";
import type { CriteriaLedChip } from "@/components/ward-management/ward-discharge-criteria";
import { NOT_BACK_FROM_LEAVE } from "@/components/ward-management/ward-model-leave";
import type { Observation } from "@/components/ward-management/ward-observation";
import type { MovementStage } from "@/components/ward-management/ward-model";

/*
 * The bed tile's data shape and its two small rules, kept apart from `ward-beds-matrix.tsx` so the
 * ward's first load (the Home tab, the bed drawer and the Bed board) can use them without pulling
 * in the Every bed grid, which loads only when it is opened (phone script budget, 19 October 2026).
 */

/** The short word a tile shows for `eddMovedBadge`, which always begins with it. */
export const DATE_MOVED = "Date moved";

/**
 * Top 25 item 21: the badge for a discharge date the ward has moved several times (two or more).
 * Counts the ward's own date moves (`dischargeDateMoves`), never a measure of the person.
 * Feature 6 (9 Nov 2026): with the date trail, it also says how many days later than first set,
 * and shows for a single move once that slip passes `EDD_SLIP_FLAG_DAYS`.
 */
export function eddMovedBadge(moves: number | null | undefined, driftDays?: number | null | undefined): string | null {
  if (typeof moves !== "number") return null;
  const badge = deriveEddDriftBadge({
    dischargeDateMoves: moves,
    ...(typeof driftDays === "number" ? { driftDays } : {}),
  });
  if (!badge.requiresConsultantReview && !(badge.revisionCount > 0 && badge.driftDays > EDD_SLIP_FLAG_DAYS))
    return null;
  const moved = `${DATE_MOVED} ${moves} ${moves === 1 ? "time" : "times"}`;
  return badge.driftDays > 0 ? `${moved}, ${badge.driftDays} ${badge.driftDays === 1 ? "day" : "days"} later` : moved;
}

export interface BedItem {
  bedNumber: number | string;
  bedLabel: string;
  /** Clinical sitting 26 Dec 2026, Q8: seclusion or restraint in use for the person in this bed. */
  inUse?: RestrictivePracticeInUse;
  status: unknown;
  statusText: string;
  patientAlias?: string;
  patientInfo?: {
    displayName?: string;
    umrn?: string;
    gender?: string;
    sex?: string;
    age?: number;
    homeRegion?: string;
  };
  umrn?: string;
  daysInBed?: number | string | null;
  stayDays?: number | null;
  /** The stay's day number, the day of arrival being Day 1 (`stayDayNumber`): what every ward list prints. */
  stayDay?: number | null;
  /** The stay began on today's Perth calendar day (`stayDayNumber` is 1), not in the last 24 hours. */
  arrivedToday?: boolean;
  stayBand?: string | null;
  pastDate?: boolean;
  awayAtEdHours?: number | null;
  isPulled?: boolean;
  isSelected?: boolean;
  isClosed?: boolean;
  /** Item 6: on a bed closed by number with a review time, "Review 14:00" or "Review overdue". */
  closedReview?: string;
  podId?: string;
  podLabel?: string;
  designation?: string;
  isHdu?: boolean;
  /** True when the stay's observation level takes observation staff (a one-to-one or two staff level). */
  isSpecialling?: boolean;
  /** The stay's recorded observation level (fix plan item 10). Absent for a bed with nobody in it. */
  observation?: Observation;
  tentativeDiagnosis?: string;
  blockReason?: string;
  expectedDays?: number | null;
  legalStatusLabel?: string;
  /** D-210 ruling 5: the stay and the patient record hold different statuses, both named. */
  legalDiffers?: { words: string; bothRecorded: boolean };
  /** Criteria led discharge on the tile (D-64), set only when the flag is on and criteria exist. */
  criteriaLedChip?: CriteriaLedChip | null;
  admissionId?: string;
  /**
   * The admission whose stay this bed shows, including a live pull (which `admissionId` leaves
   * out). The Bed board moves this stay with `PLACE_IN_BED`.
   */
  stayAdmissionId?: string;
  /** On a free bed held for an accepted referral (`heldBedNumber`): the person it is held for. */
  heldFor?: string;
  /** REG-22: the ward named this bed for them, but nobody has pulled it yet. */
  heldNotPulled?: boolean;
  /** H-30 (5 Dec 2026): the person this bed is held for changed legal status after the pull. */
  heldLegalChanged?: boolean;
  /** A4-24: a free bed vacated and still being made ready; not offered until someone taps Ready. */
  preparing?: boolean;
  age?: number | null;
  sex?: string | null;
  homeRegion?: string | null;
  /** How this person wants to be addressed, when that differs from the record name. */
  preferredName?: string;
  /** Gender recorded for bed placement. Never filled in from sex. */
  gender?: string;
  suburb?: string;
  generalPractitioner?: string;
  catchmentCommunityTeam?: string;
  highAcuity?: boolean;
  dischargeDateMoves?: number | null;
  /** Feature 6: whole days the expected date sits after the first one set, or null with no trail. */
  eddDriftDays?: number | null;
  /** True only when the ward has confirmed the discharge. Absent means not this person's bed. */
  dischargeConfirmed?: boolean | null;
  dischargeConfirmedBy?: string | null;
  /**
   * Set only on a bed held for leave: when the person is due back, worded for this moment, and whether
   * they are missing. The drawer reads it so it says what the tile says (item 161). `returnPassed` is
   * the one not-back-from-leave rule (`leaveReturnPassed`, as Tools > Due back), and `onOrder` the
   * fail-safe legal read (D-332 item 2) that makes it red rather than amber.
   */
  leaveBack?: {
    dueBack: string;
    /** The same time as recorded, so paper can date it in full. */
    dueAt?: number;
    absentWithoutLeave: boolean;
    /** Absent straight from the ward, so `dueBack` is no return time: when the absence began. */
    absentSince?: string;
    returnPassed?: boolean;
    onOrder?: boolean;
    /** Q22 (26 Dec 2026): `dueBack` is the "Check by" time; nobody knew the return time. */
    returnTimeNotKnown?: true;
    voluntary?: boolean;
  };
  /** The ward's own expected leaving time, already worded for this moment. */
  expectedDischargeLabel?: string | null;
  dischargeBarrier?: string | null;
  /**
   * Audit A1-3: a pulled bed's hold, from the one bed-hold rule (`ward-bed-hold.ts`). `lapsed`
   * is act now; `at-risk` (under an hour left) is the amber dot. Absent when no hold time is recorded.
   */
  bedHold?: BedHold | null;
  /**
   * FM-11: on a pulled bed, the stage of the journey the bed is pulled for (`pulled`,
   * `handover_ready`, `moving`). Absent with no linked journey, and once the officer records Delivered.
   */
  pulledStage?: MovementStage;
  /** R-MOVE-1: the bed is pulled for a person whose journey was diverted, so it waits to be released. */
  pulledDiverted?: boolean;
  [key: string]: unknown;
}

/** The tile and the bed card's word once `leaveBack.returnPassed` (live ward desk review, 20 Dec 2026). */
export { NOT_BACK_FROM_LEAVE };

/** REG-22: a bed named for someone whose pull has not been done. It must never read as pulled or as free. */
export const HELD_NOT_PULLED = "Bed held, not yet pulled";

/** One way to say one stay on every ward list, as the bed drawer does: "Day 38" (REG-104, REG-211). */
export function stayWord(bed: Pick<BedItem, "stayDay">): string | null {
  return typeof bed.stayDay === "number" ? `Day ${bed.stayDay}` : null;
}

/** The state word of a free bed named for someone, or undefined when it is named for nobody. */
export function namedBedWord(bed: { heldFor?: string; heldNotPulled?: boolean }): string | undefined {
  if (bed.heldFor === undefined) return undefined;
  return bed.heldNotPulled ? HELD_NOT_PULLED : "Pulled";
}

/** Ward home's word for a bed whose person is on leave, the same three words as the tile and the card (R2-46-01). */
export function leaveStateWord(bed: Pick<BedItem, "statusText" | "leaveBack">): string {
  if (bed.statusText === "Absent without leave")
    return bed.leaveBack?.voluntary ? NOT_BACK_FROM_LEAVE : "Absent without leave";
  return bed.leaveBack?.returnPassed ? NOT_BACK_FROM_LEAVE : "On leave";
}

/**
 * One shape per tone for a bed, shared by the Every bed tile and the bed drawer badge so the two
 * always agree: act now only for a held-up discharge, at risk for a bed past its date, away at an
 * ED or with a discharge barrier, moving for a bed on its way in or out, waiting for leave, done
 * for a free bed.
 */
export function bedGlyphTone(bed: BedItem): WfTone | null {
  if (bed.status === "ready")
    return bed.preparing ? "neutral" : bed.heldLegalChanged ? "warning" : bed.heldFor ? "info" : "success";
  if (bed.status === "closed") return "closed";
  // D-493: a voluntary patient's absence is amber.
  if (bed.status === "leave" && bed.leaveBack?.absentWithoutLeave && bed.leaveBack.voluntary) return "warning";
  // Audit A3-1 (13 Oct 2026): a missing person is act now, never a neutral "On leave".
  if (bed.status === "leave" && bed.statusText === "Absent without leave") return "danger";
  // Live ward desk review (20 Dec 2026): past the typed return time is red on an order, amber when
  // recorded Voluntary (D-332 item 12), never the neutral "On leave".
  if (bed.status === "leave" && bed.leaveBack?.returnPassed) return bed.leaveBack.onOrder ? "danger" : "warning";
  // Q8: seclusion or restraint in use is amber. Red stays for things due or overdue.
  if (bed.status === "occupied" && bed.inUse) return "warning";
  if (bed.blockReason) return "danger";
  if (bed.awayAtEdHours != null || bed.pastDate || bed.dischargeBarrier) return "warning";
  const leaving = bed.dischargeConfirmed === true || (bed.expectedDays != null && bed.expectedDays <= 0);
  if (bed.status === "incoming" && bed.bedHold?.state === "lapsed") return "danger";
  if (bed.status === "incoming" && bed.bedHold?.state === "at-risk") return "warning";
  if (leaving || bed.status === "incoming") return "info";
  return bed.status === "leave" ? "neutral" : null;
}
