/**
 * WHO OWNS EACH ALERT (clinical sitting 26 Dec 2026, Q17 and Q18). One owner for each kind of alert:
 * the desk that can take the next step. The bell, the Yours filter, Alerts, Home, the open-tab
 * notifier, the icon badge and the phone push (`backend/ward-flow/engine.ts`) all read this table.
 *
 * The coordinator still sees every alert. An alert whose owner cannot be found from the record
 * belongs to the coordinator, so no alert is ever without an owner.
 */
import type { Instant } from "@/components/ward-management/ward-clock";
import type { InboxItem } from "@/components/ward-management/ward-derivations";
import type { WardChromeRole } from "@/components/ward-management/ward-chrome-role";
import type { WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { INBOX_CATEGORIES, wardReminderUnitId } from "@/components/ward-management/ward-inbox-reducer";
import { currentInboxOwner } from "@/components/ward-management/ward-inbox-snooze";
import type { Movement } from "@/components/ward-management/ward-model";
import { SILENT_WARD_SECOND_REMINDER_MINUTES } from "@/components/ward-management/ward-operational-defaults";
import type { WardAccess } from "@/components/ward-management/ward-role-access";
import { edById, edShortName } from "@/components/ward-management/ward-sites";
import { silentWardReminderWait } from "@/components/ward-management/ward-timed-reminders";
import { awaitingWardAnswer } from "@/components/ward-management/ward-waitlist";
import { referralNoReplyWaits } from "@/components/ward-management/referrals/referral-no-reply";

export type AlertKindKey = keyof typeof INBOX_CATEGORIES | "accepted_pull";

/** The desk an alert belongs to. Place ids narrow it to one desk; without them it is the role's. */
export type AlertDesk = {
  role: Extract<WardChromeRole, "coordinator" | "ward" | "ed" | "community" | "officer">;
  unitIds?: readonly string[];
  edId?: string;
  teamName?: string;
};

type AlertOwnerRule =
  | "coordinator"
  /** The ward asked, until 4 hours have passed. Then the coordinator. */
  | "asked_ward"
  /** The ED, ward or community team sending the person. */
  | "sender"
  | "transport"
  /** Where the person is now: the ward once admitted, else the sender, who keeps it while they travel. */
  | "where_person_is"
  /** The nurse in charge of the ward the row is about. */
  | "ward"
  /** The owner the bed meeting named. */
  | "as_agreed";

/** The table Josh approved on 26 Dec 2026 (Q18). A kind left out does not compile. */
export const ALERT_OWNER_RULES: Record<AlertKindKey, AlertOwnerRule> = {
  no_ward_asked: "coordinator",
  no_eligible_bed: "coordinator",
  destinations_declined: "coordinator",
  destination_unlawful: "coordinator",
  accepted_ward_closed: "coordinator",
  duplicate_bed_request: "coordinator",
  bed_held_elsewhere: "coordinator",
  bed_agreed_pull: "coordinator",
  accepted_pull: "coordinator",
  target_transfer_acceptance: "coordinator",
  target_pending_transfer_acceptance: "coordinator",
  bed_pull_expired: "coordinator",
  no_order_bed_held: "coordinator",
  transport_diverted: "coordinator",
  pull_now_overdue: "coordinator",
  daily_check: "coordinator",
  home_return_review: "coordinator",
  target_referral_decision: "asked_ward",
  target_pending_referral_decision: "asked_ward",
  silent_ward_reminder: "asked_ward",
  no_crew_accepted: "sender",
  target_transport_booked: "sender",
  target_pending_transport_booked: "sender",
  transport_awaiting_departure: "transport",
  no_arrival_time: "transport",
  transport_booking_estimate_passed: "transport",
  arrival_late: "transport",
  legal_timing_breached: "where_person_is",
  form_ending_soon: "where_person_is",
  form_ending_now: "where_person_is",
  earlier_form_ending_soon: "where_person_is",
  earlier_form_ending_now: "where_person_is",
  earlier_form_end_passed: "where_person_is",
  absent_without_leave: "ward",
  leave_return_passed: "ward",
  leave_bed_reminder: "ward",
  planned_arrival_overdue: "ward",
  support_notification_arrival: "ward",
  support_notification_discharge: "ward",
  // REG-31, BL-31 and PJ-13 (26 Dec 2026).
  morning_numbers_late: "ward",
  discharge_date_prompt: "ward",
  arrived_not_checked_in: "ward",
  bed_meeting_action: "as_agreed",
};

/** The id stem of an accepted-referral row (`acceptedPullTaskRows`), which is never an inbox category. */
export const ACCEPTED_PULL_ROW_PREFIX = "accepted-pull-";

/** The kind a row id names (longest matching prefix), or undefined for an id no table row claims. */
export function alertKindKeyOf(id: string): AlertKindKey | undefined {
  if (id.startsWith(ACCEPTED_PULL_ROW_PREFIX)) return "accepted_pull";
  const match = (Object.entries(INBOX_CATEGORIES) as [keyof typeof INBOX_CATEGORIES, { idPrefix: string }][])
    .filter(([, category]) => id.startsWith(category.idPrefix))
    .sort(([, a], [, b]) => b.idPrefix.length - a.idPrefix.length)[0];
  return match?.[0];
}

export const COORDINATOR_OWNER_WORDS = "Bed coordinator";
const COORDINATOR: Owner = { desk: { role: "coordinator" }, words: COORDINATOR_OWNER_WORDS };
const TRANSPORT: Owner = { desk: { role: "officer" }, words: "Transport officer" };

type Owner = { desk: AlertDesk; words: string };

/** The records the owner is read from. Any left out simply leaves the row with the coordinator. */
export type AlertOwnerSource = Pick<WardFlowState, "movements" | "units" | "configuration"> & {
  admissions?: readonly WardFlowState["admissions"][number][];
  referrals?: readonly WardFlowState["referrals"][number][];
  leaveBeds?: readonly WardFlowState["leaveBeds"][number][];
  /** Q26: the board's day zero, for a community team's open hours. */
  dayZero?: Date;
};

function wardOwner(source: AlertOwnerSource, unitIds: readonly string[]): Owner {
  if (unitIds.length === 0) return COORDINATOR;
  const names = unitIds.map((id) => source.units.find((unit) => unit.id === id)?.name ?? "Ward");
  return {
    desk: { role: "ward", unitIds },
    words: names.length > 2 ? `${names.length} wards asked` : names.join(" and "),
  };
}

/** The desk sending the person. A person moving from a ward bed is the ward's, not an ED's. */
function senderOwner(source: AlertOwnerSource, movement: Movement | undefined): Owner {
  if (!movement) return COORDINATOR;
  const stayId = movement.sourceAdmissionId ?? movement.referralSourceAdmissionId;
  const stay = stayId === undefined ? undefined : source.admissions?.find((admission) => admission.id === stayId);
  if (stay?.unitId) return wardOwner(source, [stay.unitId]);
  if (movement.originEdId !== undefined) {
    const edId = movement.originEdId;
    return { desk: { role: "ed", edId }, words: edShortName(edById(edId) ?? { id: edId }) || "Sending ED" };
  }
  const teamName = movement.originCommunity?.teamName;
  return teamName ? { desk: { role: "community", teamName }, words: teamName } : COORDINATOR;
}

/** The ward holding this person's bed now, when they are already admitted. */
function admittedWard(source: AlertOwnerSource, movement: Movement): string | undefined {
  if (!movement.closure && movement.stage !== "arrived") return undefined;
  const stay = (source.admissions ?? []).find(
    (admission) =>
      admission.state !== "departed" && (admission.id === movement.admissionId || admission.movementId === movement.id),
  );
  return stay?.unitId ?? movement.acceptedUnitId;
}

function wardOfRow(source: AlertOwnerSource, item: InboxItem, rest: string): string | undefined {
  if (item.plannedAdmission) return item.plannedAdmission.unitId;
  const wardId = wardReminderUnitId(item.id);
  if (wardId !== undefined) return source.units.find((unit) => unit.id === wardId)?.id;
  const leaveBed = source.leaveBeds?.find((bed) => bed.id === rest || bed.admissionId === rest);
  const stay = source.admissions?.find((admission) => admission.id === (item.admissionId ?? rest));
  const movement = source.movements.find((candidate) => candidate.id === item.movementId);
  return leaveBed?.unitId ?? stay?.unitId ?? movement?.acceptedUnitId;
}

/** The wards that still owe an answer, while it is still theirs to give (under 4 hours). */
function askedWards(source: AlertOwnerSource, item: InboxItem, rest: string, now: Instant): Owner {
  const movement = source.movements.find((candidate) => candidate.id === item.movementId);
  if (movement) {
    const askedAt = movement.referralDecisionOpenedAt ?? movement.referredAt;
    if (askedAt === undefined || now - askedAt >= SILENT_WARD_SECOND_REMINDER_MINUTES) return COORDINATOR;
    return wardOwner(
      source,
      movement.referredUnitIds.filter((unitId) => awaitingWardAnswer(movement, unitId)),
    );
  }
  const referral = source.referrals?.find((candidate) => candidate.id === rest);
  const longest = referral && silentWardReminderWait(referral, now, source.configuration, source.units, source.dayZero);
  if (!referral || !longest || longest.waitedMinutes >= SILENT_WARD_SECOND_REMINDER_MINUTES) return COORDINATOR;
  const late = referralNoReplyWaits(referral, now, source.configuration, source.units, source.dayZero).filter(
    (wait) => wait.pastLimit,
  );
  return wardOwner(
    source,
    late.flatMap((wait) => (wait.unitId === undefined ? [] : [wait.unitId])),
  );
}

export function alertOwnerOf(source: AlertOwnerSource, item: InboxItem, now: Instant): Owner {
  const key = alertKindKeyOf(item.id);
  if (key === undefined) return COORDINATOR;
  const rest = key === "accepted_pull" ? "" : item.id.slice(INBOX_CATEGORIES[key].idPrefix.length);
  const movement = source.movements.find((candidate) => candidate.id === item.movementId);
  switch (ALERT_OWNER_RULES[key]) {
    case "coordinator":
      return COORDINATOR;
    case "transport":
      return TRANSPORT;
    case "sender":
      return senderOwner(source, movement);
    case "asked_ward":
      return askedWards(source, item, rest, now);
    case "where_person_is": {
      const unitId = movement && admittedWard(source, movement);
      return unitId ? wardOwner(source, [unitId]) : senderOwner(source, movement);
    }
    case "ward": {
      const unitId = wardOfRow(source, item, rest);
      return unitId ? wardOwner(source, [unitId]) : COORDINATOR;
    }
    case "as_agreed":
      return item.ownerDesk ? { desk: item.ownerDesk, words: item.owner } : COORDINATOR;
  }
}

/** Every row with its owner from the table: the desk it belongs to and the words that name it. */
export function withAlertOwners(source: AlertOwnerSource, items: readonly InboxItem[], now: Instant): InboxItem[] {
  return items.map((item) => {
    const { desk, words } = alertOwnerOf(source, item, now);
    return { ...item, owner: words, ownerDesk: desk };
  });
}

/** Team names are written with and without "community team", in either case. */
const teamKey = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, " ")
    .trim()
    .replace(/ community team$/u, "");

