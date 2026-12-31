import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { WardFlowOverride, useWardFlow } from "@/components/ward-management/ward-flow-provider";
import { StatisticsCapacityChart } from "@/components/ward-management/statistics/statistics-capacity-chart";
import { allUnits } from "@/components/ward-management/ward-sites";
import type { Unit } from "@/components/ward-management/ward-model";
import type { Admission } from "@/components/ward-management/ward-admissions";

vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: ReactNode }) => <a href={href}>{children}</a>,
}));

function unit(id: string, siteCode: string, beds: number, empty: number, ready: number): Unit {
  const base = allUnits()[0];
  return {
    ...base,
    id,
    name: id,
    siteCode,
    beds,
    empty: { ...base.empty, value: empty },
    allocatable: { ...base.allocatable, value: ready },
  };
}
const units = [unit("Alpha", "RPH", 10, 4, 3), unit("Beta", "RPH", 10, 2, 1), unit("Gamma", "FSH", 5, 0, 0)];

function chart() {
  render(<StatisticsCapacityChart units={units} bedReleases={[]} />);
}

/** The Browse EDs segment reads the live movements, so the figures under test hold exactly the ones passed in. */
function OnlyMovements({ movements, children }: { movements: Movement[]; children: ReactNode }) {
  const value = useWardFlow();
  return <WardFlowOverride value={{ ...value, movements }}>{children}</WardFlowOverride>;
}

