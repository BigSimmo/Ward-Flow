import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { StatisticsCapacityChart } from "@/components/ward-management/statistics/statistics-capacity-chart";
import { WardFlowProvider, WardFlowOverride, useWardFlow } from "@/components/ward-management/ward-flow-provider";
import { WardScreen } from "@/components/ward-management/ward/ward-screen";
import { allUnits, NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { wardAdmissions } from "@/components/ward-management/ward-admissions-seed";
import type { Admission } from "@/components/ward-management/ward-admissions";
import type { Movement, Unit } from "@/components/ward-management/ward-model";

vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: ReactNode }) => <a href={href}>{children}</a>,
}));

function unit(name: string, empty: number): Unit {
  const base = allUnits()[0];
  return {
    ...base,
    id: name,
    name,
    beds: 10,
    empty: { ...base.empty, value: empty },
    allocatable: { ...base.allocatable, value: empty },
  };
}

function ArrivalFixture({ stage, eta }: { stage: Movement["stage"]; eta: number }) {
  const live = useWardFlow();
  const unitId = live.units[0].id;
  const movement = {
    ...live.movements[0],
    acceptedUnitId: unitId,
    stage,
    arrivalDetails: { mode: "ambulance" as const, estimatedArrivalAt: eta, recordedAt: 0, recordedBy: "ward" as const },
    // Cleared, so the Notices badge counts only the late arrival this test is about.
    medicalClearance: { cleared: true, at: 0 },
    referredUnitIds: [],
    declines: [],
    withdrawnReferrals: [],
  };
  return (
    <WardFlowOverride
      value={{
        ...live,
        movements: [movement],
        refreshRequests: [],
        morningRollupConfirmations: {
          [unitId]: { confirmedAt: live.now, confirmedByRole: "ward", expectedDischarges: 0 },
        },
      }}
    >
      <WardScreen unitId={unitId} />
    </WardFlowOverride>
  );
}

describe("audit metrics rendered regressions", () => {
  it("R03 sorts by occupied plus pulled, matching displayed occupancy", async () => {
    const alpha = unit("Alpha", 1); // 9 in use: 6 occupied + 3 pulled.
    const beta = unit("Beta", 2); // 8 occupied.
    const pulled = Array.from({ length: 3 }, (_, index): Admission => ({
      ...wardAdmissions[0],
      id: `AD-PULL-${index}`,
      unitId: alpha.id,
      state: "pulled",
      movementId: null,
    }));
    render(<StatisticsCapacityChart units={[alpha, beta]} bedReleases={[]} admissions={pulled} initialGroup="ward" />);
    fireEvent.click(screen.getByRole("button", { name: "Most ready" }));
    // The Sort menu loads its code on first use (menu-early), so the item arrives a moment after the press.
    fireEvent.click(await screen.findByRole("menuitem", { name: "Highest occupancy" }));
    const rows = screen.getAllByRole("button", { name: /occupied of 10 beds/ });
    expect(rows.map((row) => row.getAttribute("aria-label")?.split(":")[0])).toEqual(["Alpha", "Beta"]);
  });

  it.each([
    ["arrived", -100, false],
    ["moving", -100, true],
    ["moving", 0, true],
    ["moving", NOW_ANCHOR, false],
  ] as const)("R13 notification count for %s with ETA %i is truthful", async (stage, eta, late) => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <ArrivalFixture stage={stage} eta={eta} />
      </WardFlowProvider>,
    );
    // Redesign (31 Oct 2026): on a desktop the Notices count sits on the More menu's Notices item.
    fireEvent.click(screen.getAllByTestId("ward-hero-more")[0]!);
    // The More menu's code arrives just after the page (EarlyMenu, phone script budget, PR #1742).
    const notices = await screen.findByRole("menuitem", { name: /^Notices/ });
    expect(notices).toHaveTextContent(late ? /^Notices\s*1$/ : /^Notices$/);
  });
});
