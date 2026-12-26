// tests/ward-community-gateway.dom.test.tsx
import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { expectSays } from "./helpers/ward-caption";

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

// Needed only by the "competing '/' handler" suite below, which mounts `WardGlobalSearch`
// alongside `CommunityIndex` the way `/community` really does — `WardGlobalSearch` calls
// `useRouter()` unconditionally, and there is no App Router context under jsdom to satisfy it.
const router = { push: vi.fn() };
vi.mock("next/navigation", () => ({
  usePathname: () => "/bedchart/community",
  useRouter: () => router,
}));

import { CommunityIndex } from "@/components/ward-management/community/community-index";
import { COMMUNITY_TEAM_PAGES } from "@/components/ward-management/community/community-derivations";
import {
  communityNameCollisions,
  type CommunityNameCollision,
} from "@/components/ward-management/community/community-vocabulary";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR, allUnits } from "@/components/ward-management/ward-sites";
import { WardGlobalSearch } from "@/components/ward-management/ward-global-search";
import { wardMovements } from "@/components/ward-management/ward-movements";
import { wardPatients } from "@/components/ward-management/ward-patients-seed";
import { S2015_CATCHMENT_ROWS, parseFollowUpClinicSet } from "@/components/ward-management/ward-catchment";
import { mapClinicToServiceAndHospital } from "@/components/ward-management/tools/ward-catchment-mapping";

/**
 * v10 rule 5 (10 Oct 2026): the filters highlight and dim, they never hide a name. Every link stays
 * in the A to Z; the ones a filter matches are the links whose row is not dimmed.
 */
function solidTeamLinks(): HTMLElement[] {
  return screen.getAllByTestId("community-index-link").filter((anchor) => !anchor.closest('[data-dim="true"]'));
}

/**
 * THE COMMUNITY GATEWAY (redesign v1) — guarded on the CLAIM and the CLINICAL PROPERTY, never on
 * rendering. The owner is redesigning many Ward Flow pages; a guard that goes red on a legitimate
 * restyle gets deleted, and an honest guard sitting beside it goes with it. So nothing below pins a
 * class name, a whole sentence, spacing, colour, DOM shape, or a positional index.
 *
 * ⚠️ **THE PROPERTY THAT ACTUALLY MATTERS: THIS PAGE COMPUTES NO "READS ALIKE" GROUPING OF ITS
 * OWN.** `community-vocabulary.ts`'s `communityNameCollisions()` is the one derivation the owner has
 * ruled must feed every surface — two independent implementations of "do these names read alike"
 * have already produced two separate live bugs neither a count nor a class name would have caught.
 * Every expectation below is therefore built from that same function, one layer under the page, the
 * same discipline `tests/ward-community-near-duplicate-warning.dom.test.tsx` already holds
 * `community-screen.tsx`'s per-team warning to. If a future edit here recomputed collisions locally
 * instead of reading the shared function, this file's own expectations would move with the
 * component and every assertion would silently keep passing — which is exactly why the sibling
 * suite's own comment calls that shape "not pedantry".
 *
 * ⚠️ **THE POPULATION IS FLOORED, NOT THE FINDINGS.** The very first test below asserts the walked
 * list is non-empty and that BOTH a marked and an unmarked team exist, before anything else in this
 * file is trusted — a seed with no collisions, or with nothing but collisions, would make the
 * biconditional test pass vacuously over an empty side.
 */

const TEAM_ROUTE_PREFIX = "/bedchart/community/";

function renderGateway() {
  return render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <CommunityIndex />
    </WardFlowProvider>,
  );
}

/** The shared derivation, indexed by name — read fresh in every test rather than cached at module
 *  scope, so a test can never accidentally compare the page against a stale snapshot of itself. */
function collisionByName(): Map<string, CommunityNameCollision> {
  const map = new Map<string, CommunityNameCollision>();
  for (const collision of communityNameCollisions()) {
    for (const entry of collision.names) map.set(entry.name, collision);
  }
  return map;
}

