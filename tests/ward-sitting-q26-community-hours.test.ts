import { isValidSharedWardFlowState } from "@/components/ward-management/ward-shared-state-validation";
import { describe, expect, it } from "vitest";
import {
  mergeCommunityTeamHours,
  nextOpening,
  openMinutesBetween,
  openMinutesReachedAt,
  teamClosedLine,
  type CommunityTeamHours,
} from "@/components/ward-management/community-team-hours";
import {
  defaultWardConfiguration,
  mergeConfiguration,
  validateConfiguration,
} from "@/components/ward-management/ward-configuration";
import { noReplyLine, referralNoReplyWaits } from "@/components/ward-management/referrals/referral-no-reply";
import { communityTeamOptions } from "@/components/ward-management/referrals/referral-destination-options";
import { silentWardReminderInboxItems } from "@/components/ward-management/ward-act-now-items";
import { seedWardFlowState, wardFlowReducer } from "@/components/ward-management/ward-flow-reducer";
import type { Referral } from "@/components/ward-management/ward-model";

/** Clinical sitting 26 Dec 2026, Q26. The hours here are made up for the test, no team's real hours. */
const DAY = 1440;
// Monday 2 November 2026, midnight in Perth.
const DAY_ZERO = new Date("2026-11-01T16:00:00Z");
const TEAM = communityTeamOptions()[0]!;
const weekday = { open: 8 * 60, close: 16 * 60 };
const HOURS: CommunityTeamHours = {
  week: [weekday, weekday, weekday, weekday, weekday, null, null],
  closedPublicHolidays: true,
  closedDates: ["2026-11-04"],
};
const SEVEN_PM = 19 * 60;

function referral(kind: "community_team" | "psychiatric_ward", urgency: 1 | 2 | 3 = 1): Referral {
  const base = seedWardFlowState().referrals[0]!;
  const destination =
    kind === "community_team"
      ? { kind, teamName: TEAM }
      : // REG-243: a request that names no ward is the coordinator's to place, so this one names a ward.
        { kind: "psychiatric_ward" as const, unitId: "rph-adult-secure" };
  return {
    ...base,
    urgency,
    raisedAt: SEVEN_PM,
    destinations: [{ destination, state: "queued", referredAt: SEVEN_PM }],
  } as unknown as Referral;
}

