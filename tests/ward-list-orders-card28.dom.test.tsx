import "@testing-library/jest-dom/vitest";
import { render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/bedchart/statistics/wards",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

import { BedMeetingAgendaScreen } from "@/components/ward-management/bed-meeting/bed-meeting-agenda-screen";
import { dischargesTodayAndTomorrow } from "@/components/ward-management/bed-meeting/bed-meeting-agenda";
import { CallSheet } from "@/components/ward-management/coordinator/call-sheet";
import { StatisticsWardsIndexScreen } from "@/components/ward-management/statistics/statistics-wards-index";
import { WARDS_DIFFER_NOTE } from "@/components/ward-management/statistics/ward-case-mix-note";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NeedsTransportCard } from "@/components/ward-management/officer/officer-needs-transport";
import { MINUTES_PER_DAY, dayOf } from "@/components/ward-management/ward-clock";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

/** Card 28 (26 Dec 2026): date order for discharges, and every list says its order and its count. */
function inProvider(node: ReactNode) {
  return render(<WardFlowProvider initialNow={NOW_ANCHOR}>{node}</WardFlowProvider>);
}

describe("card 28 list orders", () => {
  it("orders the agenda's discharges by date across wards", () => {
    const seed = seedWardFlowState();
    const base = seed.admissions.find((admission) => admission.state === "occupied")!;
    const tomorrow = (dayOf(NOW_ANCHOR) + 1) * MINUTES_PER_DAY;
    const stay = (id: string, unitId: string, expectedDischargeAt: number) => ({
      ...base,
      id,
      unitId,
      arrivedAt: NOW_ANCHOR - 10 * MINUTES_PER_DAY,
      expectedDischargeAt,
    });
    // The first ward's person leaves last, so ward order and date order disagree.
    const rows = dischargesTodayAndTomorrow(
      [
        stay("first-ward-later", seed.units[0]!.id, tomorrow + 600),
        stay("second-ward-sooner", seed.units[1]!.id, tomorrow + 540),
      ],
      [],
      seed.units,
      NOW_ANCHOR,
    );
    expect(rows.map((row) => row.admission.id)).toEqual(["second-ward-sooner", "first-ward-later"]);
  });

  it("prints each agenda list's order, and how many show while it is folded", () => {
    inProvider(<BedMeetingAgendaScreen />);
    expect(screen.getByTestId("bed-meeting-agenda-ed-waits-order")).toHaveTextContent(/^Longest wait first/u);
    expect(screen.getByTestId("bed-meeting-agenda-discharges-order")).toHaveTextContent(/^Most overdue first/u);
    const folded = screen
      .getAllByTestId(/^bed-meeting-agenda-.*-order$/u)
      .filter((line) => /Showing \d+ of \d+$/u.test(line.textContent ?? ""));
    expect(folded.length).toBeGreaterThan(0);
  });

  it("says wards differ in case mix under the ward lists, with no Compare wards link on Wards", () => {
    inProvider(<StatisticsWardsIndexScreen />);
    expect(screen.getAllByText(new RegExp(WARDS_DIFFER_NOTE, "u")).length).toBeGreaterThan(1);
    expect(within(document.body).queryByRole("link", { name: "Compare wards" })).not.toBeInTheDocument();
  });

  it("states the Ward calls order", () => {
    inProvider(<CallSheet />);
    expect(screen.getByText(/late callbacks by oldest referral, then the next callback/u)).toBeInTheDocument();
  });

  it.each([true, false])("states the Needs transport order and count (phone: %s)", (isPhone) => {
    const movement = seedWardFlowState().movements.find((candidate) => candidate.stage === "pulled")!;
    const needing = Array.from({ length: 12 }, (_, index) => ({ ...movement, id: `WF-need-${index}` as const }));
    render(
      <NeedsTransportCard
        needing={needing}
        now={NOW_ANCHOR}
        isPhone={isPhone}
        bookingId={undefined}
        nameFor={() => "Synthetic Person"}
        umrnFor={() => undefined}
        originShortFor={() => "ED"}
        destinationLabelFor={() => "Ward"}
        units={[]}
        onLog={vi.fn()}
      />,
    );
    // SA-19 (D-807): the count shows once, on "Show all 12"; the order sentence stays.
    expect(screen.getByText(/Most urgent first, then longest wait\./u)).toBeInTheDocument();
    expect(screen.queryByText(/Showing \d+ of 12/u)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Show all 12/u })).toBeInTheDocument();
  });
});
