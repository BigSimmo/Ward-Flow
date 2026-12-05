import { act, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

/**
 * Help's Show me names a Settings section through the address (#display). Settings reads the address
 * when it opens, and also when only the hash changes while it is already open (review on #826).
 * Settings by role (Josh, 3 Nov 2026, ST1): one page of sections, so the named section scrolls into
 * view and its jump button is marked current; an old name (#device, #profile) lands on its new section
 * (Display, You).
 */

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/bedchart/settings",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

import { SettingsScreen } from "@/components/ward-management/settings/settings-screen";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { ToastProvider } from "@/components/wf";

afterEach(() => window.history.replaceState(null, "", window.location.pathname));

describe("Settings and the address hash", () => {
  it("opens the named tab when the hash changes while Settings is open (R3: real tabs)", () => {
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
      callback(0);
      return 0;
    });
    render(
      <ToastProvider>
        <WardFlowProvider>
          <SettingsScreen />
        </WardFlowProvider>
      </ToastProvider>,
    );
    const pane = (id: string) =>
      screen.getByTestId("ward-settings-screen").querySelector<HTMLElement>(`[data-pane="${id}"]`);
    expect(pane("display")).not.toBeNull();
    expect(pane("display")).not.toBeVisible();
    act(() => {
      window.location.hash = "device";
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    });
    expect(pane("display")).toBeVisible();
    expect(screen.getByTestId("ward-settings-jump-display")).toHaveAttribute("aria-selected", "true");
    act(() => {
      window.location.hash = "profile";
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    });
    // One section at a time: the tab that was open hides.
    expect(pane("you")).toBeVisible();
    expect(pane("display")).not.toBeVisible();
    expect(screen.getByTestId("ward-settings-jump-you")).toHaveAttribute("aria-selected", "true");
    expect(screen.getByTestId("ward-settings-jump-display")).toHaveAttribute("aria-selected", "false");
    vi.restoreAllMocks();
  });

  it("is a tablist: tabs name their panels, and the arrow keys, Home and End move between them (R3 review)", () => {
    render(
      <ToastProvider>
        <WardFlowProvider>
          <SettingsScreen />
        </WardFlowProvider>
      </ToastProvider>,
    );
    const list = screen.getByRole("tablist", { name: "Settings sections" });
    const tabs = within(list).getAllByRole("tab");
    expect(tabs.length).toBeGreaterThan(2);
    const first = tabs[0]!;
    const second = tabs[1]!;
    expect(first).toHaveAttribute("aria-selected", "true");
    expect(first).toHaveAttribute("tabindex", "0");
    expect(second).toHaveAttribute("tabindex", "-1");
    const panel = document.getElementById(first.getAttribute("aria-controls")!)!;
    expect(panel).toHaveAttribute("role", "tabpanel");
    expect(panel).toHaveAttribute("aria-labelledby", first.id);
    fireEvent.keyDown(list, { key: "ArrowRight" });
    expect(second).toHaveAttribute("aria-selected", "true");
    expect(second).toHaveFocus();
    fireEvent.keyDown(list, { key: "End" });
    expect(tabs[tabs.length - 1]).toHaveAttribute("aria-selected", "true");
    fireEvent.keyDown(list, { key: "ArrowRight" });
    expect(first).toHaveAttribute("aria-selected", "true");
    fireEvent.keyDown(list, { key: "ArrowLeft" });
    expect(tabs[tabs.length - 1]).toHaveAttribute("aria-selected", "true");
  });
});
