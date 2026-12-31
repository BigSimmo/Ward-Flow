import { reduceDepartureCorrection } from "./ward-departure-correction-reducer";
import { liveMovementForAdmission } from "./ward-admissions";
import { restoredEpisodeConflicts } from "./seclusion-in-use";
import { stepUndoSubjectId } from "./ward-flow-subject-id";
import type { AuditDecision } from "./ward-audit";
import type {
  bedNumberRefusal,
  findAdmission,
  findReferral,
  findUnit,
  heldBedRefusal,
  movementSourceAdmission,
  reject,
  replaceAdmission,
  replaceReferral,
  WardFlowState,
} from "./ward-flow-reducer";
import {
  applyStepUndo,
  createdStayStillNamed,
  bedPlacementUndoFor,
  referralDecisionUndoFor,
  sameRecord,
  stepChangedSince,
  stepUndoFor,
  undoRoleRefusal,
  undoWindowRefusal,
  UNDO_STEP_NOTHING,
  withdrawnNotice,
  withoutUndoRecord,
} from "./ward-undo";
import { type Admission, bedIsOccupied } from "@/components/ward-management/ward-admissions";
import type { WardFlowEvent } from "@/components/ward-management/ward-flow-events";
import { reopenedJourneyDuplicatesPatient, sameLinkedPatient } from "./ward-flow-bed-events";
import { patientHasRetainedUmrnConflict } from "./ward-retained-umrn";

/**
 * UNDO_* events: take back a recent step exactly, using the records kept in `ward-undo.ts`.
 * Split out of `ward-flow-reducer.ts` unchanged; role checks and pause guards still run there first.
 */
export type UndoEvent = Extract<
  WardFlowEvent,
  {
    type:
      | "UNDO_REFERRAL_DECISION"
      | "UNDO_PLACE_IN_BED"
      | "UNDO_REFER_TO_UNITS"
      | "UNDO_ASK_MORE_WARDS"
      | "UNDO_ACCEPT_IN_PRINCIPLE"
      | "UNDO_WARD_DECLINE"
      | "UNDO_LEGAL_FORM_RECORD"
      | "UNDO_SUPPORT_NOTIFICATION"
      | "UNDO_REPATRIATION"
      | "UNDO_FLAG_RETURN_EARLY"
      | "UNDO_HANDOVER_SIGN_OFF"
      | "UNDO_SITE_HANDOVER_SIGN_OFF"
      | "UNDO_ED_STEP"
      | "UNDO_TRANSPORT_STEP"
      | "UNDO_DEPARTURE"
      | "UNDO_ABSENT_WITHOUT_LEAVE"
      | "UNDO_BED_MEETING_ACTION"
      | "UNDO_BED_STEP"
      | "UNDO_RELEASE_STEP"
      | "UNDO_PATIENT_RECORD"
      | "CORRECT_DEPARTURE";
  }
>;

/**
 * The reducer helpers this slice uses. `ward-flow-reducer.ts` passes them in, so the two files do not
 * import each other at run time (tests/architecture-boundaries.test.ts forbids runtime import cycles).
 */
export type UndoEventHelpers = {
  bedNumberRefusal: typeof bedNumberRefusal;
  findAdmission: typeof findAdmission;
  findReferral: typeof findReferral;
  findUnit: typeof findUnit;
  heldBedRefusal: typeof heldBedRefusal;
  movementSourceAdmission: typeof movementSourceAdmission;
  reject: typeof reject;
  replaceAdmission: typeof replaceAdmission;
  replaceReferral: typeof replaceReferral;
};

