// src/components/ward-management/capacity/planned-admissions-reducer.ts
//
// Planned admissions calendar (stream D, Josh, 9 October 2026): book a known future admission,
// change it, cancel it, and convert it to an ordinary occupied admission when the person arrives.
// Every write is a reducer event, so it reaches the session event log and history like any other.
//
// A booking holds no bed. Only `CONVERT_PLANNED_ADMISSION` moves a capacity figure, and it refuses
// when the ward has no empty, allocatable bed: no booking creates a bed.
import { closedToAdmissionsRefusal } from "../ward-closure";
import { bedsPendingPreparation } from "../ward-bed-availability";
import { lockedBedsFree, openBedsFree } from "../ward-bed-designation";
import { chooseBedNumber, endPreparationForSeatedBed } from "../ward-bed-numbers";
import {
  numberedReservationBeds,
  pendingNumberedReservations,
  type ReservationReferral,
} from "../ward-movement-bed-hold";
import { pulledBedAvailability } from "../ward-ready-beds";
import {
  isPlannedAdmissionCancelReason,
  isPlannedAdmissionLegalStatus,
  isPlannedAdmissionReason,
  isPlannedAdmissionStayDays,
  normalisePlannedAdmissionInitials,
  plannedInitialsRefusal,
  PLANNED_ADMISSION_WINDOW_DAYS,
  plannedArrivalDueAt,
  type Admission,
  type PlannedAdmission,
  type PlannedAdmissionAuthorisationOverride,
} from "../ward-admissions";
import { OVERRIDE_REASONS } from "../ward-change-reasons";
import { finiteInstant, type AuditDecision } from "../ward-audit";
import { emptyCareJourney } from "../ward-care-journey";
import { dayOf, MINUTES_PER_DAY, perthCalendarDay, perthMidnight, type Instant } from "../ward-clock";
import {
  adjustSexMix,
  eligibility,
  mixSexOf,
  PLANNED_ARRIVAL_OVERRIDABLE_GATES,
  type EligibilityGate,
} from "../ward-eligibility";
import type { WardFlowEvent } from "../ward-flow-events";
import type { WardFlowState } from "../ward-flow-reducer";
import { WARD_FLOW_ROLE_LABELS } from "../ward-flow-roles";
import {
  COHORTS,
  RECORDED_SEXES,
  REFERRAL_GENDERS,
  genderReviewNeeded,
  type Cohort,
  type Movement,
  type MovementId,
  type ReferralGender,
  type Unit,
} from "../ward-model";
import { AGE_NOT_RECORDED, cohortFitsAge, patientCohort, type Patient } from "../ward-patients";
import { isDetained } from "../ward-legal-meaning";
import { NOT_RECORDED_OBSERVATION } from "@/components/ward-management/ward-observation";

export type RejectFn = (state: WardFlowState, event: WardFlowEvent, reason: string) => WardFlowState;

/**
 * The reducer's own placement refusal (`eligibilityRefusal` in `ward-flow-reducer.ts`, the one
 * `PULL_PATIENT` calls), passed in rather than imported so this module never imports the reducer
 * at runtime. A conversion takes no override reason of its own; the one exception is the
 * authorisation reason recorded on the booking for its own ward (`waived`, Audit 24-1 CS2-19).
 */
export type PlacementRefusalFn = (
  movement: Movement,
  unit: Unit,
  now: Instant,
  /**
   * Gates a recorded reason answers: the booking's own authorisation reason (Audit 24-1 CS2-19), and
   * the bed-count check when the arrival names a reason (D-223, `PLANNED_ARRIVAL_OVERRIDABLE_GATES`).
   */
  waived?: readonly EligibilityGate[],
) => string | null;

/**
 * Audit 24-1 CS2-19: the reducer's `OVERRIDE_REASON_REQUIRED` fragment, passed in for the same
 * reason as `PlacementRefusalFn`, so a booking's refusal names the state in the words a pull's does.
 */
export type OverrideReasonRequired = string;

type PlannedAdmissionEvent = Extract<
  WardFlowEvent,
  {
    type:
      "BOOK_PLANNED_ADMISSION" | "CHANGE_PLANNED_ADMISSION" | "CANCEL_PLANNED_ADMISSION" | "CONVERT_PLANNED_ADMISSION";
  }
>;

/**
 * The booking seen as the movement `eligibility()` reads, so a conversion is checked by the same
 * gates as a pulled bed: gender designation first (no override path), then every suitability gate.
 * `gender` is the booking's own (the record's for a linked patient, picked for initials only), so a
 * single-sex ward takes a matching booking (Josh, 9 October 2026). With none recorded,
 * conversion requires the coordinator review available through the referral journey. `sex` is
 * never read in its place. `cohort` is the age group the booking was made for, so an adult booked
 * onto an older adult ward is refused.
 */
