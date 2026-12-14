import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/bedchart/statistics/weekly",
  useRouter: () => ({ push: vi.fn() }),
}));

import type { WardAccess } from "@/components/ward-management/ward-role-access";

/**
 * Role audit 14 Dec 2026 (D-446): the weekly report replays example journeys through the reducer,
 * whose slices load lazily in the browser. It crashed with "reducer slices are not loaded yet" for
 * the East Metro coordinator and the RPH bed manager. Each test starts from a fresh registry with
 * no slices, as a phone has just after the page starts.
 */
const DESKS: readonly [string, WardAccess][] = [
  ["the East Metro coordinator", { role: "coordinator", scope: { kind: "service", service: "East Metro" } }],
  ["the RPH site bed manager", { role: "bed_manager", scope: { kind: "site", siteCode: "RPH" } }],
  ["the statewide executive", { role: "executive", scope: { kind: "statewide" } }],
];

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

describe("Weekly statistics before the reducer slices load", () => {
  it.each(DESKS)("renders for %s without throwing", async (_name, access) => {
    vi.resetModules();
    const registry = await import("@/components/ward-management/ward-flow-reducer-slice-registry");
    expect(registry.reducerSlicesLoaded()).toBe(false);
    const { act } = await import("@testing-library/react");
    const { ToastProvider } = await import("@/components/wf");
    const { WeeklyReportScreen } = await import("@/components/ward-management/reports/weekly-report-screen");
    const { WardAccessScope } = await import("@/components/ward-management/shell/ward-access");
    const store = await import("@/components/ward-management/shell/ward-access-store");
    const flags = await import("@/components/ward-management/shell/ward-feature-flag-store");
    const { WardFlowProvider } = await import("@/components/ward-management/ward-flow-provider");
    const { NOW_ANCHOR } = await import("@/components/ward-management/ward-sites");
    // The live demo shows example history, which replays journeys through the reducer.
    (await import("@/components/ward-management/statistics/statistics-samples")).setStatisticsSamples(true);
    act(() => {
      flags.setWardFeatureFlagOnDevice("role-access", true);
      store.setWardAccess(access);
    });
    expect(() =>
      render(
        <ToastProvider>
          <WardFlowProvider initialNow={NOW_ANCHOR}>
            <WardAccessScope>
              <WeeklyReportScreen />
            </WardAccessScope>
          </WardFlowProvider>
        </ToastProvider>,
      ),
    ).not.toThrow();
    // The slices arrive and the screen still stands.
    await waitFor(() => expect(registry.reducerSlicesLoaded()).toBe(true));
    expect(screen.queryByText(/could not be shown/iu)).toBeNull();
    act(() => {
      flags.setWardFeatureFlagOnDevice("role-access", null);
      store.resetWardAccessStoreForTests();
    });
  });
});
