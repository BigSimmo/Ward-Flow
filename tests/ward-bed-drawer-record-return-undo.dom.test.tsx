import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useRouter: () => {},
}));
vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { WardScreen } from "@/components/ward-management/ward/ward-screen";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { setDeskRole } from "@/components/ward-management/ward-role-gate";
import { queryBedStep } from "./helpers/ward-bed-steps";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { ToastProvider } from "@/components/wf";

/** D-421: a return recorded from the bed drawer offers the same Undo the patient page does. */
const UNIT = "rph-adult-secure";
const PATH = `/bedchart/ward/${UNIT}`;

beforeEach(() => {
  window.history.replaceState(null, "", PATH);
  window.sessionStorage.clear();
  setDeskRole("ward");
});
afterEach(cleanup);

describe("bed drawer Record return offers Undo (D-421)", () => {
  it("shows the toast Undo after Record return", async () => {
    const leave = seedWardFlowState().leaveBeds.find((bed) => bed.unitId === UNIT && !bed.absentWithoutLeave);
    expect(leave, "the seed must hold a ward leave bed").toBeDefined();
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <ToastProvider>
          <WardScreen unitId={UNIT} />
        </ToastProvider>
      </WardFlowProvider>,
    );
    let found = false;
    for (let bed = 1; bed <= 60 && !found; bed += 1) {
      act(() => {
        window.history.replaceState(null, "", `${PATH}?bed=${bed}`);
        window.dispatchEvent(new PopStateEvent("popstate", { state: null }));
      });
      const button = queryBedStep("Record return");
      if (!button) continue;
      found = true;
      fireEvent.click(button);
    }
    expect(found, "a bed on leave with a Record return button").toBe(true);
    expect(await screen.findByText(/Returned from leave/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Undo" })).toBeInTheDocument();
  });
});
