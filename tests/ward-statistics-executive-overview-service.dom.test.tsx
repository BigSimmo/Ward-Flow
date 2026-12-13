import { act, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { resetWardAccessStoreForTests, setWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { setWardFeatureFlagOnDevice } from "@/components/ward-management/shell/ward-feature-flag-store";
import { StatisticsOverviewScreen } from "@/components/ward-management/statistics/statistics-overview-screen";
import { StatisticsScreen } from "@/components/ward-management/statistics/statistics-screen";
import { StatisticsServiceScreen } from "@/components/ward-management/statistics/statistics-service-screen";
import { ExecutiveNetworkOverviewCards } from "@/components/ward-management/statistics/statistics-network-cards";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { ToastProvider, WF_PHONE_QUERY } from "@/components/wf";
import { ExecutiveStatisticsProvider } from "@/components/ward-management/statistics/executive-statistics-context";
import { projectExecutiveReportingFoundation } from "@/components/ward-management/statistics/executive-statistics-projector";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { wardPlaceLookup } from "@/components/ward-management/ward-access-places";

// A16-04: the app shows only travel bands someone has checked (none yet). This file tests a
// mechanism that needs bands, so importing this swaps in the tests' own invented table.
import "./helpers/ward-test-travel-bands";

/**
 * Executive Statistics on the Overview and one health service (role access plan, Josh's yes 15 Oct
 * 2026): counts only. A small count of people below the hero reads "fewer than 5", a part beside a
 * hidden one is not shown, and each list of people gives way to a note. Beds stay exact. The
 * coordinator, and every desk with the flag off, sees today's screen. Seed data only.
 */

function asDesk(role: "executive" | "coordinator", flag: boolean) {
  act(() => {
    setWardFeatureFlagOnDevice("role-access", flag);
    setWardAccess({ role, scope: { kind: "statewide" } });
  });
}

function asPhone() {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: query === WF_PHONE_QUERY,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
}

function renderScreen(node: ReactNode, executive = false) {
  if (executive) {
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
    const binding = { actorId: "synthetic-service-report", accessContext: "b".repeat(64), epoch: 0, revision: 1 };
    return render(
      <ToastProvider>
        <ExecutiveStatisticsProvider
          binding={binding}
          snapshot={{ binding, receivedAt: 100, expiresAt: 200, data }}
          now={150}
        >
          {node}
        </ExecutiveStatisticsProvider>
      </ToastProvider>,
    );
  }
  return render(
    <ToastProvider>
      <WardFlowProvider initialNow={NOW_ANCHOR}>{node}</WardFlowProvider>
    </ToastProvider>,
  );
}

const text = (testId: string) => (screen.getByTestId(testId).textContent ?? "").trim();

afterEach(() => {
  act(() => {
    setWardFeatureFlagOnDevice("role-access", null);
    resetWardAccessStoreForTests();
  });
  vi.unstubAllGlobals();
});

describe("Overview on the executive desk, counts only", () => {
  it("words small decline and decision counts, and keeps beds exact", () => {
    asDesk("executive", true);
    renderScreen(<StatisticsOverviewScreen />);

    // Seed: two no-bed declines, from two of the movements, two escalated. Two, and seven in all, since
    // D-189 item 8(a): SJGS Adult Secure is no longer ruled out on the invented authorisation flag, so
    // WF-009's sample story gives it a synthetic "No suitable bed" decline.
    expect(text("ward-statistics-overview-decline-no_suitable_bed")).toBe("fewer than 5");
    expect(text("ward-statistics-overview-decline-sex_designation_unavailable")).toBe("none");
    expect(text("ward-statistics-overview-declines-total")).toBe("7");
    expect(text("ward-statistics-overview-declines-movements-with")).toBe("fewer than 5");
    expect(text("ward-statistics-overview-refused-so-far-escalated")).toBe("fewer than 5");
    // A worded bar reads its words to a screen reader, not the number.
    const chart = within(screen.getByTestId("ward-statistics-overview-declines-table"));
    expect(chart.getByText("No suitable bed: fewer than 5")).toBeInTheDocument();

    // Bed figures stay exact: one bed pending preparation, 45 physically empty.
    expect(text("ward-statistics-overview-preparing-value")).toBe("1");
    expect(text("ward-statistics-overview-capacity-empty")).toBe("45");
  });

  it("words the admission stages table, whose parts add up to its total row", () => {
    asDesk("executive", true);
    renderScreen(<StatisticsOverviewScreen />);
    fireEvent.click(screen.getByRole("radio", { name: "Table" }));
    expect(text("ward-statistics-overview-stage-no-bed-yet")).toBe("fewer than 5");
  });

  it("shows the coordinator the exact counts", () => {
    asDesk("coordinator", true);
    renderScreen(<StatisticsOverviewScreen />);
    expect(text("ward-statistics-overview-decline-no_suitable_bed")).toBe("2"); // two since D-189 item 8(a)
    expect(text("ward-statistics-overview-declines-movements-with")).toBe("2");
    expect(text("ward-statistics-overview-refused-so-far-escalated")).toBe("2");
  });

  it("shows the executive the exact counts while the flag is off", () => {
    asDesk("executive", false);
    renderScreen(<StatisticsOverviewScreen />);
    expect(text("ward-statistics-overview-decline-no_suitable_bed")).toBe("2"); // two since D-189 item 8(a)
    expect(text("ward-statistics-overview-declines-movements-with")).toBe("2");
    expect(text("ward-statistics-overview-refused-so-far-escalated")).toBe("2");
    expect(screen.queryByText("fewer than 5")).toBeNull();
    expect(screen.queryByText("not shown")).toBeNull();
  });
});

describe("the phone More figures sheet on the executive desk, counts only (D-77 change 9)", () => {
  function openMoreFigures() {
    fireEvent.click(screen.getByTestId("ward-statistics-more-figures"));
    return within(screen.getByRole("dialog"));
  }

  it("words a small decline the way the desktop does", () => {
    asPhone();
    asDesk("executive", true);
    renderScreen(<StatisticsScreen />, true);
    const declines = within(openMoreFigures().getByRole("list", { name: "Declines by reason" }));
    // Seed: one no-bed decline.
    expect(declines.getAllByText("fewer than 5").length).toBeGreaterThan(0);
    for (const item of declines.getAllByRole("listitem")) expect(item.textContent).not.toMatch(/\D[1-4]$/u);
  });

  it("shows the coordinator the exact counts", () => {
    asPhone();
    asDesk("coordinator", true);
    renderScreen(<StatisticsScreen />);
    const sheet = openMoreFigures();
    expect(sheet.queryByText("fewer than 5")).toBeNull();
    expect(sheet.queryByText("not shown")).toBeNull();
  });
});

describe("one health service on the executive desk, counts only", () => {
  it("words small referral and far-from-home counts, and keeps ready beds exact", () => {
    asDesk("executive", true);
    renderScreen(<StatisticsServiceScreen serviceId="North Metro" />, true);

    // The complete release withholds these related small counts across the report bundle.
    for (const id of [
      "ward-statistics-service-placement-raised",
      "ward-statistics-service-placement-within",
      "ward-statistics-service-out-of-area-value",
      "ward-statistics-service-out-of-area-band-air_transport_only-count",
    ]) {
      expect(text(id)).toBe("not shown");
      expect(text(id)).not.toBe("fewer than 5");
    }
    expect(text("ward-statistics-service-out-of-area-band-three_hours_or_more-count")).toBe("0");

    // 4 -> 3 (13 Nov 2026): the sample day's closed ward is now SCGH Older Adult (no ward carries two
    // adverse examples), so its ready bed is closed to admissions.
    expect(text("ward-statistics-service-ready-total")).toBe("3");
    expect(text("ward-statistics-service-exec-total-beds")).toBe("65");
  });

  it("hides the part beside a lone hidden one, so it cannot be worked back from Raised", () => {
    asDesk("executive", true);
    renderScreen(<StatisticsServiceScreen serviceId="East Metro" />, true);

    // The complete release withholds the total as well as its complementary parts.
    expect(text("ward-statistics-service-placement-raised")).toBe("not shown");
    expect(text("ward-statistics-service-placement-raised")).not.toBe("16");
    expect(text("ward-statistics-service-placement-to-South Metro-count")).toBe("not shown");
    expect(text("ward-statistics-service-placement-to-South Metro-count")).not.toBe("fewer than 5");
    expect(text("ward-statistics-service-placement-not-yet")).toBe("not shown");
    expect(text("ward-statistics-service-placement-elsewhere")).toBe("not shown");
    expect(text("ward-statistics-service-placement-elsewhere")).not.toBe("fewer than 5");
  });

  it("replaces the ED swarm and the far-from-home table with the note", () => {
    asDesk("executive", true);
    renderScreen(<StatisticsServiceScreen serviceId="North Metro" />, true);

    expect(screen.queryByTestId("ward-statistics-service-ed-swarm")).toBeNull();
    expect(screen.getByTestId("ward-statistics-service-ed-swarm-not-listed")).toHaveTextContent(
      "people are not listed",
    );
    // The out-of-area ledger sits behind the People view of "Far from home and out of area".
    fireEvent.click(
      within(screen.getByRole("radiogroup", { name: "Far from home view" })).getByRole("radio", { name: "People" }),
    );
    const repatriation = within(screen.getByTestId("ward-statistics-service-repatriation"));
    expect(repatriation.queryByRole("table")).toBeNull();
    expect(repatriation.getByTestId("ward-statistics-service-repatriation-not-listed")).toBeInTheDocument();
  });

  it("on a phone, counts the people far from home without listing them", () => {
    asPhone();
    asDesk("executive", true);
    renderScreen(<StatisticsServiceScreen serviceId="North Metro" />, true);

    const row = screen.getByTestId("ward-statistics-service-phone-out-of-area");
    expect(row).toHaveTextContent("not shown people out of area");
    expect(row).not.toHaveTextContent("fewer than 5 people out of area");
    // Bed days add up each stay, so beside a withheld count they are not shown either.
    expect(row).toHaveTextContent("bed days not shown");
    fireEvent.click(row);
    expect(screen.getByTestId("ward-statistics-service-phone-out-of-area-not-listed")).toBeInTheDocument();
  });

  it("shows the coordinator, and the executive with the flag off, the exact counts and the lists", () => {
    asDesk("coordinator", true);
    const first = renderScreen(<StatisticsServiceScreen serviceId="North Metro" />);
    expect(text("ward-statistics-service-placement-raised")).toBe("3"); // 2 -> 3 (3 Nov 2026): one S6 example referral raised at a North Metro site
    expect(text("ward-statistics-service-out-of-area-value")).toBe("4");
    expect(screen.getByTestId("ward-statistics-service-ed-swarm")).toBeInTheDocument();
    first.unmount();

    asDesk("executive", false);
    renderScreen(<StatisticsServiceScreen serviceId="East Metro" />);
    // 15 -> 17 (3 Nov 2026): two S6 example referrals from East Metro sites, declined, not placed.
    // 17 -> 16 (A16-14, 13 Nov 2026): the Armadale legal-form worked examples are off by default.
    expect(text("ward-statistics-service-placement-not-yet")).toBe("16");
    fireEvent.click(
      within(screen.getByRole("radiogroup", { name: "Far from home view" })).getByRole("radio", { name: "People" }),
    );
    expect(within(screen.getByTestId("ward-statistics-service-repatriation")).getByRole("table")).toBeInTheDocument();
    expect(screen.queryByTestId("ward-statistics-people-not-listed")).toBeNull();
  });
});

describe("executive occupancy by health service (audit M6)", () => {
  it("reads a service with no beds counted as a dash, never 0%", () => {
    asDesk("executive", true);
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
    const [empty, counted] = data.services;
    expect(empty && counted).toBeTruthy();
    const none = { ...empty!.beds, total: 0, occupied: 0, inUse: 0, pulled: 0, ready: 0, closed: 0 };
    const services = [{ ...empty!, beds: none, wardsOverOccupancyLine: 0 }, ...data.services.slice(1)];
    render(
      <ToastProvider>
        <ExecutiveNetworkOverviewCards part="occupancy" data={{ ...data, services }} />
      </ToastProvider>,
    );
    const tiles = screen.getAllByTestId(/^ward-statistics-service-tile-/u);
    expect(tiles.length).toBeGreaterThan(1);
    expect(tiles[0]!.textContent).toContain("—");
    expect(tiles[0]!.textContent).not.toMatch(/(^|\D)0%/u);
    // Second visual review (13 Dec 2026): no ward at or over the line, so no "0 wards at 95%+".
    expect(tiles[0]!.textContent).not.toMatch(/wards? at \d+%\+/u);
    // A counted service still shows its whole percent, so the dash is not every tile's.
    expect(tiles[1]!.textContent).toMatch(/\d+%/u);
  });
});
