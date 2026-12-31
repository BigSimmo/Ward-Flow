import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { WardCountAge } from "@/components/ward-management/capacity/ward-count-age";
import { CapacityScreen } from "@/components/ward-management/capacity/capacity-screen";
import { isBedCountStale } from "@/components/ward-management/ward-clinical-values";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

import { bedMapCards, bedMapRegion } from "./helpers/capacity-ward-table";

const seed = seedWardFlowState();
const old = seed.units.filter((unit) => isBedCountStale(unit.allocatable.confirmedAt, NOW_ANCHOR));
const askName = (name: string) => `Ask ${name} to confirm its beds`;

afterEach(() => {
  cleanup();
  window.sessionStorage.clear();
});

// BL-32 (D-721): a count's age shows wherever Capacity shows the count, and only an old one offers Ask.
describe("Capacity says how old each bed count is", () => {
  it("shows an age on every ward card and Ask on the old ones only", () => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <CapacityScreen />
      </WardFlowProvider>,
    );
    expect(old.length).toBeGreaterThan(0);
    expect(old.length).toBeLessThan(seed.units.length);
    for (const card of bedMapCards()) expect(card.textContent).toMatch(/Count\s\d+\s(?:min|h|days)[^·]*\sold/u);
    const asks = within(bedMapRegion()).getAllByRole("button", { name: /^Ask .* to confirm its beds$/u });
    expect(asks.map((button) => button.getAttribute("aria-label")).sort()).toEqual(
      old.map((unit) => askName(unit.name)).sort(),
    );
  });

  it("replaces Ask with the time once the ward has been asked", () => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <CapacityScreen />
      </WardFlowProvider>,
    );
    const name = askName(old[0]!.name);
    fireEvent.click(within(bedMapRegion()).getByRole("button", { name }));
    expect(within(bedMapRegion()).queryByRole("button", { name })).toBeNull();
    expect(within(bedMapRegion()).getByText(/^Asked \d/u)).toBeTruthy();
  });

  it("shows the age without Ask to a desk that may not ask, and no Ask on a recent count", () => {
    const { rerender } = render(<WardCountAge unit={old[0]!} now={NOW_ANCHOR} />);
    expect(screen.getByText(/ old$/u)).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
    const recent = seed.units.find((unit) => !old.includes(unit))!;
    rerender(<WardCountAge unit={recent} now={NOW_ANCHOR} onAsk={vi.fn()} />);
    expect(screen.getByText(/ old$/u)).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });
});
