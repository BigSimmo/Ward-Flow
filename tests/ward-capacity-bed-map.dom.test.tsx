import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { bedMapWards, groupBedMapWardsByService } from "@/components/ward-management/capacity/bed-map";
import { WF_PHONE_QUERY } from "@/components/wf/use-is-phone";
import { BedMapCards } from "@/components/ward-management/capacity/capacity-bed-map-cards";
import { networkWardRows } from "@/components/ward-management/capacity/capacity-derivations";
import type { CapacityModel } from "@/components/ward-management/capacity/capacity-model";
import { CapacityScreen } from "@/components/ward-management/capacity/capacity-screen";
import { CapacityWardSidebar } from "@/components/ward-management/capacity/capacity-ward-drawer";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState, wardFlowReducer, type WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { BED_RELEASE_BLOCKED_LABEL } from "@/components/ward-management/ward-derivations";
import { bedMapCards, bedMapGroup, bedMapRegion, bedSquares, bedSquaresOf } from "./helpers/capacity-ward-table";

/**
 * Capacity's bed map (`capacity-bed-map-cards.tsx`, the October 2026 redesign): every ward as a
 * card with one square per bed, grouped by health service. The squares are decorative and the
 * card says the same in words; pressing a card opens the ward drawer.
 *
 * Every expected figure is read from `bedMapWards` / `networkWardRows` over the same state the map
 * draws, never hand-written. The old `BedMap` component's hatch, carousel, service shortcuts and
 * per-square links went with the redesign; their cases were retired with it.
 */
type MapState = Pick<WardFlowState, "units" | "bedReleases" | "admissions" | "leaveBeds">;

const seeded = seedWardFlowState();
const seededWards = bedMapWards(seeded.units, [...seeded.bedReleases], seeded.admissions, seeded.leaveBeds);
const seededGroups = groupBedMapWardsByService(seededWards);

/** The three fields of the page model that `BedMapCards` reads, built from the given state. */
function mapModel(state: MapState): CapacityModel {
  const model: Pick<CapacityModel, "mapGroups" | "networkRows" | "notLoaded" | "now"> = {
    mapGroups: groupBedMapWardsByService(
      bedMapWards(state.units, [...state.bedReleases], state.admissions, state.leaveBeds),
    ),
    notLoaded: [],
    networkRows: networkWardRows(state.units, NOW_ANCHOR, state.bedReleases, state.admissions, state.leaveBeds),
    now: NOW_ANCHOR,
  };
  return model as CapacityModel;
}

function renderMap(state: MapState, onSelectWard: (unitId: string) => void = vi.fn()) {
  return render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <BedMapCards model={mapModel(state)} onSelectWard={onSelectWard} highlight={null} onHighlight={vi.fn()} />
    </WardFlowProvider>,
  );
}

function renderScreen() {
  return render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <CapacityScreen />
    </WardFlowProvider>,
  );
}

/** Each ward's card, paired with its derived figures by the group order both share. */
function cardsByWard(groups = seededGroups) {
  return groups.flatMap((group) => {
    if (group.wards.length === 0) return [];
    const section = bedMapGroup(group.service);
    expect(section, `${group.service} has wards but no group on the map`).not.toBeNull();
    const cards = bedMapCards(section!);
    expect(cards, `${group.service} draws a different number of cards than it has wards`).toHaveLength(
      group.wards.length,
    );
    return group.wards.map((ward, index) => ({ ward, card: cards[index]! }));
  });
}

afterEach(() => {
  window.sessionStorage.clear();
});

