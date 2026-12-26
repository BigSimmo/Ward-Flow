/**
 * WHO OWNS EACH ALERT (clinical sitting 26 Dec 2026, Q15 to Q19). One table, read by the bell, Yours,
 * Alerts, Home, the open-tab notices and the phone push. No alert may be ownerless or invisible.
 * Synthetic data only.
 */
import { describe, expect, it } from "vitest";

import { activeActNowItems, activeTaskItems, taskItems } from "@/components/ward-management/ward-act-now-items";
import {
  ALERT_OWNER_RULES,
  alertKindKeyOf,
  alertMayPush,
  alertOwnedBy,
  alertPushId,
  deskCanReadRow,
  deskCountsAlert,
  deskOwnsAlerts,
  withAlertOwners,
} from "@/components/ward-management/ward-alert-owners";
import { alertPersonKey, alertsNowFigures } from "@/components/ward-management/ward-alerts-figures";
import { alertGroupOf } from "@/components/ward-management/alerts/alerts-model";
import type { InboxItem } from "@/components/ward-management/ward-derivations";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { INBOX_CATEGORIES } from "@/components/ward-management/ward-inbox-reducer";
import type { Movement } from "@/components/ward-management/ward-model";
import type { WardAccess } from "@/components/ward-management/ward-role-access";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { bellSections } from "@/components/ward-management/ward-tasks-drawer-sections";

const NOW = NOW_ANCHOR;
const COORDINATOR: WardAccess = { role: "coordinator", scope: { kind: "statewide" } };
const OFFICER: WardAccess = { role: "officer", scope: { kind: "jobs" } };
const seed = seedWardFlowState();

const WARD_ASKED = "rph-adult-secure";
const askedFor = (minutes: number): Movement =>
  Object.assign(
    {},
    seed.movements.find((movement) => movement.id === "WF-002")!,
    {
      id: "WF-901",
      stage: "destination_review" as const,
      referredAt: NOW - minutes,
      referralDecisionOpenedAt: undefined,
      referredUnitIds: [WARD_ASKED],
      declines: [],
      acceptedUnitId: undefined,
      transport: undefined,
      legalForm: undefined,
    },
  );
const rowsFor = (movement: Movement) => activeTaskItems({ ...seed, movements: [movement] }, NOW);

describe("the owner table", () => {
  it("names an owner for every kind of alert the app can raise", () => {
    expect(Object.keys(ALERT_OWNER_RULES).sort()).toEqual([...Object.keys(INBOX_CATEGORIES), "accepted_pull"].sort());
  });

  it("reads each kind from its own id, so one kind never answers for another", () => {
    for (const [key, { idPrefix }] of Object.entries(INBOX_CATEGORIES))
      expect(alertKindKeyOf(`${idPrefix}X-1`)).toBe(key);
    expect(alertKindKeyOf("accepted-pull-RF-1")).toBe("accepted_pull");
  });

  it("puts every seeded alert with one desk that has a bell, and the coordinator can read them all", () => {
    const rows = taskItems(seed, NOW);
    expect(rows.length).toBeGreaterThan(20);
    for (const row of rows) {
      expect(row.ownerDesk, row.id).toBeDefined();
      expect(row.owner, row.id).not.toBe("");
      expect(deskOwnsAlerts(row.ownerDesk!.role), row.id).toBe(true);
      expect(deskCanReadRow(row, "coordinator"), row.id).toBe(true);
    }
  });

  it("gives an alert whose owner cannot be found to the coordinator", () => {
    const row = (id: string) => ({ id, tone: "danger", owner: "", movementId: "WF-NOPE" }) as InboxItem;
    const ids = [...Object.values(INBOX_CATEGORIES).map(({ idPrefix }) => `${idPrefix}NOPE`), "not-a-known-alert-1"];
    for (const owned of withAlertOwners({ ...seed, movements: [] }, ids.map(row), NOW)) {
      const transport = owned.ownerDesk?.role === "officer";
      expect(alertOwnedBy(owned, COORDINATOR) || transport, owned.id).toBe(true);
    }
    expect(alertOwnedBy({}, COORDINATOR)).toBe(true);
  });
});

describe("a ward that has not answered (Q18)", () => {
  const ward: WardAccess = { role: "ward", scope: { kind: "ward", unitIds: [WARD_ASKED] } };
  const decision = (minutes: number) =>
    rowsFor(askedFor(minutes)).find((item) => item.id.startsWith(INBOX_CATEGORIES.target_referral_decision.idPrefix))!;

  it("is the ward's from 2 hours and the coordinator's from 4 hours", () => {
    expect(alertOwnedBy(decision(150), ward)).toBe(true);
    expect(alertOwnedBy(decision(150), COORDINATOR)).toBe(false);
    expect(alertOwnedBy(decision(240), ward)).toBe(false);
    expect(alertOwnedBy(decision(240), COORDINATOR)).toBe(true);
  });

  it("counts as a new alert for the coordinator when it passes to them", () => {
    expect(alertPushId(decision(240))).not.toBe(alertPushId(decision(150)));
  });
});

