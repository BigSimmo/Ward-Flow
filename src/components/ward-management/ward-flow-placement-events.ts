import { examinationStopsMove } from "@/components/ward-management/ward-after-examination";
import { type AuditDecision } from "./ward-audit";
import { cancelRetainedTransport } from "./ward-transport-cancellation";
import { emptyCareJourney } from "./ward-care-journey";
import {
  lacksObservationStaff,
  remainingHighAcuityCapacity,
  remainingSpeciallingCapacity,
  type Admission,
} from "@/components/ward-management/ward-admissions";
import {
  observationIsRecorded,
  observationSummary,
  PULL_NEEDS_OBSERVATION_LEVEL,
} from "@/components/ward-management/ward-observation";
import { notClearedPullRefusal } from "@/components/ward-management/ward-medical-clearance";
import { lockedBedsFree, openBedsFree, numberedBedKind } from "@/components/ward-management/ward-bed-designation";
import { isWardTransferJourney } from "./ward-left-on-transfer";
import { endedTransferJourney, withTransferAnswerReopened } from "./ward-transfer-journey";
import { OVERRIDE_REASONS, RELEASE_PULL_REASONS } from "@/components/ward-management/ward-change-reasons";
import { PULL_TIME_NOT_RUN_OUT_REASON, releasePullReasonTooEarly } from "@/components/ward-management/ward-bed-hold";
import { heldUnitAuthorisationRefusal } from "@/components/ward-management/ward-held-legal-check";
import { examinationOutcomeInSentence } from "@/components/ward-management/ward-legal-forms";
import { isExaminationAwaitingReleaseBlocker } from "@/components/ward-management/ward-examination-hold-up";
import { pulledBedAvailability } from "@/components/ward-management/ward-ready-beds";
import { type WardFlowEvent } from "@/components/ward-management/ward-flow-events";
import {
  BLOCKERS_MEANING_NOTHING_IS_BLOCKING,
  EXTRA_TRAVEL_HOLD_MINUTES,
  MOVEMENT_STAGES,
  STEP_BACK_REASONS,
  type Movement,
  type Unit,
} from "@/components/ward-management/ward-model";
import { stageCopy } from "@/components/ward-management/ward-stage-copy";
import {
  PULL_HOLD_EXTENSION_MINUTES,
  PULL_HOLD_MAX_TOTAL_MINUTES,
} from "@/components/ward-management/ward-operational-defaults";
import {
  extendedPullExpiry,
  canExtendPullAtStage,
  pullExtensionChoices,
} from "@/components/ward-management/ward-bed-hold-extension";
import { movementBedReservation, pendingNumberedReservations } from "./ward-movement-bed-hold";
import { chooseBedNumber, endPreparationForSeatedBed } from "./ward-bed-numbers";
import { withReferralAcceptanceReopened } from "./referrals/referral-arm-reopen";
import { sendingDeskOf } from "./ward-sending-desk";
import type { PlacementEventHelpers, WardFlowState } from "./ward-flow-reducer";

/**
 * Pulling a bed for a movement and giving it back: `reduceClinicalEvent`'s cases for these events,
 * moved here unchanged. The reducer passes its helpers in, since this file may not import the
 * reducer at run time.
 */
export type PlacementEvent = Extract<
  WardFlowEvent,
  {
    type:
      | "PULL_PATIENT"
      | "EXTEND_PULL"
      | "RELEASE_PULL"
      | "RELEASE_HELD_BED"
      | "RELEASE_DIVERTED_BED"
      | "STEP_BACK_STAGE"
      | "RELEASE_AND_REOPEN_SEARCH";
  }
>;

/** The hold-up a one-tap pull's journey starts with (`ward-flow-referral-send-events.ts`). */
const AWAITING_BED_PULL = "Awaiting bed pull";

/**
 * FE-24: the bed is pulled, so the hold-up note written before it no longer stands. The note goes
 * from the live line and is kept on the pull's own stage change. The engine's own "waiting for a
 * bed" sentences are cleared without a copy: nobody wrote them, and Undo restates them. A hold only
 * a bed release can end (examination, diversion) is never cleared here.
 */
function holdUpClearedByPull(
  movement: Movement,
  sentences: PlacementEventHelpers["STAGE_TRANSITION_BLOCKERS"],
): { blocker: string; kept: { clearedHoldUp?: string } } {
  const note = movement.blocker.trim();
  if (
    note === "" ||
    BLOCKERS_MEANING_NOTHING_IS_BLOCKING.some((inactive) => inactive === note) ||
    isExaminationAwaitingReleaseBlocker(movement.blocker) ||
    note === sentences.divertedAwaitingRelease ||
    note === sentences.transportStoppedAwaitingRelease
  )
    return { blocker: movement.blocker, kept: {} };
  const engineWords = note === sentences.accepted || note === AWAITING_BED_PULL;
  return { blocker: "None — cleared", kept: engineWords ? {} : { clearedHoldUp: movement.blocker } };
}

