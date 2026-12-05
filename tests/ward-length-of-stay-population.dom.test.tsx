import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { StatisticsWardScreen } from "@/components/ward-management/statistics/statistics-ward-screen";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import type { Admission } from "@/components/ward-management/ward-admissions";
import { allUnits, NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { wardStatistics } from "@/components/ward-management/ward-statistics";
import { seedWardFlowStateAt } from "@/components/ward-management/ward-flow-reducer";
import { installMatchMediaStub } from "./setup/jsdom.setup";

/**
 * ═══ 14 NOV 2026 (R-FIGS-16, D-216): THE ONE AVERAGE IS NOW TWO FIGURES ═══════════════════════
 *
 * "Average completed stay" counts ended stays only (`averageCompletedStayDays`), and "Stay so far,
 * median" counts the people on the ward now (`medianStaySoFarDays`). The history below explains
 * why the population each sentence names is pinned; it described the mixed average this replaced.
 *
 * ═══ THE AVERAGE STAY IS NOT A COMPLETED-STAY AVERAGE, AND THE SCREEN SAID IT WAS ══════════════
 *
 * `lengthOfStayMinutes` (`ward-statistics.ts:152-157`) measures from `arrivedAt` to
 * **`leftAt ?? now`**, and returns `null` only when `arrivedAt` is missing. So:
 *
 * - the population is **everyone who has ARRIVED**, with a stay still in progress measured to the
 *   current clock;
 * - the figure is absent only when **nobody has arrived**, never when nobody has left.
 *
 * Until 2026-09-07 the ward screen said *"averaged over the admissions on this ward that have both
 * arrived and left"*, and its empty state said *"no admission has both arrived and left"*. **Wrong
 * in opposite directions**, and the seed holds five departures across twenty-three wards — so on
 * most ward pages a real number was printed above a sentence describing a population of nobody.
 * The comparisons screen said `"none completed"` for the same reason.
 *
 * ## Why this file exists rather than a corrected sentence alone
 *
 * 🔴 **The whole ward suite was green before the fix and green after it.** Nothing asserted the
 * wording, which is why it survived. A sentence naming the wrong population is invisible to every
 * gate this repository has: it is not a wrong number, not a type error, not an unresolved token.
 *
 * ⚠️ **This does NOT pin the wording.** It pins the two facts that make the sentence checkable —
 * that a figure appears for a ward where nobody has left, and that the screen does not claim the
 * departed-only population. Any honest rewording passes; the specific false claim does not.
 */

const UNIT = allUnits()[0];

/**
 * Arrived, still here — the exact case the old sentence described as impossible.
 *
 * ⚠️ **DERIVED FROM A SEEDED ADMISSION, NEVER BUILT FROM A LITERAL.** The first version of this
 * file constructed all twenty-one fields by hand and closed with `as Admission`. Every field was
 * present and it still did not typecheck: `Instant` and `Sex` are branded, so a plain `number` and
 * a plain `"female"` do not satisfy them. **The cast hid that, and `vitest` does not typecheck, so
 * the suite went green while `tsc` went red** — the defect reached a commit.
 *
 * Cloning a real admission and overriding only the two fields under test is both typesafe and a
 * better fixture: it cannot drift out of shape when `Admission` gains a field.
 */
function arrivedNotLeft(source: Admission, id: string, arrivedDaysAgo: number): Admission {
  return {
    ...source,
    id,
    unitId: UNIT.id,
    state: "occupied",
    arrivedAt: (NOW_ANCHOR - arrivedDaysAgo * 1440) as Admission["arrivedAt"],
    leftAt: null,
  };
}

const SEEDED = seedWardFlowStateAt(0).admissions.find((a) => a.arrivedAt !== null)!;
const ARRIVED_ONLY = [arrivedNotLeft(SEEDED, "AD-STAY-1", 4), arrivedNotLeft(SEEDED, "AD-STAY-2", 2)];

function renderWith(admissions: Admission[]) {
  return render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <StatisticsWardScreen unitId={UNIT.id} units={[UNIT]} admissions={admissions} />
    </WardFlowProvider>,
  );
}

/** The all-stays average sits in the Length of stay card's Data view (owner polish, 3 Nov 2026). */
function openStayData() {
  const card = screen.queryByTestId("statistics-ward-stays-chart");
  if (card) fireEvent.click(within(card).getByRole("radio", { name: "Table" }));
}