/**
 * Whether this desk owns the alert (Q17). A row with no owner on it is the coordinator's. This never
 * decides who may see a row: a desk still lists every alert in its area, and the coordinator lists all.
 */
export function alertOwnedBy(item: Pick<InboxItem, "ownerDesk">, access: WardAccess): boolean {
  const desk = item.ownerDesk ?? COORDINATOR.desk;
  if (desk.role !== access.role) return false;
  const { scope } = access;
  if (scope.kind === "ward" && desk.unitIds) return desk.unitIds.some((unitId) => scope.unitIds.includes(unitId));
  if (scope.kind === "ed" && desk.edId) return desk.edId === scope.edId;
  if (scope.kind === "team" && desk.teamName) return teamKey(desk.teamName) === teamKey(scope.teamName);
  return true;
}

/** The desks the table can name. Any other desk reads alerts and owns none. */
export function deskOwnsAlerts(role: WardAccess["role"] | WardChromeRole): boolean {
  return role === "coordinator" || role === "ward" || role === "ed" || role === "community" || role === "officer";
}

/** The desks whose bell is their own alerts: all but the executive and access admin, who have no Alerts page. */
export function deskHasAlertsBell(role: WardChromeRole): boolean {
  return role === "bed_manager" || deskOwnsAlerts(role);
}