function plannedAdmissionMovementView(planned: PlannedAdmission, unit: Unit): Movement {
  return {
    id: `WF-${planned.id}` as MovementId,
    originEdId: "",
    openedAt: planned.bookedAt,
    flaggedUrgent: false,
    urgency: 3,
    cohort: planned.ageBand,
    // D-186 item 4: the "detained" rule (`isDetained`) decides which bookings take a locked bed
    // first: detained awaiting examination or an involuntary inpatient, never a referral.
    security: isDetained(planned.legalStatus) ? "Secure" : "Open",
    sex: planned.sex,
    ...(planned.gender === undefined ? {} : { gender: planned.gender }),
    observation: NOT_RECORDED_OBSERVATION,
    highAcuity: false,
    legalStatus: planned.legalStatus,
    statusChanges: [],
    urgencyChanges: [],
    overrides: [],
    stage: "accepted_awaiting_bed",
    owner: "",
    referredUnitIds: [unit.id],
    acceptedUnitId: unit.id,
    declines: [],
    blocker: "",
    withdrawnReferrals: [],
    unwinds: [],
    stageChanges: [],
  };
}

/**
 * Audit 24-1 CS2-19 (Josh, 24 Oct 2026): a booking whose legal status needs an authorised bed, on
 * a ward that is not authorised, is refused unless a reason is recorded, as a pull past the same
 * gate is (`PULL_PATIENT` through `eligibilityRefusal`). The same gate (`authorisation`, read by
 * `eligibility()` on the booking's movement view), the same list (`OVERRIDE_REASONS`, checked by
 * membership, never truthiness) and the same refusal shape. Only this gate is asked at booking:
 * every other suitability gate is still asked when the person arrives (`CONVERT_PLANNED_ADMISSION`).
 *
 * Returns the refusal, or the override to record (`null` when no reason is needed; a reason sent
 * when none is needed is not recorded, as `referralAcceptanceRefusal` records none on a clean verdict).
 */
function failedAuthorisationGate(booking: PlannedAdmission, unit: Unit, now: Instant) {
  return eligibility(plannedAdmissionMovementView(booking, unit), unit, now).gates.find(
    (candidate) => candidate.gate === "authorisation" && !candidate.pass,
  );
}

/**
 * D-223: whether this booking's arrival on `unit` is held up only by an old bed count, so the screen
 * offers the override reason list (`PLANNED_ARRIVAL_OVERRIDABLE_GATES`). Pure.
 */
export function plannedArrivalNeedsBedCountReason(booking: PlannedAdmission, unit: Unit, now: Instant): boolean {
  return eligibility(plannedAdmissionMovementView(booking, unit), unit, now).gates.some(
    (gate) => !gate.pass && (PLANNED_ARRIVAL_OVERRIDABLE_GATES as readonly EligibilityGate[]).includes(gate.gate),
  );
}

function bookingAuthorisationCheck(
  event: Extract<PlannedAdmissionEvent, { type: "BOOK_PLANNED_ADMISSION" | "CHANGE_PLANNED_ADMISSION" }>,
  booking: PlannedAdmission,
  unit: Unit,
  overrideReasonRequired: OverrideReasonRequired,
): { refusal: string } | { refusal: null; override: PlannedAdmissionAuthorisationOverride | null } {
  const gate = failedAuthorisationGate(booking, unit, event.now);
  if (!gate) return { refusal: null, override: null };
  if (event.overrideReason === undefined)
    return {
      refusal:
        `${unit.name} is not eligible for this planned admission — failed gate authorisation: ` +
        `${gate.detail}. This booking ${overrideReasonRequired}.`,
    };
  if (!OVERRIDE_REASONS.includes(event.overrideReason))
    return { refusal: `${event.type} overrideReason must be chosen from OVERRIDE_REASONS` };
  return {
    refusal: null,
    override: { reason: event.overrideReason, unitId: unit.id, at: event.now, by: WARD_FLOW_ROLE_LABELS[event.role] },
  };
}

/** Whether a linked patient already holds a pulled or occupied stay. */
function holdsABed(state: WardFlowState, patientId: string): boolean {
  return state.admissions.some(
    (admission) =>
      admission.patientId === patientId && (admission.state === "pulled" || admission.state === "occupied"),
  );
}

/** Whether a linked patient is on an open movement, still on their way to a bed through it. */
function onAnOpenJourney(state: WardFlowState, patientId: string): boolean {
  // `isOpen` from ward-derivations, spelled out: importing it here closes a runtime import cycle
  // (ward-derivations -> ward-flow-reducer -> this module).
  return state.movements.some(
    (movement) => movement.patientId === patientId && !movement.closure && movement.stage !== "arrived",
  );
}

/**
 * The people who already hold a numbered bed by name on one of `units`, by the same rule as
 * `numberedReservationBeds`. Their bed is already out of Ready (and in a ward's Pulled count), so a
 * booking for the same person must not be counted as fresh demand again (Josh, 11 Nov 2026).
 */
