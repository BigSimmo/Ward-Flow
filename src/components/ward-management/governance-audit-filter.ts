import { calendarDateOf, perthIsoDay, type Instant } from "./ward-clock";
import type { AuditEvent } from "./ward-audit";
import { deskRoleLabel } from "./settings/workstation-desks";
import { shortDeskLabel } from "./governance-access-review";

/**
 * D-331 (Josh, 2 Dec 2026): the audit event list also filters by day and by who (the desk), and its
 * filtered rows can be exported. "Who" is the desk or role the event records, the same word the By
 * column shows; the list never records or invents a person's name.
 */

/** The By column's word for an event: the desk that opened or covered, else the recorded role. */
export function auditEventByLabel(event: AuditEvent): string {
  const giver = event.action === "BREAK_GLASS" || event.action === "ACCESS_COVER" ? event.details : null;
  if (giver?.desk) return shortDeskLabel(giver.desk);
  if (!event.actor.role) return "Role unavailable";
  const label = deskRoleLabel(event.actor.role);
  return label === "Bed coordinator" ? "Coordinator" : label;
}

/** The Perth day (YYYY-MM-DD) an event happened on, or null when its time is not recorded. */
export function auditEventDay(event: AuditEvent, dayZero: Date | undefined): string | null {
  if (event.at === null || !dayZero) return null;
  return perthIsoDay(calendarDateOf(event.at, dayZero));
}

/** Whether an event falls inside the From and To days (both inclusive, "" for open). */
export function auditEventInRange(event: AuditEvent, from: string, to: string, dayZero: Date | undefined): boolean {
  if (!from && !to) return true;
  const day = auditEventDay(event, dayZero);
  if (day === null) return false;
  return (!from || day >= from) && (!to || day <= to);
}

export const AUDIT_EXPORT_HEADER = ["When", "What", "Category", "By", "Outcome", "Review"] as const;

/**
 * Header and one row per event, using only the words the list already shows: fixed labels, never a
 * name, a patient number or typed text.
 */
export function auditExportLines(
  events: readonly AuditEvent[],
  ctx: {
    when: (at: Instant | null) => string;
    what: (event: AuditEvent) => string;
    category: (event: AuditEvent) => string;
    outcome: (event: AuditEvent) => string;
    review: (event: AuditEvent) => string;
  },
): string[][] {
  return [
    [...AUDIT_EXPORT_HEADER],
    ...events.map((event) => [
      ctx.when(event.at),
      ctx.what(event),
      ctx.category(event),
      auditEventByLabel(event),
      ctx.outcome(event),
      ctx.review(event),
    ]),
  ];
}
