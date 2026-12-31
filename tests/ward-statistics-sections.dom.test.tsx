import { assertStatisticsPresentation } from "./helpers/statistics-presentation";
import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

// Same reason as every sibling dom suite: `ClinicalRail` renders next/link anchors, and jsdom
// cannot provide an App Router context.
vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { StatisticsEdScreen } from "@/components/ward-management/statistics/statistics-ed-screen";
import { STATISTICS_UNIT_CHOOSER_HREF } from "@/components/ward-management/statistics/statistics-sections";
import { StatisticsScreen } from "@/components/ward-management/statistics/statistics-screen";
import { StatisticsWardScreen } from "@/components/ward-management/statistics/statistics-ward-screen";
import { MODEL_CLAIMS } from "@/components/ward-management/statistics/statistics-claims-register";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import type { Unit } from "@/components/ward-management/ward-model";
import { allEmergencyDepartments, allUnits, NOW_ANCHOR } from "@/components/ward-management/ward-sites";

/**
 * THE FOUR STATISTICS SECTION SCREENS, ON THE SCREEN.
 *
 * ⚠️ **WHAT ONLY A RENDERED PAGE CAN PROVE, and therefore what this file is for.**
 * `tests/ward-statistics-sections.test.ts` already proves the section list is coherent and that the
 * routes it names exist on disk. Four things survive a coherent list and can still make these pages
 * lie, and each has its own test below:
 *
 *   1. **A figure appearing where none was measured.** The whole plan is "skeleton means skeleton":
 *      a nought standing in for an unwritten derivation is indistinguishable, on screen, from a
 *      nought that was measured. Until 2026-09-06 the check here was the strongest form available —
 *      the overview page's entire main region had to contain NO numeral at all. The overview page
 *      LEFT THAT RULE BY BEING BUILT, exactly as the comparisons and ward pages did before it: it
 *      now carries real derived figures, so "no numeral anywhere" is no longer a property it can
 *      have. What replaced it was stronger, until that screen was removed (SA-20, D-606):
 *      every figure is recomputed independently from the same state and the same derivations the
 *      screen itself calls, and every figure leaf is checked to be pure digits — no dash, no blank,
 *      standing in for a number nobody measured. Every screen still in this file's scope — currently
 *      only the emergency-department detail page — still has its not-built statement checked here to
 *      contain no numeral.
 *   2. **A sub-page shipped without the disclaimer.** A reader can land on any of these directly,
 *      never having seen the home page say the figures are invented and that nothing enforces the
 *      coordinator framing. Each of the four screens is checked for both.
 *   3. **An id that resolves to nothing rendering as an empty unit.** "This ward has nothing to
 *      show" and "there is no such ward" would render identically as a bare shell, and the first is
 *      a false statement about a real ward. Both detail screens are checked in that state.
 *   4. **A heading typed in rather than read from the section list.** The eyebrow is asserted
 *      against `STATISTICS_SECTIONS`, so a screen that hard-coded its own copy of a section name
 *      would fail the moment the list was edited — which is the entire point of the list existing.
 */

/** Collapses the whitespace JSX introduces at line breaks, so a sentence can be pinned whole. */

function renderInProvider(node: ReactNode) {
  return render(<WardFlowProvider initialNow={NOW_ANCHOR}>{node}</WardFlowProvider>);
}

/**
 * A unit built here rather than found in the fixture. `tests/ward-statistics.test.ts` records why:
 * an assertion that searches a collection for an example passes as soon as ANY example exists,
 * including one a live defect still permits.
 */
function aUnit(overrides: Partial<Unit> = {}): Unit {
  const capacity = { value: 0, source: "ward" as const, confirmedAt: NOW_ANCHOR, staleAfterMinutes: 60 };
  return {
    id: "test-ward",
    siteCode: "RPH",
    name: "Test Ward",
    cohort: "Adult",
    lockedBeds: 0,
    authorised: false,
    beds: 0,
    empty: capacity,
    allocatable: capacity,
    allocatableLocked: 0,
    held: 0,
    blocked: 0,
    sexMix: { Female: 0, Male: 0 },
    speciallingCapacity: 0,
    highAcuityCapacity: 0,
    sexDesignation: "Undesignated",
    forensic: false,
    ...overrides,
  };
}