function idFromHref(href: string | null): string {
  expect(href, "a team link has no href at all").not.toBeNull();
  expect(href?.startsWith(TEAM_ROUTE_PREFIX), `"${href}" is not a community team route`).toBe(true);
  return decodeURIComponent((href as string).slice(TEAM_ROUTE_PREFIX.length));
}

describe("Community gateway — the floor this whole file stands on", () => {
  it("has team pages to walk, and both a marked and an unmarked team exist among them", () => {
    expect(COMMUNITY_TEAM_PAGES.length, "there are no community team pages to walk").toBeGreaterThan(40);

    const collisions = collisionByName();
    const marked = COMMUNITY_TEAM_PAGES.filter((team) => collisions.has(team.name));
    const unmarked = COMMUNITY_TEAM_PAGES.filter((team) => !collisions.has(team.name));

    expect(
      marked.length,
      "no team's name collides with another — the marker side of every test below is vacuous",
    ).toBeGreaterThan(3);
    expect(
      unmarked.length,
      "every team's name collides with another — the unmarked side of every test below is vacuous",
    ).toBeGreaterThan(10);
  });
});

describe("Community gateway — every derived team is reachable, exactly once", () => {
  it("links every team COMMUNITY_TEAM_PAGES names, with no team missing and none doubled", () => {
    renderGateway();
    const anchors = screen.getAllByTestId("community-index-link");
    expect(anchors.length, "the gateway rendered no team links at all").toBeGreaterThan(0);

    const ids = anchors.map((anchor) => idFromHref(anchor.getAttribute("href")));
    const expected = COMMUNITY_TEAM_PAGES.map((team) => team.id);

    expect(new Set(ids).size, "a team is linked more than once").toBe(ids.length);
    expect([...ids].sort()).toEqual([...expected].sort());
  });
});

describe("Community gateway — the reads-alike marker, exactly where the shared derivation says", () => {
  it("marks a team's row when its name collides and only when its name collides", () => {
    renderGateway();
    const collisions = collisionByName();
    const anchors = screen.getAllByTestId("community-index-link");
    expect(anchors.length).toBeGreaterThan(0);

    const missing: string[] = [];
    const spurious: string[] = [];

    for (const anchor of anchors) {
      const row = anchor.closest("li");
      expect(row, "a team link does not sit inside a row").not.toBeNull();
      const name = (anchor.textContent ?? "").trim();
      const hasMarker = row!.querySelector('[data-testid="community-gateway-reads-alike"]') !== null;
      const shouldHaveMarker = collisions.has(name);
      if (shouldHaveMarker && !hasMarker) missing.push(name);
      if (!shouldHaveMarker && hasMarker) spurious.push(name);
    }

    expect(missing, "these teams DO collide by the shared derivation but their row carries no marker").toEqual([]);
    expect(
      spurious,
      "these teams do NOT collide by the shared derivation but their row carries a marker anyway",
    ).toEqual([]);
  });

  it("never phrases the marker as identity, and always asks the reader to check rather than assume", () => {
    renderGateway();
    const markers = screen.getAllByTestId("community-gateway-reads-alike");
    expect(
      markers.length,
      "no marker rendered at all — the floor test above says some team must collide",
    ).toBeGreaterThan(0);

    const forbidden = [/did you mean/i, /\bsame team\b/i, /\bsame service\b/i, /duplicate of/i, /\bmerg(e|ed|ing)\b/i];
    for (const marker of markers) {
      const text = marker.textContent ?? "";
      for (const pattern of forbidden) {
        expect(text, `marker text "${text}" uses merge-implying language`).not.toMatch(pattern);
      }
      expectSays(text.toLowerCase(), "the near-duplicate warning", ["the right one", "right team"]);
    }
  });

  it("renders the marker as a real <button>, a sibling of the row link rather than nested inside it", () => {
    renderGateway();
    const markers = screen.getAllByTestId("community-gateway-reads-alike");
    expect(markers.length).toBeGreaterThan(0);
    for (const marker of markers) {
      expect(marker.tagName).toBe("BUTTON");
      expect(marker.getAttribute("type")).toBe("button");
      expect(marker.closest("a"), "a reads-alike marker sits inside an anchor").toBeNull();
    }
  });
});