describe("the stuck rows and the calmer colours (Q15, Q16, Q19)", () => {
  const rows = taskItems(seed, NOW);
  const ofKind = (key: keyof typeof INBOX_CATEGORIES) => rows.filter((item) => alertKindKeyOf(item.id) === key);

  it("shows no ward asked and no arrival time in amber, with the right owner, and never pushes them", () => {
    const unasked = ofKind("no_ward_asked");
    const noTime = ofKind("no_arrival_time");
    expect(unasked.length).toBeGreaterThan(0);
    expect(noTime.length).toBeGreaterThan(0);
    for (const row of [...unasked, ...noTime]) {
      expect(row.tone, row.id).toBe("warning");
      expect(alertMayPush(row), row.id).toBe(false);
    }
    expect(unasked.every((row) => alertOwnedBy(row, COORDINATOR))).toBe(true);
    expect(noTime.every((row) => alertOwnedBy(row, OFFICER))).toBe(true);
  });

  it("says every ward declined, never no ward asked, for a referral sent straight from an ED (R2-7-07)", () => {
    const row = ofKind("no_ward_asked").find((item) => item.title === "No ward asked yet" && item.personKey)!;
    const sent = seed.referrals.find((referral) =>
      referral.destinations.some(({ destination }) => destination.kind === "psychiatric_ward"),
    )!;
    const arm = sent.destinations.find(({ destination }) => destination.kind === "psychiatric_ward")!;
    const declined = {
      ...sent,
      id: "RF-DECLINED",
      patientId: row.personKey as typeof sent.patientId,
      withdrawal: undefined,
      closedAfterDeclines: undefined,
      destinations: [
        { ...arm, state: "declined" as const, withdrawnAt: undefined, decidedAt: NOW - 5 },
      ] as unknown as typeof sent.destinations,
    } as typeof sent;
    const after = taskItems({ ...seed, referrals: [...seed.referrals, declined] }, NOW);
    expect(after.find((item) => item.id === row.id)?.title).toBe("Every ward asked declined");
  });

  it("raises one amber row for a booking no crew has taken, owned by the sender", () => {
    const base = seed.movements.find((movement) => movement.id === "WF-005")!;
    const booked = { ...base, transport: { ...base.transport!, bookedAt: NOW - 24 * 60, acceptedAt: undefined } };
    const row = rowsFor(booked).find((item) => alertKindKeyOf(item.id) === "no_crew_accepted")!;
    expect(row).toMatchObject({ tone: "warning", title: "No crew accepted" });
    expect(row.ownerDesk?.role).not.toBe("coordinator");
    expect(alertMayPush(row)).toBe(false);
  });

  it("keeps an accepted person neutral, listed and counted, and never pushes them", () => {
    const accepted = ofKind("bed_agreed_pull");
    expect(accepted.length).toBeGreaterThan(0);
    for (const row of accepted) {
      expect(row.tone).toBe("neutral");
      expect(alertGroupOf(row)).toBe("accepted");
      expect(alertMayPush(row)).toBe(false);
    }
    const figures = alertsNowFigures(accepted, 0);
    expect(figures).toMatchObject({ actNow: 0, accepted: accepted.length, outstanding: accepted.length });
    expect(activeActNowItems(seed, NOW).some((item) => accepted.includes(item))).toBe(false);
  });
});

describe("the bell drawer", () => {
  it("shows one row for each person, and says how many more alerts that person has", () => {
    const own = activeTaskItems(seed, NOW).filter((item) => deskCountsAlert(item, COORDINATOR));
    const { act, wait, accepted, meeting, more } = bellSections(own, seed);
    const shown = [...act, ...wait, ...accepted];
    expect(new Set(shown.map(alertPersonKey)).size).toBe(shown.length);
    const hidden = [...more.values()].reduce((sum, count) => sum + count, 0);
    const alerts = own.filter((item) => alertGroupOf(item) !== "running" && !meeting.includes(item));
    expect(shown.length + hidden).toBe(alerts.length);
    expect(alertsNowFigures(own, 0).outstanding).toBe(shown.length);
  });

  it("holds only the transport officer's own rows for the transport officer", () => {
    const own = activeTaskItems(seed, NOW).filter((item) => deskCountsAlert(item, OFFICER));
    expect(own.length).toBeGreaterThan(0);
    expect(own.every((item) => item.ownerDesk?.role === "officer")).toBe(true);
  });
});
