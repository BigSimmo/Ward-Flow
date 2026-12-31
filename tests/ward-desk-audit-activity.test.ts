import { describe, expect, it } from "vitest";

import { auditActivity } from "@/components/ward-management/shell/ward-desk-audit";
import { activityAuditEvents } from "@/components/ward-management/ward-own-command-receipt";

const dayZero = new Date("2026-10-26T16:00:00.000Z");
const wallNow = Date.parse("2026-10-27T13:00:00.000Z");
const now = 1260;
const row = (sequence: string, action: string, outcome: string, committed_at: string) => ({
  sequence,
  action,
  outcome,
  committed_at,
});

describe("P056: Activity from the server audit", () => {
  it("lists another desk's recorded changes newest first, in words, with no event code", () => {
    const shown = auditActivity(
      [
        row("4", "CONFIRM_CAPACITY", "rejected", "2026-10-27T11:00:00.000Z"),
        row("5", "CLOSE_UNIT", "accepted", "2026-10-27T12:00:00.000Z"),
      ],
      now,
      dayZero,
    );
    expect(shown.changes.map((change) => change.text)).toEqual(["Close unit.", "Confirm capacity was refused."]);
    expect(shown.tones).toEqual({ "audit:5": "info", "audit:4": "danger" });
    expect(shown.lastEventAt).toBe(1200);
    expect(shown.changes[0]?.time).toBe("8:00 pm");
    expect(JSON.stringify(shown)).not.toMatch(/CLOSE_UNIT|CONFIRM_CAPACITY/);
  });

  it("R2-15-05: says another desk saved first, never that a rule refused it", () => {
    const shown = auditActivity([row("6", "CONFIRM_CAPACITY", "stale", "2026-10-27T12:00:00.000Z")], now, dayZero);
    expect(shown.changes[0]?.text).toBe("Confirm capacity: Record changed before the request was saved.");
    expect(shown.tones["audit:6"]).toBe("danger");
  });

  it("leaves out a row with an unreadable time and shows at most 20", () => {
    const many = Array.from({ length: 25 }, (_, index) =>
      row(String(index + 1), "CLOSE_UNIT", "accepted", new Date(wallNow - index * 60_000).toISOString()),
    );
    const shown = auditActivity([...many, row("99", "CLOSE_UNIT", "accepted", "not a time")], now, dayZero);
    expect(shown.changes).toHaveLength(20);
    expect(shown.changes.some((change) => change.id === "audit:99")).toBe(false);
  });

  it("is empty, with no last event, when the desk's audit has no rows", () => {
    expect(auditActivity([], now, dayZero)).toEqual({ changes: [], tones: {}, lastEventAt: undefined });
  });
});

describe("Codex P2 on #1039: audit actions keep the Activity filter categories", () => {
  it("files declines, escalations, referrals and transfers under their filters, and the rest under other", () => {
    const shown = auditActivity(
      [
        row("1", "DECLINE", "accepted", "2026-10-27T12:01:00.000Z"),
        row("2", "RECORD_ESCALATION", "accepted", "2026-10-27T12:02:00.000Z"),
        row("3", "RAISE_REFERRAL", "accepted", "2026-10-27T12:03:00.000Z"),
        row("4", "RECEIVE_REFERRAL", "accepted", "2026-10-27T12:04:00.000Z"),
        row("5", "PULL_PATIENT", "accepted", "2026-10-27T12:05:00.000Z"),
        row("6", "CLOSE_UNIT", "accepted", "2026-10-27T12:06:00.000Z"),
        row("7", "DECLINE", "rejected", "2026-10-27T12:07:00.000Z"),
      ],
      now,
      dayZero,
    );
    expect(Object.fromEntries(shown.changes.map((change) => [change.id, change.category]))).toEqual({
      "audit:1": "decline",
      "audit:2": "escalation",
      "audit:3": "referral",
      "audit:4": "referral",
      "audit:5": "transfer",
      "audit:6": "other",
      "audit:7": "other",
    });
  });
});

describe("shared Activity clock and refused outcomes", () => {
  it("keeps the previous day's server timestamp on the same simulation timeline", () => {
    const shown = auditActivity([row("1", "CLOSE_UNIT", "accepted", "2026-10-26T15:55:00.000Z")], now, dayZero);
    expect(shown.lastEventAt).toBe(-5);
    expect(shown.changes[0]?.time).toContain("11:55 pm");
    expect(shown.changes[0]?.time).toContain("yesterday");
  });

  it.each(["rejected", "denied"])("shows a %s command as refused", (outcome) => {
    const shown = auditActivity([row("1", "CONFIRM_CAPACITY", outcome, "2026-10-27T12:00:00.000Z")], now, dayZero);
    expect(shown.changes[0]?.text).toBe("Confirm capacity was refused.");
    expect(shown.tones["audit:1"]).toBe("danger");
  });

  it("does not describe an unknown outcome as a recorded change", () => {
    const shown = auditActivity([row("1", "CONFIRM_CAPACITY", "unknown", "2026-10-27T12:00:00.000Z")], now, dayZero);
    expect(shown.changes).toEqual([]);
    expect(shown.lastEventAt).toBeUndefined();
  });
});

describe("D-706: another desk's action on this ward is listed by role", () => {
  it("says which desk did it, and leaves this ward's own rows as they were", () => {
    const at = "2026-10-27T12:00:00.000Z";
    const shown = auditActivity(
      ["ward", "bed_manager", "coordinator", "someone", undefined].map((byRole, index) => ({
        ...row(String(index + 1), "SET_BED_CLOSED", "accepted", at),
        ...(byRole ? { byRole } : {}),
      })),
      now,
      dayZero,
    );
    expect(shown.changes.map((change) => change.text)).toEqual([
      "Set bed closed, by a covering nurse.",
      "Set bed closed, by the site bed manager.",
      "Set bed closed, by the bed coordinator.",
      "Set bed closed.",
      "Set bed closed.",
    ]);
  });

  it("keeps only a known role from the server's row", () => {
    const at = "2026-10-27T12:00:00.000Z";
    const events = activityAuditEvents([
      { ...row("1", "SET_BED_CLOSED", "accepted", at), byRole: "coordinator" },
      { ...row("2", "SET_BED_CLOSED", "accepted", at), byRole: "Synthetic Name" },
    ]);
    expect(events.map((event) => event.byRole)).toEqual(["coordinator", undefined]);
  });
});

describe("a refused save reaches Governance when signed in (R2-15-04)", () => {
  it("keeps the refusal line and drops every other change fact", () => {
    const refusal = { details: { kind: "history-line", line: null }, action: "CHANGE_LEGAL_STATUS" };
    const [refused, other] = activityAuditEvents([
      {
        sequence: "1",
        action: "CHANGE_LEGAL_STATUS",
        outcome: "stale",
        committed_at: "2026-10-27T12:00:00.000Z",
        changes: { refusal, before: "typed" },
      } as never,
      {
        sequence: "2",
        action: "SET_BED_CLOSED",
        outcome: "accepted",
        committed_at: "2026-10-27T12:00:00.000Z",
        changes: { before: "typed" },
      } as never,
    ]);
    expect(refused!.changes).toEqual({ refusal });
    expect(other).not.toHaveProperty("changes");
  });
});
