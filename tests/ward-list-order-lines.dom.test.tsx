import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { AlertsScreen } from "@/components/ward-management/alerts/alerts-screen";
import { OWNER_ORDER_LINE } from "@/components/ward-management/alerts/alerts-model";
import { DelaysScreen } from "@/components/ward-management/delays/delays-screen";
import { waitingOrderLine } from "@/components/ward-management/delays/delays-board-model";
import { DischargeBoard } from "@/components/ward-management/discharges/discharge-board";
import { dischargeOrderLine } from "@/components/ward-management/discharges/discharge-board-model";
import { EdScreen } from "@/components/ward-management/ed/ed-screen";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

/**
 * Item 4 (usability, 24 Oct 2026): each main list says in one short line why its rows are in that
 * order. The words follow the sort code, change when the order changes, and never rank anybody.
 */

function inProvider(node: ReactNode) {
  return render(<WardFlowProvider initialNow={NOW_ANCHOR}>{node}</WardFlowProvider>);
}

const ALL_LINES = [
  waitingOrderLine(true),
  waitingOrderLine(false),
  OWNER_ORDER_LINE,
  ...(["records", "releases"] as const).flatMap((population) =>
    (["list", "barriers"] as const).flatMap((view) =>
      (["default", "due-first"] as const).flatMap((sortMode) =>
        [true, false].flatMap((allStatuses) =>
          [true, false].map((highlighted) =>
            dischargeOrderLine({ population, view, sortMode, allStatuses, highlighted }),
          ),
        ),
      ),
    ),
  ),
];

describe("list order lines", () => {
  it("are plain words: no semicolons, arrows or symbols, and no ranking or recommendation", () => {
    for (const line of ALL_LINES) {
      expect(line, line).toMatch(/^[A-Za-z ,.]+$/u);
      expect(line, line).not.toMatch(/\b(rank|priority|recommend|best|suitab)/iu);
    }
  });

  it("Discharges names the order each view and sort actually builds", () => {
    const line = (overrides: Partial<Parameters<typeof dischargeOrderLine>[0]>) =>
      dischargeOrderLine({
        population: "releases",
        view: "list",
        sortMode: "default",
        allStatuses: true,
        highlighted: false,
        ...overrides,
      });
    expect(line({})).toBe("Blocked first, then by stage. Soonest time band first in each.");
    expect(line({ sortMode: "due-first" })).toBe("Blocked first, then by stage. Earliest expected time first in each.");
    expect(line({ population: "records" })).toBe("Blocked first, then by stage. Soonest expected date first in each.");
    expect(line({ population: "records", sortMode: "due-first" })).toBe(
      "Soonest expected date first. Departed and undated last.",
    );
    // One status shown: there is no stage order left to state.
    expect(line({ allStatuses: false })).toBe("Soonest time band first");
    expect(line({ highlighted: true })).toBe(
      "Highlighted people first in each group. Blocked first, then by stage. Soonest time band first in each.",
    );
    expect(line({ population: "records", highlighted: true, allStatuses: false })).toBe(
      "Highlighted people first. Soonest expected date first",
    );
    expect(line({ view: "barriers" })).toBe("Most common reason first");
    expect(line({ view: "barriers", highlighted: true })).toBe(
      "Most common reason first. Highlighted people first in each.",
    );
  });

  it("Waiting says its one order, with no order switch (26 Nov 2026)", () => {
    inProvider(<DelaysScreen />);
    // LE-10 (Josh, 26 Dec 2026): the line sits behind the list's ⓘ, not on the page.
    expect(screen.queryByTestId("delays-order-note")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "About this list" }));
    const note = screen.getByTestId("delays-order-note");
    // Simplification mock-up (26 Nov 2026): one list, longest wait first. The By hold-up order tab went
    // (the whose-move tiles do its job), so the note names the one order and there is no switch to follow.
    expect(note).toHaveTextContent(/^Form times first, then longest wait\.$/u);
    expect(screen.queryByRole("tab", { name: "By hold-up" })).toBeNull();
  });

  it("Discharges keeps its order without the order line (Josh, 30 Oct; approved 31 Oct 2026)", () => {
    inProvider(<DischargeBoard />);
    // The order line is cut; the order itself (held up first, then by stage) stays, and the table's
    // caption still says it for screen readers.
    expect(screen.queryByTestId("ward-discharge-order-note")).not.toBeInTheDocument();
    expect(screen.getByText(/^Discharges by bed, held up first\./u)).toBeInTheDocument();
    // The Sort still offers Due first, and the Barriers view is gone (one barrier panel).
    fireEvent.change(screen.getByTestId("ward-discharges-sort"), { target: { value: "due-first" } });
    expect(screen.getByTestId("ward-discharges-sort")).toHaveValue("due-first");
    expect(screen.queryByTestId("ward-discharge-view-barriers")).not.toBeInTheDocument();
  });

  it("the ED board table is named for the Sort it is in", () => {
    inProvider(<EdScreen edId="rph-ed" />);
    // ED handover table (1 Nov 2026): the table is the handover. UX review (D-270): it sorts from
    // the Patient and In ED column heads, and "Current order" goes.
    const longest = screen.getByRole("table", { name: "Emergency department handover, longest in ED first" });
    fireEvent.click(within(within(longest).getByRole("columnheader", { name: /^Patient/u })).getByRole("button"));
    const byName = screen.getByRole("table", { name: "Emergency department handover, A to Z by surname" });
    fireEvent.click(within(within(byName).getByRole("columnheader", { name: /^In ED/u })).getByRole("button"));
    expect(
      screen.getByRole("table", { name: "Emergency department handover, longest in ED first" }),
    ).toBeInTheDocument();
  });

  it("Alerts keeps each arrangement's order behind the ⓘ, not on the page (LE-10)", () => {
    inProvider(<AlertsScreen />);
    expect(screen.queryByText(/Oldest first in each/iu)).toBeNull();
    fireEvent.click(screen.getAllByRole("button", { name: "About this order" })[0]!);
    expect(screen.getByTestId("info-tip-text")).toHaveTextContent(/^Order: .*oldest/u);
    // The Lanes arrangement went (Urgency and Owner remain).
    // V1-23: Group by sits in the More menu.
    fireEvent.click(screen.getByRole("button", { name: "More alert tools" }));
    expect(screen.queryByRole("menuitemradio", { name: /Lanes/u })).toBeNull();
    fireEvent.click(screen.getByRole("menuitemradio", { name: /Owner/u }));
    // The first owner's head holds it; the accepted rows under You keep their own.
    fireEvent.click(screen.getAllByRole("button", { name: "About this order" })[0]!);
    expect(screen.getByTestId("info-tip-text")).toHaveTextContent(
      "Order: you first, then A to Z by owner, oldest first in each, snoozed last.",
    );
  });
});
