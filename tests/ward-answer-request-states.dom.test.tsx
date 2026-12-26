// Ward answer redesign (Josh, 31 Oct 2026). With nothing to answer, the Bed request panel is one
// line and "Only a ready bed can take a request" is said to screen readers only; with a request
// open, the sentence shows under the census. Dabakarn (rph-adult-secure) is seeded with one waiting
// request (D-347, 4 Dec 2026), so the empty state takes it away and the open state copies a synthetic
// request onto it. Synthetic data only.
import { cleanup, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
}));

import { WardAnswerView } from "@/components/ward-management/ward/ward-answer-view";
import { WardFlowOverride, WardFlowProvider, useWardFlow } from "@/components/ward-management/ward-flow-provider";
import { isOpen } from "@/components/ward-management/ward-derivations";
import type { Movement } from "@/components/ward-management/ward-model";
import { NOW_ANCHOR, unitById } from "@/components/ward-management/ward-sites";

afterEach(() => cleanup());

const WARD_ID = "rph-adult-secure";
const SYNTHETIC_ID = "WF-SYNTH-ANSWER-OPEN";
const REASON = "Only a ready bed can take a request.";

const waitingOn = (movement: Movement, unitId: string) =>
  isOpen(movement) && movement.stage === "destination_review" && movement.referredUnitIds.includes(unitId);

/** The seeded world with no request waiting on this ward: the demo's own waiting request is taken off it. */
function withoutRequestHere(movements: Movement[]): Movement[] {
  return movements.map((movement) =>
    waitingOn(movement, WARD_ID)
      ? { ...movement, referredUnitIds: movement.referredUnitIds.filter((id) => id !== WARD_ID) }
      : movement,
  );
}

/** Adds one synthetic request waiting on this ward, copied from a request waiting on another. */
function withRequestHere(movements: Movement[]): Movement[] {
  const source = movements.find(
    (movement) => movement.referredUnitIds.length > 0 && waitingOn(movement, movement.referredUnitIds[0]!),
  );
  if (!source) throw new Error("The synthetic world has no waiting request to copy");
  return [...movements, { ...source, id: SYNTHETIC_ID, referredUnitIds: [WARD_ID] }];
}

function Harness({ adjust, children }: { adjust: (movements: Movement[]) => Movement[]; children: ReactNode }) {
  const state = useWardFlow();
  return <WardFlowOverride value={{ ...state, movements: adjust(state.movements) }}>{children}</WardFlowOverride>;
}

function renderAnswer(adjust: (movements: Movement[]) => Movement[] = withoutRequestHere) {
  render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <Harness adjust={adjust}>
        <WardAnswerView unitId={WARD_ID} />
      </Harness>
    </WardFlowProvider>,
  );
}

describe("ward answer: the Bed request panel follows whether a request is open", () => {
  it("with nothing to answer, draws no request panel", () => {
    renderAnswer();
    const unit = unitById(WARD_ID)!;
    expect(screen.queryByTestId(/^ward-incoming-/)).not.toBeInTheDocument();
    const line = screen.getByTestId("ward-answer-all-answered");
    // Round 2 (audit four): the page title says "Nothing to answer"; the all-answered block holds only
    // a decline note, if any, so no request panel competes with it.
    expect(line).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Bed request" })).not.toBeInTheDocument();
  });

  it("with a request open, draws it", () => {
    renderAnswer((movements) => withRequestHere(withoutRequestHere(movements)));
    expect(screen.getByTestId(`ward-incoming-${SYNTHETIC_ID}`)).toBeInTheDocument();
    expect(screen.queryByTestId("ward-answer-all-answered")).not.toBeInTheDocument();
  });
});
