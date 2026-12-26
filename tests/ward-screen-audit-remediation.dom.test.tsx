import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { hasOpenSheet } from "@/components/wf/sheet-focus";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { WardScreen } from "@/components/ward-management/ward/ward-screen";
import { WardIndex } from "@/components/ward-management/wards/ward-index";
import { getBedStep } from "./helpers/ward-bed-steps";
import { chooseChip } from "./helpers/ward-choice-chips";

const RPH_ADULT_SECURE = "rph-adult-secure";

describe("WardScreen & WardIndex audit remediation", () => {
  beforeEach(() => {
    // The screen mirrors the open bed drawer in the URL and history state. An earlier test that left
    // a drawer open would otherwise make the next mount call history.back(), whose asynchronous
    // popstate closes that test's own drawer at a moment that depends on the jsdom version.
    window.history.replaceState(null, "", "/");
  });

  it("persists discharge blocker on an occupied bed without a pre-existing PendingBedRelease and allows clearing it", async () => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <WardScreen unitId={RPH_ADULT_SECURE} />
      </WardFlowProvider>,
    );

    const everyBed = document.getElementById("bed-capacity")!;
    // Find an occupied bed tile that currently has no blocker recorded ("Held up" not in label)
    const occupiedTiles = within(everyBed)
      .getAllByRole("button", { name: /^Bed \d{2},/ })
      .filter((tile) => {
        const label = tile.getAttribute("aria-label") ?? "";
        return (
          !label.includes("Free") &&
          !label.includes("Ready") &&
          !label.includes("Closed") &&
          !label.includes("Pulled") &&
          !label.includes("Held up") &&
          !label.includes("Discharge due") &&
          !label.includes("Past date")
        );
      });
    expect(occupiedTiles.length).toBeGreaterThan(0);

    fireEvent.click(occupiedTiles.at(-1)!);

    const drawer = await screen.findByTestId("bed-telemetry-drawer");
    fireEvent.click(within(drawer).getByRole("tab", { name: "Leaving" }));
    const answer = () => within(drawer).getByTestId("ward-drawer-hold-up-today");
    expect(answer()).toHaveTextContent("None recorded");

    // A2 / CP 23a: one "Why are they not leaving?" list; a bed hold-up word saves as the hold-up.
    fireEvent.click(getBedStep("Record why not leaving", drawer));
    chooseChip("Why are they not leaving?", "Awaiting transport", drawer);

    expect(answer()).toHaveTextContent("Awaiting transport");

    fireEvent.click(getBedStep("Change why not leaving", drawer));
    fireEvent.click(within(drawer).getByRole("button", { name: "Clear the reason" }));
    expect(answer()).toHaveTextContent("None recorded");
  });

  it("restores focus to the currently selected bed trigger after stepping from Bed 01 to Bed 02 and closing", async () => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <WardScreen unitId={RPH_ADULT_SECURE} />
      </WardFlowProvider>,
    );

    const everyBed = document.getElementById("bed-capacity")!;
    const bed01 = within(everyBed).getByRole("button", { name: /^Bed 01,/ });
    const bed02 = within(everyBed).getByRole("button", { name: /^Bed 02,/ });

    bed01.focus();
    fireEvent.click(bed01);

    const drawer = await screen.findByTestId("bed-telemetry-drawer");
    expect(hasOpenSheet()).toBe(true);

    const nextBedBtn = within(drawer).getByRole("button", { name: "Next bed" });
    fireEvent.click(nextBedBtn);
    expect(drawer).toHaveTextContent(/Bed 02/i);

    fireEvent.click(within(drawer).getByRole("button", { name: "Close bed drawer" }));
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
    });

    expect(document.activeElement).toBe(bed02);
  });

  it("registers Confirm capacity figures modal with pushSheet, uses singular 1 bed grammar, and supports the filter + focus return on WardNotificationCenter", async () => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <WardScreen unitId={RPH_ADULT_SECURE} />
      </WardFlowProvider>,
    );

    // Redesign (31 Oct 2026): on a desktop, Notices is an item in the More menu.
    const moreBtn = screen.getAllByTestId("ward-hero-more")[0]!;
    moreBtn.focus();
    fireEvent.click(moreBtn);
    fireEvent.click(await screen.findByRole("menuitem", { name: /^Notices/ }));

    const center = await screen.findByTestId("ward-notification-center");
    // Notices option A (22 Oct 2026): a pressed-button filter, as in the shared Alerts drawer.
    const allFilter = within(center).getByRole("button", { name: /^All/ });
    const actFilter = within(center).getByRole("button", { name: /^Act now/ });
    expect(allFilter).toHaveAttribute("aria-pressed", "true");
    expect(actFilter).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(actFilter);
    expect(actFilter).toHaveAttribute("aria-pressed", "true");
    expect(allFilter).toHaveAttribute("aria-pressed", "false");

    fireEvent.keyDown(center, { key: "Escape" });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
    expect(screen.queryByTestId("ward-notification-center")).not.toBeInTheDocument();
    // The desktop drawer is the shared Sheet, which hands focus back after a frame.
    await waitFor(() => expect(document.activeElement).toBe(moreBtn));

    // Open Confirm capacity figures modal
    const confirmBtns = screen.getAllByRole("button", { name: /Confirm (today's )?numbers/i });
    fireEvent.click(confirmBtns[0]!);

    const dialog = screen.getByRole("dialog", { name: /Confirm capacity figures/i });
    expect(hasOpenSheet()).toBe(true);
    // Dabakarn has 1 Confirmed free, 1 Ready Vacant, 1 Pulled, 1 Closed — none should say "1 beds"
    expect(dialog.textContent).not.toMatch(/\b1 beds\b/);
    // Redesign (31 Oct 2026): the dialog reads "Open and vacant: 1 bed", and Cancel closes it.
    expect(dialog).toHaveTextContent(/Open and vacant: 1 bed(?!s)/i);

    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(hasOpenSheet()).toBe(false);
  });

  it("renders WardIndex h1 and its ready figure with a space between the count and the bed total", () => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <WardIndex />
      </WardFlowProvider>,
    );

    // Page tops (Josh, 9 Nov 2026): the title is "Ward beds right now" and the ready count is the
    // hero's first figure, "N / M Ready" (wave 4 count label, D-191), whose value and unit keep their space.
    const h1 = screen.getByRole("heading", { level: 1 });
    expect(h1.textContent).toBe("All wards, Ward beds right now");
    // HeroFigures speaks a space between the figure and its label ("24/ 304 Ready").
    // Item 2 (D-450): the figure also carries its own age marker as a sub line, which is not part of
    // the figure's count and words, so the two are read apart.
    const figure = screen.getByTestId("ward-index-figure-ready");
    const marker = figure.querySelector('[class*="figSub"]');
    expect(marker?.textContent).toMatch(/^(Oldest count: confirmed .+ ago|Confirmed .+|Not confirmed)$/u);
    expect(figure.textContent!.replace(marker!.textContent!, "")).toMatch(/^\d+\/ \d+ Ready$/u);
  });
});
