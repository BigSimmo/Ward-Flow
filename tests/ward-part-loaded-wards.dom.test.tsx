import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

/** BL-23 (D-715): the screens over a network whose first ward did not load. Synthetic seed only. */
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  usePathname: () => "/bedchart/capacity",
}));
vi.mock("@/components/ward-management/ward-flow-provider", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/components/ward-management/ward-flow-provider")>();
  return {
    ...actual,
    useWardFlow: () => mockContext,
    useWardFlowSelect: () => mockContext,
    useOptionalWardFlowSelect: () => mockContext,
    useDueSoonThresholds: () => dueSoonThresholdsOf(mockContext.configuration),
    useWardNetwork: () => activeWardNetwork(),
    useWardFlowClock: () => mockContext.now,
    useWardClock: () => mockContext.now,
  };
});

import { CapacityScreen } from "@/components/ward-management/capacity/capacity-screen";
import { WardNotLoadedNote } from "@/components/ward-management/shell/ward-not-loaded-note";
import { dueSoonThresholdsOf } from "@/components/ward-management/ward-clock";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { activeWardNetwork, NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { unitHealthService } from "@/components/ward-management/ward-service-scope";
import { WardUnresolvedBody } from "@/components/ward-management/ward-unresolved-body";

const seeded = seedWardFlowState();
const GONE = seeded.units[0]!;
const mockContext = {
  ...seeded,
  units: seeded.units.slice(1),
  now: NOW_ANCHOR,
  dispatch: vi.fn(),
  focusMovementId: undefined,
  setFocusMovementId: vi.fn(),
  readDischargeRecords: () => ({ status: "denied" as const }),
  openDischargeRecord: vi.fn(),
  readDischargeRecord: () => null,
};

afterEach(() => {
  cleanup();
  mockContext.units = seeded.units.slice(1);
});

describe("a page where one ward did not load (BL-23, D-715)", () => {
  it("lists the ward as unknown on Capacity and says Ready leaves it out", () => {
    render(<CapacityScreen />);
    expect(screen.getByTestId("capacity-hero-wards-unknown")).toHaveTextContent("1 ward unknown");
    const row = screen.getByTestId("capacity-map-ward-unknown");
    expect(row).toHaveTextContent("Beds unknown, this ward did not load.");
    expect(row).toHaveTextContent(GONE.name.split(" ").at(-1)!);
    fireEvent.click(screen.getByTestId("capacity-bed-meeting"));
    expect(screen.getByTestId("bed-meeting-sheet-figure-ready")).toHaveTextContent("1 ward unknown");
    expect(screen.getByTestId("bed-meeting-sheet-not-loaded")).toHaveTextContent(`${GONE.name} did not load.`);
  });

  it("never says a service has no unit when its wards did not load", () => {
    const service = unitHealthService(GONE);
    mockContext.units = seeded.units.filter((unit) => unitHealthService(unit) !== service);
    render(<CapacityScreen />);
    expect(screen.getAllByTestId("capacity-map-ward-unknown").length).toBeGreaterThan(1);
    expect(document.body).not.toHaveTextContent(`${service} has no inpatient unit reporting`);
  });

  it("reads Unknown, never 0, when no ward loaded", () => {
    mockContext.units = [];
    render(<CapacityScreen />);
    expect(screen.getByTestId("capacity-hero-ready")).toHaveTextContent("Unknown");
    expect(screen.getByTestId("capacity-hero-ready")).not.toHaveTextContent("0");
  });

  it("says so on every page, and on the ward's own link", () => {
    render(
      <>
        <WardNotLoadedNote />
        <WardUnresolvedBody unitId={GONE.id} testId="own" />
      </>,
    );
    expect(screen.getByTestId("ward-not-loaded-note")).toHaveTextContent(
      `${GONE.name} did not load. Its beds are unknown and left out of every total.`,
    );
    expect(screen.getByRole("heading", { name: "Beds unknown" })).toBeInTheDocument();
  });

  it("says nothing when every ward loaded", () => {
    mockContext.units = seeded.units;
    render(<WardNotLoadedNote />);
    expect(screen.queryByTestId("ward-not-loaded-note")).toBeNull();
  });
});