describe("Capacity bed map — the network's whole bed supply, one square per bed", () => {
  it("has a non-empty population to render, or every assertion below is vacuous", () => {
    expect(seededWards.length).toBeGreaterThan(0);
  });

  /**
   * The map must draw exactly as many squares of each kind as the derivations report, per ward —
   * walked over every real unit, not one hand-picked example. Pulled beds share the occupied
   * square ("In use") since the redesign, and a square coloured by its discharge state (C4) is still
   * an in-use square.
   */
  it("draws exactly as many squares of each kind as bedStates reports, for every ward", () => {
    expect(
      seededWards.reduce((sum, ward) => sum + ward.pulled, 0),
      "no ward has a pulled bed — the pulled half of the occupied squares is untested",
    ).toBeGreaterThan(0);
    renderScreen();
    for (const { ward, card } of cardsByWard()) {
      expect(bedSquaresOf(card, "ready"), ward.unit.id).toHaveLength(ward.ready);
      expect(bedSquaresOf(card, "preparing"), ward.unit.id).toHaveLength(ward.beingMadeReady);
      expect(bedSquaresOf(card, "used"), ward.unit.id).toHaveLength(ward.occupied + ward.pulled);
      expect(bedSquaresOf(card, "closed"), ward.unit.id).toHaveLength(ward.closed);
      expect(bedSquares(card), `${ward.unit.id}: drawn squares do not sum to its ${ward.unit.beds} beds`).toHaveLength(
        ward.unit.beds,
      );
    }
  });

  // D-179 item 8 (Josh, 13 Nov 2026): a bed being made ready is off the ready squares, drawn and said apart.
  it("states every bed still being made ready in words, and draws it apart from the ready squares", () => {
    const preparing = seededWards.filter((ward) => ward.pendingPreparation > 0);
    expect(preparing.length, "no ward has a bed pending preparation — this guard proves nothing").toBeGreaterThan(0);
    renderScreen();
    for (const { ward, card } of cardsByWard()) {
      if (ward.pendingPreparation > 0) {
        expect(card, ward.unit.id).toHaveTextContent(`${ward.pendingPreparation} being made ready`);
      } else {
        expect(card.textContent ?? "", ward.unit.id).not.toMatch(/being made ready/u);
      }
      expect(bedSquaresOf(card, "ready"), ward.unit.id).toHaveLength(ward.ready);
      expect(bedSquaresOf(card, "preparing"), ward.unit.id).toHaveLength(ward.beingMadeReady);
    }
  });

  // Review P4-6: PR C's ready already leaves out a bed being made ready, so the map must not take it
  // off again. A ward with such a bed: its ready squares, its head figure and the drawer agree.
  it("keeps a ward's ready squares equal to its ready figure when a bed is being made ready", () => {
    const ward = seededWards.find((entry) => entry.beingMadeReady > 0);
    expect(ward, "no ward has a bed being made ready — this guard proves nothing").toBeDefined();
    renderScreen();
    const card = bedMapRegion().querySelector<HTMLButtonElement>(`button[data-unit-id="${ward!.unit.id}"]`)!;
    expect(bedSquaresOf(card, "ready")).toHaveLength(ward!.ready);
    expect(bedSquaresOf(card, "preparing")).toHaveLength(ward!.beingMadeReady);
    expect(card.textContent ?? "").toMatch(
      new RegExp(`(^|\\D)${ward!.ready}\\s*ready of ${ward!.unit.beds} beds`, "u"),
    );
    fireEvent.click(card);
    const beds = within(screen.getByTestId("ward-capacity-ward-drawer")).getByRole("region", { name: "Beds now" });
    expect(bedSquaresOf(beds, "ready")).toHaveLength(ward!.ready);
    expect(bedSquaresOf(beds, "preparing")).toHaveLength(ward!.beingMadeReady);
  });

  /**
   * A service with nothing in it is never headed over an empty group. Proved on a MINIMAL synthetic
   * network built for the purpose (WACHS removed). That such a service is also stated in words is
   * pinned in `ward-capacity-network-fold-empty-service.dom.test.tsx`.
   */
  it("never heads an empty service group", () => {
    const withoutWachs = seeded.units.filter((unit) => {
      // WACHS units in today's fixture: Albany, Bunbury, Broome, Geraldton.
      return !["alb-adult-open", "bun-adult-open", "brm-adult-secure", "ger-adult-open"].includes(unit.id);
    });
    expect(withoutWachs.length, "removed too many units — this fixture would be vacuous").toBeLessThan(
      seeded.units.length,
    );
    const groups = groupBedMapWardsByService(bedMapWards(withoutWachs, [...seeded.bedReleases]));
    expect(
      groups.find((group) => group.service === "WACHS")?.wards.length,
      "the synthetic fixture still has a WACHS unit",
    ).toBe(0);

    renderMap({ ...seeded, units: withoutWachs });
    expect(screen.queryByRole("heading", { name: /WACHS/u }), "an empty service must not be headed").toBeNull();
    expect(bedMapGroup("WACHS")).toBeNull();
  });

  /** The other half, against the REAL fixture: today WACHS is not empty, so it is a normal group. */
  it("renders WACHS as a normal heading with real ward cards in today's fixture", () => {
    renderScreen();
    const wachs = seededGroups.find((group) => group.service === "WACHS")!;
    expect(wachs.wards.length, "WACHS has no ward in today's fixture").toBeGreaterThan(0);
    const section = bedMapGroup("WACHS");
    expect(section).not.toBeNull();
    expect(within(section!).getByRole("heading", { name: /WACHS/u })).toBeInTheDocument();
    expect(bedMapCards(section!)).toHaveLength(wachs.wards.length);
  });

  it("names every kind of square in the bed map key, and no Held or Blocked square", () => {
    renderScreen();
    const legend = within(bedMapRegion()).getByLabelText("Bed map key");
    expect(legend.textContent).toBe("ReadyBeing made readyExpected to leave todayIn useClosed");
    // Wave 4 (D-191, ruling 7): the 4 Nov discharge colours (C4) are gone. Held up is said in words
    // on the note line, so the key names no held-up square.
    expect(within(legend).queryByText(new RegExp(`^${BED_RELEASE_BLOCKED_LABEL}$`, "u"))).toBeNull();
    expect(within(legend).queryByText(/Confirmed out|Expected out/u)).toBeNull();
    // "Held" alone means only a bed kept for a patient on leave, which is never a square of its own.
    expect(within(legend).queryByText(/\bHeld\b(?! up)|Blocked/u)).toBeNull();
  });

  it("hides the decorative squares from assistive technology and states each ward's beds in words", () => {
    renderScreen();
    for (const { ward, card } of cardsByWard()) {
      const strip = card.querySelector("i")?.parentElement;
      expect(strip, ward.unit.id).toHaveAttribute("aria-hidden", "true");
      // Wave 4: "1 ready of 20 beds"; occupied and pulled are said on the note line and in the drawer.
      // Since D-179 item 8 (PR C) a bed being made ready is off Ready: the head figure is the ready squares.
      expect(card.textContent ?? "", ward.unit.id).toMatch(
        new RegExp(`${ward.ready}\\s*ready of ${ward.unit.beds} ${ward.unit.beds === 1 ? "bed" : "beds"}`, "u"),
      );
    }
  });

  // Wave 4: the Grid and Rows switch is gone; the same map is on the Overview and the Wards tab.
  // Simplification (26 Nov 2026): off the phone the Wards tab is gone, so only Overview carries the map.
  it.each([/^Overview/u])("keeps occupied separate from pulled on the %s tab's card and ward drawer", (tab) => {
    const ward = seededWards.find((entry) => entry.pulled > 0)!;
    expect(ward, "a pulled bed is needed to distinguish occupied from beds in use").toBeDefined();
    renderScreen();
    fireEvent.click(
      within(screen.getByRole("radiogroup", { name: "Capacity view" })).getByRole("radio", { name: tab }),
    );
    const card = bedMapRegion().querySelector<HTMLButtonElement>(`button[data-unit-id="${ward.unit.id}"]`)!;
    expect(card).toHaveTextContent(`${ward.pulled} pulled`);
    expect(bedSquaresOf(card, "used")).toHaveLength(ward.occupied + ward.pulled);
    fireEvent.click(card);
    const beds = within(screen.getByTestId("ward-capacity-ward-drawer")).getByRole("region", { name: "Beds now" });
    expect(beds).toHaveTextContent(`${ward.occupied} occupied`);
    expect(beds).toHaveTextContent(`${ward.pulled} pulled`);
    expect(bedSquaresOf(beds, "used")).toHaveLength(ward.occupied + ward.pulled);
  });

  /**
   * Capacity issue 5 (Josh, 3 Nov 2026): the bed map shows a zero ready count as the digit 0, the
   * same way it shows every other count. This replaces the 6 Sep 2026 ruling that spelt it "None".
   * Floored on a real ward actually having a zero ready count so the zero branch is exercised.
   */
  it("states a ward's zero ready count as the digit 0, never the word 'none'", () => {
    const zeroReady = seededWards.filter((ward) => ward.ready === 0);
    expect(zeroReady.length, "no ward has a zero ready count — this guard proves nothing").toBeGreaterThan(0);
    renderScreen();
    for (const { ward, card } of cardsByWard()) {
      if (ward.ready !== 0) continue;
      expect(card, ward.unit.id).toHaveTextContent(/\b0\s*ready/u);
      expect(card.textContent ?? "", `${ward.unit.id} still spells zero as a word`).not.toMatch(/none ready/iu);
    }
  });

  it("calls onSelectWard with the ward's own id when its card is pressed", () => {
    const onSelectWard = vi.fn();
    renderMap(seeded, onSelectWard);
    const [{ ward, card }] = cardsByWard();
    fireEvent.click(card);
    expect(onSelectWard).toHaveBeenCalledOnce();
    expect(onSelectWard).toHaveBeenCalledWith(ward.unit.id);
  });

  it("makes every ward card a keyboard-reachable button that opens the ward drawer", async () => {
    renderScreen();
    const user = userEvent.setup();
    const cards = cardsByWard();
    for (const { card } of cards) {
      expect(card.tagName).toBe("BUTTON");
      expect(card).toHaveAttribute("type", "button");
      expect(card).toHaveAttribute("aria-haspopup", "dialog");
    }
    const [{ ward, card }] = cards;
    card.focus();
    await user.keyboard("{Enter}");
    const drawer = screen.getByTestId("ward-capacity-ward-drawer");
    expect(within(drawer).getByRole("link", { name: `Open ${ward.unit.name}` })).toHaveAttribute(
      "href",
      `/bedchart/ward/${ward.unit.id}`,
    );
  });
});

