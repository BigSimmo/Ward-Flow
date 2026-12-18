import type {
  AcceptanceConditionAgreedWith,
  AcceptanceConditionKind,
  CancelledMoveCheckItem,
  CancelledMoveCheckMarkKind,
  ClosureTransitionItemKind,
  ExpectedBedTime,
  RestrictionReviewerRole,
  WardRestrictionKind,
} from "./ward-loop-checks";
import { formatInstantWithDay, type Instant } from "../ward-clock";

/** Screen labels for `ward-loop-checks.ts`. Only the screens load this file. */

export const CANCELLED_MOVE_CHECK_LABELS: Record<CancelledMoveCheckItem, string> = {
  transport_booking: "Transport booking",
  escort: "Escort",
  pulled_bed: "Pulled bed",
  receiving_notice: "Receiving ward told",
};

export const CANCELLED_MOVE_MARK_LABELS: Record<CancelledMoveCheckMarkKind, string> = {
  addressed: "Addressed",
  not_applicable: "Not applicable",
};

export const ACCEPTANCE_CONDITION_LABELS: Record<AcceptanceConditionKind, string> = {
  after_medical_clearance: "After medical clearance",
  escort_required: "Escort required",
  bed_after_time: "Bed after a set time",
  legal_papers_first: "Legal papers sent first",
  call_ward_before_leaving: "Call the ward before leaving",
};

export const ACCEPTANCE_AGREED_WITH_LABELS: Record<AcceptanceConditionAgreedWith, string> = {
  coordinator: "Bed coordinator",
  ed: "ED clinician",
  // Decision 45 (Josh, 31 Oct 2026): one name per role on screen. Stored values keep their keys.
  community: "Community team",
  sending_ward: "Sending ward",
};

export const WARD_RESTRICTION_LABELS: Record<WardRestrictionKind, string> = {
  admissions_closure: "Closed to admissions",
  intake_constraints: "Intake limited",
  closed_bays: "Bays closed",
};

export const RESTRICTION_REVIEWER_LABELS: Record<RestrictionReviewerRole, string> = {
  nurse_unit_manager: "Nurse unit manager",
  consultant_psychiatrist: "Consultant psychiatrist",
  site_bed_manager: "Site bed manager",
  flow_coordinator: "Bed coordinator",
  after_hours_manager: "After-hours manager",
  service_director: "Service director",
};

export const CLOSURE_TRANSITION_LABELS: Record<ClosureTransitionItemKind, string> = {
  referral: "Referral waiting on this ward",
  bed_request: "Bed request asked this ward",
  accepted: "Accepted here",
  pulled_bed: "Bed pulled here",
  transport: "Transport booked to this ward",
  booked_arrival: "Booked arrival",
};

/** "Accepted with conditions (2 outstanding)", or `null` when there are none. */
export function acceptanceConditionsHeadline(total: number, outstanding: number): string | null {
  if (total === 0) return null;
  return outstanding === 0
    ? "Accepted with conditions (all met)"
    : `Accepted with conditions (${outstanding} outstanding)`;
}

/** "2 pm" for a whole clock hour, "2:30 pm" otherwise, with the day said when it is not today. */
export function aboutClock(at: Instant, now: Instant): string {
  return formatInstantWithDay(at, now).replace(/\b(\d{1,2}):00 (am|pm)\b/, "$1 $2");
}

/**
 * Item 119 (Josh, 14 Dec 2026 review): the one line the ED and the referrer read, exactly as the
 * ward said it: "Ward said about 2 pm (said 10:40 am)". Never coloured and never worked out; it
 * reads the same after the time has passed.
 */
export function expectedBedTimeLine(said: ExpectedBedTime, now: Instant): string {
  return `Ward said about ${aboutClock(said.at, now)} (said ${formatInstantWithDay(said.saidAt, now)})`;
}
