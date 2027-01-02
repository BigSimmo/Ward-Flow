import { acceptedWithoutStay } from "@/components/ward-management/ward-accepted-without-stay";
import { wardReferralInboxEntries } from "@/components/ward-management/referrals/referral-inbox";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { expectSays } from "./helpers/ward-caption";

import { WardBoard } from "@/components/ward-management/board/ward-board";
import { admissionsForUnit } from "@/components/ward-management/ward-admissions";
import { WARD_ADMISSIONS_ANCHOR, wardAdmissions } from "@/components/ward-management/ward-admissions-seed";
import { capacityBreakdown } from "@/components/ward-management/ward-bed-availability";
// 🔴 The real leave beds, not `[]`. Both `capacityBreakdown` calls below used to pass an empty
// array — the SAME empty array the board passed — so this file computed the board's own defect on
// its own side and the two agreed. `onLeave` was 0 here and 0 there, and the figure a coordinator
// reads was contradicted by state this page already held (archived owner ruling D-23). A test that
// reproduces the bug in its expectation cannot see the bug.
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { derivedBedReleases } from "@/components/ward-management/ward-discharge-dates";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import type { Unit } from "@/components/ward-management/ward-model";
import { CAPACITY_FIGURE_LABELS } from "@/components/ward-management/ward-morning-rollup";
import { wardSites } from "@/components/ward-management/ward-sites";

/**
 * THE TRIAGE BAR, and the one failure it is most likely to have.
 *
 * A sibling panel shipped "Kimberley 28 people" on a twenty-bed ward this morning. Its derivation
 * was right and all nine of its assertions passed; it had been handed the whole network's 267
 * admissions instead of one ward's, and no test of a derivation can see a caller passing it the
 * wrong set. So these tests check the RENDERED figures against a per-unit derivation computed here,
 * for all 23 seeded units, and additionally check that each figure is POSSIBLE for a ward of that
 * size rather than merely equal to something.
 *
 * They also pin the vocabulary. The six labels must be `CAPACITY_FIGURE_LABELS`' own strings, so a
 * hardcoded copy in the board — which would pass any check that read the board's own markup back —
 * fails here instead.
 */
function renderWardBoard(unitId: string) {
  return render(
    <WardFlowProvider initialNow={WARD_ADMISSIONS_ANCHOR}>
      <WardBoard unitId={unitId} />
    </WardFlowProvider>,
  );
}

const UNIT_ID = "rph-adult-secure";
const allUnits: Unit[] = wardSites.flatMap((site) => site.units);

/** The releases the board itself derives, computed here independently of it. */
function releasesFor(): ReturnType<typeof derivedBedReleases> {
  return derivedBedReleases([...wardAdmissions], WARD_ADMISSIONS_ANCHOR);
}

const FIGURE_KEYS = ["availableNow", "confirmedToday", "expectedToday", "blockedToday", "held", "onLeave"] as const;

/**
 * Redesign (Josh, 31 Oct 2026): Ready now sits in the hero (`ward-board-headline`), not on the "Also
 * on this ward" line, so the line does not say it twice. The other five stay on the line, as a
 * phrase in running text (first letter lower case).
 */
function figureFor(key: (typeof FIGURE_KEYS)[number]): HTMLElement {
  return screen.getByTestId(key === "availableNow" ? "ward-board-headline" : `ward-board-figure-${key}`);
}

/**
 * The shared label as the running-text line prints it: the same words, first letter lower case,
 * and "Releases" singular for a count of one ("1 release held up", build notes round 2).
 */
function runningLabels(label: string): string[] {
  const lower = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);
  return [label, lower(label), lower(label.replace(/^Releases /u, "Release "))];
}
const seededState = seedWardFlowState("standard");

