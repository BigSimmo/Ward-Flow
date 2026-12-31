// D-675 and D-677 (Josh, 26 Dec 2026): one rule for whose job is next, and a wait-listed person is
// not still waiting on a ward's answer.
import { describe, expect, it } from "vitest";

import { causeOf } from "@/components/ward-management/delays/delays-derivations";
import { nextStep, toHandoverRow } from "@/components/ward-management/handover/handover-model";
import { movementNextStep } from "@/components/ward-management/movements/movement-next-step";
import { nextStepLine } from "@/components/ward-management/patients/patient-next-line";
import { silentWardReminderInboxItems } from "@/components/ward-management/ward-act-now-items";
import { GENDER_PLACEMENT_REASONS } from "@/components/ward-management/ward-change-reasons";
import { DEFAULT_DUE_SOON_THRESHOLDS } from "@/components/ward-management/ward-clock";
import { defaultWardConfiguration } from "@/components/ward-management/ward-configuration";
import { decisionTargetInboxItems, decisionTargetReading } from "@/components/ward-management/ward-decision-targets";
import { isOpen } from "@/components/ward-management/ward-derivations";
import { seedWardFlowState, wardFlowReducer } from "@/components/ward-management/ward-flow-reducer";
import type { Movement, Referral } from "@/components/ward-management/ward-model";
import { SILENT_WARD_SECOND_REMINDER_MINUTES } from "@/components/ward-management/ward-operational-defaults";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

const state = seedWardFlowState();
const configuration = defaultWardConfiguration();
const base = state.movements.find((movement) => movement.id === "WF-012")!;
const WARDS = state.units.slice(0, 3).map((unit) => unit.id);

function reviewing(listed: string[]): Movement {
  return {
    ...base,
    closure: undefined,
    escalation: undefined,
    acceptedUnitId: undefined,
    stage: "destination_review",
    referredAt: NOW_ANCHOR - 300,
    referredUnitIds: WARDS,
    declines: [],
    withdrawnReferrals: [],
    waitlistedUnitIds: listed,
    referralAnswerHistory: listed.map((unitId) => ({ unitId, at: NOW_ANCHOR - 200, answer: "waitlisted" as const })),
  };
}
const handover = (movement: Movement) =>
  toHandoverRow(movement, state.units, state.patients, state.referrals, [], undefined, NOW_ANCHOR);

describe("one rule for whose job is next (D-675)", () => {
  it("Handover names who Movements names, for every open journey", () => {
    for (const movement of state.movements.filter(isOpen)) {
      const owner = movementNextStep(movement, NOW_ANCHOR)?.owner;
      expect(handover(movement).owner.replace("Bed coordinator", "Coordinator"), movement.id).toBe(owner);
    }
  });

  it("a pull that ran out and a diverted journey are the coordinator's", () => {
    const pulled = { ...reviewing([]), stage: "pulled", acceptedUnitId: WARDS[0], pullExpiresAt: NOW_ANCHOR - 1 };
    expect(movementNextStep(pulled as Movement, NOW_ANCHOR)).toMatchObject({
      label: "Move or release",
      owner: "Coordinator",
    });
    const diverted = { ...pulled, stage: "moving", transport: { diversion: { place: "Another ED", at: 1 } } };
    expect(movementNextStep(diverted as unknown as Movement, NOW_ANCHOR)?.owner).toBe("Coordinator");
  });
});

