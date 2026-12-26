import { WARD_NAV_ICONS } from "@/components/ward-management/ward-nav-icons";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
const guard = vi.hoisted(() => ({ forbidRecords: false, push: vi.fn() }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/bedchart/statistics",
  useRouter: () => ({ push: guard.push }),
}));
vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: { href: string; children: ReactNode }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));
vi.mock("@/components/ward-management/ward-flow-provider", async (original) => {
  const actual = await original<typeof import("@/components/ward-management/ward-flow-provider")>();
  return {
    ...actual,
    useOptionalWardFlow: () => {
      if (guard.forbidRecords) throw Error("Public search read an operational context");
      return actual.useOptionalWardFlow();
    },
  };
});
import {
  WardGlobalSearch,
  WardPublicSearch,
  clearGlobalSearchRecents,
} from "@/components/ward-management/ward-global-search";
import { screenDecision, screenForPath, type WardAccess } from "@/components/ward-management/ward-role-access";
import { wardPlaceLookup } from "@/components/ward-management/ward-access-places";
import { allUnits } from "@/components/ward-management/ward-sites";
import { installMatchMediaStub } from "./setup/jsdom.setup";
import type { ExecutiveSearchCatalogue } from "@/components/ward-management/search/ward-smart-search";
import { MenuSearchResults } from "@/components/ward-management/shell/ward-phone-menu-results";
import { WardSearchCommands } from "@/components/ward-management/ward-global-search-commands";
import { isOfficerJob } from "@/components/ward-management/officer/officer-jobs";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { resolveSubjectPatient } from "@/components/ward-management/ward-patient-resolver";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { WardShellPublicProvider } from "@/components/ward-management/shell/ward-shell-public-context";
import { setWardAccess, resetWardAccessStoreForTests } from "@/components/ward-management/shell/ward-access-store";
import { setWardFeatureFlagOnDevice } from "@/components/ward-management/shell/ward-feature-flag-store";
const catalogue: ExecutiveSearchCatalogue = {
  wards: [{ id: "SYN-WARD", name: "Synthetic North ward", siteCode: "SYN-NORTH", service: "North Metro" }],
  emergencyDepartments: [
    { id: "syn-north-ed", name: "Synthetic North ED", siteCode: "SYN-NORTH", service: "North Metro" },
    { id: "syn-south-ed", name: "Synthetic South ED", siteCode: "SYN-SOUTH", service: "South Metro" },
  ],
  teams: [
    { id: "syn-north-team", name: "Synthetic North team", code: "SYN-N", service: "North Metro" },
    { id: "syn-south-team", name: "Synthetic South team", code: "SYN-S", service: "South Metro" },
  ],
  services: [{ service: "North Metro" }, { service: "South Metro" }],
  catalogue: {
    sites: [
      { code: "SYN-NORTH", name: "Synthetic North site", service: "North Metro" },
      { code: "SYN-SOUTH", name: "Synthetic South site", service: "South Metro" },
    ],
  },
  openableEmergencyDepartmentIds: ["syn-north-ed"],
  openableCommunityTeamIds: ["syn-north-team"],
  openableServiceIds: ["North Metro"],
};
const units = allUnits();
const places = wardPlaceLookup(units);
const roleCanOpenHref = (href: string) =>
  screenDecision({ role: "executive", scope: { kind: "statewide" } }, screenForPath(href), places).open;
