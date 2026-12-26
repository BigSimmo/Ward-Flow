import { journeySenderNoticeTo } from "@/components/ward-management/ward-journey-notice-to";
import { referrerAnswerSentence } from "./ward-referral-addressee";
import { numberedBedPlacementRefusal } from "./ward-bed-numbers";
import { closedToAdmissionsRefusal } from "./capacity/ward-closure";
import { RISK_ANSWER_REFUSED } from "./referral-risk-flags";
import { referralIntakeError, referrerPhoneError } from "./referrals/referral-submission";
import { alternativeListPosition, alternativesConsideredError } from "./referrals/referral-alternatives";
import { type AuditDecision, finiteInstant } from "./ward-audit";
import { ED_ARRIVAL_FUTURE_REFUSAL } from "./ward-ed-arrival-time";
import { acceptedWardArm, reopenedWardArm } from "./referrals/referral-arm-reopen";
import { isWardTransferJourney } from "./ward-left-on-transfer";
import { endedTransferJourney, startTransferJourney, transferSendingStay } from "./ward-transfer-journey";
import { stepBackReasonLabels } from "./ward-model-vocabulary";
import { GENDER_PLACEMENT_REASONS, GENDER_PLACEMENT_REFUSAL } from "@/components/ward-management/ward-change-reasons";
import { patientHeldBedUnitId, patientInBedOnUnit } from "@/components/ward-management/ward-patient-resolver";
import { type Instant } from "@/components/ward-management/ward-clock";
import { isTentativeDiagnosisBlock } from "@/components/ward-management/ward-diagnosis";
import { isCommunityReferralPurpose } from "@/components/ward-management/ward-model-referral-parts";
import { eligibility, movementWaitsForBed } from "@/components/ward-management/ward-eligibility";
import { sharedReadyLookup } from "@/components/ward-management/ward-shared-ready";
import {
  WARD_FLOW_ROLE_LABELS,
  type WardFlowEvent,
  type WardFlowRole,
} from "@/components/ward-management/ward-flow-events";
import {
  GENDER_MISMATCH_DECLINE_REASON,
  WAITLIST_INSTEAD_OF_DECLINE_REASONS,
} from "@/components/ward-management/ward-legal-clock";
import { LEGACY_DECLINE_REASONS } from "@/components/ward-management/ward-decline-legacy";
import {
  COHORTS,
  COMMUNITY_DECLINE_REASONS,
  DECLINE_REASONS,
  ED_DECLINE_REASONS,
  HOME_REGIONS,
  RECORDED_SEXES,
  REFERRAL_DECLINE_REASONS,
  REFERRAL_DESTINATION_KINDS,
  REFERRAL_GENDERS,
  REFERRAL_HISTORY_LIMITS,
  REFERRAL_PURPOSES,
  REFERRAL_SOURCES,
  SENDING_TEAM_NAME_LIMIT,
  STEP_BACK_REASONS,
  genderReviewNeeded,
  type ClinicalReassessmentEntry,
  type CommunityDeclineReason,
  type DeclineReason,
  type Movement,
  type Notice,
  type Referral,
  type ReferralAcceptOverride,
  type ReferralAddressing,
  type ReferralDeclineReason,
  type ReferralDestinationKind,
  type ReferralHistoryField,
  type WardReferralDestination,
} from "@/components/ward-management/ward-model";
import {
  awaitsCoordinatorPlacement,
  bedPlacementAccepted,
  COMMUNITY_DECLINE_REASON_LABELS,
  COORDINATOR_TO_PLACE_SENDER_REFUSAL,
  COORDINATOR_TO_PLACE_WARD_ANSWER_REFUSAL,
  COORDINATOR_TO_PLACE_WARD_MATCHES_REFUSAL,
  wardsMatchingNeed,
  DECLINE_REASON_LABELS,
  referralSuburbIsAnswered,
  wardTransferNeedsCoordinator,
} from "@/components/ward-management/ward-referrals";
import { scenarioEmergencyDepartments, scenarioSite } from "@/components/ward-management/ward-scenarios";
import { stageCopy } from "@/components/ward-management/ward-stage-copy";
import { noBedAnswerStands } from "@/components/ward-management/ward-waitlist";
import type { ReferralAnswerEventHelpers, WardFlowState } from "./ward-flow-reducer";

/**
 * A ward's answer to a referral: receiving, accepting, declining and withdrawing acceptance.
 * `reduceClinicalEvent`'s cases for these events, moved here unchanged. The reducer passes its
 * helpers in, since this file may not import the reducer at run time.
 */
export type ReferralAnswerEvent = Extract<
  WardFlowEvent,
  {
    type:
      | "ACCEPT_IN_PRINCIPLE"
      | "DECLINE"
      | "RECEIVE_REFERRAL"
      | "ACCEPT_REFERRAL"
      | "HOLD_REFERRAL_BED"
      | "RELEASE_REFERRAL_BED"
      | "DECLINE_REFERRAL"
      | "WITHDRAW_ACCEPTANCE"
      | "WITHDRAW_REFERRAL_ACCEPTANCE";
  }
>;

