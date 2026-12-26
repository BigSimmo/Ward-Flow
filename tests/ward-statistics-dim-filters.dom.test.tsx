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

import { HospitalCapacityMatrix } from "@/components/ward-management/statistics/hospital-capacity-matrix";
import { StatisticsScreen } from "@/components/ward-management/statistics/statistics-screen";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { allUnits, NOW_ANCHOR } from "@/components/ward-management/ward-sites";

const units = allUnits();

describe("Statistics Summary v10 hero and pressure chip", () => {
  const renderSummary = () =>
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <StatisticsScreen />
      </WardFlowProvider>,
    );

  // Page-top redesign (Josh, 9 Nov 2026): the title names the place; beds ready is a figure.
  it("answers with the beds ready now and keeps five figures at most", () => {
    renderSummary();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(/^Statistics: Whole network right now$/u);
    const chips = screen.getByRole("group", { name: "Network at a glance" });
    expect(chips.children.length).toBeLessThanOrEqual(5);
    expect(within(chips).getByText(/^beds? ready$/u)).toBeInTheDocument();
    expect(within(chips).getByText("left since midnight")).toBeInTheDocument();
  });

  it("labels the line 'At or over 95%' (D-438) and highlights rather than hides", () => {
    renderSummary();
    const pressure = screen.getByTestId("ward-statistics-pressure");
    const rowsBefore = within(pressure).getAllByRole("row").length;
    const chip = within(pressure).queryByRole("button", { name: /^At or over 95%/u });
    // D-438: amber starts at 95%, so the demo network may have no ward there. Visual review (13 Dec
    // 2026): then the chip is not shown at all, and no row reads 95% or more.
    if (chip === null) {
      for (const row of within(pressure).getAllByRole("row").slice(1)) {
        const percent = Number(/(\d+)%/u.exec(within(row).getAllByRole("cell")[0]?.textContent ?? "")?.[1]);
        if (!Number.isNaN(percent)) expect(percent).toBeLessThan(95);
      }
      return;
    }
    fireEvent.click(chip);
    expect(chip).toHaveAttribute("aria-pressed", "true");
    const rows = within(pressure).getAllByRole("row");
    expect(rows).toHaveLength(rowsBefore);
    const body = rows.slice(1);
    expect(body.length).toBeGreaterThan(0);
    for (const row of body) {
      // The redesign's columns (Q135): Occupancy comes first after the ward.
      const percent = Number(/(\d+)%/u.exec(within(row).getAllByRole("cell")[0].textContent ?? "")?.[1]);
      if (percent >= 95) expect(row).not.toHaveAttribute("data-dim");
      else expect(row).toHaveAttribute("data-dim", "true");
    }
    expect(pressure.querySelector("#wardFilterCount")).toHaveTextContent(/highlighted, all rows stay$/u);
  });
});

/**
 * v10 filter rule on Statistics: a status or service choice highlights the matching wards and dims
 * the rest by colour (`data-dim`). No row is hidden and nothing uses opacity.
 */
describe("Statistics Beds by ward highlights and dims", () => {
  const bodyRows = () =>
    within(screen.getByTestId("ward-statistics-overview-capacity-matrix")).getAllByRole("row").slice(1);

  it("keeps every row when a status is chosen and dims the ones that do not match", () => {
    render(<HospitalCapacityMatrix units={units} bedReleases={[]} />);
    const before = bodyRows().length;
    expect(before).toBe(units.length);
    fireEvent.click(screen.getByRole("radio", { name: /^None ready/ }));
    const rows = bodyRows();
    expect(rows).toHaveLength(before);
    for (const row of rows) {
      const matches = within(row).queryByText("None ready") !== null;
      if (matches) expect(row).not.toHaveAttribute("data-dim");
      else expect(row).toHaveAttribute("data-dim", "true");
    }
    expect(screen.getByTestId("ward-statistics-capacity-matrix-count")).toHaveTextContent(
      /highlighted, all rows stay$/u,
    );
  });

  it("highlights one service's wards without narrowing the table", () => {
    const service = "South Metro";
    render(<HospitalCapacityMatrix units={units} bedReleases={[]} service={service} />);
    const rows = bodyRows();
    expect(rows).toHaveLength(units.length);
    const lit = rows.filter((row) => !row.hasAttribute("data-dim"));
    expect(lit.length).toBeGreaterThan(0);
    expect(lit.length).toBeLessThan(rows.length);
    expect(screen.getByTestId("ward-statistics-capacity-matrix-count")).toHaveTextContent(
      `${lit.length} of ${rows.length} synthetic rows highlighted in ${service}, all rows stay`,
    );
  });
});
