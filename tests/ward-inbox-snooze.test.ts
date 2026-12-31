// Stream A, 9 Oct 2026: acknowledge, own and snooze on action-inbox rows.
import { describe, expect, it } from "vitest";

import { decisionTargetInboxItems } from "../src/components/ward-management/ward-decision-targets";
import { buildActionInbox, isOpen } from "../src/components/ward-management/ward-derivations";
import { stuckRowItems } from "../src/components/ward-management/ward-stuck-rows";
import {
  INBOX_CATEGORIES,
  inboxItemIsActNow,
  seedWardFlowState,
  wardFlowReducer,
  type WardFlowState,
} from "../src/components/ward-management/ward-flow-reducer";
import { declinedByManySince } from "../src/components/ward-management/ward-waitlist";
import {
  inboxOccurrenceSince,
  inboxRowExists,
  unlawfulDestinationSince,
} from "../src/components/ward-management/ward-inbox-reducer";
import {
  CANCEL_TRANSPORT_REASONS,
  LEGAL_STATUS_CHANGE_REASONS,
} from "../src/components/ward-management/ward-change-reasons";
import { TRANSPORT_PROVIDERS, type Movement } from "../src/components/ward-management/ward-model";
import {
  activeSnooze,
  currentInboxOwner,
  isInboxItemSnoozed,
  partitionSnoozed,
  shiftEndAfter,
  snoozeAllowed,
  snoozeUntilFor,
} from "../src/components/ward-management/ward-inbox-snooze";
import {
  isValidStoredWardFlowState,
  withInboxStreamADefaults,
} from "../src/components/ward-management/ward-flow-storage-validation";
import { RED_ROW_SNOOZE_CAP_MINUTES } from "../src/components/ward-management/ward-operational-defaults";
import { NOW_ANCHOR } from "../src/components/ward-management/ward-sites";

const NOW = NOW_ANCHOR;

function inbox(state: WardFlowState, now = NOW) {
  return [
    ...buildActionInbox(state.movements.filter(isOpen), now, state.units),
    // Clinical sitting 26 Dec 2026, Q19: the three stuck rows are built beside it.
    ...stuckRowItems(state, now),
  ];
}

function rowOfTone(state: WardFlowState, tone: "danger" | "warning") {
  const row = inbox(state).find((item) => item.tone === tone);
  if (!row) throw new Error(`fixture has no ${tone} inbox row`);
  return row;
}

