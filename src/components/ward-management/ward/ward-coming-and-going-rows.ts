import { newDestinationLine } from "@/components/ward-management/ward-diversion-destination";
import type { WfTone } from "@/components/wf";
import {
  leaveReturnPassed,
  type BedRelease,
  type LeaveBed,
  type Movement,
  type Unit,
} from "@/components/ward-management/ward-model";
import { leaveStateWords } from "@/components/ward-management/ward-model-leave";
import {
  dayOf,
  type DueSoonThresholds,
  formatInstant,
  formatInstantWithDay,
  minuteOfDay,
  perthDateLabel,
  workingDayOf,
  type Instant,
} from "@/components/ward-management/ward-clock";
import { awaitingAfterExaminationDecision } from "@/components/ward-management/ward-after-examination";
import { ABSENT_FROM_SENDING_WARD, absentFromSendingWard } from "@/components/ward-management/ward-source-absence";
import { refusalLine } from "@/components/ward-management/ward-refusal-words";
import { currentLegalPosition, legalEndMissing } from "@/components/ward-management/ward-legal-form-progression";
import { typedTimePhrase } from "@/components/ward-management/ward-legal-time-as-typed";
import { EXAMINATION_OUTCOME_LABEL, legalStatusShort } from "@/components/ward-management/ward-legal-forms";
import { transportNeedState } from "@/components/ward-management/ward-derivations-transport";
import { bedHold, pulledWithoutLimitLabel } from "@/components/ward-management/ward-bed-hold";
import { isHeldUpDueByTomorrow } from "@/components/ward-management/ward-held-up";
import { heldUntilExtendedLabel } from "@/components/ward-management/ward-bed-hold-extension";
import { divertedAwaitingRelease, movementStatusLabel } from "@/components/ward-management/ward-stage-copy";
import { originName } from "@/components/ward-management/ward-movement-origin";
import { arrivalTiming, arrivalTimingWords } from "@/components/ward-management/ward-arrival-timing";
import { leaveOpenWarning } from "@/components/ward-management/ward-leave-open-warning";
import type { Admission } from "@/components/ward-management/ward-admissions";
import { dischargeChecklist, outstandingDischargeChecks } from "@/components/ward-management/ward-discharge-checklist";
import type { BedItem } from "./ward-bed-tone";
import { pullBlockedReason } from "./ward-pull-blocked";
import { wardDischargesDueToday, wardFlowReleaseGroup } from "./ward-home-tab-model";

/*
 * Wave 4 (D-191, 13 Nov 2026): the rows of Ward home's "Coming and going" part, built from the same
 * records Ward flow listed. Every row names the person and the bed (notes 3). No count here is a new
 * rule: held up, past date and discharges today use the selectors the page already had (PR C owns
 * the "by tomorrow" and "still due today" windows).
 */

/** When "the afternoon before" starts. */
const MIDDAY_MINUTE = 12 * 60;

type ComingRowAction = "pull" | "confirm-arrival" | "release-diverted" | "record-return" | null;

export type ComingRow = {
  key: string;
  /** Surname first, as recorded; the bed's label when nobody is named. */
  name: string;
  /** Arrivals: the legal tag as recorded ("Form 3B", "Voluntary"), ruling 12. Absent when none is recorded. */
  tag?: string;
  /** The movement the row acts on (arrivals only). */
  movementId?: string;
  /** An arrival whose person is on record: their record page, opened by the name. */
  personHref?: string;
  /** Ward desk: a pull row also offers Confirm arrival (ruling 11: the pull comes first). */
  alsoArrive?: boolean;
  /** The bed this row opens (needs a look, back from leave). */
  bedNumber?: number;
  /** Leave rows: absent, or past the return time typed for them with no return recorded (D-493). */
  notBack?: boolean;
  /** D-561: recorded absent and not recorded Voluntary, so "Absent without leave" heads the row. */
  absentWithoutLeave?: boolean;
  lines: string[];
  /** A quiet last line in ink-3 ("Date not recorded"). */
  quietLine?: string;
  when?: string;
  tone: WfTone;
  action: ComingRowAction;
  /** Leave rows: the leave "Record return" ends (FE-28). */
  leaveBedId?: string;
  /** Why the action cannot run now; the button stays, greyed, with this reason. */
  blocked?: string;
  /** REG-11: the current form's end time as typed ("Form 4A ends 3:30 pm"). Never worked out (D-93). */
  legalEnd?: string;
  /** REG-11: a current form with no end time typed, said in amber (D-496 item 2). */
  legalEndMissing?: boolean;
  /**
   * Arrivals: true once a bed is pulled for this person at this ward. Read from the stage they have
   * reached (REG-99), so someone already collected is never listed as still needing a bed.
   */
  hasPulledBed?: boolean;
  /** Ward desk arrivals: why Confirm arrival cannot be recorded yet (R-MOVE-11), as one refusal line. */
  arriveReason?: string;
  /** A diverted person (R-MOVE-1): the one button's words, "Release bed 07". */
  releaseLabel?: string;
};

