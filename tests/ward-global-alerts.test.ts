import { describe, expect, it } from "vitest";

import {
  bannerEntriesForDesk,
  bannerForDesks,
  directiveAcknowledgeDesk,
  directiveAcknowledgements,
  directiveDesks,
  replyBoard,
  wardsInBroadcastScope,
} from "../src/components/ward-management/alerts/global-alert-view";
import {
  COORDINATOR_DESK_ACKNOWLEDGER_ID,
  PULL_NOW_ANSWER_MINUTES,
  getActiveBroadcastAlert,
  isPullNowOverdue,
  pullNowOffered,
} from "../src/components/ward-management/alerts/ward-broadcast-model";
import type { Instant } from "../src/components/ward-management/ward-clock";
import { RELEASE_PULL_REASONS } from "../src/components/ward-management/ward-change-reasons";
import type { WardFlowEvent } from "../src/components/ward-management/ward-flow-events";
import { isValidStoredWardFlowState } from "../src/components/ward-management/ward-flow-storage-validation";
import { seedWardFlowState, wardFlowReducer } from "../src/components/ward-management/ward-flow-reducer";
import { NOW_ANCHOR } from "../src/components/ward-management/ward-sites";

const NOW = NOW_ANCHOR;
type State = ReturnType<typeof seedWardFlowState>;

const raise = (state: State, movementId: string, role: WardFlowEvent["role"] = "coordinator") =>
  wardFlowReducer(state, { type: "RAISE_PULL_NOW", role, now: NOW, movementId });

const reply = (state: State, fields: Partial<WardFlowEvent & { type: "REPLY_BROADCAST_ALERT" }>) =>
  wardFlowReducer(state, {
    type: "REPLY_BROADCAST_ALERT",
    role: "ward",
    now: NOW,
    alertId: "BCAST-1",
    unitId: "rph-adult-secure",
    answer: "pulling_now",
    ...fields,
  } as WardFlowEvent);

const lastRefusal = (state: State) => state.rejections.at(-1)?.reason;