export function reducePlacementEvent(
  state: WardFlowState,
  event: PlacementEvent,
  decision: AuditDecision,
  helpers: PlacementEventHelpers,
): WardFlowState {
  const {
    HIGH_ACUITY_STAFFING_REFUSAL,
    OVERRIDE_REASON_REQUIRED,
    STAGE_TRANSITION_BLOCKERS,
    appendNotices,
    eligibilityRefusal,
    findMovement,
    findUnit,
    heldUnitGenderRefusal,
    makeNotice,
    movementHoldsBedByStage,
    movementSourceAdmission,
    pullOverrides,
    reject,
    releasePulledBedAndAdmission,
    replaceMovement,
    replaceUnit,
    wardActingMovementRefusal,
    withoutReferralBedHold,
  } = helpers;
  switch (event.type) {
    case "PULL_PATIENT": {
      const actingRefusal = wardActingMovementRefusal(event);
      if (actingRefusal) return reject(state, event, actingRefusal);
      const movement = findMovement(state, event.movementId);
      if (!movement) return reject(state, event, `no movement found for id ${event.movementId}`);
      if (movement.closure) {
        return reject(state, event, `cannot pull a bed for a closed movement (${movement.closure.reason})`);
      }
      // MECH-11 (30 Nov 2026, defence in depth; arrival has its own check in PATIENT_ARRIVED): a pull may
      // not be stamped before the journey opened or its ward accepted. The server stamps its own time.
      if (event.now < Math.max(movement.openedAt, movement.acceptedAt ?? Number.NEGATIVE_INFINITY)) {
        return reject(state, event, "The time of the pull cannot be before the journey was opened or accepted");
      }
      if (movement.stage !== "accepted_awaiting_bed") {
        return reject(
          state,
          event,
          `cannot pull a bed at the movement's current stage (${stageCopy[movement.stage].label})`,
        );
      }
      if (movement.acceptedUnitId !== event.unitId) {
        return reject(
          state,
          event,
          `movement ${movement.id} was accepted at ${movement.acceptedUnitId ?? "no unit"}, not ${event.unitId}`,
        );
      }
      // D-188, tightened to every pull (Josh, 13 Nov 2026): no bed is pulled, or restored to pulled,
      // while the journey's observation level is "Not recorded". Record one first.
      if (!observationIsRecorded(movement.observation)) return reject(state, event, PULL_NEEDS_OBSERVATION_LEVEL);
      // Clinical sitting 26 Dec 2026, Q27a: warns and needs a listed reason; it never blocks.
      const clearanceRefusal = notClearedPullRefusal(movement, state.referrals, event.notClearedReason);
      if (clearanceRefusal) return reject(state, event, clearanceRefusal);
      const pullReason = event.notClearedReason === undefined ? {} : { reason: event.notClearedReason };
      // P1-3 (Ward Lead ruling): by `PULL_PATIENT` the movement is already accepted at this unit,
      // so either gender judgement failing means a correction landed after acceptance. See
      // `heldUnitGenderRefusal`.
      const heldGenderRefusal = heldUnitGenderRefusal(state, movement, event.now);
      if (heldGenderRefusal) return reject(state, event, heldGenderRefusal);
      /**
       * A movement that still holds a bed is restored to `pulled`, never given a second bed (owner
       * decision). `STEP_BACK_STAGE` keeps the bed and `admissionId` (rulings E/F).
       *
       * Runs before every capacity and eligibility check: nothing is consumed, and those checks
       * would count the patient's own held bed against them.
       */
      /**
       * Archived D-14 / R4: `resolvedReferral` inlines `referralForMovement`'s resolution (importing
       * `ward-derivations.ts` would be circular). `undefined` when the movement has no `referralId`
       * or it does not resolve. Computed once, with `patientId`, so the "already in a bed" check
       * below and the new stay's fields agree on who the patient is.
       */
      const resolvedReferral =
        movement.referralId === undefined
          ? undefined
          : state.referrals.find((referral) => referral.id === movement.referralId);
      const patientId = resolvedReferral?.patientId ?? movement.patientId ?? event.patientId;
      const source = movementSourceAdmission(state, movement);
      if (
        ((movement.sourceAdmissionId != null || movement.referralSourceAdmissionId !== undefined) && !source) ||
        (source && (source.state !== "occupied" || source.patientId !== patientId || source.unitId === event.unitId))
      ) {
        return reject(state, event, "Repatriation needs the patient's occupied source stay at a different ward.");
      }
      if (
        patientId &&
        state.admissions.some(
          (a) =>
            a.patientId === patientId &&
            (a.state === "pulled" || a.state === "occupied") &&
            a.id !== movement.admissionId &&
            a.id !== source?.id,
        )
      ) {
        return reject(
          state,
          event,
          "This patient already has a bed pulled or occupies a ward; use a recorded transfer.",
        );
      }
      if (movement.admissionId !== undefined) {
        const held = state.admissions.find((admission) => admission.id === movement.admissionId);
        if (!held || held.unitId !== event.unitId) {
          return reject(
            state,
            event,
            `movement ${movement.id} points at admission ${movement.admissionId}, which is not a bed pulled at ${event.unitId}; it cannot be restored or pulled again`,
          );
        }
        const restoreUnit = findUnit(state, event.unitId);
        if (!restoreUnit) return reject(state, event, `no unit found for id ${event.unitId}`);
        // Second pull re-runs one-to-one and acuity checks and does not count this person's own held bed.
        const admissionsExcludingOwn = state.admissions.filter((admission) => admission.id !== movement.admissionId);
        const speciallingAnsweredRestore =
          event.overrideReason !== undefined && OVERRIDE_REASONS.includes(event.overrideReason);
        if (
          !speciallingAnsweredRestore &&
          lacksObservationStaff(movement.observation, restoreUnit, admissionsExcludingOwn)
        ) {
          return reject(
            state,
            event,
            `${restoreUnit.name} has not enough observation staff left; this patient needs ${observationSummary(movement.observation)} and the ward cannot staff it`,
          );
        }
        const acuityOverrideNeededRestore =
          movement.highAcuity && remainingHighAcuityCapacity(restoreUnit, admissionsExcludingOwn) <= 0;
        const acuityAnsweredRestore =
          event.overrideReason !== undefined &&
          OVERRIDE_REASONS.includes(event.overrideReason) &&
          event.numConsulted === true;
        if (!acuityAnsweredRestore && acuityOverrideNeededRestore) {
          return reject(
            state,
            event,
            `${restoreUnit.name} ${HIGH_ACUITY_STAFFING_REFUSAL}. This placement ${OVERRIDE_REASON_REQUIRED} and the nurse unit manager consulted.`,
          );
        }
        // Audit 2 E-03 (Josh, 20 Oct 2026): a legal status change since the bed was held can leave
        // it at a ward not set up for involuntary admissions. Restoring the hold then needs a
        // recorded reason, which `pullOverrides` keeps as an `authorisation` override.
        const restoreLegalRefusal = speciallingAnsweredRestore ? null : heldUnitAuthorisationRefusal(state, movement);
        if (restoreLegalRefusal) return reject(state, event, restoreLegalRefusal);
        const restoredHoldUp = holdUpClearedByPull(movement, STAGE_TRANSITION_BLOCKERS);
        const restored: Movement = {
          ...movement,
          blocker: restoredHoldUp.blocker,
          ...(source && movement.sourceAdmissionId === undefined ? { referralSourceAdmissionId: source.id } : {}),
          overrides: pullOverrides(movement, restoreUnit, admissionsExcludingOwn, event, false),
          stage: "pulled",
          waitlistedUnitIds: undefined,
          pullExpiresAt: event.now + pullHoldMinutesFor(state, movement, event.unitId),
          pullExtensions: undefined,
          allocatedBed: movement.allocatedBed ?? held.id,
          stageChanges: [
            ...movement.stageChanges,
            {
              at: event.now,
              from: movement.stage,
              to: "pulled",
              by: event.role,
              ...restoredHoldUp.kept,
              ...pullReason,
            },
          ],
        };
        decision.outcome = "accepted";
        decision.reasonCode = "none";
        decision.overrideFactRecorded = restored.overrides.length > movement.overrides.length;
        return replaceMovement(state, movement.id, restored);
      }
      const unit = findUnit(state, event.unitId);
      if (!unit) return reject(state, event, `no unit found for id ${event.unitId}`);
      if (unit.isClosed) {
        return reject(state, event, `${unit.name} is closed; a new bed cannot be reserved there`);
      }
      const livePulled = state.admissions.filter(
        (admission) => admission.unitId === unit.id && admission.state === "pulled" && admission.movementId !== null,
      ).length;
      const reservations = pendingNumberedReservations(unit, state, movement.id, movement.referralId);
      const pullReady = pulledBedAvailability(unit, livePulled).ready - reservations.total;
      const freeLocked = Math.max(0, lockedBedsFree(unit) - reservations.locked);
      const freeOpen = Math.max(0, openBedsFree(unit) - reservations.open);
      if (pullReady <= 0) {
        /**
         * Audit A01: a new pull needs the same reservation-aware Ready figure as the ward,
         * the same figure the ward shows, so it cannot reserve a bed when the ward shows 0 Ready.
         * Reports only the two figures it read, never a cause: `CONFIRM_CAPACITY` sets allocatable
         * from a ward's self-report and `allocatable.source` cannot tell a pull from a correction.
         * An arrival is still always recorded (`PATIENT_ARRIVED`).
         */
        return reject(state, event, `no Ready bed remains at ${unit.name} (Ready ${Math.max(0, pullReady)})`);
      }
      /*
       * D-181 item 5 (Josh, 13 Nov 2026): a bed still being made ready may still be pulled. It is
       * counted apart from Ready (`bedStates`, D-179 item 8) but stays inside `pullReady` above, so
       * the pull is not refused for it. This replaces the 1 September 2026 refusal ("A pull cannot
       * occur unless the bed is actually available and open, not pending").
       */
      /**
       * A pull for somebody needing one-to-one observation is refused when the ward has nobody left
       * to watch them (owner ruling 1). `eligibility()`'s `specialling` gate only asks whether the
       * ward has any capacity at all; this asks whether any is left, derived from the beds
       * (`remainingSpeciallingCapacity`), never a decremented counter. The refusal lives here so
       * the transition itself cannot happen, and only when specialling is the cause.
       *
       * Owner ruling: this refusal is answerable by a recorded reason (a gate nobody can pass stops
       * the record, not the admission); the bed check above is not and still runs first.
       * Membership-checked, never truthiness: an unrecognised string falls through to
       * `eligibilityRefusal`. `specialling` is deliberately not in `SUITABILITY_GATES`, which would
       * make the static question overridable instead of this one.
       */
      const speciallingAnswered = event.overrideReason !== undefined && OVERRIDE_REASONS.includes(event.overrideReason);
      if (!speciallingAnswered && lacksObservationStaff(movement.observation, unit, state.admissions)) {
        return reject(
          state,
          event,
          `${unit.name} has not enough observation staff left (${remainingSpeciallingCapacity(unit, state.admissions)} of ${unit.speciallingCapacity} free); this patient needs ${observationSummary(movement.observation)} and the ward cannot staff it`,
        );
      }

      /**
       * Owner ruling (`docs/history/archive/dated-notes/owner-decisions-2026-09-09.md` §5): high-acuity nursing is a
       * staffing-capacity check too. `eligibility()`'s `acuity` gate only sees the authored total;
       * `remainingHighAcuityCapacity` knows what is left. Mirrors the specialling guard, including
       * membership-checked overrides, and `acuity` is deliberately not in `SUITABILITY_GATES`.
       *
       * Item 10 (owner answers): unlike specialling, this override also needs "the nurse unit
       * manager consulted", and the answer is written to `overrides`. Captured once here so the
       * refusal and the movement update below cannot drift.
       */
      const acuityOverrideNeeded = movement.highAcuity && remainingHighAcuityCapacity(unit, state.admissions) <= 0;
      const acuityAnswered =
        event.overrideReason !== undefined &&
        OVERRIDE_REASONS.includes(event.overrideReason) &&
        event.numConsulted === true;
      if (!acuityAnswered && acuityOverrideNeeded) {
        return reject(
          state,
          event,
          `${unit.name} ${HIGH_ACUITY_STAFFING_REFUSAL} (${unit.highAcuityCapacity} staffable, all in use). This placement ${OVERRIDE_REASON_REQUIRED} and the nurse unit manager consulted.`,
        );
      }

      /**
       * Item 11 (owner answer 11): "voluntary patients take open beds first, and secure patients
       * take locked beds first." Bed kind belongs to the request (`movement.security`), so
       * "voluntary" is read as `security: "Open"`.
       *
       * A capacity check, not the `security` suitability gate, which only asks whether the ward has
       * any locked beds. It sits with the other physical capacity checks before
       * `eligibilityRefusal`.
       *
       * An Open request takes an open bed while one is free, else a locked one with no override. A
       * Secure request takes a locked bed while one is free; only when none is free does it need an
       * override to fall back to an open bed. `bedKindTaken` computes this once for the refusal
       * check, the capacity decrement and the admission literal.
       */
      const secureBedNeeded = movement.security === "Secure";
      const reservedBed = movementBedReservation(movement, state.referrals, unit.id).bedNumber;
      if (reservedBed !== undefined) {
        const numberedRefusal =
          helpers.bedNumberRefusal(state, unit, reservedBed, undefined) ??
          helpers.heldBedRefusal(state, unit, reservedBed, movement.id, movement.referralId);
        if (numberedRefusal) return reject(state, event, numberedRefusal);
      }
      const reservedKind = reservedBed === undefined ? undefined : numberedBedKind(unit, reservedBed);
      if (reservedBed !== undefined && reservedKind === undefined)
        return reject(state, event, "The numbered bed reservation is outside this ward.");
      if (reservedKind !== undefined && (reservedKind === "locked" ? freeLocked : freeOpen) <= 0)
        return reject(
          state,
          event,
          `No free ${reservedKind} bed remains for the numbered reservation at ${unit.name}.`,
        );
      const noLockedBedFree = freeLocked <= 0;
      // A valid reservation keeps its designation when another kind later frees up.
      // Secure requests still need a recorded override to consume a reserved Open bed.
      const bedKindOverrideNeeded =
        secureBedNeeded && (reservedKind === "open" || (reservedKind === undefined && noLockedBedFree));
      const bedKindAnswered = event.overrideReason !== undefined && OVERRIDE_REASONS.includes(event.overrideReason);
      if (!bedKindAnswered && bedKindOverrideNeeded) {
        return reject(
          state,
          event,
          `${reservedKind === "open" && !noLockedBedFree ? `The numbered reservation at ${unit.name} is an open bed for a Secure request.` : `No locked bed is free at ${unit.name}.`} This placement ${OVERRIDE_REASON_REQUIRED} to use an open bed.`,
        );
      }
      const bedKindTaken: "locked" | "open" =
        reservedKind ?? (secureBedNeeded ? (noLockedBedFree ? "open" : "locked") : freeOpen > 0 ? "open" : "locked");
      // H10, D-210 (Josh, 14 Nov 2026): the pull takes a real bed of the kind it takes, recorded with
      // the kind, so the tile, the free figures and every bed-number rule read one fact. No free
      // number of that kind leaves the kind recorded with no number, which the ward sees as a conflict.
      const bedNumberTaken =
        reservedBed ??
        chooseBedNumber(unit, state, bedKindTaken, { movementId: movement.id, referralId: movement.referralId });

      /**
       * The eligibility gate goes last, after every existing refusal (Ward Lead ruling): a
       * coordinator who pulled at the wrong stage should be told that, not told about cohort. Test
       * this gate on a pair whose only failing gate is cohort, since the refusals above can fire
       * first.
       */
      const pullRefusal = eligibilityRefusal(event, movement, unit, event.now);
      if (pullRefusal) return reject(state, event, pullRefusal);

      const updatedUnit: Unit = {
        ...unit,
        // Audit A1-11: a pull moves the figure; only Confirm numbers stamps it confirmed.
        allocatable: { ...unit.allocatable, value: unit.allocatable.value - 1 },
        // Item 11: decremented only when a locked bed was taken, mirroring the restore in
        // `releasePulledBedAndAdmission`.
        allocatableLocked: bedKindTaken === "locked" ? unit.allocatableLocked - 1 : unit.allocatableLocked,
      };
      // Ward wait list (Josh, 9 Nov 2026): a pull into this ward answers its "ready for next patient".
      delete updatedUnit.readyForNextAt;
      /**
       * The patient becomes a person in a bed, built in the same shape the seed builds so every
       * consumer renders it.
       *
       * R4: `referralId`, `patientId` and `homeRegion` are derived from `resolvedReferral`, never
       * invented, so a community team's referred patient stays on its team page
       * (`admissionBelongsToTeam`). `null` is the honest answer when no referral resolves; a home
       * region is never derived from the origin emergency department.
       *
       * `state` is `"pulled"` and `arrivedAt` is `null` (owner ruling: "a patient is not marked as
       * arrived until the ward says they have arrived. The pull just means the bed is allocated to
       * them."). Only `PATIENT_ARRIVED` writes `arrivedAt`, so `daysInBed` is not inflated by the
       * transport delay. `pulledAt` is `event.now`: this event is the pull.
       */
      const admission: Admission = {
        id: `AD-ARR-${String(state.admissionSequence + 1).padStart(2, "0")}`,
        unitId: unit.id,
        // The observation level the ward is staffing this bed at, copied from the movement where a
        // person recorded it at intake. See `Admission.observation`.
        observation: movement.observation,
        // Carried with the level, so the first change on this admission still needs the editing
        // token (Audit F2, Option A) rather than reading as a record with no history.
        ...(movement.observationChanges === undefined ? {} : { observationChanges: [...movement.observationChanges] }),
        // A high-acuity place, copied from the movement, where the referring clinician marked it
        // (owner ruling). Never derived from the observation level.
        highAcuity: movement.highAcuity,
        referralId: resolvedReferral?.id ?? null,
        movementId: movement.id,
        patientId: patientId ?? null,
        sex: movement.sex,
        gender: movement.gender,
        // R4: a home region is a fact about the person, from the resolved referral or, with none
        // (a planned return), the movement (R2-3-17); never invented from the ED's location.
        homeRegion: resolvedReferral?.homeRegion ?? movement.homeRegion ?? null,
        // T15 (item 12): copied from the movement (the referral's value, or the ED's own choice).
        // Never read from the referral directly, so a diagnosis added to the referral later does
        // not reach this admission.
        tentativeDiagnosis: movement.tentativeDiagnosis ?? null,
        // Item 11: the bed kind actually taken, shared with the refusal check and the decrement.
        // See `Admission.bedKind`.
        bedKind: bedKindTaken,
        ...(bedNumberTaken === undefined ? {} : { bedNumber: bedNumberTaken }),
        state: "pulled",
        pulledAt: event.now,
        arrivedAt: null,
        // Null as a statement: this person has not reached the ward, so is not away at an emergency
        // department in this field's sense.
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

      const holdUp = holdUpClearedByPull(movement, STAGE_TRANSITION_BLOCKERS);
      const updatedMovement: Movement = {
        ...movement,
        ...(source && movement.sourceAdmissionId === undefined ? { referralSourceAdmissionId: source.id } : {}),
        blocker: holdUp.blocker,
        stage: "pulled",
        waitlistedUnitIds: undefined,
        pullExpiresAt: event.now + pullHoldMinutesFor(state, movement, event.unitId),
        pullExtensions: undefined,
        allocatedBed: admission.id,
        // The join `RELEASE_PULL` needs to undo exactly this record, and `PATIENT_ARRIVED` needs to
        // mark exactly this one as having arrived. See `Movement.admissionId`.
        admissionId: admission.id,
        stageChanges: [
          ...movement.stageChanges,
          { at: event.now, from: movement.stage, to: "pulled", by: event.role, ...holdUp.kept, ...pullReason },
        ],
        overrides: pullOverrides(movement, unit, state.admissions, event, true, bedKindTaken),
      };
      const withUnit = replaceUnit(state, unit.id, updatedUnit);
      const withPerson: WardFlowState = {
        ...withUnit,
        admissions: [...withUnit.admissions, admission],
        admissionSequence: withUnit.admissionSequence + 1,
        // A4-24: a pull into a bed still being made ready ends that bed's marker.
        bedReleases: endPreparationForSeatedBed(withUnit.bedReleases, withUnit.admissions, unit.id, bedNumberTaken),
      };
      decision.outcome = "accepted";
      decision.reasonCode = "none";
      decision.overrideFactRecorded = updatedMovement.overrides.length > movement.overrides.length;
      const pulled = replaceMovement(withPerson, movement.id, updatedMovement);
      // FR-21 (D-790): a ward's own pull is told to the coordinator, and to the ED holding the patient.
      if (event.role !== "ward") return pulled;
      const sentence = `${unit.name} pulled a bed for ${movement.id}.`;
      const about = { movementId: movement.id, unitId: unit.id };
      const count = state.notices.length;
      const referrer = sendingDeskOf(movement, movementSourceAdmission(state, movement)?.unitId);
      return appendNotices(pulled, [
        makeNotice(event.now, count, "bed_pulled_coordinator", { role: "coordinator" }, about, sentence),
        // A patient already in another ward's bed is not held by an ED.
        ...(referrer?.role === "ed" && !source
          ? [makeNotice(event.now, count + 1, "bed_pulled_ed", referrer, about, sentence)]
          : []),
      ]);
    }

    case "EXTEND_PULL": {
      // Feature 11 (Josh, 9 Nov 2026): more time on a pulled bed's hold, from a fixed list, capped.
      const movement = findMovement(state, event.movementId);
      if (!movement) return reject(state, event, `no movement found for id ${event.movementId}`);
      if (movement.closure) {
        return reject(state, event, `cannot extend a pull for a closed movement (${movement.closure.reason})`);
      }
      if (!canExtendPullAtStage(movement, state.admissions) || movement.pullExpiresAt === undefined) {
        return reject(state, event, "EXTEND_PULL needs a bed that is pulled now");
      }
      if (movement.transport?.collectedAt !== undefined) {
        return reject(state, event, `movement ${movement.id}'s patient has already been collected`);
      }
      if (event.role === "ward" && event.actingUnitId !== movement.acceptedUnitId) {
        return reject(
          state,
          event,
          `EXTEND_PULL was raised acting as unit ${event.actingUnitId} but movement ${movement.id}'s bed is pulled at ${movement.acceptedUnitId}`,
        );
      }
      if (!(PULL_HOLD_EXTENSION_MINUTES as readonly number[]).includes(event.minutes)) {
        return reject(state, event, "EXTEND_PULL minutes must be chosen from PULL_HOLD_EXTENSION_MINUTES");
      }
      // The same rule the "Extend hold" chips read (`ward-bed-hold-extension.ts`). A lapsed hold is extended
      // from now, so the added time is never already spent.
      if (
        !pullExtensionChoices(movement, event.now, state.configuration.pullHoldMinutes, state.admissions).includes(
          event.minutes,
        )
      ) {
        return reject(
          state,
          event,
          `EXTEND_PULL would keep the bed pulled past ${PULL_HOLD_MAX_TOTAL_MINUTES / 60} hours from the pull`,
        );
      }
      return replaceMovement(state, movement.id, {
        ...movement,
        pullExpiresAt: extendedPullExpiry(movement.pullExpiresAt, event.minutes, event.now),
        pullExtensions: [...(movement.pullExtensions ?? []), { at: event.now, by: event.role, minutes: event.minutes }],
      });
    }

    case "RELEASE_PULL": {
      const movement = findMovement(state, event.movementId);
      if (!movement) return reject(state, event, `no movement found for id ${event.movementId}`);
      if (movement.closure) {
        return reject(state, event, `cannot release a pull for a closed movement (${movement.closure.reason})`);
      }
      // Audit 24-7 (CT-06): an Undo names the pull it was offered for. Once that pull is released or
      // replaced, the Undo is refused rather than releasing whichever bed is pulled now.
      if (event.expectedPull) {
        const { unitId, stageIndex } = event.expectedPull;
        const stillThatPull =
          movement.stage === "pulled" &&
          movement.acceptedUnitId === unitId &&
          movement.stageChanges.length === stageIndex + 1 &&
          movement.stageChanges[stageIndex]?.to === "pulled";
        if (!stillThatPull) {
          return reject(
            state,
            event,
            "the bed pull this Undo was for has since been released or replaced; the bed pulled now was left as it is",
          );
        }
      }
      // WFA-004: physical collection is not erased by a stage correction. Releasing the bed after
      // collection is `STOP_TRANSPORT`, never `RELEASE_PULL`.
      if (movement.transport?.collectedAt !== undefined) {
        return reject(
          state,
          event,
          `movement ${movement.id}'s patient has already been collected; use STOP_TRANSPORT to stop the journey instead of releasing the pull`,
        );
      }
      // A booked (uncollected) transport job must not be silently deleted by releasing the pull —
      // cancel it explicitly first so the officer and receiving ward are told, never left believing.
      if (movement.transport !== undefined && movement.transport.cancelledAt === undefined) {
        return reject(
          state,
          event,
          `movement ${movement.id} has a transport job booked; cancel it (CANCEL_TRANSPORT) before releasing the pull`,
        );
      }
      if (movement.stage !== "pulled") {
        return reject(
          state,
          event,
          `cannot release a pull at the movement's current stage (${stageCopy[movement.stage].label})`,
        );
      }
      // Claim-not-proof, as CONFIRM_CAPACITY: the caller's stated unit against the unit holding the
      // bed. A coordinator may act for any unit.
      if (event.role === "ward" && event.actingUnitId !== movement.acceptedUnitId) {
        return reject(
          state,
          event,
          `RELEASE_PULL was raised acting as unit ${event.actingUnitId} but movement ${movement.id}'s bed is pulled at ${movement.acceptedUnitId}`,
        );
      }
      if (!RELEASE_PULL_REASONS.includes(event.reason)) {
        /**
         * Runtime membership, not merely the type: a type-only guarantee passes `vitest run` with
         * no `tsc` involved. An off-list reason would reach `stageChanges` and `unwinds` and render
         * as no reason at all. Checked before the unit lookups below.
         */
        return reject(state, event, `RELEASE_PULL reason must be chosen from RELEASE_PULL_REASONS`);
      }
      if (releasePullReasonTooEarly(event.reason, movement, event.now)) {
        return reject(state, event, PULL_TIME_NOT_RUN_OUT_REASON);
      }
      if (!movement.acceptedUnitId) {
        return reject(state, event, `movement ${movement.id} has no accepted unit with a bed pulled`);
      }
      const unit = findUnit(state, movement.acceptedUnitId);
      if (!unit) return reject(state, event, `no unit found for id ${movement.acceptedUnitId}`);

      // The exact inverse of PULL_PATIENT's writes (ruling P4-1): `allocatable` is given back, and
      // the admission the pull created is deleted, so no phantom occupant remains. `Unit.held` is
      // seed-only; the live held count is derived.
      //
      // Deleted, not ended, unlike `RECORD_LEAVING`: a released pull is a retracted assertion, so
      // no discharge is recorded. `admissionSequence` is not rewound, so no id is reused. Both
      // halves live in `releasePulledBedAndAdmission`, shared with `WITHDRAW_REFERRAL` and
      // `STOP_TRANSPORT` (WLQ-38).
      const bedReleased = releasePulledBedAndAdmission(state, movement, event.now);
      if (bedReleased === state)
        return reject(state, event, `movement ${movement.id}'s pulled bed matches no releasable reservation`);
      // The numbered referral arm and movement describe the same released commitment.
      const withoutPhantom = withoutReferralBedHold(bedReleased, movement);
      // Never closes the movement, never clears `legalForm`, never touches `referredUnitIds` —
      // the patient survives and keeps their acceptance; only the pull itself unwinds. D-262 is the
      // one exception: the Undo of a one-tap pull also ends the journey that same tap started.
      // PJ-02: a ward to ward transfer's journey is open only while its bed is pulled.
      const transfer = isWardTransferJourney(movement, state.referrals);
      const endsJourney = transfer || (event.endsStartedJourney === true && event.expectedPull !== undefined);
      const released: Movement = {
        ...movement,
        stage: "accepted_awaiting_bed",
        referralSourceAdmissionId: undefined,
        // Restate the blocker as at first acceptance: once the bed is given back, a
        // transport-provider sentence is false. A standing job is flagged by `orphanedTransport`,
        // not here. FE-24: an Undo of the pull puts back the note that pull cleared.
        blocker:
          (event.expectedPull && movement.stageChanges[event.expectedPull.stageIndex]?.clearedHoldUp) ??
          STAGE_TRANSITION_BLOCKERS.accepted,
        pullExpiresAt: undefined,
        allocatedBed: undefined,
        heldBedNumber: undefined,
        // The admission the pull created was deleted by the shared helper, so the join goes too.
        admissionId: undefined,
        transport: undefined,
        unwinds: [...movement.unwinds, { at: event.now, kind: "pull_released", by: event.role, reason: event.reason }],
        // Appends a second `to: accepted_awaiting_bed` entry and must never touch `acceptedAt`: a
        // release is not a re-acceptance. See `StageChange`.
        stageChanges: [
          ...movement.stageChanges,
          { at: event.now, from: movement.stage, to: "accepted_awaiting_bed", by: event.role, reason: event.reason },
        ],
      };
      // The referral keeps its acceptance, so it is offered for Pull the bed again (RAISE_REFERRAL
      // allows a new journey once the last one closed as "did not proceed").
      const updatedMovement: Movement = endsJourney
        ? {
            ...released,
            blocker: STAGE_TRANSITION_BLOCKERS.didNotProceed,
            closure: {
              at: event.now,
              outcome: "did_not_proceed",
              reason:
                transfer && event.expectedPull === undefined
                  ? "Bed pull released; the transfer waits for a bed"
                  : "Bed pull undone; the journey did not start",
            },
          }
        : released;
      const next = replaceMovement(withoutPhantom, movement.id, updatedMovement);
      // Addendum §1.3: "a referrer not told goes on believing a bed is coming."
      const reasonText = event.reason.replace(/_/g, " ");
      const sender = sendingDeskOf(movement, movementSourceAdmission(state, movement)?.unitId);
      return appendNotices(next, [
        ...(sender
          ? [
              makeNotice(
                event.now,
                state.notices.length,
                "bed_pull_released",
                sender,
                { movementId: movement.id, unitId: unit.id },
                // Q40 (D-679): the coordinator can release a ward's bed, so the desk that did is named.
                event.role === "ward"
                  ? `${unit.name} released the bed it had pulled for ${movement.id} (${reasonText}).`
                  : `The coordinator released the bed pulled at ${unit.name} for ${movement.id} (${reasonText}).`,
              ),
            ]
          : []),
        // Q40 (D-679): the ward is told when another desk releases the bed it held.
        ...(event.role === "ward"
          ? []
          : [
              makeNotice(
                event.now,
                state.notices.length + 1,
                "held_bed_released_ward",
                { role: "ward", placeId: unit.id },
                { movementId: movement.id, unitId: unit.id },
                `The coordinator released the bed pulled here for ${movement.id} (${reasonText}).`,
              ),
            ]),
      ]);
    }

    /**
     * Releases a bed `STOP_TRANSPORT` left held (owner answer 8). See `ward-flow-events.ts` for why
     * this is a new case rather than a loosened `RELEASE_PULL`.
     */
    case "RELEASE_HELD_BED": {
      const movement = findMovement(state, event.movementId);
      if (!movement) return reject(state, event, `no movement found for id ${event.movementId}`);
      const isStoppedTransport = movement.transport?.stoppedAt !== undefined;
      const examinationOutcome = movement.examination?.outcome;
      const isRevokedExamHold =
        examinationStopsMove(movement) &&
        (movement.admissionId !== undefined || (movement.closure === undefined && movementHoldsBedByStage(movement)));
      const awaitingRelease = isExaminationAwaitingReleaseBlocker(movement.blocker);

      if (!isStoppedTransport && !isRevokedExamHold && !awaitingRelease) {
        return reject(
          state,
          event,
          `movement ${movement.id} was not stopped by STOP_TRANSPORT and has no examination-revoked hold, so there is no pulled bed to release this way`,
        );
      }
      // A stopped journey or revoked-exam hold holds a bed until explicitly released.
      const heldBedOutstanding =
        movement.admissionId !== undefined ||
        (movement.closure === undefined && movementHoldsBedByStage(movement)) ||
        movement.blocker === STAGE_TRANSITION_BLOCKERS.transportStoppedAwaitingRelease ||
        isExaminationAwaitingReleaseBlocker(movement.blocker);
      if (!heldBedOutstanding) {
        return reject(state, event, `movement ${movement.id} has no bed pulled — it may already have been released`);
      }
      // Claim-not-proof, as RELEASE_PULL and CANCEL_TRANSPORT. A coordinator or ed caller may act
      // regardless.
      if (event.role === "ward" && event.actingUnitId !== movement.acceptedUnitId) {
        return reject(
          state,
          event,
          `RELEASE_HELD_BED was raised acting as unit ${event.actingUnitId} but movement ${movement.id}'s bed is pulled at ${movement.acceptedUnitId}`,
        );
      }
      const withoutHeldBed = withoutReferralBedHold(releasePulledBedAndAdmission(state, movement, event.now), movement);
      const released: Movement = {
        ...movement,
        admissionId: undefined,
        heldBedNumber: undefined,
        ...(isRevokedExamHold || awaitingRelease
          ? {
              acceptedUnitId: undefined,
              referredUnitIds: [],
              ...(movement.transport
                ? {
                    transport: cancelRetainedTransport(movement.transport, event.now, movement.acceptedUnitId),
                  }
                : {}),
            }
          : {}),
        // Nothing is blocking any more — the release this sentence describes is the one thing that
        // was outstanding.
        blocker: STAGE_TRANSITION_BLOCKERS.didNotProceed,
        examRevoked: undefined,
        closure: movement.closure ?? {
          at: event.now,
          outcome: "did_not_proceed",
          // F-15 (A3-4): plain words, never the stored outcome code or a raw key.
          reason:
            isRevokedExamHold || awaitingRelease
              ? examinationOutcome
                ? `Pulled bed released after the examination (${examinationOutcomeInSentence(examinationOutcome)})`
                : "Pulled bed released after the examination"
              : "Pulled bed released",
        },
      };
      const next = replaceMovement(withoutHeldBed, movement.id, released);
      // Q40 (D-679): the ward is told when another desk releases the bed it held.
      if (event.role === "ward" || movement.acceptedUnitId === undefined) return next;
      return appendNotices(next, [
        makeNotice(
          event.now,
          state.notices.length,
          "held_bed_released_ward",
          { role: "ward", placeId: movement.acceptedUnitId },
          { movementId: movement.id, unitId: movement.acceptedUnitId },
          `The bed held here for ${movement.id} was released by the ${event.role === "ed" ? "emergency department" : "coordinator"}. The patient is not coming.`,
        ),
      ]);
    }

    /** Item 29 (T4a) / OA-29: release a bed left held by a diversion. */
    case "RELEASE_DIVERTED_BED": {
      const movement = findMovement(state, event.movementId);
      if (!movement) return reject(state, event, `no movement found for id ${event.movementId}`);
      if (movement.transport?.diversion === undefined) {
        return reject(
          state,
          event,
          `movement ${movement.id} was not diverted, so there is no diverted bed to release this way`,
        );
      }
      // A diverted journey stays open until this release closes it, so the closure is the
      // released marker; a seeded journey with no `admissionId` still holds its bed by stage.
      if (movement.closure !== undefined || !movementHoldsBedByStage(movement)) {
        return reject(state, event, `movement ${movement.id} has no bed pulled — it may already have been released`);
      }
      if (event.role === "ward" && event.actingUnitId !== movement.acceptedUnitId) {
        return reject(
          state,
          event,
          `RELEASE_DIVERTED_BED was raised acting as unit ${event.actingUnitId} but movement ${movement.id}'s bed is pulled at ${movement.acceptedUnitId}`,
        );
      }
      const withoutHeldBed = withoutReferralBedHold(releasePulledBedAndAdmission(state, movement, event.now), movement);
      const diversionReason = movement.transport.diversion.reason;
      const released: Movement = {
        ...movement,
        admissionId: undefined,
        heldBedNumber: undefined,
        transport: cancelRetainedTransport(movement.transport, event.now, movement.acceptedUnitId),
        closure: {
          at: event.now,
          outcome: "did_not_proceed",
          reason: diversionReason,
        },
        blocker: STAGE_TRANSITION_BLOCKERS.didNotProceed,
        // Ledger L3-06 (audit 24-7): the journey is over, so it no longer lingers as live at any
        // ward, as `RELEASE_HELD_BED` already does when it ends a bed search.
        acceptedUnitId: undefined,
        referredUnitIds: [],
      };
      const next = replaceMovement(withoutHeldBed, movement.id, released);
      if (event.role === "ward" || movement.acceptedUnitId === undefined) {
        return next;
      }
      const receivingUnitId = movement.acceptedUnitId;
      return appendNotices(next, [
        makeNotice(
          event.now,
          next.notices.length,
          "diversion_bed_released_ward",
          { role: "ward", placeId: receivingUnitId },
          { movementId: movement.id, unitId: receivingUnitId },
          `The bed pulled for diverted patient ${movement.id} was released.`,
        ),
      ]);
    }

    /**
     * The coordinator's own record correction (owner rulings E and F). See `STEP_BACK_STAGE` in
     * `ward-flow-events.ts`.
     */
    case "STEP_BACK_STAGE": {
      const movement = findMovement(state, event.movementId);
      if (!movement) return reject(state, event, `no movement found for id ${event.movementId}`);
      if (movement.stage === "arrived" || movement.transport?.arrivedAt !== undefined) {
        return reject(
          state,
          event,
          `cannot step back an arrived movement (invariant I-05: physical arrival is irreversible)`,
        );
      }
      if (movement.closure) {
        return reject(state, event, `cannot step back a closed movement (${movement.closure.reason})`);
      }
      if (!MOVEMENT_STAGES.includes(event.to)) {
        return reject(state, event, `STEP_BACK_STAGE target must be chosen from MOVEMENT_STAGES`);
      }
      // PJ-02: the sending stay has ended, so an earlier stage would describe somebody still on that ward.
      if (movement.sendingWardLeftAt !== undefined) {
        return reject(state, event, "The patient has left the sending ward, so this transfer cannot be stepped back");
      }
      const fromIndex = MOVEMENT_STAGES.indexOf(movement.stage);
      const toIndex = MOVEMENT_STAGES.indexOf(event.to);
      if (toIndex >= fromIndex) {
        return reject(
          state,
          event,
          `STEP_BACK_STAGE target must be strictly before the movement's current stage (movement ${movement.id} is at ${stageCopy[movement.stage].label}, target was ${stageCopy[event.to].label})`,
        );
      }
      if (!STEP_BACK_REASONS.includes(event.reason)) {
        /**
         * Runtime membership, not merely the type: a type-only requirement passes `vitest run` with
         * no `tsc` involved.
         */
        return reject(state, event, `STEP_BACK_STAGE reason must be chosen from STEP_BACK_REASONS`);
      }
      // Q25: a seeded journey at "pulled" or later can hold its bed by its stage alone, with no
      // `admissionId` (review finding S2-1). Stepped back before "pulled", nothing would record the
      // hold any more, so every later ending would keep that bed out of the count. Refused instead.
      const pulledIndex = MOVEMENT_STAGES.indexOf("pulled");
      if (movement.admissionId === undefined && fromIndex >= pulledIndex && toIndex < pulledIndex) {
        return reject(
          state,
          event,
          `cannot step movement ${movement.id} back before ${stageCopy.pulled.label}: its bed is pulled by its stage alone, so the pull would be lost. Step back no further than ${stageCopy.pulled.label}, or release the bed`,
        );
      }
      // Touch nothing else (F3, ruling E: "does not release the bed / does not cancel the
      // transport"). Never write `acceptedUnitId`, `acceptedAt`, `pullExpiresAt`, `admissionId`,
      // `transport` or any `Unit.allocatable` field. The only side effects are the two appends
      // below and `stage`.
      const updatedMovement: Movement = {
        ...movement,
        stage: event.to,
        stageChanges: [
          ...movement.stageChanges,
          { at: event.now, from: movement.stage, to: event.to, by: event.role, reason: event.reason },
        ],
        unwinds: [
          ...movement.unwinds,
          { at: event.now, kind: "stage_corrected", by: event.role, reason: event.reason },
        ],
      };
      return replaceMovement(state, movement.id, updatedMovement);
    }

    case "RELEASE_AND_REOPEN_SEARCH": {
      const movement = findMovement(state, event.movementId);
      if (!movement) return reject(state, event, `no movement found for id ${event.movementId}`);
      if (movement.closure) {
        return reject(state, event, `cannot release and reopen a closed movement (${movement.closure.reason})`);
      }
      if (movement.stage !== "pulled" && movement.stage !== "accepted_awaiting_bed") {
        return reject(
          state,
          event,
          `cannot release and reopen at the movement's current stage (${stageCopy[movement.stage].label})`,
        );
      }
      if (movement.transport !== undefined && movement.transport.cancelledAt === undefined) {
        return reject(
          state,
          event,
          `movement ${movement.id} has a transport job booked; cancel it (CANCEL_TRANSPORT) before releasing and reopening the search`,
        );
      }
      if (!RELEASE_PULL_REASONS.includes(event.reason)) {
        return reject(state, event, `RELEASE_AND_REOPEN_SEARCH reason must be chosen from RELEASE_PULL_REASONS`);
      }
      if (releasePullReasonTooEarly(event.reason, movement, event.now)) {
        return reject(state, event, PULL_TIME_NOT_RUN_OUT_REASON);
      }
      if (event.role === "ward" && event.actingUnitId !== movement.acceptedUnitId) {
        return reject(
          state,
          event,
          `RELEASE_AND_REOPEN_SEARCH was raised acting as unit ${event.actingUnitId} but movement ${movement.id}'s bed is at ${movement.acceptedUnitId}`,
        );
      }
      // Q39 (D-678): the ward's yes is taken back on the referral too, or the ward still reads "Pull the bed".
      const withoutPhantom = withReferralAcceptanceReopened(
        withoutReferralBedHold(releasePulledBedAndAdmission(state, movement, event.now), movement),
        movement,
        event.now,
      );
      // A stepped-back movement keeps its bed and admission at `accepted_awaiting_bed` (same rule
      // as `releasePulledBedAndAdmission`).
      const heldBed = movement.stage === "pulled" || movement.admissionId !== undefined;
      const transfer = isWardTransferJourney(movement, state.referrals);
      const releasedUnitId = movement.acceptedUnitId;
      const updatedMovement: Movement = {
        ...movement,
        stage: "placement_requested",
        referralSourceAdmissionId: undefined,
        acceptedUnitId: undefined,
        acceptedAt: undefined,
        heldBedNumber: undefined,
        admissionId: undefined,
        allocatedBed: undefined,
        pullExpiresAt: undefined,
        waitlistedUnitIds: undefined,
        referredUnitIds: [],
        transport: undefined,
        blocker: STAGE_TRANSITION_BLOCKERS.wardRequestWithdrawn,
        unwinds: [
          ...movement.unwinds,
          // The ward's acceptance is always undone; a held bed is released as well, and both facts are kept.
          ...(heldBed ? (["pull_released", "acceptance_withdrawn"] as const) : (["acceptance_withdrawn"] as const)).map(
            (kind) => ({
              at: event.now,
              kind,
              by: event.role,
              reason: event.reason,
              // Name the former accepting ward: `acceptedUnitId` is cleared in this same update.
              ...(releasedUnitId !== undefined ? { unitId: releasedUnitId } : {}),
            }),
          ),
        ],
        stageChanges: [
          ...movement.stageChanges,
          { at: event.now, from: movement.stage, to: "placement_requested", by: event.role, reason: event.reason },
        ],
        ...(transfer ? endedTransferJourney(event.now, "Bed released and search reopened") : {}),
      };
      const next = replaceMovement(
        // PJ-02: a transfer is searched for on its referral, so that ward's answer goes back to waiting.
        transfer ? withTransferAnswerReopened(withoutPhantom, movement, event.now) : withoutPhantom,
        movement.id,
        updatedMovement,
      );
      const reasonText = event.reason.replace(/_/g, " ");
      // Clinical owner ruling, 14 Oct 2026: the ED is ALWAYS notified, whether a bed was released
      // or only an acceptance was withdrawn.
      const sender = sendingDeskOf(movement, movementSourceAdmission(state, movement)?.unitId);
      const notices = sender
        ? [
            makeNotice(
              event.now,
              state.notices.length,
              heldBed ? "bed_pull_released" : "acceptance_withdrawn_referrer",
              sender,
              { movementId: movement.id, unitId: releasedUnitId },
              heldBed
                ? `Bed released and search reopened for ${movement.id} (${reasonText}).`
                : `Acceptance withdrawn and search reopened for ${movement.id} (${reasonText}).`,
            ),
          ]
        : [];
      // The accepting ward is told when someone else (the coordinator) made that call (main's ruling,
      // 2026-10-13 22:13 AWST), and since Q39 (D-678) also when it had pulled a bed.
      if (releasedUnitId !== undefined && event.role !== "ward") {
        notices.push(
          makeNotice(
            event.now,
            state.notices.length + 1,
            "acceptance_withdrawn_ward",
            { role: "ward", placeId: releasedUnitId },
            { movementId: movement.id, unitId: releasedUnitId },
            heldBed
              ? `The coordinator reopened the search for ${movement.id} (${reasonText}). This ward's acceptance was taken back and its pulled bed released.`
              : `The acceptance for ${movement.id} was released and the search reopened (${reasonText}).`,
          ),
        );
      }
      return appendNotices(next, notices);
    }
  }
}

/**
 * D-72: the configured pull hold, plus `EXTRA_TRAVEL_HOLD_MINUTES` when the acceptance that still
 * stands at this ward asked for the extra-travel hold. See `Movement.extendedHoldAt`.
 */
function pullHoldMinutesFor(state: WardFlowState, movement: Movement, unitId: string): number {
  const extended =
    movement.extendedHoldAt !== undefined &&
    movement.acceptedAt === movement.extendedHoldAt &&
    movement.acceptedUnitId === unitId;
  return state.configuration.pullHoldMinutes + (extended ? EXTRA_TRAVEL_HOLD_MINUTES : 0);
}
