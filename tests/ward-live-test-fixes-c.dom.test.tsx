import { describe, expect, it, vi } from "vitest";
import {
  arrivalsAxis,
  arrivedSinceStartOfDay,
  expectedArrival,
  pastWardEta,
  thinAxisTicks,
} from "@/components/ward-management/officer/officer-screen-helpers";
import { createdEvent, historyLeadTitle } from "@/components/ward-management/patients/patient-history-tab";
import { savedAtToast } from "@/components/ward-management/ward-saved-at-toast";

describe("WF-09 arrivals axis", () => {
  it("clamps to now +/-48h and bounds the tick count", () => {
    const now = 20_000;
    const axis = arrivalsAxis(now, [now - 8 * 1440 - 7 * 60, now + 30]);
    expect(axis.start).toBe(now - 48 * 60);
    expect(axis.end).toBe(now + 30);
    expect(axis.ticks.length).toBeLessThanOrEqual(13);
    expect(axis.left(now - 100 * 1440)).toBe("0%");
  });
  // Role audit 14 Dec 2026 (D-446): labels that would collide are dropped; first, last and now stay.
  it("thins labels that would collide and keeps the first, last and the one nearest now", () => {
    const ticks = Array.from({ length: 13 }, (_, i) => i * 60);
    const kept = thinAxisTicks(ticks, 355, 180);
    expect(kept[0]).toBe(0);
    expect(kept.at(-1)).toBe(720);
    expect(kept).toContain(360);
    for (let i = 1; i < kept.length; i += 1) expect(kept[i]! - kept[i - 1]!).toBeGreaterThanOrEqual(180);
    expect(thinAxisTicks([600, 660], 600, 1000)).toEqual([600, 660]);
    expect(arrivalsAxis(20_000, [20_000 - 2880, 20_030]).ticks.length).toBeLessThanOrEqual(6);
  });
  it("keeps hourly ticks for a short window", () => {
    const axis = arrivalsAxis(600, [660, 780]);
    expect(axis.ticks).toEqual([600, 660, 720, 780]);
  });
});

describe("WF-08 History counts an arrival by the time of the write", () => {
  it("counts a write stamped today or later, not an earlier day", () => {
    const now = 3 * 1440 + 600;
    expect(arrivedSinceStartOfDay(now, now)).toBe(true);
    expect(arrivedSinceStartOfDay(now + 8 * 1440, now)).toBe(true);
    expect(arrivedSinceStartOfDay(now - 1440, now)).toBe(false);
  });
  it("starts the day at 7:00 am, so the list does not empty at midnight (N-19)", () => {
    const twoAm = 3 * 1440 + 120;
    expect(arrivedSinceStartOfDay(twoAm - 240, twoAm)).toBe(true);
    const sevenAm = 3 * 1440 + 420;
    expect(arrivedSinceStartOfDay(sevenAm - 1, sevenAm)).toBe(false);
    expect(arrivedSinceStartOfDay(sevenAm, sevenAm)).toBe(true);
  });
});

describe("WF-49 created-by on the patient record", () => {
  it("names the desk and time it was added", () => {
    const e = createdEvent({ addedAt: 500, registrationScope: { kind: "ed", placeId: "ed-1" } }, () => undefined);
    expect(e).toEqual({ at: 500, tone: "neutral", text: "Record created by the ED" });
    const w = createdEvent({ addedAt: 9, registrationScope: { kind: "ward", placeId: "u1" } }, () => "Ward 4");
    expect(w?.text).toBe("Record created by Ward 4 (ward)");
    expect(createdEvent({}, () => undefined)).toBeUndefined();
  });

  it("does not head a creation-only history as a movement", () => {
    expect(historyLeadTitle(false, 1, true)).toBe("Record");
    expect(historyLeadTitle(false, 2, false)).toBe("Last movement");
    expect(historyLeadTitle(false, 0, false)).toBe("Ward stays");
    expect(historyLeadTitle(true, 1, true)).toBe("Current presentation");
  });
});

describe("overdue arrival follows the one arrival-timing rule", () => {
  // D-221 item 1 (Josh, 14 Nov 2026) reverses the earlier ward-ETA-only rule: a booking estimate
  // reads late on the same grace as a ward ETA.
  it("reports a booking estimate as late, as it does a ward ETA", () => {
    const booked = { transport: { estimatedAt: 100 } } as unknown as Parameters<typeof pastWardEta>[0];
    expect(expectedArrival(booked)).toEqual({ at: 100, booked: true });
    expect(pastWardEta(booked, 10_000)).toBe(true);
    expect(pastWardEta(booked, 160)).toBe(false);
    const ward = { arrivalDetails: { estimatedArrivalAt: 100 } } as unknown as Parameters<typeof pastWardEta>[0];
    expect(pastWardEta(ward, 10_000)).toBe(true);
  });
});

describe("WF-47 saved-at toast", () => {
  it("says what was saved and the time on the board's clock", () => {
    const push = vi.fn();
    // 09:07 on the board, whatever the device clock says (two-sign-in test, 8 Nov 2026).
    savedAtToast({ push } as never, "Hold-up saved: Awaiting pharmacy", 9 * 60 + 7);
    expect(push).toHaveBeenCalledWith({
      tone: "success",
      title: "Hold-up saved: Awaiting pharmacy",
      body: "Saved at 9:07 am",
    });
  });
});

describe("WF-18 draft saved points to the Drafts list", () => {
  it("offers Open drafts on the saved toast", async () => {
    const { noticeDraftKept } = await import("@/components/ward-management/referrals/referral-draft-saved-notice");
    const push = vi.fn(() => "t");
    // 09:07 on the Perth clock (CL-2): the time reads in Perth whatever the device zone.
    noticeDraftKept({ push }, true, 7, new Date("2026-11-05T01:00:00Z"));
    expect(push).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Draft saved at 9:07 am",
        nextStep: { label: "Open drafts", href: "/bedchart/settings#you" },
      }),
    );
  });
});
