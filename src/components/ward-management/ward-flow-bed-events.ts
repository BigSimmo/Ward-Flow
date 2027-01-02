import { withTransferAbsenceNotices } from "@/components/ward-management/ward-flow-notice-steps";
import { heldUpAnyDate, stayIsHeldUp } from "@/components/ward-management/ward-bed-availability";
import { updateExpectedDischargeDate } from "./ward-expected-discharge-update";
import { endPreparationForSeatedBed } from "./ward-bed-numbers";
import { withStayHoldUp } from "./ward-stay-hold-up";
import { appendRefreshRequest } from "./ward/ward-buzz-keys";
import { type CountedFigure, nextUnchangedShifts } from "./capacity/shift-confirmations";
import {
  DELAYED_DISCHARGE_REASONS,
  isDelayOwner,
  isDelayedDischargeReason,
  isDischargeBarrier,
  liveMovementForAdmission,
} from "./ward-admissions";
import { dayOf, MINUTES_PER_DAY } from "./ward-clock";
import { enteredLateRefusal, happenedAtOr, lateReasonToKeep } from "./ward-entered-late";
import { finiteInstant, type AuditDecision } from "./ward-audit";
import { nextStepUndoSeq, withUndoRecord } from "./ward-undo";
import { numberedBedKind } from "./ward-bed-designation";
import { bedMoveNeedsOpenBedReason, openBedMoveRefusal } from "./ward-bed-move-reason";
import { bedIsOccupied, type Admission } from "@/components/ward-management/ward-admissions";
import {
  BED_PREPARATION_NOTES,
  BED_RELEASE_BLOCKERS,
  DISCHARGE_DELAY_CLEAR_REASONS,
  OVERRIDE_REASONS,
  type DischargeDelayClearReason,
} from "@/components/ward-management/ward-change-reasons";
import { nextDischargeCriteria } from "@/components/ward-management/ward-discharge-criteria";
import { withDelayEnded } from "@/components/ward-management/ward-delayed-discharge";
import { chaseAfterOwnerChange, hasHoldUp, withoutSpentChase } from "@/components/ward-management/ward-hold-up";
import { type WardFlowEvent } from "@/components/ward-management/ward-flow-events";
import { leaveBedNeedsOpenWarning } from "@/components/ward-management/ward-legal-clock";
import { CLINICAL_VALUES, formatClinicalFigure } from "@/components/ward-management/ward-clinical-values";
import {
  BED_RELEASE_WAITING_ON,
  type BedRelease,
  type CapacityConfirmer,
  endedLeaveOf,
  type LeaveBed,
  leaveOpenAdviceApplies,
  type Movement,
  type Notice,
  type Unit,
} from "@/components/ward-management/ward-model";
import { isUploadedFileType, uploadedFileTypeOf } from "@/components/ward-management/ward-uploaded-file";
import type { BedEventHelpers, WardFlowState } from "./ward-flow-reducer";
import { withStayBlocker } from "./ward-flow-state-records";
import { nextBedReleaseId } from "./ward-runtime-ids";
import { WARD_FLOW_ROLE_LABELS } from "./ward-flow-roles";

/**
 * A ward's own beds and stays: bed moves, capacity, bed release and preparation, leave, discharge
 * plans and forms. `reduceClinicalEvent`'s cases for these events, moved here unchanged. The reducer
 * passes its helpers in, since this file may not import the reducer at run time.
 */
export type BedEvent = Extract<
  WardFlowEvent,
  {
    type:
      | "PLACE_IN_BED"
      | "UPDATE_EXPECTED_DISCHARGE"
      | "CLEAR_STAY_DISCHARGE_BLOCKER"
      | "CONFIRM_CAPACITY"
      | "FLAG_BED_RELEASE"
      | "CONFIRM_BED_RELEASE"
      | "REVERT_BED_RELEASE"
      | "BLOCK_BED_RELEASE"
      | "CLEAR_BED_RELEASE_BLOCK"
      | "SET_BED_PREPARATION"
      | "END_LEAVE_BED"
      | "CHANGE_LEAVE_RETURN_TIME"
      | "RECORD_LEAVE_AUTHORITY"
      | "END_COMMUNITY_TREATMENT_ORDER"
      | "REQUEST_CAPACITY_REFRESH"
      | "SET_STEP_DOWN_CANDIDATE"
      | "SET_DISCHARGE_BARRIER"
      | "SET_CLINICALLY_READY"
      | "SET_HOLD_UP_CHASE"
      | "RECORD_HOLD_UP_CHASED"
      | "SET_DISCHARGE_CRITERIA"
      | "UPLOAD_PATIENT_FORM"
      | "EVALUATE_LEAVE_BED_WARNINGS";
  }
>;

/**
 * Whether two stays belong to the same linked patient. Kept here, on the patient-link allowlist,
 * so Undo can refuse restoring a second bed for one person without reading the link itself.
 */
export function sameLinkedPatient(a: Pick<Admission, "patientId">, b: Pick<Admission, "patientId">): boolean {
  return a.patientId !== null && a.patientId === b.patientId;
}

/**
 * Review fix (19 Dec 2026, item 94): whether taking an ED step or an arrival back would reopen a bed
 * request for a person who has since been given another one. Kept here, on the patient-link
 * allowlist, beside `sameLinkedPatient`. Ending a journey frees the person for a new request
 * (`RAISE_REFERRAL`'s one-open-request rule, item 32), so the old journey's rows still match and
 * `stepChangedSince` cannot see the new one. Open is the same rule that check uses: not closed and
 * not arrived. A journey with no patient on file is never anyone's duplicate.
 */
export function reopenedJourneyDuplicatesPatient(
  state: { movements: readonly OpenJourney[] },
  undone: { movements: readonly OpenJourney[] },
): boolean {
  const open = (movement: OpenJourney) => !movement.closure && movement.stage !== "arrived";
  return undone.movements.some((movement) => {
    if (movement.patientId === undefined || !open(movement)) return false;
    const before = state.movements.find((candidate) => candidate.id === movement.id);
    if (before && open(before)) return false;
    return undone.movements.some(
      (other) => other.id !== movement.id && other.patientId === movement.patientId && open(other),
    );
  });
}

type OpenJourney = { id: string; patientId?: string; closure?: unknown; stage: string };

