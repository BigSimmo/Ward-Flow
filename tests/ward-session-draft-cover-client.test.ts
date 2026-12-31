// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { SharedWorkspaceClient } from "../src/components/ward-management/ward-shared-client";
import { seedWardFlowStateAt } from "../src/components/ward-management/ward-flow-reducer";
import { clearReferralDraftSession } from "../src/components/ward-management/referrals/referral-draft-lifecycle";
import {
  keepReferralDraft,
  readKeptReferralDraft,
} from "../src/components/ward-management/referrals/referral-draft-cache";
import {
  draftSessionVersion,
  readSessionDraft,
  sessionDraftKey,
  setDraftAccount,
  writeSessionDraft,
} from "../src/components/ward-management/ward-session-drafts";

// R2-24-7 through the real shared client: the role binding must not wipe the forms a cover change keeps.
const OWN = "rph-adult-secure";
const COVERED = "fsh-older-adult";
const DESK = "11111111-1111-4111-8111-111111111111";
const state = JSON.parse(JSON.stringify(seedWardFlowStateAt(0)));
const clients: SharedWorkspaceClient[] = [];

function client(answer: () => { context: string; wards: string[]; role?: string }) {
  const instance = new SharedWorkspaceClient({
    baseUrl: "https://offline.example.test",
    token: async () => "synthetic",
    authenticatedActorId: () => "synthetic-actor",
    workingAs: { get: () => DESK, set: () => {} },
    changed: () => {},
    fetch: async () => {
      const { context, wards, role = "ward" } = answer();
      return Response.json({
        actorId: "synthetic-actor",
        workingAs: DESK,
        access: role === "ward" ? { role, scope: { kind: "ward", unitIds: wards } } : { role, scope: { kind: role } },
        snapshot: {
          dataMode: "prototype",
          revision: 1,
          now: 642,
          accessContext: context.repeat(64),
          payload: { version: 1, state, dayZero: "2026-10-07T00:00:00Z", startedAt: "2026-10-07T10:00:00Z" },
        },
      });
    },
  });
  clients.push(instance);
  return instance;
}
const closure = (ward: string) => sessionDraftKey("standard/0", "ward-closure", ward);

beforeEach(() => {
  window.sessionStorage.clear();
  clearReferralDraftSession();
  setDraftAccount("synthetic-actor");
});
afterEach(() => {
  for (const instance of clients.splice(0)) instance.dispose();
  clearReferralDraftSession();
});

describe("ward cover through the shared client (R2-24-7)", () => {
  it("keeps own-ward forms when cover starts and when it ends, and drops the covered ward's", async () => {
    let now = { context: "a", wards: [OWN] };
    const instance = client(() => now);
    await instance.refresh();
    expect(writeSessionDraft(closure(OWN), "synthetic own reason", draftSessionVersion())).toBe(true);
    now = { context: "b", wards: [OWN, COVERED] };
    await instance.refresh();
    expect(readSessionDraft(closure(OWN))).toBe("synthetic own reason");
    expect(writeSessionDraft(closure(COVERED), "synthetic covered reason", draftSessionVersion())).toBe(true);
    now = { context: "a", wards: [OWN] };
    await instance.refresh();
    expect(readSessionDraft(closure(OWN))).toBe("synthetic own reason");
    expect(readSessionDraft(closure(COVERED))).toBeNull();
    expect(writeSessionDraft(closure(OWN), "synthetic own reason, more", draftSessionVersion())).toBe(true);
  });

  it("keeps the whole in-memory referral, attachments included, when cover starts (Codex on #1892)", async () => {
    let now = { context: "a", wards: [OWN] };
    const instance = client(() => now);
    await instance.refresh();
    const draft = { activePatientKey: "synthetic-1", documentation: { charts: [{ name: "synthetic.pdf" }] } };
    expect(keepReferralDraft(draft, undefined, sessionDraftKey("standard/0", "referral", "new"))).toBe(true);
    now = { context: "b", wards: [OWN, COVERED] };
    await instance.refresh();
    // The form remounts under the new context's key and must find its own memory copy.
    expect(readKeptReferralDraft(sessionDraftKey("standard/0", "referral", "new"))).toBe(draft);
  });

  it("still wipes every form when the role changes", async () => {
    let now: { context: string; wards: string[]; role?: string } = { context: "a", wards: [OWN] };
    const instance = client(() => now);
    await instance.refresh();
    const owner = draftSessionVersion();
    expect(writeSessionDraft(closure(OWN), "synthetic own reason", owner)).toBe(true);
    now = { context: "b", wards: [], role: "coordinator" };
    await instance.refresh();
    expect(readSessionDraft(closure(OWN))).toBeNull();
    expect(writeSessionDraft(closure(OWN), "synthetic late autosave", owner)).toBe(false);
  });
});
