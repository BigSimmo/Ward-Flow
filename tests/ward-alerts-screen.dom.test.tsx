import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { AlertsScreen } from "@/components/ward-management/alerts/alerts-screen";
import { useWardFlow, WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { alertKindOf, escalationAppliesTo } from "@/components/ward-management/alerts/alerts-model";
import {
  buildActionInbox,
  eligibleCandidatesAmong,
  isOpen,
  type InboxItem,
} from "@/components/ward-management/ward-derivations";
import { INBOX_CATEGORIES, seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { activeTaskItems, bedAgreedPullInboxItems, taskItems } from "@/components/ward-management/ward-act-now-items";
import { wardPlannedAdmissions } from "@/components/ward-management/ward-admissions-seed";
import { wardMovements } from "@/components/ward-management/ward-movements";
import { allUnits, NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { acceptedPullTaskRows, alertsNowFigures } from "@/components/ward-management/ward-alerts-figures";
import { acceptedReferralsAwaitingPull } from "@/components/ward-management/referrals/accepted-awaiting-pull";
import { openAlertKindGroups } from "./helpers/alerts-kind-groups";

/**
 * **THE ALERTS SCREEN — and the tests are mostly about what it says when nothing is firing.**
 *
 * 🔴 Ward Lead's ruling, 2026-09-12: **an empty alerts screen must never say "nothing is wrong".**
 * That is a clinical claim about the whole service, made by a screen that checks a handful of
 * conditions against one fixture. It says **what it looked at and found none of** — by name, per
 * section, whether the section is empty or not.
 *
 * ⚠️ **And the hazard the ruling exists for: a coordinator acts on what is loudest.** A screen
 * somebody opens four times and finds blank is one they stop opening, and the fifth time is the one
 * that matters. **A screen that names its conditions and reports on all of them is still worth
 * opening when most are empty. One that says "all clear" is not.**
 */

const NOW = NOW_ANCHOR;

// The router's query, as `useSearchParams` gives it. Empty unless a test sets it.
const address = { query: "" };
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useSearchParams: () => new URLSearchParams(address.query),
}));

function renderScreen() {
  return render(
    <WardFlowProvider initialNow={NOW}>
      <AlertsScreen />
    </WardFlowProvider>,
  );
}

/**
 * 🔴 **COUNTED BY ID PREFIX, NEVER BY `kind`.** Every member of `INBOX_CATEGORIES` carries
 * `kind: "fact"` — measured — so `items.filter((i) => i.kind === "legal_timing_breached")` matches
 * **zero items on any data, forever**. The build contract for this screen proposed exactly that
 * filter as its catcher: it would have passed against a screen rendering nothing and against a
 * screen rendering garbage, both green.
 *
 * Filtered to `isOpen` — matching `AlertsScreen`'s own call — so this helper cannot silently
 * diverge from the screen it is meant to be checking; see
 * `tests/ward-alerts-open-movements-only.dom.test.tsx` for the case that scoping fixes.
 */
function countInCategory(category: keyof typeof INBOX_CATEGORIES): number {
  const prefix = INBOX_CATEGORIES[category].idPrefix;
  return buildActionInbox(wardMovements.filter(isOpen), NOW, allUnits()).filter((item) => item.id.startsWith(prefix))
    .length;
}

/** Every condition this screen claims to watch, by its name in the hero's Checking list. */
const CONDITIONS = [
  "Legal form end time passed",
  "Multiple wards declined",
  "Unsuitable destination",
  "Pull expired",
  "Transport delayed",
  "Target overdue",
  "Triage waiting",
  "ED over a day",
  "Override recorded",
] as const;

/**
 * The hero's Checking list. Alerts redesign (Josh, 31 Oct 2026): the strip is one chip ("6 flagged ·
 * 7 clear") that opens the full list in place, so the chip is opened first when the list is closed.
 */
