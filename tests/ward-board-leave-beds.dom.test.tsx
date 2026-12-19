import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, screen, within } from "@testing-library/react";
import { renderWithToasts as render } from "./helpers/with-toasts";
import { useLayoutEffect } from "react";
import { describe, expect, it, vi } from "vitest";

import { WardBoard, boardArrivalAllowed } from "@/components/ward-management/board/ward-board";
import { wardAdmissions, WARD_ADMISSIONS_ANCHOR } from "@/components/ward-management/ward-admissions-seed";
import { useWardFlow, WardFlowOverride, WardFlowProvider } from "@/components/ward-management/ward-flow-provider";

/**
 * 🔴 **THE BOARD PRINTS AN "ON LEAVE" FIGURE AND USED TO COUNT IT OVER AN EMPTY ARRAY.**
 *
 * Archived owner ruling D-23. `ward-board.tsx` declared `const leaveBeds = [] as const` and passed it into
 * three derivations. **Two of the three never read it** — `headlineAvailable` and
 * `constraintSentence` both reduce to `capacityBreakdown(...).availableNow`, which is
 * `min(allocatable, empty)` and touches no leave bed. **The third does:** `capacityBreakdown`'s
 * `onLeave` is `leave.filter((bed) => bed.unitId === unit.id).length`, and the board renders it as
 * a labelled figure. So the board announced **On leave: 0** on every ward, always.
 *
 * ⚠️ **AND IT WAS FALSE THE DAY IT WAS WRITTEN, NOT MERELY LATENT.** The seed carries two leave beds
 * — `WL-001` on `rph-adult-secure` and `WL-002` on `scgh-older-adult`. Measured from the fixture
 * before this was built, because the ruling turned on it: had the seed carried none, the figure
 * would have been right for all data that exists and a sentence saying leave is not modelled would
 * have been the honest answer. It carries two, so the sentence would have been a excuse for a wrong
 * number.
 *
 * 🔴 **THE ANTI-VACUITY CASE BELOW IS NOT CEREMONY — WITHOUT IT THIS WHOLE FILE PASSES ON THE BUG.**
 * The interesting assertion compares the rendered figure against the provider's own count. **In the
 * defective state both sides are 0 and the comparison holds.** A property whose two operands
 * coincide exactly when the code is broken cannot fail. So the count is asserted non-zero FIRST,
 * from provider state, and every comparison after it is meaningful only because that passed.
 *
 * ⚠️ **POPULATION.** Two seeded wards in jsdom at one viewport. Says nothing about layout, about
 * what a browser paints, or about the other twenty-one wards.
 */

/** Has a seeded leave bed (`WL-001`). */
const UNIT_WITH_LEAVE = "rph-adult-secure";

type Probe = ReturnType<typeof useWardFlow>;
const probeRef: { current: Probe | null } = { current: null };
function readProviderProbe(): Probe | null {
  return probeRef.current;
}

function ProviderProbe() {
  const flow = useWardFlow();
  useLayoutEffect(() => {
    probeRef.current = flow;
  });
  return null;
}

function renderBoard(unitId: string) {
  probeRef.current = null;
  return render(
    <WardFlowProvider initialNow={WARD_ADMISSIONS_ANCHOR}>
      <ProviderProbe />
      <WardBoard unitId={unitId} />
    </WardFlowProvider>,
  );
}

/** The provider's own leave beds for one unit — the live state the board is supposed to be reading,
 *  never the frozen fixture, so both sides of every comparison come from the same place. */
function leaveBedsInProviderFor(unitId: string): number {
  const probe = probeRef.current;
  if (!probe) throw new Error("the provider probe never rendered");
  return probe.leaveBeds.filter((bed) => bed.unitId === unitId).length;
}

function renderedOnLeaveFigure(): number {
  const figure = screen.getByTestId("ward-board-figure-onLeave");
  // Page tops (9 Nov 2026): the figure is a cell of the hero's "Also on this ward" band, a word and its
  // count; the words carry no digit, so the count is the cell's one number.
  const value = figure.textContent?.match(/\d+/u)?.[0] ?? "";
  return Number.parseInt(value, 10);
}

