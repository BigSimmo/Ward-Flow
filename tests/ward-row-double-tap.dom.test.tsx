import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useEffect, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { afterRowTapGuard } from "./helpers/ward-row-tap-clock";

/*
 * MR-01: a one-tap row button makes its row leave the list, so the next patient's row slides under the
 * finger. Two presses 250 ms apart record one patient; a press after 700 ms works. Synthetic data only.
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
import { onRowTap } from "@/components/ward-management/row-tap-guard";
import {
  WardFlowProvider,
  useWardFlow,
  type WardFlowContextValue,
} from "@/components/ward-management/ward-flow-provider";
import type { Unit } from "@/components/ward-management/ward-model";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { WardDecisionsCockpit } from "@/components/ward-management/ward/ward-decisions-cockpit";
import { WardDischargeNoticesCard } from "@/components/ward-management/ward/ward-discharge-notices";
import { useWalkRound, WardWalkRound, type WalkRoundBed } from "@/components/ward-management/ward/ward-walk-round";
import { ToastProvider } from "@/components/wf";

beforeEach(() => afterRowTapGuard());
afterEach(cleanup);

describe("MR-01: the shared guard", () => {
  it("counts from the press that acted, so ignored presses never hold off a later one", () => {
    const run = vi.fn();
    expect(onRowTap(run)).toBe(true);
    afterRowTapGuard(250);
    expect(onRowTap(run)).toBe(false);
    afterRowTapGuard(250);
    expect(onRowTap(run)).toBe(false);
    afterRowTapGuard(200);
    expect(onRowTap(run)).toBe(true);
    expect(run).toHaveBeenCalledTimes(2);
  });
});

describe("MR-01: Discharges, Confirm date", () => {
  let flow: WardFlowContextValue | undefined;
  function Capture() {
    const value = useWardFlow();
    useEffect(() => {
      flow = value;
    });
    return null;
  }
  const rows = () =>
    [...document.querySelectorAll<HTMLElement>("tr[data-release-id]")].filter((row) =>
      within(row).queryByRole("button", { name: "Confirm date" }),
    );
  const press = (row: HTMLElement) => fireEvent.click(within(row).getByRole("button", { name: "Confirm date" }));
  const stateOf = (id: string) => flow!.bedReleases.find((release) => release.id === id)!.state;

  it("confirms one person on a double tap, the next after the wait, and never holds back Undo", async () => {
    render(
      <ToastProvider>
        <WardFlowProvider initialNow={NOW_ANCHOR}>
          <Capture />
          <DischargeBoard />
        </WardFlowProvider>
      </ToastProvider>,
    );
    fireEvent.click(within(screen.getByTestId("ward-discharge-more-expected")).getByRole("button"));
    const first = rows()[0]!.dataset.releaseId!;
    press(rows()[0]!);
    await waitFor(() => expect(stateOf(first)).toBe("confirmed"));

    afterRowTapGuard(250);
    const second = rows()[0]!.dataset.releaseId!;
    expect(second).not.toBe(first);
    press(rows()[0]!);
    expect(stateOf(second)).toBe("expected");
    fireEvent.click(await screen.findByRole("button", { name: /^Undo/ }));
    await waitFor(() => expect(stateOf(first)).toBe("expected"));

    afterRowTapGuard(700);
    press(document.querySelector<HTMLElement>(`tr[data-release-id="${second}"]`)!);
    await waitFor(() => expect(stateOf(second)).toBe("confirmed"));
  });
});

describe("MR-01: ward desk", () => {
  const unit = { id: "rph-adult-secure", name: "Ward 2K", beds: 24 } as unknown as Unit;

  it("signs off one person on a double tap, and Undo still answers at once", () => {
    const undo = vi.fn();
    const one = vi.fn((report?: (recorded?: boolean, undo?: () => void) => void) => report?.(true, undo));
    const two = vi.fn();
    const ready = (id: string, title: string, onConfirm: typeof one) => ({
      id,
      title,
      badge: "Ready" as const,
      onConfirm,
    });
    const next = ready("b", "SYNTHETIC, Two", two);
    const view = render(<WardDecisionsCockpit unit={unit} departures={[ready("a", "SYNTHETIC, One", one), next]} />);
    fireEvent.click(screen.getAllByRole("button", { name: "Sign off" })[0]!);
    view.rerender(<WardDecisionsCockpit unit={unit} departures={[next]} />);
    afterRowTapGuard(250);
    fireEvent.click(screen.getByRole("button", { name: "Sign off" }));
    expect(one).toHaveBeenCalledOnce();
    expect(two).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /^Undo sign off for/ }));
    expect(undo).toHaveBeenCalledOnce();
    afterRowTapGuard(700);
    fireEvent.click(screen.getByRole("button", { name: "Sign off" }));
    expect(two).toHaveBeenCalledOnce();
  });

  it("clears one hold on a double tap", () => {
    const one = vi.fn();
    const two = vi.fn();
    const held = (id: string, onClear: () => void) => ({ id, title: id, badge: "Blocked" as const, onClear });
    const view = render(<WardDecisionsCockpit unit={unit} departures={[held("a", one), held("b", two)]} />);
    fireEvent.click(screen.getAllByRole("button", { name: "Clear" })[0]!);
    view.rerender(<WardDecisionsCockpit unit={unit} departures={[held("b", two)]} />);
    afterRowTapGuard(250);
    fireEvent.click(screen.getByRole("button", { name: "Clear" }));
    expect(one).toHaveBeenCalledOnce();
    expect(two).not.toHaveBeenCalled();
    afterRowTapGuard(700);
    fireEvent.click(screen.getByRole("button", { name: "Clear" }));
    expect(two).toHaveBeenCalledOnce();
  });

  it("never sends a notice on the tap that opened the card, yet sends two services in quick succession", () => {
    const send = vi.fn();
    onRowTap();
    render(<WardDischargeNoticesCard bedLabel="Bed 01" dueSoonHours={null} onSendService={send} onClose={vi.fn()} />);
    const buttons = screen.getAllByRole("button", { name: "Send notice" });
    afterRowTapGuard(250);
    fireEvent.click(buttons[0]!);
    expect(send).not.toHaveBeenCalled();
    afterRowTapGuard(700);
    fireEvent.click(buttons[0]!);
    fireEvent.click(buttons[1]!);
    expect(send).toHaveBeenCalledTimes(2);
  });
});

describe("MR-01: bed round", () => {
  const beds: WalkRoundBed[] = [1, 2, 3].map((bedNumber) => ({
    bedNumber,
    number: `0${bedNumber}`,
    name: `Synthetic ${bedNumber}`,
    note: "",
    stateWord: "Occupied",
    changeKey: "occupied",
    glyph: null,
    days: "",
    accessibleName: `Bed ${bedNumber}`,
  }));
  function Round() {
    const [round, setRound] = useWalkRound("ward-a", beds);
    return <WardWalkRound beds={beds} round={round} setRound={setRound} onOpenBed={vi.fn()} renderList={() => null} />;
  }

  it("marks one bed reviewed on a double tap, and the next after the wait", () => {
    render(<Round />);
    fireEvent.click(screen.getByRole("button", { name: "Start the round" }));
    const press = () => fireEvent.click(screen.getByRole("button", { name: "Reviewed, next bed" }));
    press();
    afterRowTapGuard(250);
    press();
    expect(screen.getByTestId("walk-round-progress")).toHaveTextContent("1 of 3 reviewed");
    expect(screen.getByRole("region", { name: "Bed 02, 2 of 3" })).toBeInTheDocument();
    afterRowTapGuard(700);
    press();
    expect(screen.getByTestId("walk-round-progress")).toHaveTextContent("2 of 3 reviewed");
  });
});