/**
 * Whether the bell, Yours and the open-tab notices count this row for the desk: the rows it owns, and
 * for the coordinator the ones it has taken as well.
 */
export function deskCountsAlert(
  item: Pick<InboxItem, "id" | "owner" | "ownerDesk" | "since">,
  access: WardAccess,
  ownership: Partial<WardFlowState["inboxOwnership"]> = {},
): boolean {
  if (alertOwnedBy(item, access)) return true;
  if (access.role !== "coordinator") return false;
  return currentInboxOwner(ownership[item.id], item.since)?.by === COORDINATOR_OWNER_WORDS;
}

/**
 * D-562 item 5 (Josh, 31 Dec 2026): the bed problems a site bed manager's bell counts. The bed manager
 * owns no alert, so this is view only: it never adds a phone or open-tab alert (R2-7-13).
 */
const BED_PROBLEM_KINDS: ReadonlySet<AlertKindKey> = new Set([
  "bed_pull_expired",
  "accepted_ward_closed",
  "transport_diverted",
  "leave_bed_reminder",
]);

/** Whether a site bed manager's bell counts this row: a bed problem at their own hospital (D-562 item 5). */
export function bedManagerCountsAlert(source: AlertOwnerSource, item: InboxItem, access: WardAccess): boolean {
  const { scope } = access;
  if (access.role !== "bed_manager" || scope.kind !== "site") return false;
  const key = alertKindKeyOf(item.id);
  if (key === undefined || key === "accepted_pull" || !BED_PROBLEM_KINDS.has(key)) return false;
  const unitId = wardOfRow(source, item, item.id.slice(INBOX_CATEGORIES[key].idPrefix.length));
  return source.units.find((unit) => unit.id === unitId)?.siteCode === scope.siteCode;
}

