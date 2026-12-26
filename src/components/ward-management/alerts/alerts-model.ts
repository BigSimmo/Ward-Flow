import { INBOX_CATEGORIES } from "@/components/ward-management/ward-flow-reducer";
import {
  alertGroupOfId,
  alertsNowFigures,
  acceptedPullFormHref,
  acceptedPullReferralId,
  type AlertGroup,
} from "@/components/ward-management/ward-alerts-figures";
import { eligibleCandidatesAmong, isOpen, type InboxItem } from "@/components/ward-management/ward-derivations";
import { splitDuration, type Instant } from "@/components/ward-management/ward-clock";
import { typedTimeLine } from "@/components/ward-management/legal-forms/legal-time-as-typed";
import type { Movement, Referral, Unit } from "@/components/ward-management/ward-model";
import type { Patient } from "@/components/ward-management/ward-patients";
import type { Admission, PlannedAdmission } from "@/components/ward-management/ward-admissions";
import { currentInboxOwner, type InboxOwnershipEntry } from "@/components/ward-management/ward-inbox-snooze";
import { resolveSubjectPatient } from "@/components/ward-management/ward-patient-resolver";
import {
  dischargeHref,
  movementHref,
  officerHref,
  unitHref,
  patientHref as personHref,
} from "@/components/ward-management/shell/ward-facade";
import { plannedInitialsLabel } from "@/components/ward-management/ward-flow-demo-storage-constants";
import { originName } from "@/components/ward-management/ward-movement-origin";
import { SILENT_WARD_SECOND_REMINDER_MINUTES } from "@/components/ward-management/ward-operational-defaults";
import { askWardsHref, pullBedHref } from "@/components/ward-management/movements/movement-next-step";
import { COORDINATOR_TO_PLACE } from "@/components/ward-management/ward-referrals";
import type { WardAccess } from "@/components/ward-management/ward-role-access";
import { canDispatch } from "@/components/ward-management/ward-role-permissions";
import type { Notice } from "@/components/ward-management/ward-model-notices";

/**
 * Alerts, Command queue (9 Oct 2026, round 2 option A). What each inbox row is, where it sits in
 * the queue and who it belongs to, read only from the row's id and the model's own links.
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
  | "reminder";

/** The queue's three groups: act now (red), waiting (amber, counted) and running targets (listed, never counted). */
export type { AlertGroup };
// Q260: the Alerts screen reads its Act now and Now figures from the shared module, as the bell does.
export { alertsNowFigures };
export { admissionIdOfInboxId } from "../ward-inbox-row-admission";

