// @vitest-environment jsdom
// D-338 (2 Dec 2026): stale referrals read "Needs a decision", the working day runs 07:00 to 07:00,
// and an idle lock keeps typed work for the same account.
import { beforeEach, describe, expect, it } from "vitest";
import {
  clearSessionDrafts,
  draftAccountDiffers,
  draftSessionVersion,
  readSessionDraft,
  sessionDraftKey,
  setDraftAccount,
  writeSessionDraft,
} from "../src/components/ward-management/ward-session-drafts";

import {
  getReferralPriority,
  referralPriorityLabel,
} from "../src/components/ward-management/referrals/referral-priority";
import { isOverdue } from "../src/components/ward-management/referrals/referral-board-parts";
import { NEEDS_DECISION_AFTER_MINUTES, referralNeedsDecision } from "../src/components/ward-management/ward-referrals";
import { dayOf, MINUTES_PER_DAY, workingDayOf } from "../src/components/ward-management/ward-clock";
import {
  expectedToLeaveToday,
  leftSinceMidnight,
  leftToday,
} from "../src/components/ward-management/ward-leaving-today";
import { isFreeingToday } from "../src/components/ward-management/ward-releases-expected-to-free";
import { handoverAt } from "../src/components/ward-management/handover/handover-model";
import {
  endWardFlowBrowserSessionAndPass,
  keepDraftsThroughNextSessionEnd,
} from "../src/components/ward-management/ward-browser-data";
import type { BedRelease, Referral } from "../src/components/ward-management/ward-model";
import { DEFAULT_REPLY_RULES } from "@/components/ward-management/referrals/referral-due";
import { FIXTURE_HISTORY } from "./helpers/ward-referral-history";

const RAISED = 1000;
const referral = (urgency: 1 | 2 | 3): Referral => ({
  id: "RF-D330",
  ageBand: "Adult",
  destinations: [
    {
      destination: {
        kind: "psychiatric_ward",
        sex: "Female",
        gender: "Female",
        secureBedNeeded: false,
        involuntaryBedNeeded: false,
        highAcuityNursingNeeded: false,
      },
      state: "queued",
    },
  ],
  homeRegion: "Perth Metropolitan",
  suburb: { kind: "named", name: "Armadale" },
  source: "community",
  raisedAt: RAISED,
  urgency,
  originSiteCode: "RPH",
  transportNeeded: false,
  ...FIXTURE_HISTORY,
});

describe("D-338 item 4: Needs a decision", () => {
  it("is 72 hours on the running referral clock, and ranks above Overdue", () => {
    expect(NEEDS_DECISION_AFTER_MINUTES).toBe(72 * 60);
    const r = referral(3);
    expect(referralNeedsDecision(r, RAISED + NEEDS_DECISION_AFTER_MINUTES - 1)).toBe(false);
    expect(getReferralPriority(r, RAISED + NEEDS_DECISION_AFTER_MINUTES - 1, DEFAULT_REPLY_RULES)).toBe("overdue");
    expect(referralNeedsDecision(r, RAISED + NEEDS_DECISION_AFTER_MINUTES)).toBe(true);
    expect(getReferralPriority(r, RAISED + NEEDS_DECISION_AFTER_MINUTES, DEFAULT_REPLY_RULES)).toBe("needs_decision");
    expect(referralPriorityLabel("needs_decision")).toBe("Needs a decision");
    expect(
      isOverdue(r, RAISED + NEEDS_DECISION_AFTER_MINUTES, DEFAULT_REPLY_RULES),
      "still counted in the overdue tally",
    ).toBe(true);
  });

  it("is not stopped by triage: it counts from the referral time until any ward answers (5 Dec 2026)", () => {
    const triaged = { ...referral(1), triagedAt: RAISED + 30 };
    expect(referralNeedsDecision(triaged, RAISED + NEEDS_DECISION_AFTER_MINUTES - 1)).toBe(false);
    expect(referralNeedsDecision(triaged, RAISED + NEEDS_DECISION_AFTER_MINUTES)).toBe(true);
    expect(getReferralPriority(triaged, RAISED + NEEDS_DECISION_AFTER_MINUTES, DEFAULT_REPLY_RULES)).toBe(
      "needs_decision",
    );
  });

  it("stops once any ward has answered, accepting or declining", () => {
    const base = referral(1);
    const answered = (state: "accepted" | "declined") => ({
      ...base,
      destinations: [{ ...base.destinations[0]!, state }, ...base.destinations.slice(1)],
    });
    for (const state of ["accepted", "declined"] as const)
      expect(referralNeedsDecision(answered(state) as never, RAISED + 10 * NEEDS_DECISION_AFTER_MINUTES)).toBe(false);
  });

  it("does not apply once the referral is withdrawn or every destination is cancelled", () => {
    const base = referral(1);
    const late = RAISED + 10 * NEEDS_DECISION_AFTER_MINUTES;
    const withdrawn = {
      ...base,
      destinations: base.destinations.map((d) => ({ ...d, withdrawnAt: RAISED + 60 })),
    };
    const cancelled = { ...base, destinations: base.destinations.map((d) => ({ ...d, state: "cancelled" as const })) };
    expect(referralNeedsDecision(withdrawn as never, late)).toBe(false);
    expect(referralNeedsDecision(cancelled as never, late)).toBe(false);
    expect(referralNeedsDecision(base, late)).toBe(true);
  });
});