describe("the bed board's On leave figure counts real leave beds", () => {
  it("🔴 ANTI-VACUITY — the chosen ward really does have a leave bed in live state", () => {
    renderBoard(UNIT_WITH_LEAVE);
    expect(
      leaveBedsInProviderFor(UNIT_WITH_LEAVE),
      `${UNIT_WITH_LEAVE} has no leave bed in provider state, so every comparison in this file ` +
        "would be 0 against 0 — passing on exactly the defect it exists to catch. Pick a ward that has one.",
    ).toBeGreaterThan(0);
  });

  it("renders the ward's real leave-bed count, not a hard zero", () => {
    renderBoard(UNIT_WITH_LEAVE);
    const expected = leaveBedsInProviderFor(UNIT_WITH_LEAVE);

    expect(
      renderedOnLeaveFigure(),
      "the board's On leave figure disagrees with the leave beds the provider holds for this ward — " +
        "it is counting over a list that is not live state",
    ).toBe(expected);
  });

  it("still says zero for a ward that genuinely has none, so the fix is not a constant either", () => {
    // Render once to read live state, then TEAR DOWN before rendering again. Without the cleanup
    // both boards stay mounted and `getByTestId` finds two `onLeave` figures — which is how the
    // first draft of this case failed, on its own defect rather than the board's.
    renderBoard(UNIT_WITH_LEAVE);
    const probe = probeRef.current;
    if (!probe) throw new Error("the provider probe never rendered");
    const unitsWithLeave = new Set(probe.leaveBeds.map((bed) => bed.unitId));
    const without = probe.units.find((unit) => !unitsWithLeave.has(unit.id));
    if (!without) throw new Error("every unit has a leave bed — this case cannot discriminate");
    cleanup();

    renderBoard(without.id);
    expect(
      renderedOnLeaveFigure(),
      `${without.name} has no leave bed and the board still reports one — the figure has become a constant`,
    ).toBe(0);
  });
});

