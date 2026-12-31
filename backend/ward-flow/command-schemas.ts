import { z } from "zod";
import { commandFieldSchemas } from "./command-field-schemas";
import { EVENT_ROLE, type WardFlowEvent } from "../../src/components/ward-management/ward-flow-events";
import { CHART_MAX_BYTES } from "../../src/components/ward-management/referrals/referral-submission";
import {
  PATIENT_SPECIFIC_CRITERIA_MAX,
  PATIENT_SPECIFIC_CRITERION_MAX_LENGTH,
} from "../../src/components/ward-management/ward-discharge-criteria";
import { PARALLEL_REFERRAL_CAP } from "../../src/components/ward-management/ward-model";
import { REFERRAL_INFORMATION_NEED_IDS } from "../../src/components/ward-management/referrals/referral-information-needs";
import { PATIENT_ARCHIVE_REASONS } from "../../src/components/ward-management/ward-patient-archive";
import { ON_BEHALF_REASON_IDS } from "../../src/components/ward-management/ward-on-behalf-reason";
import {
  ALREADY_LEFT_REASONS,
  LATE_ENTRY_REASONS,
  OUT_OF_AREA_REASONS,
} from "../../src/components/ward-management/ward-clinical-reasons";
import { STEP_BACK_REASONS } from "../../src/components/ward-management/ward-model-vocabulary";

/**
 * Shape checks for commands sent to the shared workspace, before the reducer sees them.
 *
 * Every command passes a general bound: a known type, an explicit role allowed for that type, and
 * plain JSON within size limits (depth, keys, list length and text length). Command schemas then
 * check the known field shapes. Fields a schema does not name pass through
 * unchanged (the general bound still applies), so a field added to an event later is never
 * silently dropped; the reducer still owns every workflow rule.
 */
const MAX_DEPTH = 8;
const MAX_KEYS = 100;
const MAX_ITEMS = 500;
export const MAX_TEXT = 4_000;
/**
 * A referral chart's file content, which the reducer checks against the chart's byte size. This
 * bound only stops this check refusing a chart; the server's 1 MiB request limit (server.mjs) is
 * the tighter cap on the shared board, because the whole saved workspace is capped at 8 MiB.
 */
const MAX_BASE64 = 4 * Math.ceil(CHART_MAX_BYTES / 3);
const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);
/**
 * Text PostgreSQL cannot store in `jsonb` (audit E-17): a NUL character, or half of a surrogate
 * pair. The engine would accept it and the save would then fail on every retry.
 */
const UNSTORABLE_TEXT = /\u0000|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;
const storableText = (value: string, maxText: number) => value.length <= maxText && !UNSTORABLE_TEXT.test(value);

function boundedJson(value: unknown, depth: number, maxText = MAX_TEXT): boolean {
  if (value === null || typeof value === "boolean") return true;
  if (typeof value === "number") return Number.isFinite(value);
  if (typeof value === "string") return storableText(value, maxText);
  if (depth >= MAX_DEPTH || typeof value !== "object") return false;
  if (Array.isArray(value)) return value.length <= MAX_ITEMS && value.every((item) => boundedJson(item, depth + 1));
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) return false;
  const entries = Object.entries(value);
  return (
    entries.length <= MAX_KEYS &&
    entries.every(
      ([key, item]) =>
        !FORBIDDEN_KEYS.has(key) &&
        storableText(key, 100) &&
        boundedJson(item, depth + 1, key === "base64" ? MAX_BASE64 : MAX_TEXT),
    )
  );
}

const id = z.string().min(1).max(200);
const label = z.string().min(1).max(200);
const text = z.string().max(MAX_TEXT);
const count = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
const instant = z.number().finite();
const ids = z.array(id).max(MAX_ITEMS);
/** A structured value the reducer checks itself, such as an override reason or exception. */
const record = z.record(z.string(), z.unknown());