describe("a community team's reply clock counts open hours only (clinical sitting 26 Dec 2026, Q26)", () => {
  it("counts only open minutes, and skips a closed date, a weekend and a WA public holiday", () => {
    expect(openMinutesBetween(HOURS, SEVEN_PM, DAY + 2 * 60, DAY_ZERO)).toBe(0);
    expect(openMinutesBetween(HOURS, SEVEN_PM, DAY + 10 * 60, DAY_ZERO)).toBe(120);
    // Tuesday to Thursday, with Wednesday 4 November entered as closed.
    expect(openMinutesBetween(HOURS, DAY, 4 * DAY, DAY_ZERO)).toBe(2 * 480);
    // Christmas Day 2026 is a Friday.
    const christmas = 53 * DAY;
    expect(openMinutesBetween(HOURS, christmas, christmas + DAY, DAY_ZERO)).toBe(0);
    expect(openMinutesBetween({ ...HOURS, closedPublicHolidays: false }, christmas, christmas + DAY, DAY_ZERO)).toBe(
      480,
    );
    expect(openMinutesReachedAt(HOURS, SEVEN_PM, 120, DAY_ZERO)).toBe(DAY + 10 * 60);
  });

  it("says when a closed team opens, with the day when it is not the next morning", () => {
    expect(nextOpening(HOURS, 9 * 60, DAY_ZERO)).toBeUndefined();
    expect(teamClosedLine(nextOpening(HOURS, SEVEN_PM, DAY_ZERO)!, SEVEN_PM, DAY_ZERO)).toBe("Team closed until 8 am");
    const friday = 4 * DAY + 17 * 60;
    expect(teamClosedLine(nextOpening(HOURS, friday, DAY_ZERO)!, friday, DAY_ZERO)).toBe(
      "Team closed until Mon 9 Nov, 8 am",
    );
  });

  it("is not overdue at 2 am, and is once the team has been open past the limit", () => {
    const configuration = { ...defaultWardConfiguration(), communityTeamHours: { [TEAM]: HOURS } };
    const sent = referral("community_team");
    const night = referralNoReplyWaits(sent, DAY + 2 * 60, configuration, [], DAY_ZERO)[0]!;
    expect(night).toMatchObject({ waitedMinutes: 0, pastLimit: false, closedUntil: DAY + 8 * 60 });
    const late = referralNoReplyWaits(sent, DAY + 13 * 60, configuration, [], DAY_ZERO);
    expect(late[0]).toMatchObject({ pastLimit: true, dueAt: DAY + 10 * 60 });
    expect(noReplyLine(late)).toContain("in open hours");
    const source = { units: [], referrals: [sent], configuration, dayZero: DAY_ZERO };
    expect(silentWardReminderInboxItems(source, DAY + 2 * 60)).toEqual([]);
    expect(silentWardReminderInboxItems(source, DAY + 13 * 60)[0]!.dueAt).toBe(DAY + 10 * 60);
  });

  it("runs as before for a team with no hours entered, and for every ward", () => {
    const configuration = { ...defaultWardConfiguration(), communityTeamHours: { [TEAM]: HOURS } };
    const plain = referralNoReplyWaits(referral("community_team"), DAY + 60, defaultWardConfiguration(), [], DAY_ZERO);
    expect(plain[0]!.waitedMinutes).toBe(6 * 60);
    expect(plain[0]!.closedUntil).toBeUndefined();
    const ward = referralNoReplyWaits(referral("psychiatric_ward"), DAY + 60, configuration, [], DAY_ZERO);
    expect(ward[0]!.waitedMinutes).toBe(6 * 60);
  });

  it("never suggests another ward for a community team, and still does for a ward", () => {
    const rules = defaultWardConfiguration();
    expect(noReplyLine(referralNoReplyWaits(referral("community_team"), DAY + 60, rules, []))).not.toMatch(/ward/iu);
    expect(noReplyLine(referralNoReplyWaits(referral("psychiatric_ward"), DAY + 60, rules, []))).toMatch(
      /another ward/iu,
    );
  });

  it("holds no hours until they are entered, and refuses unlisted teams and impossible times", () => {
    expect(defaultWardConfiguration().communityTeamHours).toBeUndefined();
    const rules = defaultWardConfiguration();
    const wrong = { ...HOURS, week: [{ open: 900, close: 600 }, null, null, null, null, null, null] };
    expect(validateConfiguration({ ...rules, communityTeamHours: { [TEAM]: wrong } })).toBeNull();
    const save = (team: string) =>
      wardFlowReducer(seedWardFlowState(), {
        type: "SET_CONFIGURATION",
        role: "coordinator",
        now: 600,
        payload: { ...rules, communityTeamHours: { [team]: HOURS } },
      });
    expect(save(TEAM).configuration.communityTeamHours).toEqual({ [TEAM]: HOURS });
    expect(save("Typed words").configuration.communityTeamHours).toBeUndefined();
  });

  it("keeps saved hours when the rules are saved or restored, and one team's entry never replaces another's", () => {
    const rules = defaultWardConfiguration();
    const current = { ...rules, communityTeamHours: { [TEAM]: HOURS } };
    const restored = mergeConfiguration(current, rules, current, true);
    expect(restored).toMatchObject({ status: "merged", configuration: { communityTeamHours: { [TEAM]: HOURS } } });
    const second = communityTeamOptions()[1]!;
    expect(mergeCommunityTeamHours({ [TEAM]: HOURS }, { [second]: HOURS }, {})).toEqual({
      [TEAM]: HOURS,
      [second]: HOURS,
    });
    const changed = { ...HOURS, closedDates: [] };
    expect(
      mergeCommunityTeamHours(
        { [TEAM]: changed },
        { [TEAM]: { ...HOURS, closedPublicHolidays: false } },
        {
          [TEAM]: HOURS,
        },
      ),
    ).toBe("conflict");
  });
});