export function reduceBedEvent(
  state: WardFlowState,
  event: BedEvent,
  decision: AuditDecision,
  helpers: BedEventHelpers,
): WardFlowState {
  const {
    admissionCriteriaEligibility,
    admissionLegalStatus,
    appendNotices,
    bedNumberRefusal,
    findAdmission,
    findBedRelease,
    findLeaveBed,
    findUnit,
    heldBedRefusal,
    makeNotice,
    recordedByLabel,
    reject,
    replaceAdmission,
    replaceBedRelease,
    replaceUnit,
    withAdmissionDischargeDecision,
  } = helpers;
  switch (event.type) {
    case "PLACE_IN_BED": {
      const admission = findAdmission(state, event.admissionId);
      if (!admission) return reject(state, event, `no admission found for id ${event.admissionId}`);
      if (event.role === "ward" && event.actingUnitId !== admission.unitId)
        return reject(state, event, "A ward may only move patients between its own beds");
      if (!bedIsOccupied(admission)) return reject(state, event, "Only a current stay can be placed in a bed");
      const unit = findUnit(state, admission.unitId);
      if (!unit) return reject(state, event, `no unit found for id ${admission.unitId}`);
      if (admission.bedNumber === event.bedNumber)
        return reject(state, event, `This stay is already recorded in bed ${event.bedNumber}`);
      const bedRefusal = bedNumberRefusal(state, unit, event.bedNumber, admission.id);
      if (bedRefusal) return reject(state, event, bedRefusal);
      const linkedMovement =
        admission.state === "pulled" ? liveMovementForAdmission(admission, state.movements) : undefined;
      const linkedReferral =
        linkedMovement &&
        state.referrals.find((referral) => referral.id === (admission.referralId ?? linkedMovement.referralId));
      const linkedArm = linkedReferral?.destinations.find(
        (arm) =>
          arm.state === "accepted" &&
          arm.destination.kind === "psychiatric_ward" &&
          (arm.acceptedUnitId ?? arm.destination.unitId) === unit.id,
      );
      const heldRefusal = heldBedRefusal(state, unit, event.bedNumber, linkedMovement?.id, linkedReferral?.id);
      if (heldRefusal) return reject(state, event, heldRefusal);
      const targetKind = numberedBedKind(unit, event.bedNumber)!;
      const priorKind =
        admission.bedKind ??
        (admission.bedNumber === undefined
          ? unit.lockedBeds === 0
            ? "open"
            : unit.lockedBeds === unit.beds
              ? "locked"
              : undefined
          : numberedBedKind(unit, admission.bedNumber));
      if (priorKind === undefined)
        return reject(
          state,
          event,
          "This mixed-ward stay has no recorded current bed or bed kind; its capacity change cannot be determined safely.",
        );
      const lockedDelta = Number(priorKind === "locked") - Number(targetKind === "locked");
      const lockedAfter = unit.allocatableLocked + lockedDelta;
      // lockedDelta = prior locked − target locked: +1 frees a locked bed (locked→open), −1 takes one
      // (open→locked), 0 is a same-kind move. Only a move that raises the free-locked count is bounded
      // by the confirmed aggregate; one that keeps or lowers it is never refused for a mismatch the
      // schema accepts (CONFIRM_CAPACITY may set the total below the separately recorded count).
      if (lockedAfter < 0 || (lockedDelta > 0 && lockedAfter > Math.min(unit.lockedBeds, unit.allocatable.value)))
        return reject(state, event, "The ward's free bed-kind counts do not support this bed move.");
      // Audit CS3-12: as at admission, a stay needing a locked bed takes an open one only with a reason.
      const secureRequest =
        (linkedMovement ?? state.movements.find((movement) => movement.id === admission.movementId))?.security ===
        "Secure";
      const openBedReason =
        event.overrideReason !== undefined && OVERRIDE_REASONS.includes(event.overrideReason)
          ? event.overrideReason
          : undefined;
      const reasonNeeded = bedMoveNeedsOpenBedReason({
        fromKind: priorKind,
        toKind: targetKind,
        secureRequest,
        legalStatus: admissionLegalStatus(state, admission),
      });
      if (reasonNeeded && openBedReason === undefined)
        return reject(state, event, openBedMoveRefusal(String(event.bedNumber).padStart(2, "0"), secureRequest));
      if (reasonNeeded) decision.overrideFactRecorded = true;
      decision.outcome = "accepted";
      decision.reasonCode = "none";
      const placed = replaceAdmission(state, admission.id, {
        ...admission,
        bedNumber: event.bedNumber,
        bedKind: targetKind,
      });
      // INV-CROSSDESK-011 (14 Nov 2026): a stay now in this bed ends any "being made ready" marker an
      // earlier discharge from the same bed left, so the marker never moves onto another bed later.
      const bedReleases = endPreparationForSeatedBed(placed.bedReleases, placed.admissions, unit.id, event.bedNumber);
      return {
        ...placed,
        bedReleases,
        ...(lockedDelta === 0
          ? {}
          : {
              units: placed.units.map((row) =>
                row.id === unit.id ? { ...unit, allocatableLocked: lockedAfter } : row,
              ),
            }),
        movements: linkedMovement
          ? placed.movements.map((movement) =>
              movement === linkedMovement ? { ...movement, heldBedNumber: event.bedNumber } : movement,
            )
          : placed.movements,
        referrals: linkedArm
          ? placed.referrals.map((referral) =>
              referral === linkedReferral
                ? {
                    ...referral,
                    destinations: referral.destinations.map((arm) =>
                      arm === linkedArm ? { ...arm, heldBedNumber: event.bedNumber } : arm,
                    ),
                  }
                : referral,
            )
          : placed.referrals,
        undoRecords: withUndoRecord(state.undoRecords, {
          kind: "bed-placement",
          admissionId: admission.id,
          unitId: admission.unitId,
          at: event.now,
          // H-0246: names this move, so an older toast's Undo cannot take back a newer one.
          seq: nextStepUndoSeq(state.undoRecords, state.auditSequence),
          role: event.role,
          beforeBed: admission.bedNumber ?? null,
          ...(linkedMovement ? { beforeMovementBed: linkedMovement.heldBedNumber ?? null } : {}),
          ...(linkedArm
            ? {
                beforeReferralBed: linkedArm.heldBedNumber ?? null,
                beforeReferralArmIndex: linkedReferral!.destinations.indexOf(linkedArm),
              }
            : {}),
          afterBed: event.bedNumber,
          bedKindChange: {
            before: admission.bedKind ?? null,
            after: targetKind,
            lockedBefore: unit.allocatableLocked,
            lockedAfter,
            capacityRevision: (unit.allocatable.revision ?? 0) + (lockedDelta === 0 ? 0 : 1),
          },
        }),
      };
    }

    case "UPDATE_EXPECTED_DISCHARGE": {
      const admission = findAdmission(state, event.admissionId);
      if (!admission) {
        return reject(state, event, `no admission found for id ${event.admissionId}`);
      }
      if (admission.state === "departed") {
        return reject(state, event, `cannot update expected discharge for departed admission ${event.admissionId}`);
      }
      if (event.role === "ward" && (!event.actingUnitId || event.actingUnitId !== admission.unitId)) {
        return reject(
          state,
          event,
          `UPDATE_EXPECTED_DISCHARGE was raised acting as unit ${event.actingUnitId ?? "unspecified"} but admission ${admission.id} belongs to unit ${admission.unitId}`,
        );
      }
      if (typeof event.expectedDischargeAt !== "number" || !Number.isFinite(event.expectedDischargeAt)) {
        return reject(state, event, `UPDATE_EXPECTED_DISCHARGE expectedDischargeAt must be a valid timestamp`);
      }
      // Audit L7, D-210 (Josh, 14 Nov 2026): a stay cannot be expected to end before it began (the
      // arrival, or the pull for a person still on the way). The screens already guard this.
      const stayStart = admission.arrivedAt ?? admission.pulledAt;
      if (typeof stayStart === "number" && event.expectedDischargeAt < stayStart) {
        return reject(state, event, "The expected discharge cannot be before the stay began");
      }
      if (event.reason !== undefined && !DELAYED_DISCHARGE_REASONS.includes(event.reason)) {
        return reject(state, event, `UPDATE_EXPECTED_DISCHARGE reason must be chosen from DELAYED_DISCHARGE_REASONS`);
      }
      decision.outcome = "accepted";
      decision.reasonCode = "none";
      return updateExpectedDischargeDate(
        state,
        admission,
        event.expectedDischargeAt,
        event.now,
        event.role,
        event.reason,
      );
    }

    case "CLEAR_STAY_DISCHARGE_BLOCKER": {
      const admission = findAdmission(state, event.admissionId);
      if (!admission) return reject(state, event, `no admission found for id ${event.admissionId}`);
      if (event.actingUnitId !== admission.unitId) {
        return reject(
          state,
          event,
          `CLEAR_STAY_DISCHARGE_BLOCKER was raised acting as unit ${event.actingUnitId} but admission ${admission.id} belongs to unit ${admission.unitId}`,
        );
      }
      // Refused rather than absorbed: clearing a blocker that was never recorded is a screen defect.
      if (admission.blockReason === null) {
        return reject(state, event, `admission ${admission.id} carries no discharge blocker to clear`);
      }
      if (event.reason !== undefined && !DISCHARGE_DELAY_CLEAR_REASONS.includes(event.reason)) {
        return reject(
          state,
          event,
          `CLEAR_STAY_DISCHARGE_BLOCKER reason must be chosen from DISCHARGE_DELAY_CLEAR_REASONS`,
        );
      }
      // No default: an omitted reason stays omitted rather than becoming a clinical reason.
      const clearedReason = event.reason as DischargeDelayClearReason | undefined;
      const reasonPatch = clearedReason === undefined ? {} : { reason: clearedReason };
      const linkedRelease = state.bedReleases.find(
        (candidate) =>
          candidate.admissionId === admission.id &&
          candidate.state !== "discharged" &&
          candidate.blocker !== null &&
          candidate.unitId === event.actingUnitId &&
          candidate.blocker === admission.blockReason,
      );
      const clearance = { at: event.now, by: event.role, ...reasonPatch, blocker: admission.blockReason };
      if (!linkedRelease) {
        // No bed release to hold the clearance, so the stay keeps it rather than losing it.
        return replaceAdmission(
          state,
          admission.id,
          withoutSpentChase({
            ...admission,
            blockReason: null,
            stayBlockClearances: [...(admission.stayBlockClearances ?? []), clearance],
          }),
        );
      }
      const next = replaceAdmission(state, admission.id, withoutSpentChase({ ...admission, blockReason: null }));
      return replaceBedRelease(next, linkedRelease.id, {
        ...linkedRelease,
        blocker: null,
        blockedBy: null,
        lastClearedBlockReason: clearedReason,
        clearedBlockHistory: [...(linkedRelease.clearedBlockHistory ?? []), clearance],
      });
    }

    case "CONFIRM_CAPACITY": {
      // The role check proves only that a ward raised this, not which. This compares the unit the
      // caller said it acts as against the unit written to. It does not prove the claim:
      // `actingUnitId` is whatever the call site supplied and this prototype has no authenticated
      // identity. A recorded assertion, not an authorisation decision; never describe or extend it
      // as one.
      if (event.actingUnitId !== event.unitId) {
        return reject(
          state,
          event,
          `CONFIRM_CAPACITY was raised acting as unit ${event.actingUnitId} but targets unit ${event.unitId}`,
        );
      }
      const unit = findUnit(state, event.unitId);
      if (!unit) return reject(state, event, `no unit found for id ${event.unitId}`);
      // The reducer is the trust boundary: a screen bound is bypassed by other call sites.
      //
      // The bound is `unit.beds`, never `empty.value`: a ward confirmation may disagree with a
      // stale feed (`tests/ward-flow-reducer.test.ts`'s "arrival capacity floor" relies on it).
      // Refuses rather than clamps, so no number the ward never said is recorded.
      if (!Number.isInteger(event.value) || event.value < 0) {
        return reject(
          state,
          event,
          `CONFIRM_CAPACITY on unit ${unit.id} was given ${event.value}, which is not a whole number of beds`,
        );
      }
      if (event.value > unit.beds) {
        return reject(
          state,
          event,
          `CONFIRM_CAPACITY says unit ${unit.id} can allocate ${event.value} beds, which is more than the ${unit.beds} beds it has`,
        );
      }
      // Optimistic-concurrency: a caller that read revision N and now writes must be told
      // when any resource change has since landed, rather than silently overwriting it.
      if (
        !Number.isSafeInteger(event.expectedRevision) ||
        (unit.allocatable.revision ?? 0) !== event.expectedRevision
      ) {
        return reject(
          state,
          event,
          `CONFIRM_CAPACITY on unit ${unit.id} is stale: expected revision ${event.expectedRevision}, current ${unit.allocatable.revision ?? 0}`,
        );
      }
      const updatedUnit: Unit = {
        ...unit,
        ...(unit.reservationReleaseCapacityConflicts === undefined
          ? {}
          : {
              reservationReleaseCapacityConflicts: unit.reservationReleaseCapacityConflicts.filter(
                (entry) => entry.at > event.now,
              ),
            }),
        allocatable: {
          ...unit.allocatable,
          value: event.value,
          source: "ward",
          // The role check above limits this to a desk `CONFIRM_CAPACITY` allows.
          confirmedBy: event.role as CapacityConfirmer,
          confirmedAt: event.now,
          dayFirstConfirmedAt:
            [unit.allocatable.dayFirstConfirmedAt, unit.allocatable.confirmedAt].find(
              (at) => at !== undefined && dayOf(at) === dayOf(event.now),
            ) ?? event.now,
          // The ward's own last confirm survives another desk's (outage catch-up, D-142).
          ...(event.role === "ward" ? { wardConfirmedAt: event.now } : {}),
          revision: (unit.allocatable.revision ?? 0) + 1,
          confirmations: (unit.allocatable.confirmations ?? 0) + 1,
          // The run of shifts the ward has confirmed the same number (Capacity's This shift lists
          // a run of 3 or more): one more for a new shift, back to 0 when the number changes.
          unchangedShifts: nextUnchangedShifts(unit.allocatable, event.value, event.now),
        } as CountedFigure,
      };
      return replaceUnit(state, unit.id, updatedUnit);
    }

    case "FLAG_BED_RELEASE": {
      // Claim-not-proof, as CONFIRM_CAPACITY: compares the caller's stated unit against the
      // release's unit. `FLAG_BED_RELEASE` is `ward`-only, so the comparison always runs.
      if (event.actingUnitId !== event.unitId) {
        return reject(
          state,
          event,
          `FLAG_BED_RELEASE was raised acting as unit ${event.actingUnitId} but targets unit ${event.unitId}`,
        );
      }
      const flaggedUnit = findUnit(state, event.unitId);
      if (!flaggedUnit) return reject(state, event, `no unit found for id ${event.unitId}`);
      // Owner decision: a bed release is a named patient's discharge. These checks make
      // `admissionId` real; see `BedRelease.admissionId`.
      const flaggedAdmission = findAdmission(state, event.admissionId);
      if (!flaggedAdmission) {
        return reject(state, event, `no admission found for id ${event.admissionId}`);
      }
      if (flaggedAdmission.unitId !== event.unitId) {
        return reject(
          state,
          event,
          `FLAG_BED_RELEASE names admission ${flaggedAdmission.id} on unit ${flaggedAdmission.unitId}, not unit ${event.unitId}`,
        );
      }
      if (flaggedAdmission.state === "departed") {
        return reject(
          state,
          event,
          `admission ${flaggedAdmission.id} has already left, and a bed release completes when they leave`,
        );
      }
      if (flaggedAdmission.state !== "occupied") {
        return reject(
          state,
          event,
          `admission ${flaggedAdmission.id} is ${flaggedAdmission.state}, and only somebody occupying a bed can have a bed release`,
        );
      }
      const flaggedLiveRelease = state.bedReleases.find(
        (r) => r.admissionId === flaggedAdmission.id && r.state !== "discharged",
      );
      if (flaggedLiveRelease) {
        return reject(
          state,
          event,
          `admission ${flaggedAdmission.id} already has a live bed release (${flaggedLiveRelease.id})`,
        );
      }
      // Audit L7, D-210 (Josh, 14 Nov 2026): a blank or infinite typed time is refused, not stored.
      if (typeof event.expectedAt !== "number" || !Number.isFinite(event.expectedAt)) {
        return reject(state, event, "FLAG_BED_RELEASE expectedAt must be a valid timestamp");
      }
      // "Blockers are chosen, never typed" (binding spec) is a runtime rule: checked by membership
      // for an untyped caller.
      if (event.blocker !== undefined && !BED_RELEASE_BLOCKERS.includes(event.blocker)) {
        return reject(state, event, `FLAG_BED_RELEASE blocker must be chosen from BED_RELEASE_BLOCKERS`);
      }
      // A flag always creates an `"expected"` release; a blocker sets the blocked flag on it rather
      // than choosing a different state, so `capacityBreakdown` counts a held-up release.
      // `waitingOn` is kept on both paths.
      //
      // `expectedAt` starts with the ward's estimate (`event.expectedAt`) and follows later edits
      // to the linked stay's expected discharge date. `releaseBand()` classifies that plan;
      // `confirmedAt` separately records when the ward reported the release's stage.
      const flaggingRole = recordedByLabel(event.role, flaggedUnit.name);
      const release: BedRelease = {
        // "WR-9NN": the "9" prefix marks a runtime id. Not the length alone: an Undo of a departure
        // removes the release it recorded, so the next id must pass every live one (ENG-01, H-0334).
        id: nextBedReleaseId(state.bedReleases),
        unitId: flaggedUnit.id,
        admissionId: flaggedAdmission.id,
        state: "expected",
        expectedAt: event.expectedAt,
        waitingOn: event.waitingOn,
        // A blocker already recorded on the stay carries over when the flag supplies none.
        blocker: event.blocker ?? flaggedAdmission.blockReason ?? null,
        blockedBy: event.blocker !== undefined || flaggedAdmission.blockReason !== null ? flaggingRole : null,
        ...(event.blocker !== undefined ? { blockerRecordedAt: event.now } : {}),
        // A bed nobody has yet left is not being made ready. Preparation only ever begins after
        // `RELEASE_BED`, and only through `SET_BED_PREPARATION` — see that case.
        preparing: false,
        preparationNote: null,
        confirmedAt: event.now,
        confirmedBy: flaggingRole,
      };
      decision.outcome = "accepted";
      decision.reasonCode = "none";
      // The stay's reason follows the release's blocker, so an explicit blocker on the flag is not left off the stay.
      // A blocker the flag itself supplies is a recorded hold-up, logged on the stay with time and role.
      return withStayBlocker(
        { ...state, bedReleases: [...state.bedReleases, release] },
        flaggedAdmission.id,
        release.blocker,
        event.blocker !== undefined ? { at: event.now, by: event.role } : undefined,
      );
    }

    case "CONFIRM_BED_RELEASE": {
      const release = findBedRelease(state, event.releaseId);
      if (!release) return reject(state, event, `no bed release found for id ${event.releaseId}`);
      // Claim-not-proof, as FLAG_BED_RELEASE. `CONFIRM_BED_RELEASE` carries the acting unit, so the
      // comparison always runs.
      if (event.actingUnitId !== release.unitId) {
        return reject(
          state,
          event,
          `CONFIRM_BED_RELEASE was raised acting as unit ${event.actingUnitId} but release ${release.id} belongs to unit ${release.unitId}`,
        );
      }
      // Legal transition: expected -> confirmed only. A blocked release is confirmed from whichever
      // stage it is in, keeping its flag.
      if (release.state !== "expected") {
        return reject(state, event, `cannot move release ${release.id} from ${release.state} to confirmed`);
      }
      // Spec D7: `confirmedAt` restates to `event.now` on every accepted transition, so freshness
      // reports when the current state was last reported. `confirmedBy` is not restated: the guard
      // above guarantees it is the same ward.
      //
      // `blocker`/`blockedBy` carry through untouched: a decided but stuck discharge is still
      // confirmed, and flagged. `CLEAR_BED_RELEASE_BLOCK` is the only way a flag comes off.
      const updated: BedRelease = {
        ...release,
        state: "confirmed",
        waitingOn: null,
        confirmedAt: event.now,
      };
      decision.outcome = "accepted";
      decision.reasonCode = "none";
      return withAdmissionDischargeDecision(
        replaceBedRelease(state, release.id, updated),
        release.admissionId,
        event.now,
        event.role,
      );
    }

    case "REVERT_BED_RELEASE": {
      // The reversal is recorded like every other change (`confirmedAt` restated, `confirmedBy`
      // left alone): a reversal that cannot be recorded honestly gets recorded dishonestly instead.
      const release = findBedRelease(state, event.releaseId);
      if (!release) return reject(state, event, `no bed release found for id ${event.releaseId}`);
      if (event.actingUnitId !== release.unitId) {
        return reject(
          state,
          event,
          `REVERT_BED_RELEASE was raised acting as unit ${event.actingUnitId} but release ${release.id} belongs to unit ${release.unitId}`,
        );
      }
      // Legal transition: confirmed -> expected. `discharged` is terminal and `expected` is
      // already there, so both fall into the same refusal.
      if (release.state !== "confirmed") {
        return reject(state, event, `cannot move release ${release.id} from ${release.state} to expected`);
      }
      // Membership check, not truthiness — the same discipline BLOCK_BED_RELEASE's own blocker
      // check holds to, and for the same reason: a runtime rule, not merely a compile-time one.
      if (!BED_RELEASE_WAITING_ON.includes(event.waitingOn)) {
        return reject(state, event, `REVERT_BED_RELEASE waitingOn must be chosen from BED_RELEASE_WAITING_ON`);
      }
      // The blocked flag survives: reversing the discharge decision does not unstick the bed.
      const reverted: BedRelease = {
        ...release,
        state: "expected",
        waitingOn: event.waitingOn,
        confirmedAt: event.now,
        // R2-37-2 (Josh, 26 Dec 2026): the confirmation taken back stays on the record, marked Corrected.
        confirmationCorrections: [
          ...(release.confirmationCorrections ?? []),
          { at: event.now, by: event.role, confirmedAt: release.confirmedAt },
        ],
      };
      decision.outcome = "accepted";
      decision.reasonCode = "none";
      return withAdmissionDischargeDecision(
        replaceBedRelease(state, release.id, reverted),
        release.admissionId,
        null,
        event.role,
      );
    }

    case "BLOCK_BED_RELEASE": {
      const release = findBedRelease(state, event.releaseId);
      if (!release) return reject(state, event, `no bed release found for id ${event.releaseId}`);
      if (event.actingUnitId !== release.unitId) {
        return reject(
          state,
          event,
          `BLOCK_BED_RELEASE was raised acting as unit ${event.actingUnitId} but release ${release.id} belongs to unit ${release.unitId}`,
        );
      }
      // "Blocked with no blocker" is a contradiction (spec D3), and "Blockers are chosen, never
      // typed" (binding spec): a real membership test for an untyped caller.
      if (!event.blocker || !BED_RELEASE_BLOCKERS.includes(event.blocker)) {
        return reject(state, event, `BLOCK_BED_RELEASE requires a blocker chosen from BED_RELEASE_BLOCKERS`);
      }
      // Sets a flag and moves no stage: a blocked release keeps its stage and keeps counting as
      // such. Only `discharged` is refused, since the bed is already free.
      const blockedUnit = findUnit(state, release.unitId);
      if (!blockedUnit) return reject(state, event, `no unit found for id ${release.unitId}`);
      if (release.state === "discharged") {
        return reject(state, event, `cannot block release ${release.id} because it is already released`);
      }
      // Spec D7: same freshness restatement as CONFIRM_BED_RELEASE. `blockedBy` is separate from
      // `confirmedBy`: "who says this bed is stuck" and "who last reported its stage" differ once a
      // block outlives a stage change.
      const updated: BedRelease = {
        ...release,
        blocker: event.blocker,
        blockedBy: recordedByLabel(event.role, blockedUnit.name),
        confirmedAt: event.now,
        blockerRecordedAt: event.now,
      };
      decision.outcome = "accepted";
      decision.reasonCode = "none";
      return withStayBlocker(replaceBedRelease(state, release.id, updated), release.admissionId, event.blocker, {
        at: event.now,
        by: event.role,
      });
    }

    case "CLEAR_BED_RELEASE_BLOCK": {
      const release = findBedRelease(state, event.releaseId);
      if (!release) return reject(state, event, `no bed release found for id ${event.releaseId}`);
      if (event.actingUnitId !== release.unitId) {
        return reject(
          state,
          event,
          `CLEAR_BED_RELEASE_BLOCK was raised acting as unit ${event.actingUnitId} but release ${release.id} belongs to unit ${release.unitId}`,
        );
      }
      // Refused rather than a silent no-op: unblocking an unflagged release is a screen defect to
      // surface.
      if (release.blocker === null) {
        return reject(state, event, `release ${release.id} carries no blocked flag to clear`);
      }
      if (event.reason !== undefined && !DISCHARGE_DELAY_CLEAR_REASONS.includes(event.reason)) {
        return reject(state, event, `CLEAR_BED_RELEASE_BLOCK reason must be chosen from DISCHARGE_DELAY_CLEAR_REASONS`);
      }
      // No default: an omitted reason stays omitted rather than becoming a clinical reason.
      const clearedReason = event.reason as DischargeDelayClearReason | undefined;
      const reasonPatch = clearedReason === undefined ? {} : { reason: clearedReason };
      const unblocked: BedRelease = {
        ...release,
        blocker: null,
        blockedBy: null,
        confirmedAt: event.now,
        lastClearedBlockReason: clearedReason,
        clearedBlockHistory: [
          ...(release.clearedBlockHistory ?? []),
          { at: event.now, by: event.role, ...reasonPatch, blocker: release.blocker },
        ],
      };
      decision.outcome = "accepted";
      decision.reasonCode = "none";
      const cleared = withStayBlocker(replaceBedRelease(state, release.id, unblocked), release.admissionId, null);
      const stay = event.endsDelay === true ? findAdmission(cleared, release.admissionId) : undefined;
      return stay ? replaceAdmission(cleared, stay.id, withDelayEnded(stay, event.now)) : cleared;
    }

    case "SET_BED_PREPARATION": {
      // Q4: marks a bed as being made ready and nothing else. It touches no unit field or capacity
      // figure, so the bed stays offered and counted as the owner requires. Do not add a unit write
      // here to "hold" a bed while it is cleaned.
      const release = findBedRelease(state, event.releaseId);
      if (!release) return reject(state, event, `no bed release found for id ${event.releaseId}`);
      if (event.actingUnitId !== release.unitId) {
        return reject(
          state,
          event,
          `SET_BED_PREPARATION was raised acting as unit ${event.actingUnitId} but release ${release.id} belongs to unit ${release.unitId}`,
        );
      }
      // "Notes are chosen, never typed" is a runtime rule: anything outside `BED_PREPARATION_NOTES`
      // is refused. The `string | undefined` binding and `readonly string[]` widening keep the
      // check compiling if the list is ever emptied.
      const requestedNote: string | undefined = event.note;
      if (requestedNote !== undefined && !(BED_PREPARATION_NOTES as readonly string[]).includes(requestedNote)) {
        return reject(state, event, `SET_BED_PREPARATION note must be chosen from BED_PREPARATION_NOTES`);
      }
      const prepared: BedRelease = {
        ...release,
        preparing: event.preparing,
        // Clearing the flag clears the note with it — "being made ready, waiting on nothing" is
        // a state, "not being made ready, waiting on a clean" is a contradiction.
        preparationNote: event.preparing ? (event.note ?? null) : null,
        // Audit 2 E-11: once the patient has left, `confirmedAt` is the departure time the
        // Discharges board shows, so making the bed ready never rewrites it.
        confirmedAt: release.state === "discharged" ? release.confirmedAt : event.now,
        // 42a: the time a vacated bed was first marked ready; taking the mark back clears it.
        readyAt: release.state === "discharged" && !event.preparing ? (release.readyAt ?? event.now) : undefined,
      };
      if (prepared.readyAt === undefined) delete prepared.readyAt;
      decision.outcome = "accepted";
      decision.reasonCode = "none";
      return replaceBedRelease(state, release.id, prepared);
    }

    case "END_LEAVE_BED": {
      const leaveBed = findLeaveBed(state, event.leaveBedId);
      if (!leaveBed) return reject(state, event, `no leave bed found for id ${event.leaveBedId}`);
      if (event.actingUnitId !== leaveBed.unitId) {
        return reject(
          state,
          event,
          `END_LEAVE_BED was raised acting as unit ${event.actingUnitId} but leave bed ${leaveBed.id} belongs to unit ${leaveBed.unitId}`,
        );
      }
      // The time joins the stay's history, so a non-finite one is refused before anything changes.
      if (finiteInstant(event.now) === null)
        return reject(state, event, `${event.type} requires a finite current time`);
      // Q12 (clinical sitting 26 Dec 2026): the real time they came back may be typed later.
      const lateRefusal = enteredLateRefusal(event.happenedAt, event.now, event.lateReason, {
        at: Math.max(leaveBed.confirmedAt, leaveBed.absentWithoutLeave?.since ?? leaveBed.confirmedAt),
        message: "The time they came back cannot be before the leave or absence started",
      });
      if (lateRefusal) return reject(state, event, lateRefusal);
      // P-296: the leave leaves the live list and is kept on its stay, so History can still show it.
      const ended = endedLeaveOf(
        leaveBed,
        happenedAtOr(event),
        event.happenedAt === undefined ? undefined : { at: event.now, ...lateReasonToKeep(event) },
      );
      const returned: WardFlowState = {
        ...state,
        leaveBeds: state.leaveBeds.filter((candidate) => candidate.id !== leaveBed.id),
        admissions: state.admissions.map((stay) =>
          stay.id === leaveBed.admissionId ? { ...stay, endedLeaves: [...(stay.endedLeaves ?? []), ended] } : stay,
        ),
      };
      // Only an absence was told to the receiving ward and Transport, so only its end is.
      return leaveBed.absentWithoutLeave ? withTransferAbsenceNotices(returned, leaveBed, event.now, false) : returned;
    }

    case "CHANGE_LEAVE_RETURN_TIME": {
      // D-332 item 12: a typed new return time, with the one it replaces kept on the leave bed.
      const leaveBed = findLeaveBed(state, event.leaveBedId);
      if (!leaveBed) return reject(state, event, `no leave bed found for id ${event.leaveBedId}`);
      if (event.actingUnitId !== leaveBed.unitId) {
        return reject(
          state,
          event,
          `CHANGE_LEAVE_RETURN_TIME was raised acting as unit ${event.actingUnitId} but leave bed ${leaveBed.id} belongs to unit ${leaveBed.unitId}`,
        );
      }
      if (leaveBed.absentWithoutLeave) {
        return reject(state, event, "This person is recorded absent. Record their return instead.");
      }
      if (typeof event.expectedReturn !== "number" || !Number.isFinite(event.expectedReturn)) {
        return reject(state, event, "CHANGE_LEAVE_RETURN_TIME expectedReturn must be a time");
      }
      if (event.expectedReturn <= event.now) {
        return reject(state, event, "The new return time must be later than now.");
      }
      // Q22 (26 Dec 2026): the same minute may still change what the time means, from "Check by" to known.
      const notKnown = event.returnTimeNotKnown === true;
      if (event.expectedReturn === leaveBed.expectedReturn && notKnown === (leaveBed.returnTimeNotKnown === true)) {
        return reject(state, event, "That is already the recorded return time.");
      }
      const changed: LeaveBed = {
        ...leaveBed,
        expectedReturn: event.expectedReturn,
        earlierReturns: [
          ...(leaveBed.earlierReturns ?? []),
          {
            at: event.now,
            by: WARD_FLOW_ROLE_LABELS[event.role],
            expectedReturn: leaveBed.expectedReturn,
            ...(leaveBed.returnTimeNotKnown ? { returnTimeNotKnown: true as const } : {}),
          },
        ],
      };
      if (notKnown) changed.returnTimeNotKnown = true;
      else delete changed.returnTimeNotKnown;
      return {
        ...state,
        leaveBeds: state.leaveBeds.map((candidate) => (candidate.id === leaveBed.id ? changed : candidate)),
      };
    }

    case "RECORD_LEAVE_AUTHORITY": {
      // Clinical sitting 26 Dec 2026, Q23: added later, beside the leave it belongs to. Never a gate.
      const leaveBed = findLeaveBed(state, event.leaveBedId);
      if (!leaveBed) return reject(state, event, `no leave bed found for id ${event.leaveBedId}`);
      if (event.actingUnitId !== leaveBed.unitId) {
        return reject(
          state,
          event,
          `RECORD_LEAVE_AUTHORITY was raised acting as unit ${event.actingUnitId} but leave bed ${leaveBed.id} belongs to unit ${leaveBed.unitId}`,
        );
      }
      if (leaveBed.psychiatristAuthorised === true) {
        return reject(state, event, "The psychiatrist's authority is already recorded for this leave.");
      }
      if (finiteInstant(event.now) === null)
        return reject(state, event, `${event.type} requires a finite current time`);
      const authorised: LeaveBed = {
        ...leaveBed,
        psychiatristAuthorised: true,
        authorityAdded: { at: event.now, by: WARD_FLOW_ROLE_LABELS[event.role] },
      };
      return {
        ...state,
        leaveBeds: state.leaveBeds.map((candidate) => (candidate.id === leaveBed.id ? authorised : candidate)),
      };
    }

    case "END_COMMUNITY_TREATMENT_ORDER": {
      const patient = state.patients.find((candidate) => candidate.id === event.patientId);
      if (!patient) return reject(state, event, `no patient found for id ${event.patientId}`);
      if (!patient.communityTreatmentOrder || patient.communityTreatmentOrder.endedAt !== undefined) {
        return reject(state, event, `patient ${patient.id} has no community treatment order recorded`);
      }
      const ended = { ...patient.communityTreatmentOrder, endedAt: event.now };
      return {
        ...state,
        patients: state.patients.map((candidate) =>
          candidate.id === patient.id ? { ...candidate, communityTreatmentOrder: ended } : candidate,
        ),
      };
    }

    case "REQUEST_CAPACITY_REFRESH": {
      // Spec D12: changes no number; it only records who asked and when. Nothing leaves the sandbox
      // and no message is sent.
      const unit = findUnit(state, event.unitId);
      if (!unit) return reject(state, event, `no unit found for id ${event.unitId}`);
      return {
        ...state,
        refreshRequests: appendRefreshRequest(
          state.refreshRequests,
          {
            unitId: unit.id,
            at: event.now,
            byRole: event.role,
            confirmations: unit.allocatable.confirmations ?? 0,
          },
          state.worldGeneration,
        ),
      };
    }

    case "SET_STEP_DOWN_CANDIDATE": {
      const admission = state.admissions.find((a) => a.id === event.admissionId);
      if (!admission) return reject(state, event, `no admission found for id ${event.admissionId}`);
      // Same claim-not-proof discipline as RECORD_LEAVING: a ward may only touch its own admission.
      if (event.role === "ward" && event.actingUnitId !== admission.unitId) {
        return reject(
          state,
          event,
          `SET_STEP_DOWN_CANDIDATE was raised acting as unit ${event.actingUnitId} but admission ${admission.id} is at ${admission.unitId}`,
        );
      }

      const updatedAdmission: Admission = {
        ...admission,
        stepDownCandidate: event.stepDownCandidate,
      };

      return {
        ...state,
        admissions: state.admissions.map((a) => (a.id === admission.id ? updatedAdmission : a)),
      };
    }

    case "SET_DISCHARGE_BARRIER": {
      const admission = state.admissions.find((a) => a.id === event.admissionId);
      if (!admission) return reject(state, event, `no admission found for id ${event.admissionId}`);
      if (event.role === "ward" && event.actingUnitId !== admission.unitId) {
        return reject(
          state,
          event,
          `SET_DISCHARGE_BARRIER was raised acting as unit ${event.actingUnitId} but admission ${admission.id} is at ${admission.unitId}`,
        );
      }

      // Chosen from DISCHARGE_BARRIERS, never typed: this event is on the persistence safe list, so
      // anything off the list would reach browser storage as free text (review findings S2-12/A2-2).
      // A word already stored is kept as it is when only the hold-up or ready reason beside it changes.
      if (
        event.barrier !== null &&
        event.barrier !== "None" &&
        event.barrier !== admission.dischargeBarrier &&
        !isDischargeBarrier(event.barrier)
      ) {
        return reject(state, event, "SET_DISCHARGE_BARRIER barrier must be chosen from DISCHARGE_BARRIERS");
      }

      // PJ-10, REG-52, R2-6-1: one pick can also move the hold-up and the clinically ready reason. They
      // are one save, so nothing is half kept and its one Undo restores all of them.
      const { blocker, readyReason } = event;
      if (blocker !== undefined) {
        if (event.actingUnitId !== admission.unitId || admission.state !== "occupied")
          return reject(state, event, "A hold-up is recorded by the patient's own ward, for somebody in a bed");
        if (blocker !== null && !BED_RELEASE_BLOCKERS.includes(blocker))
          return reject(state, event, "SET_DISCHARGE_BARRIER blocker must be chosen from BED_RELEASE_BLOCKERS");
      }
      if (
        readyReason !== undefined &&
        (!isDelayedDischargeReason(readyReason) || typeof admission.clinicallyReadySince !== "number")
      )
        return reject(state, event, "A delay reason needs a clinically ready day and a word from the list");

      const updatedAdmission: Admission = withoutSpentChase({
        ...admission,
        dischargeBarrier: event.barrier === "None" ? null : event.barrier,
        ...(readyReason !== undefined ? { delayedDischargeReason: readyReason } : {}),
      });
      const updated = replaceAdmission(state, admission.id, updatedAdmission);
      if (blocker) return withStayHoldUp(updated, updatedAdmission, blocker, event);
      if (blocker === null) {
        const { role, now, actingUnitId = admission.unitId } = event;
        const release = heldUpAnyDate(updated.bedReleases).find((r) => r.admissionId === admission.id);
        const by = { role, now, actingUnitId };
        if (release)
          return reduceBedEvent(
            updated,
            { ...by, type: "CLEAR_BED_RELEASE_BLOCK", releaseId: release.id },
            decision,
            helpers,
          );
        if (stayIsHeldUp(admission))
          return reduceBedEvent(
            updated,
            { ...by, type: "CLEAR_STAY_DISCHARGE_BLOCKER", admissionId: admission.id },
            decision,
            helpers,
          );
      }
      return updated;
    }

    // Item 5 (Josh, 9 Nov 2026): "Clinically ready for discharge since [date]" and the one reason,
    // from DELAYED_DISCHARGE_REASONS, they have not gone. Both are set together or cleared together.
    case "SET_CLINICALLY_READY": {
      const admission = state.admissions.find((a) => a.id === event.admissionId);
      if (!admission) return reject(state, event, `no admission found for id ${event.admissionId}`);
      if (event.role === "ward" && event.actingUnitId !== admission.unitId) {
        return reject(
          state,
          event,
          `SET_CLINICALLY_READY was raised acting as unit ${event.actingUnitId} but admission ${admission.id} is at ${admission.unitId}`,
        );
      }
      if (admission.state !== "occupied" || admission.arrivedAt === null) {
        return reject(state, event, "SET_CLINICALLY_READY applies only to a patient on the ward");
      }
      const ready = event.ready;
      if (ready !== null) {
        // An untyped caller may send no value or a bare one: refuse it rather than read a field off it.
        if (typeof ready !== "object") {
          return reject(state, event, "SET_CLINICALLY_READY needs a reason and date, or null to clear");
        }
        // On a safe-listed event, so anything off the list would reach browser storage as free text.
        if (!isDelayedDischargeReason(ready.reason)) {
          return reject(state, event, "SET_CLINICALLY_READY reason must be chosen from DELAYED_DISCHARGE_REASONS");
        }
        // A day, not a moment: from the day they arrived up to today, never a day still to come.
        if (
          !Number.isSafeInteger(ready.since) ||
          ready.since < dayOf(admission.arrivedAt) * MINUTES_PER_DAY ||
          dayOf(ready.since) > dayOf(event.now)
        ) {
          return reject(state, event, "SET_CLINICALLY_READY date must fall between arrival and today");
        }
        // D-333 item 2: an owner from the fixed list, and a chase-by day from today onward.
        if (ready.owner !== undefined && !isDelayOwner(ready.owner)) {
          return reject(state, event, "SET_CLINICALLY_READY owner must be chosen from DELAY_OWNERS");
        }
        // 5 Dec 2026 audit: only a changed chase-by day is checked, so an Update of the reason or
        // owner still saves when the saved chase-by day has since passed.
        if (
          ready.chaseBy !== undefined &&
          (admission.delayedDischargeChaseBy === null ||
            admission.delayedDischargeChaseBy === undefined ||
            dayOf(ready.chaseBy) !== dayOf(admission.delayedDischargeChaseBy)) &&
          (!Number.isSafeInteger(ready.chaseBy) || dayOf(ready.chaseBy) < dayOf(event.now))
        ) {
          return reject(state, event, "SET_CLINICALLY_READY chase-by date must be today or later");
        }
      }
      // FR-18 (D-708): clearing the ready day keeps who chases a hold-up that still stands.
      const updatedAdmission: Admission =
        ready === null
          ? withoutSpentChase({ ...admission, clinicallyReadySince: null, delayedDischargeReason: null })
          : {
              ...admission,
              clinicallyReadySince: ready.since,
              delayedDischargeReason: ready.reason,
              delayedDischargeOwner: ready.owner ?? null,
              delayedDischargeChaseBy: ready.chaseBy ?? null,
              ...chaseAfterOwnerChange(admission, ready.owner),
            };
      return {
        ...state,
        admissions: state.admissions.map((a) => (a.id === admission.id ? updatedAdmission : a)),
      };
    }

    // FR-18 (D-708): who chases the recorded hold-up, and by which day. A role from the fixed list
    // and a day, never a name or typed words; refused when nothing is recorded holding them up.
    case "SET_HOLD_UP_CHASE": {
      const admission = findAdmission(state, event.admissionId);
      if (!admission) return reject(state, event, `no admission found for id ${event.admissionId}`);
      if (event.actingUnitId !== admission.unitId) {
        return reject(
          state,
          event,
          `SET_HOLD_UP_CHASE was raised acting as unit ${event.actingUnitId} but admission ${admission.id} is at ${admission.unitId}`,
        );
      }
      if (admission.state !== "occupied") {
        return reject(state, event, "SET_HOLD_UP_CHASE applies only to a patient on the ward");
      }
      if (!hasHoldUp(admission)) {
        return reject(state, event, "SET_HOLD_UP_CHASE needs a recorded hold-up");
      }
      if (event.owner !== null && !isDelayOwner(event.owner)) {
        return reject(state, event, "SET_HOLD_UP_CHASE owner must be chosen from DELAY_OWNERS");
      }
      // As SET_CLINICALLY_READY: only a changed day is checked, so an owner still saves beside a passed day.
      if (
        event.chaseBy !== null &&
        event.chaseBy !== admission.delayedDischargeChaseBy &&
        (!Number.isSafeInteger(event.chaseBy) || dayOf(event.chaseBy) < dayOf(event.now))
      ) {
        return reject(state, event, "SET_HOLD_UP_CHASE chase-by date must be today or later");
      }
      return replaceAdmission(state, admission.id, {
        ...admission,
        delayedDischargeOwner: event.owner,
        delayedDischargeChaseBy: event.chaseBy,
        ...chaseAfterOwnerChange(admission, event.owner),
      });
    }

    // FE-06: a chase of the recorded hold-up, recorded by the desk that made it. A time only.
    case "RECORD_HOLD_UP_CHASED": {
      const admission = findAdmission(state, event.admissionId);
      if (!admission) return reject(state, event, `no admission found for id ${event.admissionId}`);
      if (event.actingUnitId !== admission.unitId) {
        return reject(
          state,
          event,
          `RECORD_HOLD_UP_CHASED was raised acting as unit ${event.actingUnitId} but admission ${admission.id} is at ${admission.unitId}`,
        );
      }
      if (admission.state !== "occupied") {
        return reject(state, event, "RECORD_HOLD_UP_CHASED applies only to a patient on the ward");
      }
      if (!hasHoldUp(admission)) {
        return reject(state, event, "RECORD_HOLD_UP_CHASED needs a recorded hold-up");
      }
      if (finiteInstant(event.now) === null) return reject(state, event, "RECORD_HOLD_UP_CHASED time is invalid");
      return replaceAdmission(state, admission.id, { ...admission, delayedDischargeChasedAt: event.now });
    }

    case "SET_DISCHARGE_CRITERIA": {
      const admission = state.admissions.find((a) => a.id === event.admissionId);
      if (!admission) return reject(state, event, `no admission found for id ${event.admissionId}`);
      if (event.role === "ward" && event.actingUnitId !== admission.unitId) {
        return reject(state, event, "Discharge criteria can only be set by the patient's own ward.");
      }
      if (admission.state !== "occupied")
        return reject(state, event, "Discharge criteria are for a patient on the ward.");
      if (finiteInstant(event.now) === null) return reject(state, event, "Discharge criteria review time is invalid.");
      const eligibility = admissionCriteriaEligibility(state, admission);
      const next = nextDischargeCriteria(admission.dischargeCriteria, event, eligibility, event.now);
      if ("refusal" in next) return reject(state, event, next.refusal);
      return {
        ...state,
        admissions: state.admissions.map((a) => (a.id === admission.id ? { ...a, dischargeCriteria: next.record } : a)),
      };
    }

    case "UPLOAD_PATIENT_FORM": {
      const movement = state.movements.find((m) => m.id === event.movementId);
      if (!movement) return reject(state, event, `no movement found for id ${event.movementId}`);

      // This prototype records document details only; empty details are not a document.
      if (typeof event.formName !== "string" || event.formName.trim().length === 0) {
        return reject(state, event, "Choose the document type.");
      }
      // H-0049: only the kind of file is kept, never its name. An event recorded before 26 Oct 2026
      // carries `fileName` instead; it replays as it did (an empty name is still refused), read for
      // its type and then dropped.
      const legacyName = event.fileType === undefined ? event.fileName : undefined;
      if (event.fileType === undefined && (typeof legacyName !== "string" || legacyName.trim().length === 0)) {
        return reject(state, event, "Document details need a recognised file type.");
      }
      const fileType: unknown = event.fileType === undefined ? uploadedFileTypeOf(legacyName) : event.fileType;
      if (!isUploadedFileType(fileType)) {
        return reject(state, event, "Document details need a recognised file type.");
      }
      const sizeBytes = event.sizeBytes;
      if (typeof sizeBytes !== "number" || !Number.isSafeInteger(sizeBytes) || sizeBytes <= 0) {
        return reject(state, event, "Document details need a non-empty file with a valid byte size.");
      }

      const newForm = {
        id: `FORM-${event.now}-${(movement.uploadedForms?.length ?? 0) + 1}`,
        formName: event.formName,
        fileType,
        sizeBytes,
        uploadedAt: event.now,
        uploadedBy: event.role,
      };

      const updatedMovement: Movement = {
        ...movement,
        uploadedForms: [...(movement.uploadedForms ?? []), newForm],
      };

      return {
        ...state,
        movements: state.movements.map((m) => (m.id === movement.id ? updatedMovement : m)),
      };
    }

    case "EVALUATE_LEAVE_BED_WARNINGS": {
      let noticeCount = state.notices.length;
      const notices: Notice[] = [];
      let changed = false;
      const leaveBeds = state.leaveBeds.map((leaveBed) => {
        if (leaveBed.openWarningAt !== undefined) return leaveBed;
        // Clinical sitting 26 Dec 2026, Q21: never for a person who is absent or late back.
        if (!leaveOpenAdviceApplies(leaveBed, event.now)) return leaveBed;
        if (!leaveBedNeedsOpenWarning(leaveBed.confirmedAt, leaveBed.openWarningAt, event.now)) {
          return leaveBed;
        }
        changed = true;
        notices.push(
          makeNotice(
            event.now,
            noticeCount++,
            "leave_bed_open_warning",
            { role: "ward", placeId: leaveBed.unitId },
            { unitId: leaveBed.unitId },
            `Leave bed ${leaveBed.id} has been away for ${formatClinicalFigure(CLINICAL_VALUES.leaveOpenWarning.value, CLINICAL_VALUES.leaveOpenWarning.unit)} or more — consider opening it.`,
          ),
        );
        return { ...leaveBed, openWarningAt: event.now };
      });
      if (!changed && notices.length === 0) return state;
      const next = { ...state, leaveBeds };
      return notices.length === 0 ? next : appendNotices(next, notices);
    }

    default: {
      // Sub-reducer slice narrowed via `Extract<WardFlowEvent, ...>`; ensure every BedEvent case is handled.
      const _exhaustive: never = event;
      void _exhaustive;
      return state;
    }
  }
}
