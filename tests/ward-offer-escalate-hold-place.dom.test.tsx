// V3-10 (D-436): on the Offered to wards cards Escalate always holds its place beside Chase; before a
// ward's answer is late it is a quiet unavailable button that says why. Synthetic data.
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { EscalateNoReply } from "@/components/ward-management/referrals/referral-no-reply-timers";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

afterEach(cleanup);

const movement = seedWardFlowState().movements.find((row) => !row.meetingActions?.length)!;

function renderEscalate(holdPlace: boolean) {
  render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <EscalateNoReply
        movement={movement}
        wait={undefined}
        now={NOW_ANCHOR}
        personName="Test, Person"
        holdPlace={holdPlace}
      />
    </WardFlowProvider>,
  );
}

describe("Escalate holds its place", () => {
  it("shows an unavailable Escalate that says why before an answer is late", () => {
    renderEscalate(true);
    const button = screen.getByTestId(`ward-offer-escalate-later-${movement.id}`);
    expect(button).toHaveAttribute("aria-disabled", "true");
    expect(button).toHaveAccessibleDescription(/Opens once a ward's answer for Test, Person is late/u);
    fireEvent.click(button);
    expect(screen.queryByTestId(`ward-offer-escalated-${movement.id}`)).toBeNull();
  });

  it("draws nothing where the place is not held", () => {
    renderEscalate(false);
    expect(screen.queryByRole("button")).toBeNull();
  });
});