export function patientsHoldingANamedBed(
  units: readonly Unit[],
  admissions: readonly Admission[],
  reservations: readonly (Movement | ReservationReferral)[],
): Set<string> {
  const holders = new Set<string>();
  for (const row of reservations) {
    if (!row.patientId || holders.has(row.patientId)) continue;
    // Only a row carrying a bed number can hold one; the full rule then runs for that row alone.
    const numbered =
      "stage" in row
        ? row.heldBedNumber !== undefined
        : ("destinations" in row ? row.destinations : [row]).some((arm) => arm.heldBedNumber !== undefined);
    if (!numbered) continue;
    const asMovement = "stage" in row ? [row] : [];
    const asReferral = "stage" in row ? [] : [row];
    if (units.some((unit) => numberedReservationBeds(unit, admissions, asMovement, asReferral).size > 0))
      holders.add(row.patientId);
  }
  return holders;
}

/**
 * The bookings still to count as beds needed: booked, on a known ward, due by `until`, and not a
 * linked patient already counted through a waiting movement, already holding a pulled/occupied bed,
 * or already holding a numbered bed by name.
 * Initials-only bookings are always counted: nothing links them to a movement.
 */
export function plannedAdmissionsStillNeedingABed(
  planned: readonly PlannedAdmission[],
  unitIds: ReadonlySet<string>,
  until: Instant,
  waitingMovements: readonly Movement[],
  admissions: readonly Admission[] = [],
  /** People already holding a numbered bed by name (`patientsHoldingANamedBed`): their bed is out of Ready. */
  namedBedHolders: Iterable<string> = [],
): PlannedAdmission[] {
  return bookingsNeedingABed(planned, unitIds, waitingMovements, admissions, namedBedHolders).filter((booking) => {
    // D-701: a day with no time counts only once the whole day is inside the window.
    const due = plannedArrivalDueAt(booking);
    return due !== null && due <= until;
  });
}

/**
 * D-701: the bookings that may arrive by `until` but cannot be placed there, because the day or the
 * time is not known yet. They are in no figure; every forecast says how many it leaves out.
 */
export function plannedAdmissionsNotTimed(
  ...[planned, unitIds, until, waitingMovements, admissions = [], namedBedHolders = []]: Parameters<
    typeof plannedAdmissionsStillNeedingABed
  >
): PlannedAdmission[] {
  return bookingsNeedingABed(planned, unitIds, waitingMovements, admissions, namedBedHolders).filter((booking) => {
    if (booking.expectedArrivalAt === null) return true;
    return booking.expectedArrivalAt <= until && plannedArrivalDueAt(booking)! > until;
  });
}

function bookingsNeedingABed(
  planned: readonly PlannedAdmission[],
  unitIds: ReadonlySet<string>,
  waitingMovements: readonly Movement[],
  admissions: readonly Admission[],
  namedBedHolders: Iterable<string>,
): PlannedAdmission[] {
  const accountedPatientIds = new Set<string>([
    ...waitingMovements.map((movement) => movement.patientId).filter((id): id is NonNullable<typeof id> => Boolean(id)),
    ...namedBedHolders,
  ]);
  // The booking remains on the calendar after an ordinary movement is pulled or arrives.
  // Its bed has already left Ready; do not count that same person as fresh demand again.
  for (const admission of admissions) {
    if (admission.patientId && (admission.state === "pulled" || admission.state === "occupied")) {
      accountedPatientIds.add(admission.patientId);
    }
  }
  return planned.filter(
    (booking) =>
      booking.state === "booked" &&
      unitIds.has(booking.unitId) &&
      (booking.patientId === null || !accountedPatientIds.has(booking.patientId)),
  );
}

/**
 * Why a linked patient's booked age group is not the record's on the expected arrival's calendar
 * date, or null when it is. The reducer holds no calendar: that date is the event's `calendarDate`
 * (today) moved on by the whole days between `now` and the arrival, so a birthday inside the
 * booking window (turning 25 or 65) counts.
 */
function linkedAgeBandRefusal(
  event: Extract<PlannedAdmissionEvent, { type: "BOOK_PLANNED_ADMISSION" | "CHANGE_PLANNED_ADMISSION" }>,
  dateOfBirth: string,
  ageBand: Cohort,
): string | null {
  const today = bookingCalendarDate(event.calendarDate);
  if (today === null)
    return `${event.type} needs today's calendar date (yyyy-mm-dd) to check a linked patient's age group`;
  const calendar = perthCalendarDay(today);
  const arrivalDay = perthMidnight(
    calendar.year,
    calendar.monthIndex,
    // D-701: with no day yet, the age group is checked as of today, and again when a day is recorded.
    calendar.day + dayOf(event.expectedArrivalAt ?? event.now) - dayOf(event.now),
  );
  const recorded = patientCohort(dateOfBirth, arrivalDay);
  return cohortFitsAge(ageBand, dateOfBirth, arrivalDay)
    ? null
    : `${event.expectedArrivalAt === null ? "Today" : "On the expected arrival date"} this patient's recorded date of birth gives the ${recorded} age group, not ${ageBand}.`;
}

