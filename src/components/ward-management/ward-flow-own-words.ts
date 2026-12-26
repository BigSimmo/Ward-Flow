import {
  WARD_FLOW_TEXT_SAFE_EVENT_TYPES,
  WARD_FLOW_TYPED_TEXT_EVENT_TYPES,
} from "@/components/ward-management/ward-flow-persistence-classification";
import { TRANSPORT_PROVIDERS } from "@/components/ward-management/ward-model";

/**
 * REG-37: the app's own fixed words in a saved demo day that no seeded world happens to hold: field
 * names and list codes a record gains only once somebody acts. They ship in the bundle, so keeping one
 * says nothing about what was typed. Without them a typed "unit" or "reason" (inside `actingUnitId`,
 * `reasonCode`) read as typed text in the app's own code and stopped the demo saving.
 *
 * `tests/ward-flow-typed-text-scrub.test.ts` fails when a typed-text event adds a field name that is
 * neither seeded nor listed here.
 */
const OWN_FIELD_NAMES: ReadonlySet<string> = new Set(
  (
    "sequence generation actor actingUnitId attribution subject reasonCode origin action details line service base64 " +
    "arrival reference bloods needs comingBy medicalReviewFirst expectedArrival heldBedNumber edOutcome " +
    "communityPurpose undoRecords undoType subjectId seq changes slice mode index before after corrections note needed " +
    "hoursAdded amendments previousCadNumber cadAdded homeHospital receivingWardAgreed start rows arrivalDetails " +
    "trackingNumber estimatedArrivalAt alertId alertKind desksAsked durationMinutes title message severity " +
    "criticalReason targetScope targetScopeLabel dispatchedAt expiresAt dispatchedByRole dispatchedByName " +
    "acknowledgedUnits supportNotifications occasion party who contactedAt createdList overrideFactRecorded targets " +
    "secondSignOff referralDecisionOpenedAt extendedHoldAt gate allocatedBed revision careJourney contacts plan " +
    "documents dischargeBarrier stepDownCandidate reassessmentHistory reassessmentNote noticeIds patientSpecific " +
    "wardRangAt facts t identityCorrections"
  ).split(" "),
);

export function isOwnFieldName(key: string): boolean {
  return OWN_FIELD_NAMES.has(key);
}

const OWN_CODES: ReadonlySet<string> = new Set([
  ...WARD_FLOW_TEXT_SAFE_EVENT_TYPES,
  ...WARD_FLOW_TYPED_TEXT_EVENT_TYPES,
  ...TRANSPORT_PROVIDERS,
  ...(
    "declared-prototype-role captured-this-session history-line patient-record care-record record-access " +
    "beds-and-wards bed-release bed-call audit-event referral-answer referral-decision follow-up departure care " +
    "configuration patient unit alert admission movement referral unresolved override discharge step journey " +
    "none id append whole all active critical directive capacity_gridlock ed_outcome_recorded withdrawn " +
    "for_community_follow_up follow_up community_referral_received ward_request_withdrawn arrival_late_referrer " +
    "arrival_late_ward accepted_in_principle specialling_staffing pulled-bed movements notices repatriations " +
    "supportNotifications carer told mhas officer road cohort voluntary"
  ).split(" "),
]);

/** Fields that hold the engine's words or a person's, so a word there is never taken as the app's own. */
const MAY_BE_TYPED: ReadonlySet<string> = new Set([
  "blocker",
  "reason",
  "title",
  "message",
  "targetScopeLabel",
  "dispatchedByName",
  "note",
  "who",
  "name",
  "contact",
  "criterion",
  "history",
]);

/** A notice's id is built from a record id and one of the codes above, never from typed text. */
const NOTICE_ID = /^notice-[A-Z]+-[A-Z0-9-]+-([a-z_]+)-\d+$/;

/** Whether `value`, held in the field `key`, is exactly one of the app's own codes. */
export function isOwnCode(key: string | undefined, value: string): boolean {
  if (key === undefined || MAY_BE_TYPED.has(key)) return false;
  return OWN_CODES.has(value) || OWN_CODES.has(NOTICE_ID.exec(value)?.[1] ?? "");
}