describe("TAKE_INBOX_ITEM_OWNERSHIP", () => {
  it("records the acting role's label and the time, without touching the inbox", () => {
    const state = seedWardFlowState();
    const row = rowOfTone(state, "danger");
    const next = wardFlowReducer(state, {
      type: "TAKE_INBOX_ITEM_OWNERSHIP",
      role: "coordinator",
      now: NOW,
      inboxItemId: row.id,
    });
    expect(next.rejections).toEqual([]);
    expect(next.inboxOwnership[row.id]).toEqual([{ at: NOW, by: "Bed coordinator" }]);
    expect(currentInboxOwner(next.inboxOwnership[row.id])).toEqual({ at: NOW, by: "Bed coordinator" });
    expect(inbox(next)).toEqual(inbox(state));
  });

  it("refuses a second take by the role that already owns the row", () => {
    const state = seedWardFlowState();
    const row = rowOfTone(state, "danger");
    const once = wardFlowReducer(state, {
      type: "TAKE_INBOX_ITEM_OWNERSHIP",
      role: "coordinator",
      now: NOW,
      inboxItemId: row.id,
    });
    const twice = wardFlowReducer(once, {
      type: "TAKE_INBOX_ITEM_OWNERSHIP",
      role: "coordinator",
      now: NOW + 5,
      inboxItemId: row.id,
    });
    expect(twice.inboxOwnership[row.id]).toHaveLength(1);
    expect(twice.rejections.at(-1)?.reason).toMatch(/already owned/);
  });

  it("writes ownership, snooze and return into the audit trail against the row's movement", () => {
    let state = seedWardFlowState();
    const row = rowOfTone(state, "warning");
    state = wardFlowReducer(state, {
      type: "TAKE_INBOX_ITEM_OWNERSHIP",
      role: "coordinator",
      now: NOW,
      inboxItemId: row.id,
    });
    state = wardFlowReducer(state, {
      type: "SNOOZE_INBOX_ITEM",
      role: "coordinator",
      now: NOW,
      inboxItemId: row.id,
      until: NOW + 30,
      reason: "waiting_on_ward",
    });
    state = wardFlowReducer(state, {
      type: "UNSNOOZE_INBOX_ITEM",
      role: "coordinator",
      now: NOW + 5,
      inboxItemId: row.id,
    });
    const inboxAudit = state.auditEvents.filter((event) => event.category === "inbox");
    expect(inboxAudit.map((event) => [event.action, event.outcome])).toEqual([
      ["TAKE_INBOX_ITEM_OWNERSHIP", "accepted"],
      ["SNOOZE_INBOX_ITEM", "accepted"],
      ["UNSNOOZE_INBOX_ITEM", "accepted"],
    ]);
    expect(inboxAudit[1]?.details).toEqual({ inboxItemId: row.id, reason: "waiting_on_ward", until: NOW + 30 });
    expect(
      inboxAudit.every((event) => event.subject.kind === "movement" && event.subject.movementId === row.movementId),
    ).toBe(true);
  });

  it("refuses an id that names no inbox row, and a role outside the coordinator floor", () => {
    const state = seedWardFlowState();
    const unknown = wardFlowReducer(state, {
      type: "TAKE_INBOX_ITEM_OWNERSHIP",
      role: "coordinator",
      now: NOW,
      inboxItemId: "legal-WF-NOPE",
    });
    expect(unknown.inboxOwnership).toEqual({});
    expect(unknown.rejections).toHaveLength(1);
    const row = rowOfTone(state, "danger");
    const ward = wardFlowReducer(state, {
      type: "TAKE_INBOX_ITEM_OWNERSHIP",
      role: "ward",
      now: NOW,
      inboxItemId: row.id,
    });
    expect(ward.inboxOwnership).toEqual({});
    expect(ward.rejections).toHaveLength(1);
  });
});

