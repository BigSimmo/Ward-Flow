import { describe, expect, it } from "vitest";

import { readyBedsNow } from "../src/components/ward-management/ward-bed-states";
import type { WardFlowEvent } from "../src/components/ward-management/ward-flow-events";
import {
  seedWardFlowState,
  wardFlowReducer,
  type WardFlowState,
} from "../src/components/ward-management/ward-flow-reducer";
import { GENERAL_OBSERVATION } from "../src/components/ward-management/ward-observation";
import { NOW_ANCHOR } from "../src/components/ward-management/ward-sites";

/*
 * Item 7 (D-328): "Left the department", "Record no referral" and "Withdraw referral" each come back
 * with the standard ED Undo (UNDO_ED_STEP), restore exactly, and refuse once something later changed.
 * Synthetic seed only.
 */
const NOW = NOW_ANCHOR;

function send(state: WardFlowState, event: WardFlowEvent) {
  const next = wardFlowReducer(state, event);
  expect(next.rejections, event.type).toEqual(state.rejections);
  return next;
}

function undo(movementId: string, role: WardFlowEvent["role"] = "ed", at = NOW + 2): WardFlowEvent {
  return { type: "UNDO_ED_STEP", role, now: at, movementId };
}

function raised() {
  const state = send(seedWardFlowState(), {
    type: "RAISE_REFERRAL",
    role: "ed",
    now: NOW,
    edId: "jhc-ed",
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
  return { state, movementId: state.movements.at(-1)!.id };
}

const KEYS = ["movements", "referrals", "admissions", "units", "bedReleases", "notices"] as const;

/** A revision is a save counter and only ever goes up, so an Undo moves it on; everything else comes back. */
function withoutRevisions(value: unknown): unknown {
  return JSON.parse(JSON.stringify(value), (key, field) => (key === "revision" ? undefined : field));
}

function expectRestored(after: WardFlowState, before: WardFlowState) {
  for (const key of KEYS) expect(withoutRevisions(after[key]), key).toEqual(withoutRevisions(before[key]));
}

describe("item 7: Undo for three ED steps", () => {
  it("Record no referral comes back exactly", () => {
    const { state, movementId } = raised();
    const recorded = send(state, { type: "RECORD_NO_REFERRAL", role: "ed", now: NOW + 1, movementId });
    expect(recorded.movements.find((m) => m.id === movementId)?.referralAbsence).toBeDefined();
    expectRestored(send(recorded, undo(movementId)), state);
  });

  it("Left the department comes back exactly, and refuses after a later change", () => {
    const { state, movementId } = raised();
    const ended = send(state, {
      type: "RECORD_ED_OUTCOME",
      role: "ed",
      now: NOW + 1,
      movementId,
      outcome: "for_community_follow_up",
    });
    const left = send(ended, { type: "RECORD_LEFT_DEPARTMENT", role: "ed", now: NOW + 1, movementId });
    expect(left.movements.find((m) => m.id === movementId)?.leftDepartmentAt).toBe(NOW + 1);
    const back = send(left, undo(movementId));
    expectRestored(back, ended);
    expect(back.movements.find((m) => m.id === movementId)?.leftDepartmentAt).toBeUndefined();
  });

  it("Withdraw referral that released a pulled bed: Undo restores the pull and the counts", () => {
    const seed = seedWardFlowState();
    const pulled = seed.movements.find((m) => m.stage === "pulled" && !m.closure && m.originEdId != null);
    expect(pulled, "the seed holds a pulled ED journey").toBeDefined();
    const unit = () => seed.units.find((u) => u.id === pulled!.acceptedUnitId)!;
    const ready = (s: WardFlowState) =>
      readyBedsNow(
        s.units.find((u) => u.id === unit().id)!,
        s.admissions,
        s.bedReleases,
        [...s.movements, ...s.referrals],
      );
    const withdrawn = send(seed, {
      type: "WITHDRAW_REFERRAL",
      role: "coordinator",
      now: NOW + 1,
      movementId: pulled!.id,
    });
    expect(withdrawn.movements.find((m) => m.id === pulled!.id)?.closure).toBeDefined();
    const back = send(withdrawn, undo(pulled!.id, "coordinator"));
    expectRestored(back, seed);
    expect(back.movements.find((m) => m.id === pulled!.id)?.stage).toBe("pulled");
    expect(ready(back)).toBe(ready(seed));
  });

  it("Withdraw referral Undo refuses once the movement changed since", () => {
    const seed = seedWardFlowState();
    const live = seed.movements.find((m) => !m.closure && m.originEdId != null && m.referredUnitIds.length > 0);
    expect(live, "the seed holds an ED journey with a live ward request").toBeDefined();
    const withdrawn = send(seed, {
      type: "WITHDRAW_REFERRAL",
      role: "coordinator",
      now: NOW + 1,
      movementId: live!.id,
    });
    const later: WardFlowState = {
      ...withdrawn,
      movements: withdrawn.movements.map((m) => (m.id === live!.id ? { ...m, flaggedUrgent: !m.flaggedUrgent } : m)),
    };
    const refused = wardFlowReducer(later, undo(live!.id, "coordinator"));
    expect(refused.rejections.at(-1)?.reason).toMatch(/changed since/);
    expect(refused.movements).toBe(later.movements);
  });
});
