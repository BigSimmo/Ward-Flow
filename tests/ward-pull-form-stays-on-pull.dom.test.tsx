import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { useEffect } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/bedchart/people/WF-005",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
}));

import { PatientTransitOperations } from "@/components/ward-management/patients/patient-transit-operations";
import { WardFlowProvider, useWardFlow } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState, wardFlowReducer } from "@/components/ward-management/ward-flow-reducer";
import { legalFormChoicesByFit, NO_LEGAL_FORM_CHOICE } from "@/components/ward-management/ward-legal-form-fit";
import type { Movement } from "@/components/ward-management/ward-model";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { ToastProvider } from "@/components/wf";

/*
 * Item 46 (30 Nov 2026 rulings): a legal form chosen on Pull the bed stays on the pull and is never
 * saved to the journey (D-188 point b, D-289). Item 19 (P42): the forms that fit the status come
 * first, with every other choice below. Synthetic seed only.
 */
afterEach(() => cleanup());

const JOURNEY_ID = (() => {
  const seed = seedWardFlowState();
  for (const movement of seed.movements) {
    if (movement.closure || movement.stage !== "accepted_awaiting_bed" || !movement.acceptedUnitId) continue;
    const pulled = wardFlowReducer(seed, {
      type: "PULL_PATIENT",
      role: "coordinator",
      now: NOW_ANCHOR,
      movementId: movement.id,
      unitId: movement.acceptedUnitId,
    });
    if (pulled.movements.find(({ id }) => id === movement.id)?.stage === "pulled") return movement.id;
  }
  throw new Error("the seed has no journey whose pull is accepted");
})();

const held: { api?: ReturnType<typeof useWardFlow> } = {};

/** The deck is handed the journey with no legal form recorded; the engine keeps its own copy. */
function Deck() {
  const flow = useWardFlow();
  useEffect(() => {
    held.api = flow;
  });
  const live = flow.movements.find((row) => row.id === JOURNEY_ID)!;
  // A status that rests on a form, with none recorded.
  const shown: Movement = { ...live, legalStatus: "Involuntary inpatient" };
  delete shown.legalForm;
  return <PatientTransitOperations movement={shown} showMetrics={false} bare />;
}

const journey = () => held.api!.movements.find((row) => row.id === JOURNEY_ID)!;

describe("Item 46: the form chosen on Pull the bed stays on the pull", () => {
  it("asks for the missing form, then pulls without recording any form to the journey", () => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <ToastProvider>
          <Deck />
        </ToastProvider>
      </WardFlowProvider>,
    );
    const before = journey();
    const asked = screen.getByTestId("ward-transit-pull-form");
    expect(asked).toHaveAttribute("data-value", "");
    expect(asked).toHaveTextContent("Not recorded");
    const pull = () => screen.getByRole("button", { name: /Pull the bed/u });
    fireEvent.click(pull());
    expect(screen.getByTestId("ward-transit-pull-level-failure")).toHaveTextContent("Choose legal form");
    expect(journey().stage).toBe("accepted_awaiting_bed");

    const first = within(asked).getAllByRole("button")[0]!;
    fireEvent.click(first);
    expect(asked).toHaveTextContent("Changed by Bed coordinator");
    act(() => {
      fireEvent.click(pull());
    });
    const after = journey();
    expect(after.stage).toBe("pulled");
    // Nothing recorded the chosen form: the journey's own form is as it was.
    expect(after.legalForm).toEqual(before.legalForm);
  });
});

describe("Item 19: fitting legal forms first, nothing removed", () => {
  const choices = [{ value: NO_LEGAL_FORM_CHOICE }, { value: "1A" }, { value: "3A" }];
  it("keeps one group in its own order with no status chosen", () => {
    expect(legalFormChoicesByFit("", choices)).toEqual({ fitting: [], rest: choices });
  });
  it("puts No form first for Voluntary and the forms first otherwise, every choice once", () => {
    const voluntary = legalFormChoicesByFit("Voluntary", choices);
    expect(voluntary.fitting.map((choice) => choice.value)).toEqual([NO_LEGAL_FORM_CHOICE]);
    expect(voluntary.rest.map((choice) => choice.value)).toEqual(["1A", "3A"]);
    const detained = legalFormChoicesByFit("Involuntary inpatient", choices);
    expect(detained.fitting.map((choice) => choice.value)).toEqual(["1A", "3A"]);
    expect(detained.rest.map((choice) => choice.value)).toEqual([NO_LEGAL_FORM_CHOICE]);
  });
});