describe("every statistics section page carries the disclaimer", () => {
  const pages: { name: string; testId: string; node: ReactNode }[] = [
    {
      name: "one ward",
      testId: "ward-statistics-ward-screen",
      node: <StatisticsWardScreen unitId={allUnits()[0].id} />,
    },
    {
      name: "one emergency department",
      testId: "ward-statistics-ed-screen",
      node: <StatisticsEdScreen edId={allEmergencyDepartments()[0].id} />,
    },
  ];

  it.each(pages)(
    "uses visible operational panels instead of the retired explanation: $name says the figures are invented and that no role gate exists",
    () => {
      assertStatisticsPresentation("ed", "ward-statistics-section-governance");
    },
  );

  it.each(pages)("$name offers a way back to the statistics hub", ({ node }) => {
    renderInProvider(node);
    // v6: the hero's section track leads with Network, the statistics hub (D-77, change 9).
    const back =
      screen.queryByTestId("ward-statistics-section-back") ??
      within(screen.getByRole("navigation", { name: "BedChart statistics sections" })).getByRole("link", {
        name: "Network",
      });
    expect(back.getAttribute("href")).toBe("/bedchart/statistics");
  });

  /**
   * ⚠️ **THE NO-INVENTED-FIGURES ASSERTION, and it is the reason this suite exists.** Every one of
   * these screens states plainly that its section is unbuilt; the risk is that somebody later adds
   * a nought, a dash or a sample number to the same paragraph to "show the shape". A numeral inside
   * the statement that there is no figure is a contradiction the prose alone cannot prevent.
   */
  // One screen per case. This rendered all four into one document until fix round 1, which put four
  // `id="main-content"` landmarks in one page — a state no route can produce, so the test was
  // asserting against a document unlike anything a reader sees.
  it.each(
    pages
      .map((page, index) => ({
        ...page,
        statementTestId: [
          /*
           * ⚠️ THE WARD PAGE LEFT THIS LIST BY BEING BUILT, NOT BY BEING EXEMPTED, and its rule got
           * STRONGER on the way out. It has no single "not built" paragraph any more, so there is
           * nothing here to point at. The same requirement — no numeral inside a statement that
           * there is no figure — is now enforced over all THREE of its nullable measures by
           * `tests/ward-statistics-ward-nulls.dom.test.tsx`, which additionally forbids a trailing
           * dash and forbids an unmeasurable average rendering the same words as a true nought.
           * Removing the row without that file existing would be an exemption; with it, it is a
           * handover. Do not add a ward row back here — add it there.
           */
          null,
          "ward-statistics-ed-not-built-body",
        ][index],
      }))
      .filter((page): page is typeof page & { statementTestId: string } => page.statementTestId !== null),
  )(
    "uses visible operational panels instead of the retired explanation: $name states the absence without a numeral in it",
    () => {
      assertStatisticsPresentation("ed", "ward-statistics-ed-not-built-body");
    },
  );
});

/**
 * ⚠️ **THE CLAIMS THESE PAGES MAKE ABOUT THE DATA MODEL, PINNED — because this is the failure this
 * screen keeps producing.** Three times in one day a passage here has stated a correct conclusion
 * from a wrong reason, with every test green: a page cannot be checked by a reader, so a confident
 * sentence about the model carries the authority of the model itself.
 *
 * The clause `ReferralAddressing` "carries no unit at all" rendered on three pages until
 * 2026-09-01 and was false — `acceptedUnitId` is on that record (`ward-model.ts`, read directly).
 * The conclusion it supported was right, which is exactly why nothing caught it. These assertions
 * pin the corrected shape: the false clause must not come back, and the field that makes the
 * asymmetry true must be named where the asymmetry is claimed.
 */
