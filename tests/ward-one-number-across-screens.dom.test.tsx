import { acceptedReferralsAwaitingPull } from "@/components/ward-management/referrals/accepted-awaiting-pull";
import { act, render, screen, within } from "@testing-library/react";
import type { ComponentProps } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ replace, ...props }: ComponentProps<"a"> & { replace?: boolean }) => {
    void replace;
    return <a {...props} />;
  },
}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/bedchart",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

import { BedMeetingTvScreen } from "@/components/ward-management/bed-meeting/bed-meeting-tv";
import { WardBoard } from "@/components/ward-management/board/ward-board";
import { BedMeetingSheetPrintCopy } from "@/components/ward-management/capacity/bed-meeting-sheet";
import { bedMeetingSheet } from "@/components/ward-management/capacity/bed-meeting-derivations";
import { edOpenSummaries, isUnderAForm } from "@/components/ward-management/ed/ed-home-derivations";
import { CoordinatorScreen } from "@/components/ward-management/coordinator/coordinator-screen";
import { resetWardAccessStoreForTests, setWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { setWardFeatureFlagOnDevice } from "@/components/ward-management/shell/ward-feature-flag-store";
import { StatisticsScreen } from "@/components/ward-management/statistics/statistics-screen";
import { endedInWardTransfer, type Admission } from "@/components/ward-management/ward-admissions";
import { dayOf, DEFAULT_DUE_SOON_THRESHOLDS } from "@/components/ward-management/ward-clock";
import { useWardFlow, WardFlowOverride, WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { openEdJourneys } from "@/components/ward-management/ward-shared-figures";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

/**
 * AUDIT 4 (issue #1567), the DOM twin of `ward-one-number-across-screens.test.ts`. Home and
 * Statistics compute some headline figures inside the component (Statistics' ready, discharged
 * today and open ED movements are inline in `StatisticsScreen`), so these are read off the rendered
 * page and compared with the printed bed meeting sheet built from the same seed.
 */
afterEach(() => {
  act(() => setWardFeatureFlagOnDevice("bed-meeting-tv", null));
  window.sessionStorage.clear();
});

const state = seedWardFlowState();
const sheet = bedMeetingSheet({
  ...state,
  now: NOW_ANCHOR,
  thresholds: DEFAULT_DUE_SOON_THRESHOLDS,
  service: null,
  nameOf: (movement) => movement.id,
  referrals: state.referrals,
  referralLimitMinutes: state.configuration.referralDecisionTargetMinutes,
});
const printedInUse = sheet.capacity.occupied + sheet.capacity.pulled;

/** The leading whole number in an element's text: "26 beds ready" reads 26. */
function leadingNumber(element: HTMLElement): number {
  const match = /(\d+)/u.exec(element.textContent ?? "");
  expect(match, element.textContent ?? "").not.toBeNull();
  return Number(match![1]);
}

/** N-21 (26 Dec 2026): Statistics says "left", moves to another ward included; the sheet says "discharged". */
const movedWardToday = (admissions: readonly Admission[]) =>
  admissions.filter(
    (stay) => stay.leftAt !== null && dayOf(stay.leftAt) === dayOf(NOW_ANCHOR) && endedInWardTransfer(stay),
  ).length;

describe("Home and Statistics print the same figures as the bed meeting sheet (Audit 4)", () => {
  it("non-zero on the seed, so agreement is never 0 = 0", () => {
    expect(sheet.capacity.ready).toBeGreaterThan(0);
    expect(sheet.discharges.dischargedToday).toBeGreaterThan(0);
    expect(printedInUse).toBeGreaterThan(0);
  });

  it("Home's hero: beds ready, open ED movements and the occupancy ring", () => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <CoordinatorScreen />
      </WardFlowProvider>,
    );
    expect(leadingNumber(screen.getByTestId("home-figure-beds")), "beds ready vs print").toBe(sheet.capacity.ready);
    expect(leadingNumber(screen.getByTestId("home-figure-ed")), "Open ED movements").toBe(
      openEdJourneys(
        state.movements,
        NOW_ANCHOR,
        acceptedReferralsAwaitingPull(state.referrals, state.units, state.movements),
      ).total,
    );
    const beds = state.units.reduce((sum, unit) => sum + unit.beds, 0);
    expect(leadingNumber(screen.getByTestId("home-figure-occupancy")), "occupancy vs print").toBe(
      Math.round((printedInUse / beds) * 100),
    );
  });

  it("Statistics' hero: beds ready now, in use, discharged today and open ED movements", () => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <StatisticsScreen />
      </WardFlowProvider>,
    );
    const page = screen.getByTestId("ward-statistics-screen");
    // Page tops (9 Nov 2026, PR #1581): the hero's figures are one "Network at a glance" row, each
    // a number then its words ("4 beds ready", "41 / 60 in use, 68%").
    const chips = within(page).getByRole("group", { name: "Network at a glance" });
    const figureOf = (words: RegExp) => within(chips).getByText(words).closest<HTMLElement>("[data-wf-hero-figure]")!;
    expect(leadingNumber(figureOf(/^beds? ready$/u)), "ready vs print").toBe(sheet.capacity.ready);
    expect(leadingNumber(figureOf(/^in use,/u)), "in use vs print").toBe(printedInUse);
    expect(
      leadingNumber(within(chips).getByTestId("ward-statistics-discharges-today-count")),
      "discharged today vs print",
    ).toBe(sheet.discharges.dischargedToday + movedWardToday(state.admissions));
    expect(leadingNumber(figureOf(/^Open ED movements$/u)), "Open ED movements").toBe(
      openEdJourneys(
        state.movements,
        NOW_ANCHOR,
        acceptedReferralsAwaitingPull(state.referrals, state.units, state.movements),
      ).total,
    );
  });
});

