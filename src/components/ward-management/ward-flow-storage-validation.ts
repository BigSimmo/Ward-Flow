import { unlistedTeamHours } from "./referrals/listed-team-hours";
import { isOutOfAreaReasonRecord } from "@/components/ward-management/out-of-area/out-of-area-reason";
import { validDischargeRequestNamespace } from "./ward-discharge-records";
import { isOnBehalfReason } from "./ward-on-behalf-reason";
import { dischargeFollowThroughFields } from "./ward-discharge-follow-through-storage";
import {
  restoreRuleProblem,
  storedCapacityProblem,
  storedPlacementInvariants,
  wardOverCapacity,
} from "./ward-flow-storage-invariants";
import { hasDuplicateRetainedUmrns } from "./ward-retained-umrn";
import {
  LATE_POST_DOWNTIME_ENTRY,
  RESTRICTIVE_PRACTICE_IDS,
  SECLUSION_ROOM_STATUS_IDS,
  WARD_INCIDENT_CATEGORY_IDS,
  restrictivePracticeLateness,
} from "@/components/ward-management/restrictive-practice/ward-restrictive-practice";
import { ALREADY_LEFT_REASONS } from "./ward-clinical-reasons";
import { isPatientRegistrationScope } from "./ward-patient-registration";
import * as z from "zod/mini";
import { validCareJourney, validCareChange } from "./ward-care-journey";
import type { WardFlowState } from "./ward-flow-reducer";
import {
  isDelayOwner,
  isDelayedDischargeReason,
  isDischargeBarrier,
  isLeavingDestination,
  isPlannedAdmissionCancelReason,
  isPlannedAdmissionLegalStatus,
  isPlannedAdmissionReason,
  isPlannedAdmissionStayDays,
  PLANNED_ADMISSION_INITIALS_PATTERN,
  PLANNED_ADMISSION_STATES,
  isStayBlockRecords,
} from "./ward-admissions";
import { WARD_WITHHELD_ID } from "./ward-withheld";
import { referralIntakeError, type ReferralIntakeDetails } from "./referrals/referral-submission";
import { alternativesConsideredError } from "./referrals/referral-alternatives"; // Feature 26
import { REFERRAL_INFORMATION_NEED_IDS } from "./referrals/referral-information-needs";
import { REFERRAL_CONTACT_OUTCOME_IDS, REFERRAL_OWNER_DESKS } from "./referrals/referral-owner-and-calls";
import { REFERRAL_COMMITMENT_STEP_IDS } from "./referrals/referral-commitments";
import { storedEscalationCalls } from "./escalation/escalation-calls-schema";
import {
  MOVEMENT_STAGES,
  COHORTS,
  RECORDED_SEXES,
  REFERRAL_GENDERS,
  BED_RELEASE_STATES,
  REFERRAL_ADDRESSING_STATES,
  ABSENCE_STEPS,
  REFERRAL_DECLINE_REASONS,
  SUPPORT_SERVICE_TYPES,
  PULL_FORM_FIELDS,
} from "./ward-model";
import { isWardChoiceReasons, type WardChoiceReasons } from "./ward-choice-checks";
import { BROADCAST_ANSWER_LABELS } from "./alerts/ward-broadcast-model";
import { validateConfiguration } from "./ward-configuration";
import { WARD_CLOSURE_REASONS, type WardClosureReason } from "./ward-closure";
import { unitBedFields } from "./ward-flow-storage-bed-fields";
import {
  confirmationCorrectionFields,
  departureCorrectionFields,
  identityCorrectionFields,
} from "./ward-flow-storage-correction-fields";
import { storedTriageRecords } from "./triage/triage-record-schema";
import {
  ACCEPTANCE_CONDITION_AGREED_WITH,
  ACCEPTANCE_CONDITION_KINDS,
  CANCELLED_MOVE_CHECK_ITEMS,
  CANCELLED_MOVE_CHECK_MARKS,
  CLOSURE_TRANSITION_ITEM_KINDS,
  RESTRICTION_REVIEWER_ROLES,
  WARD_RESTRICTION_KINDS,
} from "./loop-checks/ward-loop-checks";
import {
  BED_MEETING_ACTION_KINDS,
  BED_MEETING_ACTION_OWNERS,
  type BedMeetingActionKind,
} from "./bed-meeting/bed-meeting-actions";
import {
  isDischargeCriteriaRecord,
  isPatientSpecificItem,
  PATIENT_SPECIFIC_CRITERIA_MAX,
  type DischargeCriteriaRecord,
} from "./ward-discharge-criteria";
import { TYPED_TEXT_NOT_KEPT } from "./ward-flow-demo-storage-constants";
import { REFERRED_BY_KINDS } from "./ward-model-referral-parts";
import { CLINICAL_FOLLOW_UP_RESULTS, FOLLOW_UP_UMRN } from "./ward-clinical-follow-up";
import { isDirectoryEntryId } from "./on-call/on-call-checks";
import { WARD_FLOW_ROLE_LABELS, type WardFlowRole } from "./ward-flow-roles";
import { PULL_HOLD_EXTENSION_MINUTES } from "./ward-operational-defaults";
import { legalFormExpiryCorrection } from "./ward-flow-storage-legal-form-rules";
import { STORED_PATIENT_CARE_PLAN_FIELDS } from "./ward-patient-care-plans-storage";
import { homeServiceReturn, repatriation, role, supportNotification } from "./ward-flow-storage-return-rules";
import { isSnoozeReason } from "./ward-inbox-snooze";
import { scenarioWardNetwork, WARD_SCENARIOS } from "./ward-scenarios";
import { communityTeamById } from "./community/community-derivations";
import { ENTRY_CORRECTION_REASONS, LATE_ENTRY_REASONS } from "./ward-clinical-reasons";
import { PLACE_WISHES } from "./ward-place-wish-choices";
import { syntheticGovernanceAuditEvents } from "./ward-governance-seed";
import { isBreakGlassReviewId } from "./ward-break-glass-review-id";
import { UNDO_STEP_ACTIONS } from "./ward-undo";
import { BED_RELEASE_BLOCKERS, OVERRIDE_REASONS } from "./ward-change-reasons";
import { dischargeLogisticsFields } from "./discharges/discharge-dependency-validation";
import { numberedBedKind } from "./ward-bed-designation";
import { isObservation, type Observation } from "./ward-observation";
import { isTentativeDiagnosisBlock } from "./ward-diagnosis";
import { isCommunityReferralPurpose } from "./ward-model-referral-parts";
import { storedStaffRequests } from "./staffing/staff-requests-schema";
import { pilotControlRowsBelong, pilotControlStoredFields } from "./ward-flow-pilot-control-schema";
import { storedCarerCallbacks, storedHandedItems } from "@/components/ward-management/handover-work-schema";

// D-72: numbered device-copy stand-ins keep typed criteria distinct.
export function typedCriterionNotKept(n: number): string {
  return n === 1 ? TYPED_TEXT_NOT_KEPT : `${TYPED_TEXT_NOT_KEPT} (${n})`;
}
const CRITERION_STAND_INS: ReadonlySet<string> = new Set(
  Array.from({ length: PATIENT_SPECIFIC_CRITERIA_MAX }, (_, index) => typedCriterionNotKept(index + 1)),
);

// D-18/D-65/D-72: restore fixed criteria and typed-text stand-ins only.
function isDeviceCopyDischargeCriteriaRecord(value: unknown): value is DischargeCriteriaRecord {
  return (
    isDischargeCriteriaRecord(value) &&
    value.items.every((item) => !isPatientSpecificItem(item) || CRITERION_STAND_INS.has(item.criterion))
  );
}

// Restore validates nested values, collection shapes, then cross-row consistency in order.
// `nested` refuses undefined, so optional fields must be absent. Strict identity/care records
// refuse unknown keys to prevent restoring free text.
type RecordValue = Record<string, unknown>;
const object = (v: unknown): v is RecordValue => typeof v === "object" && v !== null && !Array.isArray(v);
const fits = (schema: z.ZodMiniType, value: unknown) => schema.safeParse(value).success;
// zod 4 numbers refuse NaN and both infinities, and `z.int()` is a safe integer.
const finite = z.number();
const maybeAt = z.optional(finite); // Psychiatry review and ward wait list instants (9 Nov 2026).
const counter = z.int().check(z.nonnegative());
const text = z.string();
const bool = z.boolean();
const record = z.looseObject({});
const records = z.array(record);
const strings = z.array(text);
const nullableFinite = z.nullable(finite);
const nullableText = z.nullable(text);
const urgency = z.literal([1, 2, 3]);
/** A bed number: a whole number from 1. `Number.isInteger`, unlike `z.int()`, has no size cap. */
const bed = z.number().check(z.gte(1)).check(z.refine(Number.isInteger));
/** A link to another record: absent, null, or an id that `consistent` resolves. */
const link = z.optional(nullableText);
/** A list that a stored state must hold empty. */
const empty = z.array(z.unknown()).check(z.maxLength(0));
/** An object whose every value matches `value`; `consistent` checks the keys where they are ids. */
const entries = <T extends z.ZodMiniType>(value: T) => z.catchall(z.object({}), value);
const stamped = z.looseObject({ at: finite, by: text });
/** A saved late entry holds its reason, a current one does not, and a time at the 24 hour boundary may hold either (D-345). */
function lateReasonMatches(at: number, recordedAt: number, hasReason: boolean): boolean {
  const lateness = restrictivePracticeLateness(at, recordedAt);
  return lateness === "boundary" || (lateness === "late") === hasReason;
}

const distinctIds = (rows: readonly { id: string }[]) => new Set(rows.map((row) => row.id)).size === rows.length;
const id = text.check(z.minLength(1));