import type { WardFlowEvent } from "@/components/ward-management/ward-flow-events";
import type { WardCommandOutcome } from "@/components/ward-management/ward-shared-client";
const awayAdmission = wardAdmissions.find((admission) => admission.awayAtEmergencyDepartmentSince !== null);
if (!awayAdmission) throw new Error("The seed must contain an admission away at an emergency department.");
function PendingReturnBoard({
  both,
  dispatch,
}: {
  both: boolean;
  dispatch: (event: WardFlowEvent) => Promise<WardCommandOutcome>;
}) {
  const flow = useWardFlow();
  const leave = flow.leaveBeds[0];
  if (!leave || !awayAdmission) throw new Error("The return fixture needs a leave bed and an absent admission.");
  const leaveBeds = flow.leaveBeds.filter((bed) => bed.admissionId !== awayAdmission.id);
  if (both)
    leaveBeds.push({ ...leave, id: "return-test-leave", admissionId: awayAdmission.id, unitId: awayAdmission.unitId });
  return (
    <WardFlowOverride value={{ ...flow, leaveBeds, dispatch }}>
      <WardBoard unitId={awayAdmission.unitId} />
    </WardFlowOverride>
  );
}
describe("Mark them back command completion", () => {
  it.each([false, true])("waits for all own return saves with a leave record=%s", async (both) => {
    const finishes: ((result: WardCommandOutcome) => void)[] = [];
    const dispatch = vi.fn<(event: WardFlowEvent) => Promise<WardCommandOutcome>>(
      () =>
        new Promise((resolve) => {
          finishes.push(resolve);
        }),
    );
    render(
      <WardFlowProvider initialNow={WARD_ADMISSIONS_ANCHOR}>
        <PendingReturnBoard both={both} dispatch={dispatch} />
      </WardFlowProvider>,
    );
    const row = screen.getByTestId(`ward-board-shift-away-${awayAdmission!.id}`);
    fireEvent.click(within(row).getByRole("button", { name: /^Mark them back, / }));
    expect(dispatch.mock.calls.map(([event]) => event.type)).toEqual(
      both
        ? ["END_LEAVE_BED", "RECORD_RETURNED_FROM_EMERGENCY_DEPARTMENT"]
        : ["RECORD_RETURNED_FROM_EMERGENCY_DEPARTMENT"],
    );
    expect(screen.queryByTestId("ward-board-toast")).not.toBeInTheDocument();
    if (both) {
      await act(async () => {
        finishes[0]!({ commandId: "leave", status: "accepted" });
      });
      expect(screen.queryByTestId("ward-board-toast")).not.toBeInTheDocument();
    }
    await act(async () => {
      finishes.at(-1)!({ commandId: "return", status: "accepted" });
    });
    expect(screen.getByTestId("ward-board-toast")).toHaveTextContent("Returned to ward:");
  });
  it.each([
    ["refused", 0],
    ["failed", 0],
    ["refused", 1],
    ["failed", 1],
  ] as const)("reports %s from return command %s instead of success", async (status, unaccepted) => {
    const finishes: ((result: WardCommandOutcome) => void)[] = [];
    const dispatch = vi.fn<(event: WardFlowEvent) => Promise<WardCommandOutcome>>(
      () =>
        new Promise((resolve) => {
          finishes.push(resolve);
        }),
    );
    render(
      <WardFlowProvider initialNow={WARD_ADMISSIONS_ANCHOR}>
        <PendingReturnBoard both dispatch={dispatch} />
      </WardFlowProvider>,
    );
    fireEvent.click(
      within(screen.getByTestId(`ward-board-shift-away-${awayAdmission!.id}`)).getByRole("button", {
        name: /^Mark them back, /,
      }),
    );
    expect(finishes).toHaveLength(2);
    expect(screen.queryByTestId("ward-board-toast")).not.toBeInTheDocument();
    await act(async () => {
      finishes[unaccepted]!({
        commandId: "unaccepted",
        status,
        message: "This action is outside your working scope. Nothing was changed.",
      });
      finishes[1 - unaccepted]!({ commandId: "accepted", status: "accepted" });
    });
    // Only a failed step is "not confirmed"; a refused or cancelled one is known not saved (review: #722).
    expect(screen.getByTestId("ward-board-toast").textContent).toBe(
      status === "failed"
        ? "Part of this return was saved, but the other step is not confirmed. Check the board, then record only the missing step."
        : "Part of this return was saved, but the other step was not. Check the board, then record only the missing step.",
    );
    expect(screen.getByTestId("ward-board-toast")).not.toHaveTextContent("Action refused");
    expect(screen.getByTestId("ward-board-toast")).not.toHaveTextContent("Nothing was changed.");
    expect(screen.getByTestId("ward-board-toast")).not.toHaveTextContent("Returned to ward:");
  });
});

it.each(["refused", "failed", "cancelled"] as const)(
  "preserves the original %s reason when neither return command was accepted",
  async (status) => {
    const message =
      status === "refused"
        ? "This action is outside your working scope. Nothing was changed."
        : "Save is not confirmed. Check the board. If your change is not there, make it again.";
    const dispatch = vi.fn<(event: WardFlowEvent) => Promise<WardCommandOutcome>>(async () => ({
      commandId: "unaccepted",
      status,
      message,
    }));
    render(
      <WardFlowProvider initialNow={WARD_ADMISSIONS_ANCHOR}>
        <PendingReturnBoard both dispatch={dispatch} />
      </WardFlowProvider>,
    );
    await act(async () => {
      fireEvent.click(
        within(screen.getByTestId(`ward-board-shift-away-${awayAdmission!.id}`)).getByRole("button", {
          name: /^Mark them back, /,
        }),
      );
    });
    expect(dispatch).toHaveBeenCalledTimes(2);
    const said = screen.getByTestId("ward-board-toast").textContent ?? "";
    if (status === "refused") {
      // Audit M2: a refusal is led by the person it was for (a shared-board reason never names them).
      const who = said.slice("Action refused: ".length, -`: ${message}`.length);
      expect(said).toBe(`Action refused: ${who}: ${message}`);
      expect(who).toMatch(/^[A-Z][a-z]+, [A-Z][a-z]+$/u);
    } else expect(said).toBe(message);
    expect(screen.getByTestId("ward-board-toast")).not.toHaveTextContent("Part of this return was saved");
  },
);