describe("the average-stay sentence names the population the figure measures", () => {
  it("the fixture really is arrived-and-not-left, or every assertion below is about nothing", () => {
    // THE FLOOR. If any of these had a `leftAt`, the case under test would not exist and the
    // assertions would pass against an ordinary completed-stay population.
    expect(ARRIVED_ONLY.length).toBeGreaterThan(0);
    for (const admission of ARRIVED_ONLY) {
      expect(admission.arrivedAt, `${admission.id} has not arrived`).not.toBeNull();
      expect(admission.leftAt, `${admission.id} has left, so it is the wrong fixture`).toBeNull();
    }
  });

  it("gives a ward where nobody has left a stay so far and no completed-stay average (R-FIGS-16)", () => {
    // Checked against the derivation directly as well as through the screen, so a screen that
    // stopped rendering the figure could not make this file pass by omission.
    const derived = wardStatistics(UNIT.id, ARRIVED_ONLY, NOW_ANCHOR);
    expect(derived.averageCompletedStayDays, "nobody has left, so no stay has completed").toBeNull();
    expect(derived.medianStaySoFarDays, "a stay in progress must still be measurable").not.toBeNull();

    renderWith(ARRIVED_ONLY);
    expect(screen.getByTestId("ward-stat-stay-median").textContent ?? "").toMatch(/\d/u);
    openStayData();
    expect(screen.queryByTestId("ward-stat-length-of-stay")).toBeNull();
  });

  it("averages only the stays that ended, and says so (R-FIGS-16)", () => {
    const left: Admission = {
      ...SEEDED,
      id: "AD-STAY-LEFT",
      unitId: UNIT.id,
      state: "departed",
      arrivedAt: (NOW_ANCHOR - 10 * 1440) as Admission["arrivedAt"],
      leftAt: (NOW_ANCHOR - 4 * 1440) as Admission["leftAt"],
    };
    expect(wardStatistics(UNIT.id, [...ARRIVED_ONLY, left], NOW_ANCHOR).averageCompletedStayDays).toBe(6);
    renderWith([...ARRIVED_ONLY, left]);
    openStayData();
    expect(screen.getByTestId("ward-stat-length-of-stay").closest("p")).toHaveTextContent(
      "Average completed stay 6 days",
    );
  });

  it("the empty state fires on nobody ARRIVED, not on nobody left", () => {
    // Unavailable averages stay off the page under the statistics presentation contract — an empty
    // card or a fabricated zero would both misread as a measured stay. With no admissions there is
    // nobody arrived, so the length-of-stay panel is absent rather than worded.
    renderWith([]);
    openStayData();
    expect(screen.queryByTestId("ward-stat-length-of-stay")).toBeNull();
  });
});

describe("the Length of stay card covers the ward page's stay chart (owner polish, 3 Nov 2026)", () => {
  const THREE = [...ARRIVED_ONLY, arrivedNotLeft(SEEDED, "AD-STAY-3", 30)];

  it("says how many are in beds and their stay so far, and shows the day buckets", () => {
    renderWith(THREE);
    const card = screen.getByTestId("statistics-ward-stays-chart");
    expect(card).toHaveAttribute("id", "ward-stay");
    expect(within(card).getByTestId("ward-stat-stay-in-beds")).toHaveTextContent("3 in beds now");
    expect(within(card).getByTestId("ward-stat-stay-median").closest("p")).toHaveTextContent(
      "Stay so far, median 4 days",
    );
    // Nobody here has left, so there is no completed-stay average, even in the Data view.
    expect(within(card).queryByTestId("ward-stat-length-of-stay")).toBeNull();
    fireEvent.click(within(card).getByRole("radio", { name: "Table" }));
    expect(within(card).queryByTestId("ward-stat-length-of-stay")).toBeNull();
    // Simplification mock-up (26 Nov 2026): the Days view left the switch; Bands and Table say the
    // same counts, so the Table is the view read here (the Data view is now called Table).
    expect(within(card).getByRole("region", { name: "Admission stay bands, scrollable table" })).toBeInTheDocument();
    expect(within(card).queryByRole("radio", { name: "Days" })).toBeNull();
  });

  it("22a: counts the stays at the 21 day long-stay band beside the median", () => {
    renderWith(THREE);
    const card = screen.getByTestId("statistics-ward-stays-chart");
    expect(within(card).getByTestId("ward-stat-long-band")).toHaveTextContent("1");
    expect(within(card).getByTestId("ward-stat-long-band").closest("p")).toHaveTextContent("21 days or more");
  });

  it("is on the phone page too, so the ward page's #ward-stay link lands on it there", () => {
    installMatchMediaStub(true);
    try {
      renderWith(THREE);
      const phone = screen.getByTestId("ward-statistics-ward-phone");
      const card = within(phone).getByTestId("statistics-ward-stays-chart");
      expect(card).toHaveAttribute("id", "ward-stay");
      expect(within(card).getByTestId("ward-stat-stay-median")).toHaveTextContent("4 days");
    } finally {
      installMatchMediaStub(false);
    }
  });
});
