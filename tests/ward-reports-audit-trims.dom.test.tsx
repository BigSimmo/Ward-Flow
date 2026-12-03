import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import StatisticsServicePage from "@/app/bedchart/statistics/service/[serviceId]/page";
import { lastDowntimePack } from "@/components/ward-management/reports/downtime-pack";
import { DowntimePackScreen } from "@/components/ward-management/reports/downtime-pack-screen";
import { StatisticsCommunityScreen } from "@/components/ward-management/statistics/statistics-community-screen";
import { StatisticsCapacityChart } from "@/components/ward-management/statistics/statistics-capacity-chart";
import { StatisticsCompareScreen } from "@/components/ward-management/statistics/statistics-compare-screen";
import { StatisticsTeamsIndexScreen } from "@/components/ward-management/statistics/statistics-teams-index";
import { StatisticsWardsIndexScreen } from "@/components/ward-management/statistics/statistics-wards-index";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR, allUnits } from "@/components/ward-management/ward-sites";
import { ToastProvider } from "@/components/wf";

/**
 * UX simplification audit, 21 Oct 2026, Statistics and outage area: small trims that keep each
 * screen's layout. Each test pins one finding.
 */

const view = vi.hoisted(() => ({ phone: false }));
vi.mock("@/components/wf", async (original) => ({
  ...(await original<typeof import("@/components/wf")>()),
  useIsPhone: () => view.phone,
}));
afterEach(() => {
  view.phone = false;
});

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

function renderInProvider(node: ReactNode) {
  return render(
    <ToastProvider>
      <WardFlowProvider initialNow={NOW_ANCHOR}>{node}</WardFlowProvider>
    </ToastProvider>,
  );
}

describe("Statistics and outage trims (UX audit 21 Oct 2026)", () => {
  it("opens Compare with no ward pinned and says how to pin one", () => {
    renderInProvider(<StatisticsCompareScreen />);
    const pinned = screen.getByTestId("ward-statistics-compare-pinned");
    expect(within(pinned).queryByRole("table")).toBeNull();
    expect(pinned).toHaveTextContent("Pin up to three wards to set them beside the network.");
    expect(within(pinned).getByRole("button", { name: "Pin a ward" })).toBeInTheDocument();
  });

  it("words the All wards chips as the approved redesign does (Q135)", () => {
    renderInProvider(<StatisticsWardsIndexScreen />);
    expect(screen.getAllByText("Pulled bed").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Discharge held up").length).toBeGreaterThan(0);
  });

  it("titles the Statistics wards page All wards on desktop and phone (B7, Josh 5 Nov 2026)", () => {
    const { unmount } = renderInProvider(<StatisticsWardsIndexScreen />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(/^All wards$/u);
    unmount();
    view.phone = true;
    renderInProvider(<StatisticsWardsIndexScreen />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(/^All wards$/u);
  });

  it("folds teams with nobody in a bed until asked for", () => {
    renderInProvider(<StatisticsTeamsIndexScreen />);
    const all = screen.getByTestId("ward-statistics-teams-all");
    const before = within(all).getAllByRole("link").length;
    const toggle = within(all).getByTestId("ward-statistics-teams-show-empty");
    expect(toggle).toHaveTextContent(/^Show all \d+$/u);
    fireEvent.click(toggle);
    expect(within(all).getAllByRole("link").length).toBeGreaterThan(before);
  });

  it("keeps the team comparison's toggle after Show all, so the list folds back", () => {
    renderInProvider(<StatisticsCommunityScreen teamId="midland" />);
    const card = screen.getByTestId("ward-statistics-community-comparison");
    fireEvent.click(within(card).getByRole("button", { name: /^Show all \d+$/u }));
    fireEvent.click(within(card).getByRole("button", { name: "Show fewer" }));
    expect(within(card).getByRole("button", { name: /^Show all \d+$/u })).toBeInTheDocument();
  });

  it("names the downtime pack's tables in its tabs (page-top redesign, 9 Nov 2026; counts dropped in r10)", () => {
    renderInProvider(<DowntimePackScreen />);
    const tabs = screen.getByRole("tablist", { name: "Downtime pack section" });
    const pack = lastDowntimePack()!;
    expect(
      within(tabs)
        .getAllByRole("tab")
        .map((tab) => tab.textContent),
    ).toEqual(["Beds by ward", "ED queue", "Pending movements", "Legal forms"]);
    // r10 dropped the count badges from these tabs; each table still says its own count in its body.
    expect(pack.totals.ready).toBeGreaterThan(0);
  });

  it("shows one downtime table on screen at a time and keeps the rest for the printout (Josh, 31 Oct 2026)", () => {
    renderInProvider(<DowntimePackScreen />);
    const panels = screen.getAllByRole("tabpanel", { hidden: true });
    expect(panels).toHaveLength(4);
    expect(screen.getByRole("tab", { name: /^Beds by ward/u })).toHaveAttribute("aria-selected", "true");
    // Every table stays in the page, so Print or save PDF still holds all four.
    expect(screen.getByText("Beds by ward", { selector: "h2, h3" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: /^Legal forms/u }));
    expect(screen.getByRole("tab", { name: /^Legal forms/u })).toHaveAttribute("aria-selected", "true");
    // The other three tables stay in the page for Print or save PDF.
    expect(screen.getAllByRole("tabpanel", { hidden: true })).toHaveLength(4);
    expect(screen.getByTestId("ward-downtime-print")).toHaveTextContent("Print or save PDF");
  });

  it("opens a hospital's details under its own row, not beside the chart", async () => {
    const units = allUnits().slice(0, 4);
    render(<StatisticsCapacityChart units={units} bedReleases={[]} />);
    const rows = screen.getAllByRole("button", { name: /Show details\.$/u });
    fireEvent.click(rows[0]!);
    const details = await screen.findByTestId("capacity-details");
    expect(rows[0]!.nextElementSibling).toBe(details);
  });

  it("sends a lowercase service slug to the service's one address", async () => {
    await expect(StatisticsServicePage({ params: Promise.resolve({ serviceId: "east-metro" }) })).rejects.toThrow(
      /NEXT_REDIRECT/u,
    );
    await expect(StatisticsServicePage({ params: Promise.resolve({ serviceId: "east-nowhere" }) })).rejects.toThrow(
      /NEXT_HTTP_ERROR_FALLBACK;404/u,
    );
  });
});
