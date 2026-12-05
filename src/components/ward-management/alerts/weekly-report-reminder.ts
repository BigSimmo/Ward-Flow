import { calendarDateOf, perthCalendarDay, perthMidnight, type Instant } from "../ward-clock";
import { WEEKLY_REPORT_HREF } from "../reports/report-routes";
import type { WardAccessRole } from "../ward-role-access";

/**
 * The weekly report reminder (D-363, Josh 5 Dec 2026: in-app only). Each
 * Monday from 08:00 Perth, coordinators see "This week's report is ready" in Alerts and executives
 * see it at the top of Statistics (they have no Alerts screen), linking to the weekly report. It is worked out from the clock alone: no server job, no email and
 * no push. It shows from Monday 08:00 until the end of Monday, in the app's zone (`WARD_TIME_ZONE`).
 */
export const WEEKLY_REPORT_READY_TITLE = "This week's report is ready";
export { WEEKLY_REPORT_HREF };

const MONDAY = 1;
const MINUTES_PER_HOUR = 60;
const READY_FROM_HOUR = 8;
const READY_FROM_MINUTE = READY_FROM_HOUR * MINUTES_PER_HOUR;
const MS_PER_MINUTE = 60_000;

/** Executives and coordinators. Admin is left out: it cannot open the report. Nobody else is told. */
const WEEKLY_REPORT_ROLES: readonly WardAccessRole[] = ["executive", "coordinator"];

export const weeklyReportRoleHears = (role: WardAccessRole): boolean => WEEKLY_REPORT_ROLES.includes(role);

/** True from 08:00 to midnight on a Monday, Perth time, for the day the instant falls on. */
export function weeklyReportWindowOpen(now: Instant, dayZero: Date): boolean {
  const moment = calendarDateOf(now, dayZero);
  const perth = perthCalendarDay(moment);
  // Minutes since the Perth midnight of that real day, so a world whose day zero is not a Perth
  // midnight still opens the window at 08:00 Perth.
  const perthMinute =
    (moment.getTime() - perthMidnight(perth.year, perth.monthIndex, perth.day).getTime()) / MS_PER_MINUTE;
  return perth.weekday === MONDAY && perthMinute >= READY_FROM_MINUTE;
}

/** Whether this desk's Alerts shows the weekly report reminder at this moment. */
export function weeklyReportReminderDue(role: WardAccessRole, now: Instant, dayZero: Date | string): boolean {
  return weeklyReportRoleHears(role) && weeklyReportWindowOpen(now, new Date(dayZero));
}