export function reduceReferralAnswerEvent(
  state: WardFlowState,
  event: ReferralAnswerEvent,
  decision: AuditDecision,
  helpers: ReferralAnswerEventHelpers,
): WardFlowState {
  const {
    STAGE_TRANSITION_BLOCKERS,
    appendNotices,
    bedNumberRefusal,
    eligibilityRefusal,
    findMovement,
    findReferral,
    findUnit,
    heldBedRefusal,
    makeNotice,
    nextFrontDoorReferralId,
    overrideSignOffField,
    referralAcceptanceRefusal,
    referralReferrer,
    reject,
    releasePulledBedAndAdmission,
    replaceMovement,
    replaceReferral,
    unitName,
    wardActingMovementRefusal,
    wardActingUnitRefusal,
    withoutReferralBedHold,
  } = helpers;
  switch (event.type) {
    case "ACCEPT_IN_PRINCIPLE": {
      const actingRefusal = wardActingMovementRefusal(event);
      if (actingRefusal) return reject(state, event, actingRefusal);
      const movement = findMovement(state, event.movementId);
      if (!movement) return reject(state, event, `no movement found for id ${event.movementId}`);
      if (movement.closure) {
        return reject(state, event, `cannot accept a closed movement (${movement.closure.reason})`);
      }
      if (movement.acceptedUnitId) {
        const already = findUnit(state, movement.acceptedUnitId);
        const attemptedUnit = findUnit(state, event.unitId);
        return reject(
          state,
          event,
          `movement ${movement.id} is already accepted at ${already?.name ?? movement.acceptedUnitId}, so ${attemptedUnit?.name ?? event.unitId} cannot accept it as well`,
        );
      }
      if (movement.stage !== "destination_review") {
        return reject(
          state,
          event,
          `cannot accept a movement at its current stage (${stageCopy[movement.stage].label})`,
        );
      }
      if (!movement.referredUnitIds.includes(event.unitId)) {
        return reject(state, event, `${event.unitId} does not hold a live referral for movement ${movement.id}`);
      }
      const acceptedUnit = findUnit(state, event.unitId);
      if (!acceptedUnit) return reject(state, event, `no unit found for id ${event.unitId}`);
      const closedRefusal = closedToAdmissionsRefusal(acceptedUnit);
      if (closedRefusal) return reject(state, event, closedRefusal);

      // T12: `ACCEPT_IN_PRINCIPLE` never writes a gender-placement record (only `REFER_TO_UNITS`
      // does); it refuses when nothing on the movement names this unit. See `GenderPlacement`
      // (`ward-model.ts`).
      if (
        genderReviewNeeded(movement.gender, movement.sex) &&
        !(movement.genderPlacements ?? []).some((record) => record.unitIds.includes(event.unitId))
      ) {
        return reject(state, event, GENDER_PLACEMENT_REFUSAL);
      }

      /**
       * The eligibility gate on the ward's yes to a bed, the closest thing to a placement on the
       * movement path. See `eligibilityRefusal` for the contract.
       */
      // D-328: a yes in principle may come before a bed is ready; a bed named with it is a bed taken.
      const acceptRefusal = eligibilityRefusal(
        event,
        movement,
        acceptedUnit,
        event.now,
        [],
        event.bedNumber === undefined && movementWaitsForBed(movement, acceptedUnit, sharedReadyLookup(state)),
      );
      if (acceptRefusal) return reject(state, event, acceptRefusal);
      // v10 pass 3: the Bed board names a bed as it accepts; a taken or held bed is refused.
      if (event.bedNumber !== undefined) {
        const bedRefusal =
          bedNumberRefusal(state, acceptedUnit, event.bedNumber, undefined) ??
          heldBedRefusal(state, acceptedUnit, event.bedNumber, movement.id) ??
          numberedBedPlacementRefusal(state, acceptedUnit, event.bedNumber, movement.security === "Secure", {
            movementId: movement.id,
          });
        if (bedRefusal) return reject(state, event, bedRefusal);
      }
      // An override is filed only when it is new: a gate genuinely fails for this unit and no
      // override already on the movement covers it (tests/ward-audit.test.ts).
      const overrideApplied =
        event.overrideReason !== undefined &&
        !eligibility(movement, acceptedUnit, event.now).eligible &&
        !movement.overrides.some((override) => override.unitIds.includes(event.unitId));

      const withdrawn = movement.referredUnitIds
        .filter((unitId) => unitId !== event.unitId)
        .map((unitId) => ({
          unitId,
          at: event.now,
          // FD-23: a code, never a sentence. The losing ward must not read the winner's name, and
          // "placed" would assert a transfer that has not happened. The coordinator reads
          // `acceptedUnitId` for the destination.
          reason: "another_unit_accepted" as const,
        }));

      const updated: Movement = {
        ...movement,
        acceptedUnitId: event.unitId,
        heldBedNumber: event.bedNumber,
        waitlistedUnitIds: undefined,
        // OD-3 (2026-09-02): an overridden acceptance is made accountable, never impossible — the
        // reason that bought the gate past is recorded, exactly as REFER_TO_UNITS records its own.
        overrides:
          overrideApplied && event.overrideReason !== undefined
            ? [
                ...movement.overrides,
                {
                  at: event.now,
                  by: WARD_FLOW_ROLE_LABELS[event.role],
                  reason: event.overrideReason,
                  unitIds: [event.unitId],
                  ...overrideSignOffField(event),
                },
              ]
            : movement.overrides,
        // The instant this acceptance happened. See `Movement.acceptedAt`.
        acceptedAt: event.now,
        // D-72: the extra-travel bed hold belongs to this acceptance only. See `Movement.extendedHoldAt`.
        extendedHoldAt: event.extendedHold === true ? event.now : undefined,
        // FE-66: only the coordinator answering for a ward can say the ward rang.
        wardRangAt: event.role === "coordinator" && event.wardRang === true ? event.now : undefined,
        stage: "accepted_awaiting_bed",
        referredUnitIds: [],
        withdrawnReferrals: [...movement.withdrawnReferrals, ...withdrawn],
        referralAnswerHistory: [
          ...(movement.referralAnswerHistory ?? []),
          ...withdrawn.map((referral) => ({ ...referral, answer: "withdrawn" as const })),
        ],
        // A response arrived; what is outstanding is the bed. Richer prose is a ward's own
        // observation.
        blocker: STAGE_TRANSITION_BLOCKERS.accepted,
        // `acceptedAt` and this entry are written together and must agree (see `StageChange`).
        // RELEASE_PULL later adds a second entry without touching `acceptedAt`.
        stageChanges: [
          ...movement.stageChanges,
          { at: event.now, from: movement.stage, to: "accepted_awaiting_bed", by: event.role },
        ],
      };
      const next = replaceMovement(state, movement.id, updated);
      // Addendum §1.3: the referring emergency department is told a ward has said yes in principle.
      decision.outcome = "accepted";
      decision.reasonCode = "none";
      decision.overrideFactRecorded = overrideApplied;
      return appendNotices(next, [
        makeNotice(
          event.now,
          state.notices.length,
          "accepted_in_principle",
          journeySenderNoticeTo(movement, state.admissions),
          { movementId: movement.id, unitId: event.unitId },
          `${acceptedUnit.name} has accepted ${movement.id} in principle.`,
        ),
      ]);
    }

    case "DECLINE": {
      // D-78: a retired ward value ("no_bed") still reads, as the merged reason it maps to.
      const reason: DeclineReason = LEGACY_DECLINE_REASONS[event.reason] ?? event.reason;
      const actingRefusal = wardActingMovementRefusal(event);
      if (actingRefusal) return reject(state, event, actingRefusal);
      const movement = findMovement(state, event.movementId);
      if (!movement) return reject(state, event, `no movement found for id ${event.movementId}`);
      if (movement.closure) {
        return reject(state, event, `cannot decline for a closed movement (${movement.closure.reason})`);
      }
      if (movement.stage !== "destination_review") {
        return reject(
          state,
          event,
          `cannot decline at the movement's current stage (${stageCopy[movement.stage].label})`,
        );
      }
      if (!movement.referredUnitIds.includes(event.unitId)) {
        return reject(state, event, `${event.unitId} does not hold a live referral for movement ${movement.id}`);
      }
      if (reason === GENDER_MISMATCH_DECLINE_REASON) {
        return reject(
          state,
          event,
          `Gender mismatch does not decline a referral; it only filters which bed can be offered`,
        );
      }
      if ((WAITLIST_INSTEAD_OF_DECLINE_REASONS as readonly string[]).includes(reason)) {
        // Item 33 (30 Nov 2026 rulings, MECH-4): a ward's "no bed yet" counts once. A repeat answer
        // while its wait list answer still stands adds no second row, so it cannot read as two.
        if (noBedAnswerStands(movement, event.unitId)) {
          return reject(
            state,
            event,
            `${unitName(state, event.unitId)} has already answered "no bed yet" for this request`,
          );
        }
        // R2-7-14 (Josh, 26 Dec 2026): at the cap the answer is still saved, without a wait list
        // place, and nothing said to the ward counts the others. The cap on places stands (D-122).
        const onLists = movement.waitlistedUnitIds ?? [];
        const listed = onLists.includes(event.unitId);
        const placed = listed || onLists.length < state.configuration.parallelReferralCap;
        const updated: Movement = {
          ...movement,
          ...(placed && !listed ? { waitlistedUnitIds: [...onLists, event.unitId] } : {}),
          declines: [...movement.declines, { unitId: event.unitId, at: event.now, reason }],
          referralAnswerHistory: [
            ...(movement.referralAnswerHistory ?? []),
            { unitId: event.unitId, at: event.now, answer: placed ? "waitlisted" : "no_bed" },
          ],
        };
        const next = replaceMovement(state, movement.id, updated);
        // M35 (Josh, 10 Nov 2026): the answer leaves an audit row, as the other decisions do.
        decision.outcome = "accepted";
        decision.reasonCode = "none";
        return appendNotices(next, [
          makeNotice(
            event.now,
            state.notices.length,
            "referral_waitlisted",
            journeySenderNoticeTo(movement, state.admissions),
            { movementId: movement.id, unitId: event.unitId },
            placed
              ? `${unitName(state, event.unitId)} waitlisted ${movement.id} (no bed yet).`
              : `${unitName(state, event.unitId)} has no bed yet for ${movement.id}. The request stays open.`,
          ),
        ]);
      }
      if (!DECLINE_REASONS.includes(event.reason) && !Object.hasOwn(LEGACY_DECLINE_REASONS, event.reason)) {
        /**
         * Runtime membership, not merely the type: a type-only guarantee passes `vitest run` with
         * no `tsc` involved.
         *
         * `DECLINE_REASONS` is the one list for both decline events since D-78; this check is the
         * movement side of it. The timeline reads `declineReasonLabels[...]` with no fallback, so an
         * off-list value would print "undefined".
         */
        return reject(state, event, `DECLINE reason must be chosen from DECLINE_REASONS`);
      }
      const remainingReferredUnitIds = movement.referredUnitIds.filter((unitId) => unitId !== event.unitId);
      const updated: Movement = {
        ...movement,
        referredUnitIds: remainingReferredUnitIds,
        declines: [...movement.declines, { unitId: event.unitId, at: event.now, reason }],
        stage: "destination_review",
        referralAnswerHistory: [
          ...(movement.referralAnswerHistory ?? []),
          { unitId: event.unitId, at: event.now, answer: "declined" },
        ],
        // Ruling 4: a decline leaves the stage unchanged and is labelled a Decline, never a
        // step-back. This entry exists for the floor that every stage-assigning case appends
        // exactly one entry.
        stageChanges: [
          ...movement.stageChanges,
          {
            at: event.now,
            from: movement.stage,
            to: "destination_review",
            by: event.role,
            reason,
            unitId: event.unitId,
          },
        ],
        // "Awaiting destination response" is only true while a live request stands; declining the
        // last one switches to `wardRequestWithdrawn`, as `WITHDRAW_WARD_REQUEST` does.
        blocker:
          remainingReferredUnitIds.length === 0 && !movement.acceptedUnitId
            ? STAGE_TRANSITION_BLOCKERS.wardRequestWithdrawn
            : movement.blocker,
      };
      const next = replaceMovement(state, movement.id, updated);
      decision.outcome = "accepted";
      decision.reasonCode = "none";
      // Addendum §1.3: the referring emergency department is told this unit said no. Shares
      // `NoticeKind` "referral_declined" with `DECLINE_REFERRAL`.
      return appendNotices(next, [
        makeNotice(
          event.now,
          state.notices.length,
          "referral_declined",
          journeySenderNoticeTo(movement, state.admissions),
          { movementId: movement.id, unitId: event.unitId },
          `${unitName(state, event.unitId)} declined ${movement.id} (${reason.replace(/_/g, " ")}).`,
        ),
      ]);
    }

    case "RECEIVE_REFERRAL": {
      // MECH-7 (4 Dec 2026): a referral sent twice is refused in staff words, so it is not retyped as new.
      if (
        event.submissionId !== undefined &&
        typeof event.submissionId === "string" &&
        state.referrals.some((referral) => referral.submissionId === event.submissionId)
      ) {
        return reject(state, event, "This referral was already sent. Check the Referrals board.");
      }
      if (
        event.submissionId !== undefined &&
        (typeof event.submissionId !== "string" ||
          !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(event.submissionId))
      ) {
        return reject(state, event, "RECEIVE_REFERRAL submission id must be a unique opaque UUID");
      }
      if (event.atsCategory !== undefined && ![1, 2, 3, 4, 5].includes(event.atsCategory))
        return reject(state, event, "RECEIVE_REFERRAL ATS category must be a recorded integer from 1 to 5.");
      // Spec failure behaviour: "a referral missing a required field, or carrying an unknown source
      // … → refused with a visible `Rejection`. Never silently queued, never defaulted." Every
      // check below is a membership check or a resolution against the real site list, and each
      // names what was wrong.
      if (!COHORTS.includes(event.ageBand)) {
        return reject(state, event, `RECEIVE_REFERRAL ageBand must be chosen from COHORTS`);
      }
      // `sex` is membership-checked on the ward arm (review finding M1): an off-list value would
      // otherwise match almost nothing with plausible-looking reasons.
      //
      // FD-21: one act, several destinations, up to the cap. Each refusal names a different way the
      // list can be wrong.
      if (event.destinations.length === 0) {
        return reject(state, event, `RECEIVE_REFERRAL needs at least one destination`);
      }
      if (event.destinations.length > state.configuration.parallelReferralCap) {
        return reject(
          state,
          event,
          `RECEIVE_REFERRAL may address at most ${state.configuration.parallelReferralCap} destinations, not ${event.destinations.length}`,
        );
      }
      const kinds = event.destinations.map((destination) => destination.kind);
      const recipientKeys = event.destinations.map((destination) =>
        destination.kind === "psychiatric_ward" && destination.unitId
          ? `${destination.kind}:${destination.unitId}`
          : destination.kind,
      );
      const broadWard = event.destinations.some(
        (destination) => destination.kind === "psychiatric_ward" && !destination.unitId,
      );
      if (
        new Set(recipientKeys).size !== recipientKeys.length ||
        (broadWard && kinds.filter((kind) => kind === "psychiatric_ward").length > 1)
      ) {
        // Asking one kind twice is refused rather than de-duplicated, so the cap counts what the
        // referrer chose.
        return reject(state, event, `RECEIVE_REFERRAL cannot address the same destination kind twice`);
      }
      if (kinds.some((kind) => !REFERRAL_DESTINATION_KINDS.includes(kind))) {
        return reject(state, event, `RECEIVE_REFERRAL destination kind must be chosen from REFERRAL_DESTINATION_KINDS`);
      }
      /**
       * The ED arm's `edId` resolves against the real network, as `originSiteCode` does:
       * non-emptiness is not the check, since `"not-a-department"` survives every truthiness test
       * and would queue a real person at a hospital that does not exist. Every path goes through
       * here, so this is the last line, not a screen guard.
       */
      const edDestination = event.destinations.find((destination) => destination.kind === "emergency_department");
      if (edDestination?.kind === "emergency_department") {
        if (!scenarioEmergencyDepartments(state.scenario).some((department) => department.id === edDestination.edId)) {
          return reject(state, event, `RECEIVE_REFERRAL edId must resolve to a real emergency department`);
        }
        if (!REFERRAL_PURPOSES.includes(edDestination.purpose)) {
          return reject(state, event, `RECEIVE_REFERRAL purpose must be chosen from REFERRAL_PURPOSES`);
        }
      }
      // D-74: a community arm's purpose, when sent, is one of the two listed. Absent reads as
      // follow-up, as on arms saved before D-74.
      if (
        event.destinations.some(
          (destination) =>
            destination.kind === "community_team" &&
            destination.purpose !== undefined &&
            !isCommunityReferralPurpose(destination.purpose),
        )
      ) {
        return reject(state, event, "RECEIVE_REFERRAL community purpose is not listed");
      }
      for (const wardDestination of event.destinations) {
        if (wardDestination.kind !== "psychiatric_ward") continue;
        const namedWard = wardDestination.unitId === undefined ? undefined : findUnit(state, wardDestination.unitId);
        if (wardDestination.unitId !== undefined && !namedWard) {
          return reject(state, event, "RECEIVE_REFERRAL unitId must resolve to a real ward");
        }
        const closedRefusal = namedWard ? closedToAdmissionsRefusal(namedWard) : null;
        if (closedRefusal) return reject(state, event, closedRefusal);
        if (!RECORDED_SEXES.includes(wardDestination.sex))
          return reject(state, event, "RECEIVE_REFERRAL sex must be chosen from RECORDED_SEXES");
        if (wardDestination.gender !== undefined && !REFERRAL_GENDERS.includes(wardDestination.gender))
          return reject(state, event, "RECEIVE_REFERRAL gender must be chosen from REFERRAL_GENDERS");
        if (
          [
            wardDestination.secureBedNeeded,
            wardDestination.involuntaryBedNeeded,
            // Legacy broad referrals omitted acuity; named recipients must answer explicitly.
            wardDestination.highAcuityNursingNeeded ?? (wardDestination.unitId === undefined ? false : undefined),
          ].some((value) => typeof value !== "boolean")
        )
          return reject(state, event, "RECEIVE_REFERRAL bed criteria must be answered");
        const coordinatorRefusal = coordinatorToPlaceRefusal(state, event, wardDestination);
        if (coordinatorRefusal) return reject(state, event, coordinatorRefusal);
      }
      if (event.intake !== undefined) {
        const error = referralIntakeError(event.intake) ?? referrerPhoneError(event.intake.referrer.phone);
        if (error) return reject(state, event, `RECEIVE_REFERRAL: ${error}`);
        // A9-06: only a referral to community teams alone may go without the charts.
        if (event.intake.chartsNotNeeded && kinds.some((kind) => kind !== "community_team")) {
          return reject(
            state,
            event,
            "RECEIVE_REFERRAL: Attach the medication and observation charts, or mark them to follow.",
          );
        }
        // Finding 40 (Josh, 27 Oct 2026): "Catchment not known" is for a ward or ED referral only.
        if (event.intake.catchment.notKnown && kinds.includes("community_team")) {
          return reject(
            state,
            event,
            "RECEIVE_REFERRAL: A community team referral needs the patient's catchment team.",
          );
        }
      }
      if (!REFERRAL_SOURCES.includes(event.source)) {
        return reject(state, event, `RECEIVE_REFERRAL source must be chosen from REFERRAL_SOURCES`);
      }
      // R9 (owner item 23): "only `ed_medical` is raised as `ed`, and `ed` with any other source is
      // refused. Everything else, including GP, stays `community`." Role `community` with source
      // `ed_medical` stays open (`tests/ward-ed-to-community-referral.test.ts`). Checked before the
      // `originUnitId` check so the pairing is reported first.
      if (event.role === "ed" && event.source !== "ed_medical") {
        return reject(
          state,
          event,
          `RECEIVE_REFERRAL raised as role ed must carry source ed_medical, not ${event.source}`,
        );
      }
      // Role access plan (15 Oct 2026): a ward raises a referral in its own name only as the
      // sending ward. Any other source would file it under someone else.
      if (event.role === "ward" && event.source !== "psychiatric_ward") {
        return reject(
          state,
          event,
          `RECEIVE_REFERRAL raised as role ward must carry source psychiatric_ward, not ${event.source}`,
        );
      }
      if (event.source === "psychiatric_ward") {
        if (!event.originUnitId || !findUnit(state, event.originUnitId)) {
          return reject(
            state,
            event,
            `RECEIVE_REFERRAL source psychiatric_ward must name a real originUnitId (the sending ward)`,
          );
        }
      }
      // A ward names itself with `actingUnitId`, and may only send from that ward, as it answers
      // only its own movements (`wardActingUnitError`). Otherwise ward A could file a referral as B.
      if (event.role === "ward" && event.actingUnitId !== event.originUnitId) {
        return reject(
          state,
          event,
          `RECEIVE_REFERRAL raised as role ward must send from its own ward: acting as ${event.actingUnitId ?? "no named ward"}, origin ${event.originUnitId}`,
        );
      }
      // R2-24-12 (Josh, 26 Dec 2026): a person in a bed is sent to another ward only by the ward they
      // are on. The acting ward is checked against the desk's own wards on the server, so a desk that
      // does not hold the person's ward is refused here too.
      if (
        event.role === "ward" &&
        event.patientId !== undefined &&
        event.originUnitId !== undefined &&
        event.destinations.some((destination) => destination.kind === "psychiatric_ward") &&
        !patientInBedOnUnit(state.admissions, event.patientId, event.originUnitId) &&
        patientHeldBedUnitId(state.admissions, event.patientId) !== undefined
      ) {
        return reject(
          state,
          event,
          "This person already has a bed, or a pulled bed, on another ward. Only the ward they are on can send them to a ward",
        );
      }
      // `homeRegion` is a region from a fixed list, never an address or free text; see
      // `HOME_REGIONS`.
      // FORM-REF (Josh, 5 Nov 2026): a region not recorded is absent and warns on the form.
      if (event.homeRegion !== undefined && !HOME_REGIONS.includes(event.homeRegion)) {
        return reject(state, event, `RECEIVE_REFERRAL homeRegion must be chosen from HOME_REGIONS`);
      }
      // The suburb is resolved against the real catchment table, never merely checked for
      // non-emptiness: a street address must not reach the one field whose defence is that it is
      // coarser (`PD-3`).
      if (!referralSuburbIsAnswered(event.suburb)) {
        return reject(
          state,
          event,
          `RECEIVE_REFERRAL suburb must name a suburb the catchment source knows, or state that it is not known`,
        );
      }
      if (event.urgency !== 1 && event.urgency !== 2 && event.urgency !== 3) {
        return reject(state, event, `RECEIVE_REFERRAL urgency must be 1, 2 or 3`);
      }
      // A synthetic site code, never an address — resolved against the real network rather than
      // merely checked for non-emptiness, so "12 Wellington St, Perth" cannot pass as a code.
      // FORM-REF (Josh, 5 Nov 2026): the location of referral warns, never blocks, so it may be
      // absent. A ward always sends from its own site; a code that is given must still be real.
      if (event.originSiteCode === undefined && event.source === "psychiatric_ward") {
        return reject(state, event, `RECEIVE_REFERRAL from a ward must carry the ward's site`);
      }
      const originSite =
        event.originSiteCode === undefined ? undefined : scenarioSite(state.scenario, event.originSiteCode);
      if (event.originSiteCode !== undefined && !originSite) {
        return reject(state, event, `RECEIVE_REFERRAL originSiteCode must resolve to a real site`);
      }
      /**
       * A referral from ED medical staff must come from a hospital that has an ED. Each field was
       * valid alone; only their combination is impossible, and no screen could catch it. Reads the
       * site's own record in `wardSites`, never a hand-written list of codes
       * (`docs/history/ward-flow-changeable-data-rule.md`).
       */
      if (event.source === "ed_medical" && originSite && !originSite.emergencyDepartment) {
        return reject(
          state,
          event,
          `RECEIVE_REFERRAL source ed_medical requires an origin site with an emergency department`,
        );
      }
      // A future triage instant is refused: `referralClocks` clamps at zero, so it would render as
      // a plausible "0m".
      if (event.triagedAt !== undefined && event.triagedAt > event.now) {
        return reject(state, event, `RECEIVE_REFERRAL triagedAt cannot be later than the referral itself`);
      }
      // FE-14: a typed arrival is the ED's own fact about someone it already has.
      if (event.inDepartmentAt !== undefined) {
        const ownEd =
          event.source === "ed_medical" &&
          edDestination?.kind === "emergency_department" &&
          edDestination.edId === originSite?.emergencyDepartment?.id;
        if (!ownEd)
          return reject(state, event, "Only this person's own emergency department adds them as already here");
        if (finiteInstant(event.inDepartmentAt) === null || event.inDepartmentAt > event.now)
          return reject(state, event, ED_ARRIVAL_FUTURE_REFUSAL);
      }
      /**
       * Three states: absent (a referral raised with nobody on file, legitimate), present and real,
       * and present but naming nobody, which is refused. Same shape as `RAISE_REFERRAL`'s
       * `referralId` lookup. Do not drop the presence check, or every referral with no person on
       * file would be refused.
       */
      if (event.patientId !== undefined && !state.patients.some((patient) => patient.id === event.patientId)) {
        return reject(
          state,
          event,
          `RECEIVE_REFERRAL patientId must name a patient this system already holds, and ${event.patientId} names none`,
        );
      }
      /**
       * The written history, the only field here that cannot be membership-checked. Only two things
       * are enforced: it is a string, and it does not exceed `REFERRAL_HISTORY_LIMITS`.
       *
       * A blank story is a complete answer (owner ruling: one story box, optional). An over-length
       * value is refused, never truncated: truncation silently drops the end of a risk note.
       * Nothing else is inspected; reading meaning out of this field would be clinical decision
       * support (see `Referral.history`).
       *
       * The shape check comes first: a thrown TypeError on an omitted field presents as a button
       * that did nothing, while a refusal is a `Rejection` a clinician can read.
       */
      for (const field of Object.keys(REFERRAL_HISTORY_LIMITS) as ReferralHistoryField[]) {
        if (typeof event[field] !== "string") {
          return reject(state, event, `RECEIVE_REFERRAL ${field} must be text, even when it is empty text`);
        }
      }
      for (const [field, limit] of Object.entries(REFERRAL_HISTORY_LIMITS) as [ReferralHistoryField, number][]) {
        if (event[field].length > limit) {
          return reject(
            state,
            event,
            `RECEIVE_REFERRAL ${field} is ${event[field].length} characters and the limit is ${limit} — it is refused rather than shortened`,
          );
        }
      }
      /**
       * The sending team's name. A blank-but-present value is refused rather than normalised to
       * `undefined`, and an over-length value is refused rather than shortened: a truncated name is
       * a different team's name.
       */
      if (event.sendingTeamName !== undefined) {
        if (event.sendingTeamName.trim() === "") {
          return reject(
            state,
            event,
            "RECEIVE_REFERRAL sendingTeamName is present but blank — omit the field to record no " +
              "sending team, rather than sending an empty one",
          );
        }
        if (event.sendingTeamName.length > SENDING_TEAM_NAME_LIMIT) {
          return reject(
            state,
            event,
            `RECEIVE_REFERRAL sendingTeamName is ${event.sendingTeamName.length} characters and the ` +
              `limit is ${SENDING_TEAM_NAME_LIMIT} — it is refused rather than shortened, because a ` +
              `truncated team name is a different team's name`,
          );
        }
      }
      // T15 (item 12): membership-checked when supplied; absent means nobody has recorded one.
      if (event.tentativeDiagnosis !== undefined && !isTentativeDiagnosisBlock(event.tentativeDiagnosis)) {
        return reject(
          state,
          event,
          `RECEIVE_REFERRAL tentativeDiagnosis must be chosen from TENTATIVE_DIAGNOSIS_BLOCKS`,
        );
      }
      // Feature 26: optional, never a gate. Only an ED, community or coordinator bed request may
      // carry it, and only as listed options with listed outcomes.
      if (event.alternativesConsidered !== undefined) {
        const alternativesError = alternativesConsideredError(event.alternativesConsidered);
        if (alternativesError) return reject(state, event, `RECEIVE_REFERRAL ${alternativesError}`);
        if (event.role === "ward")
          return reject(state, event, "RECEIVE_REFERRAL alternatives to admission are recorded by ED or community");
        if (!event.destinations.some((destination) => destination.kind === "psychiatric_ward"))
          return reject(state, event, "RECEIVE_REFERRAL alternatives to admission belong to a ward bed request");
      }
      if (event.intake !== undefined && event.intake.riskFlags.length === 0 && event.intake.noKnownRisks !== true) {
        return reject(state, event, `RECEIVE_REFERRAL: ${RISK_ANSWER_REFUSED}`);
      }
      const sequence = state.frontDoorReferralSequence + 1;
      const created: Referral = {
        id: nextFrontDoorReferralId(sequence),
        ...(event.intake === undefined ? {} : { intake: event.intake }),
        ...(event.submissionId === undefined ? {} : { submissionId: event.submissionId }),
        // Copied through, never defaulted: `undefined` means no person on file, and inventing an id
        // is how a referral points at the wrong human being.
        patientId: event.patientId,
        ageBand: event.ageBand,
        // Every destination starts queued: the referrer chose them, nobody has answered yet.
        // Each addressing records its own referral moment (the silence reminder reads it per ward).
        destinations: event.destinations.map((destination) => ({
          destination,
          state: "queued" as const,
          referredAt: event.now,
        })),
        homeRegion: event.homeRegion,
        suburb: event.suburb,
        source: event.source,
        originUnitId: event.source === "psychiatric_ward" ? event.originUnitId : undefined,
        // Copied through, never defaulted: `undefined` means no sending team was recorded, which
        // is a real answer for a crisis service or ambulance referral and not a gap to be filled.
        sendingTeamName: event.sendingTeamName,
        raisedAt: event.now,
        // Absent for a community expect, which is a real state and not a missing value.
        triagedAt: event.triagedAt,
        ...(event.inDepartmentAt === undefined ? {} : { inDepartmentAt: event.inDepartmentAt }),
        urgency: event.urgency,
        ...(event.atsCategory === undefined ? {} : { atsCategory: event.atsCategory }),
        originSiteCode: event.originSiteCode,
        transportNeeded: event.transportNeeded,
        // Byte for byte, untrimmed: the blank check trims only to decide; what the referrer wrote
        // is kept as written.
        history: event.history,
        // T15 (item 12): absent means nobody has recorded one — never defaulted, never derived
        // from anything else on the referral.
        tentativeDiagnosis: event.tentativeDiagnosis,
        ...(event.alternativesConsidered === undefined
          ? {}
          : {
              // Stored in the fixed listed order whatever order it arrived in, never a ranking.
              alternativesConsidered: event.alternativesConsidered
                .map(({ option, outcome }) => ({ option, outcome }))
                .sort((a, b) => alternativeListPosition(a.option) - alternativeListPosition(b.option)),
            }),
      };
      return { ...state, referrals: [...state.referrals, created], frontDoorReferralSequence: sequence };
    }

    case "HOLD_REFERRAL_BED": {
      const referral = findReferral(state, event.referralId);
      if (!referral) return reject(state, event, "No referral found to pull a bed for");
      if (event.role === "ward" && event.actingUnitId !== event.unitId)
        return reject(state, event, "A ward may only pull its own beds");
      const arm = referral.destinations.find(
        (candidate) =>
          candidate.destination.kind === "psychiatric_ward" &&
          candidate.state === "accepted" &&
          (candidate.acceptedUnitId ?? candidate.destination.unitId) === event.unitId,
      );
      if (!arm || arm.destination.kind !== "psychiatric_ward" || arm.withdrawnAt !== undefined)
        return reject(state, event, "This ward needs a current accepted referral before pulling a bed");
      if (
        state.movements.some(
          (m) =>
            m.referralId === referral.id &&
            // PJ-02: a transfer whose bed pull was released waits on its referral again.
            !(m.closure?.outcome === "did_not_proceed" && isWardTransferJourney(m, state.referrals)),
        ) ||
        state.admissions.some(
          (a) =>
            a.referralId === referral.id && (a.state === "pulled" || a.state === "occupied" || a.state === "departed"),
        )
      )
        return reject(state, event, "This referral already has a bed journey or current stay; use that record");
      const unit = findUnit(state, event.unitId);
      if (!unit) return reject(state, event, "No accepting ward found");
      const closedRefusal = closedToAdmissionsRefusal(unit);
      if (closedRefusal) return reject(state, event, closedRefusal);
      const refusal =
        bedNumberRefusal(state, unit, event.bedNumber, undefined) ??
        heldBedRefusal(state, unit, event.bedNumber, undefined, referral.id) ??
        numberedBedPlacementRefusal(state, unit, event.bedNumber, arm.destination.secureBedNeeded === true, {
          referralId: referral.id,
        });
      if (refusal) return reject(state, event, refusal);
      // Recheck current suitability using only the override already recorded at acceptance.
      const suitability = referralAcceptanceRefusal(
        {
          type: "ACCEPT_REFERRAL",
          role: event.role,
          now: event.now,
          referralId: referral.id,
          destinationKind: "psychiatric_ward",
          unitId: unit.id,
          overrideReason: arm.acceptOverrideReason,
        },
        referral,
        arm.destination,
        unit,
        event.now,
        state,
      );
      if (suitability.refusal) return reject(state, event, suitability.refusal);
      let held = replaceReferral(state, referral.id, {
        ...referral,
        destinations: referral.destinations.map((candidate) =>
          candidate === arm ? { ...arm, heldBedNumber: event.bedNumber } : candidate,
        ),
      });
      // PJ-02: a ward's transfer gets its journey with the bed, so transport, leaving and check in follow.
      const stay = transferSendingStay(state, referral);
      if (stay) {
        const started = startTransferJourney(held, { referral, arm, stay, unit, event }, helpers);
        if (typeof started === "string") return reject(state, event, started);
        held = started;
      }
      decision.outcome = "accepted";
      decision.reasonCode = "none";
      return held;
    }

    case "RELEASE_REFERRAL_BED": {
      // M11 (D-210 (Josh, 14 Nov 2026)): the bed goes back; the acceptance stands.
      const referral = findReferral(state, event.referralId);
      if (!referral) return reject(state, event, "No referral found to release a bed for");
      if (event.role === "ward" && event.actingUnitId !== event.unitId)
        return reject(state, event, "A ward may only release its own beds");
      if (state.movements.some((movement) => movement.referralId === referral.id && movement.closure === undefined))
        return reject(state, event, "This referral has a bed journey; release the bed on that journey");
      const arm = referral.destinations.find(
        (candidate) =>
          candidate.destination.kind === "psychiatric_ward" &&
          candidate.state === "accepted" &&
          candidate.heldBedNumber !== undefined &&
          (candidate.acceptedUnitId ?? candidate.destination.unitId) === event.unitId,
      );
      if (!arm) return reject(state, event, "No bed is held at this ward for this referral");
      decision.outcome = "accepted";
      decision.reasonCode = "none";
      const { heldBedNumber: _released, ...released } = arm;
      void _released;
      return replaceReferral(state, referral.id, {
        ...referral,
        destinations: referral.destinations.map((candidate) => (candidate === arm ? released : candidate)),
      });
    }

    case "ACCEPT_REFERRAL": {
      const referral = findReferral(state, event.referralId);
      if (!referral) return reject(state, event, `no referral found for id ${event.referralId}`);
      /**
       * The role must match the destination it is answering (the narrowing half of `FD-3`). `ed`
       * may answer a referral addressed to it, so no ED decision is ever recorded under a false
       * `decidedBy`, but a role answers its own kind and nothing else. The coordinator is exempt
       * (`CO-D2`): it sees the whole picture.
       *
       * A total record over `WardFlowRole`, never `Partial`, so a new role without an entry is a
       * compile error rather than a silent bypass. `officer` and `demo` are `"any"` only because
       * `EVENT_ROLE` stops them reaching this line; widening `EVENT_ROLE` is a separate decision.
       */
      const answerableBy: Record<WardFlowRole, ReferralDestinationKind | "any"> = {
        ward: "psychiatric_ward",
        ed: "emergency_department",
        coordinator: "any",
        officer: "any",
        demo: "any",
        /**
         * `community_team`, not `"any"` (owner ruling): `EVENT_ROLE.DECLINE_REFERRAL` permits
         * `community`, and `"any"` would let a community team decline a ward's bed. Set in both the
         * accept and decline handlers so a future widening is already correct.
         */
        community: "community_team",
        bed_manager: "any",
        executive: "any",
      };
      const ownKind = answerableBy[event.role];
      if (ownKind !== "any" && ownKind !== event.destinationKind) {
        return reject(
          state,
          event,
          `${event.type} was raised by role ${event.role}, which may only answer ${ownKind.replace(/_/g, " ")} destinations, not ${event.destinationKind.replace(/_/g, " ")}`,
        );
      }
      if (
        event.role === "ward" &&
        event.destinationKind === "psychiatric_ward" &&
        event.unitId !== undefined &&
        wardTransferNeedsCoordinator(referral, event.unitId, state.units)
      ) {
        return reject(
          state,
          event,
          `D-30: a transfer from a ward at another hospital is accepted by the central bed coordinator, not the receiving ward`,
        );
      }
      const eligibleAddressings = referral.destinations.filter(
        (candidate) => candidate.destination.kind === event.destinationKind,
      );
      const addressing = eligibleAddressings.find(
        (candidate) =>
          candidate.destination.kind !== "psychiatric_ward" ||
          candidate.destination.unitId === undefined ||
          candidate.destination.unitId === event.unitId,
      );
      if (
        event.destinationKind === "psychiatric_ward" &&
        eligibleAddressings.length > 1 &&
        event.unitId === undefined
      ) {
        return reject(state, event, "Name the ward that is answering this referral.");
      }
      if (!addressing) {
        return reject(
          state,
          event,
          `referral ${referral.id} was not addressed to ${event.destinationKind.replace(/_/g, " ")}`,
        );
      }
      const coordinatorArmRefusal = wardAnswerOnCoordinatorArmRefusal(event.role, addressing);
      if (coordinatorArmRefusal) return reject(state, event, coordinatorArmRefusal);
      const actingRefusal = wardActingUnitRefusal(event, addressing);
      if (actingRefusal) return reject(state, event, actingRefusal);
      // FD-22: the first acceptance ends the placement; a second is refused rather than recorded,
      // so two places never believe they have taken the same person.
      //
      // RB5 (item 16): not for a community arm, which never competes for the placement and stays
      // answerable after a ward or ED says yes.
      const hasClinicalReassessment =
        event.reassessment === true ||
        event.clinicalUpdate === true ||
        event.clearanceUpdated === true ||
        (typeof event.reassessmentNote === "string" && event.reassessmentNote.trim().length > 0);
      const reassessmentEntry: ClinicalReassessmentEntry | undefined = hasClinicalReassessment
        ? {
            at: event.now,
            by: event.role,
            ...(typeof event.reassessmentNote === "string" && event.reassessmentNote.trim().length > 0
              ? { note: event.reassessmentNote.trim() }
              : {}),
            ...(event.clinicalUpdate !== undefined ? { clinicalUpdate: event.clinicalUpdate } : {}),
            ...(event.clearanceUpdated !== undefined ? { clearanceUpdated: event.clearanceUpdated } : {}),
          }
        : undefined;
      // M14(b) (D-210 (Josh, 14 Nov 2026)): a community team's yes does not block a ward's answer.
      if (
        event.destinationKind !== "community_team" &&
        bedPlacementAccepted(referral) &&
        !(hasClinicalReassessment && addressing.state === "accepted")
      ) {
        return reject(state, event, `referral ${referral.id} has already been accepted elsewhere`);
      }
      // Per-destination, not per-referral: another destination having declined leaves this one
      // free to answer (FD-24). Only THIS destination being already decided is a refusal, unless
      // a clinical reassessment or updated clearance is being recorded. Turning a decline into an
      // acceptance needs the explicit reassessment flag: a note or update alone never reverses it.
      if (
        addressing.state !== "queued" &&
        !(
          (hasClinicalReassessment && addressing.state === "accepted") ||
          (event.reassessment === true && addressing.state === "declined")
        )
      ) {
        return reject(
          state,
          event,
          `${event.destinationKind.replace(/_/g, " ")} has already answered referral ${referral.id} (${addressing.state})`,
        );
      }
      /**
       * `RECORD_REFERRER_WITHDRAWAL` stamps `withdrawnAt`, never `state` (O-17.11), so the guard
       * above cannot see a withdrawal. A separate guard, because they are two different facts.
       */
      if (addressing.withdrawnAt !== undefined) {
        return reject(
          state,
          event,
          `referral ${referral.id} was withdrawn by its referrer, so ${event.destinationKind.replace(/_/g, " ")} cannot accept it`,
        );
      }

      // History starts at the first recorded reassessment; an older loose note is never given an
      // invented author or time.
      const appendReassessment = (
        existing: ReadonlyArray<ClinicalReassessmentEntry> | undefined,
      ): ReadonlyArray<ClinicalReassessmentEntry> | undefined =>
        reassessmentEntry === undefined ? existing : [...(existing ?? []), reassessmentEntry];
      const nextAddressingReassessmentHistory = appendReassessment(addressing.reassessmentHistory);
      const nextReferralHistory = appendReassessment(referral.reassessmentHistory);
      const latestNotePatch =
        reassessmentEntry?.note !== undefined
          ? { reassessmentNote: reassessmentEntry.note }
          : addressing.reassessmentNote !== undefined
            ? { reassessmentNote: addressing.reassessmentNote }
            : {};
      const historyPatch =
        nextAddressingReassessmentHistory === undefined
          ? {}
          : { reassessmentHistory: nextAddressingReassessmentHistory };

      if (hasClinicalReassessment && addressing.state === "accepted" && reassessmentEntry !== undefined) {
        const updatedAddressing: ReferralAddressing = { ...addressing, ...historyPatch, ...latestNotePatch };
        const updatedDestinations = referral.destinations.map((c) => (c === addressing ? updatedAddressing : c));
        let nextState = replaceReferral(state, referral.id, {
          ...referral,
          destinations: updatedDestinations,
          ...(nextReferralHistory === undefined ? {} : { reassessmentHistory: nextReferralHistory }),
          ...(reassessmentEntry.note !== undefined ? { reassessmentNote: reassessmentEntry.note } : {}),
        });
        // Only the ED answer that raised the journey belongs in its history. A community answer on
        // the same referral is a separate destination and stays on the referral alone.
        const reassessedEdId =
          addressing.destination.kind === "emergency_department" ? addressing.destination.edId : null;
        const linkedMovement =
          reassessedEdId === null
            ? undefined
            : nextState.movements.find(
                (m) => m.referralId === referral.id && m.originEdId === reassessedEdId && !m.closure,
              );
        if (linkedMovement) {
          nextState = replaceMovement(nextState, linkedMovement.id, {
            ...linkedMovement,
            reassessmentHistory: [...(linkedMovement.reassessmentHistory ?? []), reassessmentEntry],
          });
        }
        decision.outcome = "accepted";
        decision.reasonCode = "none";
        return nextState;
      }

      let accepted: ReferralAddressing;
      let acceptOverride: ReferralAcceptOverride | undefined;
      // T12 (item 9): set only inside the ward branch below, when this acceptance is the FIRST
      // thing to clear a `Non-binary` referral for this specific unit.
      let genderPlacementAddition:
        | {
            at: Instant;
            by: WardFlowRole;
            unitIds: string[];
            reason: (typeof GENDER_PLACEMENT_REASONS)[number];
            wardChecked: true;
          }
        | undefined;
      if (addressing.destination.kind === "psychiatric_ward") {
        /**
         * P2-6 (Ward Lead audit): a ward must not accept this referral into a bed while a movement
         * raised from its ED arm is still under way for the same patient. `isOpen` is inlined to
         * avoid a circular import, as in `RAISE_REFERRAL`.
         */
        const openLinkedMovement = state.movements.find(
          (movement) => movement.referralId === referral.id && !movement.closure && movement.stage !== "arrived",
        );
        if (openLinkedMovement) {
          return reject(
            state,
            event,
            `referral ${referral.id} already has an open movement (${openLinkedMovement.id}); it cannot also be accepted into a ward while that movement is open`,
          );
        }
        // Only a ward acceptance names a unit, and only a ward acceptance runs the bed gates.
        if (!event.unitId) {
          return reject(state, event, `ACCEPT_REFERRAL into a psychiatric ward must name a unit`);
        }
        const unit = findUnit(state, event.unitId);
        if (!unit) return reject(state, event, `no unit found for id ${event.unitId}`);
        const closedRefusal = closedToAdmissionsRefusal(unit);
        if (closedRefusal) return reject(state, event, closedRefusal);
        if (event.bedNumber !== undefined) {
          const bedRefusal = bedNumberRefusal(state, unit, event.bedNumber, undefined);
          if (bedRefusal) return reject(state, event, bedRefusal);
        }
        /**
         * T12 (owner answer 9): the front door's half of the `REFER_TO_UNITS` rule (see
         * `GenderPlacement` in `ward-model.ts`). Checked before the eligibility gate and refuses
         * the whole acceptance.
         */
        if (
          genderReviewNeeded(addressing.destination.gender, addressing.destination.sex) &&
          !(referral.genderPlacements ?? []).some((record) => record.unitIds.includes(unit.id))
        ) {
          if (event.role !== "coordinator") {
            return reject(state, event, GENDER_PLACEMENT_REFUSAL);
          }
          if (event.genderPlacementReason === undefined || event.genderPlacementChecked !== true) {
            return reject(state, event, GENDER_PLACEMENT_REFUSAL);
          }
          if (!GENDER_PLACEMENT_REASONS.includes(event.genderPlacementReason)) {
            return reject(
              state,
              event,
              `ACCEPT_REFERRAL genderPlacementReason must be chosen from GENDER_PLACEMENT_REASONS`,
            );
          }
          genderPlacementAddition = {
            at: event.now,
            by: event.role,
            unitIds: [unit.id],
            reason: event.genderPlacementReason,
            // Same discipline as `REFER_TO_UNITS`'s own write above: the tick is validated `true`
            // two lines up, and `wardChecked` stores it on the record rather than the reason text.
            wardChecked: true,
          };
        }
        // The rejection names the failing gate, reusing `referralEligibility`'s per-gate detail so
        // it reads the same as the match view.
        //
        // Owner reversal, item 2: the `gender_designation` gate must see this event's pending
        // gender-placement write, so both can be cleared in one acceptance. Only this local
        // eligibility read is widened; `referral` is committed unchanged.
        const referralForEligibility: Referral =
          genderPlacementAddition === undefined
            ? referral
            : { ...referral, genderPlacements: [...(referral.genderPlacements ?? []), genderPlacementAddition] };
        if (event.bedNumber !== undefined) {
          const bedRefusal =
            bedNumberRefusal(state, unit, event.bedNumber, undefined) ??
            heldBedRefusal(state, unit, event.bedNumber, undefined, referral.id) ??
            numberedBedPlacementRefusal(state, unit, event.bedNumber, addressing.destination.secureBedNeeded === true, {
              referralId: referral.id,
            });
          if (bedRefusal) return reject(state, event, bedRefusal);
        }
        // D-328: a ward can say yes before a bed is ready. A bed given with the yes (`bedNumber`)
        // is a bed taken now, so then every check stands as before.
        const acceptRefusal = referralAcceptanceRefusal(
          event,
          referralForEligibility,
          addressing.destination,
          unit,
          event.now,
          state,
          event.bedNumber === undefined ? "accept" : "bed",
        );
        if (acceptRefusal.refusal) return reject(state, event, acceptRefusal.refusal);
        decision.overrideFactRecorded = acceptRefusal.overrideApplied;
        // R2-15-06: kept on the referral with the check it went past, so an Undo cannot erase it.
        if (acceptRefusal.overrideApplied && event.overrideReason !== undefined && acceptRefusal.gate !== undefined)
          acceptOverride = {
            at: event.now,
            by: WARD_FLOW_ROLE_LABELS[event.role],
            reason: event.overrideReason,
            unitId: unit.id,
            gate: acceptRefusal.gate,
          };
        accepted = {
          ...addressing,
          state: "accepted",
          acceptedUnitId: unit.id,
          decidedAt: event.now,
          decidedBy: WARD_FLOW_ROLE_LABELS[event.role],
          // FE-66: only the coordinator answering for a ward can say the ward rang.
          wardRang: event.role === "coordinator" && event.wardRang === true ? true : undefined,
          // Written unconditionally, so `...addressing` cannot carry an old reason onto a clean
          // acceptance.
          declineReason: undefined,
          acceptOverrideReason: acceptRefusal.overrideApplied ? event.overrideReason : undefined,
          ...(event.bedNumber === undefined ? {} : { heldBedNumber: event.bedNumber }),
          ...historyPatch,
          ...latestNotePatch,
        };
      } else {
        // An ED, medical ward or community team has no bed and no unit, so a `unitId` here is a
        // caller's mistake. A blank `unitId` is refused too: it is a malformed engine event that no
        // screen sends, not a person's choice, so the warn-and-ask rule does not apply.
        if (event.unitId !== undefined) {
          return reject(
            state,
            event,
            `${event.destinationKind.replace(/_/g, " ")} is answered by a team, not a bed — it cannot name a unit`,
          );
        }
        if (event.bedNumber !== undefined) {
          return reject(state, event, "Only a psychiatric ward answer can place a referral in a bed");
        }
        accepted = {
          ...addressing,
          state: "accepted",
          decidedAt: event.now,
          decidedBy: WARD_FLOW_ROLE_LABELS[event.role],
          declineReason: undefined, // a re-acceptance after a decline drops the old refusal reason
          ...historyPatch,
          ...latestNotePatch,
        };
      }

      // FD-22: the first acceptance automatically cancels every destination still waiting. A
      // declined destination keeps its refusal, time and reason (FD-24).
      //
      // Before changing what this cancels: making a leaving acceptance cancel nothing (owner
      // question 7) interacts with `coordinatorWorklistReferrals` and Branch 2's lone-accepted-arm
      // reading; together they can hide a patient still awaiting a psychiatric decision. It would
      // also turn red the `"cancelled"` positive control in
      // `tests/ward-referral-visibility.test.ts`'s `multiDestinationReferral()`. Do not weaken that
      // privacy sweep's markers; split the fixture in that test file instead. No test yet drives a
      // community acceptance; write it with that change.
      const destinations = referral.destinations.map((candidate) => {
        if (candidate === addressing) return accepted;
        if (candidate.state !== "queued") return candidate;
        /**
         * RB5 (item 16): a community acceptance cancels nothing. It decides nothing about the bed,
         * so FD-22 does not apply to it.
         */
        if (accepted.destination.kind === "community_team") return candidate;
        /**
         * A community team is never cancelled by somebody else's acceptance (owner ruling:
         * "Community referral means a patient is about to be discharged"). It does not compete with
         * a bed, so cancelling it would cancel discharge planning when admission is confirmed.
         */
        if (candidate.destination.kind === "community_team") return candidate;
        return { ...candidate, state: "cancelled" as const, decidedAt: event.now };
      });
      // Spec D14: acceptance creates no `Movement`. That seam is deliberate;
      // `tests/ward-referral-reducer.test.ts` asserts it.
      const next = replaceReferral(state, referral.id, {
        ...referral,
        destinations,
        ...(acceptOverride === undefined
          ? {}
          : { acceptOverrides: [...(referral.acceptOverrides ?? []), acceptOverride] }),
        // T12: appended only when this acceptance supplied a fresh clearance.
        genderPlacements:
          genderPlacementAddition === undefined
            ? referral.genderPlacements
            : [...(referral.genderPlacements ?? []), genderPlacementAddition],
        ...(nextReferralHistory === undefined ? {} : { reassessmentHistory: nextReferralHistory }),
        ...(reassessmentEntry?.note !== undefined ? { reassessmentNote: reassessmentEntry.note } : {}),
      });
      /**
       * Addendum §1.3: "ACCEPT_REFERRAL — the referrer and the receiving ward — both sides of a
       * commitment." Two optional notices, each with its own `NoticeKind`: the referrer only when
       * `referralReferrer` resolves one safely, and the receiving ward only for a psychiatric-ward
       * acceptance. The referrer's sentence names the actual unit whenever one is known.
       */
      const referralNotices: Notice[] = [];
      const referrer = referralReferrer(referral);
      if (referrer !== undefined) {
        const acceptedBy =
          addressing.destination.kind === "psychiatric_ward" && event.unitId !== undefined
            ? unitName(state, event.unitId)
            : event.destinationKind.replace(/_/g, " ");
        referralNotices.push(
          makeNotice(
            event.now,
            state.notices.length,
            "referral_accepted_referrer",
            referrer,
            { referralId: referral.id },
            referrerAnswerSentence(referrer, referral, "accepted", `${acceptedBy} accepted referral ${referral.id}.`),
          ),
        );
      }
      if (addressing.destination.kind === "psychiatric_ward" && event.unitId !== undefined) {
        referralNotices.push(
          makeNotice(
            event.now,
            state.notices.length,
            "referral_accepted_ward",
            { role: "ward", placeId: event.unitId },
            { referralId: referral.id, unitId: event.unitId },
            `${unitName(state, event.unitId)} accepted referral ${referral.id}. No bed is pulled and no movement is created.`,
          ),
        );
      }
      decision.outcome = "accepted";
      decision.reasonCode = "none";
      return appendNotices(next, referralNotices);
    }

    case "DECLINE_REFERRAL": {
      const referral = findReferral(state, event.referralId);
      if (!referral) return reject(state, event, `no referral found for id ${event.referralId}`);
      /**
       * The role must match the destination it is answering; see the identical map on
       * `ACCEPT_REFERRAL` above.
       */
      const answerableBy: Record<WardFlowRole, ReferralDestinationKind | "any"> = {
        ward: "psychiatric_ward",
        ed: "emergency_department",
        coordinator: "any",
        officer: "any",
        demo: "any",
        /** `community_team`, not `"any"` (owner ruling): see `ACCEPT_REFERRAL` above. */
        community: "community_team",
        bed_manager: "any",
        executive: "any",
      };
      const ownKind = answerableBy[event.role];
      if (ownKind !== "any" && ownKind !== event.destinationKind) {
        return reject(
          state,
          event,
          `${event.type} was raised by role ${event.role}, which may only answer ${ownKind.replace(/_/g, " ")} destinations, not ${event.destinationKind.replace(/_/g, " ")}`,
        );
      }
      const eligibleAddressings = referral.destinations.filter(
        (candidate) => candidate.destination.kind === event.destinationKind,
      );
      const addressing = eligibleAddressings.find(
        (candidate) =>
          candidate.destination.kind !== "psychiatric_ward" ||
          candidate.destination.unitId === undefined ||
          candidate.destination.unitId === event.unitId,
      );
      if (
        event.destinationKind === "psychiatric_ward" &&
        eligibleAddressings.length > 1 &&
        event.unitId === undefined
      ) {
        return reject(state, event, "Name the ward that is answering this referral.");
      }
      if (!addressing) {
        return reject(
          state,
          event,
          `referral ${referral.id} was not addressed to ${event.destinationKind.replace(/_/g, " ")}`,
        );
      }
      const coordinatorArmRefusal = wardAnswerOnCoordinatorArmRefusal(event.role, addressing);
      if (coordinatorArmRefusal) return reject(state, event, coordinatorArmRefusal);
      const actingRefusal = wardActingUnitRefusal(event, addressing);
      if (actingRefusal) return reject(state, event, actingRefusal);
      // RB5 (item 16): the same community exemption as `ACCEPT_REFERRAL`'s own guard, above -- a
      // community team may still decline its own arm after a ward or ED has accepted.
      // M14(b): only a ward's or an emergency department's yes is "accepted elsewhere".
      if (event.destinationKind !== "community_team" && bedPlacementAccepted(referral)) {
        return reject(state, event, `referral ${referral.id} has already been accepted elsewhere`);
      }
      if (addressing.state !== "queued") {
        return reject(
          state,
          event,
          `${event.destinationKind.replace(/_/g, " ")} has already answered referral ${referral.id} (${addressing.state})`,
        );
      }
      // Same gap as ACCEPT_REFERRAL's own withdrawal guard above, and the same reasoning: O-17.11's
      // `withdrawnAt` is a separate fact from `state` and the guard above cannot see it.
      if (addressing.withdrawnAt !== undefined) {
        return reject(
          state,
          event,
          `referral ${referral.id} was withdrawn by its referrer, so ${event.destinationKind.replace(/_/g, " ")} cannot decline it`,
        );
      }
      // Membership, not truthiness: "chosen from a fixed list, never typed" is a runtime rule.
      //
      // Scoped to the answering destination kind (O-16.6): a community decline and a ward decline
      // have no overlap in meaning, so each kind is checked only against its own list.
      // `psychiatric_ward` keeps `REFERRAL_DECLINE_REASONS`.
      const declineReasonsFor: Record<
        ReferralDestinationKind,
        readonly (ReferralDeclineReason | CommunityDeclineReason)[]
      > = {
        psychiatric_ward: REFERRAL_DECLINE_REASONS,
        emergency_department: ED_DECLINE_REASONS,
        community_team: COMMUNITY_DECLINE_REASONS,
      };
      const declineReasonListName: Record<ReferralDestinationKind, string> = {
        psychiatric_ward: "REFERRAL_DECLINE_REASONS",
        emergency_department: "ED_DECLINE_REASONS",
        community_team: "COMMUNITY_DECLINE_REASONS",
      };
      if (!declineReasonsFor[event.destinationKind].includes(event.reason)) {
        return reject(
          state,
          event,
          `DECLINE_REFERRAL reason must be chosen from ${declineReasonListName[event.destinationKind]}, the vocabulary for ${event.destinationKind.replace(/_/g, " ")} destinations`,
        );
      }
      // One field, two vocabularies: `ReferralAddressing` is not discriminated on
      // `destination.kind`, so the check above is what holds the vocabularies apart at runtime.
      if (event.waitlist === true) {
        if (
          addressing.destination.kind !== "psychiatric_ward" ||
          !addressing.destination.unitId ||
          event.reason !== "no_suitable_bed"
        )
          return reject(state, event, "Only a named ward can waitlist a referral for no suitable bed.");
        decision.outcome = "accepted";
        decision.reasonCode = "none";
        return replaceReferral(state, referral.id, {
          ...referral,
          destinations: referral.destinations.map((candidate) =>
            candidate === addressing ? { ...candidate, waitlistedAt: event.now } : candidate,
          ),
        });
      }
      // FD-24: this destination declines and nothing else changes. The others stay queued, and the
      // refusal stays on record with its time and reason.
      const destinations = referral.destinations.map((candidate) =>
        candidate === addressing
          ? {
              ...candidate,
              state: "declined" as const,
              declineReason: event.reason,
              decidedAt: event.now,
              decidedBy: WARD_FLOW_ROLE_LABELS[event.role],
              ...(event.role === "coordinator" &&
              event.wardRang === true &&
              candidate.destination.kind === "psychiatric_ward"
                ? { wardRang: true as const }
                : {}),
            }
          : candidate,
      );
      const next = replaceReferral(state, referral.id, { ...referral, destinations });
      decision.outcome = "accepted";
      decision.reasonCode = "none";
      // Addendum §1.3 and FD-23: the decline reason reaches that referral's referrer and no other
      // team; no notice is safer than a wrongly-addressed one. Shares `NoticeKind`
      // "referral_declined" with `DECLINE`.
      const referrer = referralReferrer(referral);
      if (referrer === undefined) return next;
      // The reason reads through the curated label maps (`DECLINE_REASON_LABELS`, and the community
      // one per O-16.6), never a de-underscored code: "Another reason — needs follow-up" carries
      // meaning the referrer must act on. The `Record<string, string>` widening matches
      // `referral-board.tsx` and `ward-referrals.ts`.
      const declineLabel =
        (DECLINE_REASON_LABELS as Record<string, string>)[event.reason] ??
        (COMMUNITY_DECLINE_REASON_LABELS as Record<string, string>)[event.reason] ??
        event.reason;
      return appendNotices(next, [
        makeNotice(
          event.now,
          state.notices.length,
          "referral_declined",
          referrer,
          { referralId: referral.id },
          referrerAnswerSentence(
            referrer,
            referral,
            "declined",
            `${event.destinationKind.replace(/_/g, " ")} declined referral ${referral.id} (${declineLabel}).`,
          ),
        ),
      ]);
    }

    /**
     * D-334 (Josh, 2 Dec 2026): the coordinator takes back a ward's "yes" on a referral that has no
     * bed journey (a ward-to-ward transfer, for example), after the 5-minute Undo has run out. The
     * answer goes back to waiting and a bed held for it is released in the same act. A referral
     * with a journey uses `WITHDRAW_ACCEPTANCE` on that journey instead.
     */
    case "WITHDRAW_REFERRAL_ACCEPTANCE": {
      const referral = findReferral(state, event.referralId);
      if (!referral) return reject(state, event, `no referral found for id ${event.referralId}`);
      if (!STEP_BACK_REASONS.includes(event.reason)) {
        return reject(state, event, "WITHDRAW_REFERRAL_ACCEPTANCE reason must be chosen from STEP_BACK_REASONS");
      }
      const arm = acceptedWardArm(referral.destinations);
      if (!arm) return reject(state, event, "No ward has accepted this referral, so there is nothing to take back");
      const journey = state.movements.find((row) => row.referralId === referral.id && row.closure === undefined);
      // PJ-02 keeps D-334: a transfer with a bed pulled is taken back here too, through that journey's
      // own checks (a booked job is cancelled first; a patient on the way is refused).
      if (journey && isWardTransferJourney(journey, state.referrals)) {
        const next = helpers.reduceNested(state, {
          type: "WITHDRAW_ACCEPTANCE",
          role: event.role,
          now: event.now,
          movementId: journey.id,
          reason: event.reason,
        });
        const refusal = next.rejections.at(-1);
        if (refusal !== undefined && refusal !== state.rejections.at(-1)) return reject(state, event, refusal.reason);
        decision.outcome = "accepted";
        decision.reasonCode = "none";
        return next;
      }
      if (journey) {
        return reject(state, event, "This referral has a bed journey; withdraw the acceptance on that journey");
      }
      if (
        state.admissions.some(
          (admission) =>
            admission.referralId === referral.id && (admission.state === "pulled" || admission.state === "occupied"),
        )
      ) {
        return reject(
          state,
          event,
          "This referral already has a stay in a bed, so its acceptance cannot be taken back",
        );
      }
      const unitId =
        arm.acceptedUnitId ?? (arm.destination.kind === "psychiatric_ward" ? arm.destination.unitId : undefined);
      const heldBed = arm.heldBedNumber !== undefined;
      decision.outcome = "accepted";
      decision.reasonCode = "none";
      const next = replaceReferral(state, referral.id, {
        ...referral,
        destinations: referral.destinations.map((candidate) =>
          candidate === arm ? reopenedWardArm(arm, event.now) : candidate,
        ),
      });
      const reasonText = stepBackReasonLabels[event.reason].toLowerCase();
      const notices = [
        makeNotice(
          event.now,
          state.notices.length,
          "acceptance_withdrawn_ward",
          { role: "ward", placeId: unitId },
          { referralId: referral.id, unitId },
          `The coordinator withdrew this ward's acceptance of this referral${heldBed ? " and released the bed held for it" : ""} (${reasonText}). The patient is not coming unless this ward is asked again.`,
        ),
      ];
      const referrer =
        referral.source === "psychiatric_ward" && referral.originUnitId !== undefined
          ? { role: "ward" as const, placeId: referral.originUnitId }
          : referralReferrer(referral);
      if (referrer) {
        notices.push(
          makeNotice(
            event.now,
            state.notices.length + 1,
            "acceptance_withdrawn_referrer",
            referrer,
            { referralId: referral.id },
            referrerAnswerSentence(
              referrer,
              referral,
              "acceptance withdrawn",
              `The coordinator withdrew ${unitId === undefined ? "the ward" : unitName(state, unitId)}'s acceptance of this referral (${reasonText}). It is waiting for an answer again.`,
            ),
          ),
        );
      }
      return appendNotices(next, notices);
    }

    /**
     * The coordinator undoes a ward's "yes" (rulings E and F). See `WITHDRAW_ACCEPTANCE` in
     * `ward-flow-events.ts`.
     */
    case "WITHDRAW_ACCEPTANCE": {
      const movement = findMovement(state, event.movementId);
      if (!movement) return reject(state, event, `no movement found for id ${event.movementId}`);
      if (movement.closure) {
        return reject(state, event, `cannot withdraw an acceptance for a closed movement (${movement.closure.reason})`);
      }
      /**
       * The message states the condition the guard tests, never a cause. `arrived` cannot reach
       * here, since arrival sets `closure`. Do not restore the removed wording, even quoted.
       *
       * `stageCopy`'s label is not used: importing `ward-derivations.ts` would be circular (and
       * pull in `lucide-react`). `.replace(/_/g, " ")` is this file's idiom.
       *
       * Q16 (owner, 16 Sept 2026): withdrawing is allowed at `pulled` too, and at any earlier stage
       * a movement was stepped back to while still holding its bed, releasing the bed in the same
       * act. It stays refused from `handover_ready` on, where a patient may be moving.
       */
      const steppedBackHoldingBed =
        movement.admissionId !== undefined &&
        (movement.stage === "placement_requested" || movement.stage === "destination_review");
      if (movement.stage !== "accepted_awaiting_bed" && movement.stage !== "pulled" && !steppedBackHoldingBed) {
        return reject(
          state,
          event,
          `cannot withdraw an acceptance unless the movement is awaiting a bed or has one pulled ` +
            `(movement ${movement.id} is at ${stageCopy[movement.stage].label})`,
        );
      }
      if (!STEP_BACK_REASONS.includes(event.reason)) {
        return reject(state, event, `WITHDRAW_ACCEPTANCE reason must be chosen from STEP_BACK_REASONS`);
      }
      /**
       * Q16: a bed is held at `pulled`, and also by a movement stepped back from `pulled` (it keeps
       * its `admissionId`). Either way the bed is released in this one act and both facts are
       * recorded: a `pull_released` unwind and an `acceptance_withdrawn` unwind. The transport
       * guards are `RELEASE_PULL`'s: a collected patient is `STOP_TRANSPORT`, and a booked job is
       * cancelled first so the officer and receiving ward are told.
       */
      const holdsBed = movement.stage === "pulled" || movement.admissionId !== undefined;
      if (holdsBed && movement.transport?.collectedAt !== undefined) {
        return reject(state, event, `movement ${movement.id}'s patient has been collected; use STOP_TRANSPORT`);
      }
      if (holdsBed && movement.transport !== undefined && movement.transport.cancelledAt === undefined) {
        return reject(
          state,
          event,
          `movement ${movement.id} has a transport job booked; cancel it (CANCEL_TRANSPORT) before withdrawing the acceptance`,
        );
      }
      // Read before clearing: `UnwindRecord.unitId` names which ward's acceptance this was.
      const withdrawnUnitId = movement.acceptedUnitId;
      // The shared helper gives nothing back when the reservation does not match the movement. A
      // release is never recorded unless one happened, so this is checked before the referral's
      // bed number is stripped (that strip changes state on its own).
      const bedReleased = holdsBed ? releasePulledBedAndAdmission(state, movement, event.now) : state;
      if (holdsBed && bedReleased === state) {
        return reject(state, event, `movement ${movement.id}'s pulled bed matches no releasable reservation`);
      }
      const released = withReferralAcceptanceReopened(
        withoutReferralBedHold(bedReleased, movement),
        movement,
        event.now,
      );
      const withdrawnStage = steppedBackHoldingBed ? movement.stage : "destination_review";
      const updatedMovement: Movement = {
        ...movement,
        acceptedUnitId: undefined,
        acceptedAt: undefined,
        heldBedNumber: undefined,
        stage: withdrawnStage,
        // The bed is given back, so the pull's fields go with it, as in `RELEASE_PULL`. A cancelled
        // job is already in `unwinds`. The blocker is restated because a pulled movement's blocker
        // can be a transport sentence, which is false once the bed is gone.
        ...(holdsBed
          ? {
              admissionId: undefined,
              referralSourceAdmissionId: undefined,
              allocatedBed: undefined,
              pullExpiresAt: undefined,
              transport: undefined,
              blocker:
                movement.referredUnitIds.length > 0
                  ? STAGE_TRANSITION_BLOCKERS.referred
                  : STAGE_TRANSITION_BLOCKERS.wardRequestWithdrawn,
            }
          : {}),
        // Not pushed back into `referredUnitIds` (owner ruling 3): withdrawing an acceptance is not
        // re-referring.
        // A movement already stepped back to Destination review or earlier stays where it is, so it
        // gets no stage entry; the unwinds below still record the act.
        stageChanges:
          withdrawnStage === movement.stage
            ? movement.stageChanges
            : [
                ...movement.stageChanges,
                {
                  at: event.now,
                  from: movement.stage,
                  to: withdrawnStage,
                  by: event.role,
                  reason: event.reason,
                  unitId: withdrawnUnitId,
                },
              ],
        unwinds: [
          ...movement.unwinds,
          ...(holdsBed
            ? [
                {
                  at: event.now,
                  kind: "pull_released" as const,
                  by: event.role,
                  reason: event.reason,
                  unitId: withdrawnUnitId,
                },
              ]
            : []),
          {
            at: event.now,
            kind: "acceptance_withdrawn",
            by: event.role,
            reason: event.reason,
            unitId: withdrawnUnitId,
          },
        ],
        // PJ-02: a transfer's journey ends with its bed; the reopened referral carries on alone.
        ...(holdsBed && isWardTransferJourney(movement, state.referrals)
          ? endedTransferJourney(event.now, "The ward's acceptance was withdrawn")
          : {}),
      };
      const next = replaceMovement(released, movement.id, updatedMovement);
      const reasonText = event.reason.replace(/_/g, " ");
      // Item 48, Q3 (owner): the ward whose acceptance was undone is told. `withdrawnUnitId` was
      // read before this handler cleared it.
      const notices = [
        makeNotice(
          event.now,
          state.notices.length,
          "acceptance_withdrawn_ward",
          { role: "ward", placeId: withdrawnUnitId },
          { movementId: movement.id, unitId: withdrawnUnitId },
          `The coordinator withdrew this ward's acceptance of ${movement.id}${holdsBed ? " and released the bed pulled for them" : ""}. The patient is not coming unless this ward is asked again.`,
        ),
      ];
      // Addendum §1.3, as in `RELEASE_PULL`: "a referrer not told goes on believing a bed is coming."
      if (holdsBed) {
        notices.push(
          makeNotice(
            event.now,
            state.notices.length + 1,
            "bed_pull_released",
            journeySenderNoticeTo(movement, state.admissions),
            { movementId: movement.id, unitId: withdrawnUnitId },
            `The coordinator withdrew ${withdrawnUnitId === undefined ? "the ward" : unitName(state, withdrawnUnitId)}'s acceptance of ${movement.id} and released the bed pulled for them (${reasonText}).`,
          ),
        );
      }
      return appendNotices(next, notices);
    }
  }
}