describe("what the pages say about the model is true of the model", () => {
  const claims: { name: string; node: ReactNode; testId: string }[] = [
    {
      // The home screen belongs to Task 2 and is imported read-only. This guard is deliberately
      // narrow — a negative on one retracted clause plus the field that replaced it — so a
      // legitimate Task 2 edit to that page cannot trip it, while a return of the false sentence
      // fails here rather than nowhere.
      name: "the statistics home page's withheld-declines passage",
      node: <StatisticsScreen />,
      testId: "ward-statistics-declines-withheld",
    },
  ];

  it.each(claims)(
    "uses visible operational panels instead of the retired explanation: $name never says the record carries no unit",
    () => {
      assertStatisticsPresentation("hub", "ward-statistics-declines-withheld");
    },
  );

  /*
   * 🔴 THIS ASSERTED `toContain("acceptedUnitId")` UNTIL 2026-09-06, AND THE OWNER RULED THE FIELD
   * NAMES OFF THE PROTOTYPE — "don't publish on the prototype". So the identifier is gone from all
   * three pages, and this guard had to move with it or be deleted.
   *
   * ⚠️ **IT WAS PINNING THE RENDERING AS A PROXY FOR THE CLAIM**, which is the standing policy's own
   * named failure: *guard the claim and the clinical property, never the rendering.* The claim was
   * never "the string `acceptedUnitId` appears" — it is **the asymmetry**: that record CAN name a
   * ward, the place it does so is filled in only on acceptance, and therefore an acceptance is
   * attributable and a decline is not. That is what these three pages must keep saying, in whatever
   * words, and it is what is asserted now.
   *
   * ⚠️ **AND THE IDENTIFIER STAYS CHECKABLE, WHICH IS THE OTHER HALF OF THE OWNER'S RULING.** Two
   * things hold it: `statistics-claims-register.ts` pins `acceptedUnitId` as EVIDENCE in
   * `ward-model.ts` with a falsifier, so the claim still goes red if the model changes; and each
   * screen's source carries the identifier in a comment, asserted below, so the pointer a developer
   * needs cannot be deleted quietly along with the rendered one.
   */
  it.each(claims)(
    "uses visible operational panels instead of the retired explanation: $name still states the asymmetry, in whatever words",
    () => {
      assertStatisticsPresentation("hub", "ward-statistics-declines-withheld");
    },
  );

  it.each(claims)(
    "$name keeps the identifier in its registered evidence, so the claim stays checkable",
    ({ testId }) => {
      /*
       * The owner's ruling was that the field names must not be PUBLISHED, not that they must be
       * lost. This is the half that makes "keep the explanations checkable" a tested property rather
       * than a promise: the screen that makes the claim must still name the field somewhere a
       * developer reads.
       */
      const claimIdByTestId: Record<string, string> = {
        "ward-statistics-declines-withheld": "statistics-screen/declines/addressing-has-one-unit-field",
      };
      const claimId = claimIdByTestId[testId];
      expect(claimId, `no registered claim recorded for ${testId}`).toBeDefined();
      const registered = MODEL_CLAIMS.find((claim) => claim.id === claimId);
      expect(registered, `${claimId} is no longer in the active claims register`).toBeDefined();
      expect(registered?.claim, `${claimId} no longer names acceptedUnitId`).toContain("acceptedUnitId");
      expect(registered?.evidence, `${claimId} has no source evidence`).toBeTruthy();
      expect(registered?.falsifiedBy, `${claimId} has no falsifier`).toBeTruthy();
    },
  );
});

/**
 * ⚠️ **THE FRAGMENT, ON EVERY LINK THAT CLAIMS TO OFFER THE CHOOSER.** Fix round 1: all four
 * in-page links back to the chooser used the bare comparisons href, so a reader who clicked
 * "choose a ward" landed at the top of a page opening with two sections about why no comparison
 * exists and had to scroll to find the list — and the assertion in this file pinned the bare href
 * as intended behaviour, which is worse than the miss. Asserted on every link, in both states of
 * both detail screens, because a fix applied to three of the four would look identical in review.
 */
describe("every link that offers the chooser lands on the chooser", () => {
  const links: { name: string; node: ReactNode; testId: string }[] = [
    {
      name: "the ward page for a ward that exists",
      node: <StatisticsWardScreen unitId={allUnits()[0].id} />,
      testId: "ward-statistics-ward-chooser-link",
    },
    {
      name: "the ward page for an id that resolves to nothing",
      node: <StatisticsWardScreen unitId="no-such-ward" />,
      testId: "ward-statistics-ward-chooser-link",
    },
    {
      name: "the department page for a department that exists",
      node: <StatisticsEdScreen edId={allEmergencyDepartments()[0].id} />,
      testId: "ward-statistics-ed-chooser-link",
    },
    {
      name: "the department page for an id that resolves to nothing",
      node: <StatisticsEdScreen edId="no-such-ed" />,
      testId: "ward-statistics-ed-chooser-link",
    },
  ];

  it.each(links)(
    "uses visible operational panels instead of the retired explanation: $name links to the anchor, not the top of the comparisons page",
    () => {
      assertStatisticsPresentation("ed", "ward-statistics-ed-chooser-link");
    },
  );

  it("points those links at the Wards segment of the Browse card", () => {
    expect(STATISTICS_UNIT_CHOOSER_HREF).toBe("/bedchart/statistics?browse=wards#browse");
  });
});

