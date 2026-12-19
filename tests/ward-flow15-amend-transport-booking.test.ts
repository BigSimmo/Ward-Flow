import { describe, expect, it } from "vitest";
import { currentBookingPull } from "./helpers/ward-current-pull";
import {
  seedWardFlowState,
  wardFlowReducer,
  type WardFlowState,
} from "../src/components/ward-management/ward-flow-reducer";
import { formatInstant } from "../src/components/ward-management/ward-clock";
import { NOW_ANCHOR } from "../src/components/ward-management/ward-sites";
import {
  amendEtaNeedsDay,
  amendSubmission,
  amendedEtaInstant,
  amendmentLines,
  bookingCanBeAmended,
} from "../src/components/ward-management/transport-booking-amend-model";

/*
 * FLOW-15 (D-441 item 4, Josh, 14 Dec 2026, mock-up first): a booked transport's CAD number and ETA
 * are corrected in place before collection, and each change is kept on the record. Synthetic seed only.
 */

const NOW = NOW_ANCHOR;

const job = (state: WardFlowState) => state.movements.find((movement) => movement.id === "WF-004")!.transport!;

function booked(cadNumber = "CAD-55120") {
  return wardFlowReducer(currentBookingPull(seedWardFlowState(), "WF-004"), {
    type: "BOOK_TRANSPORT",
    role: "coordinator",
    now: NOW,
    movementId: "WF-004",
    provider: "Ambulance (St John)",
    escortRequired: true,
    cadNumber,
    transportLegalStatus: "involuntary",
    estimatedAt: NOW + 30,
  } as never);
}

function amend(state: WardFlowState, change: { cadNumber?: string; estimatedAt?: number }, at = NOW + 5) {
  return wardFlowReducer(state, {
    type: "AMEND_TRANSPORT_BOOKING",
    role: "coordinator",
    now: at,
    movementId: "WF-004",
    ...change,
  });
}