describe("ward board triage bar — the home page's six figures, in the home page's words", () => {
  it("renders all six figures with the shared labels, never a retyped copy", () => {
    renderWardBoard(UNIT_ID);
    const bar = screen.getByTestId("ward-board-triage");

    // Non-vacuity: the shared constant really does hold six entries, so "all six" means something.
    expect(Object.keys(CAPACITY_FIGURE_LABELS)).toHaveLength(6);

    for (const key of FIGURE_KEYS) {
      // Page tops (9 Nov 2026): on a wider screen Expected today is a hero figure, not a band cell.
      const figure =
        key === "availableNow" || key === "expectedToday"
          ? figureFor(key)
          : within(bar).getByTestId(`ward-board-figure-${key}`);
      // The exact string the morning page renders. A board that typed "Available Now" or "Blocked"
      // would satisfy any check written against its own markup and fail this one.
      const text = figure.textContent ?? "";
      const label = CAPACITY_FIGURE_LABELS[key];
      expect(
        runningLabels(label).some((form) => text.includes(form)),
        `${key}: "${text}"`,
      ).toBe(true);
    }
  });

  it("prints this ward's own figures, not the network's, on every seeded unit", () => {
    const releases = releasesFor();
    let checked = 0;

    for (const unit of allUnits) {
      const { unmount } = renderWardBoard(unit.id);
      // The seeded unit, as the board reads it: the demo seed closes one bed by number (item 6).
      const seeded = seededState.units.find((candidate) => candidate.id === unit.id) ?? unit;
      const breakdown = capacityBreakdown(seeded, [...releases], [...seededState.leaveBeds], WARD_ADMISSIONS_ANCHOR);
      // D-179 item 8: Ready leaves out a bed still being made ready, which only the live releases record.
      const ready = capacityBreakdown(
        seeded,
        [...seededState.bedReleases],
        [...seededState.leaveBeds],
        WARD_ADMISSIONS_ANCHOR,
      ).availableNow;

      for (const key of FIGURE_KEYS) {
        const figure = figureFor(key);
        const value = Number((figure.textContent ?? "").match(/\d+/)?.[0]);
        expect(value, `${unit.id} ${key}`).toBe(key === "availableNow" ? ready : breakdown[key]);
        // POSSIBLE, not merely computed. No capacity figure for one ward can exceed that ward's
        // own bed count — which is exactly the check the "28 people on a 20-bed ward" defect would
        // have failed while its own derivation tests all passed.
        expect(value, `${unit.id} ${key} exceeds the ward's ${unit.beds} beds`).toBeLessThanOrEqual(unit.beds);
      }

      checked += 1;
      unmount();
    }

    expect(checked).toBeGreaterThan(20);
  });

  it("agrees with the headline about how many beds can be filled today", () => {
    renderWardBoard(UNIT_ID);
    // Ready now is said once now, in the hero; it must still be this ward's own capacity figure.
    const unit = allUnits.find((candidate) => candidate.id === UNIT_ID)!;
    const breakdown = capacityBreakdown(unit, [...releasesFor()], [...seededState.leaveBeds], WARD_ADMISSIONS_ANCHOR);
    const headline = screen.getByTestId("ward-board-headline").textContent ?? "";
    expect(headline).toContain(`${breakdown.availableNow}`);
    expect(screen.queryByTestId("ward-board-figure-availableNow")).toBeNull();
  });
});