/** R-MOVE-11: the corridor's own canArrive rule, so the row says why before the nurse taps. */
function arriveReasonFor(movement: Movement, unit: Unit): string | undefined {
  const liveJob = movement.transport !== undefined && movement.transport.cancelledAt === undefined;
  const notNeeded =
    (movement.transportNeed?.needed ?? movement.transport?.needed) === false &&
    !liveJob &&
    movement.transport?.collectedAt === undefined;
  const canArrive =
    movement.acceptedUnitId === unit.id &&
    (movement.stage === "moving" ||
      movement.transport?.collectedAt !== undefined ||
      (notNeeded && (movement.stage === "pulled" || movement.stage === "handover_ready")));
  if (canArrive) return undefined;
  return notNeeded
    ? refusalLine("The bed is not pulled yet", "Pull the bed first")
    : liveJob
      ? refusalLine("Not collected yet", "Check in once transport has collected them")
      : refusalLine("No transport is booked", "Record the transport booking, or record that none is needed");
}

const bedWord = (bed: BedItem | undefined) => (bed ? `Bed ${String(bed.bedNumber).padStart(2, "0")}` : undefined);

/** The bed pulled for an accepted person at this ward, if any. */
export function pulledBedFor(movement: Movement, beds: readonly BedItem[]): BedItem | undefined {
  const admissionId = (movement as { admissionId?: string }).admissionId;
  return beds.find(
    (bed) =>
      bed.status === "incoming" &&
      ((admissionId !== undefined && (bed.stayAdmissionId === admissionId || bed.admissionId === admissionId)) ||
        bed.movementId === movement.id),
  );
}

/**
 * U6 (friction review, 30 Nov 2026): the arrival toast names the bed when the ward knows it
 * ("Gianna arrived in Bed 07"), else it says the arrival was recorded, as before.
 */
export function arrivalRecordedWords(
  name: string,
  movement: Movement,
  beds: readonly BedItem[],
  /** MR-21: the bed chosen at check-in for someone with none pulled. */
  chosenBed?: number,
): string {
  const bed =
    chosenBed === undefined ? bedWord(pulledBedFor(movement, beds)) : `Bed ${String(chosenBed).padStart(2, "0")}`;
  return bed === undefined ? `Arrival recorded for ${name}` : `${name} arrived in ${bed}`;
}

/** When this person is expected at the ward: the recorded ETA, else the transport's, else the planned move time. */
function expectedArrivalAt(movement: Movement): Instant | undefined {
  return movement.arrivalDetails?.estimatedArrivalAt ?? movement.transport?.estimatedAt ?? movement.plannedMoveAt;
}

/**
 * Ruling 9 (D-191), review F-3: "Arrivals · today" counts only people expected at the ward today.
 * A person whose recorded expected time (ETA, transport ETA or planned move time) is on a later day
 * is left out. A late arrival (expected before today, not yet arrived) and a person with no expected
 * time recorded stay in: nothing on the record places them on another day. Hero and list read this one rule.
 */
export function arrivalsExpectedToday<T extends Movement>(accepted: readonly T[], now: Instant): T[] {
  return accepted.filter((movement) => {
    const at = expectedArrivalAt(movement);
    return at === undefined || dayOf(at) <= dayOf(now);
  });
}

