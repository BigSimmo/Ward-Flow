import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";

/** Set per case to stand in for a desk's access table; undefined keeps the real check. */
const access = vi.hoisted(() => ({ canOpen: undefined as ((href: string) => boolean) | undefined }));
vi.mock("@/components/ward-management/shell/ward-access", async (load) => {
  const real = await load<typeof import("@/components/ward-management/shell/ward-access")>();
  return {
    ...real,
    useCanOpenHref: () => {
      const check = real.useCanOpenHref();
      return (href: string) => (access.canOpen ? access.canOpen(href) : check(href));
    },
  };
});

import { CapacityScreen } from "@/components/ward-management/capacity/capacity-screen";
import { networkTotals, networkWardRows } from "@/components/ward-management/capacity/capacity-derivations";
import { resetWardAccessStoreForTests, setWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { setWardFeatureFlagOnDevice } from "@/components/ward-management/shell/ward-feature-flag-store";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR, siteByCode } from "@/components/ward-management/ward-sites";
import { acceptedWithNoBedNamed } from "@/components/ward-management/capacity/capacity-accepted-not-pulled";
import type { WardAccess } from "@/components/ward-management/ward-role-access";

/**
 * Capacity, built from the October 2026 redesign (Josh, 31 Oct 2026): one screen for every desk.
 * The coordinator sees the modelled network; a site bed manager (D-80) sees its own site's wards
 * and every other site as counts only; the executive sees counts only, with no bed meeting, no
 * asking a ward and no list of people.
 */

afterEach(() => {
  access.canOpen = undefined;
  act(() => {
    setWardFeatureFlagOnDevice("role-access", null);
    resetWardAccessStoreForTests();
  });
});

function asDesk(access: WardAccess) {
  act(() => {
    setWardFeatureFlagOnDevice("role-access", true);
    setWardAccess(access);
  });
}

function renderCapacity() {
  return render(
    <WardFlowProvider>
      <CapacityScreen />
    </WardFlowProvider>,
  );
}