describe("ward board triage bar — the toggle changes emphasis and hides nothing", () => {
  it("builds the Going out list from the selected basis, on every seeded unit", async () => {
    const user = userEvent.setup();
    const releases = releasesFor();
    let checkedWithRows = 0;

    for (const unit of allUnits) {
      const { unmount } = renderWardBoard(unit.id);
      // The seeded unit, as the board reads it: the demo seed closes one bed by number (item 6).
      const seeded = seededState.units.find((candidate) => candidate.id === unit.id) ?? unit;
      const breakdown = capacityBreakdown(seeded, [...releases], [...seededState.leaveBeds], WARD_ADMISSIONS_ANCHOR);

      const rowsNow = () => screen.queryAllByTestId(/^ward-board-outgoing-derived-/).length;

      // Confirmed is the default — the owner's "daily discharges" before the toggle to "expects".
      expect(screen.getByTestId("ward-board-basis-confirmed").getAttribute("aria-pressed")).toBe("true");
      expect(rowsNow(), `${unit.id} confirmed rows`).toBe(breakdown.confirmedToday);

      await user.click(screen.getByTestId("ward-board-basis-expected"));
      expect(screen.getByTestId("ward-board-basis-expected").getAttribute("aria-pressed")).toBe("true");
      expect(screen.getByTestId("ward-board-basis-confirmed").getAttribute("aria-pressed")).toBe("false");
      expect(rowsNow(), `${unit.id} expected rows`).toBe(breakdown.expectedToday);

      if (breakdown.confirmedToday + breakdown.expectedToday > 0) checkedWithRows += 1;
      unmount();
    }

    // Without this the loop above would be satisfied by 23 wards that all render nothing.
    expect(checkedWithRows).toBeGreaterThan(5);
  });

  it("keeps all six figures on the bar in both states, so nothing can be toggled out of sight", async () => {
    const user = userEvent.setup();
    renderWardBoard(UNIT_ID);

    for (const key of FIGURE_KEYS) expect(figureFor(key)).toBeTruthy();
    await user.click(screen.getByTestId("ward-board-basis-expected"));
    for (const key of FIGURE_KEYS) expect(figureFor(key)).toBeTruthy();

    // "Discharges held up" in particular (renamed from "Blocked releases", owner ruling 2026-09-06):
    // the figure a coordinator most needs to chase must never be
    // the one a display control can remove.
    const heldUp = screen.getByTestId("ward-board-figure-blockedToday").textContent ?? "";
    expect(runningLabels(CAPACITY_FIGURE_LABELS.blockedToday).some((form) => heldUp.includes(form))).toBe(true);
  });

  it("says in words which basis is showing, so a printed sheet is not ambiguous", async () => {
    const user = userEvent.setup();
    renderWardBoard(UNIT_ID);

    // The toggle is a button and buttons are stripped from every printed sheet by the global reset,
    // so the pressed state alone cannot survive onto paper.
    expect(screen.getByTestId("ward-board-outgoing-count").textContent).toContain(
      CAPACITY_FIGURE_LABELS.confirmedToday,
    );
    await user.click(screen.getByTestId("ward-board-basis-expected"));
    expect(screen.getByTestId("ward-board-outgoing-count").textContent).toContain(CAPACITY_FIGURE_LABELS.expectedToday);
  });
});

describe("ward board flow column — who is coming in", () => {
  it("lists this ward's own arrivals and never the network's, on every seeded unit", () => {
    let checkedWithRows = 0;

    for (const unit of allUnits) {
      const { container, unmount } = renderWardBoard(unit.id);
      const expected = [
        ...admissionsForUnit(seededState.admissions, unit.id).filter(
          (admission) => admission.state === "pulled" || admission.state === "waitlisted",
        ),
        // D-546(2): and those this ward accepted who have no stay yet.
        ...acceptedWithoutStay(
          unit.id,
          seededState.admissions,
          seededState.movements,
          wardReferralInboxEntries(seededState.referrals, unit.id),
        ),
      ];

      const rows = container.querySelectorAll("[data-incoming-state]");
      expect(rows, `${unit.id} incoming rows`).toHaveLength(expected.length);

      // A pulled bed is one of this ward's beds, so the pulled rows can never outnumber them —
      // the arithmetic check the "28 people on a 20-bed ward" defect would have failed.
      const pulled = [...rows].filter((row) => row.getAttribute("data-incoming-state") === "pulled");
      expect(pulled.length, `${unit.id} pulled rows vs ${unit.beds} beds`).toBeLessThanOrEqual(unit.beds);

      if (expected.length > 0) checkedWithRows += 1;
      unmount();
    }

    expect(checkedWithRows).toBeGreaterThan(3);
  });

  it("draws a given-away bed and a waitlisted person as different things", () => {
    // A16-13 (13 Nov 2026): `scgh-adult-open`'s pulled beds were held for nobody and are gone, so no
    // seeded ward carries both now. The pulled rows come from SJGM Adult Open (two beds, each held
    // for a named ED stay) and the waitlisted one from `scgh-adult-open`, drawn by the same board.
    const rowsOf = (unitId: string) => {
      const { container, unmount } = renderWardBoard(unitId);
      const found = [...container.querySelectorAll<HTMLElement>("[data-incoming-state]")].map((row) => ({
        state: row.getAttribute("data-incoming-state"),
        textContent: row.textContent,
      }));
      unmount();
      return found;
    };
    const pulled = rowsOf("sjgm-adult-open").filter((row) => row.state === "pulled");
    const waiting = rowsOf("scgh-adult-open").filter((row) => row.state === "waitlisted");
    expect(pulled.length).toBeGreaterThan(0);
    expect(waiting.length).toBeGreaterThan(0);

    for (const row of pulled) {
      expect(row.textContent).toContain("Bed already given away");
      // The only clock the record holds for an arrival — never an estimated time of arrival.
      expect(row.textContent).toMatch(/Bed given away/);
    }
    for (const row of waiting) {
      expect(row.textContent).toContain("Waiting — no bed given");
      expect(row.textContent).not.toMatch(/Bed given away/);
    }
  });

  it("says nothing at all about when anybody will arrive", () => {
    const { container } = renderWardBoard("scgh-adult-open");
    const panel = container.querySelector<HTMLElement>('[data-testid="ward-board-incoming"]');
    expect(panel).not.toBeNull();
    // The record holds no arrival time, no transport and no estimate. A board that invented one
    // would be read as fact by a coordinator planning around it.
    expect(panel!.textContent).not.toMatch(/\bETA\b|arriv(es|ing|al) (at|in|by)|expected to arrive/i);
    // Widened 2026-09-09: RED on "and no note of when anyone will turn up", a faithful restatement.
    // ⚠️ "no arrival time" was CONSIDERED AND REJECTED as a spelling. The same paragraph opens
    // "No arrival time is shown:", so it survives deleting this caveat and would have reopened the
    // hole — checked against the broken text, not against the reword that suggested it.
    expectSays(panel!.textContent ?? "", "the triage timing caveat", [
      "when anybody will get here",
      "nothing about when",
      "no note of when",
      "when anyone will turn up",
      "expected arrival time is not recorded",
    ]);
  });
});

