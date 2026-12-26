import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { AlertsScreen } from "@/components/ward-management/alerts/alerts-screen";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

import { installMatchMediaStub } from "./setup/jsdom.setup";

/**
 * P017 (UI audit, 27 Oct 2026): on a phone, Broadcast sat right beside Next alert, so a thumb aiming
 * for the next alert could start a statewide broadcast. Q153 (Josh, 1 Nov 2026): the phone hero shows
 * one action, Next alert. DA-046 (26 Dec 2026): Broadcast alert is in the More menu by name, and opens
 * the composer, never a send.
 */
afterEach(() => installMatchMediaStub(false));

describe("phone Alerts hero: one action, Broadcast apart from it", () => {
  it("shows Next alert as the act row's only action and keeps Broadcast in the More menu", () => {
    installMatchMediaStub(true);
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <AlertsScreen />
      </WardFlowProvider>,
    );
    const act = screen.getByTestId("ward-alerts-next");
    expect(Array.from(act.querySelectorAll("button")).map((button) => button.getAttribute("aria-label"))).toEqual([
      "Open next",
    ]);
    expect(screen.queryByRole("button", { name: "Broadcast alert" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "More alert tools" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Broadcast alert" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });
});
