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

import { dischargeChartNote } from "@/components/ward-management/discharges/discharge-chart-days";
import type { BedRelease, Unit } from "@/components/ward-management/ward-model";
import { DischargeBoard } from "@/components/ward-management/discharges/discharge-board";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

function renderBoard() {
  return render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <DischargeBoard />
    </WardFlowProvider>,
  );
}

const worklistRows = () =>
  within(screen.getByRole("region", { name: "Discharge worklist" }))
    .getAllByRole("row")
    .filter((row) => within(row).queryAllByRole("button").length > 0);

describe("Discharges charts under the table (direction A)", () => {
  // Discharges redesign (approved 31 Oct 2026): the barrier panel and the day chart sit beside the list on
  // a wide screen and under it on a tablet, and CSS shows one pair. jsdom applies no media queries, so
  // both pairs are in the document here; the first of each is read.
  // R5 (5 Dec 2026): the chart starts folded on the page; opening it is part of reading it.
  const dayChart = () => {
    const chart = screen.getAllByTestId("ward-discharge-day-chart")[0]!;
    const fold = within(chart).queryByTestId("ward-discharge-day-chart-fold");
    if (fold && fold.getAttribute("aria-expanded") === "false") fireEvent.click(fold);
    return screen.getAllByTestId("ward-discharge-day-chart")[0]!;
  };
  // Audit three #61: the reasons strip shows with the Held up tab (the one list it narrows), so open that first.
  const barrierBars = () => {
    if (!screen.queryByTestId("ward-discharge-barrier-bars"))
      fireEvent.click(screen.getByTestId("ward-discharge-kpi-blocked"));
    return screen.getAllByTestId("ward-discharge-barrier-bars")[0]!;
  };

  it("labels the first bar Overdue, and a day click lights that day's people and adds the unlisted to Expected", () => {
    renderBoard();
    const bars = within(dayChart()).getAllByRole("button", { name: /: \d+ due/u });
    // DC5 (Josh, 3 Nov 2026): the column of dates already passed reads "Overdue".
    expect(bars[0]).toHaveTextContent("Overdue");
    expect(bars[0]).toHaveAccessibleName(/^Overdue: \d+ due, expected date already passed, /u);
    expect(within(dayChart()).queryByText("Passed")).not.toBeInTheDocument();
    // The furthest day with anyone due is two or more days ahead, so the list's groups leave its
    // not-held-up releases out until the day is chosen.
    const day = [...bars].reverse().find((button) => /: [1-9]\d* due/u.test(button.getAttribute("aria-label") ?? ""));
    expect(day).toBeDefined();
    const due = Number(/: (\d+) due/u.exec(day!.getAttribute("aria-label") ?? "")?.[1]);
    const before = worklistRows().length;
    // The Now switch's name carries the rows to work: "Now, N to work now".
    const nowSwitch = screen.getByRole("tab", { name: /^Now, \d+ to work now$/u });
    const toWork = Number(/(\d+) to work now/u.exec(nowSwitch.textContent ?? "")?.[1]);
    expect(toWork).toBeGreaterThan(0);
    fireEvent.click(day!);
    // On Now a click stays on Now.
    expect(screen.getByRole("tab", { name: /^Now,/u })).toHaveAttribute("aria-selected", "true");
    const extra = Number(/^\+(\d+) that day$/u.exec(screen.getByText(/^\+\d+ that day$/u).textContent ?? "")?.[1]);
    expect(extra).toBeGreaterThan(0);
    const rows = worklistRows();
    const lit = rows.filter((row) => row.getAttribute("data-highlighted") === "true");
    // The chart leaves closed wards out (as Capacity's forecast does); the list keeps every row, so it
    // can only hold as many or more. Nobody is hidden: the day's extra people join the rows to work
    // (lit rows first; a group's unlit rows past its cap stay behind Show more).
    expect(lit.length).toBeGreaterThanOrEqual(due);
    // Lit rows come first in each group. This read "the list's first row is lit" until A16-12 and
    // A16-19 (13 Nov 2026) moved the sample's discharge days: the chosen day's people are now all in
    // Expected, below the Held up group, whose own unlit rows rightly come first.
    const groups: HTMLElement[][] = [[]];
    for (const row of within(screen.getByRole("region", { name: "Discharge worklist" })).getAllByRole("row")) {
      if (within(row).queryAllByRole("button").length === 0) groups.push([]);
      else if (row.hasAttribute("data-release-id")) groups.at(-1)!.push(row);
    }
    for (const group of groups) {
      const litFlags = group.map((row) => row.getAttribute("data-highlighted") === "true");
      expect(litFlags, "a group lists its lit rows before its unlit ones").toEqual(
        [...litFlags].sort((a, b) => Number(b) - Number(a)),
      );
    }
    expect(groups.some((group) => group[0]?.getAttribute("data-highlighted") === "true")).toBe(true);
    expect(screen.getByTestId("ward-discharge-highlight-note")).toHaveTextContent(
      new RegExp(`^${lit.length} of ${toWork + extra} highlighted, all rows stay`, "u"),
    );
    fireEvent.click(within(screen.getByTestId("ward-discharge-highlight-note")).getByRole("button", { name: "Clear" }));
    expect(screen.queryByTestId("ward-discharge-highlight-note")).not.toBeInTheDocument();
    expect(screen.queryByText(/^\+\d+ that day$/u)).not.toBeInTheDocument();
    expect(worklistRows()).toHaveLength(before);
  });

  it("opens a release the day bar added, not the resting panel (Codex review, #1374)", () => {
    renderBoard();
    const listed = new Set(worklistRows().map((row) => row.getAttribute("data-release-id")));
    const bars = within(dayChart()).getAllByRole("button", { name: /: \d+ due/u });
    const day = [...bars].reverse().find((button) => /: [1-9]\d* due/u.test(button.getAttribute("aria-label") ?? ""));
    fireEvent.click(day!);
    const added = worklistRows().find(
      (row) => row.getAttribute("data-highlighted") === "true" && !listed.has(row.getAttribute("data-release-id")),
    );
    expect(added).toBeDefined();
    fireEvent.click(within(added!).getAllByRole("button")[0]!);
    expect(screen.getByRole("tablist", { name: /discharge/iu })).toBeInTheDocument();
  });

  it("counts lit discharges among the discharged rows too (N-42)", () => {
    renderBoard();
    fireEvent.click(screen.getByTestId("ward-discharge-kpi-departed"));
    const nowSwitch = screen.getByRole("tab", { name: /^Now, \d+ to work now$/u });
    const toWork = Number(/(\d+) to work now/u.exec(nowSwitch.textContent ?? "")?.[1]);
    const note = screen.getByTestId("ward-discharge-highlight-note").textContent ?? "";
    const [, lit, pool] = /^(\d+) of (\d+) highlighted/u.exec(note)!.map(Number);
    expect(lit).toBeGreaterThan(0);
    expect(pool).toBe(toWork + lit!);
  });

  it("highlights a day's bed releases within Now, never jumping to Recorded (Josh, 30 Oct)", () => {
    renderBoard();
    const day = within(dayChart())
      .getAllByRole("button", { pressed: false })
      .find((button) => /: [1-9]\d* due/u.test(button.getAttribute("aria-label") ?? ""));
    expect(day).toBeDefined();
    const due = Number(/: (\d+) due/u.exec(day!.getAttribute("aria-label") ?? "")?.[1]);
    fireEvent.click(day!);
    expect(screen.getByRole("tab", { name: /^Now,/u })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: /^Recorded/u })).toHaveAttribute("aria-selected", "false");
    const note = screen.getByTestId("ward-discharge-highlight-note").textContent ?? "";
    const listed = Number(/^(\d+) of \d+ highlighted, all rows stay/u.exec(note)?.[1]);
    // The chart leaves closed wards out (as Capacity's forecast does); the list keeps every row, and
    // adds the day's unlisted people to Expected, so it can only hold as many or more.
    expect(listed).toBeGreaterThanOrEqual(due);
    expect(listed).toBeGreaterThan(0);
  });

  it("counts held-up releases by barrier and highlights the barrier picked, within Now", () => {
    renderBoard();
    const bars = barrierBars();
    // Page tops (9 Nov 2026): the reasons are one slim band in the hero, each reason a button.
    expect(within(bars).getByText("Held up by reason")).toBeInTheDocument();
    const first = within(bars).getAllByRole("button")[0]!;
    const count = Number(/: (\d+) held up/u.exec(first.getAttribute("aria-label") ?? "")?.[1]);
    expect(count).toBeGreaterThan(0);
    fireEvent.click(first);
    expect(screen.getByRole("tab", { name: /^Now,/u })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByTestId("ward-discharge-highlight-note")).toHaveTextContent(
      new RegExp(`^${count} of \\d+ highlighted, all rows stay`),
    );
    // The List / Barriers switch and its table are gone: one barrier panel.
    expect(screen.queryByTestId("ward-discharge-view-barriers")).not.toBeInTheDocument();
    expect(screen.queryByTestId("ward-discharge-barrier-table")).not.toBeInTheDocument();
  });

  it("drops the highlight on a population switch, and Recorded hides the charts and KPI bar", () => {
    renderBoard();
    const first = within(barrierBars()).getAllByRole("button")[0]!;
    const count = Number(/: (\d+) held up/u.exec(first.getAttribute("aria-label") ?? "")?.[1]);
    expect(count).toBeGreaterThan(0);
    fireEvent.click(first);
    expect(worklistRows().filter((row) => row.getAttribute("data-highlighted") === "true")).toHaveLength(count);
    // DC4 (Josh, 3 Nov 2026): Recorded lists the last 7 days of discharges with no barrier side,
    // charts or KPI bar, and a Now highlight never carries over.
    fireEvent.click(screen.getByRole("tab", { name: /^Recorded/u }));
    expect(screen.queryByTestId("ward-discharge-highlight-note")).not.toBeInTheDocument();
    expect(screen.queryByTestId("ward-discharge-day-chart")).not.toBeInTheDocument();
    expect(screen.queryByTestId("ward-discharge-barrier-bars")).not.toBeInTheDocument();
    expect(screen.queryByTestId("ward-discharge-kpi-strip")).not.toBeInTheDocument();
    expect(worklistRows().some((row) => row.getAttribute("data-highlighted") === "true")).toBe(false);
    fireEvent.click(screen.getByRole("tab", { name: /^Now,/u }));
    expect(screen.queryByTestId("ward-discharge-highlight-note")).not.toBeInTheDocument();
    expect(screen.getAllByTestId("ward-discharge-day-chart").length).toBeGreaterThan(0);
  });

  it("offers one control per filter: no blocker chip row, no status chips and no browser selects (DC2)", () => {
    renderBoard();
    expect(screen.queryByRole("toolbar", { name: "Quick blocker filters" })).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Filter by discharge status")).not.toBeInTheDocument();
    // DC2 (Josh, 3 Nov 2026): the in-list Status chips are gone; the KPI bar alone picks a status.
    expect(screen.queryByRole("group", { name: "Status" })).not.toBeInTheDocument();
    // Q12 (3 Nov 2026): kit Menu radio pickers replace the browser drop-downs.
    expect(screen.queryAllByRole("combobox")).toHaveLength(0);
    // R5 (5 Dec 2026): Held up by is not a filter pick any more; the hero's reason bars do that job.
    expect(screen.queryByRole("button", { name: /^Held up by: /u })).not.toBeInTheDocument();
    expect(screen.getByTestId("ward-discharges-sort")).toHaveAccessibleName(/^Sort: /u);
  });

  it("starts folded to one line with the Overdue and Today counts, and Show opens it (R5)", () => {
    renderBoard();
    const chart = screen.getAllByTestId("ward-discharge-day-chart")[0]!;
    const fold = within(chart).getByTestId("ward-discharge-day-chart-fold");
    expect(fold).toHaveAttribute("aria-expanded", "false");
    expect(fold).toHaveTextContent("Show");
    expect(within(chart).getByTestId("ward-discharge-day-chart-summary")).toHaveTextContent(/\d+ overdue · \d+ today/u);
    expect(within(chart).queryAllByRole("button", { name: /^Overdue: /u })).toHaveLength(0);
    fireEvent.click(fold);
    expect(fold).toHaveAttribute("aria-expanded", "true");
    expect(within(chart).getAllByRole("button", { name: /^Overdue: /u })).toHaveLength(1);
    expect(fold).toHaveTextContent("Hide");
    fireEvent.click(fold);
    expect(fold).toHaveAttribute("aria-expanded", "false");
    expect(within(chart).queryAllByRole("button", { name: /^Overdue: /u })).toHaveLength(0);
  });

  it("keeps the table full width and opens a row in the drawer", () => {
    // Drawer review (6 Nov 2026): no side column opens beside the list; the row opens the kit drawer.
    renderBoard();
    expect(screen.queryByTestId("ward-discharge-detail")).toBeNull();
    fireEvent.click(within(worklistRows()[0]!).getAllByRole("button")[0]!);
    expect(screen.getByRole("region", { name: "Discharge worklist" }).closest("[data-detail-open]")).toBeNull();
    expect(screen.getByTestId("ward-discharge-detail")).toHaveAttribute("role", "dialog");
  });
});

describe("why the chart's Overdue and the top's dates overdue differ (N-26, REG-57)", () => {
  const units = [
    { id: "open", isClosed: false },
    { id: "shut", isClosed: true },
  ] as unknown as Unit[];
  const release = (unitId: string, expectedAt: number): BedRelease => ({
    id: "WR-T01",
    unitId,
    admissionId: "AD-TEST-01",
    state: "expected",
    expectedAt,
    waitingOn: "Awaiting ward round",
    blocker: null,
    blockedBy: null,
    preparing: false,
    preparationNote: null,
    confirmedAt: NOW_ANCHOR,
    confirmedBy: "NUM Test Unit",
  });

  it("names closed wards left out and dates that passed earlier today, and says nothing when they agree", () => {
    const now = NOW_ANCHOR;
    expect(dischargeChartNote(units, [release("shut", now - 60), release("open", now - 1)], now)).toBe(
      "Leaves out 1 closed ward. Today includes 1 due earlier today.",
    );
    expect(dischargeChartNote(units, [release("open", now - 1440), release("open", now + 60)], now)).toBeUndefined();
  });
});