describe("Community gateway — an unmarked name is stated, in words, as no guarantee of uniqueness", () => {
  it("says on the page that a name without the marker may still not be unique", () => {
    renderGateway();
    const main = screen.getByRole("main").textContent ?? "";
    expect(main).toContain("not a guarantee");
    expect(main.toLowerCase()).toContain("appears only once");
    // The rule the page states is never that a name IS unique absent a marker, so the same page
    // must not also claim the marker's absence proves uniqueness anywhere else on it.
    expect(main.toLowerCase()).not.toContain("guarantees it is unique");
  });
});

describe("Community gateway — live search narrows to exactly the matching set", () => {
  it("shows exactly the teams matching name, service, or catchment suburb text, live, with a truthful visible count", () => {
    renderGateway();
    const sampleWord = COMMUNITY_TEAM_PAGES[0].name.split(" ")[0].toLowerCase();
    const clinicKey = (name: string) =>
      name
        .toLowerCase()
        .replace(/[^a-z0-9]+/gu, " ")
        .trim();
    const suburbByClinicKey = new Map<string, Set<string>>();
    for (const row of S2015_CATCHMENT_ROWS) {
      for (const clinic of parseFollowUpClinicSet(row.followUpClinicVerbatim)) {
        const key = clinicKey(clinic);
        if (!key) continue;
        const set = suburbByClinicKey.get(key) ?? new Set<string>();
        set.add(row.suburb);
        suburbByClinicKey.set(key, set);
      }
    }
    const expectedNames = COMMUNITY_TEAM_PAGES.filter((team) => {
      const mapping = mapClinicToServiceAndHospital(team.name);
      const suburbs = suburbByClinicKey.get(clinicKey(team.name));
      const haystack = [team.name, mapping.code, mapping.name, mapping.displayName, ...(suburbs ? [...suburbs] : [])]
        .join(" ")
        .toLowerCase();
      return haystack.includes(sampleWord);
    }).map((team) => team.name);
    expect(expectedNames.length, "the sampled search term matches nothing — this test proves nothing").toBeGreaterThan(
      0,
    );

    fireEvent.change(screen.getByRole("searchbox", { name: "Suburb or postcode" }), { target: { value: sampleWord } });

    // Every name stays; the matching ones stay solid.
    expect(screen.getAllByTestId("community-index-link")).toHaveLength(COMMUNITY_TEAM_PAGES.length);
    const anchors = solidTeamLinks();
    const shownNames = anchors.map((anchor) => (anchor.textContent ?? "").trim());
    expect([...shownNames].sort()).toEqual([...expectedNames].sort());

    const resultLine = screen.getByTestId("community-gateway-result-line");
    expect(resultLine.textContent ?? "").toContain(String(expectedNames.length));
  });

  it("narrows further to teams in the selected health service", () => {
    renderGateway();
    // v6 (7 Oct 2026): the service filter is a segmented control, one radio per service.
    fireEvent.click(
      within(screen.getByRole("radiogroup", { name: "Filter team names" })).getByRole("radio", { name: /^East/ }),
    );

    expect(screen.getAllByTestId("community-index-link")).toHaveLength(COMMUNITY_TEAM_PAGES.length);
    const anchors = solidTeamLinks();
    expect(anchors.length).toBe(16);
    for (const anchor of anchors) {
      const name = (anchor.textContent ?? "").trim();
      expect(mapClinicToServiceAndHospital(name).code).toBe("EMHS");
    }
  });
});