function checkingList() {
  const open = screen.queryByRole("list", { name: "Conditions checked" });
  if (open) return open;
  fireEvent.click(screen.getByRole("button", { name: /^\d+ flagged of \d+ checks, open Checking$/u }));
  return screen.getByRole("list", { name: "Conditions checked" });
}

describe("the Alerts screen reports on every condition it watches, firing or not", () => {
  // 16 Nov walk: the printed list says when it was printed at the top as well as at the foot.
  it("heads the list with a print-only Printed by line, before the hero", () => {
    renderScreen();
    const stamp = screen.getByTestId("ward-alerts-print-stamp");
    expect(stamp.textContent).toMatch(/^Printed by .+ board time/u);
    expect(stamp.closest("main")?.firstElementChild).toBe(stamp);
  });

  it("retains visible wording in acknowledged alert action names", () => {
    renderScreen();
    fireEvent.click(screen.getAllByTestId("ward-alerts-open")[0]!);
    // Audit two #1: Acknowledge is an item in the kit More menu beside Take and Patient page.
    fireEvent.click(screen.getByTestId("alerts-more-actions"));
    fireEvent.click(screen.getByRole("menuitem", { name: /^Acknowledge/ }));
    fireEvent.click(screen.getByTestId("alerts-more-actions"));
    const seen = screen.getByRole("menuitem", { name: /^Seen/ });
    expect(seen).toHaveTextContent("Seen");
    expect(seen).toHaveAttribute("aria-disabled", "true");
    fireEvent.keyDown(seen, { key: "Escape" });
    const take = screen.queryByRole("button", { name: /^Take / });
    if (take) {
      fireEvent.click(take);
      // P019: the owner is offered Hand back (the Alerts redesign's name for Release) in place of the greyed "Yours".
      expect(screen.getByRole("button", { name: /^Hand back / })).toHaveTextContent("Hand back");
    } else {
      // INV-ACTION-148 (14 Nov 2026): a row never taken has nothing to hand back, so it keeps "Yours".
      // Audit three #31: it shows "Yours" as a tag in the drawer head, not a button.
      expect(screen.getAllByText("Yours").length).toBeGreaterThan(0);
    }
  });

  it("renders every named condition, including the ones with nothing to show", () => {
    renderScreen();
    for (const condition of CONDITIONS) {
      expect(
        within(checkingList()).getByRole("listitem", { name: condition }),
        `"${condition}" is not on the screen. A condition that appears only when it fires makes an ` +
          `empty screen claim a completeness it does not have: the reader cannot tell "checked and ` +
          `clear" from "not checked at all".`,
      ).toBeInTheDocument();
    }
  });

  /**
   * 🔴 **THE ASSERTION THIS SCREEN EXISTS FOR.** Three of its conditions are legitimately empty on
   * today's fixture, and the tempting summary for that state is "all clear" — which is a claim
   * about the service, not about the SEVEN things this screen measured. ⚠️ This said FOUR, as did
   * two sentences in the screen itself. 🔴 The screen has always rendered seven and the CONDITIONS
   * array in this very file lists seven — and when the screen's two were corrected, this one was
   * left standing, because the report that found them named those two. **Fixing the instances a
   * report shows you and calling that the set is the defect underneath half of tonight's
   * findings.**
   */
  it("never tells a coordinator that nothing is wrong", () => {
    const { container } = renderScreen();
    const text = container.textContent ?? "";

    for (const forbidden of [/all clear/iu, /nothing is wrong/iu, /no alerts/iu, /everything is fine/iu]) {
      expect(
        text,
        `the screen says something matching ${forbidden} — a claim about the whole service, made by a ` +
          `screen that checked a handful of conditions against one fixture`,
      ).not.toMatch(forbidden);
    }
  });

  /**
   * ⚠️ **THE SCOPE SENTENCE MUST SURVIVE THE ROWS ARRIVING.** This project has a recorded defect
   * where the honest qualifier lived in an empty state and vanished exactly when the list filled —
   * so the reader lost the only statement of scope at the moment there was something to misread.
   *
   * 🔴 **So this asserts it on a POPULATED section**, not an empty one, and floors itself on that
   * population being non-empty first.
   */
  it("keeps each condition's scope sentence when that condition has rows", () => {
    const populated = countInCategory("transport_awaiting_departure");
    expect(
      populated,
      "no transport row in the fixture — this test would assert the scope sentence on an EMPTY " +
        "section, which is the one case it is not about",
    ).toBeGreaterThan(0);

    renderScreen();
    const section = within(checkingList()).getByRole("listitem", { name: "Transport delayed" });

    expect(
      within(section).getByText(/Watches accepted transport legs/u),
      "the scope sentence is gone now that the section has rows — the qualifier lived in the empty " +
        "state and vanished when there was finally something to qualify",
    ).toBeInTheDocument();
  });

  /**
   * 🔴 **THE UNBUILDABLE CONDITION IS VISIBLE AS A GAP, NOT ABSENT.** The design carries a
   * "handover sheet due" alert and nothing in this model records when a shift hands over — no
   * deadline, no timestamp, no condition, and therefore no catcher. **Silently omitting it would
   * let an empty screen imply it had checked.**
   */
  it("says out loud that it cannot watch handover sheets", () => {
    renderScreen();
    const section = within(checkingList()).getByRole("listitem", { name: "Not checked: handover sheets" });

    expect(section).toHaveTextContent(/handover/iu);
    expect(
      section,
      "the screen names handover sheets without saying WHY it cannot watch them, so a reader cannot " +
        "tell a missing feature from a missing fact",
    ).toHaveTextContent(/records when a shift hands over/u);
  });

  /**
   * The override section reports twice, and the second half outlives the first: the fixture has
   * zero overrides today, but the record does not retain a prior gate verdict even if it had one.
   * A reader who saw only "none recorded" would assume the row works and has no data.
   */
  it("states the override record's prior-gate absence and retained record facts", () => {
    renderScreen();
    const section = within(checkingList()).getByRole("listitem", { name: "Override recorded" });
    expect(section).toHaveTextContent(/who, when, which fixed reason and which wards/u);
    expect(section).toHaveTextContent(/does not retain a prior gate verdict/u);
  });

  /**
   * ⚠️ **THE ANTI-VACUITY FLOOR FOR THE WHOLE FILE.** Every assertion above reads a screen rendered
   * from the shared fixture. If that fixture ever renders nothing at all, the tests above pass over
   * an empty page — so this proves the screen actually drew rows, using a count derived the only
   * way that discriminates a category.
   */
  it("actually rendered the fixture's rows, so the assertions above are not over an empty page", () => {
    const rows =
      countInCategory("bed_pull_expired") +
      // Mechanism review item 6: the sample day's closed ward flags each person it accepted.
      (() => {
        const seed = seedWardFlowState();
        return buildActionInbox(seed.movements.filter(isOpen), NOW, seed.units).filter((item) =>
          item.id.startsWith(INBOX_CATEGORIES.accepted_ward_closed.idPrefix),
        ).length;
      })() +
      countInCategory("destinations_declined") +
      countInCategory("transport_awaiting_departure") +
      // Clinical owner ruling (14 Oct 2026): no eligible bed notifies the bed coordinator.
      countInCategory("no_eligible_bed") +
      // P068: a booked job past its booking estimate (WF-015 since feature 25's Delayed demo, 9 Nov 2026).
      countInCategory("transport_booking_estimate_passed") +
      // D-221: a late arrival (WF-015 on the seed) and a diverted journey are act now rows.
      countInCategory("arrival_late") +
      countInCategory("transport_diverted") +
      // K9 (Josh, 5 Dec 2026): a ward's yes to Ask wards with no bed pulled is an act now row.
      bedAgreedPullInboxItems(seedWardFlowState()).length +
      // Planned admissions past their expected arrival (stream D) also draw a row.
      buildActionInbox([], NOW, allUnits(), { plannedAdmissions: wardPlannedAdmissions }).length +
      // L1 (site review, 12 Oct 2026): the arrival and discharge notification rows the Tasks badge
      // counts are on Alerts too, so the two agree.
      taskItems(seedWardFlowState(), NOW).filter(
        (item) =>
          item.id.startsWith(INBOX_CATEGORIES.support_notification_arrival.idPrefix) ||
          item.id.startsWith(INBOX_CATEGORIES.support_notification_discharge.idPrefix),
      ).length;
    expect(rows, "no inbox row in the fixture — every assertion in this file would be vacuous").toBeGreaterThan(0);

    const { container } = renderScreen();
    // Alerts redesign (point 17): runs of one kind are group rows; each alert keeps its own row inside.
    openAlertKindGroups(container);
    /*
     * 🔴 THIS USED TO ASSERT THE FIXTURE HAD ROWS AND THEN CHECK ONLY THAT THE PAGE EXISTED.
     * Deleting the row-rendering branch from `Condition` left every test in this file green — the
     * headings render, the forbidden phrases stay absent, the scope sentence is still there, and
     * the page id is still in the document. **A floor that measures the FIXTURE and not the DOM is
     * not a floor.** Found by an adversarial read.
     */
    // P25 (D-373): an alert folded under its record's lead row is one "Also" button, so rows plus
    // those buttons still add up to every alert in the fixture.
    const renderedRows = container.querySelectorAll("li[data-tone], [data-testid='ward-alerts-linked-also'] button");
    expect(
      renderedRows.length,
      "the screen drew no alert row at all, so every assertion in this file is over a page with no " + "alerts on it",
    ).toBe(rows);
    const triage = within(checkingList()).getByRole("listitem", { name: "Triage waiting" });
    expect(triage).toHaveTextContent(/\d+ of \d+ referrals have never been triaged/u);
  });
});