const KIND_PREFIXES: [AlertKind, string][] = [
  // Audit A3-1 (13 Oct 2026): a person on an order absent without leave. Its remainder is a stay.
  ["awol", INBOX_CATEGORIES.absent_without_leave.idPrefix],
  // Item 3 (30 Nov 2026 rulings): a typed leave return time passed for a person on an order. Its
  // remainder is a stay, and it opens the Patient page as an absence row does.
  ["awol", INBOX_CATEGORIES.leave_return_passed.idPrefix],
  ["legal", INBOX_CATEGORIES.legal_timing_breached.idPrefix],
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

/** When the silent ward was asked: the one time a "No reply" row shows. Undefined for every other row. */
export function silentWardAskedAt(item: InboxItem): Instant | undefined {
  return item.id.startsWith(INBOX_CATEGORIES.silent_ward_reminder.idPrefix) && item.dueAt !== undefined
    ? item.dueAt - SILENT_WARD_SECOND_REMINDER_MINUTES
    : undefined;
}

/**
 * The start of the age a row shows: none for a passed legal form, which shows its typed time. A "No
 * reply" row counts from when the ward was asked, not from the reminder, so it has one clock (REG-133).
 */
export function shownAgeFrom(item: InboxItem, raised: Instant | undefined): Instant | undefined {
  const askedAt = silentWardAskedAt(item);
  if (askedAt !== undefined) return askedAt;
  return legalTypedEnd(item) === undefined ? raised : undefined;
}

/** A copied line's time: " Ended 10:02 as typed." for a passed legal form, else " Open 1h 15m.". */
export function copiedAge(
  item: InboxItem,
  raised: Instant | undefined,
  now: Instant,
  dayZero: Date | undefined,
): string {
  const ended = legalTypedEnd(item);
  if (ended !== undefined) return ` ${typedTimeLine(ended, now, dayZero)}.`;
  return raised !== undefined ? ` Open ${minutesText(Math.max(0, now - raised))}.` : "";
}

/**
 * Escalate stamps `Movement.escalation`, which means "the bed search is exhausted and the state desk
 * was rung". The alert kind alone cannot say that: three declines can still be widened, and an
 * "accepted destination no longer suitable" alert has a destination already accepted. So it is read
 * from the movement and the live network, the same test the shortlist panel uses before it offers
 * its own escalation form: an open movement, no accepted ward, and no ward currently eligible. Only
 * the alerts about finding a placement are candidates at all; a legal-form deadline, a held bed or
 * a transport delay are about something else, so Escalate stays unavailable for them.
 */
const PLACEMENT_ALERT_KINDS: readonly AlertKind[] = ["declines", "nobed"];

export function escalationAppliesTo(
  item: InboxItem,
  movement: Movement | undefined,
  units: readonly Unit[],
  now: Instant,
): boolean {
  const kind = alertKindOf(item.id);
  if (kind === undefined || !PLACEMENT_ALERT_KINDS.includes(kind)) return false;
  if (!movement || !isOpen(movement) || movement.acceptedUnitId !== undefined) return false;
  return !eligibleCandidatesAmong(movement, [...units], now, units.length).some(
    (candidate) => candidate.verdict.eligible,
  );
}

/** Only the categories this screen has always shown; anything else in the inbox stays elsewhere. */
export function isQueueItem(item: InboxItem): boolean {
  return alertKindOf(item.id) !== undefined;
}

/** Q260: the one grouping the badge and the phone Menu read too (`ward-alerts-figures.ts`). */
export function alertGroupOf(item: InboxItem): AlertGroup {
  return alertGroupOfId(item.id);
}

/** The movement an inbox id names, for the categories whose remainder is a movement id. */
/** The person a duplicate bed request row names, read from its id (audit F-19). */
export function personIdOfInboxId(id: string): string | undefined {
  const prefix = INBOX_CATEGORIES.duplicate_bed_request.idPrefix;
  return id.startsWith(prefix) ? id.slice(prefix.length) || undefined : undefined;
}

export function movementIdOfInboxId(id: string): string | undefined {
  const match = KIND_PREFIXES.find(([, candidate]) => id.startsWith(candidate));
  // A planned arrival row names a booking, never a movement; a discharge notification row names a stay.
  if (!match || match[0] === "planned") return undefined;
  if (match[1] === INBOX_CATEGORIES.support_notification_discharge.idPrefix) return undefined;
  if (match[0] === "awol" || match[0] === "duplicate" || match[0] === "reminder" || match[0] === "heldbed")
    return undefined;
  return id.slice(match[1].length);
}

/** The booking a planned arrival row names, and the initials it is shown by when no patient is linked. */
export function bookingOfInboxId(
  id: string,
  bookings: readonly PlannedAdmission[] | undefined,
): { planned: PlannedAdmission; personLabel?: string } | undefined {
  const prefix = INBOX_CATEGORIES.planned_arrival_overdue.idPrefix;
  if (!id.startsWith(prefix)) return undefined;
  const planned = bookings?.find((booking) => booking.id === id.slice(prefix.length));
  if (!planned) return undefined;
  return { planned, personLabel: planned.initials !== null ? plannedInitialsLabel(planned.initials) : undefined };
}

/** Short name for a condition, used in History and the Today chart. */
const ALERT_KIND_LABELS: Record<AlertKind, string> = {
  awol: "Absent without leave on an order",
  legal: "Form end time passed",
  declines: "Every ward asked declined",
  unsuitable: "Destination unsuitable",
  nobed: "No eligible bed",
  hold: "Pull expired",
  transport: "Transport not yet left",
  planned: "Planned arrival not recorded",
  notify: "Advocacy and other notifications to record",
  target: "Decision target overdue",
  running: "Decision target running",
  duplicate: "More than one active bed request",
  heldbed: "Bed still held for someone in a bed elsewhere",
  pullnow: "Pull now not answered",
  agreed: "Accepted, bed not pulled",
  reminder: "No reply from a ward",
};

/**
 * The condition's short name for one row. Past ETA, Late arrival and Transport diverted share the
 * "transport" kind (and so its action, which opens the journey) but name their own condition: they
 * also apply once the transport has left, so "Transport not yet left" would be wrong (P068, D-221).
 */
export function alertKindLabel(id: string): string | undefined {
  const kind = alertKindOf(id);
  if (kind === undefined) return undefined;
  // D-221: the P068 row now reads the expected time (ward ETA, else booking) up to the late minute.
  if (id.startsWith(INBOX_CATEGORIES.transport_booking_estimate_passed.idPrefix)) return "Past ETA";
  if (id.startsWith(INBOX_CATEGORIES.arrival_late.idPrefix)) return "Late arrival";
  if (id.startsWith(INBOX_CATEGORIES.transport_diverted.idPrefix)) return "Transport diverted";
  if (id.startsWith(INBOX_CATEGORIES.leave_bed_reminder.idPrefix)) return "Leave bed still held";
  if (id.startsWith(INBOX_CATEGORIES.home_return_review.idPrefix)) return "Return review date passed";
  if (id.startsWith(INBOX_CATEGORIES.leave_return_passed.idPrefix)) return "Return time has passed";
  return ALERT_KIND_LABELS[kind];
}

/** Remove the legacy movement reference from presentation, preserving the recorded detail. */
export function alertDetail(item: InboxItem): string {
  const prefix = `${item.movementId} · `;
  return item.movementId && item.detail.startsWith(prefix) ? item.detail.slice(prefix.length) : item.detail;
}

/**
 * When the row's condition began, from recorded times only: the row's own `since`, else the last
 * decline that completed the set, else its due time. Undefined when the record holds none.
 */
export function raisedAt(item: InboxItem, movement: Movement | undefined): Instant | undefined {
  if (item.since !== undefined) return item.since;
  const declines = movement?.declines ?? [];
  if (alertKindOf(item.id) === "declines" && declines.length > 0) {
    return Math.max(...declines.map((decline) => decline.at));
  }
  return item.dueAt;
}

/** Who holds the row now: the latest owner who took it, else the role the engine addressed it to. */
export function effectiveOwner(item: InboxItem, ownership: readonly InboxOwnershipEntry[] | undefined): string {
  return currentInboxOwner(ownership, item.since)?.by ?? item.owner;
}

export type AlertSubject = {
  displayName: string;
  umrn: string;
  /** Where the patient is now: the origin ED, else the accepted ward, else "Location not recorded". */
  from: string;
  /** The accepted destination, when there is one. */
  to?: string;
  legalStatus?: string;
  /** The patient page, when the movement is linked to a patient record. */
  patientHref?: string;
};

/**
 * Who an alert is about, read only from the model's own links. A movement linked to nobody says
 * so in the resolver's own words (25 September 2026 audit, A1 and A7). A planned arrival is about
 * its booking and its own ward, never a movement's ED or accepted unit.
 */
export function resolveAlertSubject(
  movement: Movement | undefined,
  movementId: string | undefined,
  lookup: { patients?: readonly Patient[]; referrals?: readonly Referral[]; movements?: readonly Movement[] },
  units: readonly { id: string; name: string }[],
  booking?: { planned: PlannedAdmission; personLabel?: string },
  /** The discharged stay a discharge notification row names. Pass it only for a discharge row: it
   *  wins over a linked movement, so the row names the ward the person left, not the movement's ED. */
  admission?: Admission,
  /** Audit F-19: the person a row with no movement is about (`InboxItem.personId`). */
  personId?: string,
): AlertSubject {
  const unitName = (id: string | undefined) => (id ? (units.find((unit) => unit.id === id)?.name ?? id) : undefined);
  if (admission) {
    const info = resolveSubjectPatient(admission, lookup);
    return {
      displayName: info.formalName,
      umrn: info.umrn,
      from: unitName(admission.unitId) ?? "Ward not recorded",
      patientHref: info.patient ? personHref(info.patient.id) : undefined,
    };
  }
  if (booking) {
    const info = resolveSubjectPatient(booking.planned, lookup);
    return {
      displayName: booking.personLabel ?? info.formalName,
      umrn: info.umrn,
      from: unitName(booking.planned.unitId) ?? "Ward not recorded",
      legalStatus: booking.planned.legalStatus,
      patientHref: info.patient ? personHref(info.patient.id) : undefined,
    };
  }
  const info = resolveSubjectPatient(movement ?? { id: movementId ?? "", patientId: personId }, lookup);
  const origin = movement ? (originName(movement) ?? movement.originEdId) : undefined;
  const to = unitName(movement?.acceptedUnitId);
  return {
    displayName: info.formalName,
    umrn: info.umrn,
    from: origin ?? to ?? "Location not recorded",
    to: origin ? to : undefined,
    legalStatus: movement?.legalStatus,
    patientHref: info.patient ? personHref(info.patient.id) : undefined,
  };
}

/** Legal forms, at its "Tell people" card. */
const TELL_PEOPLE_HREF = "/bedchart/legal-forms#tell-people";

/** The row's one forward action: where the coordinator goes to resolve it. */
export type AlertAction =
  /** `bookingsUnitId`: an "Open bookings" link, which opens that ward's bookings in a pop-up (item 6b). */
  { kind: "link"; label: string; href: string; bookingsUnitId?: string } | { kind: "release"; label: string };

/**
 * REG-284: the transport officer's desk opens only its own jobs (ROLE_SCREENS), so an alert's one
 * action there, in the row and in the side panel, opens that job on the officer's own page.
 */
export function officerAlertAction(item: InboxItem): AlertAction & { kind: "link" } {
  const job = alertKindOf(item.id) === "transport" ? item.movementId : undefined;
  return {
    kind: "link",
    label: "Open my jobs",
    href: job ? `${officerHref()}?job=${encodeURIComponent(job)}` : officerHref(),
  };
}

export function alertActionFor(item: InboxItem, subject: AlertSubject): AlertAction {
  const patientHref = subject.patientHref ?? "/bedchart/movements";
  // H-0975 (workflow-speed audit WS-10, 26 Oct 2026): a movement row opens its own movement.
  const ownMovementHref = item.movementId ? movementHref(item.movementId) : "/bedchart/movements";
  // Q260 review (#1296): an accepted referral with no bed pulled is pulled on the Alerts screen.
  // REG-133: the link opens that person's Pull the bed form there, not the page alone.
  const pullReferralId = acceptedPullReferralId(item.id);
  if (pullReferralId !== undefined) {
    const href = item.href ?? "/bedchart/alerts";
    return {
      kind: "link",
      // REG-272: a link to the ward's board says so; only the form is called Pull the bed.
      label: href === "/bedchart/alerts" ? "Pull the bed" : "Open ward to pull",
      href: href === "/bedchart/alerts" ? acceptedPullFormHref(pullReferralId) : href,
    };
  }
  switch (alertKindOf(item.id)) {
    case "awol":
      return { kind: "link", label: "Patient page", href: item.href ?? patientHref };
    case "legal":
      return { kind: "link", label: "Open forms", href: "/bedchart/legal-forms" };
    case "declines":
      // A14-13 (Audit 14): this used to link to Home, so pressed on Home the panel closed and nothing
      // else happened. It opens that person's Patient page with its Ask wards list open instead.
      return {
        kind: "link",
        label: "Find a bed",
        href: item.movementId ? askWardsHref(item.movementId) : "/bedchart/movements",
      };
    case "unsuitable":
      return { kind: "link", label: "Review", href: patientHref };
    case "hold":
      return { kind: "release", label: "Release pulled bed" };
    case "transport":
      // D-221: a diverted journey has nothing to chase; its pulled bed is released on the journey.
      if (item.id.startsWith(INBOX_CATEGORIES.transport_diverted.idPrefix))
        return { kind: "link", label: "Open movement", href: ownMovementHref };
      return { kind: "link", label: "Chase transport", href: ownMovementHref };
    case "planned":
      // Wards cannot open Capacity. Open the booking ward's own supported list without putting
      // the booking or patient identity in the address.
      return {
        kind: "link",
        label: "Open bookings",
        href: item.plannedAdmission?.unitId
          ? `${unitHref(item.plannedAdmission.unitId)}?bookings=1`
          : (item.href ?? "/bedchart/capacity"),
        ...(item.plannedAdmission?.unitId ? { bookingsUnitId: item.plannedAdmission.unitId } : {}),
      };
    case "duplicate":
      return { kind: "link", label: "Open oldest request", href: item.href ?? "/bedchart/referrals" };
    case "heldbed":
      // The referral that holds the bed, where Release held bed is.
      return { kind: "link", label: "Release held bed", href: item.href ?? "/bedchart/referrals" };
    case "reminder":
      if (item.id.startsWith(INBOX_CATEGORIES.home_return_review.idPrefix))
        return { kind: "link", label: "Open return plan", href: item.href ?? "/bedchart/out-of-area" };
      // R-HOME-10: the referral to chase, or the Leave board where the bed is opened.
      return item.id.startsWith(INBOX_CATEGORIES.leave_bed_reminder.idPrefix)
        ? { kind: "link", label: "Open leave", href: item.href ?? "/bedchart/leave" }
        : {
            kind: "link",
            label: item.title === COORDINATOR_TO_PLACE ? "Open referral" : "Chase the ward",
            href: item.href ?? "/bedchart/referrals",
          };
    case "agreed":
      // K9: the journey, where Pull the bed is, as Home's Flow card opens it. D-670: its panel opens.
      return {
        kind: "link",
        label: "Pull the bed",
        href: item.movementId ? pullBedHref(item.movementId) : ownMovementHref,
      };
    case "pullnow":
      // Audit M2: the journey, where the Pull now and its answers are, to chase the ward.
      return { kind: "link", label: "Chase the ward", href: ownMovementHref };
    case "notify":
      // A discharge row opens its stay on the discharges board, as the Tasks drawer does.
      // REG-186: an arrival is recorded in Legal forms, "Tell people". The Patient page has no checklist
      // once the person has arrived.
      return item.admissionId !== undefined
        ? { kind: "link", label: "Record notifications", href: dischargeHref(item.admissionId) }
        : { kind: "link", label: "Record notifications", href: TELL_PEOPLE_HREF };
    default:
      if (item.id.includes("referral-decision")) {
        return { kind: "link", label: "Open referral", href: "/bedchart/referrals" };
      }
      if (item.id.includes("transport-booked")) {
        return { kind: "link", label: "Book transport", href: ownMovementHref };
      }
      return { kind: "link", label: "Patient page", href: patientHref };
  }
}

/**
 * REG-308: the row's one action as this desk may use it. A transport officer's one page is its jobs.
 * Releasing or pulling a bed stays with the coordinator and the ward holding it (`EVENT_ROLE`); any
 * other desk gets the Patient page, never a button it may not use.
 */
export function deskActionFor(
  item: InboxItem,
  subject: AlertSubject,
  access: WardAccess,
  movement: Movement | undefined,
): AlertAction {
  if (access.role === "officer") return officerAlertAction(item);
  const action = alertActionFor(item, subject);
  const event =
    action.kind === "release" ? "RELEASE_PULL" : action.label === "Pull the bed" ? "PULL_PATIENT" : undefined;
  if (!event) return action;
  const ownBed =
    access.role !== "ward" ||
    (access.scope.kind === "ward" && access.scope.unitIds.includes(movement?.acceptedUnitId ?? ""));
  if (access.role !== "admin" && canDispatch(access.role, event) && ownBed) return action;
  return { kind: "link", label: "Patient page", href: subject.patientHref ?? "/bedchart/movements" };
}

/**
 * F46: one line for a notice sent to several desks: the same words about the same move or referral
 * at the same minute.
 */
export function groupNotices(notices: readonly Notice[]): Notice[][] {
  const groups = new Map<string, Notice[]>();
  for (const notice of notices) {
    const { movementId, referralId } = notice.about;
    const key = JSON.stringify([notice.raisedAt, movementId, referralId, notice.sentence]);
    groups.set(key, [...(groups.get(key) ?? []), notice]);
  }
  return [...groups.values()];
}

/**
 * A duration in whole minutes: `5 min`, `52 min`, `6 h 50 min`, `1 d 3 h`. The engine clock has no seconds.
 * Item 47 (30 Nov 2026 rulings): one duration format, "10 h 56 min", from `splitDuration`.
 */
export function minutesText(minutes: number): string {
  return splitDuration(Math.max(0, Math.round(minutes)));
}

/** The whole overdue duration the engine wrote into a row's detail, such as `1d 3h overdue`. */
export function extractOverdue(detail: string): string | null {
  const match = detail.match(/(\d+\s*d(?:\s*\d+\s*h)?\s*overdue|\d+\s*(?:h|min|m)(?:\s*\d+\s*(?:min|m))?\s*overdue)/i);
  return match ? match[1] : null;
}

/** R2-10-09: the row's own words for the place `byOldest` gives an alert with no recorded start. */
export const NO_TIME_LISTED_LAST = "No time recorded, listed last";

/** Queue order inside a group: oldest first, rows without a recorded start last. */
export function byOldest(a: { at?: Instant }, b: { at?: Instant }): number {
  return (a.at ?? Number.POSITIVE_INFINITY) - (b.at ?? Number.POSITIVE_INFINITY);
}

/**
 * Item 4 (usability, 24 Oct 2026): one line under the desktop Now list saying why it is in its
 * order. Every group sorts by `byOldest`. By urgency shows Act now, then Waiting. Lanes put the
 * running targets after the waiting rows. By owner puts you first, then the other owners A to Z,
 * with snoozed rows after the active ones.
 */
export function alertsOrderLine(view: "urgency" | "owner"): string {
  if (view === "owner") return "You first, then A to Z by owner. Oldest first in each, snoozed last.";
  return "Act now first, then waiting. Oldest first in each.";
}
