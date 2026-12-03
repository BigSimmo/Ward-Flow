// D-332 item 6 (reliability audit D-O2/T2): wards run near 100% occupancy, so most referrals go to a
// ward with no bed free. With every ward full and 20 community referrals queued, each ward can be
// asked and can accept "wait for a bed" (D-328) with no refusal, and no answer creates a bed.
import { describe, expect, it } from "vitest";

import { acceptsWaitingForBed, referralEligibility } from "../src/components/ward-management/ward-eligibility";
import {
  seedWardFlowState,
  wardFlowReducer,
  type WardFlowState,
} from "../src/components/ward-management/ward-flow-reducer";
import { referralState } from "../src/components/ward-management/ward-referrals";
import { unitCapacity } from "../src/components/ward-management/ward-derivations-transport";
import { NOW_ANCHOR } from "../src/components/ward-management/ward-sites";
import { FIXTURE_HISTORY } from "./helpers/ward-referral-history";

const NOW = NOW_ANCHOR;
const REFERRALS = 20;

function fullNetwork(): WardFlowState {
  const base = seedWardFlowState("standard", { workedExamples: true });
  return {
    ...base,
    units: base.units.map((unit) => ({
      ...unit,
      empty: { ...unit.empty, value: 0 },
      allocatable: { ...unit.allocatable, value: 0 },
      allocatableLocked: 0,
    })),
  };
}

const request = (unitId: string) =>
  ({
    kind: "psychiatric_ward",
    unitId,
    sex: "Female",
    gender: "Female",
    secureBedNeeded: false,
    involuntaryBedNeeded: false,
    highAcuityNursingNeeded: false,
  }) as const;

describe("every ward full, 20 queued referrals", () => {
  it("lets each be asked and accepted to wait for a bed, with no refusal and no bed created", () => {
    let state = fullNetwork();
    for (const unit of state.units) expect(unit.allocatable.value).toBe(0);
    const figures = (s: WardFlowState) => s.units.map((u) => [u.id, unitCapacity(u, s.bedReleases)]);
    const before = figures(state);

    // Wards that fit an adult woman on every check except the missing bed.
    const probe = {
      ...request("x"),
    };
    const waiting = state.units.filter((unit) => {
      const verdict = referralEligibility(
        { ageBand: "Adult", homeRegion: "Perth Metropolitan", urgency: 2 } as never,
        { ...probe, unitId: unit.id },
        unit,
        NOW,
      );
      return acceptsWaitingForBed(verdict);
    });
    expect(waiting.length, "the full network must hold wards a person fits but for the bed").toBeGreaterThan(2);

    for (let index = 0; index < REFERRALS; index += 1) {
      const first = waiting[index % waiting.length]!;
      const second = waiting[(index + 1) % waiting.length]!;
      state = wardFlowReducer(state, {
        type: "RECEIVE_REFERRAL",
        role: "community",
        now: NOW,
        ageBand: "Adult",
        destinations: [request(first.id)],
        homeRegion: "Perth Metropolitan",
        suburb: { kind: "named", name: "Armadale" },
        source: "community",
        urgency: 2,
        originSiteCode: "SCGH",
        transportNeeded: false,
        ...FIXTURE_HISTORY,
      });
      expect(state.rejections, `referral ${index + 1} was refused at the front door`).toEqual([]);
      const created = state.referrals.at(-1)!;
      expect(referralState(created)).toBe("queued");

      const asked = wardFlowReducer(state, {
        type: "ASK_MORE_WARDS",
        role: "coordinator",
        now: NOW,
        referralId: created.id,
        unitIds: [second.id],
      });
      expect(asked.rejections, `asking ${second.name} was refused`).toEqual(state.rejections);
      state = asked;

      const accepted = wardFlowReducer(state, {
        type: "ACCEPT_REFERRAL",
        destinationKind: "psychiatric_ward",
        role: "coordinator",
        now: NOW,
        referralId: created.id,
        unitId: first.id,
      });
      expect(accepted.rejections, `${first.name} could not accept and wait for a bed`).toEqual(state.rejections);
      expect(referralState(accepted.referrals.find((r) => r.id === created.id)!)).toBe("accepted");
      state = accepted;
    }

    expect(state.referrals.length).toBeGreaterThanOrEqual(REFERRALS);
    // No answer created a bed: every capacity figure is as it was.
    expect(figures(state)).toEqual(before);
    for (const unit of state.units) expect(unit.allocatable.value).toBe(0);
  });
});
