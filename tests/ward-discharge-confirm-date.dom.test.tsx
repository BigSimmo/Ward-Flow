import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useEffect, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

/*
 * Mechanism review (1 Dec 2026), item 10: Discharges "Confirm date" confirms the date the row shows
 * (CONFIRM_BED_RELEASE) and offers Undo, as the ward's Sign off does. Synthetic seed data only.
 */

vi.mock("next/navigation", () => ({
  usePathname: () => "/bedchart/discharges",
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
}));
vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { DischargeBoard } from "@/components/ward-management/discharges/discharge-board";
import {
  WardFlowProvider,
  useWardFlow,
  type WardFlowContextValue,
} from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { ToastProvider } from "@/components/wf";

afterEach(cleanup);

let current: WardFlowContextValue | undefined;
function Capture() {
  const flow = useWardFlow();
  useEffect(() => {
    current = flow;
  });
  return null;
}

function renderBoard() {
  render(
    <ToastProvider>
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <Capture />
        <DischargeBoard />
      </WardFlowProvider>
    </ToastProvider>,
  );
}

const stateOf = (id: string) => current!.bedReleases.find((release) => release.id === id)!.state;
const expectedRows = () =>
  [...document.querySelectorAll<HTMLElement>("tr[data-release-id]")].filter((row) =>
    within(row).queryByRole("button", { name: "Confirm date" }),
  );

describe("Discharges: Confirm date confirms", () => {
  it("confirms the expected release on one tap, offers Undo, and Undo puts it back to Expected", async () => {
    renderBoard();
    // FLOW-19 (13 Dec 2026 audit): the first Expected rows are past their date and offer Set new date;
    // a row still ahead of its date keeps Confirm date, so the folded rows are shown first.
    const more = screen.getByTestId("ward-discharge-more-expected");
    fireEvent.click(within(more).getByRole("button"));
    const row = expectedRows()[0];
    expect(row, "the seed has an expected release with Confirm date").toBeDefined();
    const id = row!.getAttribute("data-release-id")!;
    expect(stateOf(id)).toBe("expected");

    fireEvent.click(within(row!).getByRole("button", { name: "Confirm date" }));
    await waitFor(() => expect(stateOf(id)).toBe("confirmed"));
    const undo = await screen.findByRole("button", { name: /^Undo/ });
    expect(screen.getByText(/Date confirmed for/)).toBeInTheDocument();

    fireEvent.click(undo);
    await waitFor(() => expect(stateOf(id)).toBe("expected"));
  });
});