describe("valid capacity observations with ongoing preparation", () => {
  it("draws zero ready squares and states the actual preparation record, without extra squares", () => {
    const state = seedWardFlowState();
    const release = state.bedReleases.find((row) => row.state === "discharged" && row.preparing)!;
    const unit = state.units.find((row) => row.id === release.unitId)!;
    const next = wardFlowReducer(state, {
      type: "CONFIRM_CAPACITY",
      role: "ward",
      now: NOW_ANCHOR,
      unitId: unit.id,
      actingUnitId: unit.id,
      value: 0,
      expectedRevision: unit.allocatable.revision ?? 0,
    });
    expect(next.rejections).toEqual([]);
    const nextWards = bedMapWards(next.units, [...next.bedReleases], next.admissions, next.leaveBeds);
    const ward = nextWards.find((entry) => entry.unit.id === unit.id)!;
    expect(ward.ready).toBe(0);
    expect(ward.pendingPreparation).toBeGreaterThan(0);

    renderMap(next);
    const { card } = cardsByWard(groupBedMapWardsByService(nextWards)).find((entry) => entry.ward.unit.id === unit.id)!;
    expect(bedSquaresOf(card, "ready")).toHaveLength(0);
    expect(bedSquares(card)).toHaveLength(unit.beds);
    expect(card).toHaveTextContent(`${ward.pendingPreparation} being made ready`);
  });

  it("states an arrival awaiting reconciliation in the ward drawer, without a physical overflow square", () => {
    const state = seedWardFlowState();
    const unit = state.units[0]!;
    const observed = { ...unit, arrivalCapacityConflicts: [{ movementId: "SYN-ARRIVAL", at: NOW_ANCHOR }] };
    const [row] = networkWardRows([observed], NOW_ANCHOR, state.bedReleases, state.admissions, state.leaveBeds);
    expect(row!.arrivalCapacityConflicts).toBe(1);

    renderMap({ ...state, units: [observed] });
    expect(bedSquares(bedMapCards()[0]!)).toHaveLength(unit.beds);

    const { container } = render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <CapacityWardSidebar row={row!} onBack={vi.fn()} now={NOW_ANCHOR} />
      </WardFlowProvider>,
    );
    const beds = within(container).getByRole("region", { name: "Beds now" });
    expect(bedSquares(beds)).toHaveLength(unit.beds);
    expect(container).toHaveTextContent("1 arrival(s) awaiting capacity reconciliation.");
  });
});

