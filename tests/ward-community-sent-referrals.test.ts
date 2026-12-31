import { describe, expect, it } from "vitest";

import { COMMUNITY_TEAM_PAGES } from "@/components/ward-management/community/community-derivations";
import {
  referralsSentByTeam,
  sentAnswer,
  sentAskedFor,
  sentMatches,
  sentToLine,
} from "@/components/ward-management/community/community-sent-referrals";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import type { Referral, ReferralAddressing } from "@/components/ward-management/ward-model";
import { communitySentView } from "@/components/ward-management/ward-referral-visibility";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

/**
 * Fix plan item 17 (D-74): a community team sees the referrals it sent and each place's answer.
 * Synthetic data only.
 */

const TEAM = COMMUNITY_TEAM_PAGES[0];
const OTHER_TEAM = COMMUNITY_TEAM_PAGES[1];
const WARD_A = "scgh-adult-open";

const SEED_REFERRAL = seedWardFlowState().referrals[0];

/** A named ward destination with every bed question answered, as `RECEIVE_REFERRAL` requires. */
function ward(unitId: string) {
  return {
    kind: "psychiatric_ward" as const,
    unitId,
    sex: "Female" as const,
    secureBedNeeded: false,
    involuntaryBedNeeded: false,
    highAcuityNursingNeeded: false,
  };
}

/** The sending team's view of one referral, as the provider builds it. */
function communitySentReferral(referral: Referral) {
  return communitySentView([referral]).sent[0];
}

/** A seeded referral re-sourced as a community referral to one ward. Plain data, no reducer: this
 *  file tests what the team page derives from a referral, not how one is raised. */
function sentReferral(sendingTeamName: string | undefined, id = "RF-SENT-1"): Referral {
  const rest: Referral = { ...SEED_REFERRAL };
  delete rest.sendingTeamName;
  return {
    ...rest,
    id,
    source: "community",
    raisedAt: NOW_ANCHOR,
    destinations: [{ destination: ward(WARD_A), state: "queued" }],
    ...(sendingTeamName !== undefined ? { sendingTeamName } : {}),
  };
}

function withAnswers(referral: Referral, destinations: ReferralAddressing[]): Referral {
  return { ...referral, destinations };
}

describe("community team: referrals it sent", () => {
  it("lists only this team's referrals, matching the name the way the desk scope does", () => {
    const own = sentReferral(TEAM.name);
    const ownUpperCase = { ...sentReferral(TEAM.name.toUpperCase(), "RF-SENT-CASE"), raisedAt: own.raisedAt + 5 };
    const other = sentReferral(OTHER_TEAM.name, "RF-SENT-OTHER");
    const sent = referralsSentByTeam(communitySentView([own, other, ownUpperCase]).sent, TEAM);
    expect(sent.map((referral) => referral.id)).toEqual([ownUpperCase.id, own.id]);
  });

  it("counts older community referrals that name no sending team, and lists none of them", () => {
    const unnamed = sentReferral(undefined);
    expect(communitySentView([unnamed])).toEqual({ sent: [], unattributed: 1 });
  });

  it("ignores referrals from other sources, even with a team name on them", () => {
    const fromEd = { ...sentReferral(TEAM.name), source: "ed_medical" } as Referral;
    expect(communitySentView([fromEd])).toEqual({ sent: [], unattributed: 0 });
  });

  it("shows each place's answer, and the referral as accepted once one ward accepts", () => {
    const base = sentReferral(TEAM.name);
    const accepted = withAnswers(base, [
      { destination: ward(WARD_A), state: "accepted", decidedAt: NOW_ANCHOR },
      { destination: ward("rph-adult-secure"), state: "cancelled", decidedAt: NOW_ANCHOR },
    ]);
    const projected = communitySentReferral(accepted);
    expect(projected?.state).toBe("accepted");
    expect(projected?.addressings).toEqual([
      { destination: ward(WARD_A), state: "accepted", answer: "Accepted.", open: false },
      {
        destination: ward("rph-adult-secure"),
        state: "cancelled",
        answer: "Cancelled — this referral was accepted somewhere else.",
        open: false,
      },
    ]);
  });

  it("never carries a decline reason", () => {
    const declined = withAnswers(sentReferral(TEAM.name), [
      { destination: ward(WARD_A), state: "declined", decidedAt: NOW_ANCHOR, declineReason: "no_suitable_bed" },
    ]);
    expect(communitySentReferral(declined)?.addressings[0]?.answer).toBe("Declined.");
  });

  it("carries no field beyond what the sending team may read", () => {
    const projected = communitySentReferral(sentReferral(TEAM.name));
    expect(Object.keys(projected ?? {}).sort()).toEqual([
      "addressings",
      // FE-19 (clinical sitting 26 Dec 2026): the level now, the level first sent, and whether it still waits.
      "firstUrgency",
      "id",
      "outcome",
      "patientId",
      "raisedAt",
      "sendingTeamName",
      "state",
      "urgency",
      "waiting",
      "withdrawn",
    ]);
  });
});

