import { describe, expect, it } from "vitest";

import { readyBedsNow } from "../src/components/ward-management/ward-bed-states";
import type { WardFlowEvent } from "../src/components/ward-management/ward-flow-events";
import {
  seedWardFlowState,
  wardFlowReducer,
  type WardFlowState,
} from "../src/components/ward-management/ward-flow-reducer";
import type { Movement } from "../src/components/ward-management/ward-model";
import { GENERAL_OBSERVATION } from "../src/components/ward-management/ward-observation";
import { NOW_ANCHOR } from "../src/components/ward-management/ward-sites";
import { WITHDRAWN_NOTICE_PREFIX } from "../src/components/ward-management/ward-undo";

/*
 * Item 94 (D-471, Josh's clinical sign-off 19 Dec 2026): "Record outcome" keeps its second question
 * and gains the standard ED Undo (UNDO_ED_STEP). Josh's conditions, pinned here on the engine:
 *   1. a clean Undo puts the journey, its ward requests, a pulled bed and its stay, the ward's count
 *      and an uncollected transport job back exactly;
 *   2. once another desk has changed any of them, the whole Undo is refused with the usual
 *      "This has changed since" reason and nothing moves;
 *   3. nothing is orphaned: every record the restored journey names exists, the step's notices are
 *      withdrawn (a read one stays, marked "Withdrawn"), and no record names something that is gone.
 * Synthetic seed only.
 */
const NOW = NOW_ANCHOR;

function send(state: WardFlowState, event: WardFlowEvent) {
  const next = wardFlowReducer(state, event);
  expect(next.rejections.at(-1)?.reason, event.type).toBe(state.rejections.at(-1)?.reason);
  expect(next.rejections.length, event.type).toBe(state.rejections.length);
  return next;
}

const outcome = (movementId: string, now = NOW + 1): WardFlowEvent => ({
  type: "RECORD_ED_OUTCOME",
  role: "ed",
  now,
  movementId,
  outcome: "for_community_follow_up",
});

const undo = (movementId: string, now = NOW + 2): WardFlowEvent => ({
  type: "UNDO_ED_STEP",
  role: "ed",
  now,
  movementId,
});

/** Every slice a Record outcome can touch, compared without the revision counters an Undo moves on. */
const KEYS = [
  "movements",
  "referrals",
  "admissions",
  "units",
  "bedReleases",
  "leaveBeds",
  "plannedAdmissions",
  "patients",
  "carerCallbacks",
  "handedItems",
  "staffRequests",
] as const;
const withoutRevisions = (value: unknown): unknown =>
  JSON.parse(JSON.stringify(value ?? null), (key, field) => (key === "revision" ? undefined : field));

/** Open ED journeys the outcome is accepted for (a patient in transit is refused: STOP_TRANSPORT). */
function endable(seed: WardFlowState): Movement[] {
  return seed.movements.filter((movement) => {
    if (movement.closure || movement.originEdId == null) return false;
    const ended = wardFlowReducer(seed, outcome(movement.id));
    return ended.rejections.length === seed.rejections.length;
  });
}

const readyOn = (state: WardFlowState, unitId: string) =>
  readyBedsNow(
    state.units.find((unit) => unit.id === unitId)!,
    state.admissions,
    state.bedReleases,
    [...state.movements, ...state.referrals],
  );

/** Records the restored world names that are not there: a journey's stay, a notice's journey. */
function orphans(state: WardFlowState): string[] {
  const movements = new Set<string>(state.movements.map((movement) => movement.id));
  const admissions = new Set(state.admissions.map((admission) => admission.id));
  const units = new Set(state.units.map((unit) => unit.id));
  const missing: string[] = [];
  for (const movement of state.movements) {
    if (movement.admissionId !== undefined && !admissions.has(movement.admissionId))
      missing.push(`${movement.id} names stay ${movement.admissionId}`);
    if (movement.acceptedUnitId !== undefined && !units.has(movement.acceptedUnitId))
      missing.push(`${movement.id} names ward ${movement.acceptedUnitId}`);
    for (const unitId of movement.referredUnitIds)
      if (!units.has(unitId)) missing.push(`${movement.id} asks ward ${unitId}`);
  }
  for (const notice of state.notices) {
    const about = notice.about as { movementId?: string } | undefined;
    if (about?.movementId !== undefined && !movements.has(about.movementId))
      missing.push(`notice ${notice.id} names ${about.movementId}`);
  }
  return missing;
}

