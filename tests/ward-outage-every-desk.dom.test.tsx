import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useLayoutEffect } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";

/*
 * Card 19 (Josh, 26 Dec 2026): every desk is told about a recorded outage (R2-50-07), the server being
 * away names the downtime pack (R2-50-04), and sign-out warns about an unprinted pack (R2-50-03).
 */
const desk = vi.hoisted(() => ({ role: "ed" as string }));
vi.mock("@/components/ward-management/ward-role-gate", async (original) => ({
  ...(await original<typeof import("@/components/ward-management/ward-role-gate")>()),
  useRouteRole: () => desk.role,
}));

import { IdleWarningSheet } from "@/components/ward-management/front-door/lock-cards";
import { setUnprintedPackWarning } from "@/components/ward-management/ward-unprinted-pack";
import { WardOfflineBanner } from "@/components/ward-management/shell/ward-offline-banner";
import { WardOutageRecordedLine } from "@/components/ward-management/shell/ward-outage-recorded-line";
import { WardSharedSaveContext } from "@/components/ward-management/shell/ward-shared-save-context";
import type { WardFlowEvent } from "@/components/ward-management/ward-flow-events";
import { useWardFlowSelect, WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

const handle: { dispatch: ((event: WardFlowEvent) => unknown) | null } = { dispatch: null };
function Grab() {
  const { dispatch } = useWardFlowSelect("dispatch");
  useLayoutEffect(() => {
    handle.dispatch = dispatch as (event: WardFlowEvent) => unknown;
  });
  return null;
}
function renderLine(ended: number) {
  render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <Grab />
      <WardOutageRecordedLine />
    </WardFlowProvider>,
  );
  expect(screen.queryByTestId("ward-outage-recorded-line")).toBeNull();
  act(() => {
    void handle.dispatch!({
      type: "RECORD_OUTAGE_WINDOW",
      role: "coordinator",
      now: NOW_ANCHOR,
      from: ended - 60,
      to: ended,
    });
  });
}

afterEach(() => {
  cleanup();
  setUnprintedPackWarning(false);
  desk.role = "ed";
});

describe("R2-50-07: the recorded outage on the other desks", () => {
  it.each(["ed", "bed_manager", "community", "officer"])("asks the %s desk to enter paper changes", (role) => {
    desk.role = role;
    renderLine(NOW_ANCHOR - 5);
    expect(screen.getByTestId("ward-outage-recorded-line")).toHaveTextContent(
      /^BedChart was down .+ to .+\. Enter anything your desk did on paper\.$/u,
    );
    fireEvent.click(screen.getByRole("button", { name: "Close the outage note" }));
    expect(screen.queryByTestId("ward-outage-recorded-line")).toBeNull();
  });

  it.each(["ward", "coordinator", "executive"])("leaves the %s desk to its own card or none", (role) => {
    desk.role = role;
    renderLine(NOW_ANCHOR - 5);
    expect(screen.queryByTestId("ward-outage-recorded-line")).toBeNull();
  });

  it("goes 24 hours after the outage ended", () => {
    renderLine(NOW_ANCHOR - 24 * 60 - 1);
    expect(screen.queryByTestId("ward-outage-recorded-line")).toBeNull();
  });
});

describe("R2-50-04: the server away with the network up", () => {
  const banner = (status: "ready" | "unavailable") =>
    render(
      <WardSharedSaveContext.Provider value={{ unconfirmedSave: false, status, error: null, retry: () => {} }}>
        <WardOfflineBanner />
      </WardSharedSaveContext.Provider>,
    );

  it("names the downtime pack, and says nothing while the server answers", () => {
    banner("ready");
    expect(screen.queryByTestId("ward-server-away-banner")).toBeNull();
    cleanup();
    banner("unavailable");
    expect(screen.getByTestId("ward-server-away-banner")).toHaveTextContent(
      "BedChart cannot be reached. Keep this page open. If BedChart stops: no downtime pack printed here yet.",
    );
  });
});

describe("R2-50-03: the idle warning names an unprinted pack", () => {
  it("offers the pack only while it is unprinted", () => {
    const stay = vi.fn();
    const sheet = (
      <IdleWarningSheet
        panelRef={{ current: null }}
        minutes={15}
        secondsLeft={50}
        warningSeconds={60}
        onStillHere={stay}
        onSignOutNow={() => undefined}
      />
    );
    render(sheet);
    expect(screen.queryByTestId("ward-idle-pack-unprinted")).toBeNull();
    act(() => setUnprintedPackWarning(true));
    expect(screen.getByTestId("ward-idle-pack-unprinted")).toHaveTextContent(
      "Your downtime pack is not printed. Signing out clears it. Open pack to print",
    );
    expect(screen.getByRole("link", { name: "Open pack to print" })).toHaveAttribute(
      "href",
      "/bedchart/reports/downtime",
    );
  });
});
