import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NextRailBody } from "@/components/ward-management/shell-next/next-rail-body";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { resetWardAccessStoreForTests, setWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { setWardFeatureFlagOnDevice } from "@/components/ward-management/shell/ward-feature-flag-store";
import type { WardAccess } from "@/components/ward-management/ward-role-access";

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: React.ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn(), back: vi.fn() }),
  usePathname: () => "/bedchart",
  useSearchParams: () => new URLSearchParams(),
}));

afterEach(() => {
  cleanup();
  window.sessionStorage.clear();
  setWardFeatureFlagOnDevice("role-access", null);
  resetWardAccessStoreForTests();
});

function renderRailAs(access: WardAccess) {
  setWardFeatureFlagOnDevice("role-access", true);
  act(() => setWardAccess(access));
  render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <NextRailBody />
    </WardFlowProvider>,
  );
}

/** Josh, 26 Dec 2026: the rail's Beds nearly full card is gone for every desk; Capacity shows it. */
describe("no desk's rail has a Beds nearly full card", () => {
  it.each([
    ["transport officer", { role: "officer", scope: { kind: "jobs" } } as WardAccess],
    ["access admin", { role: "admin", scope: { kind: "statewide" } } as WardAccess],
    ["coordinator", { role: "coordinator", scope: { kind: "statewide" } } as WardAccess],
    ["executive", { role: "executive", scope: { kind: "statewide" } } as WardAccess],
  ])("leaves the card and the compact pip off the %s's rail", (_name, access) => {
    renderRailAs(access);
    expect(screen.queryByTestId("ward-rail-capacity-alerts-trigger")).toBeNull();
    expect(screen.queryByTestId("ward-rail-compact-alert-pip")).toBeNull();
    expect(screen.queryByText("Beds nearly full")).toBeNull();
  });
});
