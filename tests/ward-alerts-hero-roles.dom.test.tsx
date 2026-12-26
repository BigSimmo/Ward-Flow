import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { AlertsScreen } from "@/components/ward-management/alerts/alerts-screen";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { resetWardAccessStoreForTests, setWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { setWardFeatureFlagOnDevice } from "@/components/ward-management/shell/ward-feature-flag-store";
import { NOW_ANCHOR, allUnits } from "@/components/ward-management/ward-sites";

// Alerts redesign role views (Josh, 31 Oct 2026, "Yes to all"): a desk that can never broadcast
// is not shown a greyed Broadcast. Clinical sitting 26 Dec 2026, Q17: the officer owns transport alerts,
// so "Yours" lists them.
afterEach(() => {
  cleanup();
  act(() => {
    setWardFeatureFlagOnDevice("role-access", null);
    resetWardAccessStoreForTests();
  });
});

function renderAs(access: Parameters<typeof setWardAccess>[0]) {
  act(() => {
    setWardFeatureFlagOnDevice("role-access", true);
    setWardAccess(access);
  });
  render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <AlertsScreen />
    </WardFlowProvider>,
  );
}

describe("Alerts hero role branches", () => {
  it("keeps Broadcast and Yours for the coordinator", () => {
    renderAs({ role: "coordinator", scope: { kind: "statewide" } });
    expect(screen.getByRole("button", { name: "Broadcast alert" })).toBeInTheDocument();
    expect(screen.getAllByText("Yours").length).toBeGreaterThan(0);
  });

  it("leaves Broadcast out for a ward desk", () => {
    renderAs({ role: "ward", scope: { kind: "ward", unitIds: [allUnits()[0].id] } });
    expect(screen.queryByRole("button", { name: "Broadcast alert" })).not.toBeInTheDocument();
  });

  it("leaves Broadcast out for the transport officer, who has Yours (Q17)", () => {
    renderAs({ role: "officer", scope: { kind: "jobs" } });
    expect(screen.queryByRole("button", { name: "Broadcast alert" })).not.toBeInTheDocument();
    expect(screen.getAllByText("Yours").length).toBeGreaterThan(0);
  });
});