const auditEd = edOpenSummaries(state.movements, NOW_ANCHOR).find(({ open }) => open.some(isUnderAForm))!.ed;
const auditWardIds = new Set(["rph-adult-secure", "rph-older-adult", "scgh-older-adult"]);
const auditUnits = state.units.filter((unit) => auditWardIds.has(unit.id));
const auditAdmissions = state.admissions.filter((row) => auditWardIds.has(row.unitId));
const auditReleases = state.bedReleases.filter((row) => auditWardIds.has(row.unitId));
const auditLeave = state.leaveBeds.filter((row) => auditWardIds.has(row.unitId));
const auditScope = {
  units: auditUnits,
  admissions: auditAdmissions,
  bedReleases: auditReleases,
  leaveBeds: auditLeave,
};

function SharedFigureFixture() {
  const flow = useWardFlow();
  const auditSheet = bedMeetingSheet({
    ...state,
    ...auditScope,
    now: flow.now,
    thresholds: DEFAULT_DUE_SOON_THRESHOLDS,
    service: null,
    nameOf: (movement) => movement.id,
    referralLimitMinutes: state.configuration.referralDecisionTargetMinutes,
  });
  return (
    <WardFlowOverride value={{ ...flow, ...auditScope }}>
      <CoordinatorScreen />
      {auditUnits.map((unit) => (
        <section key={unit.id} data-testid={`audit-board-${unit.id}`}>
          <WardBoard unitId={unit.id} />
        </section>
      ))}
      <BedMeetingTvScreen />
      <BedMeetingTvScreen ed={auditEd.id} />
      <StatisticsScreen />
      <BedMeetingSheetPrintCopy sheet={auditSheet} now={flow.now} screenHidden="" />
    </WardFlowOverride>
  );
}

