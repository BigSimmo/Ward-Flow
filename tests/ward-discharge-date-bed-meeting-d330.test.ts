import { describe, expect, it } from "vitest";
import {
  bedMeetingAgenda,
  dischargesTodayAndTomorrow,
} from "@/components/ward-management/bed-meeting/bed-meeting-agenda";
import {
  BED_MEETING_ACTION_KINDS,
  bedMeetingActionLabel,
} from "@/components/ward-management/bed-meeting/bed-meeting-actions";
import { isDischargeDateTrail, nextDischargeDateTrail } from "@/components/ward-management/ward-discharge-date-trail";
import { seedWardFlowState, wardFlowReducer } from "@/components/ward-management/ward-flow-reducer";
import { dayOf } from "@/components/ward-management/ward-clock";
import { validSharedCommand } from "../backend/ward-flow/command-schemas";
import { MINUTES_PER_DAY } from "@/components/ward-management/ward-clock";
import type { Admission } from "@/components/ward-management/ward-admissions";
import type { BedRelease } from "@/components/ward-management/ward-model";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

const NOW = NOW_ANCHOR;
const midnight = (day: number) => day * MINUTES_PER_DAY;

function stay(overrides: Partial<Admission>): Admission {
  const seed = seedWardFlowState();
  const base = seed.admissions.find((a) => a.state === "occupied")!;
  return {
    ...base,
    id: "d330",
    arrivedAt: NOW - 10 * MINUTES_PER_DAY,
    expectedDischargeAt: null,
    blockReason: null,
    clinicallyReadySince: null,
    delayedDischargeReason: null,
    meetingActions: [],
    ...overrides,
  };
}

describe("D-339 item 5: discharges today and tomorrow", () => {
  const seed = seedWardFlowState();
  const today = dayOf(NOW);
  const rows = (admissions: Admission[], releases: BedRelease[] = []) =>
    dischargesTodayAndTomorrow(admissions, releases, seed.units, NOW);

  it("lists today and tomorrow in the Perth day, not later or earlier days", () => {
    const list = rows([
      stay({ id: "a-today", expectedDischargeAt: midnight(today) + 20 * 60 }),
      stay({ id: "a-tomorrow", expectedDischargeAt: midnight(today + 1) + 9 * 60 }),
      stay({ id: "a-later", expectedDischargeAt: midnight(today + 2) + 9 * 60 }),
      stay({ id: "a-yesterday", expectedDischargeAt: midnight(today - 1) + 9 * 60 }),
      stay({ id: "a-none" }),
    ]).map((entry) => entry.admission.id);
    expect(list.sort()).toEqual(["a-today", "a-tomorrow"]);
  });

  // N-19 (D-338 item 3): at 2 am the night shift is still in the day that began at 7:00 am.
  it("keeps the working day after midnight, with each time's own calendar day beside it", () => {
    const list = dischargesTodayAndTomorrow(
      [
        stay({ id: "last-evening", expectedDischargeAt: midnight(today) + 20 * 60 }),
        stay({ id: "this-morning", expectedDischargeAt: midnight(today + 1) + 10 * 60 }),
        stay({ id: "next-night", expectedDischargeAt: midnight(today + 2) + 10 * 60 }),
      ],
      [],
      seed.units,
      midnight(today + 1) + 2 * 60,
    );
    expect(list.map((entry) => [entry.admission.id, entry.caption])).toEqual([
      ["last-evening", "yesterday"],
      ["this-morning", "today"],
    ]);
  });

  it("shows the expected time and the held-up reason as recorded", () => {
    const [entry] = rows([
      stay({ id: "held", expectedDischargeAt: midnight(today + 1) + 9 * 60, blockReason: "Awaiting transport" }),
    ]);
    expect(entry?.caption).toBe("tomorrow");
    expect(entry?.value).toMatch(/^\d{1,2}:\d{2} (am|pm)$/);
    expect(entry?.detail).toContain("Held up: Awaiting transport");
    expect(entry?.detail).not.toMatch(/stuck/i);
    const [ready] = rows([
      stay({
        id: "ready",
        expectedDischargeAt: midnight(today) + 20 * 60,
        clinicallyReadySince: midnight(today - 2),
        delayedDischargeReason: "NDIS",
      }),
    ]);
    expect(ready?.detail).toContain("Held up: NDIS");
  });

  it("is the section the agenda returns, with the usual total and limit", () => {
    const state = seedWardFlowState();
    const admissions = [
      stay({ id: "x1", expectedDischargeAt: midnight(today) + 20 * 60 }),
      stay({ id: "x2", expectedDischargeAt: midnight(today) + 21 * 60 }),
    ];
    const sections = bedMeetingAgenda({ ...state, admissions, movements: [], bedReleases: [] }, NOW, 1);
    const section = sections.find((s) => s.id === "discharges")!;
    expect(section.title).toBe("Discharges today and tomorrow");
    expect(section.total).toBe(2);
    expect(section.items).toHaveLength(1);
    expect(sections.map((s) => s.id).indexOf("discharges")).toBe(3);
  });

  it("adds the two fixed action kinds", () => {
    const ids = BED_MEETING_ACTION_KINDS.map((k) => k.id);
    expect(ids).toContain("escalate_executive_on_call");
    expect(ids).toContain("review_bed_closure");
    expect(bedMeetingActionLabel("escalate_executive_on_call")).toBe("Escalate to executive on call");
    expect(bedMeetingActionLabel("review_bed_closure")).toBe("Review bed closure");
    const state = seedWardFlowState();
    const target = state.admissions.find((a) => a.state === "occupied")!;
    const after = wardFlowReducer(state, {
      type: "RECORD_BED_MEETING_ACTION",
      role: "coordinator",
      now: NOW,
      subject: { kind: "admission", id: target.id },
      action: "escalate_executive_on_call",
      owner: "coordinator",
      dueAt: NOW + 120,
    });
    expect(after.rejections).toEqual([]);
  });
});