describe("SNOOZE_INBOX_ITEM", () => {
  it("hides a review row until its return time, then the row comes back by itself", () => {
    const state = seedWardFlowState();
    const row = rowOfTone(state, "warning");
    const until = snoozeUntilFor("4h", NOW);
    const next = wardFlowReducer(state, {
      type: "SNOOZE_INBOX_ITEM",
      role: "coordinator",
      now: NOW,
      inboxItemId: row.id,
      until,
      reason: "waiting_on_transport",
    });
    expect(next.rejections).toEqual([]);
    expect(next.inboxSnoozes[row.id]).toEqual([
      { at: NOW, by: "Bed coordinator", kind: "snoozed", until, reason: "waiting_on_transport" },
    ]);
    // The fact itself is untouched: the inbox still computes the row.
    expect(inbox(next).some((item) => item.id === row.id)).toBe(true);

    const during = partitionSnoozed(inbox(next, NOW + 60), next.inboxSnoozes, NOW + 60);
    expect(during.active.some((item) => item.id === row.id)).toBe(false);
    expect(during.snoozed.map((item) => item.id)).toContain(row.id);

    const after = partitionSnoozed(inbox(next, until), next.inboxSnoozes, until);
    expect(after.active.some((item) => item.id === row.id)).toBe(true);
    expect(after.snoozed).toEqual([]);
  });

  it("lets an act-now row be snoozed for up to an hour and refuses anything longer", () => {
    const state = seedWardFlowState();
    const row = rowOfTone(state, "danger");
    expect(inboxItemIsActNow(row.id)).toBe(true);

    const hour = wardFlowReducer(state, {
      type: "SNOOZE_INBOX_ITEM",
      role: "coordinator",
      now: NOW,
      inboxItemId: row.id,
      until: NOW + RED_ROW_SNOOZE_CAP_MINUTES,
      reason: "awaiting_call_back",
    });
    expect(hour.rejections).toEqual([]);
    expect(isInboxItemSnoozed(hour.inboxSnoozes[row.id], NOW + 30)).toBe(true);

    const tooLong = wardFlowReducer(state, {
      type: "SNOOZE_INBOX_ITEM",
      role: "coordinator",
      now: NOW,
      inboxItemId: row.id,
      until: snoozeUntilFor("4h", NOW),
      reason: "awaiting_call_back",
    });
    expect(tooLong.inboxSnoozes).toEqual({});
    expect(tooLong.rejections.at(-1)?.reason).toMatch(/act now/);

    // Acknowledging the same act-now row is always allowed.
    const acknowledged = wardFlowReducer(state, {
      type: "ACKNOWLEDGE_INBOX_ITEM",
      role: "coordinator",
      now: NOW,
      inboxItemId: row.id,
    });
    expect(acknowledged.rejections).toEqual([]);
  });

  it("refuses an off-list reason, a return time not after now, and one more than a day away", () => {
    const state = seedWardFlowState();
    const row = rowOfTone(state, "warning");
    const base = { type: "SNOOZE_INBOX_ITEM", role: "coordinator", now: NOW, inboxItemId: row.id } as const;
    for (const event of [
      { ...base, until: NOW + 30, reason: "because I said so" as never },
      { ...base, until: NOW, reason: "waiting_on_ward" as const },
      { ...base, until: NOW + 25 * 60, reason: "waiting_on_ward" as const },
    ]) {
      const next = wardFlowReducer(state, event);
      expect(next.inboxSnoozes).toEqual({});
      expect(next.rejections).toHaveLength(1);
    }
  });

  it("checks the reason against its own closed list at runtime", () => {
    const state = seedWardFlowState();
    const row = rowOfTone(state, "warning");
    const next = wardFlowReducer(state, {
      type: "SNOOZE_INBOX_ITEM",
      role: "coordinator",
      now: NOW,
      inboxItemId: row.id,
      until: NOW + 30,
      reason: "lunch" as never,
    });
    expect(next.inboxSnoozes).toEqual({});
    expect(next.rejections.at(-1)?.reason).toContain("SNOOZE_REASON_IDS");
  });

  it("stays a valid stored state, so a saved session keeps its snoozes and owners", () => {
    let state = seedWardFlowState();
    const row = rowOfTone(state, "warning");
    state = wardFlowReducer(state, {
      type: "SNOOZE_INBOX_ITEM",
      role: "coordinator",
      now: NOW,
      inboxItemId: row.id,
      until: NOW + 30,
      reason: "waiting_on_ward",
    });
    state = wardFlowReducer(state, {
      type: "TAKE_INBOX_ITEM_OWNERSHIP",
      role: "coordinator",
      now: NOW,
      inboxItemId: row.id,
    });
    expect(isValidStoredWardFlowState(JSON.parse(JSON.stringify(state)))).toBe(true);
    const corrupted = {
      ...state,
      inboxSnoozes: { [row.id]: [{ at: NOW, by: "x", kind: "snoozed", until: NOW + 5, reason: "typed" }] },
    };
    expect(isValidStoredWardFlowState(JSON.parse(JSON.stringify(corrupted)))).toBe(false);
  });

  it("restores a version 6 save made before the ownership and snooze records existed", () => {
    const state = seedWardFlowState();
    const { inboxOwnership: _ownership, inboxSnoozes: _snoozes, ...older } = JSON.parse(JSON.stringify(state));
    void _ownership;
    void _snoozes;
    expect(isValidStoredWardFlowState(older)).toBe(true);
    const restored = withInboxStreamADefaults(older as typeof state);
    expect(restored.inboxOwnership).toEqual({});
    expect(restored.inboxSnoozes).toEqual({});
    expect(isValidStoredWardFlowState({ ...older, inboxSnoozes: [] })).toBe(false);
  });
});

