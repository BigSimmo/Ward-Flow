import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
  usePathname: () => "/bedchart",
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { HospitalCapacityMatrix } from "@/components/ward-management/statistics/hospital-capacity-matrix";
import { StatisticsCompareScreen } from "@/components/ward-management/statistics/statistics-compare-screen";
import { StatisticsWardScreen } from "@/components/ward-management/statistics/statistics-ward-screen";
import { StatisticsServiceScreen } from "@/components/ward-management/statistics/statistics-service-screen";
import { StatisticsCommunityScreen } from "@/components/ward-management/statistics/statistics-community-screen";
import { SettingsScreen } from "@/components/ward-management/settings/settings-screen";
import { OnCallScreen } from "@/components/ward-management/on-call/on-call-screen";
import { COMMUNITY_TEAM_PAGES } from "@/components/ward-management/community/community-derivations";
import { communityStatisticsHref } from "@/components/ward-management/shell/ward-facade";
import {
  WardFlowOverride,
  WardFlowProvider,
  useWardFlow,
  type WardFlowContextValue,
} from "@/components/ward-management/ward-flow-provider";
import { ToastProvider } from "@/components/wf";
import { seedWardFlowStateAt } from "@/components/ward-management/ward-flow-reducer";
import type { Admission } from "@/components/ward-management/ward-admissions";
import type { Unit } from "@/components/ward-management/ward-model";
import { allUnits, NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { DischargeBoard } from "@/components/ward-management/discharges/discharge-board";
import { selectDischargeRecords } from "@/components/ward-management/ward-discharge-records";
import { ReferralBoard } from "@/components/ward-management/referrals/referral-board";
import { ReferralMatchView } from "@/components/ward-management/referrals/referral-match";
import { referralCandidates } from "@/components/ward-management/ward-referrals";
import { LegalFormsScreen } from "@/components/ward-management/legal-forms/legal-forms-screen";

function Override({ children, value }: { children: ReactNode; value: Partial<WardFlowContextValue> }) {
  const flow = useWardFlow();
  return <WardFlowOverride value={{ ...flow, ...value }}>{children}</WardFlowOverride>;
}
function renderFlow(children: ReactNode, value: Partial<WardFlowContextValue> = {}) {
  return render(
    <ToastProvider>
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <Override value={value}>{children}</Override>
      </WardFlowProvider>
    </ToastProvider>,
  );
}
const baseUnit = allUnits()[0];
const seed = seedWardFlowStateAt(NOW_ANCHOR);
function admission(id: string, state: Admission["state"], arrivedAt: number | null): Admission {
  return {
    ...seed.admissions[0],
    id,
    unitId: baseUnit.id,
    state,
    arrivedAt,
    expectedDischargeAt: null,
    dischargeDateSetAt: null,
    dischargeDateSetBy: null,
    blockReason: null,
  };
}

beforeEach(() => {
  push.mockClear();
  localStorage.clear();
});

describe("PR15 recorded facts and unavailable data", () => {
  it("never advertises intake for held-only or zero-bed wards and retains capacity arithmetic", () => {
    const units: Unit[] = [
      {
        ...baseUnit,
        id: "held",
        name: "Held-only ward with a longer recorded name",
        beds: 13,
        empty: { ...baseUnit.empty, value: 3 },
        allocatable: { ...baseUnit.allocatable, value: 0 },
      },
      {
        ...baseUnit,
        id: "zero",
        name: "Zero-bed ward",
        beds: 0,
        empty: { ...baseUnit.empty, value: 0 },
        allocatable: { ...baseUnit.allocatable, value: 0 },
      },
      {
        ...baseUnit,
        id: "ready",
        name: "Available ward",
        beds: 10,
        empty: { ...baseUnit.empty, value: 4 },
        allocatable: { ...baseUnit.allocatable, value: 2 },
      },
    ];
    render(<HospitalCapacityMatrix units={units} bedReleases={[]} />);
    const held = screen.getByText(units[0].name).closest("tr")!;
    // v6 "Beds by ward" status wording: None ready, Near limit, Has ready.
    expect(within(held).getByText("None ready")).toBeTruthy();
    expect(
      within(held)
        .getAllByRole("cell")
        .map((cell) => cell.textContent),
    ).toContain("3");
    expect(within(screen.getByText("Zero-bed ward").closest("tr")!).getByText("None ready")).toBeTruthy();
    expect(within(screen.getByText("Available ward").closest("tr")!).getByText("Has ready")).toBeTruthy();
    expect(screen.queryByText("Open Intake")).toBeNull();
  });

  it("keeps bed and movement counts separate without assuming compatible placement", () => {
    const available = {
      ...baseUnit,
      cohort: "Adult" as const,
      empty: { ...baseUnit.empty, value: 4 },
      allocatable: { ...baseUnit.allocatable, value: 4 },
    };
    const movement = {
      ...seed.movements[0],
      cohort: "Youth" as const,
      stage: "moving" as const,
      acceptedUnitId: baseUnit.id,
      closure: undefined,
    };
    const { container } = renderFlow(
      <StatisticsCompareScreen units={[available]} emergencyDepartments={[]} admissions={[]} />,
      { movements: [movement] },
    );
    // Presentation contract: operational bed and waiting panels stay visible; the retired
    // explanatory "separate counts" prose does not return.
    expect(container.textContent).not.toMatch(/Ready beds and people waiting are separate counts/);
    expect(container.textContent).not.toMatch(/This page does not match which bed suits which person/);
    expect(container.textContent).not.toMatch(/net bed buffer|Net Capacity|Demand Ratio|ED Patients/);
    // r10: "Still open" is now a figure of the page hero ("still open, N urgent"), which the shell hosts,
    // so it is no longer in this screen's own markup; the page keeps one count only (no old caption).
    expect(container.textContent).not.toMatch(/Still open · /);
    // the "N beds" figure now lives in the page hero, which a bare screen render does not host.
  });

  it("renders actual admission states and minute-based stays without inventing beds", () => {
    const records = [
      admission("AD-WAIT", "waitlisted", null),
      admission("AD-PULL", "pulled", null),
      admission("AD-HOUR", "occupied", NOW_ANCHOR - 60),
      admission("AD-DAYS", "occupied", NOW_ANCHOR - 2880),
      admission("AD-GONE", "departed", NOW_ANCHOR - 60),
    ];
    const { container } = renderFlow(
      <StatisticsWardScreen unitId={baseUnit.id} units={[baseUnit]} admissions={records} />,
    );
    // r10 (26 Nov 2026 mock-up): the roster folds under "More figures".
    fireEvent.click(screen.getByTestId("ward-statistics-more-figures-toggle"));
    const roster = screen
      .getByText("Recorded admission roster; numbered bed assignments are not recorded")
      .closest("table")!;
    const row = (id: string) => within(roster).getByText(new RegExp(id)).closest("tr")!;
    expect(within(row("AD-WAIT")).getByText("On waiting list")).toBeTruthy();
    expect(within(row("AD-PULL")).getByText("Pulled")).toBeTruthy();
    expect(within(row("AD-WAIT")).getByText("Not arrived")).toBeTruthy();
    expect(within(row("AD-HOUR")).getByText("0d")).toBeTruthy();
    expect(within(row("AD-DAYS")).getByText("2d")).toBeTruthy();
    expect(within(roster).queryByText(/AD-GONE/)).toBeNull();
    expect(roster.textContent).not.toMatch(/Bed \d+|Out of Service/);
    expect(within(roster).queryByRole("button")).toBeNull();
    fireEvent.change(screen.getByRole("searchbox", { name: "Filter recorded admission roster" }), {
      target: { value: "AD-PULL" },
    });
    expect(within(roster).queryByText(/AD-WAIT/)).toBeNull();
    expect(within(roster).getByText(/AD-PULL/)).toBeTruthy();
    expect(container.textContent).toContain("No discharge date set");
  });

  it("explicitly reports an empty admission roster", () => {
    renderFlow(<StatisticsWardScreen unitId={baseUnit.id} units={[baseUnit]} admissions={[]} />);
    expect(screen.getByText("No current admissions recorded")).toBeTruthy();
  });

  it("retains the service history disclosure without generating demonstration trends", () => {
    renderFlow(<StatisticsServiceScreen serviceId="North Metro" />);
    // Presentation contract: absent history stays absent — no empty history panel and no drawn series.
    expect(screen.queryByTestId("ward-statistics-service-flow")).toBeNull();
    expect(screen.queryByRole("region", { name: "Sent and taken in, over the last 30 days" })).toBeNull();
    expect(screen.queryByTestId("ward-statistics-service-sent-chart")).toBeNull();
    expect(screen.queryByTestId("ward-statistics-service-taken-in-chart")).toBeNull();
    expect(screen.queryByText("Demonstration data")).toBeNull();
  });

  it("changes community team using the internal router", () => {
    renderFlow(<StatisticsCommunityScreen teamId={COMMUNITY_TEAM_PAGES[0].id} />);
    const next = COMMUNITY_TEAM_PAGES[1].id;
    // G-01 (D-375): the hero's Change team menu gave way to the Statistics scope picker; the hero
    // keeps its stepper, an internal link to the next team's page.
    const step = screen.getByRole("link", { name: new RegExp(`^Next .*: ${COMMUNITY_TEAM_PAGES[1].name}$`) });
    expect(step).toHaveAttribute("href", communityStatisticsHref(next));
  });

  it("names the synthetic directory without asserting live network coverage", () => {
    renderFlow(<OnCallScreen />);
    const hud = screen.getByTestId("ward-on-call-hud-island");
    // v6 hero (approved mockup, October 2026): counts only; live cover is stated as not verified
    // in the role panel beside the table.
    // Page tops (Josh, 9 Nov 2026): the heading names the page; the answering count is a figure.
    expect(within(hud).getByRole("heading", { level: 1, name: /^On-call: Who to call now$/u })).toBeTruthy();
    // D-218 (Josh, 14 Nov 2026): the "Not verified" badge is gone; the synthetic line stays.
    expect(within(screen.getByTestId("ward-on-call-role-panel")).queryByText("Not verified")).toBeNull();
    expect(hud.textContent).not.toMatch(/networks active|On Standby|EDs active/);
  });
});

function EventControls() {
  const { dispatch, configuration } = useWardFlow();
  return (
    <>
      <button
        onClick={() =>
          dispatch({ type: "SET_CONFIGURATION", role: "coordinator", now: NOW_ANCHOR, payload: configuration })
        }
      >
        Accepted event
      </button>
      <button
        onClick={() => dispatch({ type: "SET_CONFIGURATION", role: "coordinator", now: NOW_ANCHOR, payload: {} })}
      >
        Rejected event
      </button>
      <button onClick={() => dispatch({ type: "RESET_SCENARIO", role: "demo", now: NOW_ANCHOR })}>Reset session</button>
    </>
  );
}
it("counts accepted and rejected session events rather than rejections alone", () => {
  renderFlow(
    <>
      <SettingsScreen />
      <EventControls />
    </>,
  );
  // Settings by login (31 Oct 2026): the count is in Demo tools' card meta, "N movements held · N events this session".
  const count = () =>
    /(\d+) events? this session/u.exec(screen.getByTestId("ward-settings-storage-telemetry").textContent ?? "")?.[1];
  expect(count()).toBe("0");
  fireEvent.click(screen.getByRole("button", { name: "Accepted event" }));
  expect(count()).toBe("1");
  fireEvent.click(screen.getByRole("button", { name: "Rejected event" }));
  expect(count()).toBe("2");
  fireEvent.click(screen.getByRole("button", { name: "Reset session" }));
  expect(count()).toBe("1");
});

describe("PR15 discharge and referral provenance", () => {
  it("does not infer clinical completion or carrier booking from an expected discharge date", () => {
    const read = selectDischargeRecords(seed, { role: "coordinator" });
    if (read.status !== "allowed" || read.value.length === 0) throw new Error("No seeded discharge record");
    const record = {
      ...read.value[0],
      expectedDischargeAt: NOW_ANCHOR + 60,
      dischargeDateSetAt: NOW_ANCHOR,
      dischargeDateSetBy: "Ward manager" as const,
      dischargeConfirmedAt: null,
      dischargeConfirmedBy: null,
      leftAt: null,
      blockReason: null,
    };
    // Discharges redesign (3 Nov 2026): Recorded (which replaced History) lists only departures from
    // the last 7 days, so a record that has only an expected date is reached from its own bed
    // release on Now, through the release panel's "Discharge record" button.
    const release = {
      ...seed.bedReleases[0],
      admissionId: record.admissionId,
      unitId: record.unitId,
      state: "expected" as const,
      blocker: null,
      expectedAt: NOW_ANCHOR + 60,
    };
    renderFlow(<DischargeBoard />, {
      bedReleases: [release],
      readDischargeRecords: () => ({ status: "allowed", value: [record] }),
      readDischargeRecord: () => ({ status: "allowed", value: record }),
    });
    const worklist = screen.getByRole("region", { name: "Discharge worklist" });
    fireEvent.click(
      within(worklist)
        .getAllByRole("row")
        .flatMap((row) => within(row).queryAllByRole("button"))[0],
    );
    // Audit three #1 (r10): the button is "Discharge summary", a name that cannot be read as "Record discharge".
    fireEvent.click(screen.getByRole("button", { name: "Discharge summary" }));
    // Drawer review (6 Nov 2026): the tabs sit in the drawer, above its scroll region.
    const detail = screen.getByTestId("ward-discharge-detail");
    expect(detail.textContent).toContain("Milestones");
    expect(detail.textContent).toContain("Expected discharge date");
    expect(detail.textContent).toContain("Discharge confirmation");
    expect(detail.textContent).toContain("No discharge blocker recorded");
    expect(detail.textContent).not.toMatch(
      /Medical Summary Signed|TTO Dispensed|Clinical Pharmacist|Dr\. C\. Vance|Carrier Booked|Dispatch ready|Environmental Services Turnover/,
    );
    expect(within(detail).queryByRole("tab", { name: "Transport" })).toBeNull();
    expect(detail.textContent).not.toMatch(/TRN-2026|St John|Route Planned|Community Discharge/);
    expect(detail.textContent).toContain("Not recorded");
  });

  it("uses the release stage rather than required report timestamps as completed clinical milestones", () => {
    const release = {
      ...seed.bedReleases[0],
      state: "expected" as const,
      blocker: null,
      expectedAt: NOW_ANCHOR + 60,
      confirmedAt: NOW_ANCHOR,
      preparing: true,
      preparationNote: null,
    };
    renderFlow(<DischargeBoard />, {
      bedReleases: [release],
      readDischargeRecords: () => ({ status: "allowed", value: [] }),
    });
    const worklist = screen.getByRole("region", { name: "Discharge worklist" });
    fireEvent.click(
      within(worklist)
        .getAllByRole("row")
        .flatMap((row) => within(row).queryAllByRole("button"))[0],
    );
    const detail = screen.getByRole("region", { name: "Selected discharge details" });
    expect(detail.textContent).toContain("Release stage recorded");
    expect(detail.textContent).toContain("expected");
    // The bed preparation row: its label, then its words.
    expect(detail.textContent).toContain("Bed preparationIn progress, reason not recorded");
    expect(detail.textContent).not.toMatch(
      /Clinical summary document signed|Pack ready|Bed released|Medical Summary Signed|Standard Egress|Standby/,
    );
  });

  it("shows failed capacity gates and prevents unsupported turnaround and clinical override actions", () => {
    const pair = seed.referrals.flatMap((referral) => {
      const ward = referral.destinations.find((destination) => destination.destination.kind === "psychiatric_ward");
      if (!ward || ward.destination.kind !== "psychiatric_ward" || ward.state !== "queued") return [];
      return referralCandidates(referral, ward.destination, seed.units, NOW_ANCHOR)
        .filter((candidate) => candidate.verdict.eligible)
        .map((candidate) => ({ referral, unit: candidate.unit }));
    })[0];
    expect(pair, "The synthetic network must include an eligible ward candidate").toBeDefined();
    // A stale observation changes only the capacity-freshness gate. Clearing allocatable
    // capacity would also fail the security gate, which belongs in the exclusion tier.
    const unresolvedCapacity = {
      ...pair.unit,
      empty: { ...pair.unit.empty, confirmedAt: NOW_ANCHOR - 10000 },
      allocatable: { ...pair.unit.allocatable, confirmedAt: NOW_ANCHOR - 10000 },
    };
    const excluded = {
      ...unresolvedCapacity,
      id: "test-excluded-cohort",
      cohort: pair.unit.cohort === "Youth" ? ("Adult" as const) : ("Youth" as const),
    };
    const dispatch = vi.fn();
    render(
      <ReferralMatchView
        referral={pair.referral}
        units={[unresolvedCapacity, excluded]}
        now={NOW_ANCHOR}
        dispatch={dispatch}
        rejections={[]}
      />,
    );
    // D-77: the one decision list names the capacity gap on the ward's own row. H8 (D-210 (Josh, 14
    // Nov 2026)): an old count alone is its own state, no longer "no bed now".
    const row = screen.getByTestId(`ward-referral-match-phone-cand-${unresolvedCapacity.id}`);
    expect(row).toHaveAttribute("data-kind", "stale");
    expect(row).toHaveTextContent("Count not current");
    expect(document.body.textContent).not.toMatch(
      /Planned discharge today|Sanitisation buffer|NUM Bed Coordination|Units Full|Staffed Ensuite|Ext 4192/,
    );
    fireEvent.click(row);
    const turnaround = screen.getByRole("button", { name: "Flag turnaround priority" });
    expect(turnaround).toHaveAttribute("aria-disabled", "true");
    expect(turnaround).toHaveAccessibleDescription(/unavailable/);
    fireEvent.click(turnaround);
    // Clinical override sits behind the one button, and still needs a recorded reason before it accepts.
    const override = screen.getByTestId("ward-referral-match-phone-accept");
    expect(override).toHaveTextContent(`Clinical override for ${unresolvedCapacity.name}`);
    fireEvent.click(override);
    const criteria = screen.getByTestId(`ward-referral-match-criteria-${unresolvedCapacity.id}`);
    expect(criteria.textContent).toContain("Capacity freshness");
    const anyway = screen.getByTestId(`ward-referral-match-override-accept-${unresolvedCapacity.id}`);
    expect(anyway).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(anyway);
    expect(dispatch).not.toHaveBeenCalled();
  });

  it("keeps absent referring practitioner and service contact details explicit", () => {
    // The seeded referrals now carry authored contact details, so drop the intake to model a referral
    // that records none: the card must say so rather than show a stale or invented number.
    const { intake: _authoredIntake, ...referral } = seed.referrals.find((item) =>
      item.destinations.some((destination) => destination.state === "queued"),
    )!;
    void _authoredIntake;
    renderFlow(<ReferralBoard />, { referrals: [referral] });
    fireEvent.click(screen.getByTestId(`ward-referral-board-select-${referral.id}`));
    // Referrals redesign (Josh, 31 Oct 2026): the Patient tab's Referrer block names the gap in words,
    // and "Why referred" carries the time the referral was raised.
    fireEvent.click(screen.getByRole("tab", { name: "Patient" }));
    const detail = screen.getByTestId("ward-referral-detail");
    expect(detail.textContent).toMatch(/ReferrerNot recorded/);
    expect(detail.textContent).toContain("Direct contact not recorded");
    expect(detail.textContent).toContain("Why referred");
    expect(detail.textContent).not.toMatch(/Dr\. M\. Lawson|9956 2200|Electronic Triage Receipt/);
  });

  it("labels entered form due times without asserting a verified statutory limit", () => {
    const movement = seed.movements.find((item) => item.legalForm?.dueAt !== undefined && !item.closure)!;
    expect(movement).toBeDefined();
    renderFlow(<LegalFormsScreen />, {
      movements: [{ ...movement, legalForm: { ...movement.legalForm!, dueAt: NOW_ANCHOR - 1 } }],
    });
    // D-77 change 5: the Board now rail is gone; the passed form says so in its own row.
    const hud = screen.getByTestId("ward-legal-hud-island");
    const row = document.querySelector(`[data-record-key="${movement.id}"]`) as HTMLElement;
    // Clinical sitting 26 Dec 2026, Q10: one instruction for a passed end time on every page.
    expect(within(row).getByText("Recorded end time passed. Check the paper form.")).toBeInTheDocument();
    // Page tops (9 Nov 2026): the top's first figure counts the open movements on a form.
    expect(hud.textContent).toContain("on a form");
    expect(hud.textContent).not.toContain("statutory deadline");
  });
});
