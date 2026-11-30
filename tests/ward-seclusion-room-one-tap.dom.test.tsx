import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { useEffect } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { SeclusionFormsView } from "@/components/ward-management/restrictive-practice/seclusion-forms-view";
import { WardFlowProvider, useWardFlow } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { ToastProvider } from "@/components/wf";

/*
 * Item 29 (30 Nov 2026 rulings, friction challenge Q6): on the Forms page's Seclusion view, a marked
 * seclusion room changes to its other state in one tap, with Undo marking it back. Room availability
 * only; no episode start or end is touched. A room nobody has marked keeps the two-choice dialog.
 * Synthetic seed only.
 */
afterEach(cleanup);

const held: { api?: ReturnType<typeof useWardFlow> } = {};
function Capture() {
  const flow = useWardFlow();
  useEffect(() => {
    held.api = flow;
  });
  return null;
}

function renderView() {
  render(
    <ToastProvider>
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <Capture />
        <SeclusionFormsView />
      </WardFlowProvider>
    </ToastProvider>,
  );
}

const roomStatus = (unitId: string) =>
  held.api!.units.find((unit) => unit.id === unitId)?.restrictivePractice?.seclusionRoom?.status;

describe("Item 29: the seclusion room's state in one tap with Undo", () => {
  it("marks a room by its two-choice dialog first, then flips it in one tap and undoes it", async () => {
    renderView();
    const rooms = screen.getByTestId("seclusion-rooms");
    const first = within(rooms).getAllByRole("listitem")[0]!;
    const unitId = first.getAttribute("data-testid")!.replace("seclusion-room-", "");
    if (roomStatus(unitId) === undefined) {
      fireEvent.click(within(first).getByRole("button", { name: /^Mark /u }));
      const dialog = screen.getByTestId("seclusion-room-dialog");
      fireEvent.click(within(dialog).getByRole("radio", { name: "Available" }));
      await act(async () => {
        fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
      });
    }
    const before = roomStatus(unitId);
    const episodes = held.api!.units.find((unit) => unit.id === unitId)?.restrictivePractice?.episodes;
    expect(before).toBeDefined();
    const toggle = screen.getByTestId(`seclusion-room-toggle-${unitId}`);
    expect(toggle).toHaveTextContent(before === "available" ? "Mark out of service" : "Mark available");
    await act(async () => {
      fireEvent.click(toggle);
    });
    expect(roomStatus(unitId)).toBe(before === "available" ? "out_of_service" : "available");
    expect(screen.queryByTestId("seclusion-room-dialog")).toBeNull();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /^Undo/u }));
    });
    expect(roomStatus(unitId)).toBe(before);
    // No episode was started or ended by either tap.
    expect(held.api!.units.find((unit) => unit.id === unitId)?.restrictivePractice?.episodes).toEqual(episodes);
  });
});