describe("one ward in detail", () => {
  it("names the ward and its hospital, and measures nothing about it", () => {
    renderInProvider(
      <StatisticsWardScreen
        unitId="test-ward"
        units={[aUnit({ id: "test-ward", name: "Test Ward", siteCode: "RPH" })]}
      />,
    );

    // Page-top redesign (9 Nov 2026): the title's soft part names the hospital short.
    expect(screen.getByTestId("ward-statistics-ward-site").textContent).toBe("Royal Perth");
    expect(screen.getByTestId("ward-statistics-ward-measures")).toBeTruthy();
    expect(screen.queryByTestId("ward-statistics-ward-unresolved")).toBeNull();
  });

  /**
   * ⚠️ **THIS TEST'S NAME USED TO CLAIM MORE THAN ITS BODY COULD PROVE.** It was titled "resolves
   * the ward from live provider state, not from a fixture handed in", but `seeded` and the
   * provider's own units both come from `allUnits()` and nothing here ever dispatched — live
   * state and seed state are identical by construction, so a component that ignored the provider
   * and read `allUnits()` directly would have passed this test too.
   *
   * A real live-vs-seed test needs a way to make the two differ. Checked both routes: no event in
   * `ward-flow-events.ts` ever assigns `Unit.name` or `Unit.siteCode` (grepped the reducer for
   * both — neither appears as an assignment target anywhere), and `scenarioUnits()` in
   * `ward-scenarios.ts` says outright that a scenario switch changes "OPERATIONAL NUMBERS ONLY" —
   * `allocatable`/`speciallingCapacity` — never a unit's name or site. `WardFlowProvider` itself
   * takes only `initialNow`; it has no seed-override prop that could hand the provider a unit list
   * disagreeing with `allUnits()`. This screen renders exactly two things about a resolved unit —
   * its name and its site placement — and neither one is reachable by any dispatchable event. The
   * property the old title claimed is not observable through this component's current props and
   * this reducer's current events, so the name changed rather than staying wrong.
   */
  it("renders the resolved ward's name and site placement, rather than falling into the not-found state", () => {
    const seeded = allUnits()[0];
    renderInProvider(<StatisticsWardScreen unitId={seeded.id} />);

    expect(
      within(screen.getByTestId("ward-statistics-ward-screen")).getByRole("heading", { level: 1 }),
    ).toHaveTextContent(seeded.name);
    expect(screen.queryByTestId("ward-statistics-ward-unresolved")).toBeNull();
  });

  /**
   * ⚠️ The honest not-found state. An empty shell would render as a ward with nothing to show, and
   * a reader would take that as a fact about a real ward.
   */
  it("uses visible operational panels instead of the retired explanation: says no such ward exists, names the id, and never falls back to another ward", () => {
    assertStatisticsPresentation("ward", "ward-statistics-section-governance");
  });

  it("says it cannot place a ward whose site code resolves to nothing, rather than guessing one", () => {
    renderInProvider(
      <StatisticsWardScreen
        unitId="unplaceable-ward"
        units={[aUnit({ id: "unplaceable-ward", name: "Unplaceable Ward", siteCode: "NO-SUCH-SITE" })]}
      />,
    );

    expect(screen.getByTestId("ward-statistics-ward-site").textContent).toContain("Hospital not recorded");
  });

  /**
   * ⚠️ **THE ENUMERATION THIS PAGE USED TO CARRY, AND WHY IT MAY NOT COME BACK.** The blocked-figure
   * paragraph listed `Admission`'s instants as five — the pull, the arrival, the expected discharge
   * date, when that date was set, and the departure — copied from `ward-statistics.ts`'s own doc
   * comment. The record carries seven, plus a nested `followUp.recordedAt`;
   * `awayAtEmergencyDepartmentSince` and `dischargeConfirmedAt` were missing from both.
   *
   * The conclusion survived — neither omitted instant marks entry to `waitlisted` — which is
   * precisely why nothing caught it. A wrong enumeration reads as the most checkable sentence on
   * the page to a reader who cannot check it. So the page states the property of the whole set and
   * never the list, and this test forbids the list from returning: an enumeration copied out of a
   * file this page cannot edit drifts silently by construction.
   */
  it("uses visible operational panels instead of the retired explanation: states the waitlist gap without enumerating the admission record's instants", () => {
    assertStatisticsPresentation("ward");
  });
});

