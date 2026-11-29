import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  usePathname: () => "/bedchart/capacity",
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
}));

import { ExecutiveCapacityScreen } from "@/components/ward-management/capacity/capacity-executive-screen";
import { ExecutiveStatisticsProvider } from "@/components/ward-management/statistics/executive-statistics-context";
import { projectExecutiveReportingFoundation } from "@/components/ward-management/statistics/executive-statistics-projector";
import { wardPlaceLookup } from "@/components/ward-management/ward-access-places";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

/*
 * F-51 (C01, design critique v2, Josh 13 Nov 2026) once cut the executive's long ward table to eight
 * rows, then Show more. Role desk check (29 Nov 2026, D-285): the table is gone; the executive sees the
 * coordinator's Bed map, which shows every ward as a card in its service group (each group folds), so
 * no ward hides behind a Show more. Synthetic seed only.
 */
afterEach(() => cleanup());

function show() {
  const state = seedWardFlowState();
  const data = projectExecutiveReportingFoundation(
    state,
    { role: "executive", scope: { kind: "statewide" } },
    {
      now: NOW_ANCHOR,
      dayZero: "2026-09-22T16:00:00.000Z",
      startedAt: "2026-10-23T02:42:00.000Z",
      places: wardPlaceLookup(state.units),
    },
  );
  const binding = { actorId: "synthetic-report-reader", accessContext: "a".repeat(64), epoch: 1, revision: 1 };
  render(
    <ExecutiveStatisticsProvider
      binding={binding}
      snapshot={{ binding, receivedAt: 100, expiresAt: 200, data: structuredClone(data) }}
      now={150}
      controls={{ executive: true, paused: false, togglePause: null }}
    >
      <ExecutiveCapacityScreen />
    </ExecutiveStatisticsProvider>,
  );
  return data.network.wards.length;
}

describe("F-51 superseded (D-285): executive Capacity shows every ward on the Bed map", () => {
  it("draws a card for every ward, with no Show more, and a folded service hides only its own cards", () => {
    const wards = show();
    expect(wards, "the seed network has more than nine wards").toBeGreaterThan(9);
    const list = screen.getByTestId("ward-capacity-executive-list");
    const cards = () => [...list.querySelectorAll("ul:not([hidden]) > li")].length;
    expect(cards()).toBe(wards);
    expect(screen.queryByRole("button", { name: /^Show \d+ more$/u })).not.toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Bed map" })).toHaveTextContent(`${wards} wards`);
    const first = screen.getAllByRole("button", { expanded: true })[0]!;
    const own = document.getElementById(first.getAttribute("aria-controls") ?? "")!.children.length;
    fireEvent.click(first);
    expect(first).toHaveAttribute("aria-expanded", "false");
    expect(cards()).toBe(wards - own);
    fireEvent.click(first);
    expect(cards()).toBe(wards);
  });
});
