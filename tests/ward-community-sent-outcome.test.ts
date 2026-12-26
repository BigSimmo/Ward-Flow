import { describe, expect, it } from "vitest";

import { sentAnswer, sentMatches } from "@/components/ward-management/community/community-sent-referrals";
import { wardPlaceLookup } from "@/components/ward-management/ward-access-places";
import { scopeWardFlowState } from "@/components/ward-management/ward-access-state";
import { seedWardFlowState, wardFlowReducer, type WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { GENERAL_OBSERVATION } from "@/components/ward-management/ward-observation";
import { communitySentView } from "@/components/ward-management/ward-referral-visibility";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

import { FIXTURE_HISTORY } from "./helpers/ward-referral-history";

/**
 * PJ-06 (Q26, D-497 item 2, Josh, 26 Dec 2026): the community team that sent a person to an ED reads
 * how it ended, by date, through the ED's own bed request. Synthetic data only.
 */
const NOW = NOW_ANCHOR;
const ED_ID = "jhc-ed";
const TEAM = "Midland Community Team";
const DAY = 24 * 60;
const DAY_ZERO = new Date("2026-12-25T16:00:00Z");
const WARD = seedWardFlowState().units.find((unit) => unit.id === "scgh-adult-open")!;

type Event = Parameters<typeof wardFlowReducer>[1];
function run(state: WardFlowState, ...events: Event[]): WardFlowState {
  return events.reduce((carried, event) => {
    const next = wardFlowReducer(carried, event);
    expect(next.rejections.slice(carried.rejections.length).map((row) => row.reason)).toEqual([]);
    return next;
  }, state);
}

/** What the sending team's own copy of the board says, never the whole record. */
function row(state: WardFlowState, id: string) {
  const { scoped } = scopeWardFlowState(
    state,
    { role: "community", scope: { kind: "team", teamName: TEAM } },
    { now: NOW, places: wardPlaceLookup(state.units) },
  );
  return communitySentView(scoped.referrals, scoped.movements).sent.find((sent) => sent.id === id)!;
}
const text = (state: WardFlowState, id: string) => sentAnswer(row(state, id), DAY_ZERO).text;

function bedRequestFromReferral() {
  const seeded = seedWardFlowState();
  const start: WardFlowState = {
    ...seeded,
    units: seeded.units.map((unit) =>
      unit.id === WARD.id ? { ...unit, allocatable: { ...unit.allocatable, value: 3, open: 3, locked: 0 } } : unit,
    ) as WardFlowState["units"],
  };
  const sent = run(start, {
    type: "RECEIVE_REFERRAL",
    role: "community",
    now: NOW,
    ageBand: "Adult",
    destinations: [{ kind: "emergency_department", edId: ED_ID, purpose: "psychiatric_review" }],
    homeRegion: "Perth Metropolitan",
    suburb: { kind: "named", name: "Armadale" },
    source: "community",
    urgency: 2,
    originSiteCode: "SCGH",
    sendingTeamName: TEAM,
    transportNeeded: false,
    ...FIXTURE_HISTORY,
  });
  const id = sent.referrals.at(-1)!.id;
  const arrived = run(sent, { type: "RECORD_ARRIVED_IN_DEPARTMENT", role: "ed", now: NOW + 5, referralId: id });
  const raised = run(arrived, {
    type: "RAISE_REFERRAL",
    role: "ed",
    now: NOW + 10,
    edId: ED_ID,
    referralId: id,
    draft: {
      cohort: "Adult",
      security: "Open",
      sex: "Female",
      gender: "Female",
      observation: GENERAL_OBSERVATION,
      highAcuity: false,
      legalStatus: "Voluntary",
      urgency: 2,
      legalFormCode: null,
    },
  });
  const movementId = raised.movements.at(-1)!.id;
  const asked = run(raised, {
    type: "REFER_TO_UNITS",
    role: "coordinator",
    now: NOW + 15,
    movementId,
    unitIds: [WARD.id],
    overrideReason: "The bed information is known to be out of date",
  });
  return { sent, arrived, raised, asked, id, movementId };
}
const ward = { role: "ward" as const, unitId: WARD.id, actingUnitId: WARD.id };

describe("PJ-06: the Sent list follows the referral to its outcome", () => {
  it("says the ED closed its review, then waits again while the bed request is open", () => {
    const { sent, arrived, raised, asked, id } = bedRequestFromReferral();
    // FE-37 (D-686): it names who it waits on. The ED was asked, so it is no secret; a ward never is.
    expect(text(sent, id)).toBe("Waiting on Emergency department (for psychiatric review).");
    expect(text(arrived, id)).toBe("Closed by the emergency department 26 Dec.");
    expect(text(raised, id)).toBe("Waiting for an answer.");
    expect(text(asked, id)).toBe("Waiting for an answer.");
    expect(sentMatches(row(asked, id), "waiting")).toBe(true);
  });

  it("gives a ward's decline by date only", () => {
    const { asked, id, movementId } = bedRequestFromReferral();
    const declined = run(asked, {
      type: "DECLINE",
      ...ward,
      now: NOW + DAY,
      movementId,
      reason: "acuity_mix",
    } as Event);
    expect(text(declined, id)).toBe("Declined 27 Dec.");
    expect(JSON.stringify(row(declined, id))).not.toMatch(/acuity/i);
  });

  it("gives the acceptance and the admission by date, and never names the ward", () => {
    const { asked, id, movementId } = bedRequestFromReferral();
    const accepted = run(asked, {
      type: "ACCEPT_IN_PRINCIPLE",
      ...ward,
      now: NOW + DAY,
      movementId,
      overrideReason: "The bed information is known to be out of date",
    });
    expect(text(accepted, id)).toBe("Accepted 27 Dec.");
    const admitted = {
      ...accepted,
      movements: accepted.movements.map((movement) =>
        movement.id === movementId
          ? {
              ...movement,
              stage: "arrived" as const,
              closure: { at: NOW + 2 * DAY, outcome: "arrived" as const, reason: "The patient arrived" },
            }
          : movement,
      ),
    };
    expect(text(admitted, id)).toBe("Admitted 28 Dec.");
    expect(sentMatches(row(admitted, id), "answered")).toBe(true);
    for (const state of [accepted, admitted]) {
      const words = JSON.stringify(row(state, id));
      expect(words).not.toContain(WARD.id);
      expect(words).not.toContain(WARD.name);
    }
  });
});
