import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useEffect } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/bedchart",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

import { CoordinatorScreen } from "@/components/ward-management/coordinator/coordinator-screen";
import { NextBar as WardBar } from "@/components/ward-management/shell-next/next-bar";
import {
  LAST_LOOK_STORAGE_KEY,
  parseLastLookSnapshot,
  takeLastLookSnapshot,
} from "@/components/ward-management/coordinator/since-last-look";
import { DEFAULT_DUE_SOON_THRESHOLDS } from "@/components/ward-management/ward-clock";
import { useWardFlow, WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

import { WorkedExamplesOn, workedExamplesWorld } from "./helpers/ward-worked-examples-on";

/**
 * Home's Activity panel (Home and Activity design, approved by Josh 31 Oct 2026): review is
 * explicit. Opening, switching tabs and closing mark nothing; only "Mark these N reviewed" saves
 * the picture taken when the panel opened, and Undo puts the previous review back. Synthetic seed
 * data only. Since Q99 (Josh, 1 Nov 2026) the panel is the app bar's one Activity panel, so Home is
 * drawn under the real bar. Sticky header redesign (Josh, 9 Nov 2026): Home's hero changes chip is
 * gone, so the panel is opened from the bar's Activity button and its own review button carries the
 * count the chip used to show.
 */
const NOW = NOW_ANCHOR;
// A16-14 (D-175 item 1): the seed's absence without leave at 10:07, the third change counted below,
// is WL-RD07, a worked example that is off by default, so the picture and the screen both opt in.

type World = ReturnType<typeof useWardFlow>;
const probe: { world?: World } = {};
function WorldProbe() {
  const world = useWardFlow();
  useEffect(() => {
    probe.world = world;
  }, [world]);
  return null;
}

function renderHome() {
  return render(
    <WardFlowProvider initialNow={NOW}>
      <WorkedExamplesOn />
      <WorldProbe />
      <WardBar />
      <CoordinatorScreen />
    </WardFlowProvider>,
  );
}

/** A remembered picture one hour into the shift, missing one referral and one ready bed. */
function storeEarlierReview() {
  const state = workedExamplesWorld();
  const snapshot = takeLastLookSnapshot(
    {
      worldGeneration: state.worldGeneration,
      scenario: state.scenario,
      referrals: state.referrals,
      movements: state.movements,
      units: state.units,
      bedReleases: state.bedReleases,
      admissions: state.admissions,
    },
    NOW,
    DEFAULT_DUE_SOON_THRESHOLDS,
  );
  const droppedReferral = snapshot.referralIds[snapshot.referralIds.length - 1]!;
  const unitId = Object.keys(snapshot.readyByUnit).find((id) => snapshot.readyByUnit[id]! > 0)!;
  const stored = JSON.stringify({
    ...snapshot,
    at: NOW - 60,
    referralIds: snapshot.referralIds.filter((id) => id !== droppedReferral),
    readyByUnit: { ...snapshot.readyByUnit, [unitId]: snapshot.readyByUnit[unitId]! - 1 },
  });
  window.sessionStorage.setItem(LAST_LOOK_STORAGE_KEY, stored);
  return stored;
}

/** The app bar's Activity button, which opens the one Activity panel. */
const activityTrigger = () => screen.getByTestId("ward-bar-activity-trigger");
const panel = () => screen.getByTestId("ward-bar-activity-sheet");
/** The panel's code loads on demand, so the first open waits for it. */
async function openActivity() {
  fireEvent.click(activityTrigger());
  return screen.findByTestId("ward-bar-activity-sheet");
}
/** The panel's review button, which names how many changes it would mark. */
const reviewButton = () =>
  within(panel()).getByRole("button", {
    name: /^Mark (this change|these \d+) seen(, an escalation|, including \d+ escalations?)?$/u,
  });
const closePanel = () => fireEvent.click(within(panel()).getByRole("button", { name: "Close" }));

describe("Home's Activity panel: explicit review", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    probe.world = undefined;
  });

  it("marks nothing when the panel is opened, its tabs switched and it is closed", async () => {
    const stored = storeEarlierReview();
    renderHome();
    await openActivity();
    expect(within(panel()).getByRole("button", { name: "Mark these 3 seen" })).toBeInTheDocument();
    fireEvent.click(within(panel()).getByRole("tab", { name: /^Recent/u }));
    fireEvent.click(within(panel()).getByRole("tab", { name: /Unread notices/u }));
    fireEvent.click(within(panel()).getByRole("tab", { name: /Changes/u }));
    closePanel();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(window.sessionStorage.getItem(LAST_LOOK_STORAGE_KEY)).toBe(stored);
    // Reopened, the same three changes (two compared, one absence) still wait for review.
    await waitFor(() => expect(activityTrigger()).toHaveAttribute("aria-expanded", "false"));
    await openActivity();
    await waitFor(() => expect(activityTrigger()).toHaveAttribute("aria-expanded", "true"));
    expect(panel()).toHaveTextContent("Since you marked seen at 9:42 am");
    expect(reviewButton()).toHaveAccessibleName("Mark these 3 seen");
  });

  it("copies the changes as handover text: synthetic line first, no names or record numbers", async () => {
    const writeText = vi.fn<(text: string) => Promise<void>>().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    storeEarlierReview();
    renderHome();
    await openActivity();
    fireEvent.click(within(panel()).getByRole("button", { name: "Copy as handover text" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    const text = writeText.mock.calls[0]![0];
    const lines = text.split("\n");
    expect(lines[0]).toBe("Synthetic prototype.");
    // Item 11: the seed's absence without leave recorded at 10:07 am is the third change.
    expect(lines[1]).toBe("Changes since you marked seen at 9:42 am: 3");
    expect(text).toContain("Absent without leave (1)");
    expect(text).toMatch(/- 10:07 am absent without leave from /u);
    expect(lines.length, "the copy lists the changes, not just a heading").toBeGreaterThan(3);
    expect(text).not.toMatch(/UM\d{6}/u);
    // Josh (31 Oct 2026): no names in the copy. Every synthetic person's surname stays out of it.
    for (const patient of probe.world!.patients) {
      expect(text).not.toContain(patient.familyName);
    }
    expect(await within(panel()).findByText("Copied as handover text.")).toBeInTheDocument();
  });

  it("saves the picture on Mark seen, so nothing is left to review, and Undo restores it", async () => {
    const stored = storeEarlierReview();
    renderHome();
    await openActivity();
    expect(panel()).toHaveTextContent("Since you marked seen at 9:42 am");
    fireEvent.click(within(panel()).getByRole("button", { name: "Mark these 3 seen" }));

    const saved = parseLastLookSnapshot(window.sessionStorage.getItem(LAST_LOOK_STORAGE_KEY));
    expect(saved?.at).toBe(NOW);
    expect(within(panel()).getByRole("status")).toHaveTextContent(
      "3 changes to synthetic records marked seen at 10:42 am",
    );
    expect(within(panel()).queryByRole("button", { name: /^Mark th(is|ese)/u })).toBeNull();

    fireEvent.click(within(panel()).getByRole("button", { name: "Undo" }));
    expect(window.sessionStorage.getItem(LAST_LOOK_STORAGE_KEY)).toBe(stored);
    expect(panel()).toHaveTextContent("Since you marked seen at 9:42 am");
    expect(within(panel()).getByRole("button", { name: "Mark these 3 seen" })).toBeInTheDocument();
  });

  it("Undo of a first review this shift clears it, so lines count from last night again (item 11)", async () => {
    renderHome();
    await openActivity();
    expect(panel()).toHaveTextContent("Since last night at 11:00 pm");
    const firstLabel = reviewButton().textContent;
    fireEvent.click(reviewButton());
    expect(parseLastLookSnapshot(window.sessionStorage.getItem(LAST_LOOK_STORAGE_KEY))?.at).toBe(NOW);
    expect(within(panel()).queryByRole("button", { name: /^Mark th(is|ese)/u })).toBeNull();

    fireEvent.click(within(panel()).getByRole("button", { name: "Undo" }));
    expect(window.sessionStorage.getItem(LAST_LOOK_STORAGE_KEY)).toBeNull();
    expect(panel()).toHaveTextContent("Since last night at 11:00 pm");
    expect(reviewButton().textContent).toBe(firstLabel);
  });

  it("shows a change that arrives while open as new, and Mark seen does not cover it", async () => {
    storeEarlierReview();
    renderHome();
    await openActivity();
    const markTwo = within(panel()).getByRole("button", { name: "Mark these 3 seen" });

    // A synthetic escalation recorded while the panel is open.
    const target = probe.world!.movements.find((movement) => !movement.closure && !movement.escalation)!;
    act(() => {
      probe.world!.dispatch({
        type: "RECORD_ESCALATION",
        role: "coordinator",
        now: probe.world!.now,
        movementId: target.id,
        triedUnitIds: [],
        contact: "Duty psychiatrist",
      });
    });
    expect(probe.world!.movements.find((movement) => movement.id === target.id)?.escalation).toBeDefined();
    expect(
      within(panel()).getByText("1 more change to synthetic records arrived since you opened this"),
    ).toBeInTheDocument();
    // The captured list and its button are unchanged; the arrival waits behind its own line.
    expect(markTwo).toHaveAccessibleName("Mark these 3 seen");

    fireEvent.click(markTwo);
    // The review covers only the three it showed: reopened, the arrival is the one change left.
    closePanel();
    await waitFor(() => expect(activityTrigger()).toHaveAttribute("aria-expanded", "false"));
    await openActivity();
    await waitFor(() => expect(activityTrigger()).toHaveAttribute("aria-expanded", "true"));
    expect(panel()).toHaveTextContent("Since you marked seen at 10:42");
    expect(reviewButton()).toHaveAccessibleName("Mark this change seen, an escalation");
    const saved = parseLastLookSnapshot(window.sessionStorage.getItem(LAST_LOOK_STORAGE_KEY));
    expect(saved?.escalatedMovementIds).not.toContain(target.id);
  });
});
