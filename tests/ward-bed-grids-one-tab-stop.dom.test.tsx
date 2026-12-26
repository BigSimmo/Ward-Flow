import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@/components/wf";
import { WardBoard } from "@/components/ward-management/board/ward-board";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR, unitById } from "@/components/ward-management/ward-sites";
import { WardBedsMatrix, type BedItem } from "@/components/ward-management/ward/ward-beds-matrix";
import { WardScreen } from "@/components/ward-management/ward/ward-screen";

const UNIT = "scgh-adult-open";

/** One Tab stop, on the first bed; Right moves it to the next bed; End to the last. */
function expectOneTabStop(grid: HTMLElement) {
  const beds = () => Array.from(grid.querySelectorAll<HTMLElement>("button"));
  const stops = () => beds().filter((bed) => bed.tabIndex === 0);
  expect(beds().length).toBeGreaterThan(2);
  expect(grid.tabIndex).toBe(-1);
  expect(stops()).toEqual([beds()[0]]);
  beds()[0]!.focus();
  fireEvent.keyDown(beds()[0]!, { key: "ArrowRight" });
  expect(document.activeElement).toBe(beds()[1]);
  expect(stops()).toEqual([beds()[1]]);
  fireEvent.keyDown(beds()[1]!, { key: "End" });
  expect(document.activeElement).toBe(beds().at(-1));
}

describe("F16: every ward bed grid is one Tab stop with arrow keys inside", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  it("the bed placement board, across its pods", () => {
    render(
      <ToastProvider>
        <WardFlowProvider initialNow={NOW_ANCHOR}>
          <WardScreen unitId={UNIT} />
        </WardFlowProvider>
      </ToastProvider>,
    );
    fireEvent.click(screen.getByTestId("ward-open-bed-board"));
    expectOneTabStop(screen.getByTestId("ward-bed-board-plan"));
  });

  it("the ward's grid view", () => {
    render(
      <ToastProvider>
        <WardFlowProvider initialNow={NOW_ANCHOR}>
          <WardBoard unitId={UNIT} />
        </WardFlowProvider>
      </ToastProvider>,
    );
    expectOneTabStop(screen.getByTestId("ward-board-beds"));
  });

  it("the full bed list", () => {
    const beds: BedItem[] = Array.from({ length: 6 }, (_, index) => ({
      bedNumber: index + 1,
      bedLabel: String(index + 1),
      status: "ready",
      statusText: "Ready",
      podId: "a",
    }));
    render(
      <WardBedsMatrix
        unit={unitById(UNIT)!}
        bedsList={beds}
        selectedBed={null}
        setSelectedBed={vi.fn()}
        selectedPod="all"
        setSelectedPod={vi.fn()}
        isMixed={false}
      />,
    );
    expectOneTabStop(screen.getByTestId("ward-bed-card-1").parentElement!.parentElement!);
  });
});
