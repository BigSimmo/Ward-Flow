import type { Instant } from "@/components/ward-management/ward-clock";
import type { InboxItem } from "@/components/ward-management/ward-derivations";
import { INBOX_CATEGORIES } from "@/components/ward-management/ward-inbox-reducer";

/*
 * Which kind of alert a row is, apart from the Alerts page's own model (`alerts-model.ts`), so a page
 * that only names a row's typed end does not load that model (phone size limits).
 */

export type AlertKind =
  | "awol"
  | "legal"
  | "declines"
  | "unsuitable"
  | "nobed"
  | "hold"
  | "transport"
  | "planned"
  | "notify"
  | "target"
  | "running"
  | "duplicate"
  | "heldbed"
  | "pullnow"
  | "agreed"
  | "reminder"
  | "unasked"
  | "nocrew"
  | "noorder"
  | "arrived"
  | "morning"
  | "nodate";

export const KIND_PREFIXES: [AlertKind, string][] = [
  // Audit A3-1 (13 Oct 2026): a person on an order absent without leave. Its remainder is a stay.
  ["awol", INBOX_CATEGORIES.absent_without_leave.idPrefix],
  // Item 3 (30 Nov 2026 rulings): a typed leave return time passed for a person on an order. Its
  // remainder is a stay, and it opens the Patient page as an absence row does.
  ["awol", INBOX_CATEGORIES.leave_return_passed.idPrefix],
  ["legal", INBOX_CATEGORIES.legal_timing_breached.idPrefix],
  // Clinical sitting 26 Dec 2026, Q9 and Q10: a typed end time near, and a replaced form's own rows.
  ["legal", INBOX_CATEGORIES.form_ending_soon.idPrefix],
  ["legal", INBOX_CATEGORIES.form_ending_now.idPrefix],
  ["legal", INBOX_CATEGORIES.earlier_form_ending_soon.idPrefix],
  ["legal", INBOX_CATEGORIES.earlier_form_ending_now.idPrefix],
  ["legal", INBOX_CATEGORIES.earlier_form_end_passed.idPrefix],
  ["declines", INBOX_CATEGORIES.destinations_declined.idPrefix],
  ["unsuitable", INBOX_CATEGORIES.destination_unlawful.idPrefix],
  // Mechanism review (1 Dec 2026), item 6: the accepting ward has closed. Same tone, icon and Review link.
  ["unsuitable", INBOX_CATEGORIES.accepted_ward_closed.idPrefix],
  // Clinical owner ruling (14 Oct 2026): no eligible bed anywhere; the bed coordinator is notified.
  ["nobed", INBOX_CATEGORIES.no_eligible_bed.idPrefix],
  ["hold", INBOX_CATEGORIES.bed_pull_expired.idPrefix],
  ["transport", INBOX_CATEGORIES.transport_awaiting_departure.idPrefix],
  ["transport", INBOX_CATEGORIES.transport_booking_estimate_passed.idPrefix],
  // D-221 (14 Nov 2026): a late arrival and a diversion open their own journey, as transport rows do.
  ["transport", INBOX_CATEGORIES.arrival_late.idPrefix],
  ["transport", INBOX_CATEGORIES.transport_diverted.idPrefix],
  ["planned", INBOX_CATEGORIES.planned_arrival_overdue.idPrefix],
  // L1 (site review, 12 Oct 2026): the arrival and discharge notification rows the Tasks badge
  // counts, so Alerts "Now" and the badge agree.
  ["notify", INBOX_CATEGORIES.support_notification_arrival.idPrefix],
  ["notify", INBOX_CATEGORIES.support_notification_discharge.idPrefix],
  // The running countdowns share a stem with the overdue rows, so they are matched first.
  ["running", INBOX_CATEGORIES.target_pending_referral_decision.idPrefix],
  ["running", INBOX_CATEGORIES.target_pending_transfer_acceptance.idPrefix],
  ["running", INBOX_CATEGORIES.target_pending_transport_booked.idPrefix],
  ["target", INBOX_CATEGORIES.target_referral_decision.idPrefix],
  ["target", INBOX_CATEGORIES.target_transfer_acceptance.idPrefix],
  ["target", INBOX_CATEGORIES.target_transport_booked.idPrefix],
  // Audit F-19: one person with more than one active bed request. Its remainder is a patient id.
  ["duplicate", INBOX_CATEGORIES.duplicate_bed_request.idPrefix],
  // D-210 item 8: a bed still held for someone now in a bed elsewhere. Its remainder is a referral id.
  ["heldbed", INBOX_CATEGORIES.bed_held_elsewhere.idPrefix],
  // Audit M2 (14 Nov 2026): a Pull now no asked ward answered in time. Its remainder is a movement id.
  ["pullnow", INBOX_CATEGORIES.pull_now_overdue.idPrefix],
  // K9 (Josh, 5 Dec 2026): a ward said yes to Ask wards and the bed is not pulled. Remainder is a movement id.
  ["agreed", INBOX_CATEGORIES.bed_agreed_pull.idPrefix],
  // R-HOME-10: the timed reminders (a ward silent for 4 hours, a leave bed held 24 hours). Amber rows
  // that reach Alerts and Home as the bell counts them. Their remainder is a referral or a leave bed.
  ["reminder", INBOX_CATEGORIES.silent_ward_reminder.idPrefix],
  ["reminder", INBOX_CATEGORIES.leave_bed_reminder.idPrefix],
  // R2-3-8: a home service review day that has ended. Its remainder is a stay.
  ["reminder", INBOX_CATEGORIES.home_return_review.idPrefix],
  // Clinical sitting 26 Dec 2026, Q19: the stuck rows. Each remainder is a movement id.
  ["unasked", INBOX_CATEGORIES.no_ward_asked.idPrefix],
  ["nocrew", INBOX_CATEGORIES.no_crew_accepted.idPrefix],
  ["transport", INBOX_CATEGORIES.no_arrival_time.idPrefix],
  ["noorder", INBOX_CATEGORIES.no_order_bed_held.idPrefix],
  // REG-31, BL-31 and PJ-13: the nurse in charge's own rows. The last two name a ward, not a person.
  ["arrived", INBOX_CATEGORIES.arrived_not_checked_in.idPrefix],
  ["morning", INBOX_CATEGORIES.morning_numbers_late.idPrefix],
  ["nodate", INBOX_CATEGORIES.discharge_date_prompt.idPrefix],
];

export function alertKindOf(id: string): AlertKind | undefined {
  return KIND_PREFIXES.find(([, prefix]) => id.startsWith(prefix))?.[0];
}

/**
 * A passed legal form's typed time, undefined for every other alert. Legal times only as typed
 * (Josh, 31 Oct 2026): where another alert shows its age, a passed legal form shows "Ended 10:02
 * as typed" instead, never how long ago that was.
 */
export function legalTypedEnd(item: InboxItem): Instant | undefined {
  return alertKindOf(item.id) === "legal" ? item.dueAt : undefined;
}