import { WardLiveRegion, resetWardLiveRegionForTests } from "@/components/ward-management/shell/ward-live-region";
function StaleArrivalBoard() {
  const flow = useWardFlow();
  const moving = flow.movements.find((movement) => movement.stage === "moving" && boardArrivalAllowed(movement));
  const shownUnit = flow.units.find((unit) => unit.id !== moving?.acceptedUnitId);
  const admission = flow.admissions.find((row) => row.state === "pulled");
  if (!moving || !shownUnit || admission?.state !== "pulled")
    throw new Error("The seed must contain a collected pulled admission and another ward.");
  const admissions = [{ ...admission, unitId: shownUnit.id, movementId: moving.id }];
  // The board has a stale destination; the real local reducer still owns the accepted ward.
  const movements = flow.movements.map((movement) =>
    movement.id === moving.id ? { ...movement, acceptedUnitId: shownUnit.id, admissionId: admission.id } : movement,
  );
  return (
    <WardFlowOverride value={{ ...flow, movements, admissions }}>
      <WardBoard unitId={shownUnit.id} />
      <WardLiveRegion />
    </WardFlowOverride>
  );
}
it("labels a real local arrival refusal explicitly and announces it once", () => {
  resetWardLiveRegionForTests();
  probeRef.current = null;
  render(
    <WardFlowProvider initialNow={WARD_ADMISSIONS_ANCHOR}>
      <ProviderProbe />
      <StaleArrivalBoard />
    </WardFlowProvider>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Patient arrived" }));
  // Audit four #45: the board's arrival goes through the one wristband check, as on every desk.
  fireEvent.click(
    within(screen.getByTestId("ward-board-arrival-identity")).getByRole("button", { name: "Record check-in" }),
  );
  const refusal = readProviderProbe()?.rejections.at(-1);
  expect(refusal?.attempted).toBe("PATIENT_ARRIVED");
  expect(refusal?.reason).toContain("cannot confirm arrival");
  // Audit M2: the refusal is led by whom it was for, as the success message names them.
  const expected = `Action refused: the patient (name not recorded): ${refusal?.reason}`;
  expect(screen.getByTestId("ward-board-toast").textContent).toBe(expected);
  // Read once, by the shared toast region; the shell region no longer repeats it (notifications pass).
  expect(screen.getByTestId("toast-region")).toContainElement(screen.getByTestId("ward-board-toast"));
  expect(screen.getByTestId("ward-live-region").textContent?.replace(/\u200B/g, "")).not.toBe(expected);
});

import { tileDomId } from "@/components/ward-management/board/ward-board-model";
function RefusingBoard({ dispatch }: { dispatch: (event: WardFlowEvent) => Promise<WardCommandOutcome> }) {
  const flow = useWardFlow();
  return (
    <WardFlowOverride value={{ ...flow, dispatch }}>
      <WardBoard unitId="rph-adult-secure" />
    </WardFlowOverride>
  );
}
it.each([
  ["ward-board-stepdown-toggle", "SET_STEP_DOWN_CANDIDATE"],
  ["ward-board-record-away-submit", "RECORD_AWAY_AT_EMERGENCY_DEPARTMENT"],
])("a refused %s step from the detail panel names the person (audit M2)", async (testId, type) => {
  const message = "This action is outside your working scope. Nothing was changed.";
  const dispatch = vi.fn<(event: WardFlowEvent) => Promise<WardCommandOutcome>>(async () => ({
    commandId: "refused",
    status: "refused",
    message,
  }));
  render(
    <WardFlowProvider initialNow={WARD_ADMISSIONS_ANCHOR}>
      <RefusingBoard dispatch={dispatch} />
    </WardFlowProvider>,
  );
  const tile = document.getElementById(tileDomId("AD-RPHS-11"))!;
  const who = tile.querySelector("span")!.textContent!;
  fireEvent.click(tile);
  await act(async () => {
    fireEvent.click(screen.getByTestId(testId));
  });
  expect(dispatch.mock.calls.map(([event]) => event.type)).toEqual([type]);
  expect(screen.getByTestId("ward-board-toast").textContent).toBe(`Action refused: ${who}: ${message}`);
});
