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

import { DelaysScreen } from "@/components/ward-management/delays/delays-screen";
import { isOpen } from "@/components/ward-management/ward-derivations";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { notWaitingParts, waitingSplit } from "@/components/ward-management/ward-shared-figures";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

/**
 * P098 (Josh, 27 Oct 2026): Waiting names the people on its list who are not waiting, in the shared
 * helper's own words, so its figures add up to the list's own count.
 *
 * The headline counts ED waiting and transit separately. The list uses the same distinction.
 */
describe("Waiting names the people in transit beside its waiting count", () => {
  it("shows an ED transit row once, in its own section with the same count as the header", () => {
    const open = seedWardFlowState().movements.filter(isOpen);
    const inTransit = open.filter((m) => {
      const s = waitingSplit([m]);
      return s.notWaiting.in_transit === 1;
    });
    const waiting = open.filter((m) => waitingSplit([m]).waiting === 1);
    expect(inTransit.length, "the seed has someone in transit").toBeGreaterThan(0);
    const movements = [...waiting, inTransit[0]!];
    expect(waitingSplit(movements).notWaiting.in_transit).toBe(1);

    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <DelaysScreen movements={movements} />
      </WardFlowProvider>,
    );
    const hero = screen.getByTestId("delays-hero");
    const split = waitingSplit(movements);
    expect(notWaitingParts(split)).toEqual(["1 in transit"]);
    // Page tops (9 Nov 2026): the title is "ED waits right now"; the figures carry the counts.
    const stats = within(hero).getByRole("group", { name: "Filter by the headline counts" });
    expect(within(stats).getByTestId("delays-stat-waiting")).toHaveTextContent(`${split.waiting} in ED`);
    expect(stats).toHaveTextContent("1 in transit");
    expect(within(stats).getByTestId("delays-stat-over8")).toBeInTheDocument();

    const transit = screen.getByTestId("delays-band-transit");
    expect(transit).toHaveAccessibleName("In transit, 1. 1 person");
    const transitRows = screen.getAllByTestId(`delays-select-${inTransit[0]!.id}`);
    expect(transitRows).toHaveLength(1);
    expect(transit.closest("tr")?.nextElementSibling).toContainElement(transitRows[0]!);
    for (const band of screen.getAllByTestId(/^delays-band-/u).filter((candidate) => candidate !== transit)) {
      expect(band.getAttribute("aria-label")).toContain("all in an ED");
    }
  });

  it("shows nothing extra when everybody on the list is waiting", () => {
    const open = seedWardFlowState().movements.filter(isOpen);
    const waiting = open.filter((m) => waitingSplit([m]).waiting === 1);
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <DelaysScreen movements={waiting} />
      </WardFlowProvider>,
    );
    const hero = screen.getByTestId("delays-hero");
    expect(within(hero).getByTestId("delays-stat-waiting")).toHaveTextContent(`${waitingSplit(waiting).waiting} in ED`);
    expect(screen.queryByText(/in transit/u)).toBeNull();
    expect(screen.queryByTestId("delays-band-transit")).toBeNull();
    for (const band of screen.getAllByTestId(/^delays-band-/u)) {
      expect(band.getAttribute("aria-label")).not.toMatch(/in transit/u);
    }
  });
});
