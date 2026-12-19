import { describe, expect, it } from "vitest";

import type { WardFlowEvent } from "../src/components/ward-management/ward-flow-events";
import {
  seedWardFlowState,
  wardFlowReducer,
  type WardFlowState,
} from "../src/components/ward-management/ward-flow-reducer";
import { GENERAL_OBSERVATION } from "../src/components/ward-management/ward-observation";
import { NOW_ANCHOR } from "../src/components/ward-management/ward-sites";

/*
 * Review follow-up (19 Dec 2026, item 94's duplicate-journey check): undoing an arrival reopens the
 * journey. Once the person has a newer open bed request, that Undo would give them two open
 * journeys, so it is refused like the ED Undo. Synthetic seed only.
 */
const NOW = NOW_ANCHOR;
const accepted = (before: WardFlowState, after: WardFlowState) => after.rejections.length === before.rejections.length;
const open = (state: WardFlowState, patientId: string) =>
  state.movements.filter((m) => m.patientId === patientId && !m.closure && m.stage !== "arrived");

describe("Undo of an arrival never leaves a person with two open journeys", () => {
  it("refuses the transport Undo once the person has a newer open bed request", () => {
    const seed = seedWardFlowState();
    let found = false;
    for (const movement of seed.movements) {
      if (movement.closure || movement.patientId === undefined || movement.originEdId == null) continue;
      const ready: WardFlowState = {
        ...seed,
        movements: seed.movements.map((candidate) =>
          candidate.id === movement.id ? { ...candidate, transportNeed: { needed: false, at: NOW } } : candidate,
        ),
      };
      const arrived = wardFlowReducer(ready, {
        type: "PATIENT_ARRIVED",
        role: "coordinator",
        now: NOW + 1,
        movementId: movement.id,
      } as WardFlowEvent);
      if (!accepted(ready, arrived)) continue;
      const raised = wardFlowReducer(arrived, {
        type: "RAISE_REFERRAL",
        role: "ed",
        now: NOW + 2,
        edId: movement.originEdId,
        patientId: movement.patientId,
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
      } as never);
      if (!accepted(arrived, raised)) continue;
      found = true;
      expect(open(raised, movement.patientId)).toHaveLength(1);
      const refused = wardFlowReducer(raised, {
        type: "UNDO_TRANSPORT_STEP",
        role: "coordinator",
        now: NOW + 3,
        movementId: movement.id,
      } as WardFlowEvent);
      expect(refused.rejections.at(-1)?.reason).toMatch(/^This has changed since, so it cannot be undone/u);
      expect(refused.movements).toBe(raised.movements);
      expect(open(refused, movement.patientId)).toHaveLength(1);
      break;
    }
    expect(found, "the seed has a journey that can arrive and then a new request for the same person").toBe(true);
  });
});
