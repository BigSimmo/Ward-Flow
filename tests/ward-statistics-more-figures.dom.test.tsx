import { act, cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/bedchart/statistics",
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn() }),
}));

import { StatisticsScreen } from "@/components/ward-management/statistics/statistics-screen";
import { setStatisticsSamples } from "@/components/ward-management/statistics/statistics-samples";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

afterEach(() => {
  cleanup();
  setStatisticsSamples(false);
  window.history.replaceState(null, "", "/bedchart/statistics");
});

describe("Network's More figures fold", () => {
  it("starts closed, holds the reasons, arrival figures and example trend, and opens for a link to one", () => {
    setStatisticsSamples(true);
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <StatisticsScreen />
      </WardFlowProvider>,
    );
    const fold = screen.getByTestId<HTMLDetailsElement>("ward-statistics-more-figures");
    expect(fold.open).toBe(false);
    expect(fold.querySelector("summary")).toHaveTextContent(
      "More figuresDeclines and discharges held up by reason, questions, pull to arrival, example trend",
    );
    for (const id of [
      "ward-statistics-declines-by-reason",
      "ward-statistics-blocked-discharges-by-reason",
      "ward-statistics-pull-to-arrival",
      "statistics-sample-figures",
    ])
      expect(within(fold).getByTestId(id)).toBeInTheDocument();
    expect(fold.contains(screen.getByTestId("ward-statistics-patients"))).toBe(false);
    act(() => {
      window.history.replaceState(null, "", "#declines");
      window.dispatchEvent(new Event("hashchange"));
    });
    expect(fold.open).toBe(true);
  });
});