describe("Community gateway — the letter jump rail", () => {
  it("moves focus to a present letter's own heading, and disables an absent letter with a spoken reason", () => {
    renderGateway();
    const presentLetters = new Set(COMMUNITY_TEAM_PAGES.map((team) => team.name.charAt(0).toUpperCase()));
    const [enabledLetter] = [...presentLetters];
    expect(enabledLetter, "no letter is present at all").toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: enabledLetter }));
    const heading = screen.getByRole("heading", { level: 2, name: enabledLetter });
    expect(document.activeElement).toBe(heading);

    const missingLetter = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").find((letter) => !presentLetters.has(letter));
    if (missingLetter) {
      // Since 2026-09-16 an empty letter is aria-disabled (still focusable) with its reason spoken,
      // not natively disabled — see community-index.tsx and ward-community-az-rail-accessible-disabled.
      const rail = screen.getByRole("navigation", { name: "Jump to letter" });
      const disabledButton = within(rail)
        .getAllByRole("button")
        .find((button) => button.textContent?.startsWith(missingLetter));
      expect(disabledButton, `no rail button for ${missingLetter}`).toBeDefined();
      if (!disabledButton) return;
      expect(disabledButton).toHaveAttribute("aria-disabled", "true");
      expect(disabledButton).not.toBeDisabled();
      expect(disabledButton).toHaveAccessibleDescription("No teams under this letter");
      // F14 (Opus adversarial review, 2026-09-17): the reason span used to sit INSIDE the button,
      // so it was folded into the accessible NAME too and announced a second time. The button's
      // name must be exactly what it visibly shows — the letter alone — never the letter plus its
      // now-doubled description.
      expect(disabledButton).toHaveAccessibleName(missingLetter);
    }
  });
});

describe("Community gateway — the family panel lists exactly the shared derivation's collisions", () => {
  it("links every colliding name once in the family panel, and no non-colliding name at all", () => {
    renderGateway();
    const collisions = communityNameCollisions();
    const expectedNames = collisions.flatMap((family) => family.names.map((entry) => entry.name));
    expect(expectedNames.length, "the shared derivation found no collisions to compare").toBeGreaterThan(3);

    const familyLinks = screen.getAllByTestId("community-gateway-family-link");
    const familyNames = familyLinks.map((link) => (link.textContent ?? "").trim());

    expect([...familyNames].sort()).toEqual([...expectedNames].sort());
  });
});

describe("Community gateway — accessible plumbing the brief specifically asks for", () => {
  it('focuses the search field when "/" is pressed anywhere on the page', () => {
    renderGateway();
    const input = screen.getByRole("searchbox", { name: "Suburb or postcode" });
    fireEvent.keyDown(document, { key: "/" });
    expect(document.activeElement).toBe(input);
  });

  /*
   * ⚠️ THE COMPETING HANDLER THIS SUITE EXISTS FOR. `WardGlobalSearch` binds the SAME "/" shortcut
   * on `window` (`ward-global-search.tsx`), and every real `/community` route mounts both it (in
   * `WardChromeHeader`) and this page's own field side by side. A keydown dispatched on `document`
   * bubbles to `window` afterwards, so before `community-index.tsx` called `stopPropagation()`,
   * the header's handler ran a moment later, read the keydown's ORIGINAL target (never this field,
   * since a target does not change when focus moves mid-event) and refocused ITS OWN input —
   * silently undoing the line above. `document.activeElement` ended up as the header's field, not
   * this one, even though the page renders a `[/]` hint beside its own field and this page's
   * handler ran first. Rendering `CommunityIndex` alone (as `renderGateway()` above does) cannot
   * catch that: there is no second handler in the tree to race against.
   */
  it("keeps this page's own field focused on \"/\" even with the header's global search mounted alongside it", () => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <WardGlobalSearch movements={wardMovements} patients={wardPatients} units={allUnits()} scope="Community" />
        <CommunityIndex />
      </WardFlowProvider>,
    );

    const communityInput = screen.getByRole("searchbox", { name: "Suburb or postcode" });
    const headerInput = screen.getByTestId("ward-global-search-input");
    // Start from neither field focused, so the assertion below cannot pass merely because one
    // already happened to hold focus before the key was pressed.
    document.body.focus();
    expect(document.activeElement).not.toBe(communityInput);
    expect(document.activeElement).not.toBe(headerInput);

    fireEvent.keyDown(document, { key: "/" });

    expect(document.activeElement).toBe(communityInput);
    expect(document.activeElement).not.toBe(headerInput);
  });

  it("marks the result line as a polite live region", () => {
    renderGateway();
    expect(screen.getByTestId("community-gateway-result-line")).toHaveAttribute("aria-live", "polite");
  });

  it("gives every letter heading a real level-2 heading role with tabindex -1", () => {
    renderGateway();
    const headings = screen.getAllByRole("heading", { level: 2 });
    const letterHeadings = headings.filter((heading) => /^[A-Z]\d+ teams?$/.test((heading.textContent ?? "").trim()));
    expect(letterHeadings.length).toBeGreaterThan(0);
    for (const heading of letterHeadings) {
      expect(heading).toHaveAttribute("tabindex", "-1");
    }
  });
});