describe("D-339 item 3: held-up rows say how late and when to escalate", () => {
  it("adds past-date hours and the escalation time to a held-up stay", () => {
    const state = seedWardFlowState();
    const admissions = [
      stay({ id: "late", expectedDischargeAt: NOW - 30 * 60, blockReason: "Awaiting accommodation" }),
    ];
    const section = bedMeetingAgenda({ ...state, admissions, movements: [], bedReleases: [] }, NOW).find(
      (s) => s.id === "stranded",
    )!;
    const detail = section.items[0]!.detail;
    expect(detail).toContain("Held up. Past expected date by 30 h");
    expect(detail).toMatch(/escalate from .*(am|pm)/);
    expect(detail).not.toMatch(/stuck/i);
  });
});

describe("D-339 item 4: an optional reason for moving the date", () => {
  it("stores the reason in the trail and keeps older trails valid", () => {
    const trail = nextDischargeDateTrail(undefined, 1000, 2000, 1500, "NDIS");
    expect(trail?.revisions[0]).toMatchObject({ previousExpectedAt: 1000, expectedAt: 2000, reason: "NDIS" });
    expect(isDischargeDateTrail(trail)).toBe(true);
    const without = nextDischargeDateTrail(undefined, 1000, 2000, 1500);
    expect(without?.revisions[0]).not.toHaveProperty("reason");
    expect(isDischargeDateTrail(without)).toBe(true);
    const bad = { firstExpectedAt: 1, revisions: [{ at: 1, previousExpectedAt: 1, expectedAt: 2, reason: "typed" }] };
    expect(isDischargeDateTrail(bad)).toBe(false);
  });

  it("accepts the reason in the reducer and rejects one not on the list", () => {
    const state = seedWardFlowState();
    const target = { ...state.admissions.find((a) => a.state === "occupied")!, expectedDischargeAt: NOW + 60 };
    const withStay = { ...state, admissions: state.admissions.map((a) => (a.id === target.id ? target : a)) };
    const event = {
      type: "UPDATE_EXPECTED_DISCHARGE" as const,
      role: "coordinator" as const,
      now: NOW,
      admissionId: target.id,
      expectedDischargeAt: NOW + 3 * 60,
    };
    const ok = wardFlowReducer(withStay, { ...event, reason: "Social / Family" });
    expect(ok.rejections).toEqual([]);
    expect(ok.admissions.find((a) => a.id === target.id)?.dischargeDateTrail?.revisions[0]?.reason).toBe(
      "Social / Family",
    );
    const none = wardFlowReducer(withStay, event);
    expect(none.admissions.find((a) => a.id === target.id)?.dischargeDateTrail?.revisions[0]).not.toHaveProperty(
      "reason",
    );
    const bad = wardFlowReducer(withStay, { ...event, reason: "typed text" as never });
    expect(bad.rejections.length).toBeGreaterThan(0);
  });

  it("passes the shared-mode command schema with or without the reason", () => {
    const base = {
      type: "UPDATE_EXPECTED_DISCHARGE",
      role: "coordinator",
      now: NOW,
      admissionId: "a",
      expectedDischargeAt: NOW + 60,
    };
    expect(validSharedCommand(base)).toBe(true);
    expect(validSharedCommand({ ...base, reason: "NDIS" })).toBe(true);
    expect(validSharedCommand({ ...base, reason: 5 })).toBe(false);
  });
});