describe("Pull now (global alerts, 10 Oct 2026)", () => {
  it("asks the accepting ward, with a 15 minute answer time", () => {
    const next = raise(seedWardFlowState(), "WF-003");
    const [alert] = next.broadcastAlerts;
    expect(alert).toMatchObject({ kind: "pull_now", movementId: "WF-003", targetUnitIds: ["rph-adult-secure"] });
    expect(alert.answerBy).toBe(NOW + PULL_NOW_ANSWER_MINUTES);
    expect(alert.severity).toBe("critical");
  });

  it("asks every ward still considering the referral when nobody has accepted, skipping declines", () => {
    const next = raise(seedWardFlowState(), "WF-017");
    // D-229: the seed's Royal Perth Adult Secure wait list keeps its live referral, as the engine's
    // waitlist answer does, so that ward is still considering the referral and is asked too.
    expect(next.broadcastAlerts[0].targetUnitIds).toEqual(["bty-adult-secure", "rph-adult-secure"]);
  });

  it("refuses a patient with no ward left to ask, a duplicate, and any role but the coordinator", () => {
    const seed = seedWardFlowState();
    expect(raise(seed, "WF-009").broadcastAlerts).toHaveLength(0);
    expect(lastRefusal(raise(seed, "WF-009"))).toMatch(/no ward to ask/);
    const once = raise(seed, "WF-003");
    expect(raise(once, "WF-003").broadcastAlerts).toHaveLength(1);
    expect(raise(seed, "WF-003", "ward").broadcastAlerts).toHaveLength(0);
  });

  it("takes an answer only from a ward it asked, from the fixed list", () => {
    const raised = raise(seedWardFlowState(), "WF-003");
    expect(reply(raised, { unitId: "fsh-older-adult" }).broadcastAlerts[0].replies).toHaveLength(0);
    expect(reply(raised, { answer: "can_take" as never }).broadcastAlerts[0].replies).toHaveLength(0);
    expect(reply(raised, { answer: "cannot" }).broadcastAlerts[0].replies).toHaveLength(0);
    const answered = reply(raised, { answer: "cannot", reason: "no_suitable_bed" });
    expect(answered.broadcastAlerts[0].replies?.[0]).toMatchObject({ answer: "cannot", reason: "no_suitable_bed" });
    expect(answered.broadcastAlerts[0].acknowledgedUnits).toEqual(["rph-adult-secure"]);
  });

  it("returns to the coordinator as act now when nobody answers in time, and not once a ward has", () => {
    const raised = raise(seedWardFlowState(), "WF-003");
    // Audit L2: overdue once the clock is past the answer minute, the one clock rule.
    const later = (NOW + PULL_NOW_ANSWER_MINUTES + 1) as Instant;
    expect(isPullNowOverdue(raised.broadcastAlerts[0], NOW)).toBe(false);
    expect(isPullNowOverdue(raised.broadcastAlerts[0], (NOW + PULL_NOW_ANSWER_MINUTES) as Instant)).toBe(false);
    expect(isPullNowOverdue(raised.broadcastAlerts[0], later)).toBe(true);
    const coordinator = { role: "coordinator", id: COORDINATOR_DESK_ACKNOWLEDGER_ID };
    expect(bannerEntriesForDesk(raised.broadcastAlerts, raised.movements, coordinator, later)[0].tone).toBe("act_now");
    const answered = reply(raised, { answer: "bed_ready_at", readyAt: (NOW + 60) as Instant });
    expect(isPullNowOverdue(answered.broadcastAlerts[0], later)).toBe(false);
  });

  it("shows red to the asked ward until it answers, and nothing to other wards or ED", () => {
    const raised = raise(seedWardFlowState(), "WF-003");
    const asked = { role: "ward", id: "rph-adult-secure" };
    expect(bannerEntriesForDesk(raised.broadcastAlerts, raised.movements, asked, NOW)[0]).toMatchObject({
      tone: "act_now",
      needsAnswer: true,
    });
    expect(
      bannerEntriesForDesk(raised.broadcastAlerts, raised.movements, { role: "ward", id: "fsh-older-adult" }, NOW),
    ).toEqual([]);
    expect(bannerEntriesForDesk(raised.broadcastAlerts, raised.movements, { role: "ed", id: "fsh-ed" }, NOW)).toEqual(
      [],
    );
    const answered = reply(raised, {});
    expect(bannerEntriesForDesk(answered.broadcastAlerts, answered.movements, asked, NOW)[0].tone).toBe("waiting");
  });

  it("ends for good once the patient is pulled, even if the pull is then released", () => {
    const raised = raise(seedWardFlowState(), "WF-003");
    const pulled = wardFlowReducer(raised, {
      type: "PULL_PATIENT",
      role: "ward",
      now: NOW,
      movementId: "WF-003",
      unitId: "rph-adult-secure",
      actingUnitId: "rph-adult-secure",
    });
    expect(pulled.movements.find((m) => m.id === "WF-003")?.stage).toBe("pulled");
    const released = wardFlowReducer(pulled, {
      type: "RELEASE_PULL",
      role: "ward",
      now: NOW,
      movementId: "WF-003",
      reason: RELEASE_PULL_REASONS[0],
      actingUnitId: "rph-adult-secure",
    } as WardFlowEvent);
    expect(released.movements.find((m) => m.id === "WF-003")?.stage).toBe("accepted_awaiting_bed");
    const later = (NOW + PULL_NOW_ANSWER_MINUTES) as Instant;
    const coordinator = { role: "coordinator", id: COORDINATOR_DESK_ACKNOWLEDGER_ID };
    expect(bannerEntriesForDesk(released.broadcastAlerts, released.movements, coordinator, later)).toEqual([]);
    expect(reply(released, {}).broadcastAlerts[0].replies).toHaveLength(0);
    const again = raise(released, "WF-003");
    expect(again.broadcastAlerts).toHaveLength(2);
    // The fresh alert is sent in the same clock minute as the earlier pull, and is still live.
    const fresh = again.broadcastAlerts[0];
    expect(
      bannerEntriesForDesk(again.broadcastAlerts, again.movements, coordinator, NOW).map((e) => e.alert.id),
    ).toEqual([fresh.id]);
    expect(reply(again, { alertId: fresh.id }).broadcastAlerts[0].replies).toHaveLength(1);
  });

  it("refuses to restore a save whose reply carries an unknown answer or reason", () => {
    const answered = reply(raise(seedWardFlowState(), "WF-003"), { answer: "cannot", reason: "no_suitable_bed" });
    const stored = JSON.parse(JSON.stringify(answered)) as State;
    expect(isValidStoredWardFlowState(stored)).toBe(true);
    const withReply = (fields: Record<string, unknown>) => {
      const copy = JSON.parse(JSON.stringify(stored));
      Object.assign(copy.broadcastAlerts[0].replies[0], fields);
      return copy;
    };
    expect(isValidStoredWardFlowState(withReply({ reason: "typed note" }))).toBe(false);
    expect(isValidStoredWardFlowState(withReply({ answer: "maybe" }))).toBe(false);
    const withCount = (count: number) => {
      const copy = JSON.parse(JSON.stringify(stored));
      copy.broadcastAlerts[0].stageChangesAtDispatch = count;
      return copy;
    };
    const history = stored.movements.find((m) => m.id === "WF-003")?.stageChanges.length ?? 0;
    expect(isValidStoredWardFlowState(withCount(history))).toBe(true);
    expect(isValidStoredWardFlowState(withCount(history + 1))).toBe(false);
  });

  it("stays out of the directive slot", () => {
    const raised = raise(seedWardFlowState(), "WF-003");
    expect(getActiveBroadcastAlert(raised.broadcastAlerts, NOW)).toBeUndefined();
  });
});