describe("UNSNOOZE_INBOX_ITEM", () => {
  it("returns a snoozed row now, recorded as its own entry", () => {
    const state = seedWardFlowState();
    const row = rowOfTone(state, "warning");
    const snoozed = wardFlowReducer(state, {
      type: "SNOOZE_INBOX_ITEM",
      role: "coordinator",
      now: NOW,
      inboxItemId: row.id,
      until: NOW + 240,
      reason: "waiting_on_ward",
    });
    const returned = wardFlowReducer(snoozed, {
      type: "UNSNOOZE_INBOX_ITEM",
      role: "coordinator",
      now: NOW + 10,
      inboxItemId: row.id,
    });
    expect(returned.rejections).toEqual([]);
    expect(returned.inboxSnoozes[row.id]).toHaveLength(2);
    expect(returned.inboxSnoozes[row.id]?.at(-1)).toEqual({ at: NOW + 10, by: "Bed coordinator", kind: "returned" });
    expect(activeSnooze(returned.inboxSnoozes[row.id], NOW + 10)).toBeUndefined();
  });

  it("refuses a row that is not snoozed, including one whose snooze has already run out", () => {
    const state = seedWardFlowState();
    const row = rowOfTone(state, "warning");
    expect(
      wardFlowReducer(state, { type: "UNSNOOZE_INBOX_ITEM", role: "coordinator", now: NOW, inboxItemId: row.id })
        .rejections,
    ).toHaveLength(1);
    const snoozed = wardFlowReducer(state, {
      type: "SNOOZE_INBOX_ITEM",
      role: "coordinator",
      now: NOW,
      inboxItemId: row.id,
      until: NOW + 30,
      reason: "waiting_on_ward",
    });
    const late = wardFlowReducer(snoozed, {
      type: "UNSNOOZE_INBOX_ITEM",
      role: "coordinator",
      now: NOW + 31,
      inboxItemId: row.id,
    });
    expect(late.rejections).toHaveLength(1);
    expect(late.inboxSnoozes[row.id]).toHaveLength(1);
  });
});

describe("snooze helpers", () => {
  it("ends the shift at the next 07:00, 15:00 or 23:00 boundary", () => {
    const day = NOW - (NOW % 1440);
    expect(shiftEndAfter(day + 14 * 60)).toBe(day + 15 * 60);
    expect(shiftEndAfter(day + 15 * 60)).toBe(day + 23 * 60);
    expect(shiftEndAfter(day + 23 * 60 + 30)).toBe(day + 1440 + 7 * 60);
    expect(shiftEndAfter(day + 2 * 60)).toBe(day + 7 * 60);
  });

  it("allows a preset for an act-now row only when it returns within the cap", () => {
    expect(snoozeAllowed(snoozeUntilFor("30m", NOW), NOW, true)).toBe(true);
    expect(snoozeAllowed(snoozeUntilFor("1h", NOW), NOW, true)).toBe(true);
    expect(snoozeAllowed(snoozeUntilFor("4h", NOW), NOW, true)).toBe(false);
    expect(snoozeAllowed(snoozeUntilFor("4h", NOW), NOW, false)).toBe(true);
    expect(snoozeAllowed(NOW, NOW, false)).toBe(false);
  });

  it("classifies act-now rows from the id the same way the inbox colours them", () => {
    const state = seedWardFlowState();
    const rows = inbox(state);
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) expect(inboxItemIsActNow(row.id), row.id).toBe(row.tone === "danger");
    for (const key of ["target_referral_decision", "target_transfer_acceptance", "target_transport_booked"] as const) {
      expect(inboxItemIsActNow(`${INBOX_CATEGORIES[key].idPrefix}WF-001`)).toBe(true);
    }
    // A running countdown is review-level (amber, no cap); only the overdue row is act-now.
    for (const key of [
      "target_pending_referral_decision",
      "target_pending_transfer_acceptance",
      "target_pending_transport_booked",
    ] as const) {
      expect(inboxItemIsActNow(`${INBOX_CATEGORIES[key].idPrefix}WF-001`)).toBe(false);
    }
    expect(decisionTargetInboxItems([], NOW, state.configuration)).toEqual([]);
  });

  it("recognises a decision-target row id as a real inbox row", () => {
    const state = seedWardFlowState();
    expect(inboxRowExists(state, "target-transport-booked-WF-004")).toBe(true);
    expect(inboxRowExists(state, "target-transport-booked-WF-NOPE")).toBe(false);
    expect(inboxRowExists(state, "nonsense-WF-004")).toBe(false);
    expect(inboxRowExists(state, "target-pending-transport-booked-WF-004")).toBe(true);
  });
});