describe("Capacity for the bed coordinator", () => {
  it("leads with the network's ready beds and draws the mismatch, forecast and bed map", () => {
    const seed = seedWardFlowState();
    const rows = networkWardRows(seed.units, NOW_ANCHOR, seed.bedReleases, seed.admissions, seed.leaveBeds);
    const totals = networkTotals(rows);
    // FE-65 (26 Dec 2026): people accepted with no bed pulled are said beside Ready.
    const notPulled = acceptedWithNoBedNamed(seed.units, seed.movements, seed.referrals);
    expect(notPulled).toBeGreaterThan(0);
    renderCapacity();
    // Page tops (Josh, 9 Nov 2026): the ready beds are the hero's first figure, and the mismatch by
    // bed type is the hero's band.
    expect(screen.getByTestId("capacity-hero-ready")).toHaveTextContent(
      // D-179 item 8: the beds still being made ready are said beside Ready.
      new RegExp(
        `^${totals.ready}\\s*/ ${totals.beds}\\s*Ready${totals.pendingPreparation ? `, ${totals.pendingPreparation} being made ready` : ""}, ${notPulled} accepted, bed not pulled$`,
        "u",
      ),
    );
    expect(screen.getByTestId("capacity-mismatch")).toHaveTextContent("By bed type");
    // Wave 4 (D-191, ruling 8): the forecast is a rail card; the chart opens in its drawer.
    expect(screen.getByRole("heading", { name: "Next few days" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Bed map" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Bed meeting/ })).toBeInTheDocument();
    expect(screen.getByTestId("ward-capacity-governance")).toBeInTheDocument();
  });

  it("keeps Open on TV off the hero; the agenda sits under the sheet's caret and the sheet holds the TV door (MU3, audit two #80)", () => {
    renderCapacity();
    expect(screen.queryByRole("link", { name: /Open on TV/ })).not.toBeInTheDocument();
    // Wave 4 (D-191, ruling 8): the sheet is the hero's one action, one tap. Audit two #80: Open on TV left
    // the hero's menu. Visual review (13 Dec 2026): beside Find a bed a separate Agenda chip fell to a
    // second row, so the agenda is under the sheet's caret again (MU3), one row of chips.
    expect(screen.getByRole("button", { name: "Bed meeting sheet" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Open the meeting agenda" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "More bed meeting views: Open the meeting agenda" }));
    expect(screen.getByRole("menuitem", { name: "Open the meeting agenda" })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: "Open on TV" })).not.toBeInTheDocument();
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
    // The door to the TV stays in the meeting sheet's own foot.
    fireEvent.click(screen.getByRole("button", { name: "Bed meeting sheet" }));
    expect(within(screen.getByRole("dialog")).getByText("Open on TV")).toBeInTheDocument();
  });

  it("opens a ward's drawer from the bed map", () => {
    renderCapacity();
    const map = screen.getByRole("region", { name: "Bed map" });
    const first = within(map)
      .getAllByRole("button")
      .find((button) => button.getAttribute("aria-haspopup") === "dialog" && /ready of/.test(button.textContent ?? ""));
    expect(first).toBeDefined();
    fireEvent.click(first!);
    expect(screen.getByTestId("ward-capacity-ward-drawer")).toBeInTheDocument();
  });
});

describe("Capacity for the executive", () => {
  it("shows counts only: no bed meeting, no planned list of people", () => {
    asDesk({ role: "executive", scope: { kind: "statewide" } });
    renderCapacity();
    expect(screen.queryByRole("button", { name: /Bed meeting/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Open on TV/ })).not.toBeInTheDocument();
    // Wave 4 (D-191): planned moves live on the Planned tab.
    fireEvent.click(screen.getByRole("radio", { name: /^Planned/ }));
    expect(screen.getByTestId("as-executive-planned-counts")).toBeInTheDocument();
    expect(screen.queryByTestId("ward-planned-book")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Ask / })).not.toBeInTheDocument();
    // The executive desk may not open the wards list, so the bed map offers no link to it.
    expect(screen.queryByRole("link", { name: "Every ward as a table" })).not.toBeInTheDocument();
  });
});

describe("Capacity for a site bed manager", () => {
  it("names its own site in the hero and lists other sites as bed counts only", () => {
    const seed = seedWardFlowState();
    const siteCode = seed.units[0].siteCode;
    asDesk({ role: "bed_manager", scope: { kind: "site", siteCode } });
    renderCapacity();
    const own = seed.units.filter((unit) => unit.siteCode === siteCode);
    const rows = networkWardRows(own, NOW_ANCHOR, seed.bedReleases, seed.admissions, seed.leaveBeds);
    const totals = networkTotals(rows);
    const notPulled = acceptedWithNoBedNamed(own, seed.movements, seed.referrals);
    expect(notPulled).toBeGreaterThan(0);
    const siteName = siteByCode(siteCode)!.name;
    expect(screen.getByRole("group", { name: `${siteName} beds` })).toBeInTheDocument();
    // The site is named by the header place chip and the figure group, not an eyebrow (page tops, 29 Nov 2026).
    expect(screen.getByTestId("capacity-hero-ready")).toHaveTextContent(
      // D-179 item 8: the beds still being made ready are said beside Ready.
      new RegExp(
        `^${totals.ready}\\s*/ ${totals.beds}\\s*Ready${totals.pendingPreparation ? `, ${totals.pendingPreparation} being made ready` : ""}, ${notPulled} accepted, bed not pulled$`,
        "u",
      ),
    );
    expect(screen.getByRole("heading", { name: "Other sites" })).toBeInTheDocument();
    expect(screen.getByText(/Other sites show beds, never the people in them\./)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Ask / })).not.toBeInTheDocument();
  });

  it("offers only its own site's wards in Try a scenario", () => {
    const seed = seedWardFlowState();
    const siteCode = seed.units[0].siteCode;
    asDesk({ role: "bed_manager", scope: { kind: "site", siteCode } });
    renderCapacity();
    // Wave 4 (D-191, ruling 8): Try a scenario sits in the forecast drawer the rail card opens.
    fireEvent.click(screen.getByTestId("capacity-forecast-open"));
    fireEvent.click(screen.getByRole("button", { name: "Try a scenario" }));
    const dialog = within(screen.getByRole("dialog"));
    // The ward list is the kit's searchable picker (ListPicker): open it, then read its options.
    fireEvent.click(dialog.getByRole("combobox", { name: "Ward" }));
    const offered = screen
      .getAllByRole("option")
      .map((option) => option.textContent?.trim() ?? "")
      .filter((label) => label !== "" && label !== "Clear");
    const own = seed.units.filter((unit) => unit.siteCode === siteCode && !unit.isClosed).map((unit) => unit.name);
    expect(offered.length).toBeGreaterThan(0);
    expect([...offered].sort()).toEqual([...own].sort());
  });

  it("prints a meeting sheet of its own site's beds, named in the title (R-FIGS-19)", () => {
    const seed = seedWardFlowState();
    const siteCode = seed.units[0].siteCode;
    asDesk({ role: "bed_manager", scope: { kind: "site", siteCode } });
    renderCapacity();
    fireEvent.click(screen.getByRole("button", { name: "Bed meeting sheet" }));
    const beds = seed.units.filter((unit) => unit.siteCode === siteCode).reduce((sum, unit) => sum + unit.beds, 0);
    const title = `Bed meeting sheet · ${siteByCode(siteCode)!.name}, ${beds} beds`;
    expect(screen.getByRole("dialog", { name: title })).toBeInTheDocument();
  });
});

describe("Capacity offers only pages the desk may open", () => {
  it("leaves out the meeting agenda and the TV view when the desk may not open them", () => {
    access.canOpen = (href) => !href.startsWith("/bedchart/bed-meeting");
    renderCapacity();
    // Wave 4: the sheet stays one tap; with neither the TV view nor the agenda open to this desk,
    // the caret that holds them is not drawn.
    expect(screen.getByRole("button", { name: "Bed meeting sheet" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^More bed meeting views/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: "Open the meeting agenda" })).not.toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: "Open on TV" })).not.toBeInTheDocument();
  });
});