describe("Bed call replies", () => {
  const bedCall = (targetScope: "all" | "metro_adult" | "ed_liaison" = "all") =>
    wardFlowReducer(seedWardFlowState(), {
      type: "DISPATCH_BROADCAST_ALERT",
      role: "coordinator",
      now: NOW,
      title: "Bed call",
      message: "How many adult beds can you take today?",
      severity: "warning",
      category: "capacity_gridlock",
      targetScope,
      targetScopeLabel: "Target",
      durationMinutes: 120,
      dispatchedByName: "Desk",
      kind: "bed_call",
    });

  it("counts answers and beds offered, and keeps each ward's latest answer", () => {
    let state = bedCall();
    state = reply(state, { unitId: "rph-adult-secure", answer: "can_take", beds: 2 });
    state = reply(state, { unitId: "fsh-older-adult", answer: "cannot" });
    state = reply(state, { unitId: "rph-adult-secure", answer: "can_take", beds: 1 });
    const board = replyBoard(state.broadcastAlerts[0], state.units);
    expect(board.answered).toBe(2);
    expect(board.bedsOffered).toBe(1);
    expect(board.rows).toHaveLength(state.units.length);
    expect(board.rows[0].reply).toBeUndefined();
  });

  it("asks only the wards its target covers", () => {
    const state = bedCall("metro_adult");
    const asked = state.broadcastAlerts[0].targetUnitIds ?? [];
    expect(asked).toContain("rph-adult-secure");
    expect(asked).not.toContain("fsh-older-adult");
    expect(replyBoard(state.broadcastAlerts[0], state.units).rows).toHaveLength(asked.length);
    expect(reply(state, { unitId: "fsh-older-adult", answer: "cannot" }).broadcastAlerts[0].replies).toHaveLength(0);
    expect(bedCall("ed_liaison").broadcastAlerts).toHaveLength(0);
  });

  it("refuses a bed count outside 1 to 4, a repeat answer, and an answer from an ED", () => {
    const state = bedCall();
    expect(reply(state, { answer: "can_take", beds: 0 }).broadcastAlerts[0].replies).toHaveLength(0);
    expect(reply(state, { answer: "can_take", beds: 5 }).broadcastAlerts[0].replies).toHaveLength(0);
    const once = reply(state, { answer: "cannot" });
    expect(reply(once, { answer: "cannot" }).broadcastAlerts[0].replies).toHaveLength(1);
    expect(reply(state, { unitId: "fsh-ed", role: "ed", answer: "cannot" }).broadcastAlerts[0].replies).toHaveLength(0);
  });

  it("refuses an answer to a plain directive, which is acknowledged instead", () => {
    const directive = wardFlowReducer(seedWardFlowState(), {
      type: "DISPATCH_BROADCAST_ALERT",
      role: "coordinator",
      now: NOW,
      title: "Directive",
      message: "Review discharges.",
      severity: "critical",
      criticalReason: "Synthetic reason",
      category: "capacity_gridlock",
      targetScope: "all",
      targetScopeLabel: "All units",
      durationMinutes: 120,
      dispatchedByName: "Desk",
    });
    const answered = reply(directive, { answer: "cannot" });
    expect(answered.broadcastAlerts[0].replies ?? []).toHaveLength(0);
    expect(lastRefusal(answered)).toMatch(/acknowledged, not answered/);
  });
});