/** Ruling 12 (D-191): the legal tag as recorded, in the Fixes wording ("Form 3B", else "Voluntary"). */
export function arrivalLegalTag(movement: Movement): string {
  // The chip every other legal tag uses, so a ruling on what it says (D-187 item 4: status and form
  // together) reaches the Arrivals rows too.
  return legalStatusShort(movement);
}

/**
 * Notes 4 (F-41): the transport line read from the transport record. `quiet` lines are said in ink-3:
 * "No transport booked" before a bed is pulled or held, "Transport not recorded" after.
 */
export function arrivalTransportLine(movement: Movement, now: Instant): { text: string; quiet: boolean } {
  const leg = movement.transport;
  if (leg && leg.cancelledAt === undefined) {
    const step =
      // Together-X1b-3: a diverted journey says so, not the collection it has moved past.
      leg.diversion !== undefined
        ? `diverted ${formatInstantWithDay(leg.diversion.at, now)} · ${leg.diversion.place} · ${newDestinationLine(leg.diversion)}`
        : leg.arrivedAt !== undefined
          ? `arrived ${formatInstantWithDay(leg.arrivedAt, now)}`
          : leg.collectedAt !== undefined
            ? `collected ${formatInstantWithDay(leg.collectedAt, now)}`
            : "booked";
    return { text: `${leg.provider} · ${step}`, quiet: false };
  }
  if (transportNeedState(movement) === "not_needed") return { text: "No transport needed", quiet: false };
  const beforeTravel = movement.stage === "accepted_awaiting_bed" || movement.stage === "pulled";
  return { text: beforeTravel ? "No transport booked" : "Transport not recorded", quiet: true };
}

/** Arrivals · today: accepted people for this ward (ETA and hold words as Ward flow had them). */
export function arrivalRows({
  accepted,
  beds,
  unit,
  now,
  nameOf,
  hrefOf,
  desk,
  thresholds,
  dayZero,
  leaveBeds,
}: {
  accepted: readonly Movement[];
  beds: readonly BedItem[];
  unit: Unit;
  now: Instant;
  nameOf: (movement: Movement) => string;
  /** The person's record page, when the movement names a person on record. */
  hrefOf?: (movement: Movement) => string | undefined;
  /** "ward" is the ward desk; any other desk sees Pull the bed only. */
  desk: string;
  /** Audit L3, D-210 (Josh, 14 Nov 2026): the Settings due-time warnings the pull hold reads. */
  thresholds?: DueSoonThresholds;
  /** The board's day 0, so a typed legal time on another day prints its date. */
  dayZero?: Date;
  /** Says when the sending ward has the person recorded absent; a scoped copy says so itself. */
  leaveBeds?: readonly LeaveBed[];
}): ComingRow[] {
  return accepted.map((movement): ComingRow => {
    const name = nameOf(movement);
    const awaitingBed = movement.stage === "accepted_awaiting_bed";
    const bed = awaitingBed ? undefined : pulledBedFor(movement, beds);
    // D-221 (A2-7): one arrival-timing rule and phrase for every desk. Late is the expected time plus
    // the signed hour, not the ETA minute; delivered and diverted journeys are never late.
    const timing = arrivalTiming(movement, now);
    const timingWords = arrivalTimingWords(timing, now);
    // Together-X1b-3: a diverted person is not coming, so not late and not to be confirmed arrived.
    const diverted = divertedAwaitingRelease(movement);
    const late = timing.state === "late";
    const hold = movement.stage === "pulled" ? bedHold(movement.pullExpiresAt, now, thresholds) : null;
    const blocked = awaitingBed ? pullBlockedReason(movement, unit, name) : undefined;
    const stageWords =
      blocked ??
      (hold?.state === "lapsed"
        ? hold.label
        : late
          ? (timingWords?.tag ?? "Late arrival")
          : hold
            ? (heldUntilExtendedLabel(movement, now) ?? hold.label)
            : (pulledWithoutLimitLabel(movement) ?? movementStatusLabel(movement)));
    const first = [originName(movement), stageWords, bedWord(bed)].filter(Boolean).join(" · ");
    const transport = arrivalTransportLine(movement, now);
    const legal = currentLegalPosition(movement);
    // MR-21 and REG-22: a bed held for them is named, so their row and that bed's tile agree.
    const heldBed = movement.heldBedNumber;
    const noBed = awaitingBed
      ? heldBed === undefined
        ? "No bed pulled"
        : `Bed ${String(heldBed).padStart(2, "0")} held, not yet pulled`
      : bed
        ? undefined
        : "Bed not recorded";
    const quiet = [noBed, transport.quiet ? transport.text : undefined].filter(Boolean).join(" · ");
    return {
      key: movement.id,
      movementId: movement.id,
      name,
      personHref: hrefOf?.(movement),
      tag: arrivalLegalTag(movement),
      ...(legal.dueAt !== undefined
        ? { legalEnd: `${legal.formWords} ${typedTimePhrase(legal.dueAt, now, dayZero)}` }
        : legalEndMissing(movement)
          ? { legalEndMissing: true }
          : {}),
      lines: [
        first,
        absentFromSendingWard(movement, leaveBeds) ? ABSENT_FROM_SENDING_WARD : undefined,
        // The legal tag stays as recorded, so the outcome is said beside it until staff decide what is next.
        awaitingAfterExaminationDecision(movement) ? EXAMINATION_OUTCOME_LABEL.revoked : undefined,
        transport.quiet ? undefined : transport.text,
      ].filter((line): line is string => Boolean(line)),
      quietLine: quiet || undefined,
      when: timingWords?.line,
      tone: hold?.state === "lapsed" ? "danger" : late || hold?.state === "at-risk" ? "warning" : "info",
      // R-MOVE-1: a diverted person is not coming, so the ward and coordinator release the bed here.
      action: awaitingBed ? "pull" : diverted ? "release-diverted" : desk === "ward" ? "confirm-arrival" : null,
      ...(diverted && !awaitingBed
        ? { releaseLabel: `Release ${bedWord(bed)?.replace(/^Bed/u, "bed") ?? "pulled bed"}` }
        : {}),
      blocked,
      alsoArrive: awaitingBed && desk === "ward" && blocked === undefined,
      hasPulledBed: !awaitingBed,
      ...(!awaitingBed && !diverted && desk === "ward" ? { arriveReason: arriveReasonFor(movement, unit) } : {}),
    };
  });
}