describe("D-338 item 3: the 07:00 to 07:00 working day", () => {
  const at = (day: number, hour: number, minute = 0) => day * MINUTES_PER_DAY + hour * 60 + minute;

  it("changes at 07:00, not midnight", () => {
    expect(workingDayOf(at(3, 6, 59))).toBe(2);
    expect(workingDayOf(at(3, 7))).toBe(3);
    expect(workingDayOf(at(3, 23, 59))).toBe(3);
    expect(workingDayOf(at(4, 0, 30))).toBe(3);
    expect(dayOf(at(4, 0, 30)), "the calendar day still turns at midnight").toBe(4);
  });

  it("keeps a 22:30 departure in Left today after midnight, and in Left since midnight only until then", () => {
    const stays = [{ leftAt: at(3, 22, 30) }];
    expect(leftToday(stays, at(4, 1))).toHaveLength(1);
    expect(leftToday(stays, at(4, 7, 1))).toHaveLength(0);
    expect(leftSinceMidnight(stays, at(4, 1))).toHaveLength(0);
    expect(leftSinceMidnight(stays, at(3, 23))).toHaveLength(1);
  });

  it("keeps Statistics' Expected to leave today on the calendar day while the boards use the working day", () => {
    const releases = [
      { state: "planned", expectedAt: at(4, 0, 30) },
      { state: "planned", expectedAt: at(4, 8) },
    ] as unknown as BedRelease[];
    // 22:00: the 00:30 release is tomorrow's calendar day, so Statistics leaves it out; the 07:00 working day includes it.
    expect(expectedToLeaveToday(releases, at(3, 22))).toHaveLength(0);
    expect(isFreeingToday(releases[0], at(3, 22))).toBe(true);
    expect(expectedToLeaveToday(releases, at(4, 0, 15))).toHaveLength(2);
  });

  it("reads the 23:00 handover as the one just held after midnight, not tomorrow's", () => {
    expect(handoverAt("ev", at(4, 0, 30))).toBe(at(3, 23));
    expect(handoverAt("ev", at(4, 12))).toBe(at(4, 23));
    expect(handoverAt("am", at(4, 0, 30))).toBe(at(4, 7));
  });
});

describe("D-338 item 5: an idle lock keeps typed work", () => {
  const write = () => {
    const key = sessionDraftKey("standard", "note", "subject");
    expect(writeSessionDraft(key, "typed words", draftSessionVersion())).toBe(true);
    return key;
  };
  beforeEach(() => {
    clearSessionDrafts();
    window.sessionStorage.clear();
    setDraftAccount("account-a");
  });

  it("keeps the drafts when the session ends for an idle lock", async () => {
    const key = write();
    keepDraftsThroughNextSessionEnd(true);
    await endWardFlowBrowserSessionAndPass().catch(() => false);
    expect(readSessionDraft(key)).toBe("typed words");
    keepDraftsThroughNextSessionEnd(false);
  });

  it("clears them on an ordinary sign-out (D-300 item 13)", async () => {
    const key = write();
    keepDraftsThroughNextSessionEnd(false);
    await endWardFlowBrowserSessionAndPass().catch(() => false);
    expect(readSessionDraft(key)).toBeNull();
  });

  it("clears them when a different account signs in, and not for the same one", () => {
    const key = write();
    expect(draftAccountDiffers("account-a")).toBe(false);
    setDraftAccount("account-a");
    expect(readSessionDraft(key)).toBe("typed words");
    expect(draftAccountDiffers("account-b")).toBe(true);
    setDraftAccount("account-b");
    expect(readSessionDraft(key)).toBeNull();
  });
});