function recordHasNoAge(state: { patients: readonly Patient[] }, patientId: string | null): boolean {
  const patient = state.patients.find((candidate) => candidate.id === patientId);
  return patient !== undefined && patientCohort(patient.dateOfBirth) === AGE_NOT_RECORDED;
}

/** A "yyyy-mm-dd" Perth calendar date, independent of the browser or server's zone. */
function bookingCalendarDate(value: unknown): Date | null {
  if (typeof value !== "string") return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/u.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  const day = Number(match[3]);
  const date = perthMidnight(year, monthIndex, day);
  const read = perthCalendarDay(date);
  return read.year === year && read.monthIndex === monthIndex && read.day === day ? date : null;
}

function nextPlannedAdmissionId(sequence: number): string {
  return `PA-${String(sequence).padStart(2, "0")}`;
}

function plannedAdmissions(state: WardFlowState): PlannedAdmission[] {
  return Array.isArray(state.plannedAdmissions) ? state.plannedAdmissions : [];
}

/** A ward caller must name the ward it acts for, and may act only for that ward. */
function wardScopeRefusal(event: PlannedAdmissionEvent, unitIds: readonly string[]): string | null {
  if (event.role !== "ward") return null;
  if (!event.actingUnitId) return `${event.type} raised as ward must state its actingUnitId`;
  if (unitIds.some((unitId) => unitId !== event.actingUnitId))
    return `ward ${event.actingUnitId} can act only on its own planned admissions`;
  return null;
}

/** Shared checks for the fields a booking and a change both carry. */
function bookingFieldsRefusal(
  state: WardFlowState,
  event: Extract<PlannedAdmissionEvent, { type: "BOOK_PLANNED_ADMISSION" | "CHANGE_PLANNED_ADMISSION" }>,
): string | null {
  if (!isPlannedAdmissionReason(event.reason)) return `${event.type} reason must be chosen from the listed reasons`;
  if (!state.units.some((unit) => unit.id === event.unitId)) return `no unit found for id ${event.unitId}`;
  // D-701: only null means "not known yet"; a missing or broken value is still refused.
  if (event.expectedArrivalAt !== null && finiteInstant(event.expectedArrivalAt) === null)
    return `${event.type} expectedArrivalAt must be a finite instant`;
  if (event.arrivalTimeNotKnown !== undefined && event.arrivalTimeNotKnown !== true)
    return `${event.type} arrivalTimeNotKnown must be true or left out`;
  if (event.arrivalTimeNotKnown && event.expectedArrivalAt === null)
    return `${event.type} needs a day before it can say the time is not known`;
  if (
    event.expectedArrivalAt !== null &&
    event.expectedArrivalAt > event.now + PLANNED_ADMISSION_WINDOW_DAYS * MINUTES_PER_DAY
  )
    return `${event.type} expected arrival must fall within the next ${PLANNED_ADMISSION_WINDOW_DAYS} days`;
  if (event.expectedStayDays !== null && !isPlannedAdmissionStayDays(event.expectedStayDays))
    return `${event.type} expectedStayDays must be a whole number of days within the form's bound`;
  if (!isPlannedAdmissionLegalStatus(event.legalStatus))
    return `${event.type} legalStatus must be chosen from the listed statuses`;
  if (event.gender !== undefined && !(REFERRAL_GENDERS as readonly string[]).includes(event.gender))
    return `${event.type} gender must be chosen from the listed genders`;
  return null;
}

type ArrivalFields = Pick<PlannedAdmission, "expectedArrivalAt" | "arrivalTimeNotKnown">;

/** The arrival as it is kept: a day with no time is held as the start of that day, never as typed. */
function recordedArrival(event: ArrivalFields): ArrivalFields {
  if (event.expectedArrivalAt === null || !event.arrivalTimeNotKnown)
    return { expectedArrivalAt: event.expectedArrivalAt };
  return { expectedArrivalAt: dayOf(event.expectedArrivalAt) * MINUTES_PER_DAY, arrivalTimeNotKnown: true };
}

function sameArrival(a: ArrivalFields, b: ArrivalFields): boolean {
  return a.expectedArrivalAt === b.expectedArrivalAt && a.arrivalTimeNotKnown === b.arrivalTimeNotKnown;
}

function arrivalIsPast(event: ArrivalFields & { now: Instant }): boolean {
  const due = plannedArrivalDueAt(event);
  return due !== null && due < event.now;
}

/** The record's own gender for a linked patient, never the caller's; absent when not recorded. */
function recordGender(state: WardFlowState, patientId: string): ReferralGender | undefined {
  return state.patients.find((candidate) => candidate.id === patientId)?.gender;
}

