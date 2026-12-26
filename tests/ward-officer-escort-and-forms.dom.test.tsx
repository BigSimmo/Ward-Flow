/**
 * @vitest-environment jsdom
 *
 * R2-23-9 (Josh, 26 Dec 2026): "No escort" only when the booking answered none, "Escort not recorded"
 * otherwise, and the phone card and desktop row each say both the escort and the forms. Synthetic seed.
 */
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { OfficerScreen } from "../src/components/ward-management/officer/officer-screen";
import { seedWardFlowState, type WardFlowState } from "../src/components/ward-management/ward-flow-reducer";
import type { TransportJob } from "../src/components/ward-management/ward-model";
import { NOW_ANCHOR } from "../src/components/ward-management/ward-sites";

vi.mock("../src/components/ward-management/ward-flow-provider", () => ({
  useWardFlow: vi.fn(),
  useWardFlowSelect: vi.fn(),
  useWardFlowClock: () => NOW_ANCHOR,
  useOptionalWardFlowSelect: () => undefined,
}));
const phone = vi.hoisted(() => ({ on: false }));
vi.mock("../src/components/wf", async (importActual) => ({
  ...(await importActual<Record<string, unknown>>()),
  useIsPhone: () => phone.on,
}));
import { useWardFlow, useWardFlowSelect } from "../src/components/ward-management/ward-flow-provider";
const flow = vi.mocked(useWardFlow);

beforeEach(() => vi.mocked(useWardFlowSelect).mockImplementation(() => flow()));
afterEach(cleanup);

/** Every seeded job as a voluntary patient's (no forms) with this escort answer. */
function withEscort(escortRequired: boolean | undefined): WardFlowState {
  const seed = seedWardFlowState();
  return {
    ...seed,
    movements: seed.movements.map((movement) =>
      movement.transport
        ? {
            ...movement,
            legalStatus: "Voluntary" as const,
            transport: {
              ...movement.transport,
              escortRequired,
              escortType: undefined,
              transportLegalStatus: "voluntary",
            } as TransportJob,
          }
        : movement,
    ),
  };
}

for (const [answer, words] of [
  [false, "No escort"],
  [undefined, "Escort not recorded"],
] as const) {
  it(`says "${words}" on the phone card and the desktop row`, () => {
    flow.mockReturnValue({ ...withEscort(answer), dispatch: vi.fn(), rejections: [] } as unknown as ReturnType<
      typeof useWardFlow
    >);
    phone.on = true;
    render(<OfficerScreen />);
    const card = screen.getByTestId("ward-officer-nextcard-facts").parentElement!;
    expect(within(card).getByText("Forms: not needed")).toBeInTheDocument();
    expect(card).toHaveTextContent(words);
    cleanup();
    phone.on = false;
    render(<OfficerScreen />);
    const row = screen.getAllByTestId(/^ward-officer-select-/)[0]!.closest("tr")!;
    expect(row).toHaveTextContent(` · ${words.toLowerCase()}`);
    expect(row).toHaveTextContent("Not needed");
  });
}