/** D-77 group A: the Sent tab's columns and filters, in the words the team reads. */
describe("community team: the Sent tab's wording", () => {
  const DAY_ZERO = new Date("2026-12-25T16:00:00Z");
  const secureWard = { ...ward("rph-adult-secure"), secureBedNeeded: true };
  const project = (destinations: ReferralAddressing[]) =>
    communitySentReferral(withAnswers(sentReferral(TEAM.name), destinations))!;

  it("names what was asked for once per kind, and a secure bed as secure", () => {
    const sent = project([
      { destination: ward(WARD_A), state: "queued" },
      { destination: secureWard, state: "queued" },
    ]);
    expect(sentAskedFor(sent)).toBe("Ward bed and Ward bed, locked");
    expect(sentToLine(sent)).toBe("Asked 2 wards");
  });

  it("names the one place when only one was asked, never by its id", () => {
    const line = sentToLine(project([{ destination: ward(WARD_A), state: "queued" }]));
    expect(line).toMatch(/^Asked /);
    expect(line).not.toContain(WARD_A);
  });

  it("answers waiting, part declined, accepted and declined everywhere, and filters on them", () => {
    const waiting = project([{ destination: ward(WARD_A), state: "queued" }]);
    const partDeclined = project([
      { destination: ward(WARD_A), state: "declined", decidedAt: NOW_ANCHOR },
      { destination: secureWard, state: "queued" },
    ]);
    const accepted = project([{ destination: ward(WARD_A), state: "accepted", decidedAt: NOW_ANCHOR }]);
    const declined = project([{ destination: ward(WARD_A), state: "declined", decidedAt: NOW_ANCHOR }]);

    expect(sentAnswer(waiting, DAY_ZERO)).toEqual({ text: "Waiting on a ward.", tone: "waiting" });
    expect(sentAnswer(partDeclined, DAY_ZERO)).toEqual({
      text: "Declined by 1. Waiting on a ward.",
      tone: "declined",
    });
    // PJ-06: what happened and its date, never which ward or why.
    expect(sentAnswer(accepted, DAY_ZERO)).toEqual({ text: "Accepted 26 Dec.", tone: "accepted" });
    expect(sentAnswer(declined, DAY_ZERO)).toEqual({ text: "Declined 26 Dec.", tone: "declined" });

    // A community team's acceptance does not settle the referral while a ward is still open, so the
    // answer and the filters agree that it is waiting.
    const teamAcceptedWardOpen = project([
      {
        destination: { kind: "community_team", teamName: "Synthetic Team" },
        state: "accepted",
        decidedAt: NOW_ANCHOR,
      },
      { destination: ward(WARD_A), state: "queued" },
    ]);
    expect(sentAnswer(teamAcceptedWardOpen, DAY_ZERO)).toEqual({ text: "Waiting on a ward.", tone: "waiting" });
    expect(sentMatches(teamAcceptedWardOpen, "waiting")).toBe(true);

    const all = [waiting, partDeclined, accepted, declined];
    expect(all.filter((sent) => sentMatches(sent, "waiting"))).toEqual([waiting, partDeclined]);
    expect(all.filter((sent) => sentMatches(sent, "answered"))).toEqual([accepted, declined]);
    expect(all.filter((sent) => sentMatches(sent, "all"))).toEqual(all);
  });
});