// Pass 1: rules for known keys at any depth. A history list holds rows with a finite time and the
// named text fields; a record key holds an object; a unit list holds strings.
const history = (shape: z.core.$ZodShape) => z.array(z.looseObject({ at: finite, ...shape }));
const legalFormRule = z.looseObject({
  code: text,
  region: z.optional(z.enum(["metro", "country"])),
  ageBand: z.optional(z.enum(["adult", "under_18"])),
});
const medicalClearanceRule = z.looseObject({ cleared: bool, at: finite });
const closureRule = z.looseObject({ at: finite, outcome: text, reason: text });
const NESTED_KEY_RULES = new Map<string, z.ZodMiniType>([
  ["statusChanges", history({ from: text, to: text, by: text, reason: text })],
  ["urgencyChanges", history({ by: text, reason: text, from: urgency, to: urgency })],
  ["overrides", history({ by: text, reason: text, unitIds: strings })],
  ["declines", history({ unitId: text, reason: z.optional(text) })],
  ["withdrawnReferrals", history({ unitId: text, reason: text })],
  [
    "referralAnswerHistory",
    history({ unitId: text, answer: z.enum(["waitlisted", "no_bed", "declined", "withdrawn"]) }),
  ],
  ["unwinds", history({ kind: text, by: text, reason: text })],
  // D-191: a pull's entry may name the pull form facts its desk changed, from the fixed list only.
  // FE-24: it may also hold the hold-up note the pull cleared.
  [
    "stageChanges",
    history({
      to: text,
      by: text,
      changedOnPull: z.optional(z.array(z.enum(PULL_FORM_FIELDS))),
      clearedHoldUp: z.optional(text),
    }),
  ],
  // `by` is a role key: an arbitrary string such as "__proto__" would reach the role label lookup.
  [
    "escalations",
    history({
      by: z.optional(z.enum(Object.keys(WARD_FLOW_ROLE_LABELS) as [string, ...string[]])),
      contact: text,
      triedUnitIds: strings,
    }),
  ],
  ["legalFormExpiryHistory", history({ by: text, basis: text })],
  ["legalFormExpiryCorrections", z.array(legalFormExpiryCorrection)],
  ["legalFormReceiptCorrections", history({ by: text, reason: text })],
  ["genderChanges", history({ by: text, to: text })],
  // FE-19 (clinical sitting 26 Dec 2026).
  ["urgencyRaises", history({ by: text, reason: text, from: urgency, to: urgency })],
  ["supersededExaminations", history({ outcome: text })],
  // Q11 and Q28d (26 Dec 2026): each examination correction with what the entry said before.
  ["examinationCorrections", history({ by: text, reason: z.enum(ENTRY_CORRECTION_REASONS), previous: record })],
  // Make Room and eligibility read `unitIds`; the tick is only ever stored as `true`.
  ["genderPlacements", history({ by: text, unitIds: strings, reason: text, wardChecked: z.literal(true) })],
  ...["destinations", "corrections", "urgentFlagHistory", "uploadedForms"].map((key) => [key, records] as const),
  ["legalForm", legalFormRule],
  ["medicalClearance", medicalClearanceRule],
  ["closedAfterDeclines", z.looseObject({ at: finite, by: text })],
  ["transportNeed", z.looseObject({ needed: bool, at: finite })],
  ["psychReview", z.strictObject({ requestedAt: finite, registrarSeenAt: maybeAt, consultantSeenAt: maybeAt })],
  ...["crewArrivedAt", "crewHandedOverAt", "crewReleasedAt"].map((key) => [key, maybeAt] as const), // Never null.
  ["escalationCalls", storedEscalationCalls], // Escalation calls (D-133): fixed lists, a time and a desk.
  ["closure", closureRule],
  // R2-7-17: both arrival times and the ward's choice.
  ["arrivalTimeCheck", z.strictObject({ crewArrivedAt: finite, at: finite, used: z.enum(["crew", "now"]), by: text })],
  ...[
    "legalClock",
    "transport",
    "examination",
    "examined",
    "urgentFlag",
    "expectFlag",
    "referralAbsence",
    "arrivalDetails",
    "arrivalException",
    "legalMismatch",
    "escalation",
    "destination",
    "about",
    "actor",
    "subject",
    "details",
  ].map((key) => [key, record] as const),
  ...["referredUnitIds", "waitlistedUnitIds", "triedUnitIds", "closedBayIds", "intakeConstraints"].map(
    (key) => [key, strings] as const,
  ),
  ["atsCategory", z.literal([1, 2, 3, 4, 5])],
]);
const TIME_KEY = /^at$|At$|Minutes$/;

function isReferralIntakeCandidate(value: unknown): value is ReferralIntakeDetails {
  return (
    object(value) &&
    object(value.catchment) &&
    typeof value.reasonForReferral === "string" &&
    typeof value.legalStatus === "string" &&
    Array.isArray(value.riskFlags) &&
    object(value.medicalClearance) &&
    typeof value.triageAndRampCompleted === "boolean" &&
    Array.isArray(value.charts) &&
    typeof value.additionalDocuments === "boolean" &&
    object(value.referrer)
  );
}

/** Check nested containers before any screen or allocator can touch them. This is a recovery
 * fence, not a producer: a rejected payload is never repaired or mixed with fixture records. */
function nested(value: unknown, depth = 0): boolean {
  if (depth > 40) return false;
  if (value === null || typeof value === "string" || typeof value === "boolean") return true;
  if (typeof value === "number") return Number.isFinite(value);
  if (Array.isArray(value)) return value.every((item) => item !== null && nested(item, depth + 1));
  if (!object(value)) return false;
  for (const [key, item] of Object.entries(value)) {
    if (["__proto__", "constructor", "prototype"].includes(key)) return false;
    // A drawer referral's intake has its own shape (string times, a clearance with no `at`) and its
    // own validator, the one RECEIVE_REFERRAL applies. The generic walk below misread it and
    // refused every world holding one, so no such scenario could be saved (review finding A2-1).
    if (key === "intake") {
      if (!isReferralIntakeCandidate(item) || referralIntakeError(item) !== null) return false;
      continue;
    }
    // A validated settings record (including its audit copies) uses null for a closed weekday.
    // All other arrays still refuse nulls. Only listed teams may be stored.
    if (key === "communityTeamHours") {
      const configuration = validateConfiguration(value);
      if (!configuration || unlistedTeamHours(configuration)) return false;
      continue;
    }
    const rule = NESTED_KEY_RULES.get(key);
    if (rule && !fits(rule, item)) return false;
    if (TIME_KEY.test(key) && !fits(nullableFinite, item)) return false;
    if (!nested(item, depth + 1)) return false;
  }
  return true;
}
// Pass 2: row shapes.

// D-38: a community treatment order is the one non-text patient field: Form 5A, a finite recorded
// time and a role label. D-40: earlier orders have each ended, and hold the same four facts and
// nothing else. Neither may carry another key.
const endedOrder = z.strictObject({
  form: z.literal("5A"),
  recordedAt: finite,
  recordedBy: text,
  endedAt: finite,
  dueAt: z.optional(finite),
});
// Q28g (26 Dec 2026): a listed choice, when and which role, for the person and for the family.
const placeWishEntry = {
  choice: z.enum(PLACE_WISHES),
  at: finite,
  by: z.enum(Object.keys(WARD_FLOW_ROLE_LABELS) as [string, ...string[]]),
};
const placeWish = z.strictObject({
  ...placeWishEntry,
  earlier: z.optional(z.array(z.strictObject(placeWishEntry))),
});
const storedPlaceWishes = z.strictObject({ person: z.optional(placeWish), family: z.optional(placeWish) });
const patient = z.catchall(
  z.object({
    id: text.check(z.regex(/^PT-/)),
    umrn: text,
    givenName: text,
    familyName: text,
    // A9-07 (Josh, 13 Nov 2026): a typed date of birth is held in the device copy as the placeholder
    // (D-18), so adding a person no longer stops saving. A typed date itself is still refused.
    dateOfBirth: z.union([z.literal(TYPED_TEXT_NOT_KEPT), text.check(z.regex(/^\d{4}-\d{2}-\d{2}$/))]),
    communityTreatmentOrder: z.optional(
      z.strictObject({
        form: z.literal("5A"),
        recordedAt: finite,
        recordedBy: text,
        endedAt: z.optional(finite),
        // D-332 item 13: the end time typed from the form, when one was.
        dueAt: z.optional(finite),
        earlier: z.optional(z.array(endedOrder)),
      }),
    ),
    // v10 pass 2: `addedAt` is the one other non-text field, a finite instant when present.
    // Optional, so a save made before it existed loads unchanged; no storage version bump.
    addedAt: z.optional(finite),
    registrationScope: z.optional(
      z.strictObject({ kind: z.enum(["ed", "ward", "team", "site", "service"]), placeId: text }),
    ),
    ...STORED_PATIENT_CARE_PLAN_FIELDS,
    placeWishes: z.optional(storedPlaceWishes),
    ...identityCorrectionFields,
  }),
  // Every other patient field stays plain text.
  text,
);

/** Q11 (26 Dec 2026): the corrections kept on a seclusion, restraint or incident entry. */
const storedCorrections = <Previous extends Parameters<typeof z.strictObject>[0]>(previous: Previous) =>
  z.array(
    z.strictObject({
      at: finite,
      by: z.enum(Object.keys(WARD_FLOW_ROLE_LABELS) as [WardFlowRole, ...WardFlowRole[]]),
      reason: z.enum(ENTRY_CORRECTION_REASONS),
      previous: z.strictObject(previous),
    }),
  );

const capacityFigure = z.looseObject({
  value: counter,
  confirmedAt: finite,
  staleAfterMinutes: counter,
  source: z.enum(["feed", "ward"]),
  revision: z.optional(counter),
  confirmations: z.optional(counter),
  confirmedBy: z.optional(z.enum(["ward", "bed_manager", "coordinator"])),
  wardConfirmedAt: z.optional(finite),
  dayFirstConfirmedAt: z.optional(finite),
});
// Closing the loop, package D (24 Oct 2026): fixed-list choices, ids, instants and role labels only.
const closureTransitionMarkRule = z.strictObject({
  kind: z.enum(CLOSURE_TRANSITION_ITEM_KINDS),
  recordId: id,
  at: finite,
  by: text,
});
const restrictionReviewRule = z.strictObject({
  restriction: z.enum(WARD_RESTRICTION_KINDS),
  reviewer: z.enum(RESTRICTION_REVIEWER_ROLES),
  expectedAt: finite,
  recordedAt: finite,
  by: text,
  startedAt: z.optional(finite),
});
const cancelledMoveCheckRule = z.strictObject({
  item: z.enum(CANCELLED_MOVE_CHECK_ITEMS),
  mark: z.enum(CANCELLED_MOVE_CHECK_MARKS),
  at: finite,
  by: text,
});
const acceptanceConditionRule = z
  .strictObject({
    kind: z.enum(ACCEPTANCE_CONDITION_KINDS),
    unitId: id,
    acceptedAt: z.optional(finite),
    agreedWith: z.enum(ACCEPTANCE_CONDITION_AGREED_WITH),
    agreedBy: text,
    recordedAt: finite,
    readyAt: z.optional(finite),
    met: z.optional(z.strictObject({ at: finite, by: text })),
  })
  .check(z.refine((condition) => (condition.kind === "bed_after_time") === (condition.readyAt !== undefined)));