describe("Directive acknowledgements (remaining-pages audit ops-11, ops-13)", () => {
  const directive = (targetScope: "all" | "metro_adult") =>
    wardFlowReducer(seedWardFlowState(), {
      type: "DISPATCH_BROADCAST_ALERT",
      role: "coordinator",
      now: NOW,
      title: "Demo: long ED waits",
      message: "Review long ED waits.",
      severity: "warning",
      category: "capacity_gridlock",
      targetScope,
      targetScopeLabel: "Target",
      durationMinutes: 120,
      dispatchedByName: "Desk",
    });

  it("counts against the wards the target covers, as a bed call to the same target does", () => {
    const state = directive("metro_adult");
    const alert = state.broadcastAlerts[0];
    const covered = wardsInBroadcastScope(state.units, "metro_adult");
    expect(covered.length).toBeGreaterThan(0);
    expect(covered.length).toBeLessThan(state.units.length);
    expect(directiveAcknowledgements(alert, state.units)).toEqual({ acknowledged: 0, of: covered.length });
    const acked = wardFlowReducer(state, {
      type: "ACKNOWLEDGE_BROADCAST_ALERT",
      role: "ward",
      now: NOW,
      alertId: alert.id,
      unitId: covered[0],
    });
    expect(directiveAcknowledgements(acked.broadcastAlerts[0], acked.units).acknowledged).toBe(1);
  });

  it("never asks the coordinator desk to acknowledge a directive the coordinator sent", () => {
    const alert = directive("all").broadcastAlerts[0];
    const desk = { role: "coordinator", id: COORDINATOR_DESK_ACKNOWLEDGER_ID };
    expect(bannerEntriesForDesk([alert], [], desk, NOW)[0].needsAnswer).toBe(false);
    const ward = { role: "ward", id: "rph-adult-secure" };
    expect(bannerEntriesForDesk([alert], [], ward, NOW)[0].needsAnswer).toBe(true);
  });

  it("asks only the desks a scoped directive counts", () => {
    const state = directive("metro_adult");
    const alert = state.broadcastAlerts[0];
    const asked = new Set(directiveDesks(alert, state.units));
    const outside = state.units.find((unit) => !asked.has(unit.id));
    const inside = state.units.find((unit) => asked.has(unit.id));
    expect(outside && inside).toBeTruthy();
    const entry = (id: string) => bannerEntriesForDesk([alert], [], { role: "ward", id }, NOW, state.units)[0];
    expect(entry(inside!.id).needsAnswer).toBe(true);
    expect(entry(outside!.id).needsAnswer).toBe(false);
    expect(bannerEntriesForDesk([alert], [], { role: "ed", id: "fsh-ed" }, NOW, state.units)[0].needsAnswer).toBe(
      false,
    );
  });
});

describe("Pull now is offered only where it is accepted (remaining-pages audit ops-4)", () => {
  it("matches RAISE_PULL_NOW on every seeded movement, and is not offered on a lapsed pull", () => {
    const state = seedWardFlowState();
    let offered = 0;
    for (const movement of state.movements) {
      const accepted = raise(state, movement.id).broadcastAlerts.length > state.broadcastAlerts.length;
      expect(
        pullNowOffered(movement, (id) => state.units.some((unit) => unit.id === id)),
        movement.id,
      ).toBe(accepted);
      if (accepted) offered += 1;
    }
    expect(offered, "some seeded movements can still be pulled").toBeGreaterThan(0);
    const lapsed = state.movements.find((movement) => movement.stage === "pulled");
    expect(lapsed && pullNowOffered(lapsed)).toBe(false);
  });
});

