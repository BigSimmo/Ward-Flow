import { calendarDateOf, minuteOfDay, perthCalendarDay, type Instant } from "../ward-clock";
import type { WardAccessRole } from "../ward-role-access";

/**
 * The weekly report reminder (leftovers, 5 Dec 2026; provisional until Josh picks on his card). Each
 * Monday from 08:00 Perth, executives and coordinators see "This week's report is ready" in Alerts,
 * linking to the weekly report. It is worked out from the clock alone: no server job, no email and
 * no push. It shows from Monday 08:00 until the end of Monday, in the app's zone (`WARD_TIME_ZONE`).
 */
export const WEEKLY_REPORT_READY_TITLE = "This week's report is ready";
export const WEEKLY_REPORT_HREF = "/bedchart/statistics/weekly";

const MONDAY = 1;
const MINUTES_PER_HOUR = 60;
const READY_FROM_HOUR = 8;
const READY_FROM_MINUTE = READY_FROM_HOUR * MINUTES_PER_HOUR;

/** Executives (and the admin desk, which reads as one) and coordinators. Nobody else is told. */
const WEEKLY_REPORT_ROLES: readonly WardAccessRole[] = ["executive", "admin", "coordinator"];

export const weeklyReportRoleHears = (role: WardAccessRole): boolean => WEEKLY_REPORT_ROLES.includes(role);

/** True from 08:00 to midnight on a Monday, Perth time, for the day the instant falls on. */
export function weeklyReportWindowOpen(now: Instant, dayZero: Date): boolean {
  const moment = calendarDateOf(now, dayZero);
  return perthCalendarDay(moment).weekday === MONDAY && minuteOfDay(now) >= READY_FROM_MINUTE;
}

/** Whether this desk's Alerts shows the weekly report reminder at this moment. */
export function weeklyReportReminderDue(role: WardAccessRole, now: Instant, dayZero: Date | string): boolean {
  return weeklyReportRoleHears(role) && weeklyReportWindowOpen(now, new Date(dayZero));
}