/** H-0978: the beds a restored ward still has closed by number. Each bed is closed at most once. */
const openClosedBeds = (unit: { closedBeds?: readonly { bedNumber: number; reopenedAt?: number }[] }) =>
  (unit.closedBeds ?? []).filter((mark) => mark.reopenedAt === undefined);

const unit = z
  .looseObject({
    id,
    siteCode: text,
    name: text,
    cohort: z.enum(COHORTS),
    sexDesignation: z.enum(["Undesignated", "Female only", "Male only"]),
    authorised: bool,
    forensic: bool,
    beds: counter,
    lockedBeds: counter,
    allocatableLocked: counter,
    held: counter,
    blocked: counter,
    speciallingCapacity: counter,
    highAcuityCapacity: counter,
    sexMix: z.looseObject({ Female: counter, Male: counter }),
    empty: capacityFigure,
    allocatable: capacityFigure,
    reservationReleaseCapacityConflicts: z.optional(
      z.array(
        z.looseObject({
          movementId: text,
          at: finite,
          admissionId: z.optional(id),
          allocatableBefore: counter,
          allocatableLockedBefore: counter,
          lockedBedReleased: bool,
          numberedCapacityMismatch: z.optional(z.literal(true)),
        }),
      ),
    ),
    arrivalCapacityConflicts: z.optional(z.array(z.looseObject({ movementId: text, at: finite }))),
    // Audit 24-1 CS2-03: seat history of a released pull; its admission no longer exists.
    releasedPullSpans: z.optional(
      z.array(
        z.looseObject({
          admissionId: id,
          pulledAt: finite,
          leftAt: finite,
          bedKind: z.optional(z.enum(["locked", "open"])),
          bedNumber: z.optional(counter),
        }),
      ),
    ),
    isClosed: z.optional(bool),
    readyForNextAt: maybeAt, // Ward wait list (9 Nov 2026): when the ward said it is ready for its next patient.
    ...unitBedFields, // closedBeds (H-0978, item 6) and intakeWindow (item 13)
    // Smart features idea 7: a chosen reason, never typed text.
    admissionsClosure: z.optional(
      z.looseObject({
        reason: z.enum(WARD_CLOSURE_REASONS.map((entry) => entry.id) as [WardClosureReason, ...WardClosureReason[]]),
        at: finite,
        by: text,
        until: z.optional(finite),
        transitionMarks: z.optional(z.array(closureTransitionMarkRule)),
      }),
    ),
    restrictionReviews: z.optional(z.array(restrictionReviewRule)),
    // D-72: fixed-list choices, ids and typed times already read to instants. No typed text.
    restrictivePractice: z.optional(
      z.looseObject({
        episodes: z
          .array(
            z
              .looseObject({
                id: text,
                practice: z.enum(RESTRICTIVE_PRACTICE_IDS),
                admissionId: id,
                startedAt: finite,
                endedAt: z.optional(finite),
                recordedAt: finite,
                recordedBy: text,
                lateStartReason: z.optional(z.literal(LATE_POST_DOWNTIME_ENTRY)),
                endRecordedAt: z.optional(finite),
                lateEndEntry: z.optional(
                  z.strictObject({ reason: z.literal(LATE_POST_DOWNTIME_ENTRY), recordedAt: finite }),
                ),
                endRecordedBy: z.optional(text),
                corrections: z.optional(
                  storedCorrections({
                    practice: z.enum(RESTRICTIVE_PRACTICE_IDS),
                    startedAt: finite,
                    endedAt: z.optional(finite),
                  }),
                ),
              })
              .check(
                z.refine((episode) =>
                  // Q11: a corrected time is no longer the one typed when it was entered, so only the
                  // order of the two times is checked. The correction itself carries the reason.
                  episode.corrections !== undefined
                    ? episode.endedAt === undefined || episode.endedAt >= episode.startedAt
                    : episode.startedAt <= episode.recordedAt &&
                      lateReasonMatches(episode.startedAt, episode.recordedAt, episode.lateStartReason !== undefined) &&
                      (episode.endedAt === undefined || episode.endedAt >= episode.startedAt) &&
                      // The same check for the end as for the start (5 Dec 2026 audit): a late end needs its reason.
                      (episode.endRecordedAt === undefined ||
                        (episode.endedAt !== undefined &&
                          episode.endedAt <= episode.endRecordedAt &&
                          lateReasonMatches(
                            episode.endedAt,
                            episode.endRecordedAt,
                            episode.lateEndEntry !== undefined,
                          ))) &&
                      (episode.lateEndEntry === undefined ||
                        (episode.endedAt !== undefined &&
                          restrictivePracticeLateness(episode.endedAt, episode.lateEndEntry.recordedAt) !== "current")),
                ),
              ),
          )
          .check(z.refine(distinctIds)),
        incidents: z
          .array(
            z
              .looseObject({
                id: text,
                category: z.enum(WARD_INCIDENT_CATEGORY_IDS),
                at: finite,
                recordedAt: finite,
                recordedBy: text,
                corrections: z.optional(
                  storedCorrections({ at: finite, category: z.enum(WARD_INCIDENT_CATEGORY_IDS) }),
                ),
              })
              .check(z.refine((incident) => incident.corrections !== undefined || incident.at <= incident.recordedAt)),
          )
          .check(z.refine(distinctIds)),
        seclusionRoom: z.optional(
          z.looseObject({
            status: z.enum(SECLUSION_ROOM_STATUS_IDS),
            at: finite,
            by: text,
          }),
        ),
      }),
    ),
  })
  // CONFIRM_CAPACITY records an aggregate ward observation, which may disagree with the older feed
  // empty count and does not rewrite the separately recorded locked count. Each count is bounded
  // above; recovery must not invent a relationship the producer rejects.
  .check(
    z.refine(
      (unit) =>
        unit.empty.value <= unit.beds &&
        (unit.closedBeds ?? []).every((mark) => mark.bedNumber <= unit.beds) &&
        (unit.closedBeds ?? []).every((mark) => mark.reopenedAt === undefined || mark.reopenedAt >= mark.at) &&
        new Set(openClosedBeds(unit).map((mark) => mark.bedNumber)).size === openClosedBeds(unit).length &&
        unit.allocatable.value <= unit.beds &&
        unit.lockedBeds <= unit.beds &&
        unit.allocatableLocked <= unit.lockedBeds &&
        unit.held + unit.blocked <= unit.beds &&
        // Release conflicts are bounded historical observations, not evidence of an arrival or a
        // reason to relax any count invariant.
        (unit.reservationReleaseCapacityConflicts ?? []).every(
          (conflict) =>
            conflict.allocatableBefore <= unit.beds &&
            conflict.allocatableLockedBefore <= unit.lockedBeds &&
            (conflict.numberedCapacityMismatch
              ? conflict.admissionId === undefined
              : conflict.allocatableBefore === unit.beds ||
                (conflict.lockedBedReleased && conflict.allocatableLockedBefore === unit.lockedBeds)),
        ),
    ),
  );

const turnaroundPriority = z.strictObject({ unitId: id, flaggedAt: finite, source: z.enum(["cld", "departure"]) });
const meetingActionKind = z.enum(
  BED_MEETING_ACTION_KINDS.map((entry) => entry.id) as [BedMeetingActionKind, ...BedMeetingActionKind[]],
);
// Smart features idea 5: a bed meeting action is chosen from fixed lists, never typed text.
// A ward owner always names its ward, and a done action records both when and by whom.
const meetingAction = z
  .strictObject({
    kind: meetingActionKind,
    owner: z.enum(BED_MEETING_ACTION_OWNERS),
    ownerUnitId: z.optional(text),
    dueAt: finite,
    recordedAt: finite,
    doneAt: z.optional(finite),
    doneBy: z.optional(text),
  })
  .check(z.refine((action) => (action.owner === "ward") === (action.ownerUnitId !== undefined)))
  .check(z.refine((action) => (action.doneAt === undefined) === (action.doneBy === undefined)));

