import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { StrictMode, useEffect, useLayoutEffect, useState, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
const route = vi.hoisted(() => ({ pathname: "/bedchart/statistics/weekly" }));
vi.mock("next/navigation", () => ({
  usePathname: () => route.pathname,
  useRouter: () => ({ push: vi.fn() }),
}));

import {
  downtimePack,
  forgetDowntimePack,
  lastDowntimePack,
  rememberDowntimePack,
  type DowntimePack,
} from "@/components/ward-management/reports/downtime-pack";
import { BEDS_NOT_IN_VIEW, DowntimePackScreen } from "@/components/ward-management/reports/downtime-pack-screen";
import { DowntimePackBoundary, useDowntimePackOwner } from "@/components/ward-management/reports/downtime-pack-context";
import { useTakeDowntimePack } from "@/components/ward-management/reports/use-take-downtime-pack";
import { PatientChronologyScreen } from "@/components/ward-management/reports/patient-chronology-screen";
import { WeeklyReportScreen } from "@/components/ward-management/reports/weekly-report-screen";
import { ToastProvider } from "@/components/wf";
import { WardToolsSheet } from "@/components/ward-management/tools/ward-tools-sheet";
import { bedStates } from "@/components/ward-management/ward-bed-states";
import { useWardFlow, WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { WardSharedAccess, type WardSharedConnection } from "@/components/ward-management/ward-shared-access";
import { WardAccessScope } from "@/components/ward-management/shell/ward-access";
import { setWardAccess, resetWardAccessStoreForTests } from "@/components/ward-management/shell/ward-access-store";
import { setWardFeatureFlagOnDevice } from "@/components/ward-management/shell/ward-feature-flag-store";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { perthMidnight } from "@/components/ward-management/ward-clock";

/** The week picker is the kit menu (owner polish, 3 Nov 2026): items run from -1 (this week so far) to 7. */
function chooseWeek(offset: number) {
  fireEvent.click(screen.getByTestId("ward-weekly-week"));
  fireEvent.click(screen.getAllByRole("menuitemradio")[offset + 1]!);
}

// The ward layout wraps every route in the shared wf ToastProvider; the screens rely on it.
function InitialPack({ pack, generation = null }: { pack: DowntimePack; generation?: number | null }) {
  const owner = useDowntimePackOwner();
  useLayoutEffect(() => rememberDowntimePack(pack, generation, owner), [pack, generation, owner]);
  return null;
}

const inProvider = (node: ReactNode, remembered?: { pack: DowntimePack; generation?: number }) =>
  render(
    <ToastProvider>
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        {remembered && <InitialPack {...remembered} />}
        {node}
      </WardFlowProvider>
    </ToastProvider>,
  );

afterEach(() => {
  cleanup();
  forgetDowntimePack();
  resetWardAccessStoreForTests();
  setWardFeatureFlagOnDevice("role-access", null);
  route.pathname = "/bedchart/statistics/weekly";
});

const OLD_PACK: DowntimePack = {
  generatedAt: -1,
  wards: [],
  totals: {
    beds: 0,
    ready: 0,
    pulled: 0,
    closed: 0,
    occupied: 0,
    beingMadeReady: 0,
    pendingPreparation: 0,
    onLeave: 0,
  },
  edQueue: [],
  pendingMoves: [],
  legalForms: [],
  leftEd: 0,
};

describe("read-only report screens", () => {
  it("invalidates through the real shared session boundary on account, membership and sign-out changes", () => {
    const state = seedWardFlowState();
    const base: WardSharedConnection = {
      enabled: true,
      signedIn: true,
      status: "ready",
      error: null,
      receivedAt: 0,
      actorId: "ACCOUNT-A",
      workingAs: "MEMBERSHIP-A",
      access: { role: "coordinator", scope: { kind: "statewide" } },
      snapshot: {
        dataMode: "prototype",
        revision: 1,
        now: NOW_ANCHOR,
        accessContext: "a".repeat(64),
        payload: { version: 1, state, dayZero: "2026-10-18T00:00:00Z", startedAt: "2026-10-18T10:00:00Z" },
      },
      dispatch: vi.fn(),
      signIn: vi.fn(),
      signOut: vi.fn(),
      retry: vi.fn(),
      pushApi: { pushKey: vi.fn(), pushStatus: vi.fn(), pushSubscribe: vi.fn(), pushUnsubscribe: vi.fn() },
    };
    let update!: (patch: Partial<WardSharedConnection>) => void;
    function Harness() {
      const [connection, setConnection] = useState(base);
      useLayoutEffect(() => {
        update = (patch) => setConnection((old) => ({ ...old, ...patch }));
      }, []);
      return (
        <WardSharedAccess connection={connection}>
          <DowntimePackScreen />
        </WardSharedAccess>
      );
    }
    inProvider(<Harness />);
    const first = lastDowntimePack();
    expect(first).not.toBeNull();
    act(() => update({ actorId: "ACCOUNT-B" }));
    const second = lastDowntimePack();
    expect(second).not.toBe(first);
    expect(second).not.toBeNull();
    act(() => update({ workingAs: "MEMBERSHIP-B" }));
    const third = lastDowntimePack();
    expect(third).not.toBe(second);
    expect(third).not.toBeNull();
    act(() => update({ signedIn: false, snapshot: null }));
    expect(lastDowntimePack()).toBeNull();
    expect(screen.queryByTestId("ward-downtime-print")).toBeNull();
    act(() => update({ signedIn: true, snapshot: base.snapshot }));
    expect(lastDowntimePack()).not.toBe(third);
    expect(lastDowntimePack()).not.toBeNull();
  });

  it("retakes from the real narrowed desk and clears print rows from outside its scope", () => {
    setWardFeatureFlagOnDevice("role-access", true);
    setWardAccess({ role: "coordinator", scope: { kind: "statewide" } });
    const state = seedWardFlowState();
    const siteCode = state.units[0].siteCode;
    inProvider(
      <WardAccessScope>
        <DowntimePackScreen />
      </WardAccessScope>,
    );
    const first = lastDowntimePack()!;
    act(() => setWardAccess({ role: "bed_manager", scope: { kind: "site", siteCode } }));
    const narrowed = lastDowntimePack()!;
    expect(narrowed).not.toBe(first);
    expect(narrowed.edQueue.length).toBeLessThan(first.edQueue.length);
    expect(screen.queryAllByTestId("ward-downtime-ed")).toHaveLength(1);
    expect(screen.getByTestId("ward-downtime-ed").textContent).not.toContain(
      first.edQueue.find((line) => !narrowed.edQueue.some((kept) => kept.movementId === line.movementId))!.person,
    );
  });

  it("takes a usable pack when strict effects remount the access boundary", () => {
    inProvider(
      <StrictMode>
        <DowntimePackBoundary identity="strict">
          <DowntimePackScreen />
        </DowntimePackBoundary>
      </StrictMode>,
    );
    expect(lastDowntimePack()).not.toBeNull();
    expect(screen.queryByText("Taking snapshot")).toBeNull();
  });
  it("preserves a frozen pack across navigation but replaces it after an offscreen access transition", () => {
    let change!: (identity: string) => void;
    let navigate!: (visible: boolean) => void;
    function Harness() {
      const [identity, setIdentity] = useState("account-A:statewide");
      const [visible, setVisible] = useState(true);
      useLayoutEffect(() => {
        change = setIdentity;
        navigate = setVisible;
      }, []);
      return <DowntimePackBoundary identity={identity}>{visible ? <DowntimePackScreen /> : null}</DowntimePackBoundary>;
    }
    inProvider(<Harness />);
    const first = lastDowntimePack();
    expect(first).not.toBeNull();
    act(() => navigate(false));
    act(() => navigate(true));
    expect(lastDowntimePack()).toBe(first);
    act(() => navigate(false));
    act(() => change("account-A:service"));
    expect(lastDowntimePack()).toBeNull();
    act(() => change("account-A:statewide"));
    act(() => navigate(true));
    expect(lastDowntimePack()).not.toBe(first);
    expect(lastDowntimePack()).not.toBeNull();
  });

  it("drops snapshot timers from the previous access context before print", () => {
    vi.useFakeTimers();
    const print = vi.spyOn(window, "print").mockImplementation(() => {});
    let change!: (identity: string) => void;
    function Harness() {
      const [identity, setIdentity] = useState("account-A");
      useLayoutEffect(() => {
        change = setIdentity;
      }, []);
      return (
        <DowntimePackBoundary identity={identity}>
          <DowntimePackScreen />
        </DowntimePackBoundary>
      );
    }
    try {
      inProvider(<Harness />);
      fireEvent.click(screen.getByTestId("ward-downtime-refresh"));
      act(() => change("account-B"));
      const current = lastDowntimePack();
      act(() => vi.advanceTimersByTime(500));
      expect(lastDowntimePack()).toBe(current);
      expect(screen.queryByText("Taking snapshot")).toBeNull();
      fireEvent.click(screen.getByTestId("ward-downtime-print"));
      expect(print).toHaveBeenCalledTimes(1);
    } finally {
      print.mockRestore();
      vi.useRealTimers();
    }
  });

  it("closes a phone patient detail sheet when access changes", () => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn((query: string) => ({
        matches: query === "(max-width: 46.4375rem)",
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );
    let change!: (identity: string) => void;
    function Harness() {
      const [identity, setIdentity] = useState("scope-A");
      useLayoutEffect(() => {
        change = setIdentity;
      }, []);
      return (
        <DowntimePackBoundary identity={identity}>
          <DowntimePackScreen />
        </DowntimePackBoundary>
      );
    }
    try {
      inProvider(<Harness />);
      fireEvent.click(screen.getByRole("radio", { name: /^ED/u }));
      const person = lastDowntimePack()!.edQueue[0].person;
      const row = screen.getAllByRole("button").find((button) => button.textContent?.includes(person))!;
      expect(row).toBeDefined();
      fireEvent.click(row);
      expect(screen.getByRole("dialog", { name: person })).toBeTruthy();
      act(() => change("scope-B"));
      expect(screen.queryByRole("dialog")).toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("opens a chronology for the patient named in the link, labelled synthetic", () => {
    inProvider(<PatientChronologyScreen initialPatientId="PT-013" />);
    const page = screen.getByTestId("ward-patient-chronology");
    expect(within(page).getAllByText(/Synthetic demo data/u).length).toBeGreaterThan(0);
    const table = screen.getByTestId("ward-chronology-table");
    expect(within(table).getAllByRole("row").length).toBeGreaterThan(1);
    // Audit two #15: Copy rows, Export CSV and Print sit in the one Share menu.
    fireEvent.click(screen.getByTestId("ward-chronology-share"));
    expect(screen.getByTestId("ward-chronology-csv")).toBeTruthy();
    expect(screen.getByTestId("ward-chronology-print")).toBeTruthy();
  });

  it("confirms Copy row in the shared wf toast, and says so when the copy fails", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    try {
      inProvider(<PatientChronologyScreen initialPatientId="PT-013" />);
      const table = screen.getByTestId("ward-chronology-table");
      fireEvent.click(within(table).getAllByRole("button", { expanded: false })[0]);
      fireEvent.click(screen.getByRole("button", { name: "Copy row" }));
      await act(async () => undefined);
      expect(writeText).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId("toast-region")).toHaveTextContent("Row copied");

      writeText.mockRejectedValueOnce(new Error("blocked"));
      fireEvent.click(screen.getByRole("button", { name: "Copy row" }));
      await act(async () => undefined);
      expect(screen.getByTestId("toast-region")).toHaveTextContent("Could not copy the row");
    } finally {
      Reflect.deleteProperty(navigator, "clipboard");
    }
  });

  it("on a phone keeps record kind one tap away, in a sheet", () => {
    route.pathname = "/bedchart/reports/chronology";
    vi.stubGlobal(
      "matchMedia",
      vi.fn((query: string) => ({
        matches: query === "(max-width: 46.4375rem)",
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );
    try {
      inProvider(<PatientChronologyScreen initialPatientId="PT-013" />);
      // Ops-19: the hero repeats no count the source tabs already carry.
      expect(screen.queryByText("From records")).toBeNull();
      // The role view ("View as" Ward manager) left the page in r10; the real desk role still narrows the sources.
      const filters = screen.getByTestId("ward-chronology-phone-filters");
      expect(filters).toHaveTextContent("Record kind: Every record kind");
      fireEvent.click(within(filters).getByRole("button"));
      const sheet = screen.getByRole("dialog", { name: "Record kind" });
      expect(within(sheet).getByRole("list", { name: "Record kind" })).toBeTruthy();
      expect(within(sheet).queryByRole("radiogroup", { name: "View as" })).toBeNull();
      const kinds = within(within(sheet).getByRole("list", { name: "Record kind" })).getAllByRole("listitem");
      expect(kinds.length).toBeGreaterThan(1);
      expect(kinds[0]).toHaveTextContent("Every record kind");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  // Renders every synthetic patient's chronology in turn; slower CI runners need the headroom.
  // Simplification 26 Nov 2026: the A to Z start list went; the start page is a search plus a count, so
  // each patient is opened by searching their UMRN (the order of the options is still Family, Given).
  it("opens each patient by search as Family, Given, and groups each board day once (ops-24, ops-18)", () => {
    route.pathname = "/bedchart/reports/chronology";
    inProvider(<PatientChronologyScreen />);
    expect(screen.queryAllByTestId("ward-chronology-start-patient")).toHaveLength(0);
    expect(screen.getByTestId("ward-chronology-start-count")).toHaveTextContent(
      /^\d+ patients have records on the board$/u,
    );
    const umrns = seedWardFlowState()
      .patients.map((patient) => patient.umrn)
      .filter((umrn) => umrn !== "");
    let opened = 0;
    let headings = 0;
    for (const umrn of umrns) {
      const search = screen.getByTestId("ward-chronology-patient");
      fireEvent.focus(search);
      fireEvent.change(search, { target: { value: umrn } });
      const option = Array.from(document.querySelectorAll('[role="option"]')).find((item) =>
        item.textContent?.includes(umrn),
      );
      // A person with no record of their own is not offered, as the start count says.
      if (!option) continue;
      expect(option.textContent).toMatch(/^[^,]+, [^,]+/u);
      fireEvent.mouseDown(option);
      opened += 1;
      // A plain selector, not *ByRole: role queries over every patient's table took minutes in CI.
      const days = Array.from(document.querySelectorAll('[scope="rowgroup"]')).map(
        (cell) => cell.firstElementChild?.firstChild?.textContent ?? "",
      );
      expect(new Set(days).size, `${umrn}: ${days.join(" | ")}`).toBe(days.length);
      headings += days.length;
    }
    expect(opened).toBeGreaterThan(5);
    expect(headings).toBeGreaterThan(opened);
  }, 90_000);

  it("asks for a patient before showing any chronology", () => {
    inProvider(<PatientChronologyScreen />);
    expect(screen.queryByTestId("ward-chronology-table")).toBeNull();
    expect(screen.queryByTestId("ward-chronology-csv")).toBeNull();
    expect(screen.getByText("What a chronology holds")).toBeTruthy();
    const umrn = seedWardFlowState().patients.find((patient) => patient.id === "PT-013")!.umrn;
    const search = screen.getByTestId("ward-chronology-patient");
    fireEvent.focus(search);
    fireEvent.change(search, { target: { value: umrn } });
    fireEvent.mouseDown(
      Array.from(document.querySelectorAll('[role="option"]')).find((item) => item.textContent?.includes(umrn))!,
    );
    expect(screen.getByTestId("ward-chronology-table")).toBeTruthy();
  });

  it("draws each step's share of the summed typical times under Where the time goes (V4-12)", () => {
    inProvider(<WeeklyReportScreen />);
    const rows = screen.getByTestId("ward-pilot-steps").querySelectorAll("li");
    const share = screen.queryByTestId("ward-pilot-step-share");
    if (share) {
      expect(share.querySelector('[role="img"]')?.getAttribute("aria-label")).toMatch(
        /^Share of the summed typical step times: /u,
      );
      // R2-2-01: the longest step's share is said only when at least 4 of the 5 steps have times.
      const timed = [...rows].filter((row) => row.querySelector(":scope > b")?.textContent !== "—").length;
      if (timed >= 4) {
        expect(share).toHaveTextContent(/^\d+% of the summed typical step times is /u);
        expect(screen.queryByTestId("ward-pilot-longest-note")).toBeNull();
      } else {
        expect(share).not.toHaveTextContent(/%/u);
        expect(screen.getByTestId("ward-pilot-longest-note")).toHaveTextContent(
          new RegExp(`^Longest step not shown: ${timed} of 5 steps ha(ve times|s a time)`, "u"),
        );
      }
    } else {
      expect(rows.length).toBeLessThan(2);
    }
  });

  it("opens the weekly report on this week so far, with a Weekly tab current", () => {
    inProvider(<WeeklyReportScreen />);
    expect(screen.getByTestId("ward-weekly-range").textContent).toMatch(/^Week: This week so far/u);
    const nav = within(screen.getByRole("navigation", { name: "BedChart statistics sections" }));
    expect(nav.getByRole("link", { name: "Weekly" })).toHaveAttribute("aria-current", "page");
    chooseWeek(0);
    expect(screen.getByTestId("ward-weekly-range").textContent).toMatch(/^Week: Last full week/u);
  });

  it("names the week in the title, leaving the typical time to Pilot measures (F50)", () => {
    inProvider(<WeeklyReportScreen />);
    const heading = screen.getByRole("heading", { level: 1 });
    expect(heading).toHaveTextContent(/This week so far|^Weekly operations$/u);
    expect(heading).not.toHaveTextContent(/from referral to arrival/u);
  });

  it("offers this week so far when the last full week has no arrival to state (Q198)", () => {
    inProvider(<WeeklyReportScreen />);
    const soFar = screen.queryByTestId("ward-weekly-so-far");
    if (screen.getByRole("heading", { level: 1 }).textContent === "Weekly operations") {
      expect(soFar).not.toBeNull();
      fireEvent.click(soFar!);
      expect(screen.getByTestId("ward-weekly-range").textContent).toMatch(/^Week: This week so far/u);
      expect(screen.queryByTestId("ward-weekly-so-far")).toBeNull();
    } else {
      expect(soFar).toBeNull();
    }
  });

  it("takes a stamped downtime snapshot and keeps it in tab memory", () => {
    inProvider(<DowntimePackScreen />);
    expect(screen.getByTestId("ward-downtime-generated").textContent).toMatch(/^Taken .* · next pack 11:00 am$/u);
    expect(screen.getByTestId("ward-downtime-beds")).toBeTruthy();
    expect(lastDowntimePack()?.generatedAt).toBe(NOW_ANCHOR);
  });

  it("keeps recorded observations in both printable tables", () => {
    route.pathname = "/bedchart/reports/downtime";
    const world = seedWardFlowState();
    const pack = downtimePack({ ...world, bedUnits: world.units, now: NOW_ANCHOR, identify: () => "Synthetic person" });
    inProvider(<DowntimePackScreen />, { pack });
    for (const [testId, lines] of [
      ["ward-downtime-ed", pack.edQueue],
      ["ward-downtime-moves", pack.pendingMoves],
    ] as const) {
      const table = within(screen.getByTestId(testId));
      expect(table.getByRole("columnheader", { name: "Recorded observations" })).toBeTruthy();
      const rows = table.getAllByRole("row").slice(1);
      expect(rows).toHaveLength(lines.length);
      for (const [index, line] of lines.entries()) {
        // N-06: a person accepted with no bed pulled may have other cells that also read "Not recorded".
        expect(within(rows[index]).getAllByRole("cell", { name: line.observation }).length).toBeGreaterThan(0);
      }
    }
  });

  it("names the pack year and zone, including the year on rows from an earlier year", () => {
    route.pathname = "/bedchart/reports/downtime";
    const pack: DowntimePack = {
      ...OLD_PACK,
      generatedAt: NOW_ANCHOR,
      legalForms: [
        {
          movementId: "WF-SYNTHETIC",
          person: "Synthetic person",
          form: "Recorded form",
          legalStatus: "Voluntary",
          madeAt: -4 * 24 * 60,
          receivedAt: null,
          typedExpiryAt: null,
        },
      ],
    };
    render(
      <ToastProvider>
        <WardFlowProvider initialNow={NOW_ANCHOR} initialDayZero={perthMidnight(2026, 0, 2).getTime()}>
          <InitialPack pack={pack} />
          <DowntimePackScreen />
        </WardFlowProvider>
      </ToastProvider>,
    );
    expect(screen.getByTestId("ward-downtime-print-provenance").textContent).toMatch(/2026.*demo time/u);
    const previousYear = within(screen.getByTestId("ward-downtime-legal"))
      .getAllByRole("cell")
      .find((cell) => cell.textContent?.includes("2025"));
    expect(previousYear?.textContent).toContain("demo time");
  });

  it("keeps the offline warning and last sync in the complete print provenance", () => {
    route.pathname = "/bedchart/reports/downtime";
    const pack: DowntimePack = {
      ...OLD_PACK,
      generatedAt: NOW_ANCHOR,
      offline: { lastSyncAt: NOW_ANCHOR - 30 },
    };
    inProvider(<DowntimePackScreen />, { pack });
    expect(screen.getByTestId("ward-downtime-print-provenance").textContent).toMatch(
      /Taken offline .* demo time · last updated .* demo time/u,
    );
  });

  it("includes recorded observations in phone ED and pending-move detail sheets", () => {
    route.pathname = "/bedchart/reports/downtime";
    vi.stubGlobal(
      "matchMedia",
      vi.fn((query: string) => ({
        matches: query === "(max-width: 46.4375rem)",
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );
    const world = seedWardFlowState();
    const pack = downtimePack({ ...world, bedUnits: world.units, now: NOW_ANCHOR, identify: () => "Synthetic person" });
    try {
      inProvider(<DowntimePackScreen />, { pack });
      for (const [label, observation] of [
        [/^ED/u, pack.edQueue[0].observation],
        [/^Moves/u, pack.pendingMoves[0].observation],
      ] as const) {
        fireEvent.click(screen.getByRole("radio", { name: label }));
        fireEvent.click(screen.getAllByRole("button", { name: /Synthetic person/u })[0]);
        const sheet = within(screen.getByRole("dialog", { name: "Synthetic person" }));
        expect(sheet.getByText("Recorded observations")).toBeTruthy();
        const row = sheet.getByText("Recorded observations").parentElement!;
        expect(within(row).getByText(observation)).toBeTruthy();
        fireEvent.click(sheet.getByRole("button", { name: "Close" }));
      }
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("on a phone prints all four full tables, whichever section is open", () => {
    route.pathname = "/bedchart/reports/downtime";
    vi.stubGlobal(
      "matchMedia",
      vi.fn((query: string) => ({
        matches: query === "(max-width: 46.4375rem)",
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );
    try {
      inProvider(<DowntimePackScreen />);
      // Ops-20: the counts sit once, in the section control, never repeated as hero figures.
      expect(screen.queryByText("Waiting in ED")).toBeNull();
      expect(screen.getByRole("radiogroup", { name: "Downtime pack section" })).toBeTruthy();
      const printPack = within(screen.getByTestId("ward-downtime-print-pack"));
      const pack = lastDowntimePack();
      expect(pack).not.toBeNull();
      expect(printPack.getByTestId("ward-downtime-beds")).toBeTruthy();
      // F-08: the printout carries the synthetic notice, so paper is never read as real records.
      expect(printPack.getByTestId("ward-downtime-print-notice").textContent).toMatch(/invented records/u);
      const ed = printPack.getByTestId("ward-downtime-ed");
      expect(within(ed).getAllByRole("row")).toHaveLength(pack!.edQueue.length + 1);
      expect(within(ed).getByRole("columnheader", { name: "Legal status" })).toBeTruthy();
      expect(within(ed).getByRole("columnheader", { name: "Recorded observations" })).toBeTruthy();
      expect(
        within(printPack.getByTestId("ward-downtime-moves")).getByRole("columnheader", {
          name: "Recorded observations",
        }),
      ).toBeTruthy();
      expect(within(printPack.getByTestId("ward-downtime-moves")).getAllByRole("row")).toHaveLength(
        pack!.pendingMoves.length + 1,
      );
      expect(within(printPack.getByTestId("ward-downtime-legal")).getAllByRole("row")).toHaveLength(
        pack!.legalForms.length + 1,
      );
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("reads the coordinator audit only on a coordinator route, and says so elsewhere", () => {
    route.pathname = "/bedchart/reports/chronology";
    const { unmount } = inProvider(<PatientChronologyScreen initialPatientId="PT-013" />);
    expect(screen.queryByTestId("ward-chronology-audit-withheld")).toBeNull();
    unmount();

    route.pathname = "/bedchart/ward/some-ward";
    inProvider(<PatientChronologyScreen initialPatientId="PT-013" />);
    expect(screen.getByTestId("ward-chronology-audit-withheld").textContent).toBe(
      "Coordinator audit not shown for this role",
    );
    expect(screen.getByText("Records and session log")).toBeTruthy();
  });

  it("takes a fresh pack when the remembered one is forgotten while the screen stays open", () => {
    inProvider(<DowntimePackScreen />);
    const first = lastDowntimePack();
    expect(first).not.toBeNull();
    act(() => forgetDowntimePack());
    expect(lastDowntimePack()).not.toBeNull();
    expect(lastDowntimePack()).not.toBe(first);
    expect(screen.queryByText("Taking snapshot")).toBeNull();
  });

  it("prints no bed figures for a desk that sees no ward, only the line saying so (R-FIGS-8)", () => {
    inProvider(<DowntimePackScreen />, { pack: OLD_PACK });
    expect(screen.getByTestId("ward-downtime-no-beds").textContent).toBe(BEDS_NOT_IN_VIEW);
    expect(screen.queryByTestId("ward-downtime-beds")).toBeNull();
    expect(screen.queryByText("beds ready")).toBeNull();
    expect(screen.getByText("in the ED queue")).toBeTruthy();
  });

  it("keeps a pack from this world, but not one from another world generation", () => {
    const { unmount } = inProvider(<DowntimePackScreen />, { pack: OLD_PACK });
    expect(lastDowntimePack()).toBe(OLD_PACK);
    unmount();

    inProvider(<DowntimePackScreen />, { pack: OLD_PACK, generation: -1 });
    expect(lastDowntimePack()).not.toBe(OLD_PACK);
  });

  it("takes a fresh pack from the restored day after a changed saved session is restored", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 8, 23, 10, 0));
    window.sessionStorage.clear();
    let world!: ReturnType<typeof useWardFlow>;
    function Probe() {
      const value = useWardFlow();
      useEffect(() => {
        world = value;
      }, [value]);
      return null;
    }
    try {
      const first = render(
        <WardFlowProvider>
          <Probe />
        </WardFlowProvider>,
      );
      const unit = world.units.find((candidate) => candidate.empty.value < candidate.beds)!;
      const seedReady = bedStates(unit, world.admissions, world.bedReleases, world.leaveBeds, []).ready;
      act(() =>
        world.dispatch({
          type: "CONFIRM_CAPACITY",
          role: "ward",
          now: world.now,
          unitId: unit.id,
          actingUnitId: unit.id,
          expectedRevision: unit.allocatable.revision ?? 0,
          value: unit.empty.value + 1,
        }),
      );
      first.unmount();
      forgetDowntimePack();

      // Reload: the screen first takes a pack from the seed, then the changed day is restored.
      render(
        <WardFlowProvider>
          <Probe />
          <DowntimePackScreen />
        </WardFlowProvider>,
      );
      expect(screen.queryByText("Taking snapshot")).toBeNull();
      const restoredUnit = world.units.find((candidate) => candidate.id === unit.id)!;
      const live = bedStates(restoredUnit, world.admissions, world.bedReleases, world.leaveBeds, []);
      expect(live.ready).not.toBe(seedReady);
      expect(lastDowntimePack()?.wards.find((ward) => ward.unitId === unit.id)?.counts).toEqual(live);
    } finally {
      cleanup();
      window.sessionStorage.clear();
      vi.useRealTimers();
    }
  });

  it("states how many ready beds are still being made ready", () => {
    const remembered: DowntimePack = {
      ...OLD_PACK,
      wards: [
        {
          unitId: "U1",
          name: "Sample ward",
          service: "Sample service",
          beds: 4,
          counts: { ready: 2, pulled: 0, closed: 0, occupied: 2, beingMadeReady: 1, onLeave: 0 },
          pendingPreparation: 1,
          countedAt: 600,
        },
      ],
    };
    inProvider(<DowntimePackScreen />, { pack: remembered });
    const table = within(screen.getByTestId("ward-downtime-beds"));
    const head = table.getAllByRole("columnheader").map((cell) => cell.textContent);
    expect(head).toEqual(
      expect.arrayContaining(["Ready", "Being made ready", "Occupied", "On leave", "Pulled", "Closed"]),
    );
    expect(head).not.toContain("Held");
    const row = table.getByRole("row", { name: /Sample ward/u });
    const cells = within(row)
      .getAllByRole("cell")
      .map((cell) => cell.textContent);
    // Beds, ready, being made ready, ... (the ward is the row header; the Service column was dropped
    // because it repeated the group head, device audit 11 Oct 2026).
    expect(cells.slice(0, 3)).toEqual(["4", "2", "1"]);
  });

  it("names each person absent without leave under the bed table (D-115)", () => {
    const remembered: DowntimePack = {
      ...OLD_PACK,
      wards: [
        {
          unitId: "U1",
          name: "Sample ward",
          service: "Sample service",
          beds: 4,
          counts: { ready: 1, pulled: 0, closed: 0, occupied: 3, beingMadeReady: 0, onLeave: 1 },
          pendingPreparation: 0,
          countedAt: 600,
          absentWithoutLeave: [{ admissionId: "A1", person: "Synthetic person", since: OLD_PACK.generatedAt }],
        },
      ],
    };
    inProvider(<DowntimePackScreen />, { pack: remembered });
    const lines = screen.getByTestId("ward-downtime-awol");
    expect(lines.textContent).toMatch(/^ ?Absent without leave, Sample ward: Synthetic person, since /u);
  });

  it("shows no absence line when nobody is absent", () => {
    // PR #1583 seeds one demo patient absent without leave for the Leave page, so this uses a
    // remembered pack with no absences instead of the live demo.
    const remembered: DowntimePack = {
      ...OLD_PACK,
      wards: [
        {
          unitId: "U1",
          name: "Sample ward",
          service: "Sample service",
          beds: 4,
          counts: { ready: 1, pulled: 0, closed: 0, occupied: 3, beingMadeReady: 0, onLeave: 1 },
          pendingPreparation: 0,
          countedAt: 600,
        },
      ],
    };
    inProvider(<DowntimePackScreen />, { pack: remembered });
    expect(screen.queryByTestId("ward-downtime-awol")).toBeNull();
  });

  it("groups beds by service with subtotals that add up to the hero's ready count", () => {
    inProvider(<DowntimePackScreen />);
    const pack = lastDowntimePack()!;
    const subtotals = screen.getAllByTestId("ward-downtime-subtotal");
    expect(subtotals.length).toBe(new Set(pack.wards.map((ward) => ward.service)).size);
    const readySum = subtotals.reduce((sum, row) => sum + Number(within(row).getAllByRole("cell")[1].textContent), 0);
    expect(readySum).toBe(pack.totals.ready);
    expect(screen.getByTestId("ward-downtime-total-ready").textContent).toBe(String(pack.totals.ready));
    // Page-top redesign (Josh, 9 Nov 2026): the frozen time is the page title.
    expect(screen.getByTestId("ward-downtime-frozen").textContent).toMatch(/^Frozen at \d{1,2}:\d{2} [ap]m$/u);
  });

  it("shows a delta twin on each hero figure after a new snapshot", () => {
    vi.useFakeTimers();
    try {
      inProvider(<DowntimePackScreen />);
      expect(screen.queryByText(/since the last pack/u)).toBeNull();
      fireEvent.click(screen.getByTestId("ward-downtime-refresh"));
      expect(screen.getByTestId("ward-downtime-refresh").textContent).toContain("Taking snapshot");
      act(() => {
        vi.advanceTimersByTime(1000);
      });
      expect(screen.getAllByText(/since the last pack/u)).toHaveLength(4);
    } finally {
      vi.useRealTimers();
    }
  });

  it("drops the delta twins when the hourly schedule replaces the pack New snapshot took", () => {
    vi.useFakeTimers();
    let retake!: () => void;
    function ScheduledRetake() {
      const take = useTakeDowntimePack();
      useLayoutEffect(() => {
        retake = take;
      }, [take]);
      return null;
    }
    try {
      inProvider(
        <>
          <ScheduledRetake />
          <DowntimePackScreen />
        </>,
      );
      fireEvent.click(screen.getByTestId("ward-downtime-refresh"));
      act(() => {
        vi.advanceTimersByTime(1000);
      });
      expect(screen.getAllByText(/since the last pack/u)).toHaveLength(4);
      act(() => retake());
      expect(screen.queryByText(/since the last pack/u)).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("filters the chronology by source and keeps the count line equal to the rows shown", () => {
    route.pathname = "/bedchart/reports/chronology";
    inProvider(<PatientChronologyScreen initialPatientId="PT-013" />);
    const bodyRows = () =>
      within(screen.getByTestId("ward-chronology-table"))
        .getAllByRole("row")
        .filter((row) => within(row).queryAllByRole("button").length > 0);
    const all = bodyRows().length;
    fireEvent.click(screen.getByRole("radio", { name: "Records" }));
    const records = bodyRows().length;
    expect(records).toBeLessThanOrEqual(all);
    expect(screen.getByTestId("ward-chronology-count").textContent).toBe(`${records} of ${all} shown`);
  });

  // The "View as" Ward manager switch left the page in r10; the route's real desk role does the narrowing.
  it("opens a clicked event in the side panel, and a ward desk is not shown the audit trail", () => {
    route.pathname = "/bedchart/reports/chronology";
    inProvider(<PatientChronologyScreen initialPatientId="PT-013" />);
    const table = within(screen.getByTestId("ward-chronology-table"));
    fireEvent.click(table.getAllByRole("button")[0]);
    expect(screen.getByRole("button", { name: "Copy row" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Next" })).toBeTruthy();
    expect(screen.getByRole("radio", { name: "Audit" })).toBeTruthy();
    cleanup();
    route.pathname = "/bedchart/ward/rph-adult-secure/reports/chronology";
    inProvider(<PatientChronologyScreen initialPatientId="PT-013" />);
    expect(screen.queryByRole("radio", { name: "Audit" })).toBeNull();
  });

  it("offers Clear filters when nothing matches", () => {
    route.pathname = "/bedchart/reports/chronology";
    inProvider(<PatientChronologyScreen initialPatientId="PT-013" />);
    fireEvent.change(screen.getByRole("searchbox", { name: "Find in events" }), {
      target: { value: "zzzz no such words" },
    });
    expect(screen.queryByTestId("ward-chronology-table")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(screen.getByTestId("ward-chronology-table")).toBeTruthy();
  });

  it("is reachable from the Tools sheet's Print and share group", () => {
    inProvider(
      <WardToolsSheet isPhone={false} roleLabel="Bed coordinator" onNavigate={() => {}} onNewReferral={() => {}} />,
    );
    // UX review (D-270): with no search the sheet opens on Most used; this reads the full groups.
    fireEvent.click(screen.getByRole("button", { name: /^Show all \d+ tools$/u }));
    expect(screen.getByRole("link", { name: /Downtime pack/u })).toHaveAttribute("href", "/bedchart/reports/downtime");
    expect(screen.getByRole("link", { name: /Patient chronology/u })).toHaveAttribute(
      "href",
      "/bedchart/reports/chronology",
    );
  });
});