const SCHEMAS: Partial<Record<WardFlowEvent["type"], z.ZodType>> = {
  ...commandFieldSchemas,
  WITHDRAW_REFERRAL_ACCEPTANCE: z.looseObject({ referralId: id, reason: z.enum(STEP_BACK_REASONS) }),
  MARK_REFERRAL_INFORMATION_MET: z
    .looseObject({
      referralId: id,
      need: z.enum(REFERRAL_INFORMATION_NEED_IDS),
      wardUnitId: id.optional(),
      allRequestingWards: z.literal(true).optional(),
    })
    .refine((value) => (value.wardUnitId !== undefined) !== (value.allRequestingWards === true)),
  OPEN_DISCHARGE_RECORD: z.looseObject({
    requestId: count,
    requestNamespace: z
      .string()
      .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)
      .optional(),
    // D-80 item 17: a closed-list reason, nothing typed. The reducer requires it of a coordinator.
    onBehalfReason: z.enum(ON_BEHALF_REASON_IDS).optional(),
  }),
  RECEIVE_REFERRAL: z.looseObject({
    // FE-14: when somebody already in the ED reached it, as typed.
    inDepartmentAt: instant.optional(),
    submissionId: z
      .string()
      .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)
      .optional(),
  }),
  ADD_PATIENT: z.looseObject({
    registrationScope: z
      .strictObject({ kind: z.enum(["ed", "ward", "team", "site", "service"]), placeId: id })
      .optional(),
  }),
  // #816: a patient id and a reason from the closed list, nothing typed.
  ARCHIVE_PATIENT: z.looseObject({ patientId: id, now: instant, reason: z.enum(PATIENT_ARCHIVE_REASONS) }),
  // R16 (30 Nov 2026 audit): the clash check needs the settings the draft started from, so the base is required.
  SET_CONFIGURATION: z.looseObject({ payload: record, baseConfiguration: record }),
  FLAG_MOVEMENT_TURNAROUND_PRIORITY: z.looseObject({
    movementId: id,
    unitId: id,
    now: instant,
    source: z.optional(z.enum(["cld", "departure"])),
  }),
  FLAG_REFERRAL_TURNAROUND_PRIORITY: z.looseObject({
    referralId: id,
    unitId: id,
    now: instant,
    source: z.optional(z.enum(["cld", "departure"])),
  }),
  // Fix plan item 16 (D-76): ward ids only, never more than the cap at once.
  ASK_MORE_WARDS: z.looseObject({
    referralId: id,
    now: instant,
    unitIds: z.array(id).min(1).max(PARALLEL_REFERRAL_CAP),
  }),
  RECORD_ARRIVED_IN_DEPARTMENT: z.looseObject({ referralId: id }),
  // Item 2 (D-296): an ED arrival time added or corrected on an open ED bed request.
  RECORD_ED_ARRIVAL_TIME: z.looseObject({ movementId: id, arrivedAt: instant }),
  // #101 (Josh, 27 Oct 2026): the psychiatrist's authority tick, a yes or no when it was asked.
  RECORD_LEAVE_BED: z.looseObject({
    admissionId: id,
    psychiatristAuthorised: z.boolean().optional(),
    carerTold: z.boolean().optional(),
    // Clinical sitting 26 Dec 2026: Q22 "Check by" in place of a return time, Q27g already left.
    returnTimeNotKnown: z.literal(true).optional(),
    alreadyLeftReason: z.enum(ALREADY_LEFT_REASONS).optional(),
    happenedAt: instant.optional(),
    lateReason: z.enum(LATE_ENTRY_REASONS).optional(),
  }),
  // Q23 (26 Dec 2026): the psychiatrist's authority added to a leave that started without it.
  RECORD_LEAVE_AUTHORITY: z.looseObject({ leaveBedId: id, actingUnitId: id }),
  // D-332 item 13: a CTO's typed end time from the form, when given; the reducer checks it.
  RECORD_COMMUNITY_TREATMENT_ORDER: z.looseObject({ patientId: id, dueAt: instant.optional() }),
  // D-332 item 12: a typed new leave return time; the reducer checks it is later than now.
  CHANGE_LEAVE_RETURN_TIME: z.looseObject({
    leaveBedId: id,
    actingUnitId: id,
    expectedReturn: instant,
    returnTimeNotKnown: z.literal(true).optional(),
  }),
  // #177 (Josh, 27 Oct 2026): an involuntary return's Form 4C and escort answers, when given.
  RECORD_REPATRIATION: z.looseObject({
    admissionId: id,
    form4CReceived: z.boolean().optional(),
    escortRequired: z.boolean().optional(),
  }),
  // Out of area "Flag early" (Josh, 3 Nov 2026): a stay and a site code; the reducer checks the site.
  FLAG_RETURN_EARLY: z.looseObject({ admissionId: id, homeHospital: id }),
  // R2-39-03 (26 Dec 2026): why a stay is out of area, from the list.
  RECORD_OUT_OF_AREA_REASON: z.looseObject({ admissionId: id, reason: z.enum(OUT_OF_AREA_REASONS) }),
  RECORD_MEDICAL_CLEARANCE: z.looseObject({ referralId: id, cleared: z.boolean() }),
  REQUEST_CAPACITY_REFRESH: z.looseObject({ unitId: id }),
  // Staff needed: the shift start the desk chose, when sent. The reducer checks it against now.
  REQUEST_WARD_STAFF: z.looseObject({ shiftStartAt: instant.optional() }),
  // H-0978: one exact bed closed or reopened. The reducer checks the bed and the reason list.
  SET_BED_CLOSED: z.looseObject({ unitId: id, actingUnitId: id, bedNumber: count, closed: z.boolean() }),
  CONFIRM_CAPACITY: z.looseObject({
    unitId: id,
    actingUnitId: id,
    value: count.max(10_000),
    expectedRevision: count.optional(),
  }),
  PULL_PATIENT: z.looseObject({
    movementId: id,
    unitId: id,
    overrideReason: z.union([label, record]).optional(),
    overrideSignOff: z.union([label, record]).optional(),
    numConsulted: z.literal(true).optional(),
    notClearedReason: label.optional(),
    patientId: id.optional(),
    actingUnitId: id.optional(),
  }),
  RELEASE_PULL: z.looseObject({ movementId: id, reason: z.union([label, record]), actingUnitId: id.optional() }),
  // R2-50-01: `happenedAt` on the crew and collection steps too.
  TRANSPORT_EN_ROUTE: z.looseObject({ movementId: id, happenedAt: instant.optional() }),
  // X1b-5: only the server's own sweep raises late notices "automatically"; a desk may not claim it.
  EVALUATE_ARRIVAL_LATENESS: z.looseObject({ movementId: id, automatic: z.never().optional() }),
  PATIENT_COLLECTED: z.looseObject({ movementId: id, exception: record.optional(), happenedAt: instant.optional() }),
  // D-339 item 3: `happenedAt`, the typed real time of an arrival entered late after an outage.
  PATIENT_ARRIVED: z.looseObject({
    movementId: id,
    actingUnitId: id.optional(),
    exception: record.optional(),
    // MR-21: the bed the ward chose at check-in.
    bedNumber: count.optional(),
    happenedAt: instant.optional(),
    lateReason: z.enum(LATE_ENTRY_REASONS).optional(),
    // R2-7-17: which arrival time the ward confirmed.
    arrivalTime: z.enum(["crew", "now"]).optional(),
  }),
  RECORD_ESCALATION: z.looseObject({ movementId: id, triedUnitIds: ids, contact: text }),
  CHANGE_URGENCY: z.looseObject({
    movementId: id,
    urgency: z.union([z.literal(1), z.literal(2), z.literal(3)]),
    // Finding 15 (Josh, 27 Oct 2026): an urgency change may be saved without a reason.
    reason: z.union([label, record]).optional(),
  }),
  ACCEPT_REFERRAL: z.looseObject({
    referralId: id,
    destinationKind: label,
    unitId: id.optional(),
    overrideReason: z.union([label, record]).optional(),
    genderPlacementReason: z.union([label, record]).optional(),
    genderPlacementChecked: z.literal(true).optional(),
    bedNumber: count.optional(),
    actingUnitId: id.optional(),
    clinicalUpdate: z.boolean().optional(),
    reassessment: z.boolean().optional(),
    clearanceUpdated: z.boolean().optional(),
    wardRang: z.literal(true).optional(),
  }),
  DECLINE_REFERRAL: z.looseObject({
    referralId: id,
    destinationKind: label,
    reason: z.union([label, record]),
    waitlist: z.boolean().optional(),
    wardRang: z.literal(true).optional(),
    unitId: id.optional(),
    actingUnitId: id.optional(),
  }),
  UPDATE_EXPECTED_DISCHARGE: z.looseObject({
    admissionId: id,
    expectedDischargeAt: instant,
    actingUnitId: id.optional(),
    // D-339 item 4: optional move reason; the reducer checks it is one of DELAYED_DISCHARGE_REASONS.
    reason: label.optional(),
  }),
  SET_DISCHARGE_CRITERIA: z.looseObject({
    admissionId: id,
    now: instant,
    criteria: z.array(z.unknown()).nullable(),
    met: z.array(z.unknown()),
    setByTreatingPsychiatrist: z.boolean(),
    // D-65: typed patient specific criteria. The reducer checks each one; this bounds the payload.
    patientSpecific: z
      .array(z.string().max(PATIENT_SPECIFIC_CRITERION_MAX_LENGTH))
      .max(PATIENT_SPECIFIC_CRITERIA_MAX)
      .optional(),
    tick: z.looseObject({ criterion: z.unknown(), met: z.boolean() }).optional(),
    actingUnitId: id.optional(),
  }),
  REVIEW_AUDIT_EVENT: z.looseObject({
    eventId: id,
    expectedGeneration: count,
    expectedReviewCount: count,
    decision: z.enum(["reviewed", "follow-up-required"]),
  }),
  ADVANCE_CLOCK: z.looseObject({ minutes: z.number().int().min(-100_000).max(100_000) }),
  RESET_SCENARIO: z.looseObject({}),
  SET_SCENARIO: z.looseObject({ scenario: label }),
};

/** The event types that have a field-level schema. */
export const SCHEMA_TYPES = Object.freeze(Object.keys(SCHEMAS) as WardFlowEvent["type"][]);

/**
 * True when `value` is a command the shared workspace may hand to the reducer: a known type, an
 * explicit role allowed for it (never a default), bounded plain JSON and known fields of the
 * right type.
 */
export function validSharedCommand(value: unknown): value is Record<string, unknown> & { type: WardFlowEvent["type"] } {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const fields = value as Record<string, unknown>;
  if (typeof fields.type !== "string" || !Object.hasOwn(EVENT_ROLE, fields.type)) return false;
  const type = fields.type as WardFlowEvent["type"];
  const roles: readonly string[] = EVENT_ROLE[type];
  if (typeof fields.role !== "string" || !roles.includes(fields.role)) return false;
  if (!boundedJson(value, 0)) return false;
  const schema = SCHEMAS[type];
  return !schema || schema.safeParse(value).success;
}