describe("current-capacity explorer", () => {
  it("aggregates hospitals, exposes ward-level evidence, and clears a selected bar", async () => {
    chart();
    const bar = screen.getByRole("button", {
      // CB-3: the row's visible context line sits between the name and the breakdown.
      name: /^Royal Perth Hospital: .+, 4 ready, 0 pulled, 2 closed, 14 occupied of 20 beds/,
    });
    fireEvent.click(bar);
    const details = within(await screen.findByTestId("capacity-details"));
    expect(details.getByRole("link", { name: /Alpha/ })).toHaveAttribute("href", "/bedchart/statistics/ward/Alpha");
    expect(details.getByRole("link", { name: /Beta/ })).toBeInTheDocument();
    fireEvent.click(bar);
    expect(screen.queryByTestId("capacity-details")).not.toBeInTheDocument();
  });

  it("uses the ruled boxes: a pulled patient is Pulled, not Occupied, and the empty unoffered bed is Closed", async () => {
    // A seeded pulled admission (`movementId: null`) sits inside the occupied count until
    // `bedStates` takes it out — see `ward-bed-states.ts`.
    const pulled = { id: "AD-PULLED-1", unitId: "Alpha", state: "pulled", movementId: null } as unknown as Admission;
    render(<StatisticsCapacityChart units={units} bedReleases={[]} admissions={[pulled]} />);
    const bar = screen.getByRole("button", {
      name: /Royal Perth Hospital: .+, 4 ready, 1 pulled, 2 closed, 13 occupied of 20 beds/,
    });
    fireEvent.click(bar);
    const details = within(await screen.findByTestId("capacity-details"));
    expect(details.getByText("Pulled")).toBeInTheDocument();
    expect(details.getByText("Closed")).toBeInTheDocument();
    // "Held" now means only a bed kept for a patient on leave; it never labels the empty unoffered box.
    expect(details.queryByText("Held")).not.toBeInTheDocument();
    const legend = within(screen.getByLabelText("Bed status legend"));
    for (const word of ["Ready", "Pulled", "Closed", "Occupied"]) expect(legend.getByText(word)).toBeInTheDocument();
    expect(legend.queryByText("Held")).not.toBeInTheDocument();
  });

  it("highlights a service and dims the rest by colour, never hiding a row (v10)", () => {
    chart();
    fireEvent.click(screen.getByRole("button", { name: /Royal Perth Hospital: .+, 4 ready/ }));
    // v6: the service filter is a segmented control ("South" for South Metro), and the summary
    // reads "ready of N beds" with the foot saying how many rows are shown.
    fireEvent.click(
      within(screen.getByRole("radiogroup", { name: "Health service filter" })).getByRole("radio", { name: "South" }),
    );
    // The other service's row stays, dimmed by colour; the summary counts the highlighted rows.
    expect(screen.getByRole("button", { name: /Royal Perth Hospital: .+, 4 ready/ })).toHaveAttribute(
      "data-dim",
      "true",
    );
    expect(screen.queryByTestId("capacity-details")).not.toBeInTheDocument();
    expect(screen.getByText(/ready of 5 (synthetic )?beds/)).toBeInTheDocument();
    expect(screen.getByTestId("ward-statistics-capacity-showing")).toHaveTextContent(
      "1 of 2 hospitals highlighted, all rows stay",
    );
    const fiona = screen.getByRole("button", {
      name: /Fiona Stanley Hospital: .+, 0 ready, 0 pulled, 0 closed, 5 occupied/,
    });
    expect(fiona).not.toHaveAttribute("data-dim");
  });

  it("switches to wards and lists every ward, with no typed search (D-91)", () => {
    chart();
    fireEvent.click(screen.getByRole("radio", { name: "Wards" }));
    expect(screen.queryByRole("searchbox")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Beta: .+, 1 ready, 0 pulled, 1 closed, 8 occupied of 10 beds/ }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Alpha: .+, 3 ready/ })).toBeInTheDocument();
    expect(screen.getByTestId("ward-statistics-capacity-showing")).toHaveTextContent("Showing 3 of 3 wards");
  });

  it("lists the first seven rows, then Show all and Show fewer", () => {
    const many = Array.from({ length: 9 }, (_, index) => unit(`Ward ${index + 1}`, "RPH", 10, 2, 1));
    render(<StatisticsCapacityChart units={many} bedReleases={[]} initialGroup="ward" />);
    const showing = screen.getByTestId("ward-statistics-capacity-showing");
    expect(showing).toHaveTextContent("Showing 7 of 9 wards");
    expect(screen.getAllByRole("button", { name: /^Ward \d: / })).toHaveLength(7);
    fireEvent.click(within(showing).getByRole("button", { name: "Show all 9" }));
    expect(screen.getAllByRole("button", { name: /^Ward \d: / })).toHaveLength(9);
    fireEvent.click(within(showing).getByRole("button", { name: "Show fewer" }));
    expect(screen.getAllByRole("button", { name: /^Ward \d: / })).toHaveLength(7);
  });

  it("draws no percentage axis ticks, like the other bar charts (B-53)", () => {
    chart();
    for (const tick of ["0%", "25%", "50%", "75%", "100%"]) expect(screen.queryByText(tick)).toBeNull();
  });

  it("normalises each bar to its own denominator in percentage mode", () => {
    chart();
    // v6 opens on the percentage scale; switch to beds first to see the shared denominator.
    fireEvent.click(screen.getByRole("radio", { name: "Beds" }));
    const smallBar = screen
      .getByRole("button", { name: /Fiona Stanley Hospital: .+, 0 ready/ })
      .querySelector('[style*="width"]');
    expect(smallBar).toHaveStyle({ width: "25%" });
    fireEvent.click(screen.getByRole("radio", { name: "%" }));
    expect(smallBar).toHaveStyle({ width: "100%" });
    // Fiona Stanley is 100% occupied, the only row at or over the 85% alert line.
    const overChip = screen.getByRole("button", { name: /at or over the alert line/i });
    expect(overChip).toHaveTextContent("1");
    // The chip highlights that row and dims the rest; every row stays.
    fireEvent.click(overChip);
    expect(overChip).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: /Fiona Stanley Hospital: .+, 0 ready/ })).not.toHaveAttribute("data-dim");
    expect(screen.getByRole("button", { name: /Royal Perth Hospital: .+, 4 ready/ })).toHaveAttribute(
      "data-dim",
      "true",
    );
  });

  it("hides the alert-line chip while no row is at or over the line (third visual review, 13 Dec 2026)", () => {
    render(<StatisticsCapacityChart units={units.slice(0, 2)} bedReleases={[]} />);
    expect(screen.queryByRole("button", { name: /at or over the alert line/i })).toBeNull();
  });

  it("can aggregate hospitals from a service ward view and reset to that view", () => {
    render(
      <StatisticsCapacityChart
        units={units.slice(0, 2)}
        bedReleases={[]}
        initialGroup="ward"
        scopeLabel="in this service"
      />,
    );
    expect(screen.queryByRole("button", { name: "Reset view" })).toBeNull();
    expect(screen.getByRole("button", { name: /Alpha: .+, 3 ready/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: "Hospitals" }));
    expect(screen.getByRole("button", { name: /Royal Perth Hospital: .+, 4 ready/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Reset view" }));
    expect(screen.getByRole("radio", { name: "Wards" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByText(/ready of 20 (synthetic )?beds/)).toBeInTheDocument();
    expect(screen.getByTestId("ward-statistics-capacity-showing")).toHaveTextContent(
      "Showing 2 of 2 wards in this service",
    );
  });

  it("moves keyboard focus between capacity rows and returns it when details close", async () => {
    chart();
    const perth = screen.getByRole("button", { name: /Royal Perth Hospital: .+, 4 ready/ });
    const fiona = screen.getByRole("button", { name: /Fiona Stanley Hospital: .+, 0 ready/ });
    perth.focus();
    fireEvent.keyDown(perth, { key: "ArrowDown" });
    expect(fiona).toHaveFocus();
    fireEvent.click(fiona);
    const close = await screen.findByRole("button", { name: "Close capacity details" });
    close.focus();
    fireEvent.keyDown(close, { key: "Escape" });
    expect(screen.queryByTestId("capacity-details")).toBeNull();
    expect(fiona).toHaveFocus();
  });

  it("resets every view control", () => {
    chart();
    fireEvent.click(screen.getByRole("radio", { name: "Beds" }));
    fireEvent.click(screen.getByRole("button", { name: "Reset view" }));
    // v6: every view control returns to its default, which is now the percentage scale.
    expect(screen.getByRole("radio", { name: "%" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("button", { name: /Royal Perth Hospital: .+, 4 ready/ })).toBeInTheDocument();
  });
});

// Verify operational readouts with asymmetric records, rather than accepting seeded coincidences.
import { StatisticsScreen } from "@/components/ward-management/statistics/statistics-screen";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { allEmergencyDepartments, NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { REFERRAL_DECLINE_REASONS, type Movement, type Referral } from "@/components/ward-management/ward-model";
import type { Instant } from "@/components/ward-management/ward-clock";

it("derives the network ED median from individual waits, including an even population", () => {
  const base = seedWardFlowState().movements[0];
  const ed = allEmergencyDepartments()[0];
  const movements: Movement[] = [120, 600].map((wait, index) => ({
    ...base,
    id: `WF-stat-wait-${index}`,
    originEdId: ed.id,
    openedAt: (NOW_ANCHOR - wait) as Instant,
    stage: "placement_requested",
  }));
  const { container } = render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <OnlyMovements movements={movements}>
        <StatisticsScreen movements={movements} />
      </OnlyMovements>
    </WardFlowProvider>,
  );
  // The ED table is the EDs segment of the one Browse card now (simplification 26 Nov 2026).
  fireEvent.click(within(container).getByRole("radio", { name: /^EDs/u }));
  for (const more of within(container).queryAllByRole("button", { name: /^Show all/u })) fireEvent.click(more);
  const table = [...container.querySelectorAll<HTMLTableElement>('[data-testid="ward-statistics-browse"] table')].find(
    (candidate) => [...candidate.tHead!.rows[0].cells].some((cell) => cell.textContent?.trim().startsWith("Median")),
  )!;
  const row = [...table.tBodies[0].rows].find((row) => row.textContent?.includes(ed.siteCode))!;
  const medianColumn = [...table.tHead!.rows[0].cells].findIndex((cell) =>
    cell.textContent?.trim().startsWith("Median"),
  );
  expect(medianColumn).toBeGreaterThan(-1);
  expect(row.cells[medianColumn].textContent).toBe("6 h");
  expect(table.tFoot!.rows[0].cells[medianColumn].textContent).toBe("6 h");
});

it("counts today's bed referrals once across parallel bed criteria, with recorded outcomes", () => {
  const base = seedWardFlowState().referrals[0];
  const ward = (state: "accepted" | "declined" | "queued", sex: "Female" | "Male", reason = true) => ({
    destination: {
      kind: "psychiatric_ward" as const,
      sex,
      secureBedNeeded: false,
      involuntaryBedNeeded: false,
      highAcuityNursingNeeded: false,
    },
    state,
    ...(state === "declined" && reason ? { declineReason: REFERRAL_DECLINE_REASONS[0] } : {}),
  });
  const referrals: Referral[] = [
    {
      ...base,
      id: "stat-accepted",
      raisedAt: NOW_ANCHOR,
      destinations: [ward("accepted", "Female"), ward("declined", "Male")],
    },
    {
      ...base,
      id: "stat-open",
      raisedAt: NOW_ANCHOR,
      destinations: [ward("queued", "Female"), ward("queued", "Male")],
    },
    { ...base, id: "stat-declined", raisedAt: NOW_ANCHOR, destinations: [ward("declined", "Female")] },
    { ...base, id: "stat-declined-no-reason", raisedAt: NOW_ANCHOR, destinations: [ward("declined", "Male", false)] },
    { ...base, id: "stat-old", raisedAt: (NOW_ANCHOR - 1440) as Instant, destinations: [ward("queued", "Female")] },
  ];
  const { container } = render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <StatisticsScreen referrals={referrals} />
    </WardFlowProvider>,
  );
  // The redesign's two by two (Q135) reads Accepted, Still open, Declined, Raised.
  const counts = [...container.querySelectorAll("#refBand li > p > b")].map((node) => node.textContent);
  expect(counts).toEqual(["1", "1", "1", "4"]);
});

it("exports a formula-like ward name neutralised", async () => {
  let exported: Blob | undefined;
  vi.stubGlobal("URL", {
    createObjectURL: vi.fn((blob: Blob) => ((exported = blob), "blob:x")),
    revokeObjectURL: vi.fn(),
  });
  const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  try {
    const risky = { ...unit("Alpha", "RPH", 10, 4, 3), name: "=cmd|x" };
    const { container } = render(<StatisticsCapacityChart units={[risky]} bedReleases={[]} initialGroup="ward" />);
    fireEvent.click(within(container).getByRole("button", { name: /chart csv/i }));
    const csv = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.readAsText(exported!);
    });
    expect(csv).toContain(`"'=cmd|x"`);
    expect(csv).not.toMatch(/^"=cmd/mu);
  } finally {
    click.mockRestore();
    vi.unstubAllGlobals();
  }
});

it("gives the network ED median to the minute, the same figure All EDs shows (design audit C16)", () => {
  const base = seedWardFlowState().movements[0];
  const ed = allEmergencyDepartments()[0];
  const movements: Movement[] = [60, 120].map((wait, index) => ({
    ...base,
    id: `WF-stat-median-${index}`,
    originEdId: ed.id,
    openedAt: (NOW_ANCHOR - wait) as Instant,
    stage: "placement_requested",
  }));
  const { container } = render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <OnlyMovements movements={movements}>
        <StatisticsScreen movements={movements} />
      </OnlyMovements>
    </WardFlowProvider>,
  );
  // The ED table is the EDs segment of the one Browse card now (simplification 26 Nov 2026).
  fireEvent.click(within(container).getByRole("radio", { name: /^EDs/u }));
  for (const more of within(container).queryAllByRole("button", { name: /^Show all/u })) fireEvent.click(more);
  const table = [...container.querySelectorAll<HTMLTableElement>('[data-testid="ward-statistics-browse"] table')].find(
    (candidate) => [...candidate.tHead!.rows[0].cells].some((cell) => cell.textContent?.trim().startsWith("Median")),
  )!;
  const row = [...table.tBodies[0].rows].find((row) => row.textContent?.includes(ed.siteCode))!;
  const medianColumn = [...table.tHead!.rows[0].cells].findIndex((cell) =>
    cell.textContent?.trim().startsWith("Median"),
  );
  // 60 and 120 minutes: the median is 1 h 30 min, not rounded to "2h".
  expect(row.cells[medianColumn].textContent).toBe("1 h 30 min");
});

it("says a scope with no beds is empty, with no Clear filters when no filter is on (design audit C18)", () => {
  render(<StatisticsCapacityChart units={[]} bedReleases={[]} />);
  expect(screen.getByText("No inpatient beds here.")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Clear filters" })).toBeNull();
  // The axis is not drawn over an empty chart: `hidden` alone loses to the module's display: grid.
  expect(screen.queryByText("Ready", { selector: "span" })).toBeNull();
});