/**
 * Qodo on #158, 9 Oct 2026: row ids are category plus movement, so a condition that ends and
 * starts again on one movement reuses the id. A snooze or an owner from the earlier occurrence
 * must not carry over to the new one.
 */
describe("a new occurrence of a row on the same movement", () => {
  const MOVEMENT = "WF-005";
  // Clinical sitting 26 Dec 2026, Q19: a job with no arrival time is its own row, so this fixture has one.
  const ROW = `${INBOX_CATEGORIES.transport_awaiting_departure.idPrefix}${MOVEMENT}`;
  function seededWithArrivalTime(): WardFlowState {
    const seeded = seedWardFlowState();
    return {
      ...seeded,
      movements: seeded.movements.map((movement) =>
        movement.id === MOVEMENT && movement.transport
          ? { ...movement, transport: { ...movement.transport, estimatedAt: NOW + 60 } }
          : movement,
      ),
    };
  }

  function step(state: WardFlowState, event: Parameters<typeof wardFlowReducer>[1]): WardFlowState {
    const next = wardFlowReducer(state, event);
    expect(next.rejections, `${event.type} was refused`).toEqual(state.rejections);
    return next;
  }

  function movementOf(state: WardFlowState): Movement {
    const found = state.movements.find((candidate) => candidate.id === MOVEMENT);
    if (!found) throw new Error(`fixture is missing ${MOVEMENT}`);
    return found;
  }

  it("does not stay snoozed or owned after transport is cancelled, rebooked and accepted", () => {
    let state = seededWithArrivalTime();
    const first = inbox(state).find((item) => item.id === ROW);
    expect(first, "the fixture's accepted, undeparted transport row").toBeDefined();

    // Snooze (a review row may go to 4h) and own the first occurrence.
    state = step(state, {
      type: "SNOOZE_INBOX_ITEM",
      role: "coordinator",
      now: NOW,
      inboxItemId: ROW,
      until: NOW + 240,
      reason: "awaiting_call_back",
    });
    state = step(state, { type: "TAKE_INBOX_ITEM_OWNERSHIP", role: "coordinator", now: NOW, inboxItemId: ROW });
    expect(partitionSnoozed(inbox(state), state.inboxSnoozes, NOW + 1).snoozed.map((item) => item.id)).toEqual([ROW]);

    // Cancel, rebook and accept on the same movement, well inside the old snooze.
    state = step(state, {
      type: "CANCEL_TRANSPORT",
      role: "coordinator",
      now: NOW + 5,
      movementId: MOVEMENT,
      reason: CANCEL_TRANSPORT_REASONS[0],
    });
    expect(inbox(state, NOW + 5).some((item) => item.id === ROW)).toBe(false);
    state = step(state, {
      type: "BOOK_TRANSPORT",
      role: "ed",
      now: NOW + 6,
      movementId: MOVEMENT,
      provider: TRANSPORT_PROVIDERS[0],
      escortRequired: false,
      cadNumber: "CAD-STUB-0002",
      transportLegalStatus: "voluntary",
      estimatedAt: 0,
    });
    state = step(state, { type: "TRANSPORT_ACCEPTED", role: "officer", now: NOW + 8, movementId: MOVEMENT });

    const later = NOW + 10;
    const again = inbox(state, later).find((item) => item.id === ROW);
    expect(again, "the new acceptance raises the row again, under the same id").toBeDefined();
    if (!again) return;
    expect(again.since).toBe(NOW + 8);
    expect(inboxOccurrenceSince(movementOf(state), ROW)).toBe(again.since);

    // Cancellation explicitly ends the old snooze while retaining its history.
    expect(state.inboxSnoozes[ROW]?.[0]?.kind).toBe("snoozed");
    expect(activeSnooze(state.inboxSnoozes[ROW], later)).toBeUndefined();
    expect(activeSnooze(state.inboxSnoozes[ROW], later, again.since)).toBeUndefined();
    const { active, snoozed } = partitionSnoozed(inbox(state, later), state.inboxSnoozes, later);
    expect(active.map((item) => item.id)).toContain(ROW);
    expect(snoozed.map((item) => item.id)).not.toContain(ROW);

    // Nobody owns the new occurrence, so the same role may take it, and there is nothing to return.
    expect(currentInboxOwner(state.inboxOwnership[ROW], again.since)).toBeUndefined();
    state = step(state, { type: "TAKE_INBOX_ITEM_OWNERSHIP", role: "coordinator", now: later, inboxItemId: ROW });
    expect(currentInboxOwner(state.inboxOwnership[ROW], again.since)).toEqual({ at: later, by: "Bed coordinator" });
    const unsnooze = wardFlowReducer(state, {
      type: "UNSNOOZE_INBOX_ITEM",
      role: "coordinator",
      now: later,
      inboxItemId: ROW,
    });
    expect(unsnooze.rejections.length).toBe(state.rejections.length + 1);
  });

  it("sets every row's start from the same reading the reducer uses", () => {
    const state = seedWardFlowState();
    const rows = [
      ...inbox(state),
      ...decisionTargetInboxItems(state.movements.filter(isOpen), NOW, state.configuration),
    ];
    expect(rows.some((row) => row.since !== undefined)).toBe(true);
    for (const row of rows) {
      // D-562 item 2: a referral every ward declined, with no bed journey, names its referral instead.
      if (row.movementId === "" && state.referrals.some((referral) => row.id.endsWith(referral.id))) continue;
      const movement = state.movements.find((candidate) => candidate.id === row.movementId);
      if (!movement) throw new Error(`row ${row.id} names no movement`);
      expect(inboxOccurrenceSince(movement, row.id), row.id).toBe(row.since);
    }
  });
});