// Fix plan item 10: a level from the fixed list, an Intermittent interval from the fixed list, and a
// review time as a number. `isObservation` is the same check `RECORD_OBSERVATION_LEVEL` makes.
const observationRule = z.custom<Observation>(isObservation);
const observationChangeRule = z.strictObject({
  at: finite,
  from: observationRule,
  to: observationRule,
  sequence: z.optional(counter.check(z.gte(1))),
});
const movement = z
  .looseObject({
    id,
    originEdId: z.optional(text),
    // D-76: a journey from an accepted community referral starts at the referring team instead.
    // D-804: the team may stand without a site, but an origin names at least one of the two.
    originCommunity: z.optional(
      z
        .strictObject({ teamName: z.optional(text), siteCode: z.optional(text) })
        .check(z.refine((origin) => origin.teamName !== undefined || origin.siteCode !== undefined)),
    ),
    // PJ-25: a journey that leaves a ward stay names its sending ward instead of an ED.
    originUnitId: z.optional(text),
    turnaroundPriority: z.optional(turnaroundPriority),
    cohort: z.enum(COHORTS),
    security: z.enum(["Open", "Secure"]),
    sex: z.enum(RECORDED_SEXES),
    // REG-288: a community treatment order example records no status.
    legalStatus: z.optional(text),
    stage: z.enum(MOVEMENT_STAGES),
    owner: text,
    blocker: text,
    openedAt: finite,
    // Item 2 (D-296): when the request was made, and each recorded ED arrival time.
    requestedAt: z.optional(finite),
    edArrivalNotRecorded: z.optional(z.literal(true)),
    edArrivalHistory: z.optional(
      z.array(z.strictObject({ at: z.optional(finite), by: z.optional(text), arrivedAt: finite })),
    ),
    flaggedUrgent: bool,
    observation: observationRule,
    observationChanges: z.optional(z.array(observationChangeRule)),
    highAcuity: bool,
    urgency,
    statusChanges: records,
    urgencyChanges: records,
    overrides: records,
    declines: records,
    withdrawnReferrals: records,
    referralAnswerHistory: z.optional(records),
    unwinds: records,
    stageChanges: records,
    referredUnitIds: strings,
    transport: z.optional(
      z.looseObject({
        id: text,
        provider: text,
        escortRequired: bool,
        // FE-02 (26 Dec 2026): the new destination, absent in older saves.
        diversion: z.optional(
          z.looseObject({
            newDestination: z.optional(text),
            destinationChanges: z.optional(z.array(z.looseObject({ at: finite }))),
          }),
        ),
      }),
    ),
    patientId: link,
    referralId: link,
    admissionId: link,
    sourceAdmissionId: link,
    referralSourceAdmissionId: z.optional(id),
    sendingWardLeftAt: z.optional(finite),
    acceptedUnitId: link,
    pullExpiresAt: z.optional(finite),
    // Feature 11: each Extend hold on the current pull, only as EXTEND_PULL writes it (role, listed amount).
    pullExtensions: z.optional(
      z.array(
        z.strictObject({
          at: finite,
          by: z.enum(Object.keys(WARD_FLOW_ROLE_LABELS) as [string, ...string[]]),
          minutes: z.custom((value) => (PULL_HOLD_EXTENSION_MINUTES as readonly unknown[]).includes(value)),
        }),
      ),
    ),
    extendedHoldAt: z.optional(finite),
    wardRangAt: z.optional(finite),
    closure: z.optional(closureRule),
    // D-74: the community purpose that closed this record is one of the two listed values, or absent.
    communityPurpose: z.optional(z.custom(isCommunityReferralPurpose)),
    meetingActions: z.optional(z.array(meetingAction)),
    cancellationChecks: z.optional(z.array(cancelledMoveCheckRule)),
    acceptanceConditions: z.optional(z.array(acceptanceConditionRule)),
    // Item 119: the ward's "Bed from about" on its acceptance.
    expectedBedTime: z.optional(
      z.strictObject({ at: finite, saidAt: finite, unitId: text, acceptedAt: z.optional(finite), by: text }),
    ),
    // Item 116: who referred the person, one of the listed values.
    referredBy: z.optional(z.enum(REFERRED_BY_KINDS)),
    medicalClearance: z.optional(medicalClearanceRule),
    medicalDeterioration: z.optional(z.looseObject({ at: finite, by: z.literal("ed"), resumedAt: z.optional(finite) })),
  })
  // D-76: a journey starts at an ED or, from an accepted community referral, at the referring team.
  // CARE-3: a stay's form Movement ("WF-STAY-<stay id>", `ward-stay-form-movement.ts`) holds a form
  // for a person already on the ward, so it names no origin rather than an invented one.
  .check(
    z.refine((movement) => {
      const origins = [movement.originEdId, movement.originCommunity, movement.originUnitId];
      const named = origins.filter((origin) => origin !== undefined).length;
      return named === 0 ? movement.id.startsWith("WF-STAY-") && movement.admissionId !== undefined : named === 1;
    }),
  )
  .check(
    // REG-288: only a community treatment order (5A, 5B) example may record no status.
    z.refine((movement) => {
      const form = (movement as { legalForm?: { code?: unknown } }).legalForm?.code;
      return movement.legalStatus !== undefined || form === "5A" || form === "5B";
    }),
  )
  .check(
    z.refine((movement) => {
      const pause = movement.medicalDeterioration;
      if (pause === undefined) return true;
      if (pause.resumedAt !== undefined) return pause.resumedAt > pause.at;
      // An unresumed pause is before placement: nothing accepted, no bed pulled, not medically cleared, no transport.
      return (
        movement.acceptedUnitId === undefined &&
        movement.admissionId === undefined &&
        movement.stage === "placement_requested" &&
        movement.medicalClearance?.cleared === false &&
        (movement.transport === undefined || movement.transport.cancelledAt !== undefined)
      );
    }),
  );

// D-38: an absence holds when it was recorded and the time of each fixed missing person step, and
// only those two fixed fields: a restored absence must carry no free text. Each step is done once,
// no earlier than the absence began.
// Q12 (26 Dec 2026): when a time typed later was entered, and why when it was over 24 hours late.
const lateEntryFields = { recordedAt: z.optional(finite), lateReason: z.optional(z.enum(LATE_ENTRY_REASONS)) };
const absence = z
  .strictObject({
    since: finite,
    steps: z.array(z.strictObject({ step: z.enum(ABSENCE_STEPS), at: finite })),
    ...lateEntryFields,
  })
  .check(
    z.refine(
      (absence) =>
        absence.steps.every((done) => done.at >= absence.since) &&
        new Set(absence.steps.map((done) => done.step)).size === absence.steps.length,
    ),
  );
// D-332 item 12: the return times "Change return time" replaced, each with when and which role.
const earlierReturns = z.optional(
  z.array(
    z.strictObject({ at: finite, by: text, expectedReturn: finite, returnTimeNotKnown: z.optional(z.literal(true)) }),
  ),
);
// Clinical sitting 26 Dec 2026: Q22 "Check by", Q23 authority added later, Q27g already left.
const leaveSittingFields = {
  returnTimeNotKnown: z.optional(z.literal(true)),
  alreadyLeftReason: z.optional(z.enum(ALREADY_LEFT_REASONS)),
  authorityAdded: z.optional(z.strictObject({ at: finite, by: text })),
  ...lateEntryFields,
};
// P-296: a leave that has ended, kept on its stay. Strict, so no typed field can ride along.
const endedLeave = z.strictObject({
  id,
  expectedReturn: finite,
  confirmedAt: finite,
  confirmedBy: text,
  kind: z.optional(z.enum(["off_ward", "medical_trip"])),
  psychiatristAuthorised: z.optional(bool),
  carerTold: z.optional(bool),
  span: z.optional(z.enum(["day", "overnight"])),
  ...leaveSittingFields,
  earlierReturns,
  absentWithoutLeave: z.optional(absence),
  endedAt: finite,
  stayEnded: z.optional(z.literal(true)),
  endEntered: z.optional(z.strictObject({ at: finite, lateReason: lateEntryFields.lateReason })),
});

const admission = z
  .looseObject({
    id,
    unitId: text,
    meetingActions: z.optional(z.array(meetingAction)),
    state: z.enum(["waitlisted", "pulled", "occupied", "departed"]),
    observation: observationRule,
    observationChanges: z.optional(z.array(observationChangeRule)),
    highAcuity: bool,
    sex: text,
    // R7 / counts follow gender (25 September 2026): optional; absent in older saves, which load as they are.
    gender: z.optional(z.enum(REFERRAL_GENDERS)),
    dischargeDateMoves: counter,
    // v10 pass 2 (Bed board): optional, a whole bed on the stay's own unit when present.
    bedNumber: z.optional(bed),
    pulledAt: nullableFinite,
    arrivedAt: nullableFinite,
    awayAtEmergencyDepartmentSince: nullableFinite,
    expectedDischargeAt: nullableFinite,
    dischargeDateSetAt: nullableFinite,
    dischargeConfirmedAt: nullableFinite,
    leftAt: nullableFinite,
    patientId: nullableText,
    referralId: nullableText,
    movementId: nullableText,
    plannedLegalStatus: z.optional(z.custom(isPlannedAdmissionLegalStatus)),
    homeRegion: nullableText,
    dischargeDateSetBy: nullableText,
    dischargeConfirmedBy: nullableText,
    blockReason: z.nullable(z.enum(BED_RELEASE_BLOCKERS)),
    stayBlockRecords: z.optional(z.custom(isStayBlockRecords)), // absent in older saves.
    endedLeaves: z.optional(z.array(endedLeave).check(z.refine(distinctIds))), // P-296; absent in older saves.
    ...departureCorrectionFields,
    ...dischargeFollowThroughFields, // Features 6, 37, 13 and 14 (9 Nov 2026), item 18; absent in older saves.
    outOfAreaReason: z.optional(z.custom(isOutOfAreaReasonRecord)), // R2-39-03; absent in older saves.
    leavingDestination: z.nullable(z.custom(isLeavingDestination)),
    // A stored barrier is a list value or absent; free text would be typed text restored (finding A2-2).
    dischargeBarrier: z.optional(z.nullable(z.custom(isDischargeBarrier))),
    // Item 5: a day's instant and a listed reason, or absent in older saves.
    clinicallyReadySince: z.optional(nullableFinite),
    delayedDischargeReason: z.optional(z.nullable(z.custom(isDelayedDischargeReason))),
    // D-333 item 2: a listed owner and a day's instant, or absent in older saves.
    delayedDischargeOwner: z.optional(z.nullable(z.custom(isDelayOwner))),
    delayedDischargeChaseBy: z.optional(nullableFinite),
    delayedDischargeChasedAt: z.optional(nullableFinite), // FE-06
    // FE-68 (D-707): delays ended by clearing their hold-up; absent in older saves.
    endedDischargeDelays: z.optional(
      z.array(z.strictObject({ since: finite, endedAt: finite, reason: z.custom(isDelayedDischargeReason) })),
    ),
    // FD-10: the ward's own block, a listed block with a finite time, or absent in older saves.
    wardDiagnosis: z.optional(
      z.looseObject({
        block: z.custom((value) => typeof value === "string" && isTentativeDiagnosisBlock(value)),
        recordedAt: finite,
        recordedBy: text,
      }),
    ),
    // Browser storage holds fixed-list criteria with finite times. A typed patient specific criterion
    // is held only as the device copy's stand-in, never its words (D-60, D-65, D-72).
    dischargeCriteria: z.optional(z.nullable(z.custom(isDeviceCopyDischargeCriteriaRecord))),
    careJourney: z.optional(z.custom(validCareJourney)),
    followUp: z.nullable(
      z.looseObject({ state: z.enum(["arranged", "not_arranged"]), recordedAt: finite, recordedBy: text }),
    ),
  })
  .check(
    // Item 5: SET_CLINICALLY_READY sets and clears the day and its reason together, never one alone.
    z.refine(
      (stay) => ((stay.clinicallyReadySince ?? null) === null) === ((stay.delayedDischargeReason ?? null) === null),
    ),
    // Item 18: only somebody who has left can be waiting for transport, so the list never shows a bed holder.
    z.refine((stay) => stay.waitingForTransport === undefined || stay.state === "departed"),
  );

