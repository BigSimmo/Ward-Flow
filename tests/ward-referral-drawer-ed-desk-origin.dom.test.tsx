// General audit fault 54: an ED desk could pick another hospital's department as the referrer, which
// saved the person onto a list the sender cannot see. Synthetic data only.
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { WardReferralDrawer } from "@/components/ward-management/referrals/ward-referral-drawer";
import { discardReferralDraft } from "@/components/ward-management/referrals/referral-draft-store";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { edById, NOW_ANCHOR } from "@/components/ward-management/ward-sites";

vi.mock("@/components/ward-management/shell/ward-access-store", async (original) => ({
  ...(await original<typeof import("@/components/ward-management/shell/ward-access-store")>()),
  useEffectiveWardAccess: () => ({ role: "ed", scope: { kind: "ed", edId: "rph-ed" } }),
}));

afterEach(() => {
  cleanup();
  discardReferralDraft();
});

describe("an ED desk's referring department", () => {
  it("is the desk's own and cannot be changed", () => {
    expect(edById("rph-ed")).toBeDefined();
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <WardReferralDrawer onClose={() => {}} initialPatientId="PT-023" />
      </WardFlowProvider>,
    );
    const steps = within(screen.getByRole("group", { name: "Referral sections" }));
    fireEvent.click(steps.getByRole("button", { name: /^Referral/ }));
    const origin = screen.getByLabelText(/Referring emergency department/);
    expect(origin).toHaveValue(edById("rph-ed")!.siteCode);
    expect(origin).toBeDisabled();
  });
});