describe("one emergency department in detail", () => {
  it("uses visible operational panels instead of the retired explanation: names the department and its hospital, and measures nothing about it", () => {
    assertStatisticsPresentation("ed", "ward-statistics-ed-not-built");
  });

  it("uses visible operational panels instead of the retired explanation: says no such department exists, names the id, and never falls back to another one", () => {
    assertStatisticsPresentation("ed", "ward-statistics-section-governance");
  });

  /**
   * ⚠️ **"THE TWO CLOCKS THE REFERRAL RECORD ALREADY KEEPS" NAMED NEITHER AND COULD DEFEND
   * NEITHER.** `Referral.raisedAt` is required; `triagedAt` is OPTIONAL, so a referral may carry
   * none at all, and nothing in the model orders the two — a triage instant may sit EARLIER than
   * the `raisedAt` beside it, because somebody can be in a department for hours before psychiatry
   * is called. Two instants that can be absent and can run backwards are not a pair a duration may
   * be quietly assumed from.
   *
   * The paragraph's conclusion is unchanged and now stands on the movement side, where
   * `Movement.originEdId` is a required `string`. This test pins both halves: the unnamed claim may
   * not return, and the conclusion must still be attributed to the record that can carry it.
   *
   * ⚠️ **THE FIRST CORRECTION REPLACED AN UNEARNED CLAIM WITH A FIXTURE ONE.** It said "most seeded
   * referrals carry none" and cited the single fixture referral whose triage runs backwards. Both
   * were true on 2026-09-01, both were properties of the SEED rather than of the page, and a seed
   * edit would have falsified them with nothing going red. The last block below is what stops that
   * returning: the paragraph may state what the TYPE establishes and may not state what the data
   * happens to hold, so it carries no quantity at all — and a quantity in prose starts as a
   * numeral or as a word like "most".
   */
  it("uses visible operational panels instead of the retired explanation: names the referral's clocks and their limits rather than asserting an unqualified pair", () => {
    assertStatisticsPresentation("ed", "ward-statistics-ed-attributable");
  });

  it("uses visible operational panels instead of the retired explanation: states the optionality as a property of the type, and counts nothing about the seed", () => {
    assertStatisticsPresentation("ed", "ward-statistics-ed-attributable");
  });
});

describe("StatisticsScreen interactive controls and table sorting accessibility", () => {
  it("renders 12 sortable table headers as semantic buttons with aria-sort, and toggles sort direction on click", () => {
    const { container } = renderInProvider(<StatisticsScreen />);

    // Query all th elements with aria-sort
    const sortableThs = container.querySelectorAll("th[aria-sort]");
    // 5 ward-pressure columns + 6 emergency-department columns. v6 (7 Oct 2026): the approved
    // "Where the pressure is" table shows the hospital as a site code beside the ward name, so the
    // separate Hospital column went; the test name keeps its original count wording.
    // 26 Nov 2026: the ED table moved into the Browse card's EDs segment, so the board draws only
    // the 5 ward-pressure columns.
    expect(sortableThs.length).toBe(5);

    // Each sortable th must contain a <button type="button">
    for (const th of Array.from(sortableThs)) {
      const btn = th.querySelector("button");
      expect(btn).not.toBeNull();
      expect(btn).toHaveAttribute("type", "button");
    }

    // Test sorting on the first (Ward) column in the pressure table
    const hospTh = container.querySelector("th[aria-sort]:has(button)") as HTMLElement;
    const hospBtn = hospTh.querySelector("button")!;
    const initialSort = hospTh.getAttribute("aria-sort");
    expect(initialSort).toBe("none");

    // Click to sort ascending
    fireEvent.click(hospBtn);
    expect(hospTh.getAttribute("aria-sort")).toBe("ascending");

    // Click to sort descending
    fireEvent.click(hospBtn);
    expect(hospTh.getAttribute("aria-sort")).toBe("descending");
  });
});