// A destination is one of three kinds, each holding its own facts; any other kind is refused.
const referralDestination = z.discriminatedUnion("kind", [
  z.looseObject({
    kind: z.literal("psychiatric_ward"),
    sex: text,
    secureBedNeeded: bool,
    involuntaryBedNeeded: bool,
    highAcuityNursingNeeded: bool,
    // Item 28 (D-305): only `true` may be stored under the name.
    coordinatorToPlace: z.optional(z.literal(true)),
    // Q27b and P6 (clinical sitting 26 Dec 2026): listed reasons only, never typed text.
    choiceReasons: z.optional(z.custom<WardChoiceReasons>(isWardChoiceReasons)),
  }),
  z.looseObject({ kind: z.literal("community_team"), teamName: text }),
  z.looseObject({ kind: z.literal("emergency_department"), edId: text, purpose: text }),
]);
// A ward's ask is a fixed item and two role labels; a tick-off carries both its time and its role.
const informationNeed = z
  .strictObject({
    need: text.check(z.refine((need) => (REFERRAL_INFORMATION_NEED_IDS as readonly string[]).includes(need))),
    at: finite,
    by: text,
    metAt: z.optional(finite),
    metBy: z.optional(text),
  })
  .check(z.refine((entry) => (entry.metAt === undefined) === (entry.metBy === undefined)));
// Fix plan item 4: an owner is a listed desk and a call a listed outcome, both with a time and the
// role that recorded them. Strict, so no typed field can ride along on a restored entry.
const referralOwnerEntry = z.strictObject({ owner: z.enum(REFERRAL_OWNER_DESKS), at: finite, by: text });
const referralContactEntry = z.strictObject({
  contact: z.discriminatedUnion("kind", [
    z.strictObject({ kind: z.literal("psychiatric_ward"), unitId: text }),
    z.strictObject({ kind: z.literal("community_team"), teamId: text }),
    z.strictObject({ kind: z.literal("referrer") }),
  ]),
  outcome: text.check(z.refine((outcome) => (REFERRAL_CONTACT_OUTCOME_IDS as readonly string[]).includes(outcome))),
  at: finite,
  by: text,
});
// Closing-the-loop package A: a commitment entry is a ward id, a listed step or a time, the time
// it was recorded and the role that recorded it. Strict, so no typed field can ride along; a
// promised time only beside the promised step.
const referralCommitmentEntry = z
  .strictObject({
    unitId: text,
    step: z.optional(
      text.check(z.refine((step) => (REFERRAL_COMMITMENT_STEP_IDS as readonly string[]).includes(step))),
    ),
    promisedFor: z.optional(finite),
    nextCallbackAt: z.optional(finite),
    at: finite,
    by: text,
  })
  .check(
    z.refine(
      (entry) =>
        (entry.step !== undefined || entry.nextCallbackAt !== undefined) &&
        (entry.promisedFor === undefined) === (entry.step !== "promised"),
    ),
  );
const referral = z.looseObject({
  id,
  submissionId: z.optional(text.check(z.regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i))),
  turnaroundPriority: z.optional(turnaroundPriority),
  ageBand: text,
  // Form rule (FORM-REF, Josh, 5 Nov 2026): a referral may be sent without a region or location.
  homeRegion: z.optional(text),
  source: text,
  originSiteCode: z.optional(text),
  history: text,
  raisedAt: finite,
  transportNeeded: bool,
  urgency,
  suburb: z.union([
    z.looseObject({ kind: z.literal("named"), name: text }),
    z.looseObject({ kind: z.literal("unknown"), reason: z.literal("not_known") }),
  ]),
  destinations: z.array(
    z.looseObject({
      destination: referralDestination,
      state: z.enum(REFERRAL_ADDRESSING_STATES),
      acceptedUnitId: link,
      wardRang: z.optional(z.literal(true)),
      openedAt: z.optional(finite),
      informationNeeds: z.optional(z.array(informationNeed)),
      commitments: z.optional(z.array(referralCommitmentEntry)),
    }),
  ),
  patientId: link,
  originUnitId: link,
  ownerHistory: z.optional(z.array(referralOwnerEntry)),
  acceptOverrides: z.optional(
    z.array(
      z.looseObject({
        at: finite,
        by: text,
        reason: z.enum(OVERRIDE_REASONS),
        unitId: text,
        gate: text,
        undoneAt: z.optional(finite),
      }),
    ),
  ),
  contactLog: z.optional(z.array(referralContactEntry)),
  alternativesConsidered: z.optional(z.unknown().check(z.refine((list) => alternativesConsideredError(list) === null))),
});

const bedRelease = z.looseObject({
  id,
  unitId: text,
  admissionId: text,
  state: z.enum(BED_RELEASE_STATES),
  expectedAt: finite,
  confirmedAt: finite,
  confirmedBy: text,
  blockerRecordedAt: z.optional(finite),
  ...confirmationCorrectionFields,
  preparing: bool,
  // #398: each service is notified at most once.
  supportNoticesSent: z.optional(
    z
      .array(z.looseObject({ service: z.enum(SUPPORT_SERVICE_TYPES), at: finite, by: text }))
      .check(z.refine((sent) => new Set(sent.map((notice) => notice.service)).size === sent.length)),
  ),
  // Closing-the-loop package B (24 Oct 2026): discharge dependencies, planned destination, plan changes.
  ...dischargeLogisticsFields,
});

const leaveBed = z.looseObject({
  id,
  unitId: text,
  admissionId: text,
  expectedReturn: finite,
  confirmedAt: finite,
  confirmedBy: text,
  absentWithoutLeave: z.optional(absence),
  // #101 (Josh, 27 Oct 2026): the ward's yes or no, when the psychiatrist's authority was asked.
  psychiatristAuthorised: z.optional(bool),
  // Item 15 (27a): the advisory "carer or nominated person told" tick on a leave.
  carerTold: z.optional(bool),
  // Josh, 5 Dec 2026: Day or Overnight, chosen when the leave starts. Absent on older saves.
  span: z.optional(z.enum(["day", "overnight"])),
  ...leaveSittingFields,
  earlierReturns,
});

const refreshRequest = z.looseObject({
  id: z.optional(text),
  unitId: text,
  at: finite,
  byRole: text,
  confirmations: z.optional(counter),
});
const distinctRefreshRequestIds = (rows: readonly { id?: string }[]) => {
  const ids = rows.flatMap((row) => (row.id === undefined ? [] : [row.id]));
  return new Set(ids).size === ids.length;
};

const auditEvent = z
  .looseObject({
    id,
    sequence: counter.check(z.gte(1)),
    generation: counter,
    at: nullableFinite,
    actor: record,
    subject: record,
    details: record,
    action: text,
    category: text,
  })
  .check(
    z.refine(
      (row) =>
        (row.action !== "OPEN_DISCHARGE_RECORD" ||
          ((row.details.requestNamespace === undefined ||
            validDischargeRequestNamespace(row.details.requestNamespace)) &&
            (row.details.onBehalfReason === undefined || isOnBehalfReason(row.details.onBehalfReason)))) &&
        (row.action !== "RECORD_ADMISSION_CARE" ||
          (row.details.kind === "care" &&
            (row.details.recorded === undefined ||
              row.details.recorded === null ||
              validCareChange(row.details.recorded)))),
    ),
  );

const broadcastAlert = z.looseObject({
  id,
  title: text,
  message: text,
  targetScopeLabel: text,
  dispatchedByRole: text,
  dispatchedByName: text,
  severity: z.enum(["critical", "warning", "advisory"]),
  // Item 22 (30 Nov 2026 rulings): optional, so an older save restores.
  criticalReason: z.optional(text),
  category: z.enum([
    "capacity_gridlock",
    "ed_surge",
    "unit_closure",
    "transport_delay",
    "clinical_stream",
    "statutory_advisory",
  ]),
  targetScope: z.enum(["all", "metro_adult", "ed_liaison", "forensic", "adolescent", "older_adult", "regional_wachs"]),
  status: z.enum(["active", "stood_down", "expired"]),
  dispatchedAt: finite,
  expiresAt: finite,
  durationMinutes: finite.check(z.positive()),
  acknowledgedUnits: strings,
  // Global alerts, 10 Oct 2026: every new field is optional, so a version 7 save restores.
  kind: z.optional(z.enum(["directive", "bed_call", "pull_now"])),
  replies: z.optional(
    z.array(
      // The banner looks up each answer and reason label, so an unknown one is refused here.
      z.looseObject({
        unitId: text,
        answer: z.string().check(z.refine((answer) => Object.hasOwn(BROADCAST_ANSWER_LABELS, answer))),
        at: finite,
        reason: z.optional(z.enum(REFERRAL_DECLINE_REASONS)),
        beds: z.optional(finite),
        readyAt: z.optional(finite),
      }),
    ),
  ),
  movementId: z.optional(text),
  targetUnitIds: z.optional(strings),
  answerBy: z.optional(finite),
  // A count past the movement's history would hide a later pull; `consistent` bounds it.
  stageChangesAtDispatch: z.optional(z.number().check(z.nonnegative()).check(z.refine(Number.isInteger))),
});