describe("L17-7: Multiple destinations declined starts at the refusal that reached the cap", () => {
  it("takes the cap-th refusal's recorded time and none when fewer are recorded", () => {
    const base = seedWardFlowState().movements[0];
    const declines = (...at: number[]) =>
      at.map((time, index) => ({ unitId: `u${index}`, at: time, reason: "no_suitable_bed" as const }));
    expect(declinedByManySince({ ...base, declines: declines(500, 100, 300, 900) })).toBe(500);
    expect(declinedByManySince({ ...base, declines: declines(100, 300) })).toBeUndefined();
  });
});

describe("L17-7: Accepted destination no longer suitable starts at the later of the acceptance and the status change", () => {
  it("reads recorded times only, and none when the acceptance has no recorded time", () => {
    const base = seedWardFlowState().movements[0];
    const change = (at: number, to: typeof base.legalStatus) => ({
      at,
      from: base.legalStatus,
      to,
      by: "coordinator" as const,
      reason: LEGAL_STATUS_CHANGE_REASONS[0],
    });
    const status = base.legalStatus;
    expect(unlawfulDestinationSince({ ...base, acceptedAt: 400, statusChanges: [] })).toBe(400);
    expect(unlawfulDestinationSince({ ...base, acceptedAt: 400, statusChanges: [change(700, status)] })).toBe(700);
    expect(unlawfulDestinationSince({ ...base, acceptedAt: 900, statusChanges: [change(700, status)] })).toBe(900);
    expect(
      unlawfulDestinationSince({ ...base, acceptedAt: undefined, statusChanges: [change(700, status)] }),
    ).toBeUndefined();
  });
});