describe("wait-listed by every ward asked (D-677)", () => {
  const every = reviewing(WARDS);
  const two = reviewing(WARDS.slice(0, 2));

  it("the next step is to ask more wards, on Movements, Handover and Waiting", () => {
    expect(movementNextStep(every)).toEqual({
      label: "Wait-listed by 3 wards",
      action: "Ask more wards",
      owner: "Coordinator",
      kind: "refer",
    });
    expect(nextStep(handover(every), NOW_ANCHOR, NOW_ANCHOR, () => 0).text).toContain(
      "Wait-listed by 3 wards. Ask more wards",
    );
    expect(causeOf(every, state.units, NOW_ANCHOR, DEFAULT_DUE_SOON_THRESHOLDS)).not.toBe("awaiting_ward_answer");
  });

  it("no answer clock or late alert runs, but one ward yet to answer keeps both", () => {
    expect(decisionTargetReading(every, NOW_ANCHOR, configuration)).toBeUndefined();
    expect(decisionTargetInboxItems([every], NOW_ANCHOR, configuration)).toEqual([]);
    expect(movementNextStep(two)?.label).toBe("Ward answer");
    expect(decisionTargetInboxItems([two], NOW_ANCHOR, configuration)[0]?.title).toBe("Referral decision overdue");
    expect(nextStep(handover(two), NOW_ANCHOR, NOW_ANCHOR, () => 0).text).toContain(
      `Chase ${state.units[2]!.name} for a decision`,
    );
  });

  it("the 4 hour reminder skips a ward that wait-listed them and keeps a silent one", () => {
    const askedAt = NOW_ANCHOR - SILENT_WARD_SECOND_REMINDER_MINUTES;
    const arm = (unitId: string, waitlistedAt?: number) => ({
      state: "queued",
      destination: { kind: "psychiatric_ward", unitId },
      referredAt: askedAt,
      ...(waitlistedAt === undefined ? {} : { waitlistedAt }),
    });
    const rows = (destinations: unknown[]) =>
      silentWardReminderInboxItems(
        {
          units: state.units,
          configuration,
          referrals: [{ id: "RF-S", raisedAt: askedAt, destinations } as unknown as Referral],
        },
        NOW_ANCHOR,
      );
    expect(rows([arm(WARDS[0]!, askedAt + 5)])).toHaveLength(0);
    expect(rows([arm(WARDS[0]!, askedAt + 5), arm(WARDS[1]!)])[0]?.title).toContain(state.units[1]!.name);
  });

  it("a ward asked after every other wait-listed them starts its own clock", () => {
    const unitId = "rph-adult-secure";
    const other = state.units.find((unit) => unit.id !== unitId)!.id;
    const listed = {
      ...reviewing([other]),
      referredUnitIds: [other],
      referralDecisionOpenedAt: NOW_ANCHOR - 300,
    };
    const next = wardFlowReducer(
      {
        ...state,
        units: state.units.map((unit) =>
          unit.id === unitId
            ? {
                ...unit,
                empty: { ...unit.empty, value: 6, confirmedAt: NOW_ANCHOR },
                allocatable: { ...unit.allocatable, value: 6, confirmedAt: NOW_ANCHOR },
              }
            : unit,
        ),
        movements: state.movements.map((movement) => (movement.id === base.id ? listed : movement)),
      },
      {
        type: "REFER_TO_UNITS",
        role: "coordinator",
        now: NOW_ANCHOR,
        movementId: base.id,
        unitIds: [unitId],
        genderPlacementReason: GENDER_PLACEMENT_REASONS[0],
        genderPlacementChecked: true,
      } as never,
    );
    const after = next.movements.find((movement) => movement.id === base.id)!;
    expect(after.referredUnitIds).toContain(unitId);
    expect(after.referralDecisionOpenedAt).toBe(NOW_ANCHOR);
    expect(decisionTargetReading(after, NOW_ANCHOR + 1, configuration)?.overdue).toBe(false);
  });
});

describe("Handover and Movements name the same next step (REG-59, R2-7-08)", () => {
  const asking: Movement = { ...reviewing([]), stage: "placement_requested", referredUnitIds: [] };
  const words = (movement: Movement, noEligibleWard = false) =>
    nextStep({ ...handover(movement), noEligibleWard }, NOW_ANCHOR, NOW_ANCHOR, () => 0).text;

  it("says Record escalation on both when no ward suits", () => {
    expect(movementNextStep(asking, NOW_ANCHOR, true)).toMatchObject({
      label: "Record escalation",
      owner: "Coordinator",
      kind: "escalate",
    });
    expect(words(asking, true)).toContain("Record escalation");
  });

  it("says Escalate on both once every ward asked has declined", () => {
    const declined: Movement = {
      ...reviewing([]),
      referredUnitIds: [],
      declines: [{ unitId: WARDS[0]!, reason: "no_suitable_bed" as const, at: NOW_ANCHOR - 100 }],
    };
    expect(movementNextStep(declined, NOW_ANCHOR)?.label).toBe("Escalate");
    expect(words(declined)).toContain("Escalate, 1 declined");
  });

  it("never reads as if the desk chosen at escalation was told", () => {
    const escalated: Movement = {
      ...asking,
      stage: "destination_review",
      escalation: { at: NOW_ANCHOR - 10, triedUnitIds: [], contact: "State bed coordination desk" },
    };
    expect(movementNextStep(escalated, NOW_ANCHOR)?.label).toBe("Ring: escalation recorded only");
    const line = nextStepLine([], escalated, NOW_ANCHOR, undefined, undefined);
    expect(line).toBe("Next step: Ring State bed desk, escalation recorded only");
  });
});