// Exercise a caller's narrower permission set without pinning a changeable role rule.
const canOpenHref = (href: string) => href !== "/bedchart/capacity" && roleCanOpenHref(href);
afterEach(() => {
  cleanup();
  guard.forbidRecords = false;
  guard.push.mockClear();
  clearGlobalSearchRecents();
  act(() => {
    setWardFeatureFlagOnDevice("role-access", null);
    resetWardAccessStoreForTests();
  });
  delete (window as typeof window & { __wardFlowConfirmNavigation?: () => boolean }).__wardFlowConfirmNavigation;
});
const input = () => screen.getByTestId("ward-global-search-input");
describe("search choices follow caller-owned permissions", () => {
  it("keeps an unavailable demo-clock explanation focusable without running the command", () => {
    const advance = vi.fn();
    const commands = (demoOff: boolean, resultsCurrent = true) => (
      <WardSearchCommands
        demoOff={demoOff}
        demoOffId="synthetic-clock-reason"
        demoOffText="Demo clock unavailable"
        resultsCurrent={resultsCurrent}
        canRunAction={() => true}
        canOpenHref={() => false}
        onAdvanceClock={advance}
        onSwitchDesk={() => {}}
        onHandover={() => {}}
        shortcutsExpanded={false}
        onToggleShortcuts={() => {}}
      />
    );
    const view = render(commands(true));
    const button = screen.getByTestId("ward-global-search-cmd-advance-clock");
    button.focus();
    expect(button).toHaveFocus();
    expect(button).toHaveAttribute("aria-disabled", "true");
    expect(button).toHaveAccessibleDescription("Demo clock unavailable");
    fireEvent.click(button);
    expect(advance).not.toHaveBeenCalled();
    view.rerender(commands(false, false));
    fireEvent.click(button);
    expect(advance).not.toHaveBeenCalled();
    view.rerender(commands(false));
    fireEvent.click(button);
    expect(advance).toHaveBeenCalledOnce();
  });
  it("filters ordinary starting and typed navigation and quick commands without removing public places", () => {
    installMatchMediaStub(false);
    render(
      <WardGlobalSearch
        movements={[]}
        patients={[]}
        units={units}
        canOpenHref={canOpenHref}
        canRunAction={() => false}
      />,
    );
    fireEvent.focus(input());
    expect(screen.getByTestId("ward-global-search-result-view-statistics")).toBeInTheDocument();
    expect(screen.getByTestId("ward-global-search-result-view-settings")).toBeInTheDocument();
    for (const key of ["capacity", "delays", "referrals", "handover"])
      expect(screen.queryByTestId(`ward-global-search-result-view-${key}`)).not.toBeInTheDocument();
    expect(screen.queryByTestId("ward-global-search-result-action-new-referral")).not.toBeInTheDocument();
    expect(screen.queryByTestId("ward-global-search-result-action-add-patient")).not.toBeInTheDocument();
    expect(screen.queryByTestId("ward-global-search-cmd-handover")).not.toBeInTheDocument();
    expect(screen.queryByTestId("ward-global-search-cmd-advance-clock")).not.toBeInTheDocument();
    fireEvent.change(input(), { target: { value: "capacity" } });
    expect(screen.queryByTestId("ward-global-search-result-view-capacity")).not.toBeInTheDocument();
    fireEvent.change(input(), { target: { value: units[0]!.name } });
    expect(screen.getByTestId(`ward-global-search-result-ward-${units[0]!.id}`)).toHaveAttribute(
      "href",
      `/bedchart/statistics/ward/${units[0]!.id}`,
    );
    fireEvent.mouseEnter(screen.getByTestId(`ward-global-search-result-ward-${units[0]!.id}`));
    const wardPreview = within(screen.getByTestId("ward-global-search-preview"));
    expect(wardPreview.getByTestId("ward-global-search-preview-open")).toHaveAttribute(
      "href",
      `/bedchart/statistics/ward/${units[0]!.id}`,
    );
    expect(wardPreview.queryByRole("link", { name: "Open board" })).not.toBeInTheDocument();
    fireEvent.change(input(), { target: { value: "emergency" } });
    const edRow = screen.getAllByTestId(/^ward-global-search-result-ed-/)[0]!;
    fireEvent.mouseEnter(edRow);
    expect(edRow.getAttribute("href")).toMatch(/^\/bedchart\/statistics\/ed\//);
    expect(screen.getByTestId("ward-global-search-preview-open")).toHaveAttribute("href", edRow.getAttribute("href"));
  });
  it("public search needs no operational hooks or record arrays and keeps records explicitly unavailable", () => {
    installMatchMediaStub(false);
    guard.forbidRecords = true;
    const navigate = vi.fn();
    render(
      <WardPublicSearch
        catalogue={catalogue}
        accessLifetime="synthetic-first-binding"
        canOpenHref={canOpenHref}
        onNavigate={navigate}
      />,
    );
    fireEvent.keyDown(window, { key: "/" });
    expect(input()).toHaveFocus();
    expect(screen.getByText("Individual records are unavailable for executive reporting.")).toBeInTheDocument();
    expect(screen.getByTestId("ward-global-search-result-view-statistics")).toBeInTheDocument();
    expect(screen.getByTestId("ward-global-search-result-view-settings")).toBeInTheDocument();
    fireEvent.change(input(), { target: { value: "capacity" } });
    expect(screen.queryByTestId("ward-global-search-result-view-capacity")).not.toBeInTheDocument();
    expect(screen.getByText("No permitted pages match this search.")).toBeInTheDocument();
    expect(screen.queryByText(/No matches found|Nobody on the Patients/)).not.toBeInTheDocument();
    fireEvent.change(input(), { target: { value: "stats" } });
    fireEvent.keyDown(input(), { key: "ArrowDown" });
    const confirm = vi.fn(() => false);
    (window as typeof window & { __wardFlowConfirmNavigation?: () => boolean }).__wardFlowConfirmNavigation = confirm;
    fireEvent.keyDown(input(), { key: "Enter" });
    expect(navigate).not.toHaveBeenCalled();
    expect(screen.getByTestId("ward-global-search-popup")).toBeInTheDocument();
    confirm.mockReturnValue(true);
    fireEvent.keyDown(input(), { key: "Enter" });
    expect(navigate).toHaveBeenCalledExactlyOnceWith("/bedchart/statistics");
    expect(screen.queryByTestId("ward-global-search-popup")).not.toBeInTheDocument();
    fireEvent.keyDown(window, { key: "k", ctrlKey: true });
    fireEvent.keyDown(input(), { key: "Escape" });
    expect(input()).toHaveValue("");
    expect(screen.queryByTestId("ward-global-search-popup")).not.toBeInTheDocument();
  });
  it("matches only permitted report ward, ED, team, site and service metadata and resets on access binding change", () => {
    installMatchMediaStub(false);
    guard.forbidRecords = true;
    const view = render(
      <WardPublicSearch catalogue={catalogue} accessLifetime="synthetic-first-binding" canOpenHref={canOpenHref} />,
    );
    fireEvent.focus(input());
    for (const [query, kind, key, href] of [
      ["ward", "ward", "SYN-WARD", "/bedchart/statistics/ward/SYN-WARD"],
      ["ed", "ed", "syn-north-ed", "/bedchart/statistics/ed/syn-north-ed"],
      ["team", "team", "syn-north-team", "/bedchart/statistics/community/syn-north-team"],
      ["site", "site", "SYN-NORTH", "/bedchart/statistics/service/North%20Metro"],
      ["service", "service", "North Metro", "/bedchart/statistics/service/North%20Metro"],
    ]) {
      fireEvent.change(input(), { target: { value: query } });
      expect(screen.getByTestId(`ward-global-search-result-${kind}-${key}`)).toHaveAttribute("href", href);
      expect(screen.queryByText(/Synthetic South/)).not.toBeInTheDocument();
    }
    view.rerender(
      <WardPublicSearch
        catalogue={{ ...catalogue, wards: [] }}
        accessLifetime="synthetic-next-binding"
        canOpenHref={canOpenHref}
      />,
    );
    expect(input()).toHaveValue("");
    expect(screen.queryByTestId("ward-global-search-popup")).not.toBeInTheDocument();
    fireEvent.change(input(), { target: { value: "ward" } });
    expect(screen.queryByTestId("ward-global-search-result-ward-SYN-WARD")).not.toBeInTheDocument();
  });
  it("filters phone typed pages and retains public wards through a permitted Statistics link", async () => {
    installMatchMediaStub(true);
    act(() => {
      setWardFeatureFlagOnDevice("role-access", true);
      setWardAccess({ role: "executive", scope: { kind: "statewide" } });
    });
    const menu = (query: string) => (
      <WardFlowProvider initialNow={100}>
        <WardShellPublicProvider value={{ places, placeLabel: "Statewide", now: 100 }}>
          <MenuSearchResults query={query} entries={[]} pageRow={() => null} onGo={() => {}} />
        </WardShellPublicProvider>
      </WardFlowProvider>
    );
    const view = render(menu("capacity"));
    await waitFor(() => expect(screen.queryByRole("region", { name: "Searching" })).not.toBeInTheDocument());
    // The Capacity page row itself; a Help "How do I" answer may also link there (Phase 2), and it
    // passes the same permission filter, so it is checked with the other rows below.
    expect(screen.queryAllByRole("link", { name: /^Capacity/ })).toHaveLength(
      Number(roleCanOpenHref("/bedchart/capacity")),
    );
    expect(
      screen.queryAllByRole("link", { name: /Capacity/ }).every((link) => roleCanOpenHref(link.getAttribute("href")!)),
    ).toBe(true);
    view.rerender(menu(units[0]!.name));
    await waitFor(() =>
      expect(
        screen
          .getAllByTestId("ward-phone-menu-result")
          .some((link) => link.getAttribute("href") === `/bedchart/statistics/ward/${units[0]!.id}`),
      ).toBe(true),
    );
    expect(
      screen.getAllByTestId("ward-phone-menu-result").every((link) => canOpenHref(link.getAttribute("href")!)),
    ).toBe(true);
  });
});

describe("role menu destination adaptation", () => {
  const ownWard = units[0]!.id;
  const ownStats = `/bedchart/statistics/ward/${ownWard}`;
  const scope = (children: ReactNode) => (
    <WardShellPublicProvider value={{ places, placeLabel: "Synthetic ward", now: 100 }}>
      {children}
    </WardShellPublicProvider>
  );
  const useWardDesk = () =>
    act(() => {
      setWardFeatureFlagOnDevice("role-access", true);
      setWardAccess({ role: "ward", scope: { kind: "ward", unitIds: [ownWard] } });
    });
  it("rewrites starting, keyword, Go to and remembered Statistics destinations", () => {
    installMatchMediaStub(false);
    useWardDesk();
    const navigate = vi.fn();
    // Force the start catalogue fallback: the usual ward choices are otherwise available.
    // Only the rewritten destination passes this caller gate, which catches filtering too early.
    render(
      scope(
        <WardGlobalSearch
          movements={[]}
          patients={[]}
          units={units}
          onNavigate={navigate}
          canOpenHref={(href) => href === ownStats}
        />,
      ),
    );
    fireEvent.focus(input());
    expect(screen.getByTestId("ward-global-search-result-view-statistics")).toHaveAttribute("href", ownStats);
    fireEvent.change(input(), { target: { value: "metrics" } });
    expect(screen.getByTestId("ward-global-search-result-view-statistics")).toHaveAttribute("href", ownStats);
    fireEvent.change(input(), { target: { value: "Statistics" } });
    expect(screen.getByTestId("ward-global-search-result-view-statistics")).toHaveAttribute("href", ownStats);
    // The keyword and exact-title query share one option identity; explicitly choose that row.
    fireEvent.keyDown(input(), { key: "ArrowDown" });
    fireEvent.keyDown(input(), { key: "Enter" });
    expect(navigate).toHaveBeenCalledWith(ownStats);
    fireEvent.focus(input());
    fireEvent.change(input(), { target: { value: "" } });
    const recent = screen.getAllByTestId("ward-global-search-result-view-statistics");
    expect(recent.length).toBeGreaterThan(1);
    expect(recent.every((link) => link.getAttribute("href") === ownStats)).toBe(true);
  });
  it("preserves phone keyword matches after Statistics has become an own-place link", async () => {
    installMatchMediaStub(true);
    useWardDesk();
    render(
      <WardFlowProvider initialNow={100}>
        {scope(
          <MenuSearchResults
            query="metrics"
            entries={[{ id: "statistics", label: "Statistics", href: ownStats, icon: WARD_NAV_ICONS.statistics }]}
            pageRow={(entry) => (
              <li key={entry.id}>
                <a href={entry.href}>{entry.label}</a>
              </li>
            )}
            onGo={() => {}}
          />,
        )}
      </WardFlowProvider>,
    );
    await waitFor(() => expect(screen.getByRole("region", { name: "Pages" })).toBeInTheDocument());
    expect(screen.getByRole("link", { name: "Statistics" })).toHaveAttribute("href", ownStats);
    expect(screen.queryByTestId("ward-phone-menu-result")).not.toBeInTheDocument();
  });
});

it("excludes Capacity for an officer in global search and phone menu search", async () => {
  installMatchMediaStub(false);
  act(() => {
    setWardFeatureFlagOnDevice("role-access", true);
    setWardAccess({ role: "officer", scope: { kind: "jobs" } });
  });
  const scope = (children: ReactNode) => (
    <WardShellPublicProvider value={{ places, placeLabel: "Jobs", now: 100 }}>{children}</WardShellPublicProvider>
  );
  const view = render(scope(<WardGlobalSearch movements={[]} patients={[]} units={units} />));
  fireEvent.focus(input());
  expect(screen.queryByTestId("ward-global-search-result-view-capacity")).not.toBeInTheDocument();
  fireEvent.change(input(), { target: { value: "capacity" } });
  expect(screen.queryByTestId("ward-global-search-result-view-capacity")).not.toBeInTheDocument();
  view.unmount();
  render(
    <WardFlowProvider initialNow={100}>
      {scope(<MenuSearchResults query="capacity" entries={[]} pageRow={() => null} onGo={() => {}} />)}
    </WardFlowProvider>,
  );
  await waitFor(() => expect(screen.queryByRole("region", { name: "Searching" })).not.toBeInTheDocument());
  expect(screen.queryByRole("link", { name: /^Capacity/ })).not.toBeInTheDocument();
});

it("offers a page only to a desk that may open it, under that desk's own name for it (R2-30-7)", () => {
  installMatchMediaStub(false);
  const seed = seedWardFlowState();
  const unitId = seed.units[0]!.id;
  const access: WardAccess = { role: "ward", scope: { kind: "ward", unitIds: [unitId] } };
  act(() => {
    setWardFeatureFlagOnDevice("role-access", true);
    setWardAccess(access);
  });
  render(
    <WardShellPublicProvider value={{ places, placeLabel: "Ward", now: 100 }}>
      <WardGlobalSearch
        movements={[]}
        patients={[]}
        units={units}
        canOpenHref={(href) => screenDecision(access, screenForPath(href), places).open}
      />
    </WardShellPublicProvider>,
  );
  const type = (value: string) => fireEvent.change(input(), { target: { value } });
  fireEvent.focus(input());
  type("Governance");
  expect(screen.queryByTestId("ward-global-search-result-view-governance")).not.toBeInTheDocument();
  type("Discharges");
  expect(screen.getByTestId("ward-global-search-result-view-discharges")).toHaveAttribute(
    "href",
    "/bedchart/discharges",
  );
  type("Find");
  expect(screen.getByTestId("ward-global-search-result-view-hub")).toHaveAttribute("href", "/bedchart/search");
  type("All wards");
  const own = screen.getByTestId("ward-global-search-result-view-wards");
  expect(own).toHaveAttribute("href", `/bedchart/ward/${unitId}`);
  expect(own).toHaveTextContent("My ward");
});

it("finds a person on the transport desk's own job list by the name shown there (R2-30-10)", () => {
  installMatchMediaStub(false);
  const seed = seedWardFlowState();
  const job = seed.movements.find(isOfficerJob)!;
  const jobPerson = resolveSubjectPatient(job, seed).patient!;
  const onJobs = new Set(seed.movements.filter(isOfficerJob).map((m) => resolveSubjectPatient(m, seed).patient?.id));
  const noJob = seed.patients.find((patient) => !onJobs.has(patient.id))!;
  const access: WardAccess = { role: "officer", scope: { kind: "jobs" } };
  act(() => {
    setWardFeatureFlagOnDevice("role-access", true);
    setWardAccess(access);
  });
  render(
    <WardShellPublicProvider value={{ places, placeLabel: "Jobs", now: 100 }}>
      <WardGlobalSearch
        movements={seed.movements}
        patients={seed.patients}
        referrals={seed.referrals}
        units={units}
        canOpenHref={(href) => screenDecision(access, screenForPath(href), places).open}
      />
    </WardShellPublicProvider>,
  );
  fireEvent.focus(input());
  fireEvent.change(input(), { target: { value: `${jobPerson.givenName} ${jobPerson.familyName}` } });
  const result = screen.getByTestId(`ward-global-search-result-movement-${job.id}`);
  expect(result).toHaveAttribute("href", `/bedchart/transport/officer?job=${job.id}`);
  expect(result).toHaveTextContent(jobPerson.familyName);
  expect(result.textContent).not.toContain(jobPerson.umrn);
  // Privacy: a record number, a date of birth, or either beside the name never points to the named job.
  const [year, month, day] = jobPerson.dateOfBirth.split("-");
  for (const value of [
    jobPerson.umrn,
    jobPerson.umrn.slice(0, -1),
    jobPerson.umrn.replace("UM", "UM "),
    jobPerson.dateOfBirth,
    `${day}/${month}/${year}`,
    `${noJob.givenName} ${noJob.familyName}`,
  ]) {
    fireEvent.change(input(), { target: { value } });
    expect(screen.queryByTestId(/^ward-global-search-result-(person|movement)-/u), value).not.toBeInTheDocument();
  }
  for (const value of [job.id, `${jobPerson.familyName}, ${jobPerson.givenName}`]) {
    fireEvent.change(input(), { target: { value } });
    expect(screen.getByTestId(`ward-global-search-result-movement-${job.id}`), value).toBeInTheDocument();
  }
});

it("finds the bed meeting TV page only while its switch is on (R2-30-7)", () => {
  installMatchMediaStub(false);
  const access: WardAccess = { role: "coordinator", scope: { kind: "statewide" } };
  act(() => {
    setWardFeatureFlagOnDevice("role-access", true);
    setWardFeatureFlagOnDevice("bed-meeting-tv", true);
    setWardAccess(access);
  });
  render(
    <WardShellPublicProvider value={{ places, placeLabel: "All", now: 100 }}>
      <WardGlobalSearch
        movements={[]}
        patients={[]}
        units={units}
        canOpenHref={(href) => screenDecision(access, screenForPath(href), places).open}
      />
    </WardShellPublicProvider>,
  );
  fireEvent.focus(input());
  fireEvent.change(input(), { target: { value: "bed meeting tv" } });
  expect(screen.getByTestId("ward-global-search-result-view-bed-meeting-tv")).toHaveAttribute(
    "href",
    "/bedchart/bed-meeting",
  );
  act(() => setWardFeatureFlagOnDevice("bed-meeting-tv", false));
  expect(screen.queryByTestId("ward-global-search-result-view-bed-meeting-tv")).not.toBeInTheDocument();
  act(() => setWardFeatureFlagOnDevice("bed-meeting-tv", null));
});
