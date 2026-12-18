import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

// 163: the bed manager's big "Update a bed" button on the page it names must visibly do its job.
// Synthetic data only.
vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
const navigation = vi.hoisted(() => ({ push: vi.fn(), path: "/bedchart/wards" }));
vi.mock("next/navigation", () => ({
  usePathname: () => navigation.path,
  useRouter: () => ({ push: navigation.push, replace: vi.fn(), refresh: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
}));

import { NextBar as WardBar } from "@/components/ward-management/shell-next/next-bar";
import { WardLiveRegion, resetWardLiveRegionForTests } from "@/components/ward-management/shell/ward-live-region";
import { resetWardAccessStoreForTests, setWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { setWardFeatureFlagOnDevice } from "@/components/ward-management/shell/ward-feature-flag-store";
import { WARD_NEW_REFERRAL_MENU } from "@/components/ward-management/ward-nav";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

afterEach(() => {
  cleanup();
  resetWardLiveRegionForTests();
  setWardFeatureFlagOnDevice("role-access", null);
  resetWardAccessStoreForTests();
  navigation.push.mockClear();
  navigation.path = "/bedchart/wards";
});

function renderDesk() {
  setWardFeatureFlagOnDevice("role-access", true);
  setWardAccess({ role: "bed_manager", scope: { kind: "site", siteCode: "FSH" } });
  render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <WardLiveRegion />
      <main id="main-content">
        <h1>Wards</h1>
      </main>
      <WardBar primaryAction={{ kind: "new-referral", label: "New referral", menu: WARD_NEW_REFERRAL_MENU }} />
    </WardFlowProvider>,
  );
}

describe("163: Go to Wards on the Wards page", () => {
  it("says where the person is and moves focus to the page, instead of a push that shows nothing", async () => {
    renderDesk();
    await userEvent.setup().click(screen.getByTestId("ward-bar-quick-start"));
    expect(navigation.push).not.toHaveBeenCalled();
    expect(document.getElementById("main-content")).toHaveFocus();
    expect(await screen.findByText(/You are on Wards\. Choose a bed to open or close\./u)).toBeInTheDocument();
  });

  it("still goes to the page from anywhere else", async () => {
    navigation.path = "/bedchart";
    renderDesk();
    await userEvent.setup().click(screen.getByTestId("ward-bar-quick-start"));
    expect(navigation.push).toHaveBeenCalledWith("/bedchart/wards");
  });
});