describe("FLOW-15: change a booked CAD number and ETA in place", () => {
  it("corrects the CAD number and keeps what it replaced", () => {
    const start = booked();
    expect(start.rejections).toEqual([]);
    const next = amend(start, { cadNumber: " CAD-55121 " });
    expect(next.rejections).toEqual([]);
    expect(job(next).cadNumber).toBe("CAD-55121");
    expect(job(next).amendments).toEqual([
      { at: NOW + 5, by: "coordinator", previousCadNumber: "CAD-55120", cadNumber: "CAD-55121" },
    ]);
    // Nothing else on the booking moves.
    expect({ ...job(next), cadNumber: undefined, amendments: undefined }).toEqual({
      ...job(start),
      cadNumber: undefined,
      amendments: undefined,
    });
  });

  it("changes the ETA, then the CAD number, and keeps both changes in order", () => {
    const first = amend(booked(), { estimatedAt: NOW + 60 });
    const second = amend(first, { cadNumber: "CAD-60001" }, NOW + 10);
    expect(second.rejections).toEqual([]);
    expect(job(second).estimatedAt).toBe(NOW + 60);
    expect(job(second).amendments).toEqual([
      { at: NOW + 5, by: "coordinator", previousEstimatedAt: NOW + 30, estimatedAt: NOW + 60 },
      { at: NOW + 10, by: "coordinator", previousCadNumber: "CAD-55120", cadNumber: "CAD-60001" },
    ]);
    const lines = amendmentLines(job(second).amendments, NOW + 10).map((line) => line.what);
    expect(lines[0]).toBe("CAD number changed from CAD-55120 to CAD-60001");
    expect(lines[1]).toMatch(/^ETA changed from .+ to .+$/u);
  });

  it("refuses a change that changes nothing, a placeholder, and a CAD number on a to-follow job", () => {
    expect(amend(booked(), { cadNumber: "CAD-55120" }).rejections.at(-1)?.reason).toContain("Nothing changed");
    expect(amend(booked(), {}).rejections.at(-1)?.reason).toContain("Nothing changed");
    expect(amend(booked(), { cadNumber: "TBC" }).rejections.at(-1)?.reason).toContain("cadNumber refused");
    expect(amend(booked(""), { cadNumber: "CAD-1" }).rejections.at(-1)?.reason).toContain("Add CAD number");
    // A job still waiting for its number can still have its ETA changed.
    expect(amend(booked(""), { estimatedAt: NOW + 45 }).rejections).toEqual([]);
  });

  it("refuses after collection: the booking is then history", () => {
    const start = booked();
    let collected = start;
    for (const step of [
      { type: "HANDOVER_READY", role: "coordinator" },
      { type: "TRANSPORT_ACCEPTED", role: "officer" },
      { type: "TRANSPORT_EN_ROUTE", role: "officer" },
      { type: "PATIENT_COLLECTED", role: "officer", identityChecked: true },
    ])
      collected = wardFlowReducer(collected, { ...step, now: NOW + 3, movementId: "WF-004" } as never);
    expect(job(collected).collectedAt).toBe(NOW + 3);
    expect(bookingCanBeAmended(job(collected), false)).toBe(false);
    expect(amend(collected, { estimatedAt: NOW + 90 }).rejections.at(-1)?.reason).toContain("after collection");
  });

  it("refuses a ward that did not send the journey", () => {
    const next = wardFlowReducer(booked(), {
      type: "AMEND_TRANSPORT_BOOKING",
      role: "ward",
      now: NOW + 5,
      movementId: "WF-004",
      actingUnitId: "not-the-sender",
      estimatedAt: NOW + 60,
    });
    expect(next.rejections.at(-1)?.reason).toContain("only the sending ward");
  });

  it("the form sends only what changed, and says why it cannot send", () => {
    const current = { cadNumber: "CAD-55120", estimatedAt: undefined };
    expect(amendSubmission({ cad: "CAD-55120", eta: "" }, current, NOW)).toEqual({
      ok: false,
      reason: "Change the provider, the CAD number or the ETA first",
    });
    expect(amendSubmission({ cad: "CAD-55121", eta: "" }, current, NOW)).toEqual({
      ok: true,
      change: { cadNumber: "CAD-55121" },
    });
    expect(amendSubmission({ cad: "", eta: "soon" }, current, NOW)).toMatchObject({ ok: false });
    const eta = amendSubmission({ cad: "", eta: formatInstant(NOW + 40) }, current, NOW);
    expect(eta.ok && eta.change.estimatedAt).toBeTypeOf("number");
  });

  it("a time already passed today asks today or tomorrow, as the booking form does", () => {
    const current = { cadNumber: "CAD-55120", estimatedAt: NOW + 30 };
    const passed = formatInstant(NOW - 15);
    expect(amendEtaNeedsDay(passed, NOW)).toBe(true);
    expect(amendSubmission({ cad: "", eta: passed }, current, NOW)).toEqual({
      ok: false,
      reason: "That time has passed today. Choose today or tomorrow.",
    });
    const today = amendSubmission({ cad: "", eta: passed, day: "today" }, current, NOW);
    const tomorrow = amendSubmission({ cad: "", eta: passed, day: "tomorrow" }, current, NOW);
    expect(today.ok && today.change.estimatedAt).toBe(amendedEtaInstant(passed, NOW, "today"));
    expect(today.ok && tomorrow.ok && tomorrow.change.estimatedAt! - today.change.estimatedAt!).toBe(24 * 60);
  });

  it("an untouched box never sends a value back over another desk's change, and a clash is refused", () => {
    const base = { cadNumber: "CAD-55120", estimatedAt: NOW + 30 };
    const prefilledEta = formatInstant(NOW + 30);
    // Another desk corrected the CAD number while this form was open; this person changes only the ETA.
    const afterOther = { cadNumber: "CAD-55199", estimatedAt: NOW + 30 };
    const etaOnly = amendSubmission({ base, cad: "CAD-55120", eta: formatInstant(NOW + 50) }, afterOther, NOW);
    expect(etaOnly).toEqual({ ok: true, change: { estimatedAt: amendedEtaInstant(formatInstant(NOW + 50), NOW) } });
    // Both changed the CAD number: refused rather than silently overwritten.
    expect(amendSubmission({ base, cad: "CAD-55121", eta: prefilledEta }, afterOther, NOW)).toMatchObject({
      ok: false,
      reason: expect.stringContaining("Someone else changed the CAD number"),
    });
  });

  it("a CAD-only change keeps an overdue or next-day ETA where it is", () => {
    const prefilled = (at: number) => formatInstant(at);
    for (const estimatedAt of [NOW - 90, NOW + 26 * 60]) {
      const current = { cadNumber: "CAD-55120", estimatedAt };
      expect(amendSubmission({ cad: "CAD-55121", eta: prefilled(estimatedAt) }, current, NOW)).toEqual({
        ok: true,
        change: { cadNumber: "CAD-55121" },
      });
      expect(amendSubmission({ cad: "CAD-55120", eta: prefilled(estimatedAt) }, current, NOW)).toMatchObject({
        ok: false,
      });
    }
  });

  describe("a next-day booking keeps its day when the ETA is corrected (L1, PR #1830)", () => {
    const DAY = 24 * 60;
    const evening = 20 * 60; // 8 pm today, so a 10 pm correction is still ahead today
    const at = (day: number, hour: number, minute = 0) => day * DAY + hour * 60 + minute;

    function corrected(estimatedAt: number, eta: string, now = evening) {
      const base = { cadNumber: "CAD-55120", estimatedAt };
      return amendSubmission({ base, cad: "CAD-55120", eta }, base, now);
    }

    it("a later time the same night stays on the booked (next) day", () => {
      expect(amendEtaNeedsDay("22:00", evening, at(1, 21, 30))).toBe(false);
      expect(corrected(at(1, 21, 30), "22:00")).toEqual({ ok: true, change: { estimatedAt: at(1, 22) } });
    });

    it("an earlier time stays on the next day too, and asks no day even once that time has passed today", () => {
      expect(corrected(at(1, 21, 30), "20:30")).toEqual({ ok: true, change: { estimatedAt: at(1, 20, 30) } });
      expect(amendEtaNeedsDay("15:00", evening, at(1, 21, 30))).toBe(false);
      expect(corrected(at(1, 21, 30), "15:00")).toEqual({ ok: true, change: { estimatedAt: at(1, 15) } });
    });

    it("crosses midnight forward when that is the nearer reading, never back to an earlier day", () => {
      // Booked 11:30 pm tomorrow, corrected to 12:15 am: 45 minutes later, the day after tomorrow.
      expect(corrected(at(1, 23, 30), "00:15")).toEqual({ ok: true, change: { estimatedAt: at(2, 0, 15) } });
      // Booked 12:15 am tomorrow, corrected to 11:30 pm: stays tomorrow rather than tonight.
      expect(corrected(at(1, 0, 15), "23:30")).toEqual({ ok: true, change: { estimatedAt: at(1, 23, 30) } });
    });

    it("a booking for today behaves as before", () => {
      expect(corrected(at(0, 21, 30), "22:00")).toEqual({ ok: true, change: { estimatedAt: at(0, 22) } });
      expect(amendEtaNeedsDay("19:00", evening, at(0, 21, 30))).toBe(true);
      expect(corrected(at(0, 21, 30), "19:00")).toMatchObject({ ok: false, reason: expect.stringContaining("passed") });
      const base = { cadNumber: "CAD-55120", estimatedAt: at(0, 21, 30) };
      expect(amendSubmission({ base, cad: "CAD-55120", eta: "19:00", day: "tomorrow" }, base, evening)).toEqual({
        ok: true,
        change: { estimatedAt: at(1, 19) },
      });
    });
  });
});
