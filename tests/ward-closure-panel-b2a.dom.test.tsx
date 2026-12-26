import "@testing-library/jest-dom/vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { WardClosurePanel } from "@/components/ward-management/capacity/ward-closure-panel";
import { WARD_CLOSURE_REASON_IDS, WARD_REOPEN_AFTER_HOURS } from "@/components/ward-management/capacity/ward-closure";
import { WardFlowProvider, useWardFlow } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

/** B2a (27 Oct 2026): P001 a refused close keeps the inputs, P021 reopen asks, P086 the draft survives. */
const refusal = vi.hoisted(() => ({ on: false }));
vi.mock("@/components/ward-management/ward-flow-provider", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/components/ward-management/ward-flow-provider")>();
  return {
    ...real,
    useWardFlowSelect: ((...keys: string[]) => {
      const select = real.useWardFlowSelect as unknown as (...k: string[]) => Record<string, unknown>;
      const selected = select(...keys);
      if (!refusal.on || !("dispatch" in selected)) return selected;
      return { ...selected, dispatch: () => ({ status: "refused", message: "Someone else changed this ward first." }) };
    }) as unknown as typeof real.useWardFlowSelect,
  };
});

const UNIT = seedWardFlowState().units[0]!;

function Panel() {
  const { units, now } = useWardFlow();
  const unit = units.find((candidate) => candidate.id === UNIT.id)!;
  return <WardClosurePanel unit={unit} now={now} actor={{ role: "coordinator" }} />;
}

const renderPanel = () =>
  render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <Panel />
    </WardFlowProvider>,
  );

function chooseAndConfirmClose() {
  fireEvent.click(within(screen.getByTestId("ward-closure-reason")).getByRole("button", { name: "Staffing" }));
  fireEvent.click(within(screen.getByTestId("ward-closure-reopen-after")).getByRole("button", { name: "In 8 hours" }));
  fireEvent.click(screen.getByTestId("ward-closure-close"));
  fireEvent.click(screen.getByRole("button", { name: `Close ${UNIT.name}` }));
}

afterEach(() => {
  vi.useRealTimers();
  refusal.on = false;
  window.sessionStorage.clear();
});