// Stream D: a planned admission names a real ward, chooses every category from its fixed list, and
// names either an existing patient or one to three initials. Only an arrived booking names an
// admission, and only a cancelled one has a cancel reason.
const plannedAdmission = z
  .looseObject({
    id,
    unitId: text,
    state: z.enum(PLANNED_ADMISSION_STATES),
    reason: z.custom(isPlannedAdmissionReason),
    legalStatus: z.custom(isPlannedAdmissionLegalStatus),
    ageBand: z.enum(COHORTS),
    sex: z.enum(RECORDED_SEXES),
    // Gender (9 Oct 2026) is optional: a v7 save made before bookings kept it has none.
    gender: z.optional(z.enum(REFERRAL_GENDERS)),
    // D-701: null is "not known yet"; the flag marks a known day with no clock time.
    expectedStayDays: z.nullable(z.custom(isPlannedAdmissionStayDays)),
    expectedArrivalAt: nullableFinite,
    arrivalTimeNotKnown: z.optional(z.literal(true)),
    bookedAt: finite,
    bookedBy: text,
    changedAt: nullableFinite,
    changeCount: counter,
    cancelledAt: nullableFinite,
    cancelReason: z.nullable(z.custom(isPlannedAdmissionCancelReason)),
    convertedAt: nullableFinite,
    patientId: nullableText,
    // Typed initials are held only as the device copy's placeholder (D-72), never the letters.
    initials: z.nullable(
      z.union([z.literal(TYPED_TEXT_NOT_KEPT), text.check(z.regex(PLANNED_ADMISSION_INITIALS_PATTERN))]),
    ),
    admissionId: nullableText,
  })
  .check(
    z.refine(
      (row) =>
        (row.patientId === null) !== (row.initials === null) &&
        !(row.arrivalTimeNotKnown && row.expectedArrivalAt === null) &&
        (row.state === "arrived" || row.admissionId === null) &&
        (row.state === "cancelled") === (row.cancelReason !== null),
    ),
  );

const auditReview = z.looseObject({ id, eventId: text, at: finite, generation: counter });

// v10 pass 2: undo records are optional (absent is none). Each holds only the shapes the reducer
// writes; `consistent` checks that it names a real subject.
const STEP_ACTIONS = new Map<string, readonly string[]>(Object.entries(UNDO_STEP_ACTIONS));
const undoRow = {
  at: finite,
  role: z.enum(["coordinator", "ed", "ward", "officer", "demo", "community", "bed_manager", "executive"]),
};
const undoRecord = z.discriminatedUnion("kind", [
  z
    .looseObject({
      ...undoRow,
      kind: z.literal("referral-decision"),
      referralId: text,
      action: z.enum(["ACCEPT_REFERRAL", "DECLINE_REFERRAL"]),
      unitId: nullableText,
      // A referral snapshot is checked by the generic walk.
      before: record,
      after: record,
      noticeIds: strings,
    })
    .check(z.refine((row) => row.before.id === row.referralId && row.after.id === row.referralId)),
  z.looseObject({
    ...undoRow,
    kind: z.literal("bed-placement"),
    admissionId: text,
    unitId: text,
    beforeBed: z.nullable(bed),
    beforeMovementBed: z.optional(z.nullable(bed)),
    beforeReferralBed: z.optional(z.nullable(bed)),
    beforeReferralArmIndex: z.optional(counter),
    afterBed: bed,
    bedKindChange: z.optional(
      z.looseObject({
        before: z.nullable(z.enum(["locked", "open"])),
        after: z.enum(["locked", "open"]),
        lockedBefore: counter,
        lockedAfter: counter,
        capacityRevision: counter,
      }),
    ),
  }),
  z
    .looseObject({
      ...undoRow,
      kind: z.literal("step"),
      undoType: text,
      action: text,
      subjectId: text,
      seq: z.optional(counter),
      unitId: nullableText,
      // v10 pass 3: a step's before/after rows are state rows, already walked by `nested`.
      changes: z.array(
        z.discriminatedUnion("mode", [
          z.looseObject({ slice: text, mode: z.literal("id"), id: text, index: counter, before: z.unknown() }),
          z.looseObject({ slice: text, mode: z.literal("append"), start: counter, rows: z.array(z.unknown()) }),
          z.looseObject({ slice: text, mode: z.literal("whole"), before: z.unknown() }),
        ]),
      ),
    })
    .check(z.refine((row) => STEP_ACTIONS.get(row.undoType)?.includes(row.action) === true)),
]);

const notice = z.looseObject({ id, raisedAt: finite, to: record, about: record, kind: text, sentence: text });

/**
 * Each kept repatriation and notification names a real record, a told record carries who and when
 * (no later than the record) and no reason, and a not applicable one carries only the reason.
 */
function typedRecordsResolve(
  state: Pick<WardFlowState, "admissions" | "movements" | "repatriations"> & {
    supportNotifications?: WardFlowState["supportNotifications"];
    homeServiceReturns?: WardFlowState["homeServiceReturns"];
    returnEarlyFlags?: WardFlowState["returnEarlyFlags"];
    patients?: WardFlowState["patients"];
    triages?: WardFlowState["triages"];
  },
): boolean {
  const admissionIds = new Set(state.admissions.map((admission) => admission.id));
  const patientIds = new Set<string>((state.patients ?? []).map((patient) => patient.id));
  const movementIds = new Set(state.movements.map((movement) => movement.id));
  return (
    state.repatriations.every((row) => admissionIds.has(row.admissionId)) &&
    (state.homeServiceReturns ?? []).every((row) => admissionIds.has(row.admissionId)) &&
    (state.returnEarlyFlags ?? []).every((row) => admissionIds.has(row.admissionId)) &&
    (state.triages ?? []).every((row) => patientIds.has(row.patientId)) &&
    (state.supportNotifications ?? []).every(
      (row) =>
        (row.occasion === "discharge" ? admissionIds : movementIds).has(row.subjectId) &&
        (row.outcome === "told"
          ? row.who !== undefined && row.contactedAt! <= row.at && row.reason === undefined
          : row.reason !== undefined && row.who === undefined && row.contactedAt === undefined),
    )
  );
}

const storedState = z.looseObject({
  auditEvents: z.array(auditEvent).check(z.refine(distinctIds)),
  auditReviews: z.array(auditReview).check(z.refine(distinctIds)),
  movements: z.array(movement).check(z.refine(distinctIds)),
  units: z.array(unit).check(z.refine(distinctIds)),
  // Refusals are never written (the provider saves `rejections: []`, Josh D-18, 25 Sept 2026,
  // because a refusal can quote a caller-supplied id); refusing a stored one is the second fence.
  rejections: empty,
  bedReleases: z.array(bedRelease).check(z.refine(distinctIds)),
  leaveBeds: z.array(leaveBed).check(z.refine(distinctIds)),
  refreshRequests: z.array(refreshRequest).check(z.refine(distinctRefreshRequestIds)),
  referrals: z.array(referral).check(z.refine(distinctIds)),
  patients: z.array(patient).check(z.refine(distinctIds)),
  admissions: z.array(admission).check(z.refine(distinctIds)),
  notices: z.array(notice).check(z.refine(distinctIds)),
  // One record per admission, as the reducer keeps it.
  repatriations: z
    .array(repatriation)
    .check(z.refine((rows) => new Set(rows.map((row) => row.admissionId)).size === rows.length)),
  supportNotifications: z.optional(z.array(supportNotification).check(z.refine((rows) => distinctIds(rows)))),
  // Closing-the-loop (package E): absent in older saves.
  directoryChecks: z.optional(
    z
      .array(z.strictObject({ entryId: z.custom(isDirectoryEntryId), at: finite, by: role }))
      .check(z.refine((rows) => new Set(rows.map((row) => row.entryId)).size === rows.length)),
  ),
  homeServiceReturns: z.optional(
    z
      .array(homeServiceReturn)
      .check(z.refine((rows) => new Set(rows.map((row) => row.admissionId)).size === rows.length)),
  ),
  // Out of area "Flag early" (3 Nov 2026): absent in older saves. A stay, a site, a time and a role only.
  returnEarlyFlags: z.optional(z.array(z.strictObject({ admissionId: id, homeHospital: id, at: finite, by: role }))),
  // Shared mode nameless notices (4 Nov 2026): a key, a site and a time. No stay id, no name.
  returnEarlyNotices: z.optional(z.array(z.strictObject({ key: id, homeHospital: id, at: finite }))),
  diversionReturns: z.optional(z.array(z.strictObject({ referralId: id, returnedAt: finite }))), // D-152, no person
  officerAwaitingBooking: z.optional(counter), // REG-285, a count only
  handoverSignOffs: z.array(stamped),
  // Triage and risk (7 Nov 2026): signed triages, absent in older saves. Codes only, no typed text.
  triages: z.optional(storedTriageRecords),
  // Staff needed (feature 10, 9 Nov 2026): absent in older saves. Ids, closed lists, times and roles only.
  staffRequests: z.optional(storedStaffRequests),
  // Batch 4 (10 Nov 2026): site feature switches, pack print times and outage windows, each optional.
  ...pilotControlStoredFields,
  // Batch 3 items 21 and 23 (10 Nov 2026): absent in older saves. Ids, desks and times only.
  handedItems: z.optional(storedHandedItems),
  carerCallbacks: z.optional(storedCarerCallbacks),
  // Q61 (31 Oct 2026): site handover sign-offs, absent in older saves. Ids, times and a role only.
  siteHandoverSignOffs: z.optional(
    z.array(
      z.strictObject({
        at: finite,
        by: role,
        siteCode: id,
        shiftAt: finite,
        unsignedUnitIds: strings,
        unansweredBedCallIds: strings,
        // FE-69: absent on a sign-off recorded before the open checks were kept.
        openItems: z.optional(
          z.strictObject({
            unconfirmedBedUnitIds: strings,
            unreviewedBlockers: z.array(z.strictObject({ admissionId: id, unitId: id })),
            meetingActions: z.array(z.strictObject({ kind: meetingActionKind, ownerUnitId: z.optional(id) })),
          }),
        ),
      }),
    ),
  ),
  clinicalContacts: z.array(
    z.extend(stamped, {
      teamId: text.check(z.refine((teamId) => communityTeamById(teamId) !== null)),
      // Item 120: an optional 7-day follow-up result, a synthetic UMRN and a listed word only.
      followUp: z.optional(
        z.strictObject({ umrn: text.check(z.regex(FOLLOW_UP_UMRN)), result: z.enum(CLINICAL_FOLLOW_UP_RESULTS) }),
      ),
    }),
  ),
  broadcastAlerts: z.array(broadcastAlert).check(z.refine(distinctIds)),
  plannedAdmissions: z.array(plannedAdmission).check(z.refine(distinctIds)),
  undoRecords: z.optional(z.array(undoRecord)),
  worldGeneration: counter,
  auditSequence: counter,
  auditReviewSequence: counter,
  referralSequence: counter,
  leaveBedSequence: counter,
  frontDoorReferralSequence: counter,
  patientSequence: counter,
  admissionSequence: counter,
  broadcastSequence: counter,
  plannedAdmissionSequence: counter,
  auditCaptureStartedAt: finite,
  clockOffsetMinutes: finite,
  scenario: z.enum(WARD_SCENARIOS),
  // M12 (14 Nov 2026): absent in older saves, which derive it from their records on restore.
  workedExamples: z.optional(z.boolean()),
  dischargeRevisions: entries(counter),
  inboxAcknowledgements: entries(z.array(stamped)),
  inboxCompletions: entries(z.array(z.extend(stamped, { kind: z.enum(["completed", "reopened"]) }))),
  // Stream A, 9 Oct 2026: added without a storage version bump, so a save made before them has
  // neither. Absent is valid and restores as empty (`withInboxStreamADefaults`); present must be valid.
  inboxOwnership: z.optional(entries(z.array(stamped))),
  inboxSnoozes: z.optional(
    entries(
      z.array(
        z.union([
          z.extend(stamped, { kind: z.literal("returned") }),
          z.extend(stamped, { kind: z.literal("snoozed"), until: finite, reason: z.custom(isSnoozeReason) }),
        ]),
      ),
    ),
  ),
  morningRollupConfirmations: entries(
    z.looseObject({ confirmedAt: finite, confirmedByRole: text, expectedDischarges: counter }),
  ),
});
type StoredState = z.infer<typeof storedState>;