/**
 * H3 (mechanics and clock audit, 14 Nov 2026): withdrawing a ward's acceptance also takes back the
 * referral's answer at that ward, in the same step, so the referral, the referral sheet and the ED
 * row stop saying "Accepted at <ward>" while the journey is back in destination review. Without it
 * another ward accepting the journey left the referral naming the old ward, and every ward answering
 * the referral itself was refused as "already accepted elsewhere".
 *
 * The answer goes back to waiting (`queued`), never to `cancelled`: a cancellation only ever sits
 * beside another destination's acceptance (FD-22, `outcomeDetail`), and nothing has accepted now.
 * It is stamped with the withdrawal: `referredAt` is the withdrawal time, so the ask is open again
 * from then, and every field of the old answer (ward, time, role, reason, bed) goes with it. The
 * movement's `acceptance_withdrawn` unwind keeps who withdrew it, when and why. While the journey
 * is open a ward still answers on the journey, as `ACCEPT_REFERRAL` refuses a referral with an open
 * movement; once the journey closes the referral itself can be answered again.
 */
function withReferralAcceptanceReopened(state: WardFlowState, movement: Movement, now: Instant): WardFlowState {
  const unitId = movement.acceptedUnitId;
  if (movement.referralId === undefined || unitId === undefined) return state;
  const referral = state.referrals.find((candidate) => candidate.id === movement.referralId);
  if (!referral) return state;
  let changed = false;
  const destinations = referral.destinations.map((arm): ReferralAddressing => {
    if (
      arm.state !== "accepted" ||
      arm.destination.kind !== "psychiatric_ward" ||
      (arm.acceptedUnitId ?? arm.destination.unitId) !== unitId
    )
      return arm;
    changed = true;
    const {
      acceptedUnitId: _ward,
      decidedAt: _decidedAt,
      decidedBy: _decidedBy,
      wardRang: _wardRang,
      acceptOverrideReason: _reason,
      heldBedNumber: _bed,
      declineReason: _decline,
      openedAt: _openedAt,
      waitlistedAt: _waitlistedAt,
      ...rest
    } = arm;
    void [_ward, _decidedAt, _decidedBy, _wardRang, _reason, _bed, _decline, _openedAt, _waitlistedAt];
    return { ...rest, state: "queued", referredAt: now };
  });
  if (!changed) return state;
  return {
    ...state,
    referrals: state.referrals.map((candidate) => (candidate === referral ? { ...referral, destinations } : candidate)),
  };
}

