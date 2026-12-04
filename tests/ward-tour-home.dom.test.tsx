import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, expect, it, vi } from "vitest";
const route = vi.hoisted(() => ({ pathname: "/bedchart/search" }));
vi.mock("next/navigation", () => ({ usePathname: () => route.pathname }));
import { useTourFacts } from "@/components/ward-management/help/ward-tour-facts";
import type { WardAccess } from "@/components/ward-management/ward-role-access";
import { allEmergencyDepartments } from "@/components/ward-management/ward-sites";
import { COMMUNITY_TEAM_PAGES } from "@/components/ward-management/community/community-derivations";
import { useTourHome } from "@/components/ward-management/help/ward-tour-home";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { dispatchPersonaSyncForRole } from "@/components/ward-management/settings/persona-sync";
import { resetWardAccessStoreForTests, setWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { setWardFeatureFlagOnDevice } from "@/components/ward-management/shell/ward-feature-flag-store";
import { ExecutiveStatisticsProvider } from "@/components/ward-management/statistics/executive-statistics-context";
const wrapper = ({ children }: { children: ReactNode }) => <WardFlowProvider>{children}</WardFlowProvider>;
afterEach(() => {
  act(() => {
    resetWardAccessStoreForTests();
    setWardFeatureFlagOnDevice("role-access", null);
    dispatchPersonaSyncForRole("coordinator");
  });
  route.pathname = "/bedchart/search";
});
it("updates local persona homes and retains current-route priority", () => {
  act(() => dispatchPersonaSyncForRole("ward", "fre-adult-open"));
  const view = renderHook(() => useTourHome("ward"), { wrapper });
  expect(view.result.current.home).toBe("/bedchart/ward/fre-adult-open");
  act(() => dispatchPersonaSyncForRole("ward", "rph-adult-secure"));
  expect(view.result.current.home).toBe("/bedchart/ward/rph-adult-secure");
  route.pathname = "/bedchart/ward/fre-adult-open";
  view.rerender();
  expect(view.result.current.home).toBe("/bedchart/ward/fre-adult-open");
});
it("resolves an authenticated ward before route or persona", () => {
  act(() => {
    setWardFeatureFlagOnDevice("role-access", true);
    setWardAccess({
      role: "ward",
      scope: { kind: "ward", unitIds: ["rph-adult-secure"] },
    });
    dispatchPersonaSyncForRole("ward", "fre-adult-open");
  });
  route.pathname = "/bedchart/ward/fre-adult-open";
  const view = renderHook(() => useTourHome("ward"), { wrapper });
  expect(view.result.current).toEqual({
    home: "/bedchart/ward/rph-adult-secure",
    deskHome: "/bedchart/ward/rph-adult-secure",
  });
});
it("keeps missing-flow and executive-control early returns", () => {
  const absent = renderHook(() => useTourHome("ward"));
  expect(absent.result.current.home).toBeUndefined();
  absent.unmount();
  const reporting = ({ children }: { children: ReactNode }) => (
    <ExecutiveStatisticsProvider
      binding={null}
      snapshot={null}
      now={0}
      controls={{ executive: true, paused: false, togglePause: null }}
    >
      {children}
    </ExecutiveStatisticsProvider>
  );
  const view = renderHook(() => useTourHome("ward"), { wrapper: reporting });
  expect(view.result.current).toEqual({
    home: "/bedchart/statistics",
    deskHome: "/bedchart/statistics",
  });
});

const team = COMMUNITY_TEAM_PAGES[0]!;
const ed = allEmergencyDepartments()[0]!;
it.each([
  [{ role: "coordinator", scope: { kind: "statewide" } }, "/bedchart"],
  [{ role: "bed_manager", scope: { kind: "site", siteCode: "RPH" } }, "/bedchart/capacity"],
  [{ role: "ward", scope: { kind: "ward", unitIds: ["rph-adult-secure"] } }, "/bedchart/ward/rph-adult-secure"],
  [{ role: "ed", scope: { kind: "ed", edId: ed.id } }, "/bedchart/ed/" + ed.id],
  [{ role: "community", scope: { kind: "team", teamName: team.name } }, "/bedchart/community/" + team.id],
  [{ role: "officer", scope: { kind: "jobs" } }, "/bedchart/transport/officer"],
  [{ role: "executive", scope: { kind: "statewide" } }, "/bedchart/statistics"],
  [{ role: "admin", scope: { kind: "statewide" } }, "/bedchart/governance"],
  [{ role: "admin", scope: { kind: "service", service: "East Metro" } }, "/bedchart/governance"],
] satisfies [WardAccess, string][])("uses the signed-in $role desk for the tour and its hints", (access, expected) => {
  act(() => {
    setWardFeatureFlagOnDevice("role-access", true);
    setWardAccess(access);
  });
  const view = renderHook(() => useTourFacts(access.role), { wrapper });
  expect(view.result.current).toMatchObject({ home: expected, deskHome: expected });
});
it.each(["ward", "ed", "community"] as const)("has no guessed %s tour destination without flow", (role) => {
  const view = renderHook(() => useTourFacts(role));
  expect(view.result.current).toEqual({ facts: {}, home: undefined, deskHome: undefined });
});

it.each(["ward", "ed", "community"] as const)("requires a chosen place for the local %s tour", (role) => {
  act(() => dispatchPersonaSyncForRole(role));
  const view = renderHook(() => useTourFacts(role), { wrapper });
  expect(view.result.current.home).toBeUndefined();
  expect(view.result.current.deskHome).toBeUndefined();
});