/**
 * Handles the four planned-admission events, or returns `null` for any other event.
 */
export function reducePlannedAdmissionEvent(
  state: WardFlowState,
  event: WardFlowEvent,
  decision: AuditDecision,
  reject: RejectFn,
  placementRefusal: PlacementRefusalFn,
  overrideReasonRequired: OverrideReasonRequired,
): WardFlowState | null {
  switch (event.type) {
    case "BOOK_PLANNED_ADMISSION": {
      if (finiteInstant(event.now) === null) return reject(state, event, "BOOK_PLANNED_ADMISSION needs a finite time");
      const fields = bookingFieldsRefusal(state, event);
      if (fields) return reject(state, event, fields);
      if (arrivalIsPast(event))
        return reject(state, event, "BOOK_PLANNED_ADMISSION expected arrival must not be in the past");
      const scope = wardScopeRefusal(event, [event.unitId]);
      if (scope) return reject(state, event, scope);
      // Audit 2 E-02 (Josh, 20 Oct 2026): a closed ward takes no new booking until a person reopens it.
      const bookedUnit = state.units.find((unit) => unit.id === event.unitId);
      const closedRefusal = bookedUnit ? closedToAdmissionsRefusal(bookedUnit) : null;
      if (closedRefusal) return reject(state, event, closedRefusal);
      if (!(RECORDED_SEXES as readonly string[]).includes(event.sex))
        return reject(state, event, "BOOK_PLANNED_ADMISSION sex must be chosen from the recorded sexes");
      if (!(COHORTS as readonly string[]).includes(event.ageBand))
        return reject(state, event, "BOOK_PLANNED_ADMISSION ageBand must be chosen from the listed age groups");
      const hasPatient = typeof event.patientId === "string" && event.patientId.length > 0;
      const hasInitials = typeof event.initials === "string" && event.initials.trim().length > 0;
      if (hasPatient === hasInitials)
        return reject(state, event, "BOOK_PLANNED_ADMISSION needs either an existing patient or initials, not both");
      let initials: string | null = null;
      if (hasPatient) {
        const patient = state.patients.find((candidate) => candidate.id === event.patientId);
        if (!patient) return reject(state, event, `no patient found for id ${event.patientId}`);
        // The same rule the booking picker applies: a person in a bed is not booked a second one.
        if (holdsABed(state, event.patientId as string))
          return reject(state, event, "This patient already has a bed pulled or occupies a ward.");
        if (
          plannedAdmissions(state).some(
            (planned) => planned.state === "booked" && planned.patientId === event.patientId,
          )
        )
          return reject(state, event, "This patient already has a planned admission booked.");
        // A linked patient's age group is the record's, never the caller's: a Youth record booked
        // as Adult would otherwise pass the cohort gate onto an Adult ward when it converts.
        const ageBand = linkedAgeBandRefusal(event, patient.dateOfBirth, event.ageBand);
        if (ageBand) return reject(state, event, ageBand);
      } else {
        initials = normalisePlannedAdmissionInitials(event.initials);
        if (initials === null)
          return reject(
            state,
            event,
            `BOOK_PLANNED_ADMISSION: ${(typeof event.initials === "string" && plannedInitialsRefusal(event.initials)) || "Initials are one to three letters."}`,
          );
      }
      // A linked patient's gender is the record's, as their age group is: the event's own value
      // is ignored. Initials only carry what the person booking picked, or nothing.
      const gender = hasPatient ? recordGender(state, event.patientId as string) : event.gender;
      // Engine audit item 4 (MECH-8): the same initials-only booking sent again (a second tab) while
      // the first is still booked is one booking. Linked patients are already refused above.
      if (
        initials !== null &&
        plannedAdmissions(state).some(
          (planned) =>
            planned.state === "booked" &&
            planned.patientId === null &&
            // Only a repeat of the same send: unchanged, from the same desk, within two minutes. A
            // distinct booking that happens to share every detail later on is kept.
            planned.changeCount === 0 &&
            event.now - planned.bookedAt >= 0 &&
            event.now - planned.bookedAt <= 2 &&
            planned.bookedBy === WARD_FLOW_ROLE_LABELS[event.role] &&
            planned.gender === gender &&
            planned.initials === initials &&
            planned.unitId === event.unitId &&
            sameArrival(planned, recordedArrival(event)) &&
            planned.sex === event.sex &&
            planned.ageBand === event.ageBand &&
            planned.reason === event.reason &&
            planned.expectedStayDays === event.expectedStayDays &&
            planned.legalStatus === event.legalStatus,
        )
      )
        return state;
      const sequence = state.plannedAdmissionSequence + 1;
      const booked: PlannedAdmission = {
        id: nextPlannedAdmissionId(sequence),
        patientId: hasPatient ? (event.patientId ?? null) : null,
        initials,
        sex: event.sex,
        ...(gender === undefined ? {} : { gender }),
        reason: event.reason,
        unitId: event.unitId,
        ...recordedArrival(event),
        expectedStayDays: event.expectedStayDays,
        legalStatus: event.legalStatus,
        ageBand: event.ageBand,
        state: "booked",
        bookedAt: event.now,
        bookedBy: WARD_FLOW_ROLE_LABELS[event.role],
        changedAt: null,
        changeCount: 0,
        cancelledAt: null,
        cancelReason: null,
        convertedAt: null,
        admissionId: null,
      };
      // Audit 24-1 CS2-19: checked on the booking as it would be kept, so the forecast never counts
      // a booking the authorisation gate refused.
      const authorisation = bookedUnit
        ? bookingAuthorisationCheck(event, booked, bookedUnit, overrideReasonRequired)
        : { refusal: null, override: null };
      if (authorisation.refusal !== null) return reject(state, event, authorisation.refusal);
      if (authorisation.override) booked.authorisationOverride = authorisation.override;
      decision.outcome = "accepted";
      decision.reasonCode = "none";
      return {
        ...state,
        plannedAdmissions: [...plannedAdmissions(state), booked],
        plannedAdmissionSequence: sequence,
      };
    }

    case "CHANGE_PLANNED_ADMISSION": {
      if (finiteInstant(event.now) === null)
        return reject(state, event, "CHANGE_PLANNED_ADMISSION needs a finite time");
      const planned = plannedAdmissions(state).find((candidate) => candidate.id === event.plannedAdmissionId);
      if (!planned) return reject(state, event, "This planned admission was not found");
      if (planned.state !== "booked")
        return reject(state, event, `This planned admission is ${planned.state} and can no longer change`);
      const fields = bookingFieldsRefusal(state, event);
      if (fields) return reject(state, event, fields);
      const scope = wardScopeRefusal(event, [planned.unitId, event.unitId]);
      if (scope) return reject(state, event, scope);
      // Audit 2 E-02: moving a booking to a closed ward is a new admission there and is refused. A
      // booking already at the ward when it closed stands, as existing holds do.
      const changedUnit = state.units.find((unit) => unit.id === event.unitId);
      const closedRefusal =
        changedUnit && event.unitId !== planned.unitId ? closedToAdmissionsRefusal(changedUnit) : null;
      if (closedRefusal) return reject(state, event, closedRefusal);
      // A new arrival time may not be in the past; an overdue booking keeps its own time while its
      // other fields are edited.
      if (!sameArrival(planned, recordedArrival(event)) && arrivalIsPast(event))
        return reject(state, event, "CHANGE_PLANNED_ADMISSION expected arrival must not be in the past");
      // Moving a linked booking's arrival to another day can cross a birthday that changes its
      // age group; the booked age group must still be the record's on the new day.
      if (
        planned.patientId !== null &&
        event.expectedArrivalAt !== null &&
        (planned.expectedArrivalAt === null || dayOf(event.expectedArrivalAt) !== dayOf(planned.expectedArrivalAt))
      ) {
        const patient = state.patients.find((candidate) => candidate.id === planned.patientId);
        if (!patient) return reject(state, event, `no patient found for id ${planned.patientId}`);
        const ageBand = linkedAgeBandRefusal(event, patient.dateOfBirth, planned.ageBand);
        if (ageBand) return reject(state, event, ageBand);
      }
      // Linked: the record's gender, re-read. Initials only: the newly picked one, or the booking's
      // own when the change names none.
      const gender =
        planned.patientId !== null ? recordGender(state, planned.patientId) : (event.gender ?? planned.gender);
      const changed: PlannedAdmission = {
        ...planned,
        reason: event.reason,
        unitId: event.unitId,
        ...recordedArrival(event),
        expectedStayDays: event.expectedStayDays,
        legalStatus: event.legalStatus,
        // D-562 item 6: with no age on the record the age group follows the ward, as at booking.
        ...(changedUnit && recordHasNoAge(state, planned.patientId) ? { ageBand: changedUnit.cohort } : {}),
        changedAt: event.now,
        changeCount: planned.changeCount + 1,
      };
      if (!event.arrivalTimeNotKnown) delete changed.arrivalTimeNotKnown;
      if (gender === undefined) delete changed.gender;
      else changed.gender = gender;
      // Audit 24-1 CS2-19: a change that moves the booking to another ward, or gives it a legal
      // status that now needs an authorised bed, answers the authorisation gate as a new booking
      // does. A booking already standing at its ward on the same footing stays, as a booking at a
      // ward that has since closed does (Audit 2 E-02); a reason it already carries for this ward
      // is kept unless a new one is chosen. A booking that lands where no reason is needed keeps
      // none: the reason was about the ward it has left.
      if (changedUnit) {
        const keptOverride =
          planned.authorisationOverride?.unitId === event.unitId ? planned.authorisationOverride : undefined;
        const alreadyStanding =
          planned.unitId === event.unitId && failedAuthorisationGate(planned, changedUnit, event.now) !== undefined;
        const authorisation =
          event.overrideReason === undefined &&
          (alreadyStanding || keptOverride !== undefined) &&
          failedAuthorisationGate(changed, changedUnit, event.now) !== undefined
            ? { refusal: null, override: keptOverride ?? null }
            : bookingAuthorisationCheck(event, changed, changedUnit, overrideReasonRequired);
        if (authorisation.refusal !== null) return reject(state, event, authorisation.refusal);
        if (authorisation.override) changed.authorisationOverride = authorisation.override;
        else delete changed.authorisationOverride;
      }
      decision.outcome = "accepted";
      decision.reasonCode = "none";
      return {
        ...state,
        plannedAdmissions: plannedAdmissions(state).map((candidate) =>
          candidate.id === planned.id ? changed : candidate,
        ),
      };
    }

    case "CANCEL_PLANNED_ADMISSION": {
      if (finiteInstant(event.now) === null)
        return reject(state, event, "CANCEL_PLANNED_ADMISSION needs a finite time");
      const planned = plannedAdmissions(state).find((candidate) => candidate.id === event.plannedAdmissionId);
      if (!planned) return reject(state, event, "This planned admission was not found");
      if (planned.state !== "booked") return reject(state, event, `This planned admission is already ${planned.state}`);
      if (!isPlannedAdmissionCancelReason(event.reason))
        return reject(state, event, "CANCEL_PLANNED_ADMISSION reason must be chosen from the listed reasons");
      if (event.unitId !== planned.unitId)
        return reject(state, event, "CANCEL_PLANNED_ADMISSION unitId must be the booking's own ward");
      const scope = wardScopeRefusal(event, [planned.unitId]);
      if (scope) return reject(state, event, scope);
      decision.outcome = "accepted";
      decision.reasonCode = "none";
      return {
        ...state,
        plannedAdmissions: plannedAdmissions(state).map((candidate) =>
          candidate.id === planned.id
            ? { ...candidate, state: "cancelled" as const, cancelledAt: event.now, cancelReason: event.reason }
            : candidate,
        ),
      };
    }

    case "CONVERT_PLANNED_ADMISSION": {
      if (finiteInstant(event.now) === null)
        return reject(state, event, "CONVERT_PLANNED_ADMISSION needs a finite time");
      const planned = plannedAdmissions(state).find((candidate) => candidate.id === event.plannedAdmissionId);
      if (!planned) return reject(state, event, "This planned admission was not found");
      if (planned.state !== "booked") return reject(state, event, `This planned admission is already ${planned.state}`);
      if (event.unitId !== planned.unitId)
        return reject(state, event, "CONVERT_PLANNED_ADMISSION unitId must be the booking's own ward");
      const scope = wardScopeRefusal(event, [planned.unitId]);
      if (scope) return reject(state, event, scope);
      const unit = state.units.find((candidate) => candidate.id === planned.unitId);
      if (!unit) return reject(state, event, `no unit found for id ${planned.unitId}`);
      if (unit.isClosed) return reject(state, event, `${unit.name} is closed to new admissions`);
      // A linked patient already in a bed, or still on an open movement, arrives through that
      // record, never through a second, parallel one.
      if (planned.patientId !== null && holdsABed(state, planned.patientId))
        return reject(state, event, "This patient already has another bed pulled or occupies another ward.");
      if (planned.patientId !== null && onAnOpenJourney(state, planned.patientId))
        return reject(
          state,
          event,
          "This patient is on an open movement. Record the arrival on that movement, or close it first.",
        );
      // Same order as `PULL_PATIENT`: the physical bed facts first, then the eligibility gates.
      const livePulled = state.admissions.filter(
        (admission) => admission.unitId === unit.id && admission.state === "pulled" && admission.movementId !== null,
      ).length;
      const reservations = pendingNumberedReservations(unit, state);
      const ready = pulledBedAvailability(unit, livePulled).ready - reservations.total;
      const freeLocked = Math.max(0, lockedBedsFree(unit) - reservations.locked);
      const freeOpen = Math.max(0, openBedsFree(unit) - reservations.open);
      if (ready <= 0) return reject(state, event, `${unit.name} has no empty bed to admit this planned arrival`);
      const pending = bedsPendingPreparation(unit.id, state.bedReleases);
      if (pending > 0 && ready <= pending)
        return reject(
          state,
          event,
          `every free bed at ${unit.name} is still being made ready (${pending} pending); a patient cannot be admitted to a bed that is not open`,
        );
      // A linked booking reads the record's gender now, so a booking made before gender was kept
      // on bookings (a seed, or an older save) is checked against the record too.
      const view = plannedAdmissionMovementView(
        planned.patientId === null ? planned : { ...planned, gender: recordGender(state, planned.patientId) },
        unit,
      );
      // `PULL_PATIENT` lets a recorded override reason take an open bed when no locked bed is free.
      // A booking has no override path, so the same fact is a plain refusal here.
      if (view.security === "Secure" && freeLocked <= 0)
        return reject(state, event, `No locked bed is free at ${unit.name} for this planned arrival.`);
      // Audit 24-1 CS2-19: a booking accepted with a recorded reason for this same ward is not then
      // refused at arrival on that gate, as a pull with a recorded reason is not. Only the
      // authorisation gate: every other gate is still asked, and a reason recorded for another
      // ward, or none at all, buys nothing.
      // D-223 (Josh, 14 Nov 2026), Together-X2-4: the person is on the ward, so an arrival recorded
      // while the bed count is old may name a reason from the override list. It answers the bed-count
      // check alone; the gender check (above any waiver) and every other gate still refuse.
      if (event.overrideReason !== undefined && !OVERRIDE_REASONS.includes(event.overrideReason))
        return reject(state, event, `${event.type} overrideReason must be chosen from OVERRIDE_REASONS`);
      const waived: EligibilityGate[] = [
        ...(planned.authorisationOverride?.unitId === unit.id ? (["authorisation"] as const) : []),
        ...(event.overrideReason !== undefined ? PLANNED_ARRIVAL_OVERRIDABLE_GATES : []),
      ];
      const ineligible = placementRefusal(view, unit, event.now, waived);
      if (ineligible)
        return reject(state, event, ineligible.replace(`for movement ${view.id}`, "for this planned admission"));
      if (genderReviewNeeded(view.gender, view.sex))
        return reject(
          state,
          event,
          "This planned arrival needs a coordinator gender placement review. Use the referral journey to record the review before allocating a bed.",
        );
      const bedKind: "locked" | "open" = view.security === "Secure" ? "locked" : freeOpen > 0 ? "open" : "locked";
      // H10, D-210 (Josh, 14 Nov 2026): the arrival takes a real bed of the kind it takes.
      const bedNumber = chooseBedNumber(unit, state, bedKind);
      const sequence = state.admissionSequence + 1;
      const admission: Admission = {
        id: `AD-ARR-${String(sequence).padStart(2, "0")}`,
        unitId: unit.id,
        // A booking records no observation level, so the new stay holds none until the ward records
        // one; it is never written as General (root-cause fix 3.5, Josh 13 Nov 2026).
        observation: NOT_RECORDED_OBSERVATION,
        highAcuity: false,
        referralId: null,
        movementId: null,
        plannedLegalStatus: planned.legalStatus,
        patientId: planned.patientId,
        sex: planned.sex,
        // The gender the ward gates just read, so the ward's counts and the departure follow it too.
        ...(view.gender === undefined ? {} : { gender: view.gender }),
        homeRegion: null,
        tentativeDiagnosis: null,
        bedKind,
        ...(bedNumber === undefined ? {} : { bedNumber }),
        state: "occupied",
        pulledAt: event.now,
        arrivedAt: event.now,
        awayAtEmergencyDepartmentSince: null,
        expectedDischargeAt: null,
        dischargeDateMoves: 0,
        dischargeDateSetAt: null,
        dischargeDateSetBy: null,
        dischargeConfirmedAt: null,
        dischargeConfirmedBy: null,
        blockReason: null,
        leavingDestination: null,
        leftAt: null,
        followUp: null,
        careJourney: emptyCareJourney(),
        dischargeBarrier: null,
        dischargeCriteria: null,
        stepDownCandidate: false,
      };
      const updatedUnit: Unit = {
        ...unit,
        empty: { ...unit.empty, value: unit.empty.value - 1 },
        allocatable: { ...unit.allocatable, value: unit.allocatable.value - 1 },
        allocatableLocked: bedKind === "locked" ? Math.max(0, unit.allocatableLocked - 1) : unit.allocatableLocked,
        sexMix: adjustSexMix(unit.sexMix, mixSexOf(view.gender, planned.sex), 1),
      };
      decision.outcome = "accepted";
      decision.reasonCode = "none";
      return {
        ...state,
        units: state.units.map((candidate) => (candidate.id === unit.id ? updatedUnit : candidate)),
        admissions: [...state.admissions, admission],
        admissionSequence: sequence,
        // A4-24: an arrival seated in a bed still being made ready ends that bed's marker.
        bedReleases: endPreparationForSeatedBed(state.bedReleases, state.admissions, unit.id, bedNumber),
        plannedAdmissions: plannedAdmissions(state).map((candidate) =>
          candidate.id === planned.id
            ? { ...candidate, state: "arrived" as const, convertedAt: event.now as Instant, admissionId: admission.id }
            : candidate,
        ),
      };
    }

    default:
      return null;
  }
}
