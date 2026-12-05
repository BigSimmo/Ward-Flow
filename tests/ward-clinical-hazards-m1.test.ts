import { describe, expect, it } from "vitest";

import { firstPulledLine, pullHoldStatusLine } from "@/components/ward-management/ward-bed-hold";
import { inboxItemSnoozeCapsAtShiftEnd } from "@/components/ward-management/ward-inbox-reducer";
import { shiftEndAfter, snoozeAllowed } from "@/components/ward-management/ward-inbox-snooze";
import { legalChangedSinceBooking, legalChangedSincePull } from "@/components/ward-management/ward-stay-legal";

const NOW = 1_000_000;
const change = {
  at: NOW - 30,
  from: "Voluntary",
  to: "Involuntary inpatient",
  by: "x",
  reason: "recorded_by_treating_team",
};

describe("Clinical hazards (5 Dec 2026)", () => {
  it("H-06: an extended pull names when it was first pulled, or says it is not recorded", () => {
    const extended = { pullExtensions: [{ at: NOW - 10, by: "ward" as const, minutes: 60 }] };
    expect(firstPulledLine({ ...extended, stageChanges: [{ at: NOW - 200, to: "pulled" }] }, NOW)).toMatch(
      /^first pulled at /,
    );
    expect(firstPulledLine(extended, NOW)).toBe("first pull time not recorded");
    expect(
      firstPulledLine({ pullExtensions: undefined, stageChanges: [{ at: 1, to: "pulled" }] }, NOW),
    ).toBeUndefined();
    expect(
      pullHoldStatusLine(
        { stage: "pulled", pullExpiresAt: NOW + 60, ...extended, stageChanges: [{ at: NOW - 200, to: "pulled" }] },
        NOW,
      ),
    ).toMatch(/extended\s·\sfirst pulled at /);
  });

  it("H-30: a status change after the booking or the pull is flagged; one before is not", () => {
    const open = { transport: { bookedAt: NOW - 100 }, closure: undefined } as never;
    expect(legalChangedSinceBooking({ ...(open as object), statusChanges: [change] } as never)).toBe(true);
    expect(
      legalChangedSinceBooking({ ...(open as object), statusChanges: [{ ...change, at: NOW - 300 }] } as never),
    ).toBe(false);
    expect(legalChangedSinceBooking({ statusChanges: [change], transport: undefined } as never)).toBe(false);
    const pulled = { stage: "pulled", stageChanges: [{ at: NOW - 100, to: "pulled" }] };
    expect(legalChangedSincePull({ ...pulled, statusChanges: [change] } as never)).toBe(true);
    expect(legalChangedSincePull({ ...pulled, statusChanges: [{ ...change, at: NOW - 500 }] } as never)).toBe(false);
  });

  it("H-36: silent-ward and leave-bed reminders snooze to the end of the shift at most", () => {
    expect(inboxItemSnoozeCapsAtShiftEnd("silent-ward-reminder-WF-001")).toBe(true);
    expect(inboxItemSnoozeCapsAtShiftEnd("leave-bed-reminder-ADM-1")).toBe(true);
    expect(inboxItemSnoozeCapsAtShiftEnd("bed-pull-expired-WF-001")).toBe(false);
    const end = shiftEndAfter(NOW);
    expect(snoozeAllowed(end, NOW, false, true)).toBe(true);
    expect(snoozeAllowed(end + 1, NOW, false, true)).toBe(false);
    expect(snoozeAllowed(end + 1, NOW, false, false)).toBe(true);
  });
});
