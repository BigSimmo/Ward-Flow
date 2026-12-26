import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/*
 * The demo Executive desk (board clock → Tools → Demo → Roles → Executive) on Settings and on a page
 * outside its role (round 4, 31 Oct 2026). Settings is for every desk, and Governance is not an
 * executive page, so it gets the same styled "This page belongs to another desk" page as other desks. Both sit
 * inside the executive frame, whether or not the desk's report could be made: a failed report used to
 * replace the whole page with one bare line and no way back. Synthetic data only.
 */
const guard = vi.hoisted(() => ({
  path: "/bedchart/settings",
  phone: false,
  failReport: false,
  projectReport: vi.fn(),
  replace: vi.fn(),
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined }),
  headers: async () =>
    new Headers({
      "user-agent": guard.phone ? "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile" : "desktop",
      "sec-ch-ua-mobile": guard.phone ? "?1" : "?0",
    }),
}));
vi.mock("next/navigation", () => ({
  usePathname: () => guard.path,
  useRouter: () => ({ push: vi.fn(), replace: guard.replace, prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("../src/components/ward-management/statistics/executive-statistics-projector", async (original) => {
  const actual =
    await original<typeof import("../src/components/ward-management/statistics/executive-statistics-projector")>();
  guard.projectReport.mockImplementation(
    (...[state, access, options]: Parameters<typeof actual.projectExecutiveReportingFoundation>) => {
      if (guard.failReport) throw new Error("Synthetic report failure");
      // This suite exercises routes and chrome. Use the real projector on an empty network
      // with the preview's public configuration and clock, without the seeded suppression workload.
      return actual.projectExecutiveReportingFoundation(
        {
          ...state,
          units: [],
          movements: [],
          admissions: [],
          referrals: [],
          patients: [],
          bedReleases: [],
          leaveBeds: [],
          morningRollupConfirmations: {},
        },
        access,
        { ...options, sessionEvents: [] },
      );
    },
  );
  return { ...actual, projectExecutiveReportingFoundation: guard.projectReport };
});

import Layout from "../src/app/bedchart/layout";
import GovernancePage from "../src/app/bedchart/governance/page";
import SettingsPage from "../src/app/bedchart/settings/page";
import { ExecutivePreviewExit } from "../src/components/ward-management/shell/executive-preview-exit";
import {
  readWardAccessSnapshot,
  resetWardAccessStoreForTests,
  startAccessPreview,
} from "../src/components/ward-management/shell/ward-access-store";
import { setWardFeatureFlagOnDevice } from "../src/components/ward-management/shell/ward-feature-flag-store";
import { resetServiceScopeForTests } from "../src/components/ward-management/shell/ward-service-store";
import { selectDemoRole } from "../src/components/ward-management/tools/ward-demo-role-session";

async function openAsDemoExecutive(path: string, Page: () => React.ReactNode) {
  guard.path = path;
  act(() =>
    selectDemoRole(
      { role: "executive", scope: { kind: "statewide" } },
      { desk: { role: "coordinator", scope: { kind: "statewide" } }, deviceFlag: null, persona: "coordinator" },
    ),
  );
  render(await Layout({ children: <Page /> }));
  // A route can render without the loading label, so also wait for the lazy projector.
  await waitFor(
    () => {
      expect(guard.projectReport).toHaveBeenCalled();
      if (!guard.failReport) expect(guard.projectReport).toHaveReturned();
      expect(screen.queryByTestId("ward-statistics-loading")).toBeNull();
    },
    { timeout: 10_000 },
  );
  expect(screen.getAllByTestId("ward-bar")).toHaveLength(1);
}

beforeEach(() => {
  guard.phone = false;
  guard.failReport = false;
  guard.projectReport.mockClear();
  guard.replace.mockClear();
  resetWardAccessStoreForTests();
  resetServiceScopeForTests();
  window.localStorage.clear();
  window.sessionStorage.clear();
  vi.spyOn(window, "matchMedia").mockImplementation((query) => ({
    matches: guard.phone && query === "(max-width: 46.4375rem)",
    media: query,
    onchange: null,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent: () => false,
  }));
});
afterEach(() => {
  cleanup();
  act(() => setWardFeatureFlagOnDevice("role-access", null));
  resetWardAccessStoreForTests();
  vi.restoreAllMocks();
});

describe("the demo Executive desk on Settings and Governance", () => {
  it("restores the coordinator on the loaded page when the executive report fails offline", async () => {
    guard.failReport = true;
    guard.path = "/bedchart/settings";
    const online = vi.spyOn(window.navigator, "onLine", "get").mockReturnValue(false);
    act(() => {
      setWardFeatureFlagOnDevice("role-access", true);
      startAccessPreview({ role: "executive", scope: { kind: "statewide" } });
    });

    render(await Layout({ children: <SettingsPage /> }));
    const exit = screen.getByRole("button", { name: "Back to coordinator" });
    expect(exit).toBeVisible();
    await screen.findByText(/Public settings are unavailable/, {}, { timeout: 10_000 });
    await waitFor(() => expect(guard.projectReport).toHaveBeenCalled());
    expect(screen.getByTestId("ward-offline-banner")).toBeVisible();
    const exits = screen.getAllByRole("button", { name: "Back to coordinator" });
    expect(exits).toHaveLength(1);
    fireEvent.click(exits[0]!);
    expect(readWardAccessSnapshot()).toMatchObject({ access: { role: "coordinator" }, previewOf: null });
    expect(screen.queryByRole("button", { name: "Back to coordinator" })).not.toBeInTheDocument();
    expect(screen.getByTestId("ward-offline-banner")).toBeVisible();
    expect(await screen.findByTestId("ward-settings-screen", {}, { timeout: 10_000 })).toBeVisible();
    expect(guard.replace).not.toHaveBeenCalled();

    online.mockReturnValue(true);
    act(() => window.dispatchEvent(new Event("online")));
    expect(screen.getByTestId("ward-settings-screen")).toBeVisible();
    expect(guard.replace).not.toHaveBeenCalled();
  }, 30_000);

  it("returns to coordinator Home when leaving the preview online", () => {
    vi.spyOn(window.navigator, "onLine", "get").mockReturnValue(true);
    act(() => {
      setWardFeatureFlagOnDevice("role-access", true);
      startAccessPreview({ role: "executive", scope: { kind: "statewide" } });
    });
    render(<ExecutivePreviewExit />);

    fireEvent.click(screen.getByRole("button", { name: "Back to coordinator" }));
    expect(readWardAccessSnapshot()).toMatchObject({ access: { role: "coordinator" }, previewOf: null });
    expect(guard.replace).toHaveBeenCalledExactlyOnceWith("/bedchart");
  });

  for (const failReport of [false, true]) {
    const when = failReport ? "when its report cannot be made" : "with its report";
    for (const phone of [false, true]) {
      const width = phone ? "phone" : "desktop";
      it(`shows Settings in the executive frame on the ${width}, ${when}`, async () => {
        guard.phone = phone;
        guard.failReport = failReport;
        await openAsDemoExecutive("/bedchart/settings", SettingsPage);
        if (failReport) {
          // Settings keeps its own explicit line rather than invented defaults, now inside the frame.
          expect(screen.getByRole("heading", { level: 1, name: "Settings" })).toBeInTheDocument();
          expect(screen.getByText(/Public settings are unavailable/)).toBeInTheDocument();
        } else
          expect(screen.getByTestId("ward-settings-screen")).toHaveAttribute(
            "data-ward-design",
            phone ? "v10-phone" : "workspaces",
          );
        expect(screen.queryByTestId("ward-access-closed")).toBeNull();
        expect(screen.queryByTestId("ward-access-end-preview")).toBeNull();
        expect(screen.queryByText(/Statistics are unavailable for this desk/)).toBeNull();
        if (phone) expect(screen.getByTestId("ward-phone-dock")).toBeInTheDocument();
        else expect(screen.getByTestId("ward-rail")).toBeInTheDocument();
      }, 30_000);

      it(`shows Governance as "This page belongs to another desk" in the executive frame on the ${width}, ${when}`, async () => {
        guard.phone = phone;
        guard.failReport = failReport;
        await openAsDemoExecutive("/bedchart/governance", GovernancePage);
        const closed = screen.getByTestId("ward-access-closed");
        expect(
          within(closed).getByRole("heading", { level: 1, name: "This page belongs to another desk" }),
        ).toBeInTheDocument();
        expect(within(closed).getByRole("link", { name: "Back to Statistics" })).toHaveAttribute(
          "href",
          "/bedchart/statistics",
        );
        expect(screen.queryByText(/Statistics are unavailable for this desk/)).toBeNull();
      }, 30_000);
    }
  }
});