/** People on leave, late back or absent: named by their bed's occupant. */
export function leaveRows(leave: readonly LeaveBed[], beds: readonly BedItem[], now: Instant): ComingRow[] {
  return leave.map((leaveBed): ComingRow => {
    const bed = beds.find((item) => item.admissionId === leaveBed.admissionId);
    const state = leaveStateWords(leaveBed, now, bed?.leaveBack?.voluntary);
    return {
      key: `leave-${leaveBed.id}`,
      leaveBedId: leaveBed.id,
      name: bed?.patientAlias ?? bed?.bedLabel ?? "Bed on leave",
      bedNumber: bed ? Number(bed.bedNumber) : undefined,
      notBack: Boolean(leaveBed.absentWithoutLeave) || leaveReturnPassed(leaveBed, now),
      absentWithoutLeave: Boolean(leaveBed.absentWithoutLeave) && !bed?.leaveBack?.voluntary,
      // MR-05 and R2-37-1: never "approved" leave, which would claim an authority the record may not hold.
      lines: [
        [bedWord(bed), state.toLowerCase()].filter(Boolean).join(" · "),
        leaveBed.returnTimeNotKnown && !leaveBed.absentWithoutLeave ? "Return time not known, check by" : undefined,
        leaveOpenWarning(leaveBed, now),
      ].filter((line): line is string => Boolean(line)),
      when: leaveBed.absentWithoutLeave
        ? `since ${formatInstantWithDay(leaveBed.absentWithoutLeave.since, now)}`
        : formatInstantWithDay(leaveBed.expectedReturn, now),
      tone: state === "Absent without leave" ? "danger" : state === "On leave" ? "neutral" : "warning",
      // FE-28: the return is recorded from the row.
      action: "record-return",
    };
  });
}

/** A row's time column: "14 Nov" (review FS-9), as Capacity's held-up rail says a date. */
type RowDateLabel = (at: Instant) => string;