/**
 * Item 28 (D-305): the rules for a ward request the bed coordinator places. `null` when the arm is
 * not one, or when it may be sent. Only ED and community send it, and only while no ward matches.
 */
function coordinatorToPlaceRefusal(
  state: WardFlowState,
  event: Extract<WardFlowEvent, { type: "RECEIVE_REFERRAL" }>,
  arm: WardReferralDestination,
): string | null {
  const flag: unknown = arm.coordinatorToPlace;
  if (flag === undefined) return null;
  if (flag !== true) return "RECEIVE_REFERRAL coordinatorToPlace must be true when present";
  if (arm.unitId !== undefined) return "RECEIVE_REFERRAL coordinatorToPlace cannot name a ward";
  if (event.role !== "ed" && event.role !== "community") return COORDINATOR_TO_PLACE_SENDER_REFUSAL;
  const matches = wardsMatchingNeed(state.units, {
    cohort: event.ageBand,
    secure: arm.secureBedNeeded,
    exceptUnitId: event.originUnitId,
  });
  return matches.length > 0 ? COORDINATOR_TO_PLACE_WARD_MATCHES_REFUSAL : null;
}

/** Item 28: a ward may not answer a referral the bed coordinator places until it is accepted into one. */
export function wardAnswerOnCoordinatorArmRefusal(
  role: WardFlowRole,
  addressing: Pick<ReferralAddressing, "destination" | "acceptedUnitId">,
): string | null {
  return role === "ward" && awaitsCoordinatorPlacement(addressing) ? COORDINATOR_TO_PLACE_WARD_ANSWER_REFUSAL : null;
}
