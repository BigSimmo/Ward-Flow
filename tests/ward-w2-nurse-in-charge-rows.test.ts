/**
 * REG-31, BL-31 and PJ-13 (26 Dec 2026): late morning numbers, stays with no expected discharge date and
 * a delivered person nobody has checked in are amber rows for the nurse in charge of that ward.
 * Synthetic data only.
 */
import { describe, expect, it } from "vitest";

import { alertActionFor, alertKindOf, resolveAlertSubject } from "@/components/ward-management/alerts/alerts-model";
import { taskItems, type TaskSource } from "@/components/ward-management/ward-act-now-items";
import {
  alertKindKeyOf,
  alertMayPush,
  alertOwnedBy,
  alertPushId,
} from "@/components/ward-management/ward-alert-owners";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { inboxItemIsActNow, inboxRowExists } from "@/components/ward-management/ward-inbox-reducer";
import type { WardAccess } from "@/components/ward-management/ward-role-access";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { needsExpectedDatePrompt } from "@/components/ward-management/ward-stranded";

const seed = seedWardFlowState();
const NOW = NOW_ANCHOR;
const undated = seed.admissions.find((stay) => needsExpectedDatePrompt(stay, NOW))!;
const WARD = undated.unitId;
const OTHER = seed.units.find((unit) => unit.id !== WARD)!.id;
const deskOf = (unitId: string): WardAccess => ({ role: "ward", scope: { kind: "ward", unitIds: [unitId] } });
const rows = (over: Partial<TaskSource> = {}, now = NOW) => taskItems({ ...seed, ...over }, now);
const own = { ownWardIds: [WARD] };
const ofKind = (items: ReturnType<typeof rows>, key: string) => items.filter((item) => alertKindKeyOf(item.id) === key);

describe("a ward's own reminders", () => {
  it("shows late morning numbers once they are due, until the ward confirms them today", () => {
    const [row, ...rest] = ofKind(rows(own), "morning_numbers_late");
    expect(rest).toEqual([]);
    expect(row).toMatchObject({ tone: "warning", title: "Morning numbers not confirmed", since: 570 });
    expect(alertOwnedBy(row!, deskOf(WARD))).toBe(true);
    expect(alertOwnedBy(row!, deskOf(OTHER))).toBe(false);
    expect(ofKind(rows(own, 540), "morning_numbers_late")).toEqual([]);
    const confirmedAt = (when: number) => ({
      morningRollupConfirmations: { [WARD]: { confirmedAt: when, confirmedByRole: "ward", expectedDischarges: 0 } },
    });
    expect(ofKind(rows({ ...own, ...confirmedAt(550) }), "morning_numbers_late")).toEqual([]);
    expect(ofKind(rows({ ...own, ...confirmedAt(550 - 1440) }), "morning_numbers_late")).toHaveLength(1);
  });

  it("shows one row for a ward's stays with no discharge date, amber, and never pushes it", () => {
    const [row, ...rest] = ofKind(rows(own), "discharge_date_prompt");
    expect(rest).toEqual([]);
    const stays = seed.admissions.filter((stay) => stay.unitId === WARD && needsExpectedDatePrompt(stay, NOW)).length;
    expect(row!.detail).toContain(`${stays} ${stays === 1 ? "stay" : "stays"} of 48 h`);
    expect(row!.tone).toBe("warning");
    expect(inboxItemIsActNow(row!.id)).toBe(false);
    expect(alertMayPush(row!)).toBe(false);
    expect(inboxRowExists(seed, row!.id)).toBe(true);
  });

  it("raises them only on the ward's own desk", () => {
    const keys = rows().map((item) => alertKindKeyOf(item.id));
    expect(keys).not.toContain("morning_numbers_late");
    expect(keys).not.toContain("discharge_date_prompt");
  });

  it("names the ward and opens the page where it is done", () => {
    for (const row of [...ofKind(rows(own), "morning_numbers_late"), ...ofKind(rows(own), "discharge_date_prompt")]) {
      const subject = resolveAlertSubject(undefined, "", {}, seed.units, undefined, undefined, undefined, row.place);
      expect(subject.displayName).toBe(subject.from);
      expect(subject.from).toBe(seed.units.find((unit) => unit.id === WARD)!.name);
      const action = alertActionFor(row, subject);
      expect(action.kind === "link" && action.href).toMatch(new RegExp(`^/bedchart/ward/${WARD}\\?tab=`, "u"));
    }
  });
});

describe("a delivered person nobody has checked in (PJ-13)", () => {
  const base = seed.movements.find(
    (movement) => movement.stage === "moving" && movement.transport && !movement.closure,
  )!;
  const delivered = {
    ...base,
    acceptedUnitId: base.acceptedUnitId ?? WARD,
    transport: { ...base.transport!, arrivedAt: NOW - 12, diversion: undefined },
  };
  const find = (movement: typeof base) => ofKind(rows({ movements: [movement] }), "arrived_not_checked_in");

  it("is an amber row for the accepting ward, from the delivery until the ward confirms", () => {
    const [row] = find(delivered);
    expect(row).toMatchObject({ tone: "warning", title: "Arrived, ward to check in", since: NOW - 12 });
    expect(alertOwnedBy(row!, deskOf(delivered.acceptedUnitId))).toBe(true);
    expect(alertPushId(row!)).toBe(row!.id);
    expect(alertKindOf(row!.id)).toBe("arrived");
    expect(find(base)).toEqual([]);
    expect(find({ ...delivered, stage: "arrived" })).toEqual([]);
  });
});
