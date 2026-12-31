// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  SESSION_DRAFT_MAX_AGE_MS,
  clearSessionDrafts,
  draftDeskOf,
  draftSessionVersion,
  readSessionDraft,
  removeSessionDraft,
  sessionDraftKey,
  setDraftAccessContext,
  writeSessionDraft,
} from "@/components/ward-management/ward-session-drafts";
import {
  bindReferralDraftAccessContext,
  referralDraftMemory,
} from "@/components/ward-management/referrals/referral-draft-lifecycle";

/*
 * R2-24-7 (Josh, decision card 31 Dec 2026, "Yes, keep own-ward forms"): starting cover keeps this
 * tab's half-typed forms; ending cover clears only the forms for the ward no longer covered. Any
 * other change of desk still clears everything. Synthetic ids and text only.
 */

const WORLD = "standard/1";
const OWN = "unit-own";
const COVERED = "unit-covered";
const ward = (...unitIds: string[]) => ({ role: "ward", scope: { kind: "ward", unitIds } });
const desk = (access: unknown, actor = "actor-a", workingAs = "membership-a") => draftDeskOf(actor, workingAs, access);

function write(kind: string, subject: string, text: string): string {
  const key = sessionDraftKey(WORLD, kind, subject);
  expect(writeSessionDraft(key, text, draftSessionVersion())).toBe(true);
  return key;
}