/**
 * The time column of Needs a look and Discharges rows: the Perth date ("14 Nov") so the row does not
 * wrap on a phone; a time today keeps its clock face ("15:30"), as the leave rows do. With no day 0
 * (a store without one), the board's own words, as Capacity's held-up rail falls back.
 */
export function shortDateLabel(dayZero: Date | undefined, now: Instant): RowDateLabel {
  return (at) =>
    dayOf(at) === dayOf(now)
      ? formatInstant(at)
      : dayZero
        ? perthDateLabel(at, dayZero, { day: "numeric", month: "short" })
        : formatInstantWithDay(at, now);
}

/**
 * Needs a look · now: held up first (the page's held-up selector, today any date), then beds past
 * their date. A bed is listed once, but `pastDate` counts every bed past its date, held up or not, so
 * the figure says the same as the hero's "Past date" (notes 3, review FS-2). Dates read "14 Nov" (FS-9).
 */
export function needsALookRows(
  releases: readonly BedRelease[],
  beds: readonly BedItem[],
  now: Instant,
  dateOf: RowDateLabel = (at) => formatInstantWithDay(at, now),
): { rows: ComingRow[]; heldUp: number; pastDate: number; heldUpPastDate: number } {
  const byAdmission = (id: string | undefined) =>
    id === undefined ? undefined : beds.find((bed) => bed.admissionId === id);
  // D-191 item 5 (PR C): held up is due by tomorrow, as the page's other held-up counts read it.
  const held = [...releases]
    .filter((release) => isHeldUpDueByTomorrow(release, now))
    .sort((left, right) => left.expectedAt - right.expectedAt);
  const seen = new Set<string>();
  let heldUpPastDate = 0;
  const rows: ComingRow[] = held.map((release) => {
    const bed = byAdmission(release.admissionId);
    if (bed) seen.add(String(bed.bedNumber));
    // Review FS-2: a held-up bed past its date says both, so the rows add up to the group's note.
    const past = bed?.pastDate === true;
    if (past) heldUpPastDate += 1;
    return {
      key: `held-${release.id}`,
      name: bed?.patientAlias ?? bed?.bedLabel ?? "Name not recorded",
      bedNumber: bed ? Number(bed.bedNumber) : undefined,
      lines: [[bedWord(bed), "Held up", past ? "Past date" : null, release.blocker].filter(Boolean).join(" · ")],
      when: dateOf(release.expectedAt),
      tone: "danger",
      action: null,
    };
  });
  const allPast = beds.filter((bed) => bed.pastDate === true);
  // R2-10-10: the most overdue date first; a bed with no readable date keeps its place at the end.
  const dueAt = (bed: BedItem) =>
    typeof bed.expectedDischargeAt === "number" ? bed.expectedDischargeAt : Number.POSITIVE_INFINITY;
  const past = allPast
    .filter((bed) => !seen.has(String(bed.bedNumber)))
    .sort((left, right) => (dueAt(left) === dueAt(right) ? 0 : dueAt(left) - dueAt(right)));
  for (const bed of past) {
    const expectedAt = typeof bed.expectedDischargeAt === "number" ? bed.expectedDischargeAt : undefined;
    const when = expectedAt !== undefined ? dateOf(expectedAt) : (bed.expectedDischargeLabel ?? undefined);
    rows.push({
      key: `past-${String(bed.bedNumber)}`,
      name: bed.patientAlias ?? bed.bedLabel,
      bedNumber: Number(bed.bedNumber),
      lines: [[bedWord(bed), "Past date", bed.criteriaLedChip?.label].filter(Boolean).join(" · ")],
      when,
      quietLine: when ? undefined : "Date not recorded",
      tone: "warning",
      action: null,
    });
  }
  return { rows, heldUp: held.length, pastDate: allPast.length, heldUpPastDate };
}

