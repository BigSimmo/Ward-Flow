/** @vitest-environment jsdom */

import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterRowTapGuard } from "./helpers/ward-row-tap-clock";
import { afterEach, describe, expect, it, vi } from "vitest";

// Mock next/link for jsdom
vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { useWardFlow, WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { MINUTES_PER_DAY } from "@/components/ward-management/ward-clock";
import { WardScreen } from "@/components/ward-management/ward/ward-screen";

const UNIT_ID = "rph-adult-secure";

// 09:40 AM on Day 0 = 9 * 60 + 40 = 580 minutes
const OVERDUE_NOW = 580;

function ConfirmationTimes() {
  const { units, morningRollupConfirmations } = useWardFlow();
  const unit = units.find((candidate) => candidate.id === UNIT_ID)!;
  return (
    <>
      <output data-testid="latest-capacity-confirmation">{unit.allocatable.confirmedAt}</output>
      <output data-testid="latest-morning-confirmation">{morningRollupConfirmations[UNIT_ID]?.confirmedAt}</output>
    </>
  );
}

function ConfirmRollupHelper() {
  const { dispatch, now } = useWardFlow();
  return (
    <button
      type="button"
      data-testid="helper-confirm-btn"
      onClick={() =>
        dispatch({
          type: "CONFIRM_MORNING_ROLLUP",
          role: "ward",
          now,
          unitId: UNIT_ID,
          actingUnitId: UNIT_ID,
          expectedDischarges: 3,
        })
      }
    >
      confirm
    </button>
  );
}

function SendBuzzHelper() {
  const { dispatch, now } = useWardFlow();
  return (
    <button
      type="button"
      data-testid="helper-send-buzz-btn"
      onClick={() =>
        dispatch({
          type: "SEND_WARD_BUZZ",
          role: "coordinator",
          now,
          unitId: UNIT_ID,
          message: "Please review and confirm ward capacity.",
          urgent: true,
        })
      }
    >
      send buzz
    </button>
  );
}

describe("WardScreen 09:30 Morning Rollup & Notification Center", () => {
  afterEach(cleanup);

  it("renders the 09:30 Morning Bed Rollup Overdue banner when now is past 09:30 and rollup is unconfirmed", () => {
    render(
      <WardFlowProvider initialNow={OVERDUE_NOW}>
        <ConfirmationTimes />
        <WardScreen unitId={UNIT_ID} />
      </WardFlowProvider>,
    );

    const initialCapacityTime = screen.getByTestId("latest-capacity-confirmation").textContent;
    const banner = screen.getByTestId("ward-morning-rollup-overdue-banner");
    expect(banner).toBeInTheDocument();
    expect(banner).toHaveTextContent("Morning discharge and bed numbers not confirmed, due 9:30 am");

    const confirmBtn = screen.getByTestId("ward-confirm-morning-rollup-btn");
    expect(confirmBtn).toBeInTheDocument();

    fireEvent.click(confirmBtn);

    expect(screen.queryByTestId("ward-morning-rollup-overdue-banner")).not.toBeInTheDocument();
    const confirmedBanner = screen.getByTestId("ward-morning-rollup-confirmed-banner");
    expect(confirmedBanner).toBeInTheDocument();
    expect(confirmedBanner).toHaveTextContent("Morning discharge and bed numbers confirmed (due 9:30 am)");
    expect(confirmedBanner).toHaveTextContent("Recorded 9:40 am");
    expect(screen.getByTestId("latest-capacity-confirmation")).toHaveTextContent(initialCapacityTime!);
    expect(screen.getByTestId("latest-morning-confirmation")).toHaveTextContent(String(OVERDUE_NOW));
  });

  it("keeps missed morning numbers on the evening shift's list, from the earlier shift and not overdue (REG-89)", () => {
    render(
      <WardFlowProvider initialNow={16 * 60}>
        <WardScreen unitId={UNIT_ID} />
      </WardFlowProvider>,
    );
    expect(screen.queryByTestId("ward-morning-rollup-overdue-banner")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Staffing, /u }));
    const row = screen.getByTestId("ward-morning-rollup-earlier-row");
    expect(row).toHaveTextContent("Morning bed numbers not confirmed, due 9:30 am");
    expect(row).toHaveTextContent("From the earlier shift");
    expect(screen.getByRole("tab", { name: /^Decisions/u })).toHaveAccessibleName(/from the earlier shift/u);
    afterRowTapGuard();
    fireEvent.click(screen.getByTestId("ward-confirm-morning-rollup-btn"));
    expect(screen.getByTestId("ward-morning-rollup-confirmed-banner")).toBeInTheDocument();
  });

  it("after midnight still lists yesterday's missed numbers, with nothing to press (REG-89)", () => {
    render(
      <WardFlowProvider initialNow={MINUTES_PER_DAY + 2 * 60}>
        <WardScreen unitId={UNIT_ID} />
      </WardFlowProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: /^Staffing, /u }));
    expect(screen.getByTestId("ward-morning-rollup-earlier-row")).toHaveTextContent("From the earlier shift");
    expect(screen.queryByTestId("ward-confirm-morning-rollup-btn")).not.toBeInTheDocument();
  });

  it("updates both confirmation times and clears the morning decision when the ward confirms both", async () => {
    render(
      <WardFlowProvider initialNow={OVERDUE_NOW}>
        <ConfirmationTimes />
        <WardScreen unitId={UNIT_ID} />
      </WardFlowProvider>,
    );

    fireEvent.click(screen.getByTestId("ward-confirm-numbers"));
    const input = await screen.findByTestId("ward-capacity-input");
    const newCount = (input as HTMLInputElement).value === "0" ? "1" : "0";
    fireEvent.change(input, { target: { value: newCount } });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Confirm beds and morning numbers" })));

    expect(screen.getByTestId("latest-capacity-confirmation")).toHaveTextContent(String(OVERDUE_NOW));
    expect(screen.getByTestId("latest-morning-confirmation")).toHaveTextContent(String(OVERDUE_NOW));
    expect(screen.queryByTestId("ward-morning-rollup-overdue-banner")).toBeNull();
    expect(screen.getByTestId("ward-morning-rollup-confirmed-banner")).toHaveTextContent("Recorded 9:40 am");

    fireEvent.click(screen.getByTestId("ward-confirm-numbers"));
    expect(
      await screen.findByText(`${newCount} ready now, last confirmed at 9:40 am · Nurse in charge.`, { exact: false }),
    ).toBeVisible();
    expect(screen.getByRole("button", { name: "Confirm beds" })).toBeVisible();
  });

  it("renders the confirmed banner when morning rollup is already recorded for today", () => {
    render(
      <WardFlowProvider initialNow={OVERDUE_NOW}>
        <ConfirmRollupHelper />
        <WardScreen unitId={UNIT_ID} />
      </WardFlowProvider>,
    );

    fireEvent.click(screen.getByTestId("helper-confirm-btn"));

    expect(screen.queryByTestId("ward-morning-rollup-overdue-banner")).not.toBeInTheDocument();
    const confirmedBanner = screen.getByTestId("ward-morning-rollup-confirmed-banner");
    expect(confirmedBanner).toBeInTheDocument();
    expect(confirmedBanner).toHaveTextContent("Morning discharge and bed numbers confirmed (due 9:30 am)");
    expect(confirmedBanner).toHaveTextContent("3 discharges planned today");
  });

  it("opens the WardNotificationCenter from the More menu's Notices item, and Close shuts it", async () => {
    render(
      <WardFlowProvider initialNow={OVERDUE_NOW}>
        <SendBuzzHelper />
        <WardScreen unitId={UNIT_ID} />
      </WardFlowProvider>,
    );

    // Redesign (31 Oct 2026): on a desktop, Notices is an item in the More menu, not its own button.
    expect(screen.queryByTestId("ward-notifications-toggle-btn")).not.toBeInTheDocument();

    // Notification center initially closed
    expect(screen.queryByTestId("ward-notification-center")).not.toBeInTheDocument();

    // Open from More
    fireEvent.click(screen.getAllByTestId("ward-hero-more")[0]!);
    fireEvent.click(await screen.findByRole("menuitem", { name: /^Notices/ }));
    expect(screen.getByTestId("ward-notification-center")).toBeInTheDocument();

    // Close
    fireEvent.click(screen.getByRole("button", { name: "Close notices" }));
    expect(screen.queryByTestId("ward-notification-center")).not.toBeInTheDocument();
  });

  it.each([
    ["morning", OVERDUE_NOW, true],
    ["evening", 16 * 60, false],
    ["night", 23 * 60, false],
  ] as const)(
    "lists missed morning numbers in Notices on the %s shift: only the shift that owes them (REG-89)",
    async (_shift, now, listed) => {
      render(
        <WardFlowProvider initialNow={now}>
          <WardScreen unitId={UNIT_ID} />
        </WardFlowProvider>,
      );
      fireEvent.click(screen.getAllByTestId("ward-hero-more")[0]!);
      fireEvent.click(await screen.findByRole("menuitem", { name: /^Notices/ }));
      expect(screen.getByTestId("ward-notification-center")).toBeInTheDocument();
      expect(screen.queryAllByTestId("ward-census-overdue")).toHaveLength(listed ? 1 : 0);
    },
  );
});
