import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import { downtimePack, type DowntimePackInput } from "@/components/ward-management/reports/downtime-pack";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { createPatientResolver } from "@/components/ward-management/ward-patient-resolver";
import { demoDayZero } from "@/components/ward-management/ward-clock";
import type { Unit } from "@/components/ward-management/ward-model";
import { wardBedListRows } from "@/components/ward-management/ward/ward-bed-list-pack-rows";

import { blankCssComments } from "./helpers/strip-source-comments";

function printBlocks(path: string): string {
  const css = blankCssComments(readFileSync(resolve(process.cwd(), path), "utf8"));
  return css.split("@media print").slice(1).join("\n");
}

/** P047 (safe part): the pack must never silently count every ward when the caller forgot its own list. */
describe("downtime pack ward list", () => {
  it("refuses to build without an explicit bedUnits list", () => {
    const state = seedWardFlowState();
    const input = {
      units: state.units,
      admissions: state.admissions,
      bedReleases: state.bedReleases,
      leaveBeds: state.leaveBeds,
      movements: state.movements,
      now: NOW_ANCHOR,
      identify: () => "Synthetic person",
    } as unknown as DowntimePackInput;
    expect(() => downtimePack(input)).toThrow(/bedUnits/);
  });

  it("counts exactly the wards it is given", () => {
    const state = seedWardFlowState();
    const own = state.units.slice(0, 1);
    const pack = downtimePack({ ...state, bedUnits: own, now: NOW_ANCHOR, identify: () => "Synthetic person" });
    expect(pack.wards.map((ward) => ward.unitId)).toEqual([own[0].id]);
  });
});

/** D-339 item 7: the pack carries the bed-by-bed list of the desk's own wards, and none for an ED desk. */
describe("downtime pack bed-by-bed list", () => {
  const state = seedWardFlowState();
  const dayZero = demoDayZero(new Date("2026-10-19T00:00:00Z"));
  const bedList = (unit: Unit) =>
    wardBedListRows({
      unit,
      admissions: state.admissions,
      bedReleases: state.bedReleases,
      leaveBeds: state.leaveBeds,
      movements: state.movements,
      resolvePatientIdentity: createPatientResolver(state),
      now: NOW_ANCHOR,
      criteriaLedOn: false,
      patients: state.patients,
      plannedAdmissions: state.plannedAdmissions,
      dayZero,
      wardReferralInbox: () => [],
    });
  const base = { ...state, now: NOW_ANCHOR, identify: () => "Synthetic person", bedList };

  it("lists every bed of only the desk's own wards", () => {
    const own = state.units.filter((unit) => state.admissions.some((stay) => stay.unitId === unit.id)).slice(0, 1);
    const pack = downtimePack({ ...base, bedUnits: own });
    expect(pack.wards).toHaveLength(1);
    const rows = pack.wards[0].bedList!;
    expect(rows).toHaveLength(own[0].beds);
    expect(rows.map((row) => row.bedNumber)).toEqual(Array.from({ length: own[0].beds }, (_, i) => i + 1));
    // Someone is named in a bed, with a legal status, as the ward's printed bed list shows.
    const occupied = rows.find((row) => row.state === "Occupied")!;
    expect(occupied.person).not.toBe("");
    expect(occupied.legalStatus).not.toBe("");
    expect(occupied.expectedOut).not.toBe("");
  });

  it("an ED desk (no wards) carries no bed list (R-FIGS-8)", () => {
    const pack = downtimePack({ ...base, bedUnits: [] });
    expect(pack.wards).toEqual([]);
  });

  it("shows leave and absence without leave as the bed list does", () => {
    const leave = state.leaveBeds[0];
    const unit = state.units.find((row) => row.id === leave.unitId)!;
    const pack = downtimePack({ ...base, bedUnits: [unit] });
    expect(pack.wards[0].bedList!.some((row) => row.state === "On leave" || row.state === "Absent without leave")).toBe(
      true,
    );
  });

  it("a form end reads Ends, with a date", () => {
    const rows = state.units.flatMap((unit) => bedList(unit));
    const ends = rows.filter((row) => row.formEnd !== "");
    for (const row of ends) expect(row.formEnd).toMatch(/^(Ends|Ended) /u);
  });
});

/** P048: the downtime pack and discharges print views set the paper like the bed-meeting sheet does. */
describe("print page rules", () => {
  for (const path of [
    "src/components/ward-management/reports/reports.module.css",
    "src/components/ward-management/discharges/discharges.module.css",
  ]) {
    it(`${path} sets an A4 @page inside @media print`, () => {
      expect(printBlocks(path)).toMatch(/@page\s*\{[^}]*size:\s*A4 portrait;[^}]*margin:\s*10mm;/i);
    });
  }
});
