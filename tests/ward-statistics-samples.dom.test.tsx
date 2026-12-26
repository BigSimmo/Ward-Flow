import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR, allUnits } from "@/components/ward-management/ward-sites";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { leftSinceMidnight } from "@/components/ward-management/ward-leaving-today";
import { dayOf } from "@/components/ward-management/ward-clock";
import { StatisticsSampleFigures } from "@/components/ward-management/statistics/statistics-sample-figures";
import { StatisticsWardScreen } from "@/components/ward-management/statistics/statistics-ward-screen";
import {
  setStatisticsSamples,
  statisticsSamplesDefault,
} from "@/components/ward-management/statistics/statistics-samples";

const route = vi.hoisted(() => ({ pathname: "/bedchart/statistics", search: "" }));
vi.mock("next/navigation", () => ({
  usePathname: () => route.pathname,
  useSearchParams: () => new URLSearchParams(route.search),
  useRouter: () => ({ push: vi.fn() }),
}));

function Workspace() {
  return (
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      {/* v6 (7 Oct 2026): the page's own hero band carries the section track and the Samples switch. */}
      <StatisticsSampleFigures inFold />
      <StatisticsWardScreen unitId="rph-adult-secure" />
    </WardFlowProvider>
  );
}

beforeEach(() => {
  setStatisticsSamples(false);
  route.pathname = "/bedchart/statistics";
  route.search = "";
});
afterEach(() => {
  cleanup();
  setStatisticsSamples(false);
});

