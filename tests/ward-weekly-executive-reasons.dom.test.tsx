// R2-40-01 (Josh, 26 Dec 2026): the executive's weekly report carries readmissions and delayed days by
// reason, with small numbers still hidden.
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { projectExecutiveReportingFoundation } from "@/components/ward-management/statistics/executive-statistics-projector";
import { ReleasedDelayedReasonsCard } from "@/components/ward-management/statistics/redesign/statistics-redesign-delayed-reasons";
import { wardPlaceLookup } from "@/components/ward-management/ward-access-places";
import { delayedBedDaysByReason } from "@/components/ward-management/ward-delayed-discharge";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

afterEach(cleanup);

const state = seedWardFlowState();
const data = projectExecutiveReportingFoundation(
  state,
  { role: "executive", scope: { kind: "statewide" } },
  {
    now: NOW_ANCHOR,
    dayZero: "2026-10-24T00:00:00.000Z",
    startedAt: "2026-10-24T00:00:00.000Z",
    places: wardPlaceLookup(state.units),
  },
);

describe("R2-40-01: executive weekly report", () => {
  it("carries both figures every week, and no bed days where the stays are hidden", () => {
    for (const { week, report } of data.weeks) {
      expect(report.readmissions).toBeDefined();
      const source = delayedBedDaysByReason(
        state.admissions,
        state.units.map((unit) => unit.id),
        { from: week.start, to: week.countedEnd },
      ).network;
      for (const row of report.delayedReasons!.byReason) {
        const actual = source.rows.find((each) => each.reason === row.reason)!;
        if (row.stays.kind === "exact") expect(row.bedDays).toBe(actual.bedDays);
        else expect(row.bedDays).toBeNull();
        if (actual.stays > 0 && actual.stays < 5) expect(row.stays.kind).not.toBe("exact");
      }
    }
  });

  it("lists the reasons in words, with a hidden reason's days not shown", () => {
    render(
      <ReleasedDelayedReasonsCard
        data={{
          stays: { kind: "withheld" },
          byReason: [
            { reason: "NDIS", stays: { kind: "exact", value: 8 }, bedDays: 31.5 },
            { reason: "SAT / Public Guardian", stays: { kind: "small" }, bedDays: null },
            { reason: "Several", stays: { kind: "exact", value: 0 }, bedDays: 0 },
          ],
        }}
      />,
    );
    const rows = screen.getAllByRole("listitem").map((row) => row.textContent);
    expect(rows).toEqual(["NDIS8 stays31.5", "SAT / Guardianfewer than 5 staysnot shown"]);
  });
});
