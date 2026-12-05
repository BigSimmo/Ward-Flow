import { describe, expect, it } from "vitest";
import {
  weeklyReportReminderDue,
  weeklyReportRoleHears,
  weeklyReportWindowOpen,
} from "@/components/ward-management/alerts/weekly-report-reminder";
import { perthMidnight } from "@/components/ward-management/ward-clock";

// Monday 7 Dec 2026 is a Monday in Perth. An instant is minutes from day zero's Perth midnight.
const MONDAY = perthMidnight(2026, 11, 7);
const at = (days: number, hour: number, minute = 0) => days * 1440 + hour * 60 + minute;

describe("weekly report reminder window", () => {
  it("opens at 08:00 Perth on a Monday and stays to midnight", () => {
    expect(weeklyReportWindowOpen(at(0, 7, 59), MONDAY)).toBe(false);
    expect(weeklyReportWindowOpen(at(0, 8), MONDAY)).toBe(true);
    expect(weeklyReportWindowOpen(at(0, 23, 59), MONDAY)).toBe(true);
    expect(weeklyReportWindowOpen(at(1, 0), MONDAY)).toBe(false);
  });
  it("is closed every other day, and opens again the next Monday", () => {
    for (let day = 1; day <= 6; day++) expect(weeklyReportWindowOpen(at(day, 9), MONDAY)).toBe(false);
    expect(weeklyReportWindowOpen(at(7, 8), MONDAY)).toBe(true);
    expect(weeklyReportWindowOpen(at(-1, 9), MONDAY)).toBe(false);
  });
  it("counts the day from day zero, so a session opened on another weekday still finds Monday", () => {
    const sunday = perthMidnight(2026, 11, 6);
    expect(weeklyReportWindowOpen(at(1, 8), sunday)).toBe(true);
    expect(weeklyReportWindowOpen(at(0, 8), sunday)).toBe(false);
  });
});

describe("weekly report reminder roles", () => {
  it("is for executives and coordinators only (admin cannot open the report)", () => {
    for (const role of ["executive", "coordinator"] as const) expect(weeklyReportRoleHears(role)).toBe(true);
    for (const role of ["ward", "ed", "officer", "admin", "community", "bed_manager"] as const)
      expect(weeklyReportRoleHears(role)).toBe(false);
  });
  it("needs both the role and the window", () => {
    expect(weeklyReportReminderDue("executive", at(0, 8), MONDAY)).toBe(true);
    expect(weeklyReportReminderDue("coordinator", at(0, 8), MONDAY)).toBe(true);
    expect(weeklyReportReminderDue("ward", at(0, 8), MONDAY)).toBe(false);
    expect(weeklyReportReminderDue("executive", at(2, 8), MONDAY)).toBe(false);
  });
});
