// Role access later pass (16 Oct 2026): signed in to the shared workspace, the role comes from the
// server. The Go to a desk sheet opens a desk's screens but never changes the role, and says so.
import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const nav = vi.hoisted(() => ({ pathname: "/bedchart/ward/rph-adult-secure" }));
vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useRouter: () => ({ push: vi.fn() }),
}));

import { OperatorSwitcherModal } from "@/components/ward-management/settings/operator-switcher-modal";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { edHomeSummaries, edJourneySummaries } from "@/components/ward-management/ed/ed-home-derivations";
import { seedWardFlowStateAt } from "@/components/ward-management/ward-flow-reducer";
import {
  readWardAccessSnapshot,
  resetWardAccessStoreForTests,
  setWardAccess,
} from "@/components/ward-management/shell/ward-access-store";
import { setWardFeatureFlagOnDevice } from "@/components/ward-management/shell/ward-feature-flag-store";
import {
  SharedAccessContext,
  type SharedAccessApi,
} from "@/components/ward-management/shell/ward-shared-access-context";

const ward = { role: "ward", scope: { kind: "ward", unitIds: ["rph-adult-secure"] } } as const;

afterEach(() => {
  nav.pathname = "/bedchart/ward/rph-adult-secure";
  cleanup();
  act(() => {
    setWardFeatureFlagOnDevice("role-access", null);
    resetWardAccessStoreForTests();
  });
});

function sheet(shared: boolean, onSelectRole = vi.fn()) {
  const tree = <OperatorSwitcherModal isOpen onClose={() => {}} onSelectRole={onSelectRole} />;
  return render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      {shared ? (
        <SharedAccessContext.Provider value={{ api: {} as SharedAccessApi, actorId: null }}>
          {tree}
        </SharedAccessContext.Provider>
      ) : (
        tree
      )}
    </WardFlowProvider>,
  );
}

describe("Go to a desk in the shared workspace", () => {
  // Desk switcher (31 Oct 2026, from the pop-desk mock-up): in the shared workspace a desk the
  // signed-in role cannot open is not listed at all, and the sheet says how to work as another role.
  it("lists only the desks the server's role can open, and never changes that role", () => {
    act(() => {
      setWardFeatureFlagOnDevice("role-access", true);
      setWardAccess(ward);
    });
    const onSelectRole = vi.fn();
    sheet(true, onSelectRole);
    expect(screen.getByTestId("workstation-shared-role-note")).toHaveTextContent("use Switch role");
    expect(screen.queryByTestId("workstation-open-coordinator")).toBeNull();
    expect(screen.queryAllByTestId(/^workstation-open-service-/u)).toHaveLength(0);
    expect(screen.queryAllByTestId(/^workstation-open-bed-manager-/u)).toHaveLength(0);
    expect(readWardAccessSnapshot().desk).toEqual(ward);
    expect(onSelectRole).not.toHaveBeenCalled();
  });

  it("still takes the desk's access in the local demo", () => {
    act(() => {
      setWardFeatureFlagOnDevice("role-access", true);
      setWardAccess(ward);
    });
    sheet(false);
    expect(screen.queryByTestId("workstation-shared-role-note")).toBeNull();
    fireEvent.click(screen.getByTestId("workstation-open-coordinator"));
    expect(readWardAccessSnapshot().desk.role).toBe("coordinator");
  });

  it("labels statewide and site figures as physical ED bed waits while other journeys remain in transit", () => {
    act(() => {
      setWardFeatureFlagOnDevice("role-access", false);
      resetWardAccessStoreForTests();
    });
    const state = seedWardFlowStateAt(0);
    const physical = edHomeSummaries(state.movements, NOW_ANCHOR, state.configuration.edAccessTargetMinutes);
    const journeys = edJourneySummaries(state.movements, NOW_ANCHOR);
    const physicalTotal = physical.reduce((sum, ed) => sum + ed.waiting, 0);
    const journeyTotal = journeys.reduce((sum, ed) => sum + ed.waiting, 0);
    const department = physical.find((ed) => ed.ed.id === "rph-ed")!;
    const departmentJourneys = journeys.find((ed) => ed.ed.id === department.ed.id)!;
    // The real seed must exercise the distinction; equal populations would prove no correction.
    expect(journeyTotal).toBeGreaterThan(physicalTotal);
    expect(journeys.reduce((sum, ed) => sum + ed.inTransit, 0)).toBeGreaterThan(0);
    expect(departmentJourneys.waiting).toBeGreaterThan(department.waiting);
    expect(departmentJourneys.inTransit).toBeGreaterThan(0);

    sheet(false);

    // The rail's words for the same count (31 Oct 2026): "waiting in ED".
    expect(screen.getByTestId("workstation-open-coordinator")).toHaveTextContent(`${physicalTotal} waiting in ED`);
    const site = screen.getByRole("button", { name: new RegExp(department.siteName) });
    expect(within(site).getByText(String(department.waiting), { exact: true })).toBeInTheDocument();
    expect(site).toHaveTextContent(`${department.waiting} waiting in ED`);
    expect(screen.queryAllByText(/open ED (?:journeys|movements)/u)).toHaveLength(0);
  });

  it("marks the desk in use as here, not the page's address (REG-66)", () => {
    act(() => {
      setWardFeatureFlagOnDevice("role-access", true);
      setWardAccess(ward);
    });
    const own = seedWardFlowStateAt(NOW_ANCHOR).units.find((unit) => unit.id === "rph-adult-secure")!.name;
    for (const pathname of ["/bedchart/handover", "/bedchart/ward/fsh-adult-secure"]) {
      nav.pathname = pathname;
      const view = sheet(false);
      expect(screen.getByRole("region", { name: "Your desk" })).toHaveTextContent(own);
      expect(screen.getByTestId("workstation-open-coordinator")).not.toHaveTextContent("Current");
      view.unmount();
    }
  });

  it("finds the executive and access admin desks in search (REG-66)", () => {
    act(() => {
      setWardFeatureFlagOnDevice("role-access", true);
      setWardAccess({ role: "coordinator", scope: { kind: "statewide" } });
    });
    sheet(false);
    fireEvent.change(screen.getByLabelText("Find a desk"), { target: { value: "exec" } });
    expect(screen.getByTestId("workstation-open-executive")).toBeInTheDocument();
    expect(screen.queryByTestId("workstation-open-admin")).toBeNull();
    fireEvent.change(screen.getByLabelText("Find a desk"), { target: { value: "admin" } });
    expect(screen.getByTestId("workstation-open-admin")).toBeInTheDocument();
    expect(screen.queryByText(/No desk matches/)).toBeNull();
  });
});