describe("Alerts v10 pass (10 Oct 2026)", () => {
  it("highlights by dimming the other rows by colour, keeps every row, and edges act now rows", () => {
    renderScreen();
    const rows = () => document.querySelectorAll("[data-alert-id]");
    const before = rows().length;
    expect(before).toBeGreaterThan(0);
    for (const row of document.querySelectorAll('[data-alert-id][data-act="true"]')) {
      expect(row.getAttribute("data-tone")).not.toBeNull();
    }
    // A checked condition highlights (4 Nov 2026: the hero no longer repeats the figures, AL2).
    fireEvent.click(within(checkingList()).getByRole("button", { name: /No eligible bed/u }));
    expect(rows().length).toBe(before);
    const lit = document.querySelectorAll('[data-alert-id][data-highlighted="true"]').length;
    expect(lit).toBeGreaterThan(0);
    // Every other row dims, except an act now row, which never fades (safety rule 4).
    for (const row of rows()) {
      if (row.getAttribute("data-highlighted") === "true") continue;
      expect(row.getAttribute("data-dim") === "true" || row.getAttribute("data-act") === "true").toBe(true);
    }
    expect(screen.getByText(new RegExp(`^${lit} of \\d+ highlighted, all rows stay$`))).toBeInTheDocument();
  });

  it("names the condition it does not check instead of a bare count, and never says All clear", () => {
    renderScreen();
    expect(within(checkingList()).getByText("Not checked: handover sheets")).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/All clear/i);
  });
});

