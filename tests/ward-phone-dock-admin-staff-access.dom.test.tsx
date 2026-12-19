// Item 5 (18 Dec 2026): the access admin's phone bar reaches Staff access, where requests wait.
import "@testing-library/jest-dom/vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import { createRef, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/bedchart/governance",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn(), back: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { NextPhoneMenu } from "@/components/ward-management/shell-next/next-phone-menu";
import { resetWardAccessStoreForTests, setWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { setWardFeatureFlagOnDevice } from "@/components/ward-management/shell/ward-feature-flag-store";
import { resetDockChoicesForTests } from "@/components/ward-management/shell/ward-dock-store";
import { ToastProvider } from "@/components/wf/toast-provider";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

import { installMatchMediaStub } from "./setup/jsdom.setup";

afterEach(() => {
  cleanup();
  resetWardAccessStoreForTests();
  resetDockChoicesForTests();
  setWardFeatureFlagOnDevice("role-access", null);
  installMatchMediaStub(false);
});

describe("access admin phone bar", () => {
  it("has Staff access beside Governance", () => {
    installMatchMediaStub(true);
    act(() => {
      setWardFeatureFlagOnDevice("role-access", true);
      setWardAccess({ role: "admin", scope: { kind: "statewide" } });
    });
    render(
      <ToastProvider>
        <WardFlowProvider initialNow={NOW_ANCHOR}>
          <NextPhoneMenu
            returnFocusRef={createRef<HTMLButtonElement>()}
            tasksCount={0}
            activityUnread={0}
            onOpenDrawer={() => {}}
            onNewReferral={() => {}}
          />
        </WardFlowProvider>
      </ToastProvider>,
    );
    const dock = screen.getByTestId("ward-phone-dock");
    const link = Array.from(dock.querySelectorAll("a")).find((a) => /Staff access/u.test(a.textContent ?? ""));
    expect(link).toBeTruthy();
    expect(link).toHaveAttribute("href", "/bedchart/settings#access");
  });
});
