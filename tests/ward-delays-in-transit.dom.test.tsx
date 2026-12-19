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
import { acceptedWaitingInEd } from "@/components/ward-management/ward-accepted-awaiting-pull";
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
    // FLOW-1 (D-420): Waiting's figure adds people accepted in an ED with no bed pulled yet.
    const seed = seedWardFlowState();
    const accepted = acceptedWaitingInEd(seed.referrals, seed.units, movements, null);
    expect(within(stats).getByTestId("delays-stat-waiting")).toHaveTextContent(`${split.waiting + accepted} in ED`);
    // Item 76 (Josh, 19 Dec 2026): the hero says each count once, so in transit is counted on its own
    // group heading below and not in the figures.
    expect(stats).not.toHaveTextContent("in transit");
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

  it("keeps a flagged person in transit pinned under needs attention (5 Dec 2026 audit)", () => {
    const open = seedWardFlowState().movements.filter(isOpen);
    const transit = open.find((m) => waitingSplit([m]).notWaiting.in_transit === 1)!;
    // A legal form already past its end is a severe cause, so this person is flagged.
    const flagged = {
      ...transit,
      legalForm: { ...(transit.legalForm ?? { code: "4A" }), dueAt: NOW_ANCHOR - 10 },
    } as typeof transit;
    const waiting = open.filter((m) => waitingSplit([m]).waiting === 1);
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <DelaysScreen movements={[...waiting, flagged]} />
      </WardFlowProvider>,
    );
    const rows = screen.getAllByTestId(`delays-select-${flagged.id}`);
    expect(rows).toHaveLength(1);
    // Pinned: after the Act now header and before the first wait band, so not in a band of its own.
    const order = [
      ...document.querySelectorAll<HTMLElement>(
        '[data-testid^="delays-band-"], [data-testid="delays-attention-group"], [data-testid^="delays-row-"]',
      ),
    ].map((node) => node.dataset.testid);
    const at = (id: string) => order.indexOf(id);
    expect(at("delays-attention-group")).toBeGreaterThanOrEqual(0);
    expect(at(`delays-row-${flagged.id}`)).toBeGreaterThan(at("delays-attention-group"));
    const firstBand = order.findIndex((id) => id?.startsWith("delays-band-"));
    expect(at(`delays-row-${flagged.id}`)).toBeLessThan(firstBand);
    expect(screen.queryByTestId("delays-band-transit")).toBeNull();
    // Item 76 (Josh, 19 Dec 2026): the headline names no in-transit count; their group heading says it.
    const stats = within(screen.getByTestId("delays-hero")).getByRole("group", {
      name: "Filter by the headline counts",
    });
    expect(stats).not.toHaveTextContent("in transit");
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
    const seed = seedWardFlowState();
    const accepted = acceptedWaitingInEd(seed.referrals, seed.units, waiting, null);
    expect(within(hero).getByTestId("delays-stat-waiting")).toHaveTextContent(
      `${waitingSplit(waiting).waiting + accepted} in ED`,
    );
    expect(screen.queryByText(/in transit/u)).toBeNull();
    expect(screen.queryByTestId("delays-band-transit")).toBeNull();
    for (const band of screen.getAllByTestId(/^delays-band-/u)) {
      expect(band.getAttribute("aria-label")).not.toMatch(/in transit/u);
    }
  });
});
