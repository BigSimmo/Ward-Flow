import { assertStatisticsPresentation } from "./helpers/statistics-presentation";
// tests/ward-statistics-ed-wait-chart.dom.test.tsx
//
// THE ED SCREEN'S WAIT-TIME CENTREPIECE — BUILT 2026-09-06, PROVEN HERE FOR THE FIRST TIME.
//
// `StatisticsEdScreen` computed no wait duration at all before this task: the page showed only
// "on the list" / "marked urgent" / "no ward yet", none of which touch `Movement.openedAt`. This
// file proves the new figures — elapsed wait per movement, the 24h/48h threshold counts, the
// longest wait named, and the "no free bed" vs "not suitable" decline split — against a fixture
// with known instants, rather than trusting whatever the shared seed happens to contain today.
//
// ⚠️ **A DOM TEXTCONTENT TRAP LIVES ON THIS SCREEN MORE THAN MOST.** `document.body.textContent`
// (or any unscoped container's `.textContent`) joins adjacent element text with NO separator, so
// "…North Metro2Ready to admit3Vacant…" is what a naive read actually sees, and a regex like
// `/\b2\b/` can match the wrong digit pair across an element boundary. This page is mostly numbers,
// so every assertion below reads ONE testid's own `.textContent` and never the page as a whole.
//
// ⚠️ **`splitDuration` NEVER SPELLS OUT "minutes", AND SWITCHES TO DAYS AT 24 HOURS.** A wait of
// 1500 minutes (25 hours) renders "1 d 1 h", not "25 h 00 min" — this file computes its expected strings
// the same way `splitDuration` itself would (days once `totalMinutes >= 1440`, hours+minutes
// below that), so a regression that prints raw minutes (the exact defect this estate has already
// shipped and fixed once, on a sibling screen) fails a real assertion rather than a guess.
import { render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { StatisticsEdScreen } from "@/components/ward-management/statistics/statistics-ed-screen";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import type { Movement } from "@/components/ward-management/ward-model";
import { allEmergencyDepartments, NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { GENERAL_OBSERVATION } from "../src/components/ward-management/ward-observation";

const DEPARTMENTS = allEmergencyDepartments();
const DEPARTMENT = DEPARTMENTS[0];
const OTHER_DEPARTMENT = DEPARTMENTS[1];
if (!DEPARTMENT || !OTHER_DEPARTMENT) {
  throw new Error(
    "ward-sites.ts no longer lists two emergency departments — this file needs a second one for its attribution checks.",
  );
}

/** The minimum valid `Movement`, overridable per test — same template `tests/ward-ed-home-
 *  derivations.test.ts` already uses for this exact type, so this fixture cannot drift from what
 *  a real movement actually needs. */
function movement(overrides: Partial<Movement> & Pick<Movement, "id" | "originEdId">): Movement {
  return {
    openedAt: NOW_ANCHOR - 60,
    flaggedUrgent: false,
    urgency: 2,
    cohort: "Adult",
    security: "Open",
    sex: "Female",
    observation: GENERAL_OBSERVATION,
    highAcuity: false,
    legalStatus: "Voluntary",
    statusChanges: [],
    urgencyChanges: [],
    overrides: [],
    stage: "placement_requested",
    owner: "Test owner",
    referredUnitIds: [],
    declines: [],
    blocker: "No blocker",
    withdrawnReferrals: [],
    unwinds: [],
    stageChanges: [],
    ...overrides,
  };
}

function renderEd(movements: Movement[]) {
  return render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <StatisticsEdScreen edId={DEPARTMENT.id} movements={movements} />
    </WardFlowProvider>,
  );
}

describe("the elapsed-wait chart and its named longest waits", () => {
  // 30 minutes: under 24h, no threshold breached.
  const under = movement({ id: "WF-under", originEdId: DEPARTMENT.id, openedAt: NOW_ANCHOR - 30 });
  // 1500 minutes = 25h: past 24h, not past 48h. splitDuration(1500) === "1 d 1 h".
  const past24 = movement({ id: "WF-past24", originEdId: DEPARTMENT.id, openedAt: NOW_ANCHOR - 1500 });
  // 3000 minutes = 50h: past both. splitDuration(3000) === "2 d 2 h", and this is the longest wait.
  const past48 = movement({ id: "WF-past48", originEdId: DEPARTMENT.id, openedAt: NOW_ANCHOR - 3000 });
  // A different department entirely, waiting far longer than everyone above — must never be
  // attributed to DEPARTMENT's figures.
  const distractor = movement({
    id: "WF-distractor",
    originEdId: OTHER_DEPARTMENT.id,
    openedAt: NOW_ANCHOR - 100_000,
  });

  it("counts past-24h and past-48h from real elapsed time, never the distractor from another department", () => {
    renderEd([under, past24, past48, distractor]);

    expect(screen.getByTestId("ward-stat-ed-over-24h").textContent).toContain("2 of the 3");
    expect(screen.getByTestId("ward-stat-ed-over-48h").textContent).toContain("1 of the 3");
  });

  // Owner, 13 Oct 2026: Statistics shows AD- admission numbers only, no patient name or UMRN, and
  // D-39 never shows a WF- journey id. An ED wait has no admission yet, so it reads by its urgency
  // tier (UX audit 21 Oct 2026); the row links to the live page, which still shows the name.
  it("labels the longest wait by urgency tier, never a name or WF id, and formats it through splitDuration, never as raw minutes", () => {
    renderEd([under, past24, past48, distractor]);

    const longest = screen.getByTestId("ward-stat-ed-longest-wait").textContent ?? "";
    expect(longest).toMatch(/tier [123] · /u);
    expect(longest).not.toMatch(/WF-/u);
    expect(longest).not.toContain("Name not recorded");
    expect(longest).toContain("2 d 2 h");
    // The regression this whole file exists to stop: a wait this long printed as a bare number of
    // minutes on a sibling screen while every other screen printed hours and minutes.
    expect(longest).not.toMatch(/\bminutes\b/i);
    expect(longest).not.toContain("3000");
  });

  // Clinical sitting 26 Dec 2026, Q15: a wait is never coloured, however long.
  it("draws one plain dot per waiting person, and never one for the distractor", () => {
    renderEd([under, past24, past48, distractor]);

    const chart = screen.getByTestId("ward-stat-ed-wait-chart");
    expect(within(chart).getByTestId("ward-stat-ed-wait-dot-WF-under").getAttribute("data-tone")).toBeNull();
    expect(within(chart).getByTestId("ward-stat-ed-wait-dot-WF-past24").getAttribute("data-tone")).toBeNull();
    expect(within(chart).getByTestId("ward-stat-ed-wait-dot-WF-past48").getAttribute("data-tone")).toBeNull();
    expect(within(chart).queryByTestId("ward-stat-ed-wait-dot-WF-distractor")).toBeNull();

    // The 24h tick is named regardless of how long anyone has actually waited, and no colour key is left.
    expect(within(chart).getByTestId("ward-stat-ed-wait-threshold-24h")).toHaveTextContent("Tick at 24 h");
    expect(chart.querySelector('svg[class*="danger"], svg[class*="warning"]')).toBeNull();
  });

  it("names every waiting person in a table, longest first, with duration read through splitDuration", () => {
    renderEd([under, past24, past48, distractor]);

    const table = screen.getByTestId("ward-stat-ed-wait-table");
    const rowUnder = within(table).getByTestId("ward-stat-ed-wait-row-WF-under");
    const rowPast24 = within(table).getByTestId("ward-stat-ed-wait-row-WF-past24");
    const rowPast48 = within(table).getByTestId("ward-stat-ed-wait-row-WF-past48");

    expect(within(table).queryByTestId("ward-stat-ed-wait-row-WF-distractor")).toBeNull();

    // Clinical sitting 26 Dec 2026, Q15: a wait is never coloured, however long.
    for (const row of [rowUnder, rowPast24, rowPast48]) expect(row.getAttribute("data-level")).toBeNull();

    expect(rowUnder.textContent).toContain("30 min");
    expect(rowPast24.textContent).toContain("1 d 1 h");
    expect(rowPast48.textContent).toContain("2 d 2 h");
    // AD- numbers only on Statistics (Owner, 13 Oct 2026) and never a WF- id (D-39): no name, no UMRN.
    // UX audit 21 Oct 2026: the row names the recorded urgency tier, not "Not yet admitted" on every row.
    expect(rowPast48.textContent).toMatch(/Tier [123] · /u);
    expect(table.textContent).not.toMatch(/WF-/u);
    expect(table.textContent).not.toContain("Name not recorded");

    // Longest first: WF-past48's row precedes WF-under's in document order.
    const rows = within(table).getAllByRole("row");
    const indexOfPast48 = rows.indexOf(rowPast48);
    const indexOfUnder = rows.indexOf(rowUnder);
    expect(indexOfPast48).toBeGreaterThanOrEqual(0);
    expect(indexOfUnder).toBeGreaterThan(indexOfPast48);
  });
});

describe("nobody currently waiting", () => {
  it("states the absence rather than drawing an empty chart or an empty table", () => {
    renderEd([]);

    expect(screen.getByTestId("ward-stat-ed-wait-empty")).toBeTruthy();
    expect(screen.queryByTestId("ward-stat-ed-wait-chart")).toBeNull();
    expect(screen.queryByTestId("ward-stat-ed-wait-table")).toBeNull();
    expect(screen.queryByTestId("ward-stat-ed-over-24h")).toBeNull();
    expect(screen.queryByTestId("ward-stat-ed-over-48h")).toBeNull();
    expect(screen.queryByTestId("ward-stat-ed-longest-wait")).toBeNull();
  });
});

describe("declines: no free bed vs not suitable, never summed, counted past closure", () => {
  const noFreeBedDecline = movement({
    id: "WF-declined-no-bed",
    originEdId: DEPARTMENT.id,
    declines: [{ unitId: "unit-a", at: NOW_ANCHOR - 10, reason: "no_suitable_bed" }],
  });
  // Closed (arrived, admitted) but its declines must still be counted — a decline is a historical
  // fact that outlives the movement it was made against, per `declinesByReason`'s own contract.
  const notSuitableClosedDecline = movement({
    id: "WF-declined-not-suitable",
    originEdId: DEPARTMENT.id,
    stage: "arrived",
    closure: { at: NOW_ANCHOR - 5, outcome: "arrived", reason: "Admitted" },
    declines: [
      { unitId: "unit-b", at: NOW_ANCHOR - 20, reason: "sex_designation_unavailable" },
      { unitId: "unit-c", at: NOW_ANCHOR - 15, reason: "acuity_mix" },
    ],
  });
  // A different department's decline, must never be attributed to DEPARTMENT.
  const distractorDecline = movement({
    id: "WF-declined-distractor",
    originEdId: OTHER_DEPARTMENT.id,
    declines: [{ unitId: "unit-d", at: NOW_ANCHOR - 5, reason: "no_suitable_bed" }],
  });

  it("keeps the two counts separate and attributes only this department's movements", () => {
    renderEd([noFreeBedDecline, notSuitableClosedDecline, distractorDecline]);

    expect(screen.getByTestId("ward-stat-ed-declined-no-free-bed").textContent).toContain("1");
    expect(screen.getByTestId("ward-stat-ed-declined-not-suitable").textContent).toContain("2");
  });

  // D-78: a no_suitable_bed decline can mean a free but unsuitable bed, so it reads "no suitable bed".
  it('never uses the retired wording "no bed free", only "no suitable bed"', () => {
    renderEd([noFreeBedDecline, notSuitableClosedDecline]);

    const panel = screen.getByTestId("ward-statistics-ed-declines");
    const text = (panel.textContent ?? "").toLowerCase();
    expect(text).not.toContain("no bed free");
    expect(text).toContain("no suitable bed");
  });
});

describe("what this screen still refuses to show, stated rather than omitted", () => {
  it("uses visible operational panels instead of the retired explanation: states left-before-being-seen does not exist in the model, distinctly from the closure outcome", () => {
    assertStatisticsPresentation("ed", "ward-statistics-ed-left-before-seen-absent");
  });

  it("uses visible operational panels instead of the retired explanation: still declines to publish a disposition split from closure state", () => {
    assertStatisticsPresentation("ed", "ward-statistics-ed-near-miss");
  });

  it("uses visible operational panels instead of the retired explanation: states why the individual journey legs are not broken out, without naming raw field identifiers", () => {
    assertStatisticsPresentation("ed", "ward-statistics-ed-legs-not-built");
  });
});