it("compares Home, ward boards, TV, Statistics and the print copy at one instant", () => {
  act(() => setWardFeatureFlagOnDevice("bed-meeting-tv", true));
  render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <SharedFigureFixture />
    </WardFlowProvider>,
  );

  const print = within(screen.getByTestId("bed-meeting-sheet-print-copy"));
  const capacity = within(print.getByTestId("bed-meeting-capacity"));
  const printed = (label: string) =>
    leadingNumber(capacity.getByText(label, { selector: "dt" }).nextElementSibling as HTMLElement);
  const statistics = within(screen.getByTestId("ward-statistics-screen"));
  const chips = within(statistics.getByRole("group", { name: "Network at a glance" }));
  const statistic = (label: RegExp) =>
    leadingNumber(chips.getByText(label).closest<HTMLElement>("[data-wf-hero-figure]")!);
  const boardReady = auditUnits.reduce(
    (total, unit) =>
      total + leadingNumber(within(screen.getByTestId(`audit-board-${unit.id}`)).getByTestId("ward-board-headline")),
    0,
  );
  const sumOfBoardCounts = (label: RegExp) =>
    screen.getAllByTestId("ward-board-band-stats").reduce((total, board) => {
      const figure = within(board).getByText(label).closest<HTMLElement>("[data-wf-hero-figure]")!;
      return total + leadingNumber(figure);
    }, 0);

  expect(printed("Beds ready now")).toBeGreaterThan(0);
  expect({
    home: leadingNumber(screen.getByTestId("home-figure-beds")),
    boards: boardReady,
    tv: leadingNumber(screen.getByTestId("bed-meeting-tv-ready")),
    statistics: statistic(/^beds? ready$/u),
  }).toEqual({
    home: printed("Beds ready now"),
    boards: printed("Beds ready now"),
    tv: printed("Beds ready now"),
    statistics: printed("Beds ready now"),
  });
  expect(sumOfBoardCounts(/^Occupied$/u), "occupied beds across the boards").toBe(printed("Occupied"));
  expect(sumOfBoardCounts(/^Pulled$/u), "pulled beds across the boards").toBe(printed("Pulled"));
  const inUse = printed("Occupied") + printed("Pulled");
  expect(statistic(/^in use,/u), "beds in use").toBe(inUse);
  const beds = auditUnits.reduce((total, unit) => total + unit.beds, 0);
  expect(leadingNumber(screen.getByTestId("home-figure-occupancy")), "occupancy").toBe(
    Math.round((inUse / beds) * 100),
  );
  expect(statistic(/^Open ED movements$/u)).toBe(leadingNumber(screen.getByTestId("home-figure-ed")));
  const waiting = print.getByTestId("bed-meeting-ed").textContent?.match(/(\d+) waiting ·/u);
  expect(waiting).not.toBeNull();
  expect(leadingNumber(screen.getByTestId("bed-meeting-tv-ed")), "waiting in ED").toBe(Number(waiting?.[1]));
  const homeEd = screen.getByTestId("ward-ed-" + auditEd.id);
  const edTv = within(screen.getByTestId("ed-tv-waiting"));
  const edPrintRow = within(print.getByTestId("bed-meeting-ed"))
    .getByText(auditEd.name.replace(/ Emergency Department$/u, " ED"))
    .closest("li")!;
  const printedEdWait = leadingNumber(edPrintRow.children[1] as HTMLElement);
  expect(printedEdWait).toBeGreaterThan(0);
  expect(Number(homeEd.getAttribute("data-waiting")), "department waiting on Home").toBe(printedEdWait);
  expect(leadingNumber(edTv.getAllByRole("definition")[0]), "department waiting on TV").toBe(printedEdWait);
  const homeForms = homeEd.getAttribute("aria-label")?.match(/\b(\d+) on forms?\b/u);
  const tvForms = leadingNumber(edTv.getByText(/^[0-9]+ under a form$/u));
  expect(tvForms).toBeGreaterThan(0);
  expect(Number(homeForms?.[1]), "department patients under a form").toBe(tvForms);
  const discharged = print.getByTestId("bed-meeting-discharges").textContent?.match(/(\d+) discharged\s+today/u);
  expect(discharged).not.toBeNull();
  expect(leadingNumber(chips.getByTestId("ward-statistics-discharges-today-count")), "discharged today").toBe(
    Number(discharged?.[1]) + movedWardToday(auditAdmissions),
  );
});

/**
 * Audit M6, no false "all clear": when the ward list a figure is built from comes back empty (a site
 * desk whose site has no wards in this workspace, or a source that returned nothing), the occupancy
 * share is unknown. Home already leaves its ring out; Statistics printed "0 / 0 in use, 0%".
 */
describe("a missing ward source reads as unknown, never 0% in use (audit M6)", () => {
  afterEach(() => {
    act(() => {
      setWardFeatureFlagOnDevice("role-access", null);
      resetWardAccessStoreForTests();
    });
  });

  it("Statistics' hero shows a dash, not 0%, when no ward was counted", () => {
    act(() => {
      setWardFeatureFlagOnDevice("role-access", true);
      setWardAccess({ role: "bed_manager", scope: { kind: "site", siteCode: "SYN-NO-WARDS" } });
    });
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <StatisticsScreen />
      </WardFlowProvider>,
    );
    const chips = within(screen.getByTestId("ward-statistics-screen")).getByRole("group", {
      name: "Network at a glance",
    });
    const inUse = within(chips)
      .getByText(/^in use,/u)
      .closest<HTMLElement>("[data-wf-hero-figure]")!;
    expect(inUse.textContent).toContain("—");
    expect(inUse.textContent).not.toMatch(/\d\s*%/u);
  });
});