describe("item 94: Record outcome with the standard Undo", () => {
  it("covers each kind of journey an outcome can end, so the checks below are not vacuous", () => {
    const stages = new Set(endable(seedWardFlowState()).map((movement) => movement.stage));
    for (const stage of [
      "placement_requested",
      "destination_review",
      "accepted_awaiting_bed",
      "pulled",
      "handover_ready",
    ])
      expect(stages, stage).toContain(stage);
  });

  it("a clean Undo puts every record back exactly, for every journey the outcome can end", () => {
    const seed = seedWardFlowState();
    for (const movement of endable(seed)) {
      const ended = send(seed, outcome(movement.id));
      expect(ended.movements.find((m) => m.id === movement.id)?.closure, movement.id).toBeDefined();
      const back = send(ended, undo(movement.id));
      for (const key of KEYS)
        expect(withoutRevisions(back[key]), `${movement.id}: ${key}`).toEqual(withoutRevisions(seed[key]));
      // Nobody read the notices yet, so the Undo takes them back whole.
      expect(back.notices, `${movement.id}: notices`).toEqual(seed.notices);
      // The step's record is spent, so a second Undo has nothing to take back.
      const again = wardFlowReducer(back, undo(movement.id, NOW + 3));
      expect(again.rejections.length, `${movement.id}: second Undo`).toBe(back.rejections.length + 1);
    }
  });

  it("restores the ward requests, the pulled bed and the transport job the outcome ended", () => {
    const seed = seedWardFlowState();
    const journeys = endable(seed);
    const asked = journeys.find((movement) => movement.referredUnitIds.length >= 2)!;
    const pulled = journeys.find((movement) => movement.stage === "pulled" && movement.admissionId !== undefined)!;
    const booked = journeys.find(
      (movement) => movement.transport !== undefined && movement.transport.cancelledAt === undefined,
    )!;
    expect([asked, pulled, booked].every(Boolean), "the seed holds each kind").toBe(true);

    const askedEnded = send(seed, outcome(asked.id));
    expect(askedEnded.movements.find((m) => m.id === asked.id)?.referredUnitIds).toEqual([]);
    const askedBack = send(askedEnded, undo(asked.id));
    expect(askedBack.movements.find((m) => m.id === asked.id)?.referredUnitIds).toEqual(asked.referredUnitIds);

    const pulledEnded = send(seed, outcome(pulled.id));
    expect(
      pulledEnded.admissions.some((a) => a.id === pulled.admissionId),
      "the pulled stay is released",
    ).toBe(false);
    expect(readyOn(pulledEnded, pulled.acceptedUnitId!)).toBe(readyOn(seed, pulled.acceptedUnitId!) + 1);
    const pulledBack = send(pulledEnded, undo(pulled.id));
    expect(pulledBack.movements.find((m) => m.id === pulled.id)).toMatchObject({
      stage: "pulled",
      admissionId: pulled.admissionId,
      acceptedUnitId: pulled.acceptedUnitId,
    });
    expect(
      pulledBack.admissions.some((a) => a.id === pulled.admissionId),
      "the pulled stay is back",
    ).toBe(true);
    expect(readyOn(pulledBack, pulled.acceptedUnitId!)).toBe(readyOn(seed, pulled.acceptedUnitId!));

    const bookedEnded = send(seed, outcome(booked.id));
    expect(bookedEnded.movements.find((m) => m.id === booked.id)?.transport?.cancelledAt).toBeDefined();
    const bookedBack = send(bookedEnded, undo(booked.id));
    expect(bookedBack.movements.find((m) => m.id === booked.id)?.transport).toEqual(booked.transport);
  });

  it("refuses the whole Undo, and moves nothing, once the journey has changed since", () => {
    const seed = seedWardFlowState();
    const pulled = endable(seed).find((movement) => movement.stage === "pulled")!;
    const stay = seed.admissions.find((admission) => admission.id === pulled.admissionId)!;
    expect(stay.bedNumber, "the pulled stay names its bed").toBeDefined();
    const ended = send(seed, outcome(pulled.id));
    // The ward closes the bed the outcome freed: the outcome's ward record has moved on since.
    const later = send(ended, {
      type: "SET_BED_CLOSED",
      role: "ward",
      now: NOW + 2,
      unitId: pulled.acceptedUnitId!,
      actingUnitId: pulled.acceptedUnitId!,
      bedNumber: stay.bedNumber!,
      closed: true,
      reason: "building_or_maintenance",
    });
    const refused = wardFlowReducer(later, undo(pulled.id, NOW + 3));
    expect(refused.rejections.at(-1)?.reason).toMatch(/^This has changed since, so it cannot be undone/u);
    for (const key of [...KEYS, "notices"] as const) expect(refused[key], key).toBe(later[key]);
  });

  it("refuses the Undo once the person has a new bed request, so nobody has two open journeys", () => {
    const seed = seedWardFlowState();
    const first = seed.movements.find((movement) => movement.id === "WF-001")!;
    expect(first.patientId, "WF-001 names a person on file").toBeDefined();
    const ended = send(seed, outcome(first.id));
    // WF-001 is closed, so the one-open-request rule (item 32) accepts a new request for the same person.
    const raised = send(ended, {
      type: "RAISE_REFERRAL",
      role: "ed",
      now: NOW + 2,
      edId: first.originEdId!,
      patientId: first.patientId,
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
    const open = (state: WardFlowState) =>
      state.movements.filter((m) => m.patientId === first.patientId && !m.closure && m.stage !== "arrived");
    expect(open(raised), "the new request is the person's only open journey").toHaveLength(1);
    const refused = wardFlowReducer(raised, undo(first.id, NOW + 3));
    expect(refused.rejections.at(-1)?.reason).toMatch(/^This has changed since, so it cannot be undone/u);
    for (const key of [...KEYS, "notices"] as const) expect(refused[key], key).toBe(raised[key]);
    expect(open(refused)).toHaveLength(1);
  });

  it("refuses a Withdraw referral Undo the same way once the person has a new bed request", () => {
    const seed = seedWardFlowState();
    const first = seed.movements.find(
      (m) => !m.closure && m.originEdId != null && m.referredUnitIds.length > 0 && m.patientId !== undefined,
    )!;
    expect(first, "the seed holds an identified ED journey with a live ward request").toBeDefined();
    const withdrawn = send(seed, {
      type: "WITHDRAW_REFERRAL",
      role: "coordinator",
      now: NOW + 1,
      movementId: first.id,
    });
    expect(withdrawn.movements.find((m) => m.id === first.id)?.closure).toBeDefined();
    const raised = send(withdrawn, {
      type: "RAISE_REFERRAL",
      role: "ed",
      now: NOW + 2,
      edId: first.originEdId!,
      patientId: first.patientId,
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
    const refused = wardFlowReducer(raised, {
      type: "UNDO_ED_STEP",
      role: "coordinator",
      now: NOW + 3,
      movementId: first.id,
    });
    expect(refused.rejections.at(-1)?.reason).toMatch(/^This has changed since, so it cannot be undone/u);
    expect(refused.movements).toBe(raised.movements);
  });

  it("refuses the Undo once another desk has pulled a bed on the same ward, so no bed is booked twice", () => {
    const seed = seedWardFlowState();
    const waitingOn = (unitId: string | undefined) =>
      seed.movements.some((m) => !m.closure && m.stage === "accepted_awaiting_bed" && m.acceptedUnitId === unitId);
    const pulled = endable(seed).find((m) => m.stage === "pulled" && !m.transport && waitingOn(m.acceptedUnitId))!;
    expect(pulled, "the seed holds a pulled ED journey on a ward someone else is waiting for").toBeDefined();
    const ended = send(seed, outcome(pulled.id));
    const next = ended.movements.find(
      (m) => !m.closure && m.stage === "accepted_awaiting_bed" && m.acceptedUnitId === pulled.acceptedUnitId,
    )!;
    const taken = send(ended, {
      type: "PULL_PATIENT",
      role: "coordinator",
      now: NOW + 2,
      movementId: next.id,
      unitId: pulled.acceptedUnitId!,
    });
    const refused = wardFlowReducer(taken, undo(pulled.id, NOW + 3));
    expect(refused.rejections.at(-1)?.reason).toMatch(/^This has changed since, so it cannot be undone/u);
    for (const key of [...KEYS, "notices"] as const) expect(refused[key], key).toBe(taken[key]);
    expect(orphans(refused), "the refused Undo leaves nothing dangling").toEqual([]);
  });

  it("orphans nothing: a read notice stays marked Withdrawn, and every record the journey names exists", () => {
    const seed = seedWardFlowState();
    for (const movement of endable(seed)) {
      const ended = send(seed, outcome(movement.id));
      const raised = ended.notices.filter((notice) => !seed.notices.some((was) => was.id === notice.id));
      if (raised.length === 0) continue;
      // The first notice is read before the Undo: it stays, marked withdrawn, with its read stamp.
      const [read, ...unread] = raised;
      const readState: WardFlowState = {
        ...ended,
        notices: ended.notices.map((notice) => (notice.id === read.id ? { ...notice, readAt: NOW + 1 } : notice)),
      };
      const back = send(readState, undo(movement.id));
      const kept = back.notices.find((notice) => notice.id === read.id);
      expect(kept?.sentence, `${movement.id}: read notice`).toBe(`${WITHDRAWN_NOTICE_PREFIX}${read.sentence}`);
      expect(kept?.readAt, `${movement.id}: read stamp kept`).toBe(NOW + 1);
      for (const notice of unread)
        expect(
          back.notices.some((n) => n.id === notice.id),
          `${movement.id}: unread ${notice.id}`,
        ).toBe(false);
      expect(orphans(back), movement.id).toEqual([]);
      expect(orphans(seed), "the seed itself is whole").toEqual([]);
    }
  });

  it("still allows the Undo just inside its five minutes (4 min 59 s)", () => {
    const seed = seedWardFlowState();
    const movement = endable(seed)[0];
    const ended = send(seed, outcome(movement.id));
    const back = send(ended, undo(movement.id, NOW + 1 + 4 + 59 / 60));
    expect(back.movements.find((m) => m.id === movement.id)?.closure).toBeUndefined();
  });

  it("refuses the Undo after its five minutes", () => {
    const seed = seedWardFlowState();
    const movement = endable(seed)[0];
    const ended = send(seed, outcome(movement.id));
    const late = wardFlowReducer(ended, undo(movement.id, NOW + 1 + 6));
    expect(late.rejections.at(-1)?.reason).toMatch(/^Undo is only possible within/u);
    expect(late.movements).toBe(ended.movements);
  });
});