/** Identity membership belongs to the saved world, before that world becomes the active network. */
function identitiesMatchScenario(state: StoredState): boolean {
  const sites = scenarioWardNetwork(state.scenario).sites;
  const siteCodes = new Set(sites.map((site) => site.code));
  const edIds = new Set(sites.flatMap((site) => (site.emergencyDepartment ? [site.emergencyDepartment.id] : [])));
  return (
    state.units.every((unit) => siteCodes.has(unit.siteCode)) &&
    state.movements.every(
      (movement) =>
        (movement.originEdId === undefined || edIds.has(movement.originEdId)) &&
        (movement.originCommunity?.siteCode === undefined || siteCodes.has(movement.originCommunity.siteCode)),
    ) &&
    state.referrals.every((referral) =>
      referral.destinations.every(
        ({ destination }) => destination.kind !== "emergency_department" || edIds.has(destination.edId),
      ),
    ) &&
    state.repatriations.every((row) =>
      [row, ...(row.earlier ?? [])].every((plan) => siteCodes.has(plan.homeHospital)),
    ) &&
    (state.homeServiceReturns ?? []).every((row) => siteCodes.has(row.homeHospital)) &&
    (state.returnEarlyFlags ?? []).every((row) => siteCodes.has(row.homeHospital)) &&
    (state.returnEarlyNotices ?? []).every((row) => siteCodes.has(row.homeHospital)) &&
    state.patients.every(({ registrationScope }) => {
      if (registrationScope === undefined) return true;
      if (registrationScope.kind === "ed") return edIds.has(registrationScope.placeId);
      if (registrationScope.kind === "site") return siteCodes.has(registrationScope.placeId);
      return isPatientRegistrationScope(registrationScope, state.units);
    })
  );
}
// Pass 3: links between rows. Ids are already unique within each collection.
function consistent(state: StoredState, value: RecordValue): boolean {
  // Whole-world adoption obeys registration's retained-number ownership rule, preserving privacy placeholders.
  if (hasDuplicateRetainedUmrns(state.patients)) return false;
  if (!identitiesMatchScenario(state)) return false;
  if (validateConfiguration(value.configuration) === null) return false;
  const submissionIds = state.referrals.flatMap((referral) =>
    referral.submissionId === undefined ? [] : [referral.submissionId],
  );
  if (new Set(submissionIds).size !== submissionIds.length) return false;
  const runtimeSequences: [readonly { id: string }[], RegExp, number][] = [
    [state.patients, /^PT-A(\d+)$/, state.patientSequence],
    [state.admissions, /^AD-ARR-(\d+)$/, state.admissionSequence],
    [state.movements, /^WF-9(\d+)$/, state.referralSequence],
    [state.referrals, /^RF-9(\d+)$/, state.frontDoorReferralSequence],
    [state.leaveBeds, /^WL-9(\d+)$/, state.leaveBedSequence],
    [state.broadcastAlerts, /^BCAST-(\d+)$/, state.broadcastSequence],
    [state.plannedAdmissions, /^PA-(\d+)$/, state.plannedAdmissionSequence],
  ];
  for (const [rows, pattern, sequence] of runtimeSequences) {
    for (const row of rows) {
      const match = pattern.exec(row.id);
      if (match && Number(match[1]) > sequence) return false;
    }
  }
  const ids = (rows: readonly { id: string }[]) => new Set<unknown>(rows.map((row) => row.id));
  const unitIds = ids(state.units),
    patientIds = ids(state.patients),
    movementIds = ids(state.movements),
    referralIds = ids(state.referrals),
    admissionIds = ids(state.admissions),
    auditIds = ids(state.auditEvents);
  const reference = (target: string | null | undefined, targets: Set<unknown>) =>
    target === undefined || target === null || targets.has(target);
  const movementById = new Map(state.movements.map((movement) => [movement.id, movement]));
  const admissionById = new Map(state.admissions.map((admission) => [admission.id, admission]));
  const stateUnitById = new Map(state.units.map((unit) => [unit.id, unit]));
  const referralById = new Map(state.referrals.map((referral) => [referral.id, referral]));

  for (const unit of state.units) {
    // Ward history remains here after a stay departs or moves elsewhere. Resolve the stay without
    // requiring its current ward/state, or imposing today's time window on retained episodes.
    if (unit.restrictivePractice?.episodes.some((episode) => !admissionIds.has(episode.admissionId))) return false;
    // A movement can later be re-pulled (including reusing its admission id), so current
    // placement/admission presence cannot invalidate a release conflict's history.
    const releasedMovementIds = new Set<string>();
    for (const conflict of unit.reservationReleaseCapacityConflicts ?? []) {
      if (!movementIds.has(conflict.movementId) || releasedMovementIds.has(conflict.movementId)) return false;
      releasedMovementIds.add(conflict.movementId);
    }
    const conflicts = unit.arrivalCapacityConflicts;
    const seen = new Set<string>();
    for (const conflict of conflicts ?? []) {
      if (seen.has(conflict.movementId)) return false;
      seen.add(conflict.movementId);
      const movement = movementById.get(conflict.movementId);
      if (
        !movement ||
        movement.acceptedUnitId !== unit.id ||
        movement.stage !== "arrived" ||
        movement.closure?.outcome !== "arrived" ||
        movement.closure.at !== conflict.at ||
        movement.admissionId !== conflict.admissionId
      )
        return false;
      if (conflict.admissionId !== undefined) {
        const admission = movement.admissionId == null ? undefined : admissionById.get(movement.admissionId);
        if (
          !admission ||
          admission.unitId !== unit.id ||
          admission.state !== "occupied" ||
          (admission.movementId !== movement.id &&
            !(admission.movementId === null && !admission.id.startsWith("AD-ARR-"))) ||
          admission.arrivedAt !== conflict.at
        )
          return false;
      }
    }
    // Keep the actual arrival and its bounded count disagreement recoverable. This never says
    // how many physical overflow beds exist; only a corroborated arrival can explain this excess.
    if (wardOverCapacity(unit)) return false;
  }

  for (const movement of state.movements) {
    if (
      !reference(movement.turnaroundPriority?.unitId, unitIds) ||
      !reference(movement.patientId, patientIds) ||
      !reference(movement.referralId, referralIds) ||
      !reference(movement.admissionId, admissionIds) ||
      !reference(movement.sourceAdmissionId, admissionIds) ||
      !reference(movement.referralSourceAdmissionId, admissionIds) ||
      !reference(movement.acceptedUnitId, unitIds) ||
      !reference(movement.originUnitId, unitIds) ||
      // The sending ward and the sending stay are one fact.
      (movement.originUnitId !== undefined &&
        movement.sourceAdmissionId != null &&
        admissionById.get(movement.sourceAdmissionId)?.unitId !== movement.originUnitId) ||
      !movement.referredUnitIds.every((unitId) => unitIds.has(unitId))
    )
      return false;
  }
  for (const admission of state.admissions) {
    const ward = stateUnitById.get(admission.unitId);
    // REG-174: a community desk's copy of a catchment stay names no ward, bed or journey.
    const withheld =
      admission.unitId === WARD_WITHHELD_ID &&
      admission.bedNumber === undefined &&
      admission.referralId === null &&
      admission.movementId === null;
    if ((!ward && !withheld) || (admission.bedNumber !== undefined && ward && admission.bedNumber > ward.beds))
      return false;
    if (
      !reference(admission.patientId, patientIds) ||
      !reference(admission.referralId, referralIds) ||
      !reference(admission.movementId, movementIds)
    )
      return false;
  }

  const samePatient = (left: { patientId?: string | null }, right: { patientId?: string | null } | undefined) =>
    !left.patientId || !right?.patientId || left.patientId === right.patientId;
  for (const movement of state.movements) {
    const admission = movement.admissionId == null ? undefined : admissionById.get(movement.admissionId);
    if (movement.admissionId !== undefined) {
      if (
        !admission ||
        admission.unitId !== movement.acceptedUnitId ||
        (admission.movementId !== movement.id &&
          !(admission.movementId === null && !admission.id.startsWith("AD-ARR-"))) ||
        (movement.patientId !== undefined && admission.patientId !== movement.patientId)
      )
        return false;
      if (movement.closure?.outcome === "arrived") {
        if (admission.state !== "occupied" && admission.state !== "departed") return false;
      } else if (admission.state !== "pulled") return false;
    }
    const referral = movement.referralId == null ? undefined : referralById.get(movement.referralId);
    if (!samePatient(movement, referral) || !samePatient(movement, admission)) return false;
    const referralSource =
      movement.referralSourceAdmissionId === undefined
        ? undefined
        : admissionById.get(movement.referralSourceAdmissionId);
    if (
      referralSource &&
      (!samePatient(movement, referralSource) ||
        referral?.source !== "psychiatric_ward" ||
        referralSource.unitId !== referral.originUnitId ||
        referralSource.id === movement.admissionId)
    )
      return false;
  }
  for (const admission of state.admissions) {
    const movement = admission.movementId === null ? undefined : movementById.get(admission.movementId);
    // Seed admissions deliberately have movementId=null. Runtime destination stays must have
    // the reciprocal link; sending/source stays keep their own original movement link.
    if (admission.movementId !== null && (admission.state === "pulled" || admission.state === "occupied")) {
      if (!movement || movement.admissionId !== admission.id) return false;
    }
    const referral = admission.referralId === null ? undefined : referralById.get(admission.referralId);
    if (!samePatient(admission, movement) || !samePatient(admission, referral)) return false;
  }

  for (const referral of state.referrals) {
    if (!reference(referral.turnaroundPriority?.unitId, unitIds)) return false;
    if (!reference(referral.patientId, patientIds) || !reference(referral.originUnitId, unitIds)) return false;
    if (!referral.destinations.every((arm) => reference(arm.acceptedUnitId, unitIds))) return false;
    // D-74: a stored community purpose is one of the two listed values, or absent.
    const purposes = referral.destinations.flatMap((arm) =>
      arm.destination.kind === "community_team" && arm.destination.purpose !== undefined
        ? [arm.destination.purpose]
        : [],
    );
    if (!purposes.every(isCommunityReferralPurpose)) return false;
  }
  for (const rows of [state.bedReleases, state.leaveBeds, state.refreshRequests]) {
    for (const row of rows) if (!unitIds.has(row.unitId)) return false;
  }

  // Owner decision 2026-09-25: a bed release names the admission it belongs to, exactly one real
  // admission on the same unit. The reducer's own refusals (FLAG_BED_RELEASE, RELEASE_BED) are
  // mirrored here so a hand-edited or stale save cannot carry a release the current reducer could
  // never have produced: a live release names an occupied stay, at most one per stay, and a
  // discharged release names a departed one.
  const liveReleaseCountByAdmission = new Map<string, number>();
  for (const row of state.bedReleases) {
    if (row.state !== "discharged") {
      liveReleaseCountByAdmission.set(row.admissionId, (liveReleaseCountByAdmission.get(row.admissionId) ?? 0) + 1);
    }
  }
  for (const row of state.bedReleases) {
    const linkedAdmission = admissionById.get(row.admissionId);
    if (!linkedAdmission || linkedAdmission.unitId !== row.unitId) return false;
    if (row.state === "discharged") {
      if (linkedAdmission.state !== "departed") return false;
    } else {
      if (linkedAdmission.state !== "occupied") return false;
      if ((liveReleaseCountByAdmission.get(row.admissionId) ?? 0) > 1) return false;
    }
  }
  // Owner ruling 2026-09-25: a leave bed names the stay it belongs to, mirrored from the
  // reducer's RECORD_LEAVE_BED refusals: a real, occupied admission on the same unit, at most one leave per stay.
  const leaveCountByAdmission = new Map<string, number>();
  for (const row of state.leaveBeds) {
    leaveCountByAdmission.set(row.admissionId, (leaveCountByAdmission.get(row.admissionId) ?? 0) + 1);
  }
  for (const row of state.leaveBeds) {
    const onLeave = admissionById.get(row.admissionId);
    if (!onLeave || onLeave.unitId !== row.unitId || onLeave.state !== "occupied") return false;
    if ((leaveCountByAdmission.get(row.admissionId) ?? 0) > 1) return false;
  }

  // `appendAudit` (ward-audit.ts) numbers rows from 1 and stores the newest number as
  // `auditSequence`, so issued numbers run 1..auditSequence INCLUSIVE; refusing the newest row
  // would make no audited day restorable (tests/ward-flow-recovery-audit-sequence.dom.test.tsx).
  if (state.auditEvents.some((row) => row.sequence > state.auditSequence)) return false;

  for (const row of state.broadcastAlerts) {
    if (row.stageChangesAtDispatch === undefined) continue;
    const dispatchedFor = row.movementId === undefined ? undefined : movementById.get(row.movementId);
    if (row.stageChangesAtDispatch > (dispatchedFor?.stageChanges.length ?? Infinity)) return false;
  }

  // An arrived booking names the admission it became: that admission is on the booking's ward and
  // carries the booking's own patient link (none for initials only). A later departure leaves both facts true.
  for (const row of state.plannedAdmissions) {
    if (!unitIds.has(row.unitId) || (row.patientId !== null && !patientIds.has(row.patientId))) return false;
    if (row.state === "arrived") {
      const becameAdmission = row.admissionId === null ? undefined : admissionById.get(row.admissionId);
      if (
        becameAdmission === undefined ||
        becameAdmission.unitId !== row.unitId ||
        becameAdmission.patientId !== row.patientId
      )
        return false;
    }
  }

  // v10 pass 2: a review may name a synthetic seeded governance entry, derived from this same state.
  // The shape is fully checked by now; the seed reads it as the reducer's own state.
  const isGovernanceSeedReadableState = (candidate: RecordValue): candidate is RecordValue & WardFlowState =>
    typeof candidate.auditCaptureStartedAt === "number" &&
    Array.isArray(candidate.units) &&
    Array.isArray(candidate.movements) &&
    Array.isArray(candidate.referrals) &&
    Array.isArray(candidate.admissions);
  const seededAuditIds = new Set(
    (isGovernanceSeedReadableState(value) ? syntheticGovernanceAuditEvents(value) : []).map((e) => e.id),
  );
  // D-80 item 14: a review of a break glass opening names the opening, which is kept outside the workspace.
  for (const row of state.auditReviews)
    if (
      !auditIds.has(row.eventId) &&
      !seededAuditIds.has(row.eventId) &&
      !row.eventId.startsWith("audit-seed-") &&
      !isBreakGlassReviewId(row.eventId)
    )
      return false;

  for (const row of state.undoRecords ?? []) {
    if (row.kind === "bed-placement") {
      if (!admissionIds.has(row.admissionId) || !unitIds.has(row.unitId)) return false;
      const ward = stateUnitById.get(row.unitId)!;
      if (row.bedKindChange) {
        const change = row.bedKindChange;
        const priorKind =
          change.before ??
          (row.beforeBed === null
            ? ward.lockedBeds === 0
              ? "open"
              : ward.lockedBeds === ward.beds
                ? "locked"
                : undefined
            : numberedBedKind(ward, row.beforeBed));
        if (
          priorKind === undefined ||
          change.after !== numberedBedKind(ward, row.afterBed) ||
          change.lockedBefore > ward.lockedBeds ||
          change.lockedAfter > ward.lockedBeds ||
          change.lockedAfter !==
            change.lockedBefore + Number(priorKind === "locked") - Number(change.after === "locked")
        )
          return false;
      }
      continue;
    }
    if (row.unitId !== null && !unitIds.has(row.unitId)) return false;
    if (row.kind === "referral-decision" && !referralIds.has(row.referralId)) return false;
  }

  for (const key of Object.keys(state.dischargeRevisions)) if (!admissionIds.has(key)) return false;
  for (const key of Object.keys(state.morningRollupConfirmations)) if (!unitIds.has(key)) return false;
  // Staff needed (feature 10): every request names a ward in this world.
  for (const row of state.staffRequests ?? []) if (!unitIds.has(row.unitId)) return false;
  if (!pilotControlRowsBelong(value as unknown as WardFlowState, state.units)) return false;
  // H-IMPORT (#1455): live absence, active stays and numbered beds must each have one owner.
  return storedPlacementInvariants(value as unknown as WardFlowState, activePatientStays(state.admissions));
}

