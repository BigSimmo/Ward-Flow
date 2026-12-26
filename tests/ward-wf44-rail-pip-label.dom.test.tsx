import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { NextRailBody } from "@/components/ward-management/shell-next/next-rail-body";
import { setRailOpenPreference } from "@/components/ward-management/shell/ward-rail-preferences";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn(), back: vi.fn() }),
  usePathname: () => "/bedchart",
  useSearchParams: () => new URLSearchParams(),
}));

/**
 * WF-44 (5 Nov 2026) labelled the closed rail's occupancy ring. Josh, 26 Dec 2026: the ring and the
 * card behind it left the side menu, so no unlabelled percentage can appear in either rail state.
 */
describe("the live rail shows no occupancy percentage", () => {
  it.each([
    ["open", true],
    ["closed", false],
  ])("%s: no ring, no percentage", (_state, open) => {
    setRailOpenPreference(open);
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <NextRailBody />
      </WardFlowProvider>,
    );
    const rail = screen.getByTestId("ward-rail");
    expect(rail.querySelectorAll("a").length).toBeGreaterThan(2);
    // The one percentage left is the shift's own progress.
    expect(rail.textContent!.replace(/\d+% through the shift/u, "")).not.toMatch(/\d%/u);
    expect(screen.queryByTestId("ward-rail-compact-alert-pip")).toBeNull();
    setRailOpenPreference(true);
  });
});
