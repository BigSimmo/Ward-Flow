import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { EdScreen } from "@/components/ward-management/ed/ed-screen";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import {
  bedHoldLapsed,
  PULL_EXPIRED_SENDER_STEP,
  pullLapsedBeforeBooking,
} from "@/components/ward-management/ward-bed-hold";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { CurrentBookingPull } from "./helpers/ward-current-pull";

/*
 * Live ED desk review (20 Dec 2026): two pulled beds 20 and 24 hours past their pull time limit still
 * offered "Record booking" as the row's next step, and the ED's Needs you list held only an amber
 * "Transport not booked". A lapsed pull with no transport booked now says "Pull expired" in the Next
 * cell (danger) and is an act-now Needs you row. Booking stays in the row menu behind the "bed still
 * held" tick (D-355). Seeded WF-004 (St John of God Midland ED) is pulled, no transport, and its pull
 * limit passed ten minutes before the anchor.
 */
function renderEd(renew = false) {
  return render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      {renew ? <CurrentBookingPull movementId="WF-004" /> : null}
      <EdScreen edId="sjgm-ed" />
    </WardFlowProvider>,
  );
}

describe("pullLapsedBeforeBooking", () => {
  const wf004 = seedWardFlowState().movements.find((movement) => movement.id === "WF-004")!;

  it("is true for a pulled bed past its limit with no transport booked", () => {
    expect(bedHoldLapsed(wf004.pullExpiresAt, NOW_ANCHOR)).toBe(true);
    expect(pullLapsedBeforeBooking(wf004, NOW_ANCHOR)).toBe(true);
  });

  it("is false before the limit, once transport is booked, and with no limit recorded", () => {
    expect(pullLapsedBeforeBooking(wf004, wf004.pullExpiresAt!)).toBe(false);
    expect(
      pullLapsedBeforeBooking({ ...wf004, transport: {} as NonNullable<typeof wf004.transport> }, NOW_ANCHOR),
    ).toBe(false);
    expect(pullLapsedBeforeBooking({ ...wf004, pullExpiresAt: undefined }, NOW_ANCHOR)).toBe(false);
    // A withdrawn journey, or one with an ED outcome, keeps its pulled stage but holds no bed.
    expect(pullLapsedBeforeBooking({ ...wf004, closure: {} as NonNullable<typeof wf004.closure> }, NOW_ANCHOR)).toBe(
      false,
    );
    expect(
      pullLapsedBeforeBooking({ ...wf004, edOutcome: {} as NonNullable<typeof wf004.edOutcome> }, NOW_ANCHOR),
    ).toBe(false);
  });
});

describe("ED board — a pull past its limit is not 'Record booking'", () => {
  it("shows Pull expired in place of the Record booking next step", () => {
    renderEd();
    expect(screen.queryByTestId("ward-ed-next-WF-004")).toBeNull();
    const cell = screen.getByTestId("ward-ed-pull-expired-WF-004");
    expect(cell).toHaveTextContent("Pull expired");
    expect(cell).toHaveTextContent(PULL_EXPIRED_SENDER_STEP);
  });

  it("lists it as an act-now Needs you row, not the amber Transport not booked", () => {
    renderEd();
    // Needs you is the first section of My list, opened by its switch in the page top.
    fireEvent.click(screen.getByRole("radio", { name: /^My list/u }));
    const row = screen.getByText("Pull expired", { selector: "b" }).closest("li")!;
    expect(row).toHaveTextContent(/Expired .* ago/u);
    // Act now (danger), never the amber "Transport not booked" with Record booking.
    expect(row.className).toMatch(/actNow/u);
    expect(screen.queryByText("Transport not booked", { selector: "b" })).toBeNull();
    expect(screen.queryByRole("button", { name: /Record booking: transport for/u })).toBeNull();
  });

  it("goes back to Record booking once the pull is extended", () => {
    renderEd(true);
    expect(screen.getByTestId("ward-ed-next-WF-004")).toHaveTextContent("Record booking");
    expect(screen.queryByTestId("ward-ed-pull-expired-WF-004")).toBeNull();
  });
});