describe("ward closure panel B2a", () => {
  it("keeps the reason and reopening time when the close is refused (P001)", () => {
    refusal.on = true;
    renderPanel();
    chooseAndConfirmClose();
    expect(screen.getByRole("heading", { name: `Close ${UNIT.name} to admissions` })).toBeInTheDocument();
    expect(screen.getByTestId("ward-closure-reason")).toHaveAttribute("data-value", "staffing");
    expect(screen.getByTestId("ward-closure-reopen-after")).toHaveAttribute("data-value", "8");
  });

  it("clears the inputs once the ward has closed (P001)", () => {
    renderPanel();
    chooseAndConfirmClose();
    fireEvent.click(screen.getByTestId("ward-closure-reopen"));
    fireEvent.click(screen.getByRole("button", { name: `Reopen ${UNIT.name}` }));
    expect(screen.getByTestId("ward-closure-reason")).toHaveAttribute("data-value", "");
    expect(screen.getByTestId("ward-closure-reopen-after")).toHaveAttribute("data-value", "");
  });

  it("asks before reopening, and Cancel leaves the ward closed (P021)", () => {
    renderPanel();
    chooseAndConfirmClose();
    fireEvent.click(screen.getByTestId("ward-closure-reopen"));
    expect(screen.getByRole("dialog", { name: `Reopen ${UNIT.name} to admissions?` })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Keep as is" }));
    expect(screen.getByRole("heading", { name: `${UNIT.name} closed to admissions` })).toBeInTheDocument();
  });

  it("keeps the chosen reason after the panel is left and opened again (P086)", () => {
    vi.useFakeTimers();
    const first = renderPanel();
    fireEvent.click(within(screen.getByTestId("ward-closure-reason")).getByRole("button", { name: "Staffing" }));
    fireEvent.click(
      within(screen.getByTestId("ward-closure-reopen-after")).getByRole("button", { name: "In 12 hours" }),
    );
    // The draft store saves after 500 ms of no change; fake time runs it exactly (TE-08).
    act(() => vi.advanceTimersByTime(600));
    first.unmount();
    renderPanel();
    expect(screen.getByTestId("ward-closure-reason")).toHaveAttribute("data-value", "staffing");
    expect(screen.getByTestId("ward-closure-reopen-after")).toHaveAttribute("data-value", "12");
    // D-691: a kept draft says so, as the legal forms' note does, until its choices are put back.
    expect(screen.getByTestId("ward-closure-draft-restored")).toHaveTextContent("Draft restored");
    fireEvent.click(within(screen.getByTestId("ward-closure-reason")).getByRole("button", { pressed: true }));
    fireEvent.click(within(screen.getByTestId("ward-closure-reopen-after")).getByRole("button", { name: "Not known" }));
    expect(screen.queryByTestId("ward-closure-draft-restored")).toBeNull();
  });

  it("keeps only listed choices in the draft, and drops anything else (D-691)", () => {
    vi.useFakeTimers();
    const first = renderPanel();
    // Nothing on the form can be typed into, so nothing typed can be kept.
    const form = screen.getByTestId("ward-closure-panel");
    expect(form.querySelectorAll("input, textarea, [contenteditable]")).toHaveLength(0);
    expect(screen.queryByTestId("ward-closure-draft-restored")).toBeNull();
    fireEvent.click(within(screen.getByTestId("ward-closure-reason")).getByRole("button", { name: "Staffing" }));
    act(() => vi.advanceTimersByTime(600));
    first.unmount();
    const key = Object.keys(window.sessionStorage).find((name) => name.includes("ward-closure"))!;
    const kept = JSON.parse(window.sessionStorage.getItem(key)!) as { value: string };
    const draft = JSON.parse(kept.value) as Record<string, string>;
    expect(Object.keys(draft).sort()).toEqual(["reason", "reopenAfter"]);
    expect(WARD_CLOSURE_REASON_IDS).toContain(draft.reason);
    expect(["", ...WARD_REOPEN_AFTER_HOURS.map(String)]).toContain(draft.reopenAfter);

    for (const tampered of [
      { reason: "typed words", reopenAfter: "" },
      { reason: "staffing", reopenAfter: "typed words" },
    ]) {
      window.sessionStorage.setItem(key, JSON.stringify({ ...kept, value: JSON.stringify(tampered) }));
      const view = renderPanel();
      expect(screen.getByTestId("ward-closure-reason")).toHaveAttribute("data-value", "");
      expect(screen.queryByTestId("ward-closure-draft-restored")).toBeNull();
      expect(window.sessionStorage.getItem(key)).toBeNull();
      view.unmount();
    }
  });

  it("forgets the saved draft when both choices are put back (P086)", () => {
    vi.useFakeTimers();
    const first = renderPanel();
    fireEvent.click(within(screen.getByTestId("ward-closure-reason")).getByRole("button", { name: "Staffing" }));
    act(() => vi.advanceTimersByTime(600));
    fireEvent.click(within(screen.getByTestId("ward-closure-reason")).getByRole("button", { pressed: true }));
    act(() => vi.advanceTimersByTime(600));
    first.unmount();
    renderPanel();
    expect(screen.getByTestId("ward-closure-reason")).toHaveAttribute("data-value", "");
    expect(screen.getByTestId("ward-closure-reopen-after")).toHaveAttribute("data-value", "");
  });

  it("saves the same choices again after a close and a reopen (P086)", () => {
    vi.useFakeTimers();
    const first = renderPanel();
    chooseAndConfirmClose();
    fireEvent.click(screen.getByTestId("ward-closure-reopen"));
    fireEvent.click(screen.getByRole("button", { name: `Reopen ${UNIT.name}` }));
    fireEvent.click(within(screen.getByTestId("ward-closure-reason")).getByRole("button", { name: "Staffing" }));
    fireEvent.click(
      within(screen.getByTestId("ward-closure-reopen-after")).getByRole("button", { name: "In 8 hours" }),
    );
    act(() => vi.advanceTimersByTime(600));
    first.unmount();
    renderPanel();
    expect(screen.getByTestId("ward-closure-reason")).toHaveAttribute("data-value", "staffing");
    expect(screen.getByTestId("ward-closure-reopen-after")).toHaveAttribute("data-value", "8");
  });
});