export function reduceUndoEvent(
  state: WardFlowState,
  event: UndoEvent,
  decision: AuditDecision,
  helpers: UndoEventHelpers,
): WardFlowState {
  const {
    bedNumberRefusal,
    findAdmission,
    findReferral,
    findUnit,
    heldBedRefusal,
    movementSourceAdmission,
    reject,
    replaceAdmission,
    replaceReferral,
  } = helpers;
  /**
   * Why bed `bedNumber` is held for someone other than the restored stay `admission`, or null. A
   * stay's own journey holds its bed too (PLACE_IN_BED records `heldBedNumber`), and a seeded stay
   * names that journey only through Movement.admissionId, so the journey is found both ways.
   */
  const restoredStayHoldRefusal = (
    restored: WardFlowState,
    unit: NonNullable<ReturnType<typeof findUnit>>,
    admission: Admission,
    bedNumber: number,
  ): string | null => {
    const ownMovement = liveMovementForAdmission(admission, restored.movements);
    return heldBedRefusal(
      restored,
      unit,
      bedNumber,
      admission.movementId ?? ownMovement?.id,
      admission.referralId ?? ownMovement?.referralId,
    );
  };
  switch (event.type) {
    case "UNDO_REFERRAL_DECISION": {
      const referral = findReferral(state, event.referralId);
      if (!referral) return reject(state, event, `no referral found for id ${event.referralId}`);
      const record = referralDecisionUndoFor(state.undoRecords, referral.id);
      if (!record) return reject(state, event, "There is no decision on this referral to undo");
      // H-0246: an older toast's Undo must not take back a newer decision that replaced its record.
      if (event.recordSeq !== undefined && record.seq !== event.recordSeq)
        return reject(state, event, "A later decision replaced this one, so this Undo no longer applies");
      const refusal =
        undoRoleRefusal(record, event.role, event.actingUnitId) ??
        undoWindowRefusal(record.at, event.now) ??
        (sameRecord(referral, record.after)
          ? null
          : "This referral has changed since the decision, so it cannot be undone");
      if (refusal) return reject(state, event, refusal);
      // A later journey can consume the acceptance without changing the referral snapshot.
      // Keep its decision and notices while that journey or a bed still depends on it.
      if (
        record.action === "ACCEPT_REFERRAL" &&
        (state.movements.some(
          (movement) => movement.referralId === referral.id && movement.closure?.outcome !== "did_not_proceed",
        ) ||
          state.admissions.some((admission) => admission.referralId === referral.id && bedIsOccupied(admission)))
      )
        return reject(state, event, "This acceptance is already used by a journey or bed, so it cannot be undone");
      // R2-15-06: the override the undone yes used stays in the register, marked undone.
      const acceptOverrides = referral.acceptOverrides?.map((entry) =>
        record.action === "ACCEPT_REFERRAL" && entry.at === record.at && entry.undoneAt === undefined
          ? { ...entry, undoneAt: event.now }
          : entry,
      );
      const restored = replaceReferral(state, referral.id, {
        ...structuredClone(record.before),
        ...(acceptOverrides ? { acceptOverrides } : {}),
      });
      const raised = new Set(record.noticeIds);
      decision.outcome = "accepted";
      decision.reasonCode = "none";
      return {
        ...restored,
        notices: restored.notices.flatMap((notice) => {
          if (!(raised.has(notice.id) && notice.raisedAt === record.at)) return [notice];
          const kept = withdrawnNotice(notice);
          return kept ? [kept] : [];
        }),
        undoRecords: withoutUndoRecord(state.undoRecords, record),
      };
    }

    case "UNDO_PLACE_IN_BED": {
      const admission = findAdmission(state, event.admissionId);
      if (!admission) return reject(state, event, `no admission found for id ${event.admissionId}`);
      const record = bedPlacementUndoFor(state.undoRecords, admission.id);
      if (!record) return reject(state, event, "There is no bed move on this stay to undo");
      // H-0246: an older toast's Undo must not take back a newer bed move that replaced its record.
      if (event.recordSeq !== undefined && record.seq !== event.recordSeq)
        return reject(state, event, "A later bed move replaced this one, so this Undo no longer applies");
      const refusal =
        undoRoleRefusal(record, event.role, event.actingUnitId) ??
        undoWindowRefusal(record.at, event.now) ??
        (admission.unitId === record.unitId && admission.bedNumber === record.afterBed && bedIsOccupied(admission)
          ? null
          : "This stay has changed since the bed move, so it cannot be undone");
      if (refusal) return reject(state, event, refusal);
      const unit = findUnit(state, admission.unitId);
      if (!unit) return reject(state, event, `no unit found for id ${admission.unitId}`);
      const kindChange = record.bedKindChange;
      // A same-kind move (equal locked counts) is undone without touching the ward row, so a later
      // resource update such as CONFIRM_CAPACITY cannot be overwritten and must not block it.
      const capacityChanged = kindChange !== undefined && kindChange.lockedBefore !== kindChange.lockedAfter;
      if (
        kindChange &&
        (admission.bedKind !== kindChange.after ||
          (capacityChanged &&
            (unit.allocatableLocked !== kindChange.lockedAfter ||
              (unit.allocatable.revision ?? 0) !== kindChange.capacityRevision)))
      )
        return reject(state, event, "The stay or ward capacity has changed since the bed move, so it cannot be undone");
      const linkedMovement =
        record.beforeMovementBed !== undefined ? liveMovementForAdmission(admission, state.movements) : undefined;
      if (
        record.beforeMovementBed !== undefined &&
        (!linkedMovement ||
          linkedMovement.closure ||
          admission.state !== "pulled" ||
          linkedMovement.heldBedNumber !== record.afterBed)
      )
        return reject(state, event, "The bed journey has changed, so the pulled-bed move cannot be undone");
      const linkedReferral =
        record.beforeReferralBed === undefined
          ? undefined
          : findReferral(state, admission.referralId ?? linkedMovement?.referralId ?? "");
      const acceptedArmIndexes =
        linkedReferral?.destinations.flatMap((arm, index) =>
          arm.state === "accepted" &&
          arm.destination.kind === "psychiatric_ward" &&
          (arm.acceptedUnitId ?? arm.destination.unitId) === admission.unitId
            ? [index]
            : [],
        ) ?? [];
      // Legacy records may restore only an unambiguous accepted ward arm.
      const referralArmIndex =
        record.beforeReferralArmIndex ?? (acceptedArmIndexes.length === 1 ? acceptedArmIndexes[0] : undefined);
      const linkedArm = referralArmIndex === undefined ? undefined : linkedReferral?.destinations[referralArmIndex];
      if (
        record.beforeReferralBed !== undefined &&
        (referralArmIndex === undefined ||
          !acceptedArmIndexes.includes(referralArmIndex) ||
          linkedArm?.heldBedNumber !== record.afterBed)
      )
        return reject(state, event, "The accepted referral arm has changed, so the pulled-bed move cannot be undone");
      // Older pulled stays can be unnumbered while their journey or referral holds a number.
      // Validate every number restored by Undo, including those absent from the admission.
      const restoredBeds = new Set(
        [record.beforeBed, record.beforeMovementBed, record.beforeReferralBed].filter(
          (bed): bed is number => bed !== null && bed !== undefined,
        ),
      );
      for (const bed of restoredBeds) {
        const bedRefusal = bedNumberRefusal(state, unit, bed, admission.id);
        if (bedRefusal) return reject(state, event, `${bedRefusal}, so the move cannot be undone`);
        const heldRefusal = heldBedRefusal(
          state,
          unit,
          bed,
          linkedMovement?.id,
          admission.referralId ?? linkedMovement?.referralId,
        );
        if (heldRefusal) return reject(state, event, `${heldRefusal}, so the move cannot be undone`);
      }
      // Exact: a stay that had no bed number before gets none back (the key absent, not undefined).
      const { bedNumber: _placed, ...unplaced } = admission;
      void _placed;
      let restored: Admission = record.beforeBed === null ? unplaced : { ...admission, bedNumber: record.beforeBed };
      if (kindChange) {
        const { bedKind: _kind, ...withoutKind } = restored;
        void _kind;
        restored = kindChange.before === null ? withoutKind : { ...restored, bedKind: kindChange.before };
      }
      decision.outcome = "accepted";
      decision.reasonCode = "none";
      return {
        ...replaceAdmission(state, admission.id, restored),
        ...(capacityChanged
          ? {
              units: state.units.map((row) =>
                row.id === unit.id ? { ...unit, allocatableLocked: kindChange.lockedBefore } : row,
              ),
            }
          : {}),
        movements: linkedMovement
          ? state.movements.map((movement) =>
              movement === linkedMovement
                ? { ...movement, heldBedNumber: record.beforeMovementBed ?? undefined }
                : movement,
            )
          : state.movements,
        referrals:
          record.beforeReferralBed !== undefined
            ? state.referrals.map((referral) =>
                referral === linkedReferral
                  ? {
                      ...referral,
                      destinations: referral.destinations.map((arm, index) =>
                        index === referralArmIndex
                          ? { ...arm, heldBedNumber: record.beforeReferralBed ?? undefined }
                          : arm,
                      ),
                    }
                  : referral,
              )
            : state.referrals,
        undoRecords: withoutUndoRecord(state.undoRecords, record),
      };
    }

    case "UNDO_REFER_TO_UNITS":
    case "UNDO_ASK_MORE_WARDS":
    case "UNDO_ACCEPT_IN_PRINCIPLE":
    case "UNDO_WARD_DECLINE":
    case "UNDO_LEGAL_FORM_RECORD":
    case "UNDO_SUPPORT_NOTIFICATION":
    case "UNDO_REPATRIATION":
    case "UNDO_FLAG_RETURN_EARLY":
    case "UNDO_HANDOVER_SIGN_OFF":
    case "UNDO_SITE_HANDOVER_SIGN_OFF":
    case "UNDO_ED_STEP":
    case "UNDO_TRANSPORT_STEP":
    case "UNDO_DEPARTURE":
    case "UNDO_ABSENT_WITHOUT_LEAVE":
    case "UNDO_BED_MEETING_ACTION":
    case "UNDO_BED_STEP":
    case "UNDO_RELEASE_STEP":
    case "UNDO_PATIENT_RECORD": {
      // v10 pass 3: takes back the newest step of this kind on this subject, exactly (`ward-undo.ts`).
      const record = stepUndoFor(state.undoRecords, event.type, stepUndoSubjectId(event));
      if (!record) return reject(state, event, UNDO_STEP_NOTHING[event.type]);
      // An older toast's Undo must not take back a newer step that replaced its record.
      if (event.recordSeq !== undefined && record.seq !== event.recordSeq)
        return reject(state, event, "A later step replaced this one, so this Undo no longer applies");
      // Q75 (Josh, 31 Oct 2026): only the site bed manager takes a site sign-off back, including a
      // statewide coordinator's cover sign-off. `EVENT_ROLE` already admits only the bed manager and
      // `commandScopeRefusal` only for its own site, so the "role that acted" rule does not apply.
      const roleRefusal =
        event.type === "UNDO_SITE_HANDOVER_SIGN_OFF"
          ? null
          : undoRoleRefusal(
              record,
              event.role,
              "actingUnitId" in event
                ? event.actingUnitId
                : event.type === "UNDO_LEGAL_FORM_RECORD"
                  ? (record.unitId ?? undefined)
                  : undefined,
            );
      const refusal =
        roleRefusal ??
        undoWindowRefusal(record.at, event.now) ??
        (stepChangedSince(state, record) ? "This has changed since, so it cannot be undone" : null);
      if (refusal) return reject(state, event, refusal);
      const undone = applyStepUndo(state, record);
      // Review fix (item 93): a planned arrival's new stay may since carry records in other slices
      // (a carer callback, a support notification, handed-over work). Undo would orphan them.
      if (event.type === "UNDO_RELEASE_STEP" && createdStayStillNamed(undone, record))
        return reject(state, event, "This has changed since, so it cannot be undone");
      // Review fix (item 94): an ED step that closed a journey (Record outcome, Withdraw referral)
      // freed the person for a new bed request, and so does an arrival. Reopening the old journey
      // would give them two.
      if (
        (event.type === "UNDO_ED_STEP" || event.type === "UNDO_TRANSPORT_STEP") &&
        reopenedJourneyDuplicatesPatient(state, undone)
      )
        return reject(state, event, "This has changed since, so it cannot be undone");
      // Clinical sitting 26 Dec 2026, Q8 and Q27g: a restored seclusion must not contradict a later leave,
      // departure or newer entry of the same kind for that person.
      if (
        event.type === "UNDO_BED_STEP" &&
        event.stayStep === "seclusion-end" &&
        restoredEpisodeConflicts(undone, event.episodeId)
      )
        return reject(state, event, "A later step conflicts with this one, so it cannot be undone");
      // A later leave or absence is a separate record, so the original step's snapshots cannot
      // detect it. Check the complete inverse before writing any of it: a leave must still name
      // an occupied stay on its ward, and a stay can have only one active leave.
      const leaveAdmissions = new Set<string>();
      for (const leave of undone.leaveBeds) {
        const stay = findAdmission(undone, leave.admissionId);
        if (
          !stay ||
          stay.state !== "occupied" ||
          stay.unitId !== leave.unitId ||
          leaveAdmissions.has(leave.admissionId)
        )
          return reject(state, event, "A newer leave or absence conflicts with this step, so it cannot be undone");
        leaveAdmissions.add(leave.admissionId);
      }
      // Archiving frees a record number for a later registration. Restoring the old patient must
      // recheck its ownership, even though the archived internal id itself is still unused.
      for (const patient of undone.patients) {
        const current = state.patients.find((candidate) => candidate.id === patient.id);
        if (current?.umrn === patient.umrn) continue;
        if (patientHasRetainedUmrnConflict(patient, undone.patients))
          return reject(
            state,
            event,
            "This record number now belongs to another patient, so this step cannot be undone",
          );
      }
      // Unchanged original rows do not prove that a later, independent stay is absent.
      // Check the restored claims against the current world before committing any part of Undo.
      for (const admission of undone.admissions) {
        if (!bedIsOccupied(admission)) continue;
        const current = state.admissions.find((candidate) => candidate.id === admission.id);
        if (current && sameRecord(current, admission)) continue;
        if (
          undone.admissions.some(
            (other) =>
              other.id !== admission.id &&
              sameLinkedPatient(other, admission) &&
              bedIsOccupied(other) &&
              // A recorded transfer may keep the source occupied while the destination is
              // pulled. Undoing its arrival must be able to restore that legitimate hold.
              !undone.movements.some((movement) => {
                if (movement.closure) return false;
                const source = movementSourceAdmission(undone, movement);
                const target = undone.admissions.find((a) => a.id === movement.admissionId);
                return (
                  source?.state === "occupied" &&
                  target?.state === "pulled" &&
                  ((source.id === admission.id && target.id === other.id) ||
                    (source.id === other.id && target.id === admission.id))
                );
              }),
          )
        )
          return reject(
            state,
            event,
            "This patient is now in another bed or has one pulled, so this step cannot be undone",
          );
        const unit = findUnit(undone, admission.unitId);
        if (unit && admission.bedNumber !== undefined) {
          const conflict =
            bedNumberRefusal(undone, unit, admission.bedNumber, admission.id) ??
            restoredStayHoldRefusal(undone, unit, admission, admission.bedNumber);
          if (conflict) return reject(state, event, `${conflict}, so this step cannot be undone`);
        }
      }
      // An arrival can also depart a sending stay. Every undo that restores a bed must recheck
      // ownership, including rows a later command changed outside this step's snapshot.
      for (const change of record.changes) {
        if (change.slice !== "admissions" || change.mode !== "id" || change.before === null) continue;
        const admission = change.before as Admission;
        const after = change.after as Admission | null;
        if (!bedIsOccupied(admission) || admission.bedNumber === undefined) continue;
        if (
          after &&
          bedIsOccupied(after) &&
          after.unitId === admission.unitId &&
          after.bedNumber === admission.bedNumber
        )
          continue;
        const unit = findUnit(undone, admission.unitId);
        if (!unit) return reject(state, event, "The original ward is unavailable, so the step cannot be undone");
        const bedRefusal =
          bedNumberRefusal(undone, unit, admission.bedNumber, admission.id) ??
          restoredStayHoldRefusal(undone, unit, admission, admission.bedNumber);
        if (bedRefusal) return reject(state, event, `${bedRefusal}, so the step cannot be undone`);
      }
      decision.outcome = "accepted";
      decision.reasonCode = "none";
      // A stay the step created and the undo removed takes its own bed-move record with it.
      const remaining = withoutUndoRecord(state.undoRecords, record).filter(
        (other) => other.kind !== "bed-placement" || undone.admissions.some((stay) => stay.id === other.admissionId),
      );
      return { ...undone, undoRecords: remaining };
    }

    // Not an Undo, but it restores a stay to its bed under the same ownership checks.
    case "CORRECT_DEPARTURE":
      return reduceDepartureCorrection(state, event, decision, {
        reject,
        sameLinkedPatient,
        bedTakenRefusal: (unit, admission) =>
          admission.bedNumber === undefined
            ? null
            : (bedNumberRefusal(state, unit, admission.bedNumber, admission.id) ??
              restoredStayHoldRefusal(state, unit, admission, admission.bedNumber)),
      });

    default: {
      // Sub-reducer slice narrowed via `Extract<WardFlowEvent, ...>`; ensure every UndoEvent case is handled.
      const _exhaustive: never = event;
      void _exhaustive;
      return state;
    }
  }
}