describe("bed map filters (R2b)", () => {
  it("narrows the map by Age and says how many wards are left, then clears", async () => {
    const user = userEvent.setup();
    renderMap(seeded);
    const filters = screen.getByTestId("capacity-map-filters");
    const total = seededWards.length;
    expect(screen.getByText(new RegExp(`^${total} wards`))).toBeTruthy();
    await user.click(within(filters).getByRole("radio", { name: "Youth" }));
    const youth = seededWards.filter((ward) => ward.unit.cohort === "Youth").length;
    expect(screen.getByText(new RegExp(`^${youth} of ${total} wards`))).toBeTruthy();
    await user.click(screen.getByTestId("capacity-map-filters-clear"));
    expect(screen.getByText(new RegExp(`^${total} wards`))).toBeTruthy();
    expect(screen.queryByTestId("capacity-map-filters-clear")).toBeNull();
  });

  it("opens a phone on the Wards tab, the ready beds view (R2b)", () => {
    vi.spyOn(window, "matchMedia").mockImplementation((query) => ({
      matches: query === WF_PHONE_QUERY,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(() => true),
    }));
    renderScreen();
    expect(within(screen.getByTestId("capacity-tabs")).getByRole("radio", { name: /^Wards/ })).toBeChecked();
    // Item 104 (Josh, 19 Dec 2026): on a phone Age, Bed and Gender fold into one Filter sheet, so the
    // row before the map is the Filter button (beside Has ready), and the switches open from it.
    expect(screen.queryByTestId("capacity-map-filters")).toBeNull();
    const fold = screen.getByTestId("capacity-map-filter-fold");
    expect(fold).toHaveTextContent(/^Filter$/u);
    fireEvent.click(fold);
    const filters = screen.getByTestId("capacity-map-filters");
    fireEvent.click(within(filters).getByRole("radio", { name: "Youth" }));
    expect(screen.getByTestId("capacity-map-filter-fold")).toHaveAttribute("data-on", "true");
  });
});