describe("Community gateway — a way in, not a caseload: no row carries anything but the team's name", () => {
  /**
   * ⚠️ THIS GUARD EXISTS BECAUSE THE PROPERTY WAS COMPLETELY UNGUARDED AND THREE RED TESTS SAID
   * OTHERWISE.
   *
   * The page states, in the owner's own recorded constraint, that it is "a way in, not a caseload —
   * no counts of people, no discharges and nothing about who a team is following up". On 2026-09-05
   * a fabricated `— 7 patients currently open` was rendered on every one of the 65 rows, twice:
   *
   *   INSIDE the team's link   -> 3 assertions went red, and NOT ONE of them was about caseloads.
   *                               They read a team's name out of the link's `textContent`, so the
   *                               injected words corrupted the NAME and were reported as
   *                               collision-marker errors. Three reds that look exactly like
   *                               coverage and are not.
   *   OUTSIDE the link         -> 69 tests across SIX files passed. The mutant survived.
   *
   * So the only thing standing between this page and a fabricated caseload figure was where the
   * text happened to be nested. Move it one element sideways and nothing in the repository noticed.
   *
   * The assertion below is therefore about the WHOLE ROW rather than about any wording: strip the
   * reads-alike marker's own text, and what remains must be the team's name and nothing else. That
   * catches a caseload count, a discharge figure, a follow-up status, a stray date — anything
   * smuggled onto a row — without pinning a class, a sentence or a DOM shape, so a restyle cannot
   * make it go red.
   */
  it("renders the team's name and the marker, and nothing else, on every row", () => {
    renderGateway();
    const links = screen.getAllByTestId("community-index-link");
    expect(links.length, "no team rows rendered — this guard would be vacuous").toBeGreaterThan(0);

    let rowsChecked = 0;
    for (const link of links) {
      const row = link.closest("li");
      expect(row, "a team link is not inside a row element").not.toBeNull();
      if (row === null) continue;

      // The marker is a real button and legitimately carries its own words ("reads like N others").
      // v6 (7 Oct 2026): a row also carries catchment facts, each in a `data-row-detail` cell: the
      // health service code, how many catchment suburbs name the team, and "No marker". Each is
      // checked to be exactly that fact before it is set aside; everything else must be the name.
      const name = (link.textContent ?? "").trim();
      const clone = row.cloneNode(true) as HTMLElement;
      for (const button of Array.from(clone.querySelectorAll("button"))) button.remove();
      for (const detail of Array.from(clone.querySelectorAll<HTMLElement>("[data-row-detail]"))) {
        const kind = detail.dataset.rowDetail;
        const text = (detail.textContent ?? "").trim();
        if (kind === "service")
          expect(text, `service cell on "${name}"`).toBe(mapClinicToServiceAndHospital(name).code);
        else if (kind === "suburbs") expect(text, `suburb cell on "${name}"`).toMatch(/^\d+$/u);
        else
          expect(kind === "no-marker" && text === "No marker", `unexpected row detail "${kind}" on "${name}"`).toBe(
            true,
          );
        detail.remove();
      }
      const rowText = clone.textContent ?? "";

      expect(
        rowText.replace(/\s+/gu, " ").trim(),
        `the row for "${name}" carries text beyond the team's name and the reads-alike marker. ` +
          `This page is a way in, not a caseload: no counts of people, no discharges, nothing about ` +
          `who a team is following up.`,
      ).toBe(name.replace(/\s+/gu, " ").trim());
      rowsChecked += 1;
    }
    expect(rowsChecked, "no row was actually inspected").toBeGreaterThan(0);
  });

  it("renders no digit anywhere in the team list except inside a reads-alike marker", () => {
    /*
     * The second direction, and the cheaper one to reason about: a caseload figure is a NUMBER.
     * The only numbers this list may legitimately show are the marker's own group sizes, which sit
     * inside a button. A digit anywhere else in the list is a figure about people, and there is no
     * figure about people this page is allowed to hold.
     */
    renderGateway();
    const links = screen.getAllByTestId("community-index-link");
    expect(links.length, "no team rows rendered — this guard would be vacuous").toBeGreaterThan(0);
    for (const link of links) {
      const row = link.closest("li");
      if (row === null) continue;
      for (const button of Array.from(row.querySelectorAll("button"))) button.remove();
      // v6 (7 Oct 2026): the one other number is the catchment-suburb cell, checked above to hold
      // only that count; it is a figure about places, not people.
      for (const cell of Array.from(row.querySelectorAll('[data-row-detail="suburbs"]'))) cell.remove();
      expect(
        row.textContent ?? "",
        `a digit appears on the row for "${link.textContent}" outside the reads-alike marker`,
      ).not.toMatch(/\d/u);
    }
  });
});

