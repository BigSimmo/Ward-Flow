/**
 * D-562 (Josh, 31 Dec 2026), items 2, 3 and 5, and REG-31. Synthetic data only.
 * - Item 2: a referral sent straight from an ED or team, with no bed journey, that every ward declined is
 *   one amber row for the bed coordinator, never a phone alert.
 * - Item 3: an Act now row is red only when overdue, due now or no ward suits. Every ward declined is
 *   amber and never pushed; "No eligible bed" stays red and pushed (D-333).
 * - Item 5: a site bed manager's bell counts the bed problems at their own hospital, view only.
 * - REG-31: the late morning numbers row is a bell row only.
 */
import { describe, expect, it } from "vitest";

import { actNowRowIsRed, drawnTone } from "@/components/ward-management/alerts/alerts-model";
import {
  alertMayPush,
  bedManagerCountsAlert,
  deskCanReadRow,
  deskCountsAlert,
  withAlertOwners,
} from "@/components/ward-management/ward-alert-owners";
import type { InboxItem } from "@/components/ward-management/ward-derivations";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import {
  ALL_WARDS_FULL_INBOX_ID,
  INBOX_CATEGORIES,
  inboxItemIsActNow,
  inboxRowExists,
} from "@/components/ward-management/ward-inbox-reducer";
import type { Movement } from "@/components/ward-management/ward-model";
import type { WardAccess } from "@/components/ward-management/ward-role-access";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { stuckRowItems } from "@/components/ward-management/ward-stuck-rows";
import { CircleAlert } from "lucide-react";

const NOW = NOW_ANCHOR;
const URGENT = 60;
const seed = seedWardFlowState();
const row = (id: string, extra: Partial<InboxItem> = {}): InboxItem => ({
  id,
  kind: "fact",
  tone: "danger",
  icon: CircleAlert,
  title: "Synthetic row",
  detail: "WF-900",
  owner: "Bed coordinator",
  movementId: "WF-900",
  ...extra,
});

describe("D-562 item 3: Act now is red only when overdue, due now or no ward suits", () => {
  it("draws every ward declined amber, still in Act now, with no phone alert", () => {
    const declined = row(`${INBOX_CATEGORIES.destinations_declined.idPrefix}WF-900`);
    expect(inboxItemIsActNow(declined.id)).toBe(true);
    expect(actNowRowIsRed(declined, NOW, URGENT)).toBe(false);
    expect(alertMayPush(declined)).toBe(false);
  });

  it("keeps No eligible bed red with a phone alert (D-333), and the All wards full row is not red", () => {
    const noBed = row(`${INBOX_CATEGORIES.no_eligible_bed.idPrefix}WF-900`);
    expect(actNowRowIsRed(noBed, NOW, URGENT)).toBe(true);
    expect(alertMayPush(noBed)).toBe(true);
    expect(actNowRowIsRed(row(ALL_WARDS_FULL_INBOX_ID), NOW, URGENT)).toBe(false);
  });

  it("is red when the row says overdue or its time is within the urgent window, amber otherwise", () => {
    const unlawful = `${INBOX_CATEGORIES.destination_unlawful.idPrefix}WF-900`;
    expect(actNowRowIsRed(row(unlawful), NOW, URGENT)).toBe(false);
    expect(actNowRowIsRed(row(unlawful, { detail: "WF-900 · 2h 5m overdue" }), NOW, URGENT)).toBe(true);
    expect(actNowRowIsRed(row(unlawful, { dueAt: NOW + URGENT }), NOW, URGENT)).toBe(true);
    expect(actNowRowIsRed(row(unlawful, { dueAt: NOW + URGENT + 1 }), NOW, URGENT)).toBe(false);
    expect(actNowRowIsRed(row(`${INBOX_CATEGORIES.legal_timing_breached.idPrefix}WF-900`), NOW, URGENT)).toBe(true);
  });
});