describe("ward board flow column — what is going out", () => {
  it("names beds and never the people in them", () => {
    const { container } = renderWardBoard(UNIT_ID);
    const panel = container.querySelector<HTMLElement>('[data-testid="ward-board-outgoing"]');
    expect(panel).not.toBeNull();
    const rows = [...panel!.querySelectorAll<HTMLElement>('[data-testid^="ward-board-outgoing-derived-"]')];
    expect(rows.length).toBeGreaterThan(0);

    for (const row of rows) {
      const text = row.textContent ?? "";
      // A `BedRelease` carries nothing about the departing patient — not a sex, not a home region,
      // not a destination. Any of those appearing here would mean the component had recovered the
      // person from the release, which is the one property that type exists to prevent.
      expect(text).not.toMatch(/\b(Male|Female)\b/);
      expect(text).not.toMatch(/\bfrom (Perth|Kimberley|Pilbara|Peel|Wheatbelt|Gascoyne|Goldfields|Mid West)/);
    }
    expectSays(panel!.textContent ?? "", "the beds-not-people caveat", ["not people", "not a person", "not persons"]);
  });
});

describe("ward board flow column — since yesterday", () => {
  it("counts this ward's own last day, keeping departed admissions in", () => {
    // `arm-adult-open` carries a seeded departure inside the last day; `admissionsForUnit` would
    // drop it, which is why the component filters by hand there and why this is checked.
    const { container } = renderWardBoard("arm-adult-open");
    const left = container.querySelector<HTMLElement>('[data-testid="ward-board-since-discharged"]');
    expect(left).not.toBeNull();
    expect(Number((left!.textContent ?? "").match(/\d+/)?.[0])).toBeGreaterThan(0);
  });

  it("does not report the whole network's departures as this ward's", () => {
    // `bty-youth` has no seeded departure at all. A component reading the unscoped seed would show
    // the network's four here instead of zero.
    const { container } = renderWardBoard("bty-youth");
    const left = container.querySelector<HTMLElement>('[data-testid="ward-board-since-discharged"]');
    expect(left).not.toBeNull();
    expect(Number((left!.textContent ?? "").match(/\d+/)?.[0])).toBe(0);
  });
});
