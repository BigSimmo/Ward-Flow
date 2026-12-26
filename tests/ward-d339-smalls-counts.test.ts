import { describe, expect, it } from "vitest";

import { sinceYesterday } from "@/components/ward-management/bed-meeting/bed-meeting-since-yesterday";
import { dischargeGoalCounts, dischargeGoalText } from "@/components/ward-management/discharges/discharge-goal-counts";
import { drawerFootStatus } from "@/components/ward-management/referrals/referral-drawer-foot-status";

const DAY = 1440;
const NOW = 5 * DAY + 14 * 60; // 14:00 on day 5

describe("D-339 smalls: counts from recorded times only", () => {
  it("counts arrivals and discharges in the last 24 hours and ignores missing or future times", () => {
    const counts = sinceYesterday(
      [
        { arrivedAt: NOW - 60, leftAt: null },
        { arrivedAt: NOW - DAY - 1, leftAt: NOW - 5 },
        { arrivedAt: null, leftAt: NOW + 10 },
        { arrivedAt: Number.NaN, leftAt: NOW - DAY + 1 },
      ],
      NOW,
    );
    expect(counts).toEqual({ arrived: 1, left: 2 });
  });

  it("counts left by 11:00 today and dates met", () => {
    const counts = dischargeGoalCounts(
      [
        { leftAt: 5 * DAY + 10 * 60 + 59, expectedDischargeAt: 5 * DAY + 12 * 60 }, // by 11:00, met
        { leftAt: 5 * DAY + 11 * 60, expectedDischargeAt: 5 * DAY + 10 * 60 }, // later the same day, still met
        { leftAt: 5 * DAY + 9 * 60, expectedDischargeAt: 4 * DAY + 20 * 60 }, // a day after the date, missed
        { leftAt: 5 * DAY + 13 * 60, expectedDischargeAt: null }, // after 11:00, no date
        { leftAt: 4 * DAY + 9 * 60, expectedDischargeAt: 4 * DAY + 9 * 60 }, // yesterday, met
        { leftAt: null, expectedDischargeAt: 5 * DAY }, // still in
      ],
      NOW,
    );
    expect(counts).toEqual({ leftToday: 4, leftByEleven: 3, datesConsidered: 4, datesMet: 3 });
    expect(dischargeGoalText(counts)).toEqual({
      today: "Left by 11:00 am today: 3 of 4",
      dates: "Dates met: 3 of 4",
    });
    // N-37 (D-254): the same line on paper reads the 24-hour clock.
    expect(dischargeGoalText(counts, () => "11:00").today).toBe("Left by 11:00 today: 3 of 4");
    expect(dischargeGoalText(dischargeGoalCounts([], NOW))).toEqual({
      today: "Left today: none yet",
      dates: "Dates met: no discharge with a date yet",
    });
  });

  // N-19 (D-338 item 3): "left today" does not empty at midnight, in the middle of a night shift.
  it("still counts the day's discharges at 2 am, and never a 1 am departure as left by 11", () => {
    const counts = dischargeGoalCounts(
      [
        { leftAt: 5 * DAY + 10 * 60, expectedDischargeAt: null },
        { leftAt: 6 * DAY + 60, expectedDischargeAt: null },
        { leftAt: 5 * DAY + 6 * 60, expectedDischargeAt: null }, // before 7:00 am: the day before
      ],
      6 * DAY + 2 * 60,
    );
    expect(counts).toMatchObject({ leftToday: 2, leftByEleven: 1 });
  });

  it("the referral footer says Not saved yet only while something is typed", () => {
    const base = {
      view: "new" as const,
      inboxWard: undefined,
      inboxWardCount: 0,
      sentReferralId: null,
      sentAt: null,
      now: NOW,
      recipientLabels: ["Test ward"],
      submissionAwaitingRecord: false,
      flowError: null,
      confirmationOpen: false,
      contactNeeded: 0,
      itemsLeft: 3,
      itemsTotal: 9,
      warningCount: 0,
    };
    expect(drawerFootStatus(base).first).toBe("");
    expect(drawerFootStatus({ ...base, dirty: true }).first).toBe("Not saved yet");
    expect(drawerFootStatus({ ...base, itemsLeft: 0, dirty: true }).first).toBe("All items in · Not saved yet");
  });
});
