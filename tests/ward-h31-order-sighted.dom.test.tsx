import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { OfficerScreen } from "@/components/ward-management/officer/officer-screen";
import { resetWardAccessStoreForTests, setWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { setWardFeatureFlagOnDevice } from "@/components/ward-management/shell/ward-feature-flag-store";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

/*
 * H-31 (Josh, 5 Dec 2026: "Yes, mock-up first"): the forms pack's transport order slot offers
 * "Record sighted" until someone records it, then reads "Sighted by <name> at <time>". Synthetic seed.
 */

/** RR-21 (clinical sitting 26 Dec 2026): the coordinator may not record a sighting, so sign in as the desk. */
beforeEach(() => {
  setWardFeatureFlagOnDevice("role-access", true);
  setWardAccess({ role: "officer", scope: { kind: "jobs" } });
});
afterEach(() => {
  cleanup();
  setWardFeatureFlagOnDevice("role-access", null);
  resetWardAccessStoreForTests();
});

function openForms(movementId: string) {
  render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <OfficerScreen />
    </WardFlowProvider>,
  );
  fireEvent.click(screen.getByTestId(`ward-officer-select-${movementId}`));
  fireEvent.click(within(screen.getByTestId("ward-officer-detail")).getByRole("tab", { name: /^Forms/ }));
  return screen.getByTestId(`ward-officer-forms-pack-${movementId}`);
}

describe("H-31: Record sighted beside the order check", () => {
  it("a sighted order says who and when, with no Record sighted control", () => {
    const pack = openForms("WF-006");
    expect(within(pack).getByTestId("ward-officer-order-sighted-WF-006")).toHaveTextContent(
      "Sighted by K. Marsh at 10:22 am · PDF",
    );
    expect(within(pack).queryByTestId("ward-officer-record-sighted-WF-006")).toBeNull();
  });

  it("records the typed name and time, and the order then reads Sighted by", async () => {
    const pack = openForms("WF-025");
    expect(within(pack).queryByTestId("ward-officer-order-sighted-WF-025")).toBeNull();
    fireEvent.click(within(pack).getByTestId("ward-officer-record-sighted-WF-025"));
    const dialog = screen.getByRole("dialog", { name: "Record order sighted" });
    fireEvent.change(within(dialog).getByLabelText("Your name or initials"), { target: { value: "A. Tester" } });
    await act(async () => {
      fireEvent.click(within(dialog).getByRole("button", { name: "Record sighted" }));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(within(dialog).queryByRole("alert")?.textContent ?? "").toBe("");
    expect(screen.queryByRole("dialog", { name: "Record order sighted" })).toBeNull();
    const after = screen.getByTestId("ward-officer-forms-pack-WF-025");
    expect(within(after).getByTestId("ward-officer-order-sighted-WF-025")).toHaveTextContent(
      /^Sighted by A\. Tester at \d{1,2}:\d{2} (am|pm) · PDF/,
    );
    expect(within(after).queryByTestId("ward-officer-record-sighted-WF-025")).toBeNull();
  });
});
