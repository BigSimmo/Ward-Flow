import { describe, expect, it } from "vitest";

import { alertChecks } from "@/components/ward-management/alerts/alerts-checks";
import { alertKindLabel, type AlertKind } from "@/components/ward-management/alerts/alerts-model";

/**
 * REG-323: the Alerts screen said "Checking N kinds" while it listed kinds the strip never named, so a
 * listed alert could sit above "all clear". Every kind has a check; a running target is not an alert.
 * The record below fails to compile when a kind is added without being listed here.
 */
const KINDS: Record<Exclude<AlertKind, "running">, true> = {
  awol: true,
  legal: true,
  declines: true,
  unsuitable: true,
  nobed: true,
  hold: true,
  transport: true,
  planned: true,
  notify: true,
  target: true,
  duplicate: true,
  heldbed: true,
  pullnow: true,
  agreed: true,
  reminder: true,
  unasked: true,
  nocrew: true,
  noorder: true,
  arrived: true,
  morning: true,
  nodate: true,
};

const checksFor = (over: Partial<Parameters<typeof alertChecks>[0]> = {}) =>
  alertChecks({ allInbox: [], openMovements: [], referrals: [], movements: [], now: 0, ...over });

describe("Alerts' Checking strip", () => {
  it("has a check for every kind of alert the screen can list", () => {
    const checked = new Set(checksFor({ awaitingPull: 0 }).flatMap((check) => check.kind ?? []));
    for (const kind of Object.keys(KINDS) as AlertKind[]) expect(checked, alertKindLabel(kind)).toContain(kind);
  });

  it("counts accepted people with no bed pulled, and leaves held beds to the coordinator", () => {
    expect(checksFor({ awaitingPull: 3 }).some((check) => check.n === 3)).toBe(true);
    expect(checksFor({ coordDesk: false }).some((check) => check.kind === "heldbed")).toBe(false);
  });
});
