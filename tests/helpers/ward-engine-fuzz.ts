/**
 * Random event sequences for the engine safety tests (`tests/ward-engine-safety.test.ts`).
 *
 * Every sequence is reproducible from one integer seed: a small seeded generator (mulberry32)
 * chooses each next event from the state the reducer has just returned, so an event names a
 * movement, unit, admission or referral that exists at that moment. Roughly one event in ten is
 * sent under a role the event does not permit, or with a stale or invented id, so the refusal
 * paths are exercised as well as the success paths. Synthetic seeded worlds only.
 */
import { OUT_OF_AREA_REASONS } from "@/components/ward-management/ward-clinical-reasons";
import { stayIsOutOfArea } from "@/components/ward-management/out-of-area/out-of-area-reason";
import { dischargeStillOpen } from "@/components/ward-management/ward-discharge-still-open";
import { PULL_HOLD_EXTENSION_MINUTES } from "@/components/ward-management/ward-operational-defaults";
import { upcomingWeekendWindow } from "@/components/ward-management/discharges/discharge-weekend-review";
import { perthMidnight } from "@/components/ward-management/ward-clock";
import { TRIBUNAL_OUTCOMES } from "@/components/ward-management/ward-patient-care-plans";
import {
  CANCEL_TRANSPORT_REASONS,
  DIVERSION_REASONS,
  GENDER_PLACEMENT_REASONS,
  OVERRIDE_REASONS,
  RELEASE_PULL_REASONS,
  STOP_TRANSPORT_REASONS,
  FOUND_PLACES,
  TRANSPORT_WHEREABOUTS,
  URGENCY_CHANGE_REASONS,
  URGENT_MARK_REASONS,
  WARD_REQUEST_WITHDRAWAL_REASONS,
  BED_RELEASE_BLOCKERS,
  LEGAL_STATUS_CHANGE_REASONS,
  BED_PREPARATION_NOTES,
  DISCHARGE_DELAY_CLEAR_REASONS,
  ESCALATION_CONTACTS,
  LEGAL_FORM_RECEIPT_CORRECTION_REASONS,
  WARD_INTAKE_CONSTRAINTS,
} from "@/components/ward-management/ward-change-reasons";
import {
  DELAYED_DISCHARGE_REASONS,
  DELAY_OWNERS,
  DISCHARGE_BARRIERS,
  FOLLOW_UP_STATES,
  LEAVING_DESTINATIONS,
  PLANNED_ADMISSION_CANCEL_REASONS,
  PLANNED_ADMISSION_REASONS,
} from "@/components/ward-management/ward-admissions";
import {
  EVENT_ROLE,
  REPATRIATION_MODES,
  WARD_BUZZ_MESSAGES,
  type WardFlowEvent,
} from "@/components/ward-management/ward-flow-events";
import { defaultHandoverShift, handoverAt } from "@/components/ward-management/handover/handover-model";
import type { WardFlowRole } from "@/components/ward-management/ward-flow-roles";
import { STAGE_TRANSITION_BLOCKERS, type WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import {
  ABSENCE_STEPS,
  ARRIVAL_MODES,
  BED_RELEASE_WAITING_ON,
  COMMUNITY_DECLINE_REASONS,
  DECLINE_REASONS,
  EXAMINATION_OUTCOMES,
  MOVEMENT_STAGES,
  REFERRAL_DECLINE_REASONS,
  REFERRAL_GENDERS,
  STEP_BACK_REASONS,
  TRANSPORT_LEGAL_STATUSES,
  ORDER_SIGHTING_NAME_MAX,
  REFERRED_BY_KINDS,
  TRANSPORT_PROVIDERS,
  type Movement,
} from "@/components/ward-management/ward-model";
import { bookingCanBeAmended } from "@/components/ward-management/transport-booking-amend-model";
import { isLostOnTheWay } from "@/components/ward-management/ward-still-listed";
import { TRANSPORT_PAPERWORK, uploadedTransportOrder } from "@/components/ward-management/ward-transport-paperwork";
import { canAskMoreWards, referralState } from "@/components/ward-management/ward-referrals";
import { eligibility } from "@/components/ward-management/ward-eligibility";
import {
  movementHasOpenTurnaroundRequest,
  turnaroundEligibilityAllows,
  unitTurnaroundSource,
} from "@/components/ward-management/ward-turnaround-priority";
import { dailyCheckId } from "@/components/ward-management/coordinator/daily-check";
import { WARD_SCENARIOS } from "@/components/ward-management/ward-scenarios";
import { allEmergencyDepartments, NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { acceptedReferralsAwaitingPull } from "@/components/ward-management/referrals/accepted-awaiting-pull";
import {
  BED_MEETING_ACTION_DUE_HOURS,
  BED_MEETING_ACTION_KIND_IDS,
  BED_MEETING_ACTION_OWNERS,
} from "@/components/ward-management/bed-meeting/bed-meeting-actions";
import { WARD_CLOSURE_REASON_IDS, WARD_REOPEN_AFTER_HOURS } from "@/components/ward-management/ward-closure";
import {
  admissionBelongsToTeam,
  COMMUNITY_TEAM_PAGES,
} from "@/components/ward-management/community/community-derivations";
import {
  BED_CALL_ANSWERS,
  BROADCAST_CATEGORIES,
  BROADCAST_SEVERITIES,
  BROADCAST_TARGET_SCOPES,
  COORDINATOR_DESK_ACKNOWLEDGER_ID,
  PULL_NOW_ANSWERS,
} from "@/components/ward-management/alerts/ward-broadcast-model";
import { communityTeamOptions } from "@/components/ward-management/referrals/referral-destination-options";
import { REFERRAL_INFORMATION_NEED_IDS } from "@/components/ward-management/referrals/referral-information-needs";
import { REFERRAL_COMMITMENT_STEP_IDS } from "@/components/ward-management/referrals/referral-commitments";
import {
  REFERRAL_CONTACT_OUTCOME_IDS,
  REFERRAL_OWNER_DESKS,
} from "@/components/ward-management/referrals/referral-owner-and-calls";
import { governanceAuditEvents } from "@/components/ward-management/ward-audit";
import {
  APPOINTMENT_MODES,
  CARE_CONTACTS,
  CARE_DOCUMENTS,
  CARE_PLAN_ITEMS,
  CARE_STATUSES,
  CONTACT_OUTCOMES,
  EPISODE_TYPES,
  RECEIVING_CLASSES,
  SEPARATION_CODES,
  TRANSPORT_MODES,
} from "@/components/ward-management/ward-care-journey";
import { DISCHARGE_CRITERIA } from "@/components/ward-management/ward-discharge-criteria";
import { INBOX_CATEGORIES, inboxItemCompletionState } from "@/components/ward-management/ward-inbox-reducer";
import { SNOOZE_REASON_IDS } from "@/components/ward-management/ward-inbox-snooze";
import { LEGAL_CLOCK_FORM_CODES } from "@/components/ward-management/ward-legal-clock";
import { countryExtensionEligible } from "@/components/ward-management/ward-legal-forms";
import { GENDERS } from "@/components/ward-management/ward-patients";
import { UNDO_STEP_TYPES, UNDO_WINDOW_MINUTES } from "@/components/ward-management/ward-undo";
import { OBSERVATION_LEVELS, observationAt } from "@/components/ward-management/ward-observation";
import {
  RESTRICTIVE_PRACTICE_IDS,
  SECLUSION_ROOM_STATUS_IDS,
  WARD_INCIDENT_CATEGORY_IDS,
  openEpisodes,
} from "@/components/ward-management/restrictive-practice/ward-restrictive-practice";
import { FIXTURE_HISTORY } from "./ward-referral-history";
// Closing the loop, package D (24 Oct 2026).
import {
  ACCEPTANCE_BED_AFTER_HOURS,
  ACCEPTANCE_CONDITION_AGREED_WITH,
  ACCEPTANCE_CONDITION_KINDS,
  CANCELLED_MOVE_CHECK_ITEMS,
  CANCELLED_MOVE_CHECK_MARKS,
  RESTRICTION_REVIEW_AFTER_HOURS,
  RESTRICTION_REVIEWER_ROLES,
  WARD_RESTRICTION_KINDS,
  closureTransitionItems,
} from "@/components/ward-management/loop-checks/ward-loop-checks";
import { expectedBedTimeChoices } from "@/components/ward-management/ward-expected-bed-time";
// Closing-the-loop (package E): the two new record events.
import {
  HOME_SERVICE_ANSWERS,
  RETURN_PREREQUISITES,
} from "@/components/ward-management/out-of-area/home-service-return";
import { buildOnCallDirectory } from "@/components/ward-management/on-call/on-call-directory";
import {
  ESCALATION_CALL_OUTCOMES,
  ESCALATION_STEP_ROLE,
} from "@/components/ward-management/escalation/escalation-calls";

/** mulberry32: a tiny, well-mixed 32-bit generator. Same seed, same sequence, on every machine. */
export function seededRandom(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type Random = ReturnType<typeof seededRandom>;

const int = (random: Random, min: number, max: number) => min + Math.floor(random() * (max - min + 1));
const chance = (random: Random, p: number) => random() < p;
function pick<T>(random: Random, items: readonly T[]): T | undefined {
  return items.length === 0 ? undefined : items[Math.floor(random() * items.length)];
}

const ALL_ROLES: readonly WardFlowRole[] = [
  "coordinator",
  "ed",
  "ward",
  "officer",
  "demo",
  "community",
  "bed_manager",
  "executive",
];
const LEGAL_STATUSES = [
  "Voluntary",
  "Referred for psychiatric examination",
  "Detained awaiting examination",
  "Involuntary inpatient",
] as const;
const MISSING_ID = "fuzz-missing-id";

type Draft = { type: WardFlowEvent["type"]; role?: WardFlowRole } & Record<string, unknown>;
type Builder = (state: WardFlowState, random: Random) => Draft | null;
type Extra = (state: WardFlowState, random: Random) => Record<string, unknown>;

function hasUnsightedOrder(movement: Movement) {
  const order = uploadedTransportOrder(movement);
  return order !== undefined && order.sighted === undefined;
}

const isOpen = (movement: Movement) => !movement.closure && movement.stage !== "arrived";

/** Which open movements an event is aimed at: a list of stages, or a finer test. */
type Aim = readonly Movement["stage"][] | ((movement: Movement) => boolean);

/** Prefer a live subject, but sometimes name a closed one or one that does not exist. */
function movementFor(state: WardFlowState, random: Random, aim?: Aim) {
  if (chance(random, 0.04)) return { id: MISSING_ID } as unknown as Movement;
  // An aim that names "arrived" looks at finished journeys too, which `isOpen` leaves out.
  const pool = Array.isArray(aim) && aim.includes("arrived") ? state.movements : state.movements.filter(isOpen);
  const fits = typeof aim === "function" ? aim : (movement: Movement) => !aim || aim.includes(movement.stage);
  const fitting = pool.filter(fits);
  if (fitting.length > 0 && chance(random, 0.85)) return pick(random, fitting);
  return pick(random, state.movements);
}

function admissionFor(state: WardFlowState, random: Random, states?: readonly string[]) {
  if (chance(random, 0.04)) return undefined;
  const fitting = states ? state.admissions.filter((admission) => states.includes(admission.state)) : state.admissions;
  return fitting.length > 0 && chance(random, 0.85) ? pick(random, fitting) : pick(random, state.admissions);
}

function referralFor(state: WardFlowState, random: Random) {
  const queued = state.referrals.filter((referral) => referralState(referral) === "queued");
  return queued.length > 0 && chance(random, 0.8) ? pick(random, queued) : pick(random, state.referrals);
}

function unitFor(state: WardFlowState, random: Random, movement?: Movement) {
  const cohortMatch = movement ? state.units.filter((unit) => unit.cohort === movement.cohort) : [];
  return cohortMatch.length > 0 && chance(random, 0.8) ? pick(random, cohortMatch) : pick(random, state.units);
}

/** The unit a movement is currently tied to, the one a ward user would act as. */
function movementUnit(state: WardFlowState, random: Random, movement: Movement) {
  return movement.acceptedUnitId ?? pick(random, movement.referredUnitIds) ?? unitFor(state, random, movement)?.id;
}

const bedOn = (state: WardFlowState, random: Random, unitId: string | undefined) => {
  const beds = state.units.find((unit) => unit.id === unitId)?.beds ?? 1;
  return int(random, 1, beds + (chance(random, 0.1) ? 2 : 0));
};

const admissionEvent = (type: WardFlowEvent["type"], states?: readonly string[], extra?: Extra): Builder => {
  return (state, random) => {
    const admission = admissionFor(state, random, states);
    return {
      type,
      admissionId: admission?.id ?? MISSING_ID,
      actingUnitId: admission?.unitId ?? MISSING_ID,
      ...(extra?.(state, random) ?? {}),
    };
  };
};

const movementEvent = (
  type: WardFlowEvent["type"],
  aim?: Aim,
  extra?: (state: WardFlowState, random: Random, movement: Movement) => Record<string, unknown>,
): Builder => {
  return (state, random) => {
    const movement = movementFor(state, random, aim);
    if (!movement) return null;
    const missing = (movement.id as string) === MISSING_ID;
    const unitId = missing ? MISSING_ID : movementUnit(state, random, movement);
    return {
      type,
      movementId: movement.id,
      ...(unitId ? { actingUnitId: unitId } : {}),
      ...(extra && !missing ? extra(state, random, movement) : {}),
    };
  };
};

/** An upload's name, type and size; the draws are the same two as before orders were added. */
function syntheticUpload(random: Random) {
  const sizeBytes = chance(random, 0.95) ? int(random, 1, 50_000) : 0;
  const order = sizeBytes > 0 && sizeBytes % 5 === 0;
  return {
    formName: order ? `Form ${TRANSPORT_PAPERWORK.acceptedOrderCodes[0]} transport order` : "Synthetic form",
    fileType: "PDF",
    sizeBytes,
  };
}

/** A movement some ward has been asked about and has not yet answered. */
const awaitingWards = (movement: Movement) =>
  movement.stage === "destination_review" && movement.referredUnitIds.length > 0;

/** The ward a referral arm names, so an answer is usually from a ward that was asked. */
function addressedUnit(state: WardFlowState, random: Random, referral: WardFlowState["referrals"][number]) {
  const named = referral.destinations.flatMap((arm) =>
    arm.destination.kind === "psychiatric_ward" && arm.destination.unitId ? [arm.destination.unitId] : [],
  );
  return named.length > 0 && chance(random, 0.8) ? pick(random, named) : pick(random, state.units)?.id;
}

/** Transport legs, so each transport event is mostly aimed at a journey it can move on. */
const leg = (movement: Movement) => {
  const job = movement.transport;
  if (!job || job.cancelledAt !== undefined) return "none";
  if (job.collectedAt !== undefined) return "collected";
  if (job.enRouteAt !== undefined) return "en route";
  if (job.acceptedAt !== undefined) return "accepted";
  return "requested";
};

/** Answering a referral is a ward's or the coordinator's job; other roles are mostly refused. */
const answeringRole = (random: Random): WardFlowRole | undefined =>
  chance(random, 0.8) ? pick(random, ["ward", "coordinator"] as const) : undefined;

const bedReleaseEvent = (type: WardFlowEvent["type"], extra?: Extra): Builder => {
  return (state, random) => {
    const release = pick(random, state.bedReleases);
    if (!release) return null;
    return { type, releaseId: release.id, actingUnitId: release.unitId, ...(extra?.(state, random) ?? {}) };
  };
};

/** A waiting, unplaced movement and a unit it could take a turnaround preference for, if any. */
function turnaroundPair(state: WardFlowState, random: Random) {
  const pairs: { movement: Movement; unit: WardFlowState["units"][number] }[] = [];
  for (const unit of state.units) {
    if (!unitTurnaroundSource(state, unit.id, currentNow)) continue;
    for (const movement of state.movements) {
      if (movement.closure || movement.stage === "arrived" || movement.acceptedUnitId) continue;
      if (movement.turnaroundPriority?.unitId === unit.id) continue;
      if (!movementHasOpenTurnaroundRequest(state, movement, unit.id)) continue;
      if (turnaroundEligibilityAllows(eligibility(movement, unit, currentNow), unit)) pairs.push({ movement, unit });
    }
  }
  return pick(random, pairs);
}

/**
 * One builder per event the generator sends, weighted towards the events that move a bed or a
 * person: referral, acceptance, pull, transport, arrival, leaving, leave beds, bed releases,
 * Bed board placement, capacity confirmation, planned admissions and their undo steps.
 */
const BUILDERS: readonly (readonly [weight: number, builder: Builder])[] = [
  // The emergency department and referral front door.
  [
    2,
    (_state, random) => ({
      type: "RAISE_REFERRAL",
      edId: pick(random, ["jhc-ed", "rph-ed", "fsh-ed", "scgh-ed"]),
      draft: {
        cohort: pick(random, ["Adult", "Older adult", "Youth"]),
        security: pick(random, ["Open", "Secure"]),
        sex: pick(random, ["Female", "Male"]),
        gender: pick(random, REFERRAL_GENDERS),
        observation: observationAt(pick(random, OBSERVATION_LEVELS) ?? "general"),
        highAcuity: chance(random, 0.2),
        legalStatus: pick(random, LEGAL_STATUSES),
        urgency: int(random, 1, 3),
        legalFormCode: null,
      },
    }),
  ],
  [
    2,
    (state, random) =>
      withEdSourceRole({
        type: "RECEIVE_REFERRAL",
        ageBand: pick(random, ["Adult", "Older adult", "Youth"]),
        destinations: [
          {
            kind: "psychiatric_ward",
            ...(chance(random, 0.6) ? { unitId: pick(random, state.units)?.id } : {}),
            sex: pick(random, ["Female", "Male"]),
            gender: pick(random, REFERRAL_GENDERS),
            secureBedNeeded: chance(random, 0.3),
            involuntaryBedNeeded: chance(random, 0.3),
            highAcuityNursingNeeded: chance(random, 0.2),
          },
        ],
        homeRegion: "Perth Metropolitan",
        suburb: { kind: "named", name: "Armadale" },
        // Audit (14 Nov 2026), D-210 (Josh, 14 Nov 2026): with the pull route on, ED-source referrals
        // too, so the one-tap pull raises a journey from an ED as well as from the community. Off, the
        // draw is not made, so the seeded runs other tests pin do not move.
        source: currentPullRoute ? pick(random, ["community", "ed_medical", "ambulance"] as const) : "community",
        urgency: int(random, 1, 3),
        originSiteCode: pick(random, ["SCGH", "RPH", "FSH"]),
        transportNeeded: chance(random, 0.5),
        ...FIXTURE_HISTORY,
      }),
  ],
  [
    3,
    (state, random) => {
      const referral = referralFor(state, random);
      if (!referral) return null;
      const unitId = addressedUnit(state, random, referral);
      return {
        role: answeringRole(random),
        type: "ACCEPT_REFERRAL",
        referralId: referral.id,
        destinationKind: "psychiatric_ward",
        unitId,
        actingUnitId: unitId,
        ...(chance(random, 0.3) ? { bedNumber: bedOn(state, random, unitId) } : {}),
        ...(chance(random, 0.15) ? { overrideReason: pick(random, OVERRIDE_REASONS) } : {}),
        ...(chance(random, 0.15) ? { genderPlacementReason: pick(random, GENDER_PLACEMENT_REASONS) } : {}),
      };
    },
  ],
  [
    2,
    (state, random) => {
      const accepted = state.referrals.flatMap((referral) =>
        referral.destinations.flatMap((arm) => {
          if (arm.destination.kind !== "psychiatric_ward" || arm.state !== "accepted" || arm.withdrawnAt !== undefined)
            return [];
          const unitId = arm.acceptedUnitId ?? arm.destination.unitId;
          return unitId ? [{ referral, unitId }] : [];
        }),
      );
      const target = chance(random, 0.85) ? pick(random, accepted) : undefined;
      const referral = target?.referral ?? referralFor(state, random);
      const unitId = target?.unitId ?? (referral ? addressedUnit(state, random, referral) : undefined) ?? MISSING_ID;
      return {
        type: "HOLD_REFERRAL_BED",
        role: answeringRole(random),
        referralId: referral?.id ?? MISSING_ID,
        unitId,
        actingUnitId: unitId,
        bedNumber: bedOn(state, random, unitId),
      };
    },
  ],
  [
    1,
    // M11: lets go of a bed an accepted ward arm holds.
    (state, random) => {
      const held = state.referrals.flatMap((referral) =>
        referral.destinations.flatMap((arm) => {
          if (arm.destination.kind !== "psychiatric_ward" || arm.heldBedNumber === undefined) return [];
          return [{ referral, unitId: arm.acceptedUnitId ?? arm.destination.unitId }];
        }),
      );
      const target = chance(random, 0.85) ? pick(random, held) : undefined;
      const referral = target?.referral ?? referralFor(state, random);
      const unitId = target?.unitId ?? (referral ? addressedUnit(state, random, referral) : undefined) ?? MISSING_ID;
      return {
        type: "RELEASE_REFERRAL_BED",
        role: answeringRole(random),
        referralId: referral?.id ?? MISSING_ID,
        unitId,
        actingUnitId: unitId,
      };
    },
  ],
  [
    1,
    // D-334: the coordinator withdraws a ward's yes on a referral with no bed journey.
    (state, random) => {
      const accepted = state.referrals.filter((referral) =>
        referral.destinations.some(
          (arm) => arm.destination.kind === "psychiatric_ward" && arm.state === "accepted" && !arm.withdrawnAt,
        ),
      );
      const referral = (chance(random, 0.85) ? pick(random, accepted) : undefined) ?? referralFor(state, random);
      return {
        type: "WITHDRAW_REFERRAL_ACCEPTANCE",
        role: chance(random, 0.9) ? "coordinator" : answeringRole(random),
        referralId: referral?.id ?? MISSING_ID,
        reason: pick(random, STEP_BACK_REASONS),
      };
    },
  ],
  [
    2,
    (state, random) => {
      const referral = referralFor(state, random);
      if (!referral) return null;
      const community = chance(random, 0.2);
      const unitId = addressedUnit(state, random, referral);
      return {
        role: answeringRole(random),
        type: "DECLINE_REFERRAL",
        referralId: referral.id,
        destinationKind: community ? "community_team" : "psychiatric_ward",
        unitId,
        actingUnitId: unitId,
        waitlist: chance(random, 0.3),
        reason: community ? pick(random, COMMUNITY_DECLINE_REASONS) : pick(random, REFERRAL_DECLINE_REASONS),
      };
    },
  ],
  [
    1,
    (state, random) => {
      const referral = pick(random, state.referrals);
      return referral ? { type: "UNDO_REFERRAL_DECISION", referralId: referral.id } : null;
    },
  ],
  [
    1,
    (state, random) => {
      const referral = referralFor(state, random);
      return referral
        ? {
            type: "RECORD_REFERRER_WITHDRAWAL",
            referralId: referral.id,
            reason: pick(random, WARD_REQUEST_WITHDRAWAL_REASONS),
          }
        : null;
    },
  ],
  // The movement journey: refer, accept, pull, hand over, transport, arrive.
  [
    5,
    movementEvent("REFER_TO_UNITS", ["placement_requested", "destination_review"], (state, random, movement) => {
      const unitIds = new Set<string>();
      const count = int(random, 1, 3);
      for (let index = 0; index < count; index += 1) {
        const unit = unitFor(state, random, movement);
        if (unit) unitIds.add(unit.id);
      }
      return {
        unitIds: [...unitIds],
        ...(chance(random, 0.2) ? { overrideReason: pick(random, OVERRIDE_REASONS) } : {}),
        ...(chance(random, 0.3)
          ? { genderPlacementReason: pick(random, GENDER_PLACEMENT_REASONS), genderPlacementChecked: true }
          : {}),
      };
    }),
  ],
  [
    5,
    movementEvent("ACCEPT_IN_PRINCIPLE", awaitingWards, (state, random, movement) => {
      const unitId = pick(random, movement.referredUnitIds) ?? unitFor(state, random, movement)?.id;
      return {
        unitId,
        actingUnitId: unitId,
        ...(chance(random, 0.4) ? { bedNumber: bedOn(state, random, unitId) } : {}),
        ...(chance(random, 0.15) ? { overrideReason: pick(random, OVERRIDE_REASONS) } : {}),
      };
    }),
  ],
  [
    5,
    movementEvent("PULL_PATIENT", ["accepted_awaiting_bed"], (state, random, movement) => {
      const unitId = movementUnit(state, random, movement);
      return {
        unitId,
        actingUnitId: unitId,
        ...(chance(random, 0.5) ? { numConsulted: true } : {}),
        ...(chance(random, 0.2) ? { overrideReason: pick(random, OVERRIDE_REASONS) } : {}),
      };
    }),
  ],
  [
    2,
    movementEvent("DECLINE", awaitingWards, (state, random, movement) => {
      const unitId = pick(random, movement.referredUnitIds) ?? unitFor(state, random, movement)?.id;
      return { unitId, actingUnitId: unitId, reason: pick(random, DECLINE_REASONS) };
    }),
  ],
  [
    3,
    movementEvent(
      "HANDOVER_READY",
      (movement) => movement.stage === "pulled" && leg(movement) !== "none",
      (_state, random) => (chance(random, 0.5) ? { provider: pick(random, TRANSPORT_PROVIDERS) } : {}),
    ),
  ],
  [
    3,
    (state, random) => {
      const built = movementEvent(
        "BOOK_TRANSPORT",
        (movement) => movement.stage === "pulled" && leg(movement) === "none",
        (_state, inner) => ({
          provider: pick(inner, TRANSPORT_PROVIDERS),
          escortRequired: chance(inner, 0.5),
          cadNumber: `CAD${int(inner, 1000, 9999)}`,
          transportLegalStatus: pick(inner, TRANSPORT_LEGAL_STATUSES),
          estimatedAt: currentNow + int(inner, 10, 600),
        }),
      )(state, random);
      // The sending side books transport, never the receiving ward.
      if (built) delete built.actingUnitId;
      return built;
    },
  ],
  [2, movementEvent("TRANSPORT_ACCEPTED", (movement) => leg(movement) === "requested")],
  [2, movementEvent("TRANSPORT_EN_ROUTE", (movement) => leg(movement) === "accepted")],
  // Item 5 (30 Nov 2026 rulings): collection needs the identity check.
  [
    3,
    movementEvent(
      "PATIENT_COLLECTED",
      (movement) => leg(movement) === "en route",
      () => ({ identityChecked: true }),
    ),
  ],
  [
    6,
    movementEvent(
      "PATIENT_ARRIVED",
      (movement) => movement.stage === "moving" || (movement.stage === "pulled" && leg(movement) === "none"),
    ),
  ],
  [
    1,
    movementEvent("RECORD_TRANSPORT_NEED", ["pulled", "handover_ready"], (_state, random) => ({
      needed: chance(random, 0.5),
    })),
  ],
  // Stepping back and releasing: the paths that hand a bed back.
  [
    3,
    movementEvent("RELEASE_PULL", ["pulled", "handover_ready", "moving"], (_state, random) => ({
      reason: pick(random, RELEASE_PULL_REASONS),
    })),
  ],
  [
    1,
    movementEvent("EXTEND_PULL", ["pulled"], (_state, random) => ({
      minutes: pick(random, PULL_HOLD_EXTENSION_MINUTES),
    })),
  ],
  [
    1,
    movementEvent("RELEASE_AND_REOPEN_SEARCH", ["pulled", "handover_ready", "moving"], (_state, random) => ({
      reason: pick(random, RELEASE_PULL_REASONS),
    })),
  ],
  [
    2,
    movementEvent("CANCEL_TRANSPORT", ["handover_ready", "moving"], (_state, random) => ({
      reason: pick(random, CANCEL_TRANSPORT_REASONS),
    })),
  ],
  [
    1,
    movementEvent("STOP_TRANSPORT", ["moving"], (_state, random) => ({
      reason: pick(random, STOP_TRANSPORT_REASONS),
      whereabouts: pick(random, TRANSPORT_WHEREABOUTS),
    })),
  ],
  // CAD to follow (27 Oct 2026): a CAD number added to a live job, refused when it already has one.
  [
    1,
    movementEvent("RECORD_TRANSPORT_CAD", ["handover_ready", "moving"], (_state, random) => ({
      cadNumber: `CAD${int(random, 1000, 9999)}`,
    })),
  ],
  // Audit 24-1 E-19: STOP_TRANSPORT closes the journey but keeps its bed held, and `movementFor`
  // only looks at open journeys, so most draws aim at a stopped journey that still holds a bed.
  [
    1,
    (state, random) => {
      const stopped = state.movements.filter(
        (movement) =>
          movement.transport?.stoppedAt !== undefined &&
          (movement.admissionId !== undefined ||
            movement.blocker === STAGE_TRANSITION_BLOCKERS.transportStoppedAwaitingRelease),
      );
      const movement = chance(random, 0.7) ? pick(random, stopped) : undefined;
      if (movement) return { type: "RELEASE_HELD_BED", movementId: movement.id, actingUnitId: movement.acceptedUnitId };
      return movementEvent("RELEASE_HELD_BED", ["pulled", "handover_ready", "moving"])(state, random);
    },
  ],
  [
    1,
    movementEvent("RECORD_DIVERSION", ["moving"], (_state, random) => ({
      reason: pick(random, DIVERSION_REASONS),
      place: pick(random, TRANSPORT_WHEREABOUTS),
    })),
  ],
  // Only a journey listed as lost can be found, and stopping it closes it, so most draws aim at one.
  [
    1,
    (state, random) => {
      const lost = state.movements.filter((each) => isLostOnTheWay(each, state.admissions));
      const movement = chance(random, 0.7) ? pick(random, lost) : undefined;
      const place = pick(random, FOUND_PLACES);
      if (movement) return { type: "RECORD_FOUND_AFTER_TRANSPORT", movementId: movement.id, place };
      return movementEvent("RECORD_FOUND_AFTER_TRANSPORT", undefined, () => ({ place }))(state, random);
    },
  ],
  [1, movementEvent("RELEASE_DIVERTED_BED", ["moving", "pulled"])],
  [
    2,
    movementEvent("STEP_BACK_STAGE", undefined, (_state, random, movement) => {
      const index = MOVEMENT_STAGES.indexOf(movement.stage);
      return {
        to: MOVEMENT_STAGES[int(random, 0, Math.max(0, index - 1))],
        reason: pick(random, STEP_BACK_REASONS),
      };
    }),
  ],
  [
    1,
    movementEvent("WITHDRAW_ACCEPTANCE", ["accepted_awaiting_bed", "pulled"], (_state, random) => ({
      reason: pick(random, STEP_BACK_REASONS),
    })),
  ],
  [1, movementEvent("WITHDRAW_REFERRAL", ["destination_review", "accepted_awaiting_bed"])],
  [
    1,
    movementEvent("WITHDRAW_WARD_REQUEST", awaitingWards, (state, random, movement) => ({
      unitId: pick(random, movement.referredUnitIds) ?? unitFor(state, random, movement)?.id,
      reason: pick(random, WARD_REQUEST_WITHDRAWAL_REASONS),
    })),
  ],
  [1, movementEvent("UNDO_REFER_TO_UNITS", ["destination_review"])],
  [
    1,
    (state, random) => {
      // Aimed at the subject its gate needs (E-19): the newest acceptance still holding its undo
      // record, from the role and ward that accepted. Otherwise any accepted movement, as before.
      // Aimed on 26 Oct 2026, when adding the SET_BED_CLOSED builder shifted the random runs.
      const record = [...(state.undoRecords ?? [])]
        .reverse()
        .find((entry) => entry.kind === "step" && entry.undoType === "UNDO_ACCEPT_IN_PRINCIPLE");
      if (record?.kind !== "step" || chance(random, 0.3))
        return movementEvent("UNDO_ACCEPT_IN_PRINCIPLE", ["accepted_awaiting_bed", "pulled"])(state, random);
      return {
        type: "UNDO_ACCEPT_IN_PRINCIPLE",
        role: record.role,
        movementId: record.subjectId,
        ...(record.unitId ? { actingUnitId: record.unitId } : {}),
      };
    },
  ],
  [1, movementEvent("UNDO_TRANSPORT_STEP", ["handover_ready", "moving"])],
  [1, movementEvent("UNDO_ED_STEP")],
  [
    1,
    (state, random) => {
      // Left the department follows a recorded ED outcome, which may already have closed the journey.
      const movement = chance(random, 0.04)
        ? undefined
        : prefer(random, state.movements, (m) => m.edOutcome !== undefined && m.leftDepartmentAt === undefined);
      return { type: "RECORD_LEFT_DEPARTMENT", movementId: id(movement) };
    },
  ],
  [
    1,
    movementEvent("RECORD_ED_OUTCOME", ["placement_requested"], (_state, random) => ({
      outcome: pick(random, ["for_discharge", "for_community_follow_up"]),
    })),
  ],
  [
    1,
    movementEvent("RECORD_MOVEMENT_GENDER", undefined, (_state, random) => ({
      gender: pick(random, REFERRAL_GENDERS),
    })),
  ],
  [
    1,
    movementEvent("CHANGE_URGENCY", undefined, (_state, random) => ({
      urgency: int(random, 1, 3),
      reason: pick(random, URGENCY_CHANGE_REASONS),
    })),
  ],
  [
    1,
    movementEvent("CHANGE_LEGAL_STATUS", undefined, (_state, random) => ({
      legalStatus: pick(random, LEGAL_STATUSES),
      reason: pick(random, LEGAL_STATUS_CHANGE_REASONS),
    })),
  ],
  [
    1,
    movementEvent("FLAG_MOVEMENT_URGENT", undefined, (_state, random) => ({
      reason: pick(random, URGENT_MARK_REASONS),
    })),
  ],
  [1, movementEvent("RAISE_PULL_NOW", ["accepted_awaiting_bed"])],
  // CLD turnaround priority (handover, 17 Oct 2026): a coordinator prefers a unit whose CLD-ready
  // admission or confirmed departure will free a bed. The reducer derives the source itself.
  // Audit 24-1 E-19: its four gates (a waiting, unplaced movement, a unit with a turnaround source,
  // an open request to that unit and passing gates) almost never meet by chance, so most draws aim
  // at a pair the engine's own helpers say qualifies. The rest send a random unit for the refusals.
  [
    1,
    (state, random) => {
      const pair = chance(random, 0.7) ? turnaroundPair(state, random) : undefined;
      if (pair)
        return { type: "FLAG_MOVEMENT_TURNAROUND_PRIORITY", movementId: pair.movement.id, unitId: pair.unit.id };
      return movementEvent("FLAG_MOVEMENT_TURNAROUND_PRIORITY", undefined, (current, inner) => ({
        unitId: pick(inner, current.units)?.id,
      }))(state, random);
    },
  ],
  [
    1,
    (state, random) => {
      const referral = pick(random, state.referrals);
      return referral
        ? {
            type: "FLAG_REFERRAL_TURNAROUND_PRIORITY",
            referralId: referral.id,
            unitId: addressedUnit(state, random, referral),
          }
        : null;
    },
  ],
  // People in beds: leaving, placement, leave beds, absences and the ED trip.
  [
    4,
    admissionEvent("RECORD_LEAVING", ["occupied"], (_state, random) => ({
      leavingDestination: pick(random, LEAVING_DESTINATIONS)?.id,
    })),
  ],
  [
    2,
    (state, random) => {
      const admission = admissionFor(state, random, ["occupied"]);
      if (!admission) return null;
      return {
        type: "RECORD_PATIENT_DISCHARGE",
        admissionId: admission.id,
        actingUnitId: admission.unitId,
        patientId: admission.patientId ?? MISSING_ID,
        expectedGeneration: state.worldGeneration,
        expectedRevision: state.dischargeRevisions[admission.id] ?? 0,
        leavingDestination: pick(random, LEAVING_DESTINATIONS)?.id,
      };
    },
  ],
  [2, admissionEvent("UNDO_DEPARTURE", ["departed"])],
  [
    4,
    (state, random) => {
      const current = state.admissions.filter((stay) => stay.state === "pulled" || stay.state === "occupied");
      // A bed held on the stay's ward for another open journey or an accepted referral not yet
      // arrived there (as `heldBedRefusal` reads them): the placement that must be refused.
      const heldFor = (stay: (typeof current)[number]) =>
        [
          ...state.movements
            .filter(
              (movement) =>
                movement.closure === undefined &&
                movement.acceptedUnitId === stay.unitId &&
                movement.admissionId !== stay.id,
            )
            .map((movement) => movement.heldBedNumber),
          ...state.referrals
            .filter(
              (referral) =>
                !state.movements.some(
                  (movement) =>
                    movement.referralId === referral.id &&
                    movement.stage === "arrived" &&
                    movement.acceptedUnitId === stay.unitId,
                ),
            )
            .flatMap((referral) => referral.destinations)
            .filter(
              (arm) =>
                arm.state === "accepted" &&
                arm.destination.kind === "psychiatric_ward" &&
                (arm.acceptedUnitId ?? arm.destination.unitId) === stay.unitId,
            )
            .map((arm) => arm.heldBedNumber),
        ].filter((bed): bed is number => bed !== undefined);
      const nearHeld = current.filter((stay) => heldFor(stay).length > 0);
      // A pulled stay of a journey in transit, so a later stop of that transport leaves a numbered
      // bed held (the stopped-transport hold rule).
      const inTransit = current.filter(
        (stay) =>
          stay.state === "pulled" &&
          state.movements.some((movement) => movement.admissionId === stay.id && movement.stage === "moving"),
      );
      const roll = random();
      const admission =
        nearHeld.length > 0 && roll < 0.4
          ? pick(random, nearHeld)
          : inTransit.length > 0 && roll < 0.6
            ? pick(random, inTransit)
            : admissionFor(state, random, ["occupied", "pulled"]);
      if (!admission) return null;
      const held = heldFor(admission);
      // Otherwise often aim at a bed another stay is already in.
      const occupied = current
        .filter((other) => other.unitId === admission.unitId)
        .map((other) => other.bedNumber)
        .filter((bed): bed is number => bed !== undefined);
      return {
        type: "PLACE_IN_BED",
        admissionId: admission.id,
        actingUnitId: admission.unitId,
        bedNumber:
          held.length > 0 && roll < 0.4
            ? pick(random, held)
            : occupied.length > 0 && chance(random, 0.4)
              ? pick(random, occupied)
              : bedOn(state, random, admission.unitId),
      };
    },
  ],
  [2, admissionEvent("UNDO_PLACE_IN_BED", ["occupied", "pulled"])],
  [
    2,
    (state, random) => {
      const admission = admissionFor(state, random, ["occupied"]);
      if (!admission) return null;
      const expectedReturn = currentNow + int(random, 60, 2880);
      return {
        type: "RECORD_LEAVE_BED",
        unitId: admission.unitId,
        actingUnitId: admission.unitId,
        admissionId: admission.id,
        expectedReturn,
        ...(chance(random, 0.3) ? { kind: pick(random, ["off_ward", "medical_trip"]) } : {}),
        // #101: the optional authority tick, read off a value already drawn so the seeded runs keep
        // their random stream.
        ...(expectedReturn % 3 === 0 ? { psychiatristAuthorised: expectedReturn % 2 === 0 } : {}),
      };
    },
  ],
  [
    2,
    (state, random) => {
      const leaveBed = pick(random, state.leaveBeds);
      return leaveBed ? { type: "END_LEAVE_BED", leaveBedId: leaveBed.id, actingUnitId: leaveBed.unitId } : null;
    },
  ],
  [1, admissionEvent("RECORD_ABSENT_WITHOUT_LEAVE", ["occupied"])],
  [1, admissionEvent("UNDO_ABSENT_WITHOUT_LEAVE", ["occupied"])],
  [1, admissionEvent("RECORD_AWAY_AT_EMERGENCY_DEPARTMENT", ["occupied"])],
  [
    1,
    (state, random) => {
      const stay = stayFor(state, random, (candidate) => candidate.awayAtEmergencyDepartmentSince !== null);
      // Item 18: on alternate calls (by the refusal count, never a fresh draw, so the seeded runs keep
      // their random stream), or with nobody away at an ED, Collected for the first stay waiting for transport.
      const waiting =
        stay && state.rejections.length % 2 === 1
          ? undefined
          : state.admissions.find((candidate) => candidate.waitingForTransport);
      if (waiting) return { type: "MARK_TRANSPORT_COLLECTED", admissionId: waiting.id, actingUnitId: waiting.unitId };
      return {
        type: "RECORD_RETURNED_FROM_EMERGENCY_DEPARTMENT",
        admissionId: id(stay),
        actingUnitId: stay?.unitId ?? MISSING_ID,
      };
    },
  ],
  // Bed releases and the capacity figures a ward confirms.
  [
    2,
    (state, random) => {
      const admission = admissionFor(state, random, ["occupied"]);
      if (!admission) return null;
      return {
        type: "FLAG_BED_RELEASE",
        unitId: admission.unitId,
        actingUnitId: admission.unitId,
        admissionId: admission.id,
        waitingOn: pick(random, BED_RELEASE_WAITING_ON),
        expectedAt: currentNow + int(random, 30, 1440),
        ...(chance(random, 0.2) ? { blocker: pick(random, BED_RELEASE_BLOCKERS) } : {}),
      };
    },
  ],
  [2, bedReleaseEvent("CONFIRM_BED_RELEASE")],
  [1, bedReleaseEvent("REVERT_BED_RELEASE", (_state, random) => ({ waitingOn: pick(random, BED_RELEASE_WAITING_ON) }))],
  [1, bedReleaseEvent("BLOCK_BED_RELEASE", (_state, random) => ({ blocker: pick(random, BED_RELEASE_BLOCKERS) }))],
  [1, bedReleaseEvent("CLEAR_BED_RELEASE_BLOCK")],
  [
    1,
    bedReleaseEvent("SEND_RELEASE_SUPPORT_NOTICE", (_state, random) => ({
      service: pick(random, ["pharmacy", "transport", "cleaning"] as const),
    })),
  ],
  // Closing-the-loop package B (24 Oct 2026): discharge logistics on a live release.
  [
    1,
    bedReleaseEvent("RECORD_DISCHARGE_DEPENDENCY", (_state, random) => ({
      kind: pick(random, ["pharmacy", "transport", "destination", "community_follow_up", "other"] as const),
      owner: pick(random, ["ward", "pharmacy", "patient_transport", "social_work", "community_team"] as const),
      state: pick(random, ["outstanding", "done", "not_needed"] as const),
    })),
  ],
  [
    0.5,
    bedReleaseEvent("RECORD_DISCHARGE_PLAN_CHANGE", (_state, random) =>
      chance(random, 0.5)
        ? { expectedAt: int(random, 0, 4000) }
        : { leavingDestination: pick(random, ["discharged-to-the-community", "moved-to-residential-care"] as const) },
    ),
  ],
  [
    0.5,
    movementEvent("RECORD_ARRIVAL_CHECK", undefined, (_state, random) => ({
      check: pick(random, ["contraband_search", "medication_chart"] as const),
      done: chance(random, 0.8),
    })),
  ],
  [
    3,
    (state, random) => {
      const unit = pick(random, state.units);
      if (!unit) return null;
      // Mostly in range, sometimes just outside it, to exercise the refusal.
      const value = chance(random, 0.1) ? pick(random, [-1, unit.beds + 1]) : int(random, 0, unit.beds);
      const revision = unit.allocatable.revision ?? 0;
      return {
        type: "CONFIRM_CAPACITY",
        unitId: unit.id,
        actingUnitId: unit.id,
        value,
        expectedRevision: chance(random, 0.9) ? revision : revision + 1,
      };
    },
  ],
  // Planned admissions: a booking holds no bed until it is converted.
  [
    2,
    (state, random) => {
      const unit = pick(random, state.units);
      if (!unit) return null;
      // Mostly patients with no bed yet, since a patient in a bed is refused a booking.
      const inBed = new Set(
        state.admissions
          .filter((stay) => stay.state === "pulled" || stay.state === "occupied")
          .map((stay) => stay.patientId),
      );
      const free = state.patients.filter((candidate) => !inBed.has(candidate.id));
      const patient = chance(random, 0.7) ? pick(random, chance(random, 0.8) ? free : state.patients) : undefined;
      return {
        type: "BOOK_PLANNED_ADMISSION",
        calendarDate: "2026-10-15",
        patientId: patient?.id ?? null,
        initials: patient ? null : "AB",
        sex: pick(random, ["Female", "Male"]),
        reason: pick(random, PLANNED_ADMISSION_REASONS),
        unitId: unit.id,
        actingUnitId: unit.id,
        expectedArrivalAt: currentNow + int(random, 0, 2880),
        expectedStayDays: int(random, 1, 21),
        legalStatus: pick(random, LEGAL_STATUSES),
        ageBand: unit.cohort,
      };
    },
  ],
  [
    1,
    (state, random) => {
      // With no booking it still sends, naming a missing one, so a sweep step always covers it.
      const booking = pick(random, state.plannedAdmissions);
      const unitId = booking?.unitId ?? id(pick(random, state.units));
      return {
        type: "CANCEL_PLANNED_ADMISSION",
        plannedAdmissionId: booking?.id ?? MISSING_ID,
        unitId,
        actingUnitId: unitId,
        reason: pick(random, PLANNED_ADMISSION_CANCEL_REASONS),
      };
    },
  ],
  [
    3,
    (state, random) => {
      const booked = state.plannedAdmissions.filter((booking) => booking.state === "booked");
      const booking = pick(random, booked.length > 0 ? booked : state.plannedAdmissions);
      return booking
        ? {
            type: "CONVERT_PLANNED_ADMISSION",
            plannedAdmissionId: booking.id,
            unitId: booking.unitId,
            actingUnitId: booking.unitId,
          }
        : null;
    },
  ],
  // The clock and the world.
  [2, (_state, random) => ({ type: "ADVANCE_CLOCK", minutes: int(random, 1, 240) })],
  [0.2, () => ({ type: "RESET_SCENARIO" })],
  [0.2, (_state, random) => ({ type: "SET_SCENARIO", scenario: pick(random, WARD_SCENARIOS) })],
];

/* ------------------------------------------------------------------------------------------------
 * Audit 2, E-19: builders for every other event in EVENT_ROLE, so the random run reaches the whole
 * event table and not only the bed-moving core above. Each draws its subject from the current
 * state (a unit, stay, movement, referral, notice, alert, undo record or inbox row that exists) and
 * every chosen value from the model's own closed lists. When no subject exists the builder still
 * sends the event against an invented id, so the refusal is exercised and the type is counted.
 * Typed text is short and synthetic.
 * --------------------------------------------------------------------------------------------- */

const SYNTHETIC_NOTE = "Synthetic note";
const SITE_CODES = ["SCGH", "RPH", "FSH"] as const;
const id = (record: { id: string } | undefined) => record?.id ?? MISSING_ID;
const someOf = <T>(random: Random, items: readonly T[], max = 3): T[] => {
  const chosen = new Set<T>();
  const count = int(random, 1, Math.min(max, items.length));
  for (let index = 0; index < count; index += 1) {
    const item = pick(random, items);
    if (item !== undefined) chosen.add(item);
  }
  return [...chosen];
};
const stays = (state: WardFlowState, test: (stay: WardFlowState["admissions"][number]) => boolean) =>
  state.admissions.filter(test);
/** Mostly a stay that passes `test`, sometimes any stay, sometimes none. */
function stayFor(state: WardFlowState, random: Random, test: (stay: WardFlowState["admissions"][number]) => boolean) {
  if (chance(random, 0.04)) return undefined;
  const fitting = stays(state, test);
  return fitting.length > 0 && chance(random, 0.85) ? pick(random, fitting) : pick(random, state.admissions);
}
const occupied = (stay: WardFlowState["admissions"][number]) => stay.state === "occupied";
/** Mostly an item that passes `test`, otherwise any item of the list. */
function prefer<T>(random: Random, items: readonly T[], test: (item: T) => boolean): T | undefined {
  const fitting = items.filter(test);
  return fitting.length > 0 && chance(random, 0.85) ? pick(random, fitting) : pick(random, items);
}
const alerts = (state: WardFlowState) => (Array.isArray(state.broadcastAlerts) ? state.broadcastAlerts : []);
/** A stay's discharge-record fields: the revision and generation the screen would hold. */
const recordFields = (state: WardFlowState, random: Random, stay: WardFlowState["admissions"][number] | undefined) => ({
  admissionId: id(stay),
  actingUnitId: stay?.unitId ?? MISSING_ID,
  patientId: stay?.patientId ?? MISSING_ID,
  expectedGeneration: chance(random, 0.95) ? state.worldGeneration : state.worldGeneration + 1,
  expectedRevision: (stay ? (state.dischargeRevisions[stay.id] ?? 0) : 0) + (chance(random, 0.95) ? 0 : 1),
});

/** An inbox row id: a category prefix and the record it names (sometimes a stale one). */
function inboxIdFor(state: WardFlowState, random: Random): string {
  // The overdue Pull now row (audit M2, D-210 (Josh, 14 Nov 2026)) is drawn only with the pull route
  // on, so adding its category does not move the seeded runs other tests pin.
  const categories = Object.values(INBOX_CATEGORIES).filter(
    (candidate) => currentPullRoute || candidate !== INBOX_CATEGORIES.pull_now_overdue,
  );
  const category = pick(random, categories)!;
  const prefix = category.idPrefix;
  const subject =
    prefix === INBOX_CATEGORIES.support_notification_discharge.idPrefix ||
    prefix === INBOX_CATEGORIES.absent_without_leave.idPrefix
      ? id(pick(random, state.admissions))
      : prefix === INBOX_CATEGORIES.planned_arrival_overdue.idPrefix
        ? id(pick(random, state.plannedAdmissions))
        : prefix === INBOX_CATEGORIES.duplicate_bed_request.idPrefix
          ? (pick(random, state.patients)?.id ?? MISSING_ID)
          : prefix === INBOX_CATEGORIES.bed_held_elsewhere.idPrefix
            ? id(pick(random, state.referrals))
            : id(pick(random, state.movements));
  return `${prefix}${chance(random, 0.95) ? subject : MISSING_ID}`;
}
const inboxEvent =
  (type: WardFlowEvent["type"], fromKeys?: (state: WardFlowState) => Record<string, unknown>): Builder =>
  (state, random) => {
    const known = fromKeys ? Object.keys(fromKeys(state) ?? {}) : [];
    const inboxItemId = known.length > 0 && chance(random, 0.8) ? pick(random, known)! : inboxIdFor(state, random);
    return { type, inboxItemId };
  };

/** The field an undo record's subject lives in: movement, referral or stay, else the network. */
function undoSubjectField(state: WardFlowState, subjectId: string): Record<string, string | number> {
  // Tier 1 item 6 (4 Nov 2026): bed, leave, booking and patient subjects carry a prefix.
  const [prefix, ...rest] = subjectId.split(":");
  if (prefix === "leave") return { leaveBedId: rest.join(":") };
  if (prefix === "planned") return { plannedAdmissionId: rest.join(":") };
  if (prefix === "patient") return { patientId: rest.join(":") };
  // Bug-hunt card 4 (7 Dec 2026): stay-level bed steps are filed as `<kind>:<admission id>`.
  if (
    prefix === "leave-start" ||
    prefix === "hold-up" ||
    prefix === "discharge-date" ||
    prefix === "seclusion-start" ||
    prefix === "weekend-review" ||
    prefix === "stay-escalation"
  )
    return { admissionId: rest.join(":"), stayStep: prefix };
  if (prefix === "bed" && rest.length >= 2)
    return { unitId: rest.slice(0, -1).join(":"), bedNumber: Number(rest.at(-1)) };
  if (state.movements.some((movement) => movement.id === subjectId)) return { movementId: subjectId };
  if (state.referrals.some((referral) => referral.id === subjectId)) return { referralId: subjectId };
  if (state.admissions.some((stay) => stay.id === subjectId)) return { admissionId: subjectId };
  return {};
}

/** H-0150: a bed meeting action's Undo record is filed as `<subject id>:<action>`. */
function bedMeetingUndoFields(state: WardFlowState, subjectId: string): Record<string, unknown> {
  const cut = subjectId.lastIndexOf(":");
  const id = subjectId.slice(0, cut);
  const kind = state.admissions.some((stay) => stay.id === id) ? "admission" : "movement";
  return { subject: { kind, id }, action: subjectId.slice(cut + 1) };
}

/** A legal form code for a movement: mostly one the model recognises, now and then 5B over a 5A. */
const formCodeFor = (random: Random, movement: Movement) =>
  movement.legalForm?.code === "5A" && chance(random, 0.6) ? "5B" : pick(random, LEGAL_CLOCK_FORM_CODES)!;

const DIRECTORY_ENTRIES = buildOnCallDirectory();

const MORE_BUILDERS: readonly (readonly [weight: number, builder: Builder])[] = [
  // Ward closure: a bed-relevant gate (the shortlist, acceptance and the pull honour it).
  [
    2,
    (state, random) => {
      const unit = prefer(random, state.units, (candidate) => !candidate.isClosed);
      return {
        type: "CLOSE_WARD_TO_ADMISSIONS",
        unitId: id(unit),
        actingUnitId: id(unit),
        reason: pick(random, WARD_CLOSURE_REASON_IDS),
        ...(chance(random, 0.4) ? { until: currentNow + pick(random, WARD_REOPEN_AFTER_HOURS)! * 60 } : {}),
      };
    },
  ],
  [
    1.5,
    (state, random) => {
      const unit = prefer(random, state.units, (candidate) => Boolean(candidate.isClosed));
      return { type: "REOPEN_WARD_TO_ADMISSIONS", unitId: id(unit), actingUnitId: id(unit) };
    },
  ],
  // Ward wait list (9 Nov 2026): ready for next patient, or its cancel, on an open ward.
  [
    1,
    (state, random) => {
      const unit = prefer(random, state.units, (candidate) => !candidate.isClosed);
      return {
        type: "MARK_WARD_READY_FOR_NEXT",
        unitId: id(unit),
        actingUnitId: id(unit),
        ...(unit?.readyForNextAt !== undefined && chance(random, 0.5) ? { cancel: true as const } : {}),
      };
    },
  ],
  // H-0978 / WS-15: one exact bed closed or reopened. Stays fill the lowest beds first (`seatStays`),
  // so a close aims at the top beds of a ward with a Ready bed; a reopen at a bed already closed.
  [
    1.5,
    (state, random) => {
      const stillClosed = (unit: (typeof state.units)[number]) =>
        (unit.closedBeds ?? []).filter((mark) => mark.reopenedAt === undefined);
      const marked = state.units.filter((unit) => stillClosed(unit).length > 0);
      if (marked.length > 0 && chance(random, 0.4)) {
        const unit = pick(random, marked)!;
        const bedNumber = pick(random, stillClosed(unit))!.bedNumber;
        return { type: "SET_BED_CLOSED", unitId: unit.id, actingUnitId: unit.id, bedNumber, closed: false };
      }
      const unit = prefer(
        random,
        state.units,
        (candidate) => !candidate.isClosed && Math.min(candidate.allocatable.value, candidate.empty.value) > 1,
      );
      const beds = unit?.beds ?? 1;
      return {
        type: "SET_BED_CLOSED",
        unitId: id(unit),
        actingUnitId: id(unit),
        bedNumber: beds - int(random, 0, Math.min(2, beds - 1)),
        closed: true,
        // Item 6: a review time rides with a chosen reason, with no extra draw, so the runs aimed
        // before it was added stay where they were.
        ...(chance(random, 0.5)
          ? { reason: pick(random, WARD_CLOSURE_REASON_IDS), reviewAt: currentNow + WARD_REOPEN_AFTER_HOURS[0] * 60 }
          : {}),
      };
    },
  ],
  // Bed releases, preparation and the discharge facts a ward records on a stay.
  [
    1.5,
    (state, random) => {
      const release = prefer(random, state.bedReleases, (candidate) => candidate.state === "discharged");
      return {
        type: "SET_BED_PREPARATION",
        releaseId: id(release),
        actingUnitId: release?.unitId ?? MISSING_ID,
        preparing: chance(random, 0.5),
        ...(chance(random, 0.5) ? { note: pick(random, BED_PREPARATION_NOTES) } : {}),
      };
    },
  ],
  [
    1,
    (state, random) => {
      const stay = stayFor(state, random, occupied);
      return {
        type: "UPDATE_EXPECTED_DISCHARGE",
        admissionId: id(stay),
        actingUnitId: stay?.unitId ?? MISSING_ID,
        expectedDischargeAt: currentNow + int(random, 60, 10_000),
      };
    },
  ],
  [
    1,
    (state, random) => {
      const stay = stayFor(state, random, occupied);
      return {
        type: "RECORD_OBSERVATION_LEVEL",
        target: { kind: "admission", admissionId: id(stay), actingUnitId: stay?.unitId ?? MISSING_ID },
        observation: observationAt(pick(random, OBSERVATION_LEVELS) ?? "general"),
      };
    },
  ],
  [
    1,
    (state, random) => {
      const stay = stayFor(state, random, occupied);
      return {
        type: "RECORD_STAY_DISCHARGE_BLOCKER",
        admissionId: id(stay),
        actingUnitId: stay?.unitId ?? MISSING_ID,
        blocker: pick(random, BED_RELEASE_BLOCKERS),
      };
    },
  ],
  [
    1,
    (state, random) => {
      const stay = stayFor(state, random, (candidate) => occupied(candidate) && Boolean(candidate.blockReason));
      return {
        type: "CLEAR_STAY_DISCHARGE_BLOCKER",
        admissionId: id(stay),
        actingUnitId: stay?.unitId ?? MISSING_ID,
        ...(chance(random, 0.5) ? { reason: pick(random, DISCHARGE_DELAY_CLEAR_REASONS) } : {}),
      };
    },
  ],
  [
    1,
    (state, random) => {
      const stay = stayFor(state, random, occupied);
      return {
        type: "SET_STEP_DOWN_CANDIDATE",
        admissionId: id(stay),
        actingUnitId: stay?.unitId ?? MISSING_ID,
        stepDownCandidate: chance(random, 0.5),
      };
    },
  ],
  [
    1,
    (state, random) => {
      const stay = stayFor(state, random, occupied);
      return {
        type: "RECORD_WARD_DIAGNOSIS",
        admissionId: id(stay),
        actingUnitId: stay?.unitId ?? MISSING_ID,
        block: chance(random, 0.5) ? "F20–F29" : "F30–F39",
      };
    },
  ],
  // Features 37 and 13 (9 Nov 2026): a discharge checklist tick and a community follow-up reply.
  [
    1,
    (state, random) => {
      const stay = stayFor(state, random, occupied);
      return {
        type: "RECORD_DISCHARGE_CHECK",
        admissionId: id(stay),
        actingUnitId: stay?.unitId ?? MISSING_ID,
        item: pick(random, ["community_follow_up", "medicines", "carer_told", "gp_letter"] as const),
        state: pick(random, ["done", "not_needed", "outstanding"] as const),
      };
    },
  ],
  [
    1,
    (state, random) => {
      const stay = stayFor(state, random, occupied);
      const reply = pick(random, ["awaiting", "accepted", "declined"] as const);
      // The team the stay was referred to, when it has one, so a community reply can be accepted.
      const team =
        (stay && COMMUNITY_TEAM_PAGES.find((page) => admissionBelongsToTeam(stay, page, state.referrals))) ??
        pick(random, COMMUNITY_TEAM_PAGES);
      return {
        type: "RECORD_FOLLOW_UP_REPLY",
        admissionId: id(stay),
        actingTeamId: team?.id ?? MISSING_ID,
        reply,
        ...(reply === "declined" ? { declineReason: "Outside catchment" as const } : {}),
      };
    },
  ],
  [
    1,
    (state, random) => {
      const stay = stayFor(state, random, occupied);
      return {
        type: "MARK_WEEKEND_DISCHARGE_REVIEWED",
        admissionId: id(stay),
        actingUnitId: stay?.unitId ?? MISSING_ID,
        // As the card sends it: this weekend's first midnight; now and then one out of reach, refused.
        weekendStart: chance(random, 0.85)
          ? upcomingWeekendWindow(currentNow, perthMidnight(2026, 10, 12)).start
          : currentNow + 8 * 1440,
      };
    },
  ],
  [
    1,
    (state, random) => {
      // 22d: prefer a stay already past its escalation point, so the tap is accepted now and then.
      const late = state.admissions.filter(
        (admission) =>
          admission.state === "occupied" &&
          admission.expectedDischargeAt !== null &&
          currentNow > admission.expectedDischargeAt + 72 * 60,
      );
      const stay = late.length > 0 && chance(random, 0.8) ? pick(random, late) : stayFor(state, random, occupied);
      return {
        type: "MARK_STAY_ESCALATED",
        admissionId: id(stay),
        actingUnitId: stay?.unitId ?? MISSING_ID,
        escalatedTo: pick(random, ["bed_manager", "executive", "coordinator"] as const),
      };
    },
  ],
  [
    1,
    (state, random) => {
      const stay = stayFor(state, random, occupied);
      return {
        type: "RECORD_CHIEF_PSYCHIATRIST_NOTIFIED",
        admissionId: id(stay),
        actingUnitId: stay?.unitId ?? MISSING_ID,
        // Item 4: a typed time at or before now; now and then one later than now, refused.
        notifiedAt: chance(random, 0.85) ? currentNow - 30 : currentNow + 60,
      };
    },
  ],
  [
    1,
    (state, random) => {
      const stay = stayFor(state, random, occupied);
      const roll = random();
      return {
        type: "SET_DISCHARGE_BARRIER",
        admissionId: id(stay),
        actingUnitId: stay?.unitId ?? MISSING_ID,
        barrier: roll < 0.15 ? null : roll < 0.3 ? "None" : pick(random, DISCHARGE_BARRIERS),
      };
    },
  ],
  [
    1,
    (state, random) => {
      const stay = stayFor(state, random, occupied);
      return {
        type: "SET_CLINICALLY_READY",
        admissionId: id(stay),
        actingUnitId: stay?.unitId ?? MISSING_ID,
        ready: chance(random, 0.2)
          ? null
          : {
              // Now and then a day still to come, which is refused.
              since: chance(random, 0.1) ? currentNow + 1440 : (stay?.arrivedAt ?? 0),
              reason: pick(random, DELAYED_DISCHARGE_REASONS),
            },
      };
    },
  ],
  [
    1,
    (state, random) => {
      const stay = stayFor(state, random, occupied);
      return {
        type: "SET_HOLD_UP_CHASE",
        admissionId: id(stay),
        actingUnitId: stay?.unitId ?? MISSING_ID,
        owner: chance(random, 0.2) ? null : pick(random, DELAY_OWNERS),
        // Now and then a day already gone, which is refused.
        chaseBy: chance(random, 0.3) ? null : currentNow + (chance(random, 0.1) ? -2880 : 1440),
      };
    },
  ],
  [
    1,
    (state, random) => {
      const stay = stayFor(state, random, occupied);
      const current = stay?.dischargeCriteria?.items.map((item) => item.criterion) ?? [];
      // The treating psychiatrist sets a list; afterwards the ward ticks one item met or not met.
      if (current.length > 0 && chance(random, 0.6)) {
        return {
          type: "SET_DISCHARGE_CRITERIA",
          admissionId: id(stay),
          actingUnitId: stay?.unitId ?? MISSING_ID,
          criteria: current,
          met: [],
          setByTreatingPsychiatrist: false,
          tick: { criterion: pick(random, current)!, met: chance(random, 0.7) },
        };
      }
      const criteria = chance(random, 0.1) ? null : someOf(random, DISCHARGE_CRITERIA, 4);
      return {
        type: "SET_DISCHARGE_CRITERIA",
        admissionId: id(stay),
        actingUnitId: stay?.unitId ?? MISSING_ID,
        criteria,
        met: criteria && chance(random, 0.3) ? [pick(random, criteria)!] : [],
        setByTreatingPsychiatrist: true,
      };
    },
  ],
  [
    1,
    (state, random) => {
      const stay = stayFor(state, random, occupied);
      const event = {
        type: "RECORD_REPATRIATION" as const,
        admissionId: id(stay),
        homeHospital: chance(random, 0.95) ? pick(random, SITE_CODES) : MISSING_ID,
        receivingWardAgreed: chance(random, 0.5),
        mode: pick(random, REPATRIATION_MODES),
        provider: pick(random, TRANSPORT_PROVIDERS),
        cadNumber: `CAD${int(random, 1000, 9999)}`,
        transportLegalStatus: pick(random, TRANSPORT_LEGAL_STATUSES),
        estimatedAt: currentNow + int(random, 30, 1440),
      };
      // #177: the optional Form 4C and escort answers, read off values already drawn so the seeded
      // runs keep their random stream.
      return {
        ...event,
        ...(event.estimatedAt % 2 === 0 ? { form4CReceived: event.estimatedAt % 4 === 0 } : {}),
        ...(event.estimatedAt % 3 === 0 ? { escortRequired: event.estimatedAt % 5 === 0 } : {}),
      };
    },
  ],
  // Absence without leave: the missing person steps.
  [
    1,
    (state, random) => {
      const absent = new Set(state.leaveBeds.filter((bed) => bed.absentWithoutLeave).map((bed) => bed.admissionId));
      const stay = stayFor(state, random, (candidate) => absent.has(candidate.id));
      return {
        type: "RECORD_ABSENCE_STEP",
        admissionId: id(stay),
        actingUnitId: stay?.unitId ?? MISSING_ID,
        step: pick(random, ABSENCE_STEPS),
      };
    },
  ],
  // The care record and discharge record behind a stay (protected record events).
  [
    3,
    (state, random) => {
      const stay = stayFor(state, random, (candidate) => occupied(candidate) && Boolean(candidate.patientId));
      const unitId = pick(random, state.units)?.id ?? MISSING_ID;
      const existing = stay?.careJourney?.transfer;
      const team = pick(random, COMMUNITY_TEAM_PAGES);
      const roll = random();
      // Weighted towards the inter-ward transfer, the care-record path that moves a bed.
      const change =
        roll < 0.45
          ? {
              kind: "transfer",
              receivingUnitId: existing && chance(random, 0.8) ? existing.receivingUnitId : unitId,
              step: pick(random, ["accepted", "handover", "arrived"] as const),
            }
          : roll < 0.55
            ? { kind: "plan", item: pick(random, CARE_PLAN_ITEMS), status: pick(random, CARE_STATUSES) }
            : roll < 0.62
              ? {
                  kind: "document",
                  cohort: pick(random, ["adult", "camhs"] as const),
                  document: pick(random, CARE_DOCUMENTS),
                  status: pick(random, CARE_STATUSES),
                }
              : roll < 0.69
                ? { kind: "episode", episodeType: pick(random, EPISODE_TYPES) }
                : roll < 0.76
                  ? {
                      kind: "contact",
                      outcome: pick(random, CONTACT_OUTCOMES),
                      contactedAt: currentNow - int(random, 0, 60),
                    }
                  : roll < 0.83
                    ? {
                        kind: "follow_up",
                        contactId: pick(random, CARE_CONTACTS)!.id,
                        serviceId: team?.id ?? MISSING_ID,
                        appointmentAt: currentNow + int(random, 60, 10_000),
                        mode: pick(random, APPOINTMENT_MODES),
                      }
                    : roll < 0.9
                      ? {
                          kind: "coding",
                          receivingClass: pick(random, RECEIVING_CLASSES),
                          separationCode: pick(random, SEPARATION_CODES),
                          dischargedFromLeave: chance(random, 0.2),
                        }
                      : roll < 0.95
                        ? {
                            kind: "transport",
                            mode: pick(random, TRANSPORT_MODES),
                            region: pick(random, ["metro", "country"] as const),
                            riskDocument: chance(random, 0.5),
                            authority: pick(random, ["none", "4A", "7D"] as const),
                            escortSuitable: chance(random, 0.5),
                            leastRestrictiveReviewed: chance(random, 0.5),
                            regionalServiceConfirmed: chance(random, 0.5),
                          }
                        : {
                            kind: "legal",
                            authority: pick(random, ["revocation", "5A", "5B"] as const),
                            writtenAt: currentNow - int(random, 0, 120),
                            paperChecked: true,
                          };
      return {
        type: "RECORD_ADMISSION_CARE",
        ...recordFields(state, random, stay),
        ...(chance(random, 0.3) && team ? { actingTeamId: team.id } : {}),
        change,
      };
    },
  ],
  [
    1,
    (state, random) => ({
      type: "RECORD_ADMISSION_FOLLOW_UP",
      ...recordFields(
        state,
        random,
        stayFor(state, random, (stay) => Boolean(stay.patientId)),
      ),
      followUpState: pick(random, FOLLOW_UP_STATES),
    }),
  ],
  [
    1,
    (state, random) => {
      const stay = pick(random, state.admissions);
      return {
        type: "OPEN_DISCHARGE_RECORD",
        admissionId: id(stay),
        actingUnitId: stay?.unitId ?? MISSING_ID,
        expectedGeneration: state.worldGeneration,
        requestId: int(random, 1, 1_000_000),
      };
    },
  ],
  // Governance review and its undo.
  [
    1,
    (state, random) => {
      const entry = pick(
        random,
        governanceAuditEvents(state).filter((candidate) => candidate.category !== "review"),
      );
      const count = state.auditReviews.filter(
        (review) => review.eventId === entry?.id && review.generation === state.worldGeneration,
      ).length;
      return {
        type: "REVIEW_AUDIT_EVENT",
        eventId: entry?.id ?? MISSING_ID,
        expectedGeneration: state.worldGeneration,
        expectedReviewCount: chance(random, 0.9) ? count : count + 1,
        decision: pick(random, ["reviewed", "follow-up-required"] as const),
      };
    },
  ],
  [
    1,
    (state, random) => ({
      type: "UNDO_AUDIT_REVIEW",
      reviewId: state.auditReviews.at(chance(random, 0.8) ? -1 : 0)?.id ?? MISSING_ID,
      expectedGeneration: state.worldGeneration,
    }),
  ],
  // H-0150: a bed meeting action's Undo, aimed at its own newest record so the coverage sweep
  // always sends it, not only when the step undo below happens to draw one.
  [
    0.5,
    (state) => {
      const record = (state.undoRecords ?? []).findLast(
        (candidate) => candidate.kind === "step" && candidate.undoType === "UNDO_BED_MEETING_ACTION",
      );
      if (!record || record.kind !== "step") return { type: "UNDO_BED_MEETING_ACTION" };
      return {
        type: "UNDO_BED_MEETING_ACTION",
        role: record.role,
        ...bedMeetingUndoFields(state, record.subjectId),
        ...(record.unitId ? { actingUnitId: record.unitId } : {}),
      };
    },
  ],
  // Undo taken from a recorded step: the role and ward that acted. Mostly the newest record (the
  // list is oldest first), since only the step just taken is still inside the undo window.
  [
    4,
    (state, random) => {
      const records = state.undoRecords ?? [];
      const record = chance(random, 0.8) ? records.at(-1) : pick(random, records);
      const role = chance(random, 0.8) ? record?.role : undefined;
      if (!record || record.kind === "step") {
        const undoType = record?.undoType ?? pick(random, UNDO_STEP_TYPES)!;
        return {
          type: undoType,
          ...(role ? { role } : {}),
          ...(record ? undoSubjectField(state, record.subjectId) : {}),
          ...(record && undoType === "UNDO_BED_MEETING_ACTION" ? bedMeetingUndoFields(state, record.subjectId) : {}),
          ...(record?.unitId ? { actingUnitId: record.unitId } : {}),
          ...(record?.seq !== undefined && chance(random, 0.5) ? { recordSeq: record.seq } : {}),
        };
      }
      if (record.kind === "bed-placement")
        return {
          type: "UNDO_PLACE_IN_BED",
          ...(role ? { role } : {}),
          admissionId: record.admissionId,
          actingUnitId: record.unitId,
        };
      return {
        type: "UNDO_REFERRAL_DECISION",
        ...(role ? { role } : {}),
        referralId: record.referralId,
        ...(record.unitId ? { actingUnitId: record.unitId } : {}),
      };
    },
  ],
  [0.5, movementEvent("UNDO_LEGAL_FORM_RECORD")],
  [0.5, movementEvent("UNDO_SUPPORT_NOTIFICATION", ["arrived"])],
  [0.5, admissionEvent("UNDO_REPATRIATION", ["occupied"])],
  [0.5, admissionEvent("UNDO_FLAG_RETURN_EARLY", ["occupied"])],
  [0.5, () => ({ type: "UNDO_HANDOVER_SIGN_OFF" })],
  [0.5, () => ({ type: "RECORD_HANDOVER_SIGN_OFF" })],
  // Q61 (31 Oct 2026): a site's handover sign-off, mostly for the next handover, and its Undo aimed
  // at the newest site sign-off record so the coverage sweep can see it accepted.
  [
    0.5,
    (state, random) => ({
      type: "RECORD_SITE_HANDOVER_SIGN_OFF",
      siteCode: pick(random, state.units)?.siteCode ?? MISSING_ID,
      shiftAt: chance(random, 0.85) ? handoverAt(defaultHandoverShift(currentNow), currentNow) : currentNow,
    }),
  ],
  [
    // Raised from 0.5 on 4 Nov 2026: the gap list and Tier 1 undo builders thinned the draw so far
    // that 1000 seeds no longer reached an accepted handover sign-off undo.
    1.5,
    (state) => {
      const record = (state.undoRecords ?? []).findLast(
        (candidate) => candidate.kind === "step" && candidate.undoType === "UNDO_SITE_HANDOVER_SIGN_OFF",
      );
      if (!record || record.kind !== "step") return { type: "UNDO_SITE_HANDOVER_SIGN_OFF", siteCode: MISSING_ID };
      return {
        type: "UNDO_SITE_HANDOVER_SIGN_OFF",
        role: record.role,
        siteCode: record.subjectId.replace(/^site-handover:/, ""),
      };
    },
  ],
  // Planned admissions: moving a booking.
  [
    1.5,
    (state, random) => {
      const booking = prefer(random, state.plannedAdmissions, (candidate) => candidate.state === "booked");
      const unitId = chance(random, 0.4) ? id(pick(random, state.units)) : (booking?.unitId ?? MISSING_ID);
      return {
        type: "CHANGE_PLANNED_ADMISSION",
        plannedAdmissionId: id(booking),
        reason: pick(random, PLANNED_ADMISSION_REASONS),
        unitId,
        actingUnitId: booking?.unitId ?? MISSING_ID,
        expectedArrivalAt: currentNow + int(random, 0, 2880),
        expectedStayDays: int(random, 1, 21),
        legalStatus: pick(random, LEGAL_STATUSES),
      };
    },
  ],
  // The ED front door: examination, clearance, deterioration, legal forms.
  // Clinical sitting 26 Dec 2026, Q11 and Q28g: correct an entry that is there, and record a wish.
  [
    1,
    (state, random) => {
      const movement = prefer(random, state.movements, (candidate) => candidate.examination !== undefined);
      return {
        type: "CORRECT_EXAMINATION",
        movementId: id(movement),
        expectedAt: movement?.examination?.at ?? currentNow,
        expectedOutcome: movement?.examination?.outcome ?? "revoked",
        outcome: pick(random, EXAMINATION_OUTCOMES),
        at: currentNow - pick(random, [1, 60, 2000, -5])!,
        reason: pick(random, ["Typing mistake", "not a reason" as never] as const),
      };
    },
  ],
  [
    0.5,
    (state, random) => {
      const unit = prefer(random, state.units, (candidate) => !!candidate.restrictivePractice?.episodes.length);
      const episode = pick(random, unit?.restrictivePractice?.episodes ?? []);
      return {
        type: "CORRECT_RESTRICTIVE_PRACTICE",
        unitId: id(unit),
        actingUnitId: id(unit),
        episodeId: episode?.id ?? MISSING_ID,
        expectedStartedAt: episode?.startedAt ?? currentNow,
        expectedEndedAt: episode?.endedAt ?? null,
        practice: episode?.practice ?? "seclusion",
        startedAt: (episode?.startedAt ?? currentNow) - pick(random, [1, 30, -5000])!,
        ...(episode?.endedAt === undefined ? {} : { endedAt: episode.endedAt }),
        reason: "Typing mistake",
      };
    },
  ],
  [
    0.5,
    (state, random) => {
      const unit = prefer(random, state.units, (candidate) => !!candidate.restrictivePractice?.incidents.length);
      const incident = pick(random, unit?.restrictivePractice?.incidents ?? []);
      return {
        type: "CORRECT_WARD_INCIDENT",
        unitId: id(unit),
        actingUnitId: id(unit),
        incidentId: incident?.id ?? MISSING_ID,
        expectedAt: incident?.at ?? currentNow,
        category: pick(random, WARD_INCIDENT_CATEGORY_IDS),
        at: currentNow - pick(random, [0, 60, -5])!,
        reason: "Wrong option chosen",
      };
    },
  ],
  [
    0.5,
    (state, random) => ({
      type: "RECORD_PLACE_WISH",
      patientId: id(pick(random, state.patients)),
      side: pick(random, ["person", "family"] as const),
      choice: pick(random, ["close_to_home", "any_suitable_bed", "not a place" as never] as const),
    }),
  ],
  [
    1,
    (state, random) => ({
      type: "RECORD_AFTER_EXAMINATION",
      movementId: id(prefer(random, state.movements, (candidate) => candidate.examination?.outcome === "revoked")),
      decision: pick(random, ["going_ahead_voluntary", "not_going_ahead"] as const),
    }),
  ],
  [
    1,
    movementEvent("RECORD_EXAMINATION", ["placement_requested", "destination_review"], (_state, random) => ({
      outcome: pick(random, EXAMINATION_OUTCOMES),
    })),
  ],
  [
    2,
    movementEvent("RECORD_MOVEMENT_MEDICAL_CLEARANCE", undefined, (_state, random) => ({
      cleared: chance(random, 0.6),
    })),
  ],
  [
    1,
    (state, random) => ({
      type: "RECORD_MEDICAL_CLEARANCE",
      referralId: id(referralFor(state, random)),
      cleared: chance(random, 0.6),
    }),
  ],
  [1, (state, random) => ({ type: "RECORD_ARRIVED_IN_DEPARTMENT", referralId: id(referralFor(state, random)) })],
  [1, (state, random) => ({ type: "RECORD_LOCAL_BED_SOUGHT", referralId: id(referralFor(state, random)) })],
  [
    1.5,
    movementEvent(
      "RECORD_ED_MEDICAL_DETERIORATION",
      (movement) => movement.acceptedUnitId !== undefined,
      (_state, random, movement) => ({
        actingPlaceId: chance(random, 0.9) ? movement.originEdId : MISSING_ID,
      }),
    ),
  ],
  [1, movementEvent("RECORD_NO_REFERRAL", ["placement_requested"])],
  [
    1,
    movementEvent("RECORD_LEGAL_FORM_RECEIVED", undefined, (_state, random) =>
      chance(random, 0.5) ? { region: pick(random, ["metro", "country"] as const) } : {},
    ),
  ],
  [
    1,
    movementEvent(
      "CORRECT_LEGAL_FORM_RECEIPT",
      (movement) => movement.legalFormReceivedAt !== undefined,
      (_state, random) => ({ reason: pick(random, LEGAL_FORM_RECEIPT_CORRECTION_REASONS) }),
    ),
  ],
  [
    1,
    movementEvent(
      "RECORD_LEGAL_FORM_EXPIRY",
      (movement) => movement.legalForm !== undefined,
      (_state, random, movement) => ({ dueAt: (movement.legalForm?.dueAt ?? currentNow) + int(random, -30, 4000) }),
    ),
  ],
  [
    1,
    movementEvent("RECORD_LEGAL_FORM_WRITTEN", undefined, (_state, random, movement) => ({
      formCode: formCodeFor(random, movement),
      writtenAt: currentNow - int(random, 0, 240),
      ...(chance(random, 0.5) ? { region: pick(random, ["metro", "country"] as const) } : {}),
      ...(chance(random, 0.3) ? { ageBand: pick(random, ["adult", "under_18"] as const) } : {}),
      ...(chance(random, 0.5) ? { paperExpiresAt: currentNow + int(random, 60, 4000) } : {}),
    })),
  ],
  [
    1.5,
    (state, random) =>
      movementEvent(
        "RECORD_LEGAL_FORM_CONTINUATION",
        // Often a current Form 5A, so a 5B continues it and a second 5B follows the first.
        chance(random, 0.5)
          ? (movement) => movement.legalForm?.code === "5A"
          : (movement) => movement.legalForm !== undefined,
        (_state, inner, movement) => ({
          formCode: formCodeFor(inner, movement),
          // Sometimes the same start as the continuation already recorded (refused as a repeat).
          startedAt:
            movement.legalForm?.continuedBy && chance(inner, 0.3)
              ? movement.legalForm.continuedBy.startedAt
              : currentNow - int(inner, 0, 240),
          ...(chance(inner, 0.4) ? { region: pick(inner, ["metro", "country"] as const) } : {}),
          ...(chance(inner, 0.5) ? { paperExpiresAt: currentNow + int(inner, 60, 4000) } : {}),
        }),
      )(state, random),
  ],
  [
    1,
    movementEvent(
      "RECORD_COUNTRY_EXTENSION",
      // Aimed at the gate itself (a current country Form 1A), so a shift in the random run cannot
      // push the rare acceptance past the coverage window.
      countryExtensionEligible,
      (_state, random, movement) => ({
        paperExpiresAt: (movement.legalForm?.dueAt ?? currentNow) + int(random, 30, 4000),
      }),
    ),
  ],
  [
    1,
    (state, random) => {
      const patient = prefer(random, state.patients, (candidate) => !candidate.communityTreatmentOrder);
      return { type: "RECORD_COMMUNITY_TREATMENT_ORDER", patientId: patient?.id ?? MISSING_ID };
    },
  ],
  [
    1,
    (state, random) => {
      const patient = prefer(random, state.patients, (candidate) => Boolean(candidate.communityTreatmentOrder));
      return { type: "END_COMMUNITY_TREATMENT_ORDER", patientId: patient?.id ?? MISSING_ID };
    },
  ],
  // Triage and risk (7 Nov 2026): a signed triage on a person, now and then naming a factor, problem,
  // action or venue off its list.
  [
    0.5,
    (state, random) => ({
      type: "RECORD_TRIAGE_SIGNED",
      patientId: pick(random, state.patients)?.id ?? MISSING_ID,
      urgency: pick(random, ["A", "B", "C", "D", "E", "F", "G"] as const),
      outcome: "Accepted",
      legal: pick(random, ["vol", "cto", "nyr"] as const),
      review: "24h",
      riskFlags: chance(random, 0.9) ? ["general.now.agit"] : ["general.now.notreal"],
      problems: chance(random, 0.9) ? ["suicidal", "aod"] : ["not-a-problem" as never],
      actions: chance(random, 0.9) ? ["bed-request"] : ["not-an-action" as never],
      venue: pick(random, ["ed", null, "not-a-venue" as never] as const),
      referralType: pick(random, ["self", null] as const),
    }),
  ],
  // #816: archive a record added in error. Mostly a newly added one, which nothing names yet.
  [
    1,
    (state, random) => {
      const patient = prefer(random, state.patients, (candidate) => candidate.id.startsWith("PT-A"));
      return { type: "ARCHIVE_PATIENT", patientId: patient?.id ?? MISSING_ID, reason: "test" };
    },
  ],
  // Tier 1 item 6 (4 Nov 2026): take back the newest patient record step, so a sweep step always sends it.
  [
    1,
    (state, random) => {
      const record = (state.undoRecords ?? [])
        .flatMap((candidate) =>
          candidate.kind === "step" && candidate.undoType === "UNDO_PATIENT_RECORD" ? [candidate] : [],
        )
        .at(-1);
      const subject = record?.subjectId ?? "";
      const patientId = subject.startsWith("patient:")
        ? subject.slice("patient:".length)
        : (pick(random, state.patients)?.id ?? MISSING_ID);
      return { type: "UNDO_PATIENT_RECORD", patientId, ...(record ? { role: record.role } : {}) };
    },
  ],
  // 9 Nov 2026: the same for a bed release step. New events shifted the random runs so a release
  // step's own Undo was never drawn; a sweep step now always sends it, aimed at the newest one.
  [
    1,
    (state, random) => {
      const record = (state.undoRecords ?? [])
        .flatMap((candidate) =>
          candidate.kind === "step" && candidate.undoType === "UNDO_RELEASE_STEP" ? [candidate] : [],
        )
        .at(-1);
      return {
        type: "UNDO_RELEASE_STEP",
        ...(record ? { role: record.role, ...undoSubjectField(state, record.subjectId) } : {}),
        ...(record?.unitId ? { actingUnitId: record.unitId } : {}),
        ...(record ? {} : { movementId: pick(random, state.movements)?.id ?? MISSING_ID }),
      };
    },
  ],
  // Movement facts: arrival details, flags, blockers, escalation, documents.
  [
    2,
    movementEvent(
      "SET_ARRIVAL_DETAILS",
      (movement) => movement.acceptedUnitId !== undefined,
      (_state, random, movement) => ({
        ...(movement.acceptedUnitId ? { actingUnitId: movement.acceptedUnitId } : {}),
        arrivalMode: pick(random, ARRIVAL_MODES),
        ...(chance(random, 0.4) ? { trackingNumber: `TRK${int(random, 100, 999)}` } : {}),
        estimatedArrivalAt: currentNow + int(random, -120, 600),
      }),
    ),
  ],
  [1, movementEvent("EVALUATE_ARRIVAL_LATENESS", (movement) => movement.arrivalDetails !== undefined)],
  [
    1,
    movementEvent("RAISE_EXPECT_FLAG", undefined, (_state, random) => ({
      kind: pick(random, ["voluntary_48h", "involuntary_7d"] as const),
    })),
  ],
  [1, movementEvent("CLEAR_EXPECT_FLAG", (movement) => movement.expectFlag?.clearedAt === undefined)],
  // Psychiatry review tracker (9 Nov 2026).
  [1, movementEvent("REQUEST_PSYCH_REVIEW", (movement) => movement.psychReview === undefined)],
  [
    1,
    movementEvent(
      "RECORD_PSYCH_REVIEW_SEEN",
      (movement) => movement.psychReview !== undefined,
      (_state, random) => ({ grade: pick(random, ["registrar", "consultant"] as const) }),
    ),
  ],
  [1, movementEvent("CLEAR_MOVEMENT_URGENT_FLAG", (movement) => Boolean(movement.flaggedUrgent))],
  [1, movementEvent("RECORD_MOVEMENT_BLOCKER", undefined, () => ({ blocker: SYNTHETIC_NOTE }))],
  [1, movementEvent("CLEAR_MOVEMENT_BLOCKER")],
  [
    1,
    movementEvent("FLAG_LEGAL_MISMATCH", undefined, (state, random, movement) => ({
      unitId: movement.acceptedUnitId ?? id(pick(random, state.units)),
      kind: pick(random, ["involuntary_on_voluntary_ward", "voluntary_on_locked_ward"] as const),
    })),
  ],
  [
    1,
    movementEvent("RECORD_ESCALATION", ["placement_requested", "destination_review"], (state, random, movement) => ({
      triedUnitIds: movement.referredUnitIds.length > 0 ? movement.referredUnitIds : [id(pick(random, state.units))],
      contact: pick(random, ESCALATION_CONTACTS),
    })),
  ],
  [
    1,
    movementEvent("REFER_TO_COMMUNITY_TEAM", ["placement_requested", "destination_review"], (_state, random) => ({
      team: chance(random, 0.95) ? pick(random, communityTeamOptions()) : MISSING_ID,
      ...(chance(random, 0.3) ? { reason: SYNTHETIC_NOTE } : {}),
    })),
  ],
  [
    0.5,
    movementEvent("UPLOAD_PATIENT_FORM", undefined, (_state, random) => ({
      // H-31: about one upload in five is a transport order, chosen from the size already drawn so
      // no extra random draw shifts the seeded streams.
      ...syntheticUpload(random),
    })),
  ],
  [
    1,
    (state, random) => {
      const movement = movementFor(state, random, ["arrived"]) ?? ({ id: MISSING_ID } as unknown as Movement);
      const discharge = chance(random, 0.4);
      const stay = stayFor(state, random, (candidate) => candidate.state === "departed");
      const told = chance(random, 0.6);
      return {
        type: "RECORD_SUPPORT_NOTIFICATION",
        occasion: discharge ? "discharge" : pick(random, ["admission", "transfer"] as const),
        ...(discharge ? { admissionId: id(stay) } : { movementId: movement.id }),
        party: pick(random, ["carer", "personal_support_person", "mhas"] as const),
        outcome: told ? "told" : "not_applicable",
        ...(told ? { who: "Synthetic support person", contactedAt: currentNow } : { reason: SYNTHETIC_NOTE }),
      };
    },
  ],
  // Bed meeting actions on a movement or a stay.
  [
    1,
    (state, random) => {
      const onStay = chance(random, 0.5);
      const subject = onStay ? pick(random, state.admissions) : movementFor(state, random);
      const owner = pick(random, BED_MEETING_ACTION_OWNERS)!;
      return {
        type: "RECORD_BED_MEETING_ACTION",
        subject: { kind: onStay ? "admission" : "movement", id: id(subject) },
        action: pick(random, BED_MEETING_ACTION_KIND_IDS),
        owner,
        ...(owner === "ward" || chance(random, 0.2) ? { unitId: id(pick(random, state.units)) } : {}),
        dueAt: currentNow + pick(random, BED_MEETING_ACTION_DUE_HOURS)! * 60,
      };
    },
  ],
  [
    1,
    (state, random) => {
      const withActions = [
        ...state.movements.filter((movement) => (movement.meetingActions ?? []).some((a) => a.doneAt === undefined)),
        ...state.admissions.filter((stay) => (stay.meetingActions ?? []).some((a) => a.doneAt === undefined)),
      ];
      const subject = withActions.length > 0 && chance(random, 0.85) ? pick(random, withActions) : undefined;
      const open = subject?.meetingActions?.find((action) => action.doneAt === undefined);
      const isStay = subject ? state.admissions.some((stay) => stay.id === subject.id) : false;
      return {
        type: "COMPLETE_BED_MEETING_ACTION",
        subject: { kind: isStay ? "admission" : "movement", id: subject?.id ?? id(pick(random, state.movements)) },
        action: open?.kind ?? pick(random, BED_MEETING_ACTION_KIND_IDS),
        ...(open?.ownerUnitId ? { actingUnitId: open.ownerUnitId } : {}),
        ...(open && chance(random, 0.7) ? { role: open.owner } : {}),
      };
    },
  ],
  // Fix plan item 4: assign a referral to a desk, and log calls to a ward, a team or the referrer.
  [
    0.5,
    (state, random) => ({
      type: "ASSIGN_REFERRAL",
      referralId: id(referralFor(state, random)),
      owner: pick(random, REFERRAL_OWNER_DESKS) ?? "coordinator",
    }),
  ],
  [
    0.5,
    (state, random) => {
      const referral = referralFor(state, random);
      const kind = pick(random, ["psychiatric_ward", "community_team", "referrer"] as const);
      const contact =
        kind === "psychiatric_ward"
          ? { kind, unitId: id(pick(random, state.units)) }
          : kind === "community_team"
            ? { kind, teamId: pick(random, COMMUNITY_TEAM_PAGES)?.id ?? MISSING_ID }
            : { kind: "referrer" as const };
      return {
        type: "LOG_REFERRAL_CONTACT",
        referralId: id(referral),
        contact,
        outcome: pick(random, REFERRAL_CONTACT_OUTCOME_IDS) ?? "no_answer",
      };
    },
  ],
  // Closing-the-loop package A: a commitment step, a callback time or both, on a ward's copy.
  [
    0.5,
    (state, random) => {
      const unitId = id(pick(random, state.units));
      const step = pick(random, [...REFERRAL_COMMITMENT_STEP_IDS, undefined]);
      return {
        type: "RECORD_REFERRAL_COMMITMENT",
        referralId: id(referralFor(state, random)),
        unitId,
        actingUnitId: unitId,
        ...(step === undefined ? {} : { step }),
        ...(step === "promised" ? { promisedFor: currentNow + int(random, 0, 480) } : {}),
        ...(step === undefined || chance(random, 0.5) ? { nextCallbackAt: currentNow + int(random, 0, 480) } : {}),
      };
    },
  ],
  // D-72: seclusion and restraint on a stay, then ended; ward incidents and the seclusion room.
  [
    1,
    (state, random) => {
      const stay = pick(random, state.admissions);
      return {
        type: "RECORD_RESTRICTIVE_PRACTICE_START",
        unitId: stay?.unitId ?? id(pick(random, state.units)),
        actingUnitId: stay?.unitId,
        admissionId: id(stay),
        practice: pick(random, RESTRICTIVE_PRACTICE_IDS),
        startedAt: currentNow - pick(random, [0, 15, 90, 2000])!,
      };
    },
  ],
  [
    1,
    (state, random) => {
      const unit = prefer(random, state.units, (candidate) => openEpisodes(candidate.restrictivePractice).length > 0);
      const episode = pick(random, unit?.restrictivePractice?.episodes ?? []);
      return {
        type: "RECORD_RESTRICTIVE_PRACTICE_END",
        unitId: id(unit),
        actingUnitId: id(unit),
        episodeId: episode?.id ?? MISSING_ID,
        endedAt: currentNow - pick(random, [0, 5, 3000])!,
      };
    },
  ],
  [
    0.5,
    (state, random) => {
      const unit = prefer(random, state.units, (candidate) =>
        (candidate.restrictivePractice?.episodes ?? []).some((episode) => episode.endedAt !== undefined),
      );
      const episode = pick(random, unit?.restrictivePractice?.episodes ?? []);
      return {
        type: "RECORD_RESTRICTIVE_PRACTICE_FOLLOW_UP",
        unitId: id(unit),
        actingUnitId: id(unit),
        episodeId: episode?.id ?? MISSING_ID,
        task: pick(random, ["post_release_exam", "sent_to_ocp", "patient_debrief", "staff_debrief"] as const),
        done: chance(random, 0.8),
      };
    },
  ],
  [
    0.5,
    (state, random) => {
      const unit = pick(random, state.units);
      return {
        type: "RECORD_WARD_INCIDENT",
        unitId: id(unit),
        actingUnitId: id(unit),
        category: pick(random, WARD_INCIDENT_CATEGORY_IDS),
        at: currentNow - pick(random, [0, 60, -5])!,
      };
    },
  ],
  [
    0.5,
    (state, random) => {
      const unit = pick(random, state.units);
      return {
        type: "SET_SECLUSION_ROOM_STATUS",
        unitId: id(unit),
        actingUnitId: id(unit),
        status: pick(random, SECLUSION_ROOM_STATUS_IDS),
      };
    },
  ],
  // Fix plan item 16 (D-76): the coordinator asks one or two more wards on a referral.
  [
    0.5,
    (state, random) => {
      // Audit 24-1 E-19: only a community referral whose ward requests all name a ward can ask
      // more, so most draws aim at one and at an open ward of its age band not yet asked.
      const named = (referral: WardFlowState["referrals"][number]) =>
        referral.destinations.flatMap((arm) =>
          arm.destination.kind === "psychiatric_ward" ? [arm.destination.unitId] : [],
        );
      const askable = state.referrals.filter(
        (referral) =>
          canAskMoreWards(referral) &&
          named(referral).length > 0 &&
          named(referral).every((unitId) => unitId !== undefined),
      );
      const referral = chance(random, 0.7) ? pick(random, askable) : undefined;
      const unit = referral
        ? pick(
            random,
            state.units.filter(
              (candidate) =>
                !candidate.isClosed && candidate.cohort === referral.ageBand && !named(referral).includes(candidate.id),
            ),
          )
        : undefined;
      if (referral && unit) return { type: "ASK_MORE_WARDS", referralId: referral.id, unitIds: [unit.id] };
      return {
        type: "ASK_MORE_WARDS",
        referralId: id(referralFor(state, random)),
        unitIds: [id(pick(random, state.units)), ...(chance(random, 0.3) ? [id(pick(random, state.units))] : [])],
      };
    },
  ],
  // Referral follow-up: opened, information asked for and met, corrections, ward intake codes.
  [
    1,
    (state, random) => {
      const referral = referralFor(state, random);
      const unitId = referral ? addressedUnit(state, random, referral) : MISSING_ID;
      return { type: "MARK_REFERRAL_OPENED", referralId: id(referral), unitId, actingUnitId: unitId };
    },
  ],
  [
    1,
    (state, random) => {
      const referral = referralFor(state, random);
      const unitId = referral ? addressedUnit(state, random, referral) : MISSING_ID;
      return {
        type: "REQUEST_REFERRAL_INFORMATION",
        referralId: id(referral),
        unitId,
        actingUnitId: unitId,
        needs: someOf(random, REFERRAL_INFORMATION_NEED_IDS),
      };
    },
  ],
  [
    1,
    (state, random) => {
      const open = state.referrals.flatMap((referral) =>
        referral.destinations.flatMap((arm) => {
          const destination = arm.destination;
          return destination.kind === "psychiatric_ward"
            ? (arm.informationNeeds ?? [])
                .filter((need) => need.metAt === undefined)
                .map((need) => ({ referral, unitId: arm.acceptedUnitId ?? destination.unitId, need: need.need }))
            : [];
        }),
      );
      const chosen = open.length > 0 && chance(random, 0.85) ? pick(random, open) : undefined;
      const referral = chosen?.referral ?? pick(random, state.referrals);
      return {
        type: "MARK_REFERRAL_INFORMATION_MET",
        referralId: id(referral),
        wardUnitId: chosen?.unitId ?? (referral ? addressedUnit(state, random, referral) : MISSING_ID),
        need: chosen?.need ?? pick(random, REFERRAL_INFORMATION_NEED_IDS),
      };
    },
  ],
  [
    0.5,
    (state, random) => ({
      type: "RAISE_REFERRAL_URGENCY",
      referralId: id(pick(random, state.referrals)),
      urgency: pick(random, [1, 2, 3] as const),
    }),
  ],
  [
    0.5,
    (state, random) => ({
      type: "ADD_REFERRAL_CORRECTION",
      referralId: id(pick(random, state.referrals)),
      note: SYNTHETIC_NOTE,
    }),
  ],
  [
    1,
    (state, random) => {
      const unit = pick(random, state.units);
      return {
        type: "RECORD_WARD_INTAKE_CONSTRAINTS",
        unitId: id(unit),
        actingUnitId: id(unit),
        codes: chance(random, 0.2) ? [] : someOf(random, WARD_INTAKE_CONSTRAINTS, 2),
      };
    },
  ],
  // Feature item 13: tonight's intake hours, set (from the next whole hour, two to six hours long)
  // or cleared. Information only, so it must leave every count and placement where it was.
  [
    0.5,
    (state, random) => {
      const unit = pick(random, state.units);
      const from = Math.ceil((currentNow + 1) / 60) * 60;
      return {
        type: "SET_INTAKE_WINDOW",
        unitId: id(unit),
        actingUnitId: id(unit),
        intake: chance(random, 0.3) ? null : { from, to: from + int(random, 2, 6) * 60 },
      };
    },
  ],
  // Ward-level confirmations and requests.
  [
    1,
    (state, random) => {
      const unit = pick(random, state.units);
      return {
        type: "CONFIRM_MORNING_ROLLUP",
        unitId: id(unit),
        actingUnitId: id(unit),
        expectedDischarges: int(random, 0, 4),
      };
    },
  ],
  [0.5, (state, random) => ({ type: "REQUEST_CAPACITY_REFRESH", unitId: id(pick(random, state.units)) })],
  [
    0.5,
    (state, random) => ({
      type: "SEND_WARD_BUZZ",
      unitId: id(pick(random, state.units)),
      message: pick(random, WARD_BUZZ_MESSAGES),
      ...(chance(random, 0.3) ? { urgent: true } : {}),
    }),
  ],
  [0.5, () => ({ type: "EVALUATE_LEAVE_BED_WARNINGS" })],
  [0.5, (_state, random) => ({ type: "RECORD_CLINICAL_CONTACT", teamId: id(pick(random, COMMUNITY_TEAM_PAGES)) })],
  [
    0.5,
    (state, random) => ({
      type: "SET_CONFIGURATION",
      payload: state.configuration,
      ...(chance(random, 0.5) ? { baseConfiguration: state.configuration } : {}),
    }),
  ],
  [
    0.5,
    (_state, random) => {
      const number = int(random, 1, 99_999);
      // FLOW-17 (D-441 item 5): one add in eight leaves the UMRN to allocate later. Read off the same
      // draw, so the random stream is unchanged.
      const toAllocate = number % 8 === 0;
      return {
        type: "ADD_PATIENT",
        umrn: toAllocate ? "" : `SYN-FUZZ-${number}`,
        ...(toAllocate ? { umrnToAllocate: true } : {}),
        givenName: "Demo",
        familyName: "Fuzz",
        dateOfBirth: "1980-01-01",
        ...(chance(random, 0.5) ? { gender: pick(random, GENDERS) } : {}),
      };
    },
  ],
  // Notices and the action inbox.
  [
    1,
    (state, random) => {
      const notice = prefer(random, state.notices, (candidate) => candidate.readAt === undefined);
      const asAddressee = notice && chance(random, 0.8);
      return {
        type: "MARK_NOTICE_READ",
        noticeId: id(notice),
        ...(asAddressee ? { role: notice.to.role } : {}),
        ...(asAddressee && notice.to.placeId !== undefined ? { actingPlaceId: notice.to.placeId } : {}),
      };
    },
  ],
  [1, inboxEvent("ACKNOWLEDGE_INBOX_ITEM")],
  // Audit 24-1 E-19: only a commitment row can be ticked off, and the only one is the coordinator's
  // daily check, so most draws name today's check (as the screen does) and the rest a random row.
  [
    0.5,
    (state, random) =>
      chance(random, 0.6)
        ? { type: "COMPLETE_INBOX_ITEM", inboxItemId: dailyCheckId(currentNow) }
        : inboxEvent("COMPLETE_INBOX_ITEM")(state, random),
  ],
  // Reopening needs a row that is complete now, so prefer one (a reopened row is refused).
  [
    0.5,
    inboxEvent("REOPEN_INBOX_ITEM", (state) =>
      Object.fromEntries(
        Object.entries(state.inboxCompletions ?? {}).filter(
          ([, history]) => inboxItemCompletionState(history) === "complete",
        ),
      ),
    ),
  ],
  [
    1,
    (state, random) => {
      // Prefer a row someone holds now, so a release is drawn whatever rows the inbox has.
      const event = inboxEvent("TAKE_INBOX_ITEM_OWNERSHIP", (current) =>
        Object.fromEntries(
          Object.entries(current.inboxOwnership ?? {}).filter(([, history]) => {
            const latest = history?.at(-1);
            return latest !== undefined && latest.kind !== "released";
          }),
        ),
      )(state, random)!;
      // P019: a row someone holds is released instead.
      const latest = state.inboxOwnership[String(event.inboxItemId)]?.at(-1);
      if (latest && latest.kind !== "released") return { ...event, type: "RELEASE_INBOX_ITEM_OWNERSHIP" };
      // With no row held, sometimes still send the release, which must be refused and change nothing,
      // so a run that never holds a row at a sweep step still sends both events.
      return chance(random, 0.5) ? { ...event, type: "RELEASE_INBOX_ITEM_OWNERSHIP" } : event;
    },
  ],
  // 9 Nov 2026: the sweep visits each builder once, so the release has its own builder too and is
  // always sent at its sweep step, whatever the draw above gave (refused when nobody holds the row).
  [
    0.25,
    (state, random) => {
      const event = inboxEvent("TAKE_INBOX_ITEM_OWNERSHIP", (current) =>
        Object.fromEntries(
          Object.entries(current.inboxOwnership ?? {}).filter(([, history]) => {
            const latest = history?.at(-1);
            return latest !== undefined && latest.kind !== "released";
          }),
        ),
      )(state, random)!;
      return { ...event, type: "RELEASE_INBOX_ITEM_OWNERSHIP" };
    },
  ],
  [
    1,
    (state, random) => ({
      ...inboxEvent("SNOOZE_INBOX_ITEM")(state, random)!,
      until: currentNow + int(random, chance(random, 0.1) ? -10 : 5, 600),
      reason: pick(random, SNOOZE_REASON_IDS),
    }),
  ],
  [1, inboxEvent("UNSNOOZE_INBOX_ITEM", (state) => state.inboxSnoozes)],
  // Network alerts: dispatch, acknowledge, reply, extend and stand down.
  [
    1,
    (_state, random) => ({
      type: "DISPATCH_BROADCAST_ALERT",
      title: "Synthetic alert",
      message: SYNTHETIC_NOTE,
      severity: pick(random, BROADCAST_SEVERITIES),
      criticalReason: "Synthetic reason",
      category: pick(random, BROADCAST_CATEGORIES),
      targetScope: pick(random, BROADCAST_TARGET_SCOPES),
      targetScopeLabel: "Synthetic scope",
      durationMinutes: int(random, 30, 480),
      dispatchedByName: "State Bed Desk",
      ...(chance(random, 0.5) ? { kind: pick(random, ["directive", "bed_call"] as const) } : {}),
    }),
  ],
  [
    1,
    (state, random) => {
      const desk = chance(random, 0.3);
      return {
        type: "ACKNOWLEDGE_BROADCAST_ALERT",
        alertId: id(prefer(random, alerts(state), (alert) => alert.status === "active")),
        unitId: desk ? COORDINATOR_DESK_ACKNOWLEDGER_ID : id(pick(random, state.units)),
        ...(desk && chance(random, 0.9) ? { role: "coordinator" } : {}),
      };
    },
  ],
  [
    1,
    (state, random) => {
      const alert = prefer(
        random,
        alerts(state),
        (candidate) => candidate.status === "active" && candidate.kind !== undefined,
      );
      const asked = (alert as { targetUnitIds?: readonly string[] } | undefined)?.targetUnitIds ?? [];
      const unitId = asked.length > 0 && chance(random, 0.85) ? pick(random, asked)! : id(pick(random, state.units));
      const answer = pick(random, alert?.kind === "pull_now" ? PULL_NOW_ANSWERS : BED_CALL_ANSWERS)!;
      return {
        type: "REPLY_BROADCAST_ALERT",
        alertId: id(alert),
        unitId,
        actingUnitId: unitId,
        answer,
        ...(answer === "can_take" ? { beds: int(random, 1, 3) } : {}),
        ...(answer === "after_discharge" || answer === "bed_ready_at"
          ? { readyAt: currentNow + int(random, 30, 600) }
          : {}),
        ...(answer === "cannot" ? { reason: pick(random, REFERRAL_DECLINE_REASONS) } : {}),
      };
    },
  ],
  // Closing-the-loop (package E): home service return and on-call directory checks.
  [
    0.5,
    (state, random) => {
      const answered = chance(random, 0.5);
      return {
        type: "RECORD_HOME_SERVICE_RETURN",
        admissionId: id(stayFor(state, random, occupied)),
        step: answered ? "answered" : "requested",
        ...(answered
          ? { answer: pick(random, HOME_SERVICE_ANSWERS), prerequisites: [pick(random, RETURN_PREREQUISITES)!] }
          : { homeHospital: chance(random, 0.95) ? pick(random, SITE_CODES) : MISSING_ID }),
        ...(chance(random, 0.5) ? { nextReviewAt: currentNow + int(random, 0, 14) * 1440 } : {}),
      };
    },
  ],
  // Out of area "Flag early" (3 Nov 2026): a current stay and, mostly, a listed site.
  [
    0.5,
    (state, random) => ({
      type: "FLAG_RETURN_EARLY",
      admissionId: id(stayFor(state, random, occupied)),
      homeHospital: chance(random, 0.95) ? pick(random, SITE_CODES) : MISSING_ID,
    }),
  ],
  // R2-39-03 (26 Dec 2026): a current stay and a listed reason.
  [
    0.5,
    (state, random) => ({
      type: "RECORD_OUT_OF_AREA_REASON",
      admissionId: id(stayFor(state, random, (stay) => occupied(stay) && stayIsOutOfArea(stay, state.units))),
      reason: pick(random, OUT_OF_AREA_REASONS)!,
    }),
  ],
  [
    0.5,
    (_state, random) => ({
      type: "RECORD_DIRECTORY_CHECK",
      entryId: chance(random, 0.95) ? id(pick(random, DIRECTORY_ENTRIES)) : MISSING_ID,
    }),
  ],
  [0.5, (state, random) => ({ type: "EXTEND_BROADCAST_ALERT", alertId: id(pick(random, alerts(state))) })],
  [
    0.5,
    (state, random) => ({
      type: "ADD_BROADCAST_ALERT_UNITS",
      alertId: id(pick(random, alerts(state))),
      unitIds: [id(pick(random, state.units))],
    }),
  ],
  [
    0.5,
    (state, random) => ({
      type: "STAND_DOWN_BROADCAST_ALERT",
      alertId: id(prefer(random, alerts(state), (alert) => alert.status === "active")),
    }),
  ],
  // Closing the loop, package D (24 Oct 2026): records only; none may move a bed.
  [
    1,
    (state, random) => ({
      type: "MARK_CANCELLED_MOVE_CHECK",
      movementId: id(prefer(random, state.movements, (m) => m.closure?.outcome === "did_not_proceed")),
      item: pick(random, CANCELLED_MOVE_CHECK_ITEMS),
      mark: pick(random, CANCELLED_MOVE_CHECK_MARKS),
    }),
  ],
  [
    1,
    (state, random) => {
      const movement = prefer(random, state.movements, (m) => m.acceptedUnitId !== undefined && !m.closure);
      const condition = pick(random, ACCEPTANCE_CONDITION_KINDS);
      return {
        type: "RECORD_ACCEPTANCE_CONDITION",
        movementId: id(movement),
        ...(movement?.acceptedUnitId ? { actingUnitId: movement.acceptedUnitId } : {}),
        condition,
        agreedWith: pick(random, ACCEPTANCE_CONDITION_AGREED_WITH),
        ...(condition === "bed_after_time"
          ? { readyAt: currentNow + pick(random, ACCEPTANCE_BED_AFTER_HOURS)! * 60 }
          : {}),
      };
    },
  ],
  [
    1,
    (state, random) => {
      const movement = prefer(random, state.movements, (m) => (m.acceptanceConditions ?? []).some((c) => !c.met));
      return {
        type: "MARK_ACCEPTANCE_CONDITION_MET",
        movementId: id(movement),
        ...(movement?.acceptedUnitId ? { actingUnitId: movement.acceptedUnitId } : {}),
        condition:
          movement?.acceptanceConditions?.find((c) => !c.met)?.kind ?? pick(random, ACCEPTANCE_CONDITION_KINDS),
      };
    },
  ],
  [
    1,
    (state, random) => {
      const unit = prefer(random, state.units, (u) => Boolean(u.isClosed) || (u.intakeConstraints ?? []).length > 0);
      return {
        type: "RECORD_RESTRICTION_REVIEW",
        unitId: id(unit),
        actingUnitId: id(unit),
        restriction: unit?.isClosed ? "admissions_closure" : pick(random, WARD_RESTRICTION_KINDS),
        reviewer: pick(random, RESTRICTION_REVIEWER_ROLES),
        expectedAt: currentNow + pick(random, RESTRICTION_REVIEW_AFTER_HOURS)! * 60,
      };
    },
  ],
  [
    1,
    (state, random) => {
      const unit = prefer(random, state.units, (u) => Boolean(u.isClosed));
      const item = unit
        ? pick(random, closureTransitionItems(unit, state.movements, state.referrals, state.plannedAdmissions))
        : undefined;
      return {
        type: "MARK_CLOSURE_TRANSITION_ITEM",
        unitId: id(unit),
        actingUnitId: id(unit),
        item: item?.kind ?? "accepted",
        ...(item?.kind === "referral"
          ? { referralId: item.recordId }
          : item?.kind === "booked_arrival"
            ? { plannedAdmissionId: item.recordId }
            : { movementId: item?.recordId ?? MISSING_ID }),
      };
    },
  ],
  [
    1,
    movementEvent("RECORD_LEGAL_FORM_CODE", undefined, (_state, random, movement) => ({
      formCode: formCodeFor(random, movement),
    })),
  ],
  [
    1,
    movementEvent("RECORD_ED_PRESENTATION", undefined, (_state, random) => ({
      presentations: chance(random, 0.2) ? [] : [pick(random, ["Suicidal thoughts", "Psychosis", "Other"] as const)],
    })),
  ],
  [
    1,
    // Gap list items 3 to 7: details on the current form, sometimes a stale code, sometimes a clear.
    movementEvent("RECORD_LEGAL_FORM_DETAILS", undefined, (_state, random, movement) => ({
      formCode: chance(random, 0.1) ? formCodeFor(random, movement) : (movement.legalForm?.code ?? "1A"),
      madeBy: chance(random, 0.2) ? null : pick(random, ["psychiatrist", "medical_practitioner", "amhp"] as const),
      copyGiven: pick(random, ["yes", "declined", "not_yet"] as const),
    })),
  ],
  // Staff needed (feature 10, 9 Nov 2026): one builder, so the sweep's list grows by one only. Closes
  // a request half the time (a missing one when none is open), else a ward asks for staff.
  [
    0.6,
    (state, random) => {
      const open = (state.staffRequests ?? []).filter((record) => record.outcome === undefined);
      const closing = chance(random, 0.5);
      // With nothing open it still sends, naming a missing request (refused), so a sweep step
      // always covers the close however the sweep lands (PR #1563 shifted it).
      const request = closing
        ? (pick(random, open) ?? { id: MISSING_ID, unitId: id(pick(random, state.units)) })
        : undefined;
      if (request)
        return {
          type: "CLOSE_WARD_STAFF_REQUEST",
          requestId: request.id,
          unitId: request.unitId,
          actingUnitId: request.unitId,
          // A ward may only withdraw, so withdrawing is accepted from every desk that may close.
          outcome: chance(random, 0.8) ? "withdrawn" : "arranged",
        };
      const unit = pick(random, state.units);
      return {
        type: "REQUEST_WARD_STAFF",
        unitId: id(unit),
        actingUnitId: id(unit),
        shift: pick(random, ["this_shift", "next_shift"] as const) ?? "this_shift",
        count: pick(random, [1, 2, 3, 4] as const) ?? 1,
        reasons: chance(random, 0.9) ? ["high_acuity"] : [],
      };
    },
  ],
  // Batch 4 (10 Nov 2026): a site feature switch, a pack print time and an outage window. Weight 0,
  // so only the coverage sweep sends them and every other builder's weighted draws stay as they were.
  [
    0,
    (state, random) => {
      const unit = pick(random, state.units);
      return {
        type: "SET_SITE_FEATURE_SWITCH",
        siteCode: unit?.siteCode ?? MISSING_ID,
        feature: "help-ask",
        off: true,
      };
    },
  ],
  [0, (state, random) => ({ type: "RECORD_DOWNTIME_PACK_PRINTED", unitIds: [id(pick(random, state.units))] })],
  [0, () => ({ type: "RECORD_OUTAGE_WINDOW", from: currentNow - 120, to: currentNow - 10 })],
  [
    0,
    (state, random) => {
      const unitId = id(pick(random, state.units));
      return { type: "RECORD_OUTAGE_ENTRIES", unitId, actingUnitId: unitId, item: "moves", answer: "none" };
    },
  ],
  // Care plans and safety flags (Josh, 9 Nov 2026): facts on the person, synthetic values only.
  // Weight 0 and last in the list: only the coverage sweep sends them, so the weighted draws of
  // every other builder stay as they were.
  [
    0,
    (state, random) => ({
      type: "RECORD_CARE_PLAN",
      patientId: pick(random, state.patients)?.id ?? MISSING_ID,
      plan: {
        type: "Crisis/safety plan",
        agreedBy: "Community team",
        agreedOn: "2026-11-01",
        helps: ["Quiet space"],
        ...(random() < 0.5 ? { attachment: { fileType: "PDF", sizeBytes: 2048 } } : {}),
      },
    }),
  ],
  [
    0,
    (state, random) => ({
      type: "RECORD_TRIBUNAL_HEARING",
      patientId: pick(random, state.patients)?.id ?? MISSING_ID,
      date: random() < 0.5 ? "2026-10-20" : "2027-01-15",
      ...(random() < 0.5 ? { time: "10:30" } : {}),
    }),
  ],
  [
    0,
    (state, random) => {
      const patient = prefer(random, state.patients, (candidate) => Boolean(candidate.tribunalHearing));
      return {
        type: "RECORD_TRIBUNAL_OUTCOME",
        patientId: patient?.id ?? MISSING_ID,
        outcome: pick(random, TRIBUNAL_OUTCOMES) ?? "Adjourned",
      };
    },
  ],
  [
    0,
    (state, random) => ({
      type: "SET_CULTURAL_SUPPORT_REQUEST",
      patientId: pick(random, state.patients)?.id ?? MISSING_ID,
      request: random() < 0.7 ? "Aboriginal liaison officer" : null,
    }),
  ],
  // A release step's Undo, aimed at its own newest record. Only the random step undo drew it
  // before, so a change in the builder count could leave the coverage sweep without it.
  [
    0,
    (state) => {
      const record = (state.undoRecords ?? []).findLast(
        (candidate) => candidate.kind === "step" && candidate.undoType === "UNDO_RELEASE_STEP",
      );
      if (!record || record.kind !== "step") return { type: "UNDO_RELEASE_STEP" };
      return {
        type: "UNDO_RELEASE_STEP",
        role: record.role,
        ...undoSubjectField(state, record.subjectId),
        ...(record.unitId ? { actingUnitId: record.unitId } : {}),
      };
    },
  ],
  // Escalation calls (item 3, D-133): weight 0 and last, the same convention, so the weighted
  // draws of every other builder stay as they were.
  [
    0,
    movementEvent("RECORD_ESCALATION_CALL", undefined, (_state, random) => {
      const step = pick(random, [1, 2, 3, 4] as const)!;
      return {
        step,
        roleCalled: ESCALATION_STEP_ROLE[step],
        outcome: pick(random, ESCALATION_CALL_OUTCOMES),
      };
    }),
  ],
  // Item 9 (10 Nov 2026): weight 0 and last, so only the coverage sweep sends it and the weighted
  // draws of every other builder stay as they were.
  [
    0,
    (state, random) => {
      // Item 9: a police or ambulance crew's typed times, sometimes out of order or in the future.
      const movement = prefer(
        random,
        state.movements,
        (m) => m.arrivalMode === "police" || m.arrivalMode === "ambulance",
      );
      const arrived = currentNow - int(random, 0, 240);
      return {
        type: "RECORD_CREW_TIMES",
        movementId: id(movement),
        ...(chance(random, 0.8) ? { crewArrivedAt: arrived } : {}),
        ...(chance(random, 0.5) ? { crewHandedOverAt: arrived + int(random, -10, 60) } : {}),
        ...(chance(random, 0.4) ? { crewReleasedAt: arrived + int(random, 0, 90) } : {}),
      };
    },
  ],
  // D-141 (11 Nov 2026): weight 0 and last, the same convention, so the weighted draws stay as they were.
  [
    0,
    (state, random) => {
      // D-141: "Brought by" on an ED arrival, sometimes on a journey that never was one.
      const movement = prefer(random, state.movements, (m) => m.originEdId !== undefined);
      return {
        type: "RECORD_ARRIVAL_MODE",
        movementId: id(movement),
        arrivalMode: chance(random, 0.5) ? "police" : "ambulance",
      };
    },
  ],
  // Item 18: Collected for the first stay waiting for transport. The ED return builder above sends it
  // only when someone is waiting, so merging main (11 Nov 2026) could leave it unsent. With nobody
  // waiting it still sends, naming a missing stay (refused), so the sweep always covers it.
  [
    0,
    (state) => {
      const waiting = state.admissions.find((candidate) => candidate.waitingForTransport);
      return {
        type: "MARK_TRANSPORT_COLLECTED",
        admissionId: waiting?.id ?? MISSING_ID,
        actingUnitId: waiting?.unitId ?? MISSING_ID,
      };
    },
  ],
  // R2-3-6: clear the first move to another ward nobody has settled, or a missing stay (refused).
  [
    0,
    (state) => {
      const stay = state.admissions.find((candidate) => dischargeStillOpen(candidate, state) === "transfer_arrival");
      return {
        type: "CLOSE_TRANSFER_ARRIVAL_CHECK",
        admissionId: stay?.id ?? MISSING_ID,
        actingUnitId: stay?.unitId ?? MISSING_ID,
      };
    },
  ],
  // Nightly coverage fix (18 Nov 2026): the staff builder above sends a request OR a close, by a coin
  // toss, so a window whose one sweep visit drew the other side never sent this one (nightly runs of
  // 10, 15 and 17 Nov). Weight 0 and last, so only the sweep sends them and weighted draws stay as
  // they were. The close names the newest open request, or a missing one (refused) when none is open.
  [
    0,
    (state, random) => {
      const unit = pick(random, state.units);
      return {
        type: "REQUEST_WARD_STAFF",
        unitId: id(unit),
        actingUnitId: id(unit),
        shift: "this_shift",
        count: 1,
        reasons: ["high_acuity"],
      };
    },
  ],
  [
    0,
    (state, random) => {
      const open = (state.staffRequests ?? []).filter((record) => record.outcome === undefined).at(-1);
      const unitId = open?.unitId ?? id(pick(random, state.units));
      return {
        type: "CLOSE_WARD_STAFF_REQUEST",
        requestId: open?.id ?? MISSING_ID,
        unitId,
        actingUnitId: unitId,
        outcome: "withdrawn",
      };
    },
  ],
  // The same for taking an inbox row (nightly run of 14 Nov): its builder sends a release instead
  // whenever the row is held, or on a coin toss. Sends the take; a row already held refuses it.
  [0, inboxEvent("TAKE_INBOX_ITEM_OWNERSHIP")],
  // The same for a bed step's Undo (nightly runs of 11, 13 and 16 Nov): the general Undo builder sends
  // it only when a bed step is the record it lands on. Aimed at the newest bed step, or at a missing
  // bed (refused) when there is none, so the sweep always covers it.
  [
    0,
    (state, random) => {
      const record = (state.undoRecords ?? [])
        .flatMap((candidate) =>
          candidate.kind === "step" && candidate.undoType === "UNDO_BED_STEP" ? [candidate] : [],
        )
        .at(-1);
      return {
        type: "UNDO_BED_STEP",
        ...(record ? { role: record.role, ...undoSubjectField(state, record.subjectId) } : {}),
        ...(record?.unitId ? { actingUnitId: record.unitId } : {}),
        ...(record ? {} : { unitId: id(pick(random, state.units)), bedNumber: 9999 }),
      };
    },
  ],
  // Item 2 (D-296): add or correct an ED request's arrival time, at or before when it was made. Weight
  // 0 and last in the list, so only the coverage sweep sends it and every other builder's weighted
  // draws (the seeded worlds the archive and M1c tests build) stay as they were.
  [
    0,
    movementEvent(
      "RECORD_ED_ARRIVAL_TIME",
      (movement) => movement.originEdId !== undefined && !movement.closure,
      (_state, random, movement) => ({ arrivedAt: movement.openedAt - Math.floor(random() * 240 + 1) }),
    ),
  ],
  // D-332 item 12: a retyped leave return time, sometimes not later than now (refused). Weight 0
  // and last, so only the coverage sweep sends it and every other builder's draws stay as they were.
  [
    0,
    (state, random) => {
      const leaveBed = pick(random, state.leaveBeds);
      return leaveBed
        ? {
            type: "CHANGE_LEAVE_RETURN_TIME",
            leaveBedId: leaveBed.id,
            actingUnitId: leaveBed.unitId,
            expectedReturn: currentNow + int(random, -60, 2880),
          }
        : null;
    },
  ],
  // Q23 (26 Dec 2026): authority added to a leave, refused when already recorded. Weight 0, so only
  // the coverage sweep sends it.
  [
    0,
    (state, random) => {
      const leaveBed = pick(random, state.leaveBeds);
      return leaveBed
        ? { type: "RECORD_LEAVE_AUTHORITY", leaveBedId: leaveBed.id, actingUnitId: leaveBed.unitId }
        : null;
    },
  ],
  // D-332: adding the return-time builder moved the coverage sweep, and Undo of a ward decline was
  // only ever drawn through the generic Undo builder. Weight 0 and last: the sweep always sends it,
  // aimed at any movement (refused when it holds no decline), and no weighted draw changes.
  [0, movementEvent("UNDO_WARD_DECLINE")],
  // H-31: sight the latest uploaded transport order, sometimes with a blank or over-long name or a
  // stale form id (refused). Weight 0 and last, so only the coverage sweep sends it and every other
  // builder's weighted draws stay as they were.
  [
    0,
    (state, random) => {
      const movement = pick(random, state.movements.filter(hasUnsightedOrder));
      const order = movement ? uploadedTransportOrder(movement) : undefined;
      // No unsighted order yet: still sent, aimed at nothing, so the sweep always sends it (refused).
      if (!movement || !order)
        return { type: "RECORD_ORDER_SIGHTED", movementId: MISSING_ID, formId: "missing-form", name: "J. Citizen" };
      const name = chance(random, 0.85)
        ? "J. Citizen"
        : pick(random, ["", "   ", "X".repeat(ORDER_SIGHTING_NAME_MAX + 1)]);
      return {
        type: "RECORD_ORDER_SIGHTED",
        movementId: movement.id,
        formId: chance(random, 0.95) ? order.id : "missing-form",
        name,
      };
    },
  ],
  // R2-14-6 and R2-14-7: a corrected identity, and a departure recorded in error.
  [
    0,
    (state, random) => {
      const person = pick(random, state.patients);
      return {
        type: "CORRECT_PATIENT_IDENTITY",
        patientId: person?.id ?? MISSING_ID,
        umrn: person?.umrn ?? "",
        givenName: person?.givenName ?? "",
        familyName: `Corrected${int(random, 1, 9_999)}`,
        dateOfBirth: person?.dateOfBirth ?? "",
      };
    },
  ],
  [
    0,
    (state, random) => {
      const left = pick(
        random,
        state.admissions.filter((candidate) => candidate.state === "departed"),
      );
      return {
        type: "CORRECT_DEPARTURE",
        admissionId: left?.id ?? MISSING_ID,
        actingUnitId: left?.unitId ?? MISSING_ID,
      };
    },
  ],
  // FLOW-17: the follow-up draw needs a blank UMRN, which some windows never create.
  // The sweep must still send the event, even when there is no eligible patient.
  [
    0,
    (state, random) => ({
      type: "RECORD_PATIENT_UMRN",
      patientId: state.patients.find(({ umrn }) => umrn === "")?.id ?? MISSING_ID,
      umrn: `SYN-LATE-${int(random, 1, 99_999)}`,
    }),
  ],
  // FLOW-15: a window may never draw a correction just after booking. Sweep it too,
  // targeting an open booking when possible and exercising refusal otherwise.
  [
    0,
    (state) => {
      const movement = state.movements.find((m) => bookingCanBeAmended(m.transport, Boolean(m.closure)));
      // A job awaiting its CAD number can already change its ETA.
      const eta = currentNow + 30;
      return {
        type: "AMEND_TRANSPORT_BOOKING",
        role: "coordinator",
        movementId: movement?.id ?? MISSING_ID,
        estimatedAt: movement?.transport?.estimatedAt === eta ? eta + 15 : eta,
      };
    },
  ],
  // Items 116 and 119 (18 Dec 2026): weight 0 and last, the same convention, so the weighted draws
  // stay as they were. "Referred by" on an ED-origin journey, a different choice from the one held.
  [
    0,
    (state, random) => {
      const movement = prefer(random, state.movements, (m) => m.originEdId !== undefined && !m.closure);
      return {
        type: "RECORD_REFERRED_BY",
        movementId: id(movement),
        referredBy: pick(
          random,
          REFERRED_BY_KINDS.filter((kind) => kind !== movement?.referredBy),
        ),
      };
    },
  ],
  // The ward's expected bed time on an open accepted move: a whole hour from the listed choices.
  [
    0,
    (state, random) => {
      const movement = prefer(random, state.movements, (m) => m.acceptedUnitId !== undefined && !m.closure);
      return {
        type: "RECORD_EXPECTED_BED_TIME",
        movementId: id(movement),
        ...(movement?.acceptedUnitId ? { actingUnitId: movement.acceptedUnitId } : {}),
        at: pick(random, expectedBedTimeChoices(currentNow)),
      };
    },
  ],
  // REG-114 and BL-33: take back an ask to more wards. Weight 0 and last, the same convention; aimed
  // at the newest ask still holding its undo record, else at any referral (refused).
  [
    0,
    (state, random) => {
      const record = [...(state.undoRecords ?? [])]
        .reverse()
        .find((entry) => entry.kind === "step" && entry.undoType === "UNDO_ASK_MORE_WARDS");
      return {
        type: "UNDO_ASK_MORE_WARDS",
        referralId: record?.kind === "step" ? record.subjectId : id(referralFor(state, random)),
      };
    },
  ],
  // FE-06 (31 Dec 2026): weight 0 and last, so only the coverage sweep sends it and the weighted
  // draws stay as they were.
  [
    0,
    (state, random) => {
      const stay = stayFor(state, random, occupied);
      return { type: "RECORD_HOLD_UP_CHASED", admissionId: id(stay), actingUnitId: stay?.unitId ?? MISSING_ID };
    },
  ],
];

/**
 * Batch 3 items 21 and 23: accept a waiting hand-over as its receiving desk (the demo seeds one),
 * hand an open carer callback on as its owner, tick one off, or record one on a current stay. The
 * kind is chosen by `pickKind`, falling through to recording when its subject is missing.
 */
function handoverWorkDraft(state: WardFlowState, pickKind: number): Draft {
  const waiting = (state.handedItems ?? []).find((record) => record.acceptedAt === undefined);
  const owned = (state.carerCallbacks ?? []).find((record) => record.madeAt === undefined);
  if (waiting && pickKind === 0)
    return {
      type: "ACCEPT_HANDED_ITEM",
      role: waiting.to.role,
      handedItemId: waiting.id,
      ...(waiting.to.unitId ? { actingUnitId: waiting.to.unitId } : {}),
    };
  if (owned && pickKind === 1)
    return {
      type: "HAND_OVER_ITEM",
      role: owned.owner.role,
      item: { kind: "callback", callbackId: owned.id },
      toRole: owned.owner.role === "coordinator" ? "ward" : "coordinator",
      ...(owned.owner.unitId ? { actingUnitId: owned.owner.unitId } : {}),
    };
  if (owned && pickKind === 2) return { type: "MARK_CARER_CALLBACK_MADE", role: "coordinator", callbackId: owned.id };
  const stay = state.admissions.find((admission) => admission.state === "occupied");
  return {
    type: "RECORD_CARER_CALLBACK",
    role: "coordinator",
    admissionId: stay?.id ?? MISSING_ID,
    bestAfter: Math.floor(currentNow) + 60,
  };
}

/**
 * The one-tap pull route (mechanics and clock audit, 14 Nov 2026, D-210 (Josh, 14 Nov 2026)): the
 * Referrals board's "Pull the bed" raises the journey from an accepted referral and pulls the bed in
 * one event (`RAISE_REFERRAL` with `referralId`, `acceptedUnitId` and `pullBed`). An ED-source
 * referral raises it from that ED. Sent only with `nextEvent`'s `pullRoute` option, so the coverage
 * runs other tests pin keep their exact random streams.
 */
const pullRouteDraft: Builder = (state, random) => {
  const chosen = pick(random, acceptedReferralsAwaitingPull(state.referrals, state.units, state.movements));
  if (!chosen) return null;
  const referral = chosen.referral;
  const arm = referral.destinations.find(
    (candidate) => candidate.state === "accepted" && candidate.destination.kind === "psychiatric_ward",
  );
  const destination = (arm?.destination ?? {}) as {
    sex?: string;
    gender?: string;
    secureBedNeeded?: boolean;
    highAcuityNursingNeeded?: boolean;
  };
  const fromEd = referral.source === "ed_medical" || referral.source === "ambulance";
  const ed = fromEd
    ? allEmergencyDepartments().find((candidate) => candidate.siteCode === referral.originSiteCode)
    : undefined;
  return {
    type: "RAISE_REFERRAL",
    role: "coordinator",
    ...(ed ? { edId: ed.id } : {}),
    referralId: referral.id,
    acceptedUnitId: chosen.unitId,
    pullBed: true,
    draft: {
      cohort: referral.ageBand,
      security: destination.secureBedNeeded ? "Secure" : "Open",
      sex: destination.sex,
      gender: destination.gender,
      highAcuity: destination.highAcuityNursingNeeded === true,
      observation: observationAt("general"),
      legalStatus: "Voluntary",
      legalFormCode: null,
      urgency: referral.urgency,
      ...(referral.atsCategory !== undefined ? { atsCategory: referral.atsCategory } : {}),
    },
  };
};

/**
 * An ED or ambulance referral is raised in the community desk's name (R9: role `ed` carries only
 * `ed_medical`, role `ward` only `psychiatric_ward`), so the pull route's ED-source referrals are
 * received whichever role the step would have drawn. No random draw, so pinned streams stay put.
 */
function withEdSourceRole(draft: Draft): Draft {
  return draft.source === "community" ? draft : { ...draft, role: "community" };
}

/** Whether the run being built sends the one-tap pull route and ED-source referrals. */
let currentPullRoute = false;

const ALL_BUILDERS = [...BUILDERS, ...MORE_BUILDERS];

/**
 * L15-3: the builders' weights, in order. A builder added late must have weight 0 and sit last, or
 * every seed's random stream shifts; the fuzz order test reads this.
 */
export const FUZZ_BUILDER_WEIGHTS: readonly number[] = ALL_BUILDERS.map(([weight]) => weight);

const TOTAL_WEIGHT = ALL_BUILDERS.reduce((sum, [weight]) => sum + weight, 0);

/** Event types the generator can send, for the coverage assertion in the test. */
export const FUZZED_EVENT_TYPES = new Set<WardFlowEvent["type"]>();

function chooseBuilder(random: Random): Builder {
  let roll = random() * TOTAL_WEIGHT;
  for (const [weight, builder] of ALL_BUILDERS) {
    roll -= weight;
    if (roll < 0) return builder;
  }
  return ALL_BUILDERS[ALL_BUILDERS.length - 1][1];
}

/**
 * The event time `nextEvent` is building for, so planned times sit ahead of the run's clock rather
 * than the fixed anchor (a long run would otherwise book arrivals in the past).
 */
let currentNow = NOW_ANCHOR;

/** The demonstration clock the screens would pass: anchor, plus elapsed time, plus jumps. */
export function nowFor(state: WardFlowState, step: number): number {
  return NOW_ANCHOR + state.clockOffsetMinutes + step * 5;
}

/** One step in this many is a sweep step (see `nextEvent`), unless more are needed (below). */
const SWEEP_EVERY = 8;

/**
 * Consecutive seeds whose sweep steps together must visit every builder: the safety test's default
 * run and the nightly window (`engine-fuzz-window.mjs`) are 16 seeds.
 */
const SWEEP_WINDOW_SEEDS = 16;

/**
 * Sweep steps per seed: one in `SWEEP_EVERY`, or more when the builder list has outgrown that, so
 * any `SWEEP_WINDOW_SEEDS` consecutive seeds still visit every builder. Before 18 Nov 2026 the count
 * was fixed at 12 per 100 steps (192 per window) while the list had grown to 203, so each nightly
 * window skipped 11 builders and its coverage check failed for whichever types landed in that gap.
 */
function sweepsPerSeed(steps: number): number {
  return Math.max(Math.floor(steps / SWEEP_EVERY), Math.ceil(ALL_BUILDERS.length / SWEEP_WINDOW_SEEDS));
}

/** The index of the builder this step sweeps, or undefined for a weighted draw. */
function sweepIndex(seed: number | undefined, step: number, steps: number): number | undefined {
  if (seed === undefined) return undefined;
  const perSeed = sweepsPerSeed(steps);
  const every = Math.max(1, Math.floor(steps / perSeed));
  const visit = Math.floor(step / every);
  if (step % every !== every - 1 || visit >= perSeed) return undefined;
  return (seed * perSeed + visit) % ALL_BUILDERS.length;
}

function sweepBuilder(seed: number | undefined, step: number, steps: number): Builder | undefined {
  const index = sweepIndex(seed, step, steps);
  return index === undefined ? undefined : ALL_BUILDERS[index][1];
}

/**
 * How many builders no sweep step visits across `seeds` consecutive seeds of `steps` steps, so a
 * test can pin that any nightly window sweeps every builder. The last step is the hand-over draft.
 */
export function unsweptBuilderCount(firstSeed: number, seeds = SWEEP_WINDOW_SEEDS, steps = 100): number {
  const visited = new Set<number>();
  for (let seed = firstSeed; seed < firstSeed + seeds; seed += 1)
    for (let step = 0; step < steps - 1; step += 1) {
      const index = sweepIndex(seed, step, steps);
      if (index !== undefined) visited.add(index);
    }
  return ALL_BUILDERS.length - visited.size;
}

/**
 * The next event for this state. Never null: retries until a builder has a subject.
 *
 * With `seed`, every `SWEEP_EVERY`th step (closer when `sweepsPerSeed` needs more) takes the next
 * builder in list order instead of a weighted draw, starting where the previous seed's sweep stopped,
 * so any `SWEEP_WINDOW_SEEDS` consecutive seeds send every builder at least once however small its weight.
 * Still reproducible from the seed alone. A builder with no subject falls back to a weighted draw.
 */
export function nextEvent(
  state: WardFlowState,
  random: Random,
  step: number,
  seed?: number,
  steps = 100,
  options: { readonly pullRoute?: boolean } = {},
): WardFlowEvent {
  currentNow = nowFor(state, step);
  currentPullRoute = options.pullRoute === true;
  const sweep = sweepBuilder(seed, step, steps);
  // A support notification's Undo lasts five minutes, one step here, so a weighted draw rarely
  // lands on it in time. Sometimes press it at once, as the toast offers, so the coverage run sees it.
  const justTold = (state.undoRecords ?? []).at(-1);
  if (
    !sweep &&
    justTold?.kind === "step" &&
    justTold.undoType === "UNDO_SUPPORT_NOTIFICATION" &&
    currentNow - justTold.at <= 5 &&
    chance(random, 0.5)
  ) {
    FUZZED_EVENT_TYPES.add("UNDO_SUPPORT_NOTIFICATION");
    return {
      type: "UNDO_SUPPORT_NOTIFICATION",
      role: justTold.role,
      now: currentNow,
      ...undoSubjectField(state, justTold.subjectId),
      ...(justTold.unitId ? { actingUnitId: justTold.unitId } : {}),
    } as unknown as WardFlowEvent;
  }
  // H-31: an uploaded transport order is sometimes sighted straight away. The draw is made only while
  // an unsighted order exists, so runs that never upload one keep their random streams.
  const unsightedOrder = state.movements.find(hasUnsightedOrder);
  const orderToSight = unsightedOrder && uploadedTransportOrder(unsightedOrder);
  if (!sweep && unsightedOrder && orderToSight && chance(random, 0.5)) {
    FUZZED_EVENT_TYPES.add("RECORD_ORDER_SIGHTED");
    return {
      type: "RECORD_ORDER_SIGHTED",
      role: "ward",
      now: currentNow,
      movementId: unsightedOrder.id,
      formId: orderToSight.id,
      name: "J. Citizen",
    } as unknown as WardFlowEvent;
  }
  // FLOW-15 (D-441 item 4): a CAD number just booked or added is sometimes corrected, with a new ETA.
  // Drawn only while such a job exists, so runs that never reach one keep their random streams.
  const justAddedCad = state.movements.find(
    (candidate) =>
      !candidate.closure &&
      candidate.transport !== undefined &&
      (candidate.transport.cadAdded !== undefined ||
        (candidate.transport.cadNumber !== undefined &&
          currentNow - (candidate.transport.bookedAt ?? -Infinity) <= 5)) &&
      candidate.transport.amendments === undefined &&
      candidate.transport.collectedAt === undefined,
  );
  if (!sweep && justAddedCad && chance(random, 0.5)) {
    FUZZED_EVENT_TYPES.add("AMEND_TRANSPORT_BOOKING");
    return {
      type: "AMEND_TRANSPORT_BOOKING",
      role: "coordinator",
      now: currentNow,
      movementId: justAddedCad.id,
      cadNumber: `CAD${int(random, 1000, 9999)}`,
      estimatedAt: currentNow + 30,
    } as unknown as WardFlowEvent;
  }
  // FLOW-17 (D-441 item 5): a UMRN to allocate later is sometimes filled, drawn only while one exists.
  const toAllocate = state.patients.find((candidate) => candidate.umrn === "");
  if (!sweep && toAllocate && chance(random, 0.5)) {
    FUZZED_EVENT_TYPES.add("RECORD_PATIENT_UMRN");
    return {
      type: "RECORD_PATIENT_UMRN",
      role: "coordinator",
      now: currentNow,
      patientId: toAllocate.id,
      umrn: `SYN-LATE-${int(random, 1, 99_999)}`,
    } as unknown as WardFlowEvent;
  }
  // The same for a site's handover sign-off (Q61): its Undo is only within the undo window, so
  // sometimes take it back at once, as the bed manager who signed it.
  if (
    !sweep &&
    justTold?.kind === "step" &&
    justTold.undoType === "UNDO_SITE_HANDOVER_SIGN_OFF" &&
    currentNow - justTold.at <= UNDO_WINDOW_MINUTES &&
    chance(random, 0.5)
  ) {
    FUZZED_EVENT_TYPES.add("UNDO_SITE_HANDOVER_SIGN_OFF");
    return {
      type: "UNDO_SITE_HANDOVER_SIGN_OFF",
      role: justTold.role,
      now: currentNow,
      siteCode: justTold.subjectId.replace(/^site-handover:/, ""),
    } as unknown as WardFlowEvent;
  }
  // The same for a governance review (11 Nov 2026): merging the ward arrival batch with Batch 1 moved
  // the random runs so no seed drew the undo in time. Sometimes take the newest review back at once,
  // as the coordinator. The draw is made only while one can be undone, so other runs do not move.
  const lastReview = state.auditReviews.at(-1);
  if (
    !sweep &&
    lastReview !== undefined &&
    lastReview.generation === state.worldGeneration &&
    currentNow - lastReview.at <= UNDO_WINDOW_MINUTES &&
    chance(random, 0.5)
  ) {
    FUZZED_EVENT_TYPES.add("UNDO_AUDIT_REVIEW");
    return {
      type: "UNDO_AUDIT_REVIEW",
      role: "coordinator",
      now: currentNow,
      reviewId: lastReview.id,
      expectedGeneration: state.worldGeneration,
    } as unknown as WardFlowEvent;
  }
  // Aimed on 9 Nov 2026, when adding the staff request builders shifted the random runs: a reset is
  // counted as accepted only from a state with no refusal yet, so now and then reset at the first step.
  // Batch 3 items 21 and 23 (10 Nov 2026): each seeded run's last step sends one of the four, by
  // seed, so no earlier step's draw moves and a short run still sends every one.
  if (seed !== undefined && step === steps - 1) {
    const draft = handoverWorkDraft(state, seed % 4);
    FUZZED_EVENT_TYPES.add(draft.type);
    return { now: currentNow, ...draft } as unknown as WardFlowEvent;
  }
  if (seed !== undefined && step === 0 && seed % 25 === 0) {
    FUZZED_EVENT_TYPES.add("RESET_SCENARIO");
    return { type: "RESET_SCENARIO", role: "demo", now: currentNow } as WardFlowEvent;
  }
  // The one-tap pull route, a quarter of the time while an accepted referral waits for its bed.
  if (currentPullRoute && !sweep && chance(random, 0.25)) {
    const draft = pullRouteDraft(state, random);
    if (draft) {
      FUZZED_EVENT_TYPES.add(draft.type);
      return { now: currentNow, ...draft } as unknown as WardFlowEvent;
    }
  }
  for (let attempt = 0; ; attempt += 1) {
    const draft = (attempt === 0 && sweep ? sweep : chooseBuilder(random))(state, random);
    if (!draft) continue;
    const permitted = EVENT_ROLE[draft.type];
    const role = chance(random, 0.9) && permitted.length > 0 ? pick(random, permitted) : pick(random, ALL_ROLES);
    FUZZED_EVENT_TYPES.add(draft.type);
    const event = { now: currentNow, ...draft, role: draft.role ?? role };
    return event as unknown as WardFlowEvent;
  }
}
