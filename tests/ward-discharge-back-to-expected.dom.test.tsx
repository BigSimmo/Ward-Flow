import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useEffect } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

/* R2-37-2 (Josh, 26 Dec 2026): a confirmed discharge goes back to expected after the Undo closes. */
vi.mock("next/navigation", () => ({ usePathname: () => "/bedchart/discharges" }));

import { DischargeBackToExpected } from "@/components/ward-management/discharges/discharge-back-to-expected";
import {
  WardFlowProvider,
  useWardFlow,
  type WardFlowContextValue,
} from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

afterEach(cleanup);

const id = seedWardFlowState().bedReleases.find((release) => release.state === "confirmed")!.id;
let current: WardFlowContextValue | undefined;
function Panel() {
  const flow = useWardFlow();
  useEffect(() => {
    current = flow;
  });
  return <DischargeBackToExpected release={flow.bedReleases.find((release) => release.id === id)!} />;
}

describe("Back to expected (R2-37-2)", () => {
  it("asks what it is waiting on, then keeps the old confirmation marked Corrected", async () => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <Panel />
      </WardFlowProvider>,
    );
    const confirmedAt = current!.bedReleases.find((release) => release.id === id)!.confirmedAt;
    fireEvent.click(screen.getByTestId(`discharge-back-to-expected-${id}`));
    fireEvent.click(screen.getByTestId(`discharge-back-to-expected-save-${id}`));
    expect(current!.bedReleases.find((release) => release.id === id)!.state).toBe("confirmed");
    fireEvent.change(screen.getByTestId(`discharge-back-to-expected-waiting-${id}`), {
      target: { value: "Awaiting transport" },
    });
    fireEvent.click(screen.getByTestId(`discharge-back-to-expected-save-${id}`));
    await waitFor(() =>
      expect(current!.bedReleases.find((release) => release.id === id)).toMatchObject({
        state: "expected",
        waitingOn: "Awaiting transport",
        confirmationCorrections: [{ at: NOW_ANCHOR, by: "coordinator", confirmedAt }],
      }),
    );
    expect(screen.getByTestId("discharge-confirmation-corrected")).toHaveTextContent(/Corrected by .*coordinator/i);
    expect(screen.queryByRole("button", { name: "Back to expected" })).toBeNull();
  });
});