describe("REG-31: the late morning numbers row is a bell row only", () => {
  it("never sends a phone or open-tab alert", () => {
    expect(
      alertMayPush(row(`${INBOX_CATEGORIES.morning_numbers_late.idPrefix}rph-adult-secure`, { tone: "warning" })),
    ).toBe(false);
  });
});

describe("D-562 item 2: every ward declined a referral with no bed journey", () => {
  const referralRows = stuckRowItems(seed, NOW).filter(
    (item) => item.id.startsWith(INBOX_CATEGORIES.no_ward_asked.idPrefix) && item.movementId === "",
  );

  it("raises one amber row for the bed coordinator, which never pushes and can be snoozed", () => {
    expect(referralRows.length).toBeGreaterThan(0);
    const coordinator: WardAccess = { role: "coordinator", scope: { kind: "statewide" } };
    for (const item of withAlertOwners(seed, referralRows, NOW)) {
      expect(item.tone).toBe("warning");
      expect(item.title).toBe("Every ward asked declined");
      expect(inboxItemIsActNow(item.id)).toBe(false);
      expect(alertMayPush(item)).toBe(false);
      expect(deskCountsAlert(item, coordinator)).toBe(true);
      expect(deskCanReadRow(item, "coordinator")).toBe(true);
      expect(inboxRowExists(seed, item.id)).toBe(true);
    }
  });

  it("is never raised for a referral that has a bed journey", () => {
    const onJourney = new Set(seed.movements.flatMap((movement) => movement.referralId ?? []));
    for (const item of referralRows)
      expect(onJourney.has(item.id.slice(INBOX_CATEGORIES.no_ward_asked.idPrefix.length))).toBe(false);
  });
});

describe("D-562 item 5: the site bed manager's bell counts bed problems at their own hospital", () => {
  const unit = seed.units[0]!;
  const other = seed.units.find((candidate) => candidate.siteCode !== unit.siteCode)!;
  const movementAt = (unitId: string) => ({ ...seed.movements[0]!, id: "WF-900", acceptedUnitId: unitId }) as Movement;
  const source = (unitId: string) => ({ ...seed, movements: [movementAt(unitId)] });
  const manager: WardAccess = { role: "bed_manager", scope: { kind: "site", siteCode: unit.siteCode } };
  const expired = row(`${INBOX_CATEGORIES.bed_pull_expired.idPrefix}WF-900`);

  it("counts a bed problem on a ward at their hospital, not one elsewhere", () => {
    expect(bedManagerCountsAlert(source(unit.id), expired, manager)).toBe(true);
    expect(bedManagerCountsAlert(source(other.id), expired, manager)).toBe(false);
  });

  it("counts no other kind of alert, and no other desk", () => {
    const declined = row(`${INBOX_CATEGORIES.destinations_declined.idPrefix}WF-900`);
    expect(bedManagerCountsAlert(source(unit.id), declined, manager)).toBe(false);
    const coordinator: WardAccess = { role: "coordinator", scope: { kind: "statewide" } };
    expect(bedManagerCountsAlert(source(unit.id), expired, coordinator)).toBe(false);
  });

  it("stays view only: the bed manager owns no alert, so no phone alert is added", () => {
    expect(deskCountsAlert(expired, manager)).toBe(false);
  });
});

describe("D-562 item 3 in the bell drawer", () => {
  it("draws an every-ward-declined row amber and keeps No eligible bed red", () => {
    const declined = row(`${INBOX_CATEGORIES.destinations_declined.idPrefix}x`);
    const noBed = row(`${INBOX_CATEGORIES.no_eligible_bed.idPrefix}x`);
    expect(drawnTone(declined, NOW, URGENT)).toBe("warning");
    expect(drawnTone(noBed, NOW, URGENT)).toBe("danger");
    expect(drawnTone(row("x", { tone: "neutral" }), NOW, URGENT)).toBe("neutral");
  });
});