describe("drafts across ward cover (R2-24-7)", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    clearSessionDrafts();
  });
  afterEach(() => {
    vi.useRealTimers();
    clearSessionDrafts();
  });

  it("starting cover keeps the own-ward forms, and a form opened before keeps saving", () => {
    expect(setDraftAccessContext("ctx-own", desk(ward(OWN)))).toBe("cleared");
    const closure = write("ward-closure", OWN, "synthetic closure reason");
    const legal = write("legal-record", "new", "synthetic legal form");

    expect(setDraftAccessContext("ctx-cover", desk(ward(OWN, COVERED)))).toBe("kept");
    expect(readSessionDraft(closure)).toBe("synthetic closure reason");
    expect(readSessionDraft(legal)).toBe("synthetic legal form");
    // The mounted form still holds its old key; it saves to the same draft, and a reload finds it.
    expect(writeSessionDraft(legal, "synthetic legal form, more", draftSessionVersion())).toBe(true);
    expect(readSessionDraft(sessionDraftKey(WORLD, "legal-record", "new"))).toBe("synthetic legal form, more");
    expect(Object.keys(window.sessionStorage).filter((key) => key.startsWith("wf-draft:v2:"))).toHaveLength(2);
  });

  it("returning to the very same desk after cover ends still reads and saves the own ward's forms", () => {
    setDraftAccessContext("ctx-own", desk(ward(OWN)));
    const own = write("ward-closure", OWN, "synthetic own reason");
    expect(setDraftAccessContext("ctx-cover", desk(ward(OWN, COVERED)))).toBe("kept");
    expect(setDraftAccessContext("ctx-own", desk(ward(OWN)))).toBe("narrowed");
    const fresh = sessionDraftKey(WORLD, "ward-closure", OWN);
    expect(readSessionDraft(fresh)).toBe("synthetic own reason");
    expect(writeSessionDraft(fresh, "synthetic own reason, more", draftSessionVersion())).toBe(true);
    expect(readSessionDraft(fresh)).toBe("synthetic own reason, more");
    expect(writeSessionDraft(own, "synthetic own reason, again", draftSessionVersion())).toBe(true);
  });

  it("ending cover clears only the covered ward's forms and keeps the own ward's", () => {
    setDraftAccessContext("ctx-own", desk(ward(OWN)));
    setDraftAccessContext("ctx-cover", desk(ward(OWN, COVERED)));
    const own = write("ward-closure", OWN, "synthetic own reason");
    const covered = write("ward-closure", COVERED, "synthetic covered reason");
    const unknownWard = write("legal-record", "new", "synthetic legal form");

    expect(setDraftAccessContext("ctx-own-again", desk(ward(OWN)))).toBe("narrowed");
    expect(readSessionDraft(own)).toBe("synthetic own reason");
    expect(readSessionDraft(sessionDraftKey(WORLD, "ward-closure", OWN))).toBe("synthetic own reason");
    expect(readSessionDraft(covered)).toBeNull();
    // A form whose ward its key does not name is cleared (fail safe).
    expect(readSessionDraft(unknownWard)).toBeNull();
    // The covered ward's open form can no longer save, under its old key or a new one's carry.
    expect(writeSessionDraft(covered, "synthetic covered reason, more", draftSessionVersion())).toBe(false);
    const stored = Object.keys(window.sessionStorage).filter((key) => key.startsWith("wf-draft:v2:"));
    expect(stored).toEqual([sessionDraftKey(WORLD, "ward-closure", OWN)]);
    removeSessionDraft(own);
    expect(readSessionDraft(sessionDraftKey(WORLD, "ward-closure", OWN))).toBeNull();
  });

  it.each([
    ["another person", desk(ward(OWN, COVERED), "actor-b")],
    ["another role worked as", desk(ward(OWN, COVERED), "actor-a", "membership-b")],
    ["a coordinator desk", desk({ role: "coordinator", scope: { kind: "statewide" } })],
    ["an answer that gives no desk", undefined],
  ])("%s still clears every draft", (_label, next) => {
    setDraftAccessContext("ctx-own", desk(ward(OWN)));
    const own = write("ward-closure", OWN, "synthetic own reason");
    expect(setDraftAccessContext("ctx-other", next)).toBe("cleared");
    expect(readSessionDraft(own)).toBeNull();
    expect(Object.keys(window.sessionStorage).some((key) => key.startsWith("wf-draft:v2:"))).toBe(false);
  });

  it("a ward swapped for another (added and removed at once) clears everything", () => {
    setDraftAccessContext("ctx-own", desk(ward(OWN)));
    const own = write("ward-closure", OWN, "synthetic own reason");
    expect(setDraftAccessContext("ctx-swap", desk(ward(COVERED)))).toBe("cleared");
    expect(readSessionDraft(own)).toBeNull();
  });

  it("sign-out still clears every draft after a cover change", () => {
    setDraftAccessContext("ctx-own", desk(ward(OWN)));
    setDraftAccessContext("ctx-cover", desk(ward(OWN, COVERED)));
    const own = write("ward-closure", OWN, "synthetic own reason");
    clearSessionDrafts();
    expect(readSessionDraft(own)).toBeNull();
    expect(Object.keys(window.sessionStorage).some((key) => key.startsWith("wf-draft:"))).toBe(false);
  });

  it("a carried draft still ends at the session limit", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-31T08:00:00Z"));
    setDraftAccessContext("ctx-own", desk(ward(OWN)));
    const own = write("ward-closure", OWN, "synthetic own reason");
    vi.setSystemTime(Date.now() + SESSION_DRAFT_MAX_AGE_MS - 60_000);
    expect(setDraftAccessContext("ctx-cover", desk(ward(OWN, COVERED)))).toBe("kept");
    expect(readSessionDraft(own)).toBe("synthetic own reason");
    vi.setSystemTime(Date.now() + 120_000);
    expect(readSessionDraft(own)).toBeNull();
    expect(writeSessionDraft(own, "synthetic late text", draftSessionVersion())).toBe(false);
  });

  it("the workspace answer's desk keeps the referral in memory on cover start and drops it on cover end", () => {
    const answer = (...unitIds: string[]) => ({
      actorId: "actor-a",
      workingAs: "membership-a",
      access: ward(...unitIds),
    });
    bindReferralDraftAccessContext("ctx-own", answer(OWN));
    const own = write("ward-closure", OWN, "synthetic own reason");
    referralDraftMemory.kept = { synthetic: true };
    bindReferralDraftAccessContext("ctx-cover", answer(OWN, COVERED));
    expect(referralDraftMemory.kept).toEqual({ synthetic: true });
    expect(readSessionDraft(own)).toBe("synthetic own reason");
    bindReferralDraftAccessContext("ctx-own-again", answer(OWN));
    expect(referralDraftMemory.kept).toBeNull();
    expect(readSessionDraft(own)).toBe("synthetic own reason");
  });
});