// Identity keys stay in this approved restore-only reader; the invariants get placement facts.
function activePatientStays(rows: readonly StoredState["admissions"][number][]) {
  const byPatient = new Map<string, { id: string; unitId: string; state: "occupied" | "pulled" }[]>();
  for (const { id, unitId, state, patientId } of rows)
    if (patientId !== null && (state === "occupied" || state === "pulled"))
      byPatient.set(patientId, [...(byPatient.get(patientId) ?? []), { id, unitId, state }]);
  return [...byPatient.values()];
}

/** Why a well-formed save was refused, in fixed plain words (never its content), or undefined. */
export function storedStateRestoreProblem(value: unknown): string | undefined {
  if (!object(value) || !nested(value) || !storedState.safeParse(value).success) return undefined;
  const state = value as unknown as WardFlowState;
  return restoreRuleProblem(state, activePatientStays(state.admissions)) ?? storedCapacityProblem(state) ?? undefined;
}

export function isValidStoredWardFlowState(value: unknown): value is WardFlowState {
  if (!object(value) || !nested(value)) return false;
  const parsed = storedState.safeParse(value);
  return parsed.success && consistent(parsed.data, value) && typedRecordsResolve(value as unknown as WardFlowState);
}

// The restore-path upgrades (stream A inbox defaults, the stored state version and its migration)
// live in their own module to keep this file under its line cap; re-exported so importers are unchanged.
export {
  migrateStoredWardFlowState,
  WARD_FLOW_STORED_STATE_VERSION,
  withInboxStreamADefaults,
} from "./ward-flow-stored-state-migration";
