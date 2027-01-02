import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { resetWardAccessStoreForTests, setWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { setWardFeatureFlagOnDevice } from "@/components/ward-management/shell/ward-feature-flag-store";
import { wardPlaceLookup } from "@/components/ward-management/ward-access-places";
import { StatisticsScopePicker } from "@/components/ward-management/statistics/statistics-scope-picker";
import {
  statisticsAllowedScope,
  statisticsBrowseAllowed,
  statisticsScopeAllowed,
} from "@/components/ward-management/statistics/statistics-scope-access";
import { StatisticsScopedHome } from "@/components/ward-management/statistics/statistics-scoped-home";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import type { WardAccess } from "@/components/ward-management/ward-role-access";
import { NOW_ANCHOR, allEmergencyDepartments, allUnits } from "@/components/ward-management/ward-sites";

/**
 * Review fix (5 Dec 2026, D-375): the one Statistics page honours per-place access. A scope typed into
 * the address that a desk could not open before is not shown, and the scope picker lists only places
 * the desk may open. Synthetic data only.
 */

const units = allUnits();
const siteCode = "RPH";
const own = units.filter((unit) => unit.siteCode === siteCode);
const other = units.find((unit) => unit.siteCode !== siteCode)!;
const places = wardPlaceLookup(units);

const SITE_MANAGER: WardAccess = { role: "bed_manager", scope: { kind: "site", siteCode } };
const SERVICE_DESK: WardAccess = {
  role: "executive",
  scope: { kind: "service", service: places.unitService(own[0]!.id)! },
};
const WARD_DESK: WardAccess = { role: "ward", scope: { kind: "ward", unitIds: [own[0]!.id] } };
const COORDINATOR: WardAccess = { role: "coordinator", scope: { kind: "statewide" } };

describe("statistics scope access (pure rule)", () => {
  it("lets the site bed manager open its own site's wards only, and no ED, service or team", () => {
    expect(statisticsScopeAllowed(SITE_MANAGER, { kind: "ward", id: own[0]!.id }, places)).toBe(true);
    expect(statisticsScopeAllowed(SITE_MANAGER, { kind: "ward", id: other.id }, places)).toBe(false);
    expect(statisticsScopeAllowed(SITE_MANAGER, { kind: "ed", id: allEmergencyDepartments()[0]!.id }, places)).toBe(
      false,
    );
    expect(statisticsScopeAllowed(SITE_MANAGER, { kind: "service", id: "North Metro" }, places)).toBe(false);
    expect(statisticsScopeAllowed(SITE_MANAGER, { kind: "team", id: "albany" }, places)).toBe(false);
    expect(statisticsScopeAllowed(SITE_MANAGER, null, places)).toBe(true);
  });

  it("falls back to the whole network when it is allowed, never the forbidden place", () => {
    expect(statisticsAllowedScope(SITE_MANAGER, { kind: "ward", id: other.id }, places)).toBeNull();
    expect(statisticsAllowedScope(SITE_MANAGER, { kind: "ward", id: own[0]!.id }, places)).toEqual({
      kind: "ward",
      id: own[0]!.id,
    });
  });

  it("holds a service desk to its own service's places", () => {
    const outside = units.find((unit) => places.unitService(unit.id) !== places.unitService(own[0]!.id));
    expect(outside, "the synthetic network has a ward in another service").toBeDefined();
    expect(statisticsScopeAllowed(SERVICE_DESK, { kind: "ward", id: outside!.id }, places)).toBe(false);
    expect(statisticsScopeAllowed(SERVICE_DESK, { kind: "ward", id: own[0]!.id }, places)).toBe(true);
    const foreign = ["North Metro", "South Metro", "East Metro", "WACHS"].filter(
      (name) => name !== (SERVICE_DESK.scope as { service: string }).service,
    );
    for (const name of foreign)
      expect(statisticsScopeAllowed(SERVICE_DESK, { kind: "service", id: name }, places)).toBe(false);
  });

  it("falls a desk held to its own ward back to that ward", () => {
    expect(statisticsAllowedScope(WARD_DESK, { kind: "ward", id: other.id }, places)).toEqual({
      kind: "ward",
      id: own[0]!.id,
    });
  });

  it("keeps the Browse lists the old index addresses opened (site bed manager: Wards only)", () => {
    expect(statisticsBrowseAllowed(SITE_MANAGER, "wards", places)).toBe(true);
    for (const segment of ["eds", "services", "teams"])
      expect(statisticsBrowseAllowed(SITE_MANAGER, segment, places)).toBe(false);
    expect(statisticsBrowseAllowed(COORDINATOR, "eds", places)).toBe(true);
  });
});

function asDesk(access: WardAccess) {
  act(() => {
    setWardFeatureFlagOnDevice("role-access", true);
    setWardAccess(access);
  });
}

beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
});

afterEach(() => {
  cleanup();
  act(() => resetWardAccessStoreForTests());
});

describe("the Statistics page and its scope picker", () => {
  it("shows the network page, not the forbidden ward, when the site bed manager asks for another site's ward", () => {
    asDesk(SITE_MANAGER);
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <StatisticsScopedHome scope={{ kind: "ward", id: other.id }} />
      </WardFlowProvider>,
    );
    expect(screen.queryByTestId("ward-statistics-ward-screen")).toBeNull();
    expect(screen.getByTestId("ward-statistics-screen")).toBeInTheDocument();
  });

  it("still shows the site bed manager's own ward", () => {
    asDesk(SITE_MANAGER);
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <StatisticsScopedHome scope={{ kind: "ward", id: own[0]!.id }} />
      </WardFlowProvider>,
    );
    expect(screen.getByTestId("ward-statistics-ward-screen")).toBeInTheDocument();
  });

  it("lists only the places the site bed manager may open in the scope picker", () => {
    asDesk(SITE_MANAGER);
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <StatisticsScopePicker />
      </WardFlowProvider>,
    );
    fireEvent.click(within(screen.getByTestId("ward-statistics-scope")).getByRole("combobox"));
    const names = screen.getAllByRole("option").map((option) => option.textContent ?? "");
    expect(names.some((name) => name.includes(own[0]!.name))).toBe(true);
    expect(names.some((name) => name.includes(other.name))).toBe(false);
    expect(names.some((name) => name.includes(allEmergencyDepartments()[0]!.name))).toBe(false);
    expect(names.some((name) => name.includes("Metro"))).toBe(false);
  });
});

// General audit fault 59: choosing a scope opens its page, which dropped focus to the page body.
describe("the scope picker keeps the keyboard's place", () => {
  it("takes focus again on the chosen scope's page", async () => {
    const view = render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <StatisticsScopePicker />
      </WardFlowProvider>,
    );
    fireEvent.click(screen.getByRole("combobox"));
    fireEvent.click(screen.getAllByRole("option")[1]!);
    // The chosen scope's page is a new mount, with the focus left on the body.
    view.unmount();
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <StatisticsScopePicker />
      </WardFlowProvider>,
    );
    await act(async () => {
      await new Promise((resolve) => window.requestAnimationFrame(resolve));
    });
    expect(screen.getByRole("combobox")).toHaveFocus();
  });
});