describe("Alerts owner menu (remaining-pages audit ops-15, 13 Oct 2026; one menu, 31 Oct 2026)", () => {
  // Josh, 31 Oct 2026 (answer 17): the owner menu is the phone's; the desktop uses Arrange by, Owner.
  it("names a booking ward in the phone owner menu, never the bare word Ward", () => {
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
      renderScreen();
      const planned = taskItems(seedWardFlowState(), NOW).find((item) => item.plannedAdmission !== undefined);
      expect(planned, "the seed has a planned arrival owned by its booking ward").toBeDefined();
      // The kit Menu, not a browser select (Q36, 4 Nov 2026).
      fireEvent.click(screen.getByRole("button", { name: "Highlight by owner" }));
      const any = screen.getByRole("menuitemradio", { name: /Any owner/u });
      expect(any, "nothing chosen at first").toHaveAttribute("aria-checked", "true");
      const labels = screen
        .getAllByRole("menuitemradio")
        .filter((option) => option !== any)
        .map((option) => option.textContent ?? "");
      expect(labels.length).toBeGreaterThan(0);
      expect(labels.some((label) => label.includes(planned!.owner))).toBe(true);
      for (const label of labels) expect(label.replace(/\d+/gu, "").trim(), labels.join("|")).not.toBe("Ward");
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("Alerts phone hero (remaining-pages audit ops-14, 13 Oct 2026)", () => {
  // Page tops (Josh, 9 Nov 2026): one hero at every width. Next alert stays the one light button (its
  // phone face reads "Open"); Broadcast is a quiet chip that opens the composer, never a send (P017).
  it("makes Next alert the one primary and keeps Broadcast in More (Q153, DA-046)", () => {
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
      renderScreen();
      const hero = within(screen.getByTestId("ward-alerts-hero"));
      const next = hero.getByTestId("ward-alerts-next-action");
      expect(next).toHaveAccessibleName("Open next");
      expect(hero.getAllByRole("button", { name: "Open next" })).toHaveLength(1);
      // DA-046 (26 Dec 2026): on a phone Broadcast alert is in the More menu by name, not a symbol in the hero.
      expect(hero.queryByTestId("ward-alerts-broadcast")).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "More alert tools" }));
      fireEvent.click(screen.getByRole("menuitem", { name: "Broadcast alert" }));
      expect(screen.getByRole("dialog", { name: "New broadcast" })).toBeInTheDocument();
      // 16 Nov walk: the hero's quiet meta line says how fresh the list is, on the am/pm clock.
      expect(screen.getByTestId("ward-alerts-hero")).toHaveTextContent(/Updated \d{1,2}:\d{2} [ap]m/u);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("Alerts phone Act now filter (page tops, 9 Nov 2026)", () => {
  // #48: the phone's filter row has Act now with the others, so the top's Act now figure is a plain number.
  it("the Act now chip turns the Act now filter on and off", () => {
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
      renderScreen();
      expect(within(screen.getByTestId("ward-alerts-figure-act")).queryByRole("button")).toBeNull();
      const chip = within(screen.getByTestId("ward-alerts-filters")).getByRole("button", { name: /^Act now/u });
      expect(chip).toHaveAttribute("aria-pressed", "false");
      fireEvent.click(chip);
      expect(chip).toHaveAttribute("aria-pressed", "true");
      fireEvent.click(chip);
      expect(chip).toHaveAttribute("aria-pressed", "false");
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("Alerts counts agree (remaining-pages audit ops-3, 13 Oct 2026)", () => {
  it("the Open tab's open count is the Tasks badge's, from the same list with running targets in it", () => {
    // A16-13 (13 Nov 2026): seeded pulls now date from their own ED stay, so the one lapsed pull
    // is an old stay whose acceptance target has already passed. Release the most recent pull
    // instead, whose acceptance target is still running once the bed is let go.
    const lapsed = seedWardFlowState()
      .movements.filter((movement) => movement.stage === "pulled")
      .sort((a, b) => b.openedAt - a.openedAt)
      .map((movement) => ({ movementId: movement.id }))[0];
    expect(lapsed?.movementId, "the seed has a pulled bed").toBeTruthy();
    let world: ReturnType<typeof useWardFlow> | undefined;
    function Probe() {
      world = useWardFlow();
      return null;
    }
    render(
      <WardFlowProvider initialNow={NOW}>
        <AlertsScreen />
        <Probe />
      </WardFlowProvider>,
    );
    // Releasing the lapsed bed starts a running transfer-acceptance target: the case that split them.
    act(() => {
      world!.dispatch({
        type: "RELEASE_PULL",
        role: "coordinator",
        now: NOW,
        movementId: lapsed!.movementId!,
        reason: "patient_no_longer_coming",
      });
    });
    const active = activeTaskItems(world!, NOW);
    expect(active.some((item) => alertKindOf(item.id) === "running")).toBe(true);
    // Q260 (2 Nov 2026): the Tasks list the bell counts is these rows plus one row for each accepted
    // referral with no bed pulled, and a running countdown is listed but not counted. This compared
    // with `active.length` until A9-13 (D-181 item 12) added two such referrals: that only agreed while
    // the seed had exactly one running countdown and one accepted referral.
    const pullRows = acceptedPullTaskRows(
      acceptedReferralsAwaitingPull(world!.referrals, world!.units, world!.movements),
      NOW,
    );
    expect(pullRows.length).toBeGreaterThan(0);
    const badge = alertsNowFigures([...active, ...pullRows], 0).outstanding;
    // Alerts redesign (1 Nov 2026): the band's meta reads "oldest … · n yours", so the Open tab (AL2) carries the open count.
    expect(screen.getByRole("tab", { name: /^Open/u }).textContent?.replace(/\s+/gu, "")).toBe(`Open${badge}`);
  });
});

describe("Escalate only applies to a bed search that is really exhausted (PR #349 review)", () => {
  const units = allUnits();
  const open = wardMovements.filter(isOpen);
  const rowFor = (prefix: string, movementId: string) => ({ id: `${prefix}${movementId}` }) as InboxItem;
  const declinesRow = (id: string) => rowFor(INBOX_CATEGORIES.destinations_declined.idPrefix, id);
  const unsuitableRow = (id: string) => rowFor(INBOX_CATEGORIES.destination_unlawful.idPrefix, id);
  const noBedRow = (id: string) => rowFor(INBOX_CATEGORIES.no_eligible_bed.idPrefix, id);
  const wf009 = open.find((movement) => movement.id === "WF-009")!;
  const wf308 = open.find((movement) => movement.id === "WF-308")!;

  it("is offered for the seed's declined-by-all and no-eligible-bed movements", () => {
    // D-189 items 8(a) and 9(a): the two SJGS wards no longer refuse WF-009 on the invented
    // authorisation flag, so they are eligible until they decline too. Declined by every ward:
    const declinedByAll = {
      ...wf009,
      declines: units.map(
        (unit) =>
          wf009.declines.find((decline) => decline.unitId === unit.id) ?? { ...wf009.declines[0]!, unitId: unit.id },
      ),
    };
    expect(escalationAppliesTo(declinesRow(wf009.id), declinedByAll, units, NOW)).toBe(true);
    expect(escalationAppliesTo(noBedRow(wf308.id), wf308, units, NOW)).toBe(true);
  });

  it("is refused when a ward has already accepted, whichever placement alert is showing", () => {
    const accepted = { ...wf009, acceptedUnitId: units[0]!.id };
    expect(escalationAppliesTo(unsuitableRow(accepted.id), accepted, units, NOW)).toBe(false);
    expect(escalationAppliesTo(declinesRow(accepted.id), accepted, units, NOW)).toBe(false);
  });

  it("is refused for an unsuitable-destination alert even with no ward accepted on the record", () => {
    expect(escalationAppliesTo(unsuitableRow(wf009.id), wf009, units, NOW)).toBe(false);
  });

  it("is refused for three declines while another ward is still eligible", () => {
    const threeDeclines = wf009.declines.slice(0, 3);
    const widenable = open
      .filter((movement) => movement.acceptedUnitId === undefined)
      .map((movement) => ({ ...movement, declines: threeDeclines, escalation: undefined }))
      .find((movement) =>
        eligibleCandidatesAmong(movement, units, NOW, units.length).some((candidate) => candidate.verdict.eligible),
      );
    expect(widenable, "the seed has an open movement with an eligible ward").toBeDefined();
    expect(escalationAppliesTo(declinesRow(widenable!.id), widenable, units, NOW)).toBe(false);
  });

  it("is refused for an alert about something else and for a missing movement", () => {
    const lapsed = taskItems(seedWardFlowState(), NOW).find((item) => alertKindOf(item.id) === "hold")!;
    const lapsedMovement = open.find((movement) => movement.id === lapsed.movementId);
    expect(escalationAppliesTo(lapsed, lapsedMovement, units, NOW)).toBe(false);
    expect(escalationAppliesTo(noBedRow(wf308.id), undefined, units, NOW)).toBe(false);
  });
});

describe("Josh review (4 Nov 2026): the side panel opens on the patient header", () => {
  it("draws no first-in-line note above the alert, chosen or not", () => {
    renderScreen();
    expect(screen.queryByTestId("ward-alerts-first-in-line")).not.toBeInTheDocument();
    fireEvent.click(screen.getAllByTestId("ward-alerts-open").at(-1)!);
    expect(screen.queryByTestId("ward-alerts-first-in-line")).not.toBeInTheDocument();
  });
});

describe("opening a chosen alert from the drawer (change 7, D-77)", () => {
  it("chooses the alert named in the address and opens its release sheet with focus inside it", async () => {
    const inbox = buildActionInbox(wardMovements.filter(isOpen), NOW, allUnits());
    const hold = inbox.find((item) => alertKindOf(item.id) === "hold");
    if (!hold) throw new Error("fixture drifted: the seeded inbox has no expired bed hold");
    // A client-side visit can first render with the previous page's query; it must not use up
    // the address, so the release link that follows still works.
    address.query = "view=list";
    try {
      const { rerender } = renderScreen();
      // Drawer review (6 Nov 2026): no alert is open until the address or a row chooses one.
      expect(screen.queryByRole("combobox", { name: "Reason for release" })).not.toBeInTheDocument();
      address.query = `alert=${encodeURIComponent(hold.id)}&release=1`;
      rerender(
        <WardFlowProvider initialNow={NOW}>
          <AlertsScreen />
        </WardFlowProvider>,
      );
      const reason = await screen.findByRole("combobox", { name: "Reason for release" });
      // r10: the shared release sheet opens with focus inside it, on its title; the reason is one Tab away.
      const sheet = screen.getByTestId("alerts-release-sheet");
      await vi.waitFor(() => expect(sheet).toContainElement(document.activeElement as HTMLElement));
      expect(sheet).toContainElement(reason);
      // CT-19: the reason-gated release names its patient on the button itself.
      const submits = screen
        .getAllByRole("button", { name: /^Release pulled bed/ })
        .filter((button) => button.textContent?.startsWith("Release pulled bed for "));
      expect(submits.length).toBeGreaterThan(0);
      for (const button of submits) expect(button.textContent).toMatch(/^Release pulled bed for \S/);
      expect(screen.queryByRole("button", { name: /^Release bed$/ })).not.toBeInTheDocument();
    } finally {
      address.query = "";
    }
  });
});

describe("Alerts All filter carries no count of its own (U11, 30 Nov 2026)", () => {
  it("names All alone on the desktop row, so its figure never leaves out the notices it lists", () => {
    renderScreen();
    const filters = screen.getByTestId("ward-alerts-filters");
    expect(within(filters).getByRole("button", { name: /^All/u }).textContent?.trim()).toBe("All");
    expect(within(filters).getByRole("button", { name: /^Act now/u }).textContent).toMatch(/\d/u);
  });
});