/** Discharges · today: the page's due-today selector (`wardDischargesDueToday`), named by bed and person. */
export function dischargeTodayRows(
  releases: readonly BedRelease[],
  beds: readonly BedItem[],
  now: Instant,
  dateOf: RowDateLabel = (at) => formatInstantWithDay(at, now),
): ComingRow[] {
  return wardDischargesDueToday(releases, now)
    .sort((left, right) => left.expectedAt - right.expectedAt)
    .map((release): ComingRow => {
      const bed = beds.find((item) => item.admissionId === release.admissionId);
      const group = wardFlowReleaseGroup(release, now);
      return {
        key: `out-${release.id}`,
        name: bed?.patientAlias ?? bed?.bedLabel ?? "Name not recorded",
        bedNumber: bed ? Number(bed.bedNumber) : undefined,
        lines: [
          [
            bedWord(bed),
            release.blocker
              ? `Held up · ${release.blocker}`
              : release.state === "confirmed"
                ? "Confirmed"
                : group === "past"
                  ? "Past date"
                  : "Expected",
          ]
            .filter(Boolean)
            .join(" · "),
        ],
        when: dateOf(release.expectedAt),
        tone: release.blocker ? "danger" : release.state === "confirmed" ? "success" : "neutral",
        action: null,
      };
    });
}

/**
 * R2-5-02 (card 31, Josh, 26 Dec 2026): tomorrow's leavers, named from midday the day before, each with
 * the leaving time and what is still open on the discharge checklist. Information only: no row says who
 * owns a job. "Tomorrow" is the working day after the one `isFreeingToday` reads, so nobody drops out
 * of both groups overnight.
 */
export function leavingTomorrowRows(
  releases: readonly BedRelease[],
  admissions: readonly Admission[],
  beds: readonly BedItem[],
  now: Instant,
): ComingRow[] {
  const today = workingDayOf(now);
  // From midday until the working day turns at 07:00.
  if (dayOf(now) === today && minuteOfDay(now) < MIDDAY_MINUTE) return [];
  return releases
    .filter((release) => release.state !== "discharged" && workingDayOf(release.expectedAt) === today + 1)
    .sort((left, right) => left.expectedAt - right.expectedAt)
    .map((release): ComingRow => {
      const bed = beds.find((item) => item.admissionId === release.admissionId);
      const admission = admissions.find((item) => item.id === release.admissionId);
      const open = outstandingDischargeChecks(dischargeChecklist({ ...admission, dependencies: release.dependencies }));
      const state = release.blocker
        ? `Held up · ${release.blocker}`
        : release.state === "confirmed"
          ? "Confirmed"
          : "Expected";
      return {
        key: `tomorrow-${release.id}`,
        name: bed?.patientAlias ?? bed?.bedLabel ?? "Name not recorded",
        bedNumber: bed ? Number(bed.bedNumber) : undefined,
        lines: [
          [bedWord(bed), state].filter(Boolean).join(" · "),
          open.length > 0 ? `Still outstanding: ${open.join(", ")}` : "Checklist settled",
        ],
        when: formatInstant(release.expectedAt),
        tone: release.blocker ? "danger" : release.state === "confirmed" ? "success" : "neutral",
        action: null,
      };
    });
}

/** Between midnight and 07:00 those people leave today, so the heading stops saying tomorrow. */
export function leavingTomorrowTitle(now: Instant): string {
  return dayOf(now) === workingDayOf(now) ? "Expected to leave tomorrow" : "Expected to leave from 07:00";
}

/** The group as Ward home shows it: its heading and its rows. */
export const leavingTomorrow = (...[releases, admissions, beds, now]: Parameters<typeof leavingTomorrowRows>) => ({
  title: leavingTomorrowTitle(now),
  rows: leavingTomorrowRows(releases, admissions, beds, now),
});

/** "Bed 07 freed 07:42": the latest discharge completed today, for the empty Discharges line. */
export function lastFreedToday(
  discharged: readonly BedRelease[],
  beds: readonly BedItem[],
  now: Instant,
): string | undefined {
  const today = discharged
    .filter((release) => release.confirmedAt !== undefined && dayOf(release.confirmedAt) === dayOf(now))
    .sort((left, right) => right.confirmedAt - left.confirmedAt)[0];
  if (!today) return undefined;
  const bed = beds.find((item) => item.preparingReleaseId === today.id || item.admissionId === today.admissionId);
  return `${bedWord(bed) ?? "A bed"} freed ${formatInstantWithDay(today.confirmedAt, now)}.`;
}
