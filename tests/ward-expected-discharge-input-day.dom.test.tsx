import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ children, href, ...props }: { children: ReactNode; href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

import { WardBoard } from "@/components/ward-management/board/ward-board";
import { WardFlowProvider, useWardFlow } from "@/components/ward-management/ward-flow-provider";
import { MINUTES_PER_DAY } from "@/components/ward-management/ward-clock";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

const FUTURE_DAY = (Math.floor(NOW_ANCHOR / MINUTES_PER_DAY) + 3) * MINUTES_PER_DAY;
const RECORDED_DEPARTURE = FUTURE_DAY + 14 * 60 + 7;

function FutureDepartureHarness() {
  const { admissions, dispatch, leaveBeds } = useWardFlow();
  const admission = admissions.find((row) => row.state === "occupied")!;
  return (
    <>
      <button
        onClick={() =>
          dispatch({
            type: "UPDATE_EXPECTED_DISCHARGE",
            role: "coordinator",
            now: NOW_ANCHOR,
            admissionId: admission.id,
            expectedDischargeAt: RECORDED_DEPARTURE,
          })
        }
      >
        Set future departure fixture
      </button>
      <output
        data-testid="departure-probe"
        data-admission={admission.id}
        data-date={admission.expectedDischargeAt}
        data-state={admission.state}
        data-leave-count={leaveBeds.length}
      />
      <WardBoard unitId={admission.unitId} />
    </>
  );
}

function openFutureDepartureEditor() {
  render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <FutureDepartureHarness />
    </WardFlowProvider>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Set future departure fixture" }));
  const probe = screen.getByTestId("departure-probe");
  expect(probe).toHaveAttribute("data-date", String(RECORDED_DEPARTURE));
  const tile = document.getElementById(`ward-board-tile-${probe.getAttribute("data-admission")}`)!;
  // The record already opens on the first bed that needs a look (redesign point 16), so press only a closed tile.
  if (tile.getAttribute("aria-pressed") !== "true") fireEvent.click(tile);
  fireEvent.click(screen.getByRole("button", { name: "Move the date" }));
  // W14 (design audit, 5 Nov 2026): the kit typed HH:MM box, not the browser time picker.
  expect(screen.getByLabelText("Expected discharge time")).toHaveAttribute("type", "text");
  expect(screen.getByLabelText("Expected discharge time")).toHaveValue("2:07 pm");
  expect(screen.getByRole("combobox", { name: "Discharge day" })).toHaveValue("recorded");
  return probe;
}

describe("expected departure clock input keeps its separately recorded day", () => {
  it("round-trips the future day and HH:mm unchanged", () => {
    const probe = openFutureDepartureEditor();
    const leaveCount = probe.getAttribute("data-leave-count");
    fireEvent.click(screen.getByRole("button", { name: "Save departure date" }));
    expect(probe).toHaveAttribute("data-date", String(RECORDED_DEPARTURE));
    expect(probe).toHaveAttribute("data-state", "occupied");
    expect(probe).toHaveAttribute("data-leave-count", leaveCount);
  });

  it("cancels clock edits, then saves a new HH:mm on the original future day", () => {
    const probe = openFutureDepartureEditor();
    const leaveCount = probe.getAttribute("data-leave-count");
    fireEvent.change(screen.getByLabelText("Expected discharge time"), { target: { value: "09:13" } });
    fireEvent.click(screen.getByRole("button", { name: "Cancel date change" }));
    expect(probe).toHaveAttribute("data-date", String(RECORDED_DEPARTURE));
    fireEvent.click(screen.getByRole("button", { name: "Move the date" }));
    expect(screen.getByLabelText("Expected discharge time")).toHaveValue("2:07 pm");
    fireEvent.change(screen.getByLabelText("Expected discharge time"), { target: { value: "09:13" } });
    fireEvent.click(screen.getByRole("button", { name: "Save departure date" }));
    expect(probe).toHaveAttribute("data-date", String(FUTURE_DAY + 9 * 60 + 13));
    expect(probe).toHaveAttribute("data-state", "occupied");
    expect(probe).toHaveAttribute("data-leave-count", leaveCount);
  });

  it("refuses a bad or unfinished time with words, and saves nothing (PR #1474 review)", () => {
    const probe = openFutureDepartureEditor();
    for (const typed of ["13:30 pm", "143"]) {
      fireEvent.change(screen.getByLabelText("Expected discharge time"), { target: { value: typed } });
      fireEvent.click(screen.getByRole("button", { name: "Save departure date" }));
      expect(screen.getByRole("alert")).toHaveTextContent("Type a time, like 2:30 pm or 14:30");
      expect(probe).toHaveAttribute("data-date", String(RECORDED_DEPARTURE));
      expect(screen.getByRole("button", { name: "Save departure date" })).toBeInTheDocument();
    }
    fireEvent.change(screen.getByLabelText("Expected discharge time"), { target: { value: "0913" } });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Save departure date" }));
    expect(probe).toHaveAttribute("data-date", String(FUTURE_DAY + 9 * 60 + 13));
  });
});
