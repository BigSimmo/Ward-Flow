import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
}));
import { BedMeetingAgendaScreen } from "@/components/ward-management/bed-meeting/bed-meeting-agenda-screen";
import { staffingClosures, staffingClosureText } from "@/components/ward-management/capacity/staffing-closures";
import { isBedCountStale } from "@/components/ward-management/ward-clinical-values";
import { WardFlowProvider, useWardFlow } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import type { Unit } from "@/components/ward-management/ward-model";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { WardScreen } from "@/components/ward-management/ward/ward-screen";

const units = seedWardFlowState().units;
const base = { ...units[0]!, isClosed: false, admissionsClosure: undefined, closedBeds: undefined } as Unit;
const mark = (bedNumber: number, reason: "staffing" | "infection_outbreak", reopenedAt?: number) => ({
  bedNumber,
  at: NOW_ANCHOR - 60,
  by: "ward",
  reason,
  ...(reopenedAt === undefined ? {} : { reopenedAt }),
});

describe("closed for staffing (FR-11)", () => {
  it("names only beds and wards closed for staffing", () => {
    const beds = {
      ...base,
      closedBeds: [mark(7, "staffing"), mark(3, "staffing"), mark(4, "infection_outbreak"), mark(5, "staffing", 1)],
    } as Unit;
    expect(staffingClosures([base, beds]).map(staffingClosureText)).toEqual(["Beds 3 and 7 closed for staffing"]);
    const ward = { ...base, isClosed: true, admissionsClosure: { reason: "staffing", at: 1, by: "ward" } } as Unit;
    expect(staffingClosures([ward]).map(staffingClosureText)).toEqual(["Ward closed to admissions for staffing"]);
  });

  it("is its own list on the bed meeting agenda", () => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <BedMeetingAgendaScreen />
      </WardFlowProvider>,
    );
    expect(screen.getByTestId("bed-meeting-agenda-closed-for-staffing")).toHaveTextContent(
      /Bed \d+ closed for staffing/,
    );
  });
});

describe("No change (FR-12)", () => {
  function Figure({ unitId }: { unitId: string }) {
    const { allocatable } = useWardFlow().units.find((unit) => unit.id === unitId)!;
    return (
      <output data-testid="figure">{`${allocatable.value} ${allocatable.confirmedAt} ${allocatable.confirmedBy}`}</output>
    );
  }
  it("reconfirms an aged count in one tap, with the time and desk, then goes", async () => {
    const now = NOW_ANCHOR;
    const unit = units.find((row) => !row.isClosed && isBedCountStale(row.allocatable.confirmedAt, now))!;
    render(
      <WardFlowProvider initialNow={now}>
        <WardScreen unitId={unit.id} />
        <Figure unitId={unit.id} />
      </WardFlowProvider>,
    );
    expect(screen.getByTestId("figure").textContent).not.toContain(`${now}`);
    await act(async () => fireEvent.click(screen.getByTestId("ward-confirm-no-change")));
    expect(screen.getByTestId("figure")).toHaveTextContent(`${unit.allocatable.value} ${now} ward`);
    expect(screen.queryByTestId("ward-confirm-no-change")).toBeNull();
  });
});