describe("optional sample statistics", () => {
  it("defaults to off, hides unavailable history, and preserves recorded figures when switched on and off", () => {
    render(<Workspace />);
    // Page-top redesign (9 Nov 2026): on a ward page Example history is a chip in the top.
    const toggle = screen.getByRole("button", { name: "Example history" });
    expect(toggle).toHaveAttribute("aria-pressed", "false");
    expect(screen.queryByTestId("statistics-sample-figures")).toBeNull();
    expect(screen.queryByTestId("ward-statistics-ward-occupancy-trajectory")).toBeNull();
    const ready = screen.getByTestId("ward-stat-capacity-ready").textContent;
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-pressed", "true");
    const samples = screen.getByTestId("statistics-sample-figures");
    expect(samples).toHaveTextContent("Invented data · 30 days");
    expect(within(samples).getAllByRole("img")).toHaveLength(3);
    expect(samples.querySelectorAll('[data-figure-kind="sample"]')).toHaveLength(3);
    for (const svg of samples.querySelectorAll("svg")) {
      expect(svg.querySelector("desc")).toHaveTextContent("Sample data, invented for preview");
      expect(svg.querySelector("polyline")?.getAttribute("points")).not.toMatch(/NaN|Infinity/);
    }
    const geometry = samples.querySelector("polyline")!.getAttribute("points");
    expect(screen.getByTestId("ward-stat-capacity-ready")).toHaveTextContent(ready!);
    fireEvent.click(toggle);
    expect(screen.queryByTestId("statistics-sample-figures")).toBeNull();
    expect(screen.getByTestId("ward-stat-capacity-ready")).toHaveTextContent(ready!);
    fireEvent.click(toggle);
    expect(screen.getByTestId("statistics-sample-figures").querySelector("polyline")!.getAttribute("points")).toBe(
      geometry,
    );
  });

  it("ends the admissions and discharges trends on today's live counts (D-436 item 7)", () => {
    const state = seedWardFlowState();
    const arrived = state.admissions.filter(
      (admission) => admission.arrivedAt !== null && dayOf(admission.arrivedAt) === dayOf(NOW_ANCHOR),
    ).length;
    const left = leftSinceMidnight(state.admissions, NOW_ANCHOR).length;
    setStatisticsSamples(true);
    render(<Workspace />);
    const samples = screen.getByTestId("statistics-sample-figures");
    expect(within(samples).getByTestId("statistics-sample-daily-admissions").querySelector("strong")).toHaveTextContent(
      new RegExp(`^${arrived}\\b`, "u"),
    );
    expect(within(samples).getByTestId("statistics-sample-daily-discharges").querySelector("strong")).toHaveTextContent(
      new RegExp(`^${left}\\b`, "u"),
    );
  });

  it("persists across page mounts and shows the example trend on the Network page only (V4-3)", () => {
    const view = render(<Workspace />);
    fireEvent.click(screen.getByRole("button", { name: "Example history" }));
    view.unmount();
    render(<Workspace />);
    expect(screen.getByRole("button", { name: "Example history" })).toHaveAttribute("aria-pressed", "true");
    const samples = screen.getByTestId("statistics-sample-figures");
    expect(within(samples).getByRole("heading", { name: /Example trend/ })).toBeTruthy();
    expect(within(samples).getByRole("heading", { name: /Occupancy/ })).toBeTruthy();
    for (const path of ["ed/rph-ed", "ward/rph-adult-secure", "weekly", "community/midland"]) {
      cleanup();
      route.pathname = "/bedchart/statistics/" + path;
      render(<Workspace />);
      expect(screen.queryByTestId("statistics-sample-figures")).toBeNull();
    }
    // A scoped Statistics page keeps the network path and names its scope in `?scope=`.
    cleanup();
    route.pathname = "/bedchart/statistics";
    route.search = "scope=ward:rph-adult-secure";
    render(<Workspace />);
    expect(screen.queryByTestId("statistics-sample-figures")).toBeNull();
  });

  it("does not fabricate a sample profile for an unknown ward", () => {
    route.pathname = "/bedchart/statistics/ward/not-a-ward";
    setStatisticsSamples(true);
    render(<Workspace />);
    expect(screen.queryByTestId("statistics-sample-figures")).toBeNull();
  });

  it("removes the empty Dabakarn identity card while retaining its bed figures", () => {
    const ward = allUnits().find((unit) => unit.name === "Dabakarn")!;
    expect(ward).toBeDefined();
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <StatisticsWardScreen unitId={ward.id} />
      </WardFlowProvider>,
    );
    expect(screen.getByRole("heading", { name: /^Dabakarn\b/u, level: 1 })).toBeTruthy();
    // v6 (7 Oct 2026): the hero band is a region named by the ward; no other card may repeat the name.
    const title = screen.getByRole("heading", { name: /^Dabakarn\b/u, level: 1 });
    // Page-top redesign (9 Nov 2026): the title reads "Dabakarn Royal Perth · adult locked".
    expect(
      screen.queryAllByRole("region", { name: /^Dabakarn\b/u }).filter((region) => !region.contains(title)),
    ).toEqual([]);
    expect(screen.getByTestId("ward-statistics-ward-beds-now")).toBeTruthy();
    expect(screen.queryByTestId("ward-statistics-section-governance")).toBeNull();
    expect(screen.getByRole("heading", { name: /^Dabakarn\b/u, level: 1 }).parentElement).not.toHaveTextContent(
      "Synthetic prototype",
    );
  });
});

describe("example history default (owner polish, 3 Nov 2026)", () => {
  it("is on in the demo, which the live site runs as, and off in production and local builds", () => {
    expect(statisticsSamplesDefault("demo")).toBe(true);
    expect(statisticsSamplesDefault("production")).toBe(false);
    expect(statisticsSamplesDefault("development")).toBe(false);
  });

  it("follows the build's default until this device makes a choice, then keeps the choice", () => {
    window.localStorage.removeItem("ward-flow-statistics-samples");
    render(<Workspace />);
    const toggle = screen.getByRole("button", { name: "Example history" });
    expect(toggle).toHaveAttribute("aria-pressed", String(statisticsSamplesDefault()));
    fireEvent.click(toggle);
    expect(window.localStorage.getItem("ward-flow-statistics-samples")).toBe(statisticsSamplesDefault() ? "off" : "on");
  });
});
