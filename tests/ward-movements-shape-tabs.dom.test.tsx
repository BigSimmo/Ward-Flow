import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { MovementsScreen } from "@/components/ward-management/movements/movements-screen";
import { ShapeOfTheDay } from "@/components/ward-management/movements/movements-shape-of-day";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import type { Movement } from "@/components/ward-management/ward-model";
import { resolveSubjectPatient } from "@/components/ward-management/ward-patient-resolver";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
}));

function openShapeOfTheDay(): HTMLElement {
  render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <MovementsScreen />
    </WardFlowProvider>,
  );
  // Item 77 (19 Dec 2026): the side card shows Shape of the day alone, with no view toggle.
  return screen.getByRole("region", { name: "Shape of the day" });
}

describe("Shape of the day tabs", () => {
  it("follow the WAI-ARIA tabs pattern: aria-controls, roving tabIndex, arrow, Home and End keys", () => {
    const region = openShapeOfTheDay();
    const tablist = within(region).getByRole("tablist", { name: "Shape of the day" });
    const tabs = within(tablist).getAllByRole("tab");
    // SA-02: the waits are counted on the Stages cards, so "Where they wait" is no longer a tab here.
    expect(tabs).toHaveLength(2);
    const selected = () => tabs.filter((tab) => tab.getAttribute("aria-selected") === "true");

    const expectSelected = (index: number, panelName: string) => {
      expect(selected()).toEqual([tabs[index]]);
      tabs.forEach((tab, i) => expect(tab.tabIndex).toBe(i === index ? 0 : -1));
      expect(document.activeElement).toBe(tabs[index]);
      const panel = within(region).getByRole("tabpanel", { name: panelName });
      expect(tabs[index].getAttribute("aria-controls")).toBe(panel.id);
      expect(document.getElementById(tabs[index].getAttribute("aria-controls")!)).toBe(panel);
      // F24: the other tab's panel is not on the page, so it names none.
      expect(tabs[1 - index]).not.toHaveAttribute("aria-controls");
    };

    expect(selected()).toEqual([tabs[0]]);
    tabs[0].focus();
    expectSelected(0, "Flow today");

    fireEvent.keyDown(tabs[0], { key: "ArrowRight" });
    expectSelected(1, "Outcomes today");
    fireEvent.keyDown(tabs[1], { key: "ArrowRight" });
    expectSelected(0, "Flow today");
    fireEvent.keyDown(tabs[0], { key: "ArrowLeft" });
    expectSelected(1, "Outcomes today");
    fireEvent.keyDown(tabs[1], { key: "Home" });
    expectSelected(0, "Flow today");
    fireEvent.keyDown(tabs[0], { key: "End" });
    expectSelected(1, "Outcomes today");
  });
});

describe("Outcomes", () => {
  it("lists arrivals newest first, as Resolved today does (R2-10-12)", () => {
    const state = seedWardFlowState();
    const arrived = state.movements.filter((movement) => movement.closure?.outcome === "arrived");
    const closedAt = new Map(
      arrived.map((movement) => [resolveSubjectPatient(movement, state).formalName, movement.closure!.at]),
    );
    const region = openShapeOfTheDay();
    fireEvent.click(within(region).getByRole("tab", { name: /^Outcomes/ }));
    const list = within(region).getByRole("region", { name: "Arrived" });
    const times = within(list)
      .getAllByRole("button")
      .map((row) => closedAt.get(row.querySelector("strong")!.textContent!)!);
    expect(times.length).toBeGreaterThan(1);
    expect(new Set(times).size).toBeGreaterThan(1);
    expect(times).toEqual([...times].sort((a, b) => b - a));
  });
});

describe("Flow today", () => {
  it("counts journeys closed between midnight and 07:00 although the working-day list has dropped them", () => {
    const now = 5 * 1440 + 9 * 60; // 09:00; the working day began at 07:00.
    const closedEarly = {
      id: "WF-SYN-1",
      openedAt: now - 8 * 60 - 30,
      closure: { at: now - 8 * 60, outcome: "arrived" },
    };
    render(
      <ShapeOfTheDay
        arrivedMovements={[]}
        closedMovements={[closedEarly as unknown as Movement]}
        closedToday={[]}
        didNotProceedMovements={[]}
        legs={[]}
        noTransportRecord={[]}
        now={now}
        openDetail={vi.fn()}
        openMovements={[]}
        patients={[]}
        referrals={[]}
        setShapeTab={vi.fn()}
        shapeTab="waiting"
        unacceptedTransport={[]}
        units={[]}
        waitingMovements={[]}
      />,
    );
    expect(screen.getByLabelText(/1 raised and 1 resolved today/)).toBeTruthy();
  });
});