describe("Community gateway — recently opened strip", () => {
  it("shows visited source teams in recently opened strip", () => {
    const team = COMMUNITY_TEAM_PAGES[0]!;
    window.localStorage.setItem("ward-community-gateway-recent", JSON.stringify([team.name, "Not a source team"]));
    try {
      renderGateway();
      const recentLinks = screen.getAllByTestId("community-gateway-recent-link");
      expect(recentLinks).toHaveLength(1);
      expect(recentLinks[0]).toHaveTextContent(team.name);
    } finally {
      window.localStorage.removeItem("ward-community-gateway-recent");
    }
  });
});

describe("Community gateway — directory header layout and service filtering", () => {
  it("filters by health service and updates results count", () => {
    renderGateway();
    const resultLine = screen.getByTestId("community-gateway-result-line");
    // v6 (7 Oct 2026): the line reads "N of M synthetic team names" and the filter is a segmented control.
    // Core pages review (approved 31 Oct 2026): the line shows only while a filter narrows the list;
    // the heading already carries the whole count.
    expect(resultLine.textContent).toBe("");

    const serviceGroup = screen.getByRole("radiogroup", { name: "Filter team names" });
    fireEvent.click(within(serviceGroup).getByRole("radio", { name: /^North/ }));

    expect(resultLine).toHaveTextContent("6 of 64 synthetic team names, all names stay");
    expect(solidTeamLinks()).toHaveLength(6);
    expect(screen.getAllByTestId("community-index-link")).toHaveLength(64);

    const resetBtn = screen.getByRole("button", { name: /reset all search and filter/i });
    expect(resetBtn).toBeInTheDocument();

    fireEvent.click(resetBtn);
    expect(within(serviceGroup).getByRole("radio", { name: /^All/ })).toHaveAttribute("aria-checked", "true");
    expect(resultLine.textContent).toBe("");
  });

  it("shows the reset button when search or filter is active, and resets on click", () => {
    renderGateway();
    expect(screen.queryByRole("button", { name: /reset all search and filter/i })).toBeNull();

    const searchInput = screen.getByRole("searchbox", { name: "Suburb or postcode" });
    fireEvent.change(searchInput, { target: { value: "test" } });

    const resetBtn = screen.getByRole("button", { name: /reset all search and filter/i });
    expect(resetBtn).toBeInTheDocument();

    fireEvent.click(resetBtn);
    expect(searchInput).toHaveValue("");
    expect(screen.queryByRole("button", { name: /reset all search and filter/i })).toBeNull();
  });
});
