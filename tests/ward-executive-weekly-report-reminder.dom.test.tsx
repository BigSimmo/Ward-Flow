import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => "/bedchart/statistics",
}));

import { StatisticsScreen } from "@/components/ward-management/statistics/statistics-screen";
import { ExecutiveStatisticsProvider } from "@/components/ward-management/statistics/executive-statistics-context";
import { projectExecutiveReportingFoundation } from "@/components/ward-management/statistics/executive-statistics-projector";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { wardPlaceLookup } from "@/components/ward-management/ward-access-places";
import { installMatchMediaStub } from "./setup/jsdom.setup";

// Day zero is Monday 7 Dec 2026 00:00 Perth, so `now` is minutes into that Monday.
const MONDAY_DAY_ZERO = "2026-12-06T16:00:00.000Z";
const state = seedWardFlowState();
const binding = { actorId: "synthetic-weekly", accessContext: "a".repeat(64), epoch: 0, revision: 7 };

function renderAt(minutesIntoMonday: number) {
  const data = projectExecutiveReportingFoundation(
    state,
    { role: "executive", scope: { kind: "statewide" } },
    {
      now: minutesIntoMonday,
      dayZero: MONDAY_DAY_ZERO,
      startedAt: MONDAY_DAY_ZERO,
      places: wardPlaceLookup(state.units),
    },
  );
  return render(
    <ExecutiveStatisticsProvider
      binding={binding}
      snapshot={{ binding, receivedAt: 100, expiresAt: 200, data }}
      now={150}
      controls={{ executive: true, paused: false, togglePause: null }}
    >
      <StatisticsScreen />
    </ExecutiveStatisticsProvider>,
  );
}

describe("executive Statistics weekly report reminder (D-363)", () => {
  afterEach(cleanup);
  installMatchMediaStub();

  it("shows the reminder with a link to the weekly report on Monday after 08:00 Perth", () => {
    renderAt(9 * 60);
    expect(screen.getByTestId("ward-alerts-weekly-report")).toBeTruthy();
    expect(screen.getByText("This week's report is ready")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Open the weekly report" }).getAttribute("href")).toBe(
      "/bedchart/statistics/weekly",
    );
  });

  it("stays away before 08:00 Monday", () => {
    renderAt(7 * 60);
    expect(screen.queryByTestId("ward-alerts-weekly-report")).toBeNull();
  });
});