it("uses the actual four-open-hour trigger for repeated acknowledgements at a twelve-hour target", () => {
  const sent = referral("community_team");
  const configuration = {
    ...defaultWardConfiguration(),
    referralDecisionTargetMinutes: 720,
    communityTeamHours: { [TEAM]: HOURS },
  };
  const state = { ...seedWardFlowState(), configuration, referrals: [sent] };
  const now = DAY + 12 * 60;
  const [row] = silentWardReminderInboxItems({ ...state, dayZero: DAY_ZERO }, now);
  expect(row?.since).toBe(now);
  const event = {
    type: "ACKNOWLEDGE_INBOX_ITEM" as const,
    role: "coordinator" as const,
    inboxItemId: row!.id,
    dayZeroMs: DAY_ZERO.getTime(),
    now,
  };
  const once = wardFlowReducer(state, event);
  const twice = wardFlowReducer(once, { ...event, now: now + 1 });
  expect(twice.inboxAcknowledgements[row!.id]).toHaveLength(1);
});

it("ignores ownership and snoozes before the open-hours reminder began", () => {
  const configuration = { ...defaultWardConfiguration(), communityTeamHours: { [TEAM]: HOURS } };
  const source = { ...seedWardFlowState(), configuration, referrals: [referral("community_team")] };
  const now = DAY + 10 * 60 + 1;
  const [row] = silentWardReminderInboxItems({ ...source, dayZero: DAY_ZERO }, now);
  expect(row?.since).toBe(now - 1);
  const inboxItemId = row!.id;
  const old = { at: now - 2, by: "Bed coordinator" };
  const state = {
    ...source,
    inboxOwnership: { [inboxItemId]: [old] },
    inboxSnoozes: {
      [inboxItemId]: [{ ...old, kind: "snoozed" as const, until: now + 20, reason: "awaiting_call_back" as const }],
    },
  };
  const event = { role: "coordinator" as const, now, dayZeroMs: DAY_ZERO.getTime(), inboxItemId };
  const release = { ...event, type: "RELEASE_INBOX_ITEM_OWNERSHIP" as const };
  expect(wardFlowReducer(state, release).inboxOwnership[inboxItemId]).toHaveLength(1);
  expect(wardFlowReducer(state, { ...event, type: "UNSNOOZE_INBOX_ITEM" }).inboxSnoozes[inboxItemId]).toHaveLength(1);
  const taken = wardFlowReducer(state, { ...event, type: "TAKE_INBOX_ITEM_OWNERSHIP" });
  expect(taken.inboxOwnership[inboxItemId]).toHaveLength(2);
  expect(wardFlowReducer(taken, release).inboxOwnership[inboxItemId]).toHaveLength(3);
});

it("round trips closed weekdays and their audit entries without accepting invalid calendars or other null rows", () => {
  const save = (team: string) =>
    wardFlowReducer(seedWardFlowState(), {
      type: "SET_CONFIGURATION",
      role: "coordinator",
      now: SEVEN_PM,
      payload: { ...defaultWardConfiguration(), communityTeamHours: { [team]: HOURS } },
    });
  const saved = JSON.parse(JSON.stringify(save(TEAM)));
  expect(isValidSharedWardFlowState(saved)).toBe(true);
  expect(saved.configuration.communityTeamHours[TEAM].week[6]).toBeNull();
  expect(isValidSharedWardFlowState({ ...saved, unexpected: [null] })).toBe(false);
  expect(
    isValidSharedWardFlowState({
      ...saved,
      configuration: { ...saved.configuration, communityTeamHours: { "Typed words": HOURS } },
    }),
  ).toBe(false);
  saved.configuration.communityTeamHours[TEAM].week[0] = { open: 1000, close: 300 };
  expect(isValidSharedWardFlowState(saved)).toBe(false);
  expect(JSON.stringify(save("Typed words").auditEvents)).not.toContain("Typed words");
});
