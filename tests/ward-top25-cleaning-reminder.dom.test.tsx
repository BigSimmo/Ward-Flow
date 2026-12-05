import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useEffect, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { stalePreparingReleases } from "@/components/ward-management/ward-bed-availability";
import { staleCleaningNotes } from "@/components/ward-management/coordinator/shortlist-panel-parts";
import { CLINICAL_VALUES } from "@/components/ward-management/ward-clinical-values";
import { useWardFlow, WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowStateAt } from "@/components/ward-management/ward-flow-reducer";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { WardScreen } from "@/components/ward-management/ward/ward-screen";

/** Top 25 item 4: a bed left being made ready asks the ward to confirm it, and never opens itself. */
let flow: ReturnType<typeof useWardFlow> | undefined;
function Grab() {
  const value = useWardFlow();
  useEffect(() => {
    flow = value;
  });
  return null;
}

afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
  flow = undefined;
});

const STALE = CLINICAL_VALUES.preparingBedStale.value;
const seed = seedWardFlowStateAt(0);
const release = seed.bedReleases.find((candidate) => candidate.state === "discharged")!;

describe("stale preparing beds", () => {
  it("lists a bed being made ready only from the clinical threshold", () => {
    const preparing = { ...release, preparing: true, confirmedAt: NOW_ANCHOR };
    expect(stalePreparingReleases(release.unitId, [preparing], NOW_ANCHOR + STALE - 1)).toHaveLength(0);
    expect(stalePreparingReleases(release.unitId, [preparing], NOW_ANCHOR + STALE)).toHaveLength(1);
    expect(stalePreparingReleases(release.unitId, [{ ...preparing, preparing: false }], NOW_ANCHOR + STALE)).toEqual(
      [],
    );
  });
});

describe("42c: the coordinator's shortlist row names a bed stuck being made ready", () => {
  it("says which bed and for how long, only past the threshold", () => {
    const preparing = { ...release, preparing: true, confirmedAt: NOW_ANCHOR };
    const admission = { ...seed.admissions[0]!, id: release.admissionId, bedNumber: 4 };
    expect(staleCleaningNotes(release.unitId, [preparing], [admission], NOW_ANCHOR + STALE - 1)).toEqual([]);
    expect(staleCleaningNotes(release.unitId, [preparing], [admission], NOW_ANCHOR + 3 * 60)).toEqual([
      "Bed 04 being made ready, 3 h",
    ]);
    expect(staleCleaningNotes(release.unitId, [preparing], [], NOW_ANCHOR + 3 * 60)).toEqual([
      "A bed being made ready, 3 h",
    ]);
  });
});

function setUp() {
  render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <Grab />
      <WardScreen unitId={release.unitId} />
    </WardFlowProvider>,
  );
  act(() => {
    flow!.dispatch({
      type: "SET_BED_PREPARATION",
      role: "ward",
      now: NOW_ANCHOR,
      releaseId: release.id,
      actingUnitId: release.unitId,
      preparing: true,
    });
  });
  act(() => {
    flow!.dispatch({ type: "ADVANCE_CLOCK", role: "demo", now: NOW_ANCHOR, minutes: STALE + 5 });
  });
}

// r10 (28 Nov 2026): the hero's step opens the next decision while any is due, so the This shift list
// (and its "Check bed" row) is not the way in on a ward with decisions due. The Every bed list is:
// the bed being made ready opens the same bed panel, which carries the cleaning reminder.
const reminderButtons = () =>
  screen
    .queryAllByRole("button")
    .filter((button) => /^Bed \d+, Being made ready/.test(button.getAttribute("aria-label") ?? ""));

describe("cleaning reminder on the ward screen", () => {
  it("asks the ward to confirm the bed and opens it only on Ready", () => {
    setUp();
    const buttons = reminderButtons();
    expect(buttons.length).toBeGreaterThan(0);
    fireEvent.click(buttons[0]);
    expect(screen.getByTestId("ward-drawer-cleaning-reminder")).toHaveTextContent(/Tap Ready if it is ready/);
    const stillPreparing = () => flow!.bedReleases.filter((candidate) => candidate.preparing).length;
    const before = stillPreparing();
    fireEvent.click(screen.getByRole("button", { name: "Ready" }));
    expect(stillPreparing()).toBe(before - 1);
  });
});
