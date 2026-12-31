import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { DelaysScreen } from "@/components/ward-management/delays/delays-screen";
import { isOpen } from "@/components/ward-management/ward-derivations";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { minutesInEd, waitingSplit } from "@/components/ward-management/ward-shared-figures";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

/**
 * Item 76 (Josh, 19 Dec 2026): the over 8h count includes only people still waiting in an ED, on
 * every part of Waiting. The graphs' lane and matrix buttons say "N waiting, N over 8h"; a person in
 * transit who waited past 8h is on the list but is not one of the over-8h people. Synthetic seed only.
 */
describe("item 76: the graphs' over 8h counts are people in an ED only", () => {
  it("names a long-waiting person in transit as waiting but not over 8h, in the lanes and the grid", () => {
    const open = seedWardFlowState().movements.filter(isOpen);
    const transit = open.find((m) => waitingSplit([m]).notWaiting.in_transit === 1)!;
    expect(transit, "the seed has someone in transit").toBeDefined();
    const long = { ...transit, openedAt: NOW_ANCHOR - 10 * 60 } as typeof transit;
    expect(minutesInEd(long, NOW_ANCHOR)).toBeGreaterThanOrEqual(8 * 60);
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <DelaysScreen movements={[long]} />
      </WardFlowProvider>,
    );
    fireEvent.click(screen.getByRole("tab", { name: /Wait spread/u }));
    const lanes = screen.getAllByRole("button", { name: /, 1 waiting, \d+ over 8 ?h\. Filter the table$/u });
    expect(lanes.length).toBeGreaterThan(0);
    for (const lane of lanes) expect(lane).toHaveAccessibleName(/, 1 waiting, 0 over 8 ?h\. Filter the table$/u);
    fireEvent.click(screen.getByRole("tab", { name: /Where and whose move/u }));
    const cells = screen.getAllByRole("button", { name: /: 1 waiting, \d+ over 8 ?h$/u });
    expect(cells.length).toBeGreaterThan(0);
    for (const cell of cells) expect(cell).toHaveAccessibleName(/: 1 waiting, 0 over 8 ?h$/u);
  });
});

describe("N-08: the wait spread does not plot an unknown arrival at zero", () => {
  it("draws no dot and says how many are left off", () => {
    const open = seedWardFlowState().movements.filter(isOpen);
    const known = open.find(
      (m) => waitingSplit([m]).notWaiting.in_transit === 0 && minutesInEd(m, NOW_ANCHOR) !== undefined,
    )!;
    const unknown = { ...known, edArrivalNotRecorded: true } as typeof known;
    expect(minutesInEd(unknown, NOW_ANCHOR)).toBeUndefined();
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <DelaysScreen movements={[unknown]} />
      </WardFlowProvider>,
    );
    fireEvent.click(screen.getByRole("tab", { name: /Wait spread/u }));
    expect(screen.getByText("1 with no arrival time, not plotted")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /ED arrival time not recorded,/u })).toBeNull();
  });
});