describe("Broadcasts to chosen units (alerts redesign, 1 Nov 2026)", () => {
  const send = (targetUnitIds: string[], kind?: "bed_call") =>
    wardFlowReducer(seedWardFlowState(), {
      type: "DISPATCH_BROADCAST_ALERT",
      role: "coordinator",
      now: NOW,
      title: "Chosen units",
      message: "Synthetic test message.",
      severity: "warning",
      category: "capacity_gridlock",
      targetScope: "all",
      targetScopeLabel: "Chosen units",
      durationMinutes: 120,
      dispatchedByName: "Desk",
      targetUnitIds,
      ...(kind ? { kind } : {}),
    });

  it("asks only the chosen desks for a directive", () => {
    const state = send(["rph-adult-secure", "fsh-ed"]);
    const alert = state.broadcastAlerts[0];
    expect(alert.targetUnitIds).toEqual(["rph-adult-secure", "fsh-ed"]);
    expect(directiveDesks(alert, state.units)).toEqual(["rph-adult-secure", "fsh-ed"]);
    expect(directiveAcknowledgements(alert, state.units).of).toBe(2);
  });

  it("asks only the chosen wards for a bed call, leaving out chosen EDs", () => {
    const state = send(["rph-adult-secure", "fsh-ed"], "bed_call");
    expect(state.broadcastAlerts[0].targetUnitIds).toEqual(["rph-adult-secure"]);
    expect(reply(state, { unitId: "fsh-older-adult", answer: "cannot" }).broadcastAlerts[0].replies).toHaveLength(0);
    expect(send(["fsh-ed"], "bed_call").broadcastAlerts).toHaveLength(0);
  });

  it("refuses an empty choice or a desk that does not exist", () => {
    expect(send([]).broadcastAlerts).toHaveLength(0);
    const unknown = send(["not-a-desk"]);
    expect(unknown.broadcastAlerts).toHaveLength(0);
    expect(lastRefusal(unknown)).toMatch(/targetUnitIds/);
  });
});

describe("a ward acknowledges a directive from the Broadcasts tab (Together-X2-6)", () => {
  it("names the desk's own ward until it has acknowledged, even with a Pull now live", () => {
    const seeded = seedWardFlowState();
    const directive = wardFlowReducer(seeded, {
      type: "DISPATCH_BROADCAST_ALERT",
      role: "coordinator",
      now: NOW,
      title: "Directive",
      message: "Review discharges.",
      severity: "warning",
      category: "capacity_gridlock",
      targetScope: "all",
      targetScopeLabel: "All units",
      durationMinutes: 120,
      dispatchedByName: "Desk",
    });
    expect(directive.rejections).toHaveLength(0);
    const alert = directive.broadcastAlerts.at(-1)!;
    const unitId = directive.units[0].id;
    const ward = { role: "ward", scope: { kind: "ward", unitIds: [unitId] } };
    expect(directiveAcknowledgeDesk(alert, ward, directive.movements, NOW, directive.units)).toEqual({
      role: "ward",
      id: unitId,
    });
    // Not for a desk with no place of its own to acknowledge for, nor for a bed call.
    const site = { role: "bed_manager", scope: { kind: "site" } };
    expect(directiveAcknowledgeDesk(alert, site, directive.movements, NOW, directive.units)).toBeNull();
    const acked = wardFlowReducer(directive, {
      type: "ACKNOWLEDGE_BROADCAST_ALERT",
      role: "ward",
      now: NOW + 1,
      alertId: alert.id,
      unitId,
    });
    expect(acked.rejections).toHaveLength(0);
    const after = acked.broadcastAlerts.find((candidate) => candidate.id === alert.id)!;
    expect(directiveAcknowledgeDesk(after, ward, acked.movements, NOW + 1, acked.units)).toBeNull();
  });
});

describe("a nurse covering another ward (R2-24-9)", () => {
  const own = { role: "ward", id: "fsh-older-adult" };
  const covered = { role: "ward", id: "rph-adult-secure" };

  it("speaks for the covered ward when only it is asked to Pull now", () => {
    const raised = raise(seedWardFlowState(), "WF-003");
    const shown = bannerForDesks(raised.broadcastAlerts, raised.movements, [own, covered], NOW);
    expect(shown.desk).toEqual(covered);
    expect(shown.entries[0]).toMatchObject({ tone: "act_now", needsAnswer: true });
  });

  it("stays with the own ward when the covered one has nothing more urgent", () => {
    const raised = raise(seedWardFlowState(), "WF-003");
    expect(bannerForDesks(raised.broadcastAlerts, raised.movements, [covered, own], NOW).desk).toEqual(covered);
    expect(bannerForDesks([], raised.movements, [own, covered], NOW).desk).toEqual(own);
  });
});
