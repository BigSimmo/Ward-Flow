import "@testing-library/jest-dom/vitest";
import { act, cleanup, configure, fireEvent, render, screen, within } from "@testing-library/react";
import { useEffect } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { EdScreen } from "@/components/ward-management/ed/ed-screen";
import {
  WardFlowProvider,
  useWardFlow,
  type WardFlowContextValue,
} from "@/components/ward-management/ward-flow-provider";
import { formatClock24 } from "@/components/ward-management/ward-clock";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

// Item 2, step B1 (D-296, question 6): "Change ED arrival time" in an ED board row's menu.
// A failed query must still fail, without copying a synthetic record's DOM into test logs.
configure({ getElementError: () => new Error("ED arrival correction query failed; diagnostics suppressed.") });

const ID = "WF-001";
const seen: { flow?: WardFlowContextValue } = {};
function Probe() {
  const value = useWardFlow();
  useEffect(() => {
    seen.flow = value;
  });
  return null;
}

function renderBoard() {
  render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <Probe />
      <EdScreen edId="arm-ed" />
    </WardFlowProvider>,
  );
}

function openCorrection() {
  fireEvent.click(screen.getByTestId(`ward-ed-change-arrival-${ID}`));
  return screen.getByTestId(`ward-ed-change-arrival-dialog-${ID}`);
}

const movement = () => seen.flow!.movements.find((m) => m.id === ID)!;

afterEach(() => {
  cleanup();
  sessionStorage.clear();
  localStorage.clear();
});

describe("Change ED arrival time", () => {
  it("opens on the recorded time, saves a corrected one into the history, and Save with no change records nothing", () => {
    renderBoard();
    const dialog = openCorrection();
    const before = movement();
    expect(before.originEdId).toBe("arm-ed");
    const box = within(dialog).getByTestId("ward-ed-referral-ed-arrival-time") as HTMLInputElement;
    expect(box.value).toBe(formatClock24(before.openedAt));

    // Save with nothing changed closes and records nothing.
    fireEvent.click(within(dialog).getByTestId(`ward-ed-change-arrival-save-${ID}`));
    expect(screen.queryByTestId(`ward-ed-change-arrival-dialog-${ID}`)).toBeNull();
    expect(movement().edArrivalHistory).toBeUndefined();

    // Thirty minutes earlier, on the same clock day, so the time alone reads it.
    const target = before.openedAt - 30;
    const again = openCorrection();
    fireEvent.change(within(again).getByTestId("ward-ed-referral-ed-arrival-time"), {
      target: { value: formatClock24(target) },
    });
    expect(within(again).getByTestId("ward-ed-referral-ed-arrival-helper")).toHaveTextContent(/in ED/);
    fireEvent.click(within(again).getByTestId(`ward-ed-change-arrival-save-${ID}`));
    expect(movement().openedAt).toBe(target);
    expect(movement().edArrivalHistory).toEqual([
      { arrivedAt: before.openedAt },
      expect.objectContaining({ by: "ed", arrivedAt: target }),
    ]);
  });

  it("will not save a blank time and says what to do beside Save", () => {
    renderBoard();
    const dialog = openCorrection();
    const box = within(dialog).getByTestId("ward-ed-referral-ed-arrival-time");
    fireEvent.change(box, { target: { value: "" } });
    fireEvent.click(within(dialog).getByTestId(`ward-ed-change-arrival-save-${ID}`));
    expect(screen.getByTestId(`ward-ed-change-arrival-dialog-${ID}`)).toBeInTheDocument();
    expect(dialog).toHaveTextContent("Type the ED arrival time to save.");
    const opened = movement().openedAt;
    expect(movement().edArrivalHistory).toBeUndefined();
    expect(movement().openedAt).toBe(opened);
  });
});

describe("Item 2c: a request with no ED arrival time recorded", () => {
  it("reads 'ED arrival time not recorded', offers Add, and the added time clears it", () => {
    renderBoard();
    const raisedAt = movement().openedAt;
    // The Undo of an added time is the one command that puts a row back to "not recorded".
    act(() => {
      seen.flow!.dispatch({
        type: "RECORD_ED_ARRIVAL_TIME",
        role: "ed",
        now: NOW_ANCHOR,
        movementId: ID,
        arrivedAt: raisedAt,
        expectedArrivedAt: raisedAt,
        restoreNotRecorded: true,
      });
    });
    expect(movement().edArrivalNotRecorded).toBe(true);
    expect(screen.getAllByText("ED arrival time not recorded").length).toBeGreaterThan(0);
    expect(screen.getByTestId(`ward-ed-change-arrival-${ID}`)).toHaveTextContent("Add ED arrival time");

    const dialog = openCorrection();
    const box = within(dialog).getByTestId("ward-ed-referral-ed-arrival-time") as HTMLInputElement;
    // The raise time is not an arrival, so the box starts empty.
    expect(box.value).toBe("");
    const target = raisedAt - 30;
    fireEvent.change(box, { target: { value: formatClock24(target) } });
    fireEvent.click(within(dialog).getByTestId(`ward-ed-change-arrival-save-${ID}`));
    expect(movement().edArrivalNotRecorded).toBeUndefined();
    expect(movement().openedAt).toBe(target);
  });
});