/**
 * A person's search for a bed reads who has been asked. A ward or bed manager desk is not shown the
 * other wards asked (FD-23), so its copy cannot say "No ward asked yet" and the row is left out there.
 */
export function deskCanReadRow(item: Pick<InboxItem, "id">, role: WardAccess["role"]): boolean {
  const key = alertKindKeyOf(item.id);
  // D-210 item 8: a held bed row names where else the person is, so it stays with the coordinator.
  if (key === "bed_held_elsewhere") return role === "coordinator";
  return key !== "no_ward_asked" || role === "coordinator" || role === "ed";
}

/**
 * The id a phone or open tab remembers an alert by. An unanswered request passes from the ward to the
 * coordinator at 4 hours, so it counts as new for the coordinator then.
 */
export function alertPushId(item: Pick<InboxItem, "id" | "ownerDesk">): string {
  const key = alertKindKeyOf(item.id);
  const passedOn =
    key !== undefined && ALERT_OWNER_RULES[key] === "asked_ward" && item.ownerDesk?.role === "coordinator";
  return passedOn ? `${item.id}@coordinator` : item.id;
}

/**
 * Kinds that never send a phone or open-tab alert, whatever the desk chose (Q16 and Q19): the amber rows
 * for a stuck person, the late morning numbers and every ward declined (D-562 item 3). An accepted bed is
 * neutral, so it is never pushed either.
 */
const NEVER_PUSHED: ReadonlySet<AlertKindKey> = new Set([
  "no_ward_asked",
  "no_crew_accepted",
  "no_arrival_time",
  // BL-31: the discharge date prompt is only ever a prompt.
  "discharge_date_prompt",
  // REG-31: the late morning numbers row is a bell row only.
  "morning_numbers_late",
  // D-562 item 3: every ward declined is amber, with no phone alert (D-549).
  "destinations_declined",
]);

export function alertMayPush(item: Pick<InboxItem, "id" | "tone">): boolean {
  const key = alertKindKeyOf(item.id);
  return item.tone !== "neutral" && !(key !== undefined && NEVER_PUSHED.has(key));
}
