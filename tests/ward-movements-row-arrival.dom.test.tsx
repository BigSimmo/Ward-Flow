import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { StageRow } from "@/components/ward-management/movements/movements-stage-row";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { ED_ACCESS_TARGET_MINUTES, type Movement } from "@/components/ward-management/ward-model";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

/*
 * F21 and D-11: a Movements row says when the person is due at the ward, from the recorded time only,
 * and adds "late" once that time has passed and they have not arrived. Synthetic seed data only.
 */
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
}));

afterEach(cleanup);

const state = seedWardFlowState();
const moving = state.movements.find(
  (movement) => movement.stage === "moving" && !movement.closure && movement.transport?.arrivedAt === undefined,
)!;

function rowFor(change: { eta?: number; arrivedAt?: number; blocker?: string }) {
  const movement: Movement = {
    ...moving,
    blocker: change.blocker ?? "",
    arrivalDetails: undefined,
    transport: {
      ...moving.transport!,
      diversion: undefined,
      cancelledAt: undefined,
      stoppedAt: undefined,
      estimatedAt: change.eta,
      arrivedAt: change.arrivedAt,
    },
  };
  render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <ul>
        <StageRow
          movement={movement}
          now={NOW_ANCHOR}
          units={state.units}
          accessTargetMinutes={ED_ACCESS_TARGET_MINUTES}
          reveal={null}
          consumeReveal={() => false}
          onOpenDetail={() => {}}
          onFocusMovement={() => {}}
          marked={false}
          selected={false}
          onCheckIn={() => {}}
        />
      </ul>
    </WardFlowProvider>,
  );
  return screen.getByRole("listitem");
}

describe("Movements row arrival time", () => {
  it("says no arrival time yet when none is recorded", () => {
    const row = rowFor({});
    expect(row).toHaveTextContent("No arrival time yet");
    expect(row).not.toHaveTextContent(/Expected|late/u);
  });

  it("shows a recorded time still to come without late", () => {
    const row = rowFor({ eta: NOW_ANCHOR + 30 });
    expect(row).toHaveTextContent(/Expected \d{1,2}:\d{2} [ap]m/u);
    expect(row).not.toHaveTextContent(/, late|No arrival time yet/u);
  });

  it("adds late once the signed 60 minutes have passed, not before (D-221)", () => {
    expect(rowFor({ eta: NOW_ANCHOR - 60 })).not.toHaveTextContent(/, late/u);
    cleanup();
    expect(rowFor({ eta: NOW_ANCHOR - 61 })).toHaveTextContent(/Expected \d{1,2}:\d{2} [ap]m, late/u);
  });

  it("says nothing about an expected time once the person has arrived", () => {
    const row = rowFor({ eta: NOW_ANCHOR - 90, arrivedAt: NOW_ANCHOR - 5 });
    expect(row).not.toHaveTextContent(/Expected|, late|No arrival time yet/u);
  });

  it("draws the stage's own word small and grey only when nothing holds the person up", () => {
    const quiet = within(rowFor({})).getByText(/Moving/u, { selector: "[data-repeat]" });
    expect(quiet).toHaveTextContent("Stage: Moving");
    cleanup();
    expect(rowFor({ blocker: "Awaiting transport escort" }).querySelector("[data-repeat]")).toBeNull();
  });
});
