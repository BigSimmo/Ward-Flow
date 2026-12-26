import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { OfficerScreen } from "@/components/ward-management/officer/officer-screen";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { resetWardAccessStoreForTests, setWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { setWardFeatureFlagOnDevice } from "@/components/ward-management/shell/ward-feature-flag-store";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

afterEach(() => {
  cleanup();
  act(() => {
    setWardFeatureFlagOnDevice("role-access", null);
    resetWardAccessStoreForTests();
  });
});

function openHistoryAs(access: Parameters<typeof setWardAccess>[0]) {
  act(() => {
    setWardFeatureFlagOnDevice("role-access", true);
    setWardAccess(access);
  });
  render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <OfficerScreen />
    </WardFlowProvider>,
  );
  fireEvent.click(document.querySelector<HTMLElement>("#ward-officer-jobs-tab-history")!);
  return screen.getByRole("tab", { name: /^Arrived today/ });
}

/** FE-73: the officer's desk is never sent an arrived job (D-59), so a count there is always 0. */
describe("Transport History, Arrived today", () => {
  it("shows no count at the transport officer's desk", () => {
    expect(openHistoryAs({ role: "officer", scope: { kind: "jobs" } }).textContent).not.toMatch(/\d/u);
  });

  it("keeps the count for full access, which is sent arrived jobs", () => {
    expect(openHistoryAs({ role: "coordinator", scope: { kind: "statewide" } }).textContent).toMatch(/\d/u);
  });
});
