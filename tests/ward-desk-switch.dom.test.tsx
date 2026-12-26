// Visual desk on #576: under load, choosing Executive or Access admin in Go to a desk left the old
// page reading "This page belongs to another desk" until the new desk's home arrived. The access changes at once
// and the page follows, so the old page now says the desk is opening, and only that page, only for
// the wait (`markDeskSwitch` in shell/ward-access-store.ts, set by settings/operator-switcher-modal.tsx).
import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

const nav = vi.hoisted(() => ({ pathname: "/bedchart", push: vi.fn(), replace: vi.fn() }));

vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useRouter: () => ({ push: nav.push, replace: nav.replace, prefetch: vi.fn(), back: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import * as leaveGuard from "@/components/ward-management/shell/ward-leave-guard";
import { ToastProvider } from "@/components/wf/toast-provider";
import {
  DESK_SWITCH_WAIT_MS,
  OperatorSwitcherModal,
} from "@/components/ward-management/settings/operator-switcher-modal";
import { WardAccessGate, WardAccessScope } from "@/components/ward-management/shell/ward-access";
import {
  readWardAccessSnapshot,
  resetWardAccessStoreForTests,
  setWardAccess,
} from "@/components/ward-management/shell/ward-access-store";
import { setWardFeatureFlagOnDevice } from "@/components/ward-management/shell/ward-feature-flag-store";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

function app(withSwitcher: boolean) {
  return (
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <WardAccessScope>
        <ToastProvider>
          <WardAccessGate>
            <p>Coordinator home</p>
          </WardAccessGate>
          {withSwitcher ? <OperatorSwitcherModal isOpen onClose={() => undefined} /> : null}
        </ToastProvider>
      </WardAccessScope>
    </WardFlowProvider>
  );
}

function switchToExecutive() {
  act(() => setWardFeatureFlagOnDevice("role-access", true));
  const view = render(app(true));
  fireEvent.click(screen.getByTestId("workstation-open-executive"));
  return view;
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  nav.pathname = "/bedchart";
  nav.push.mockReset();
  nav.replace.mockReset();
  act(() => {
    setWardFeatureFlagOnDevice("role-access", null);
    resetWardAccessStoreForTests();
  });
});

describe("a desk switch on its way", () => {
  it("previews Executive by default and keeps the original coordinator's service scope", () => {
    const original = { role: "coordinator", scope: { kind: "service", service: "East Metro" } } as const;
    act(() => setWardAccess(original));
    switchToExecutive();
    expect(readWardAccessSnapshot()).toMatchObject({
      access: { role: "executive", scope: original.scope },
      previewOf: original,
    });
    expect(nav.push).toHaveBeenCalledWith("/bedchart/statistics");
  });

  it("cancels a pending Executive switch if the coordinator's scope changes", () => {
    let approve: (() => void) | undefined;
    const guard = vi.spyOn(leaveGuard, "confirmLeavingShell").mockImplementation((proceed) => {
      approve = proceed;
      return false;
    });
    try {
      switchToExecutive();
      expect(approve).toBeTypeOf("function");
      const restricted = { role: "coordinator", scope: { kind: "service", service: "East Metro" } } as const;
      act(() => setWardAccess(restricted));
      act(() => approve?.());
      expect(readWardAccessSnapshot()).toMatchObject({ access: restricted, previewOf: null });
      expect(nav.push).not.toHaveBeenCalled();
    } finally {
      guard.mockRestore();
    }
  });

  it("says the desk is opening on the page it left, not that the page is closed", () => {
    switchToExecutive();
    expect(nav.push).toHaveBeenCalledWith("/bedchart/statistics");
    expect(screen.getByText("Opening the Executive desk")).toHaveAttribute("role", "status");
    expect(screen.queryByText("This page belongs to another desk")).toBeNull();
    expect(screen.queryByText("Coordinator home")).toBeNull();
  });

  it("opens the new home once it arrives", () => {
    const view = switchToExecutive();
    nav.pathname = "/bedchart/statistics";
    view.rerender(app(false));
    expect(screen.getByText("Coordinator home")).toBeInTheDocument();
    expect(screen.queryByText(/^Opening the/)).toBeNull();
  });

  it("ends the switch once the new home arrives, so going Back to Ward Flow's own address sends the desk home", () => {
    const view = switchToExecutive();
    nav.pathname = "/bedchart/statistics";
    view.rerender(app(false));
    nav.pathname = "/bedchart";
    view.rerender(app(false));
    // DR-06: Home is closed to the Executive desk, so its own home replaces the address.
    expect(nav.replace).toHaveBeenCalledWith("/bedchart/statistics");
    expect(screen.queryByText("This page belongs to another desk")).toBeNull();
    expect(screen.queryByText(/^Opening the/)).toBeNull();
  });

  it("leaves another closed page closed while a switch is on its way", () => {
    switchToExecutive();
    cleanup();
    nav.pathname = "/bedchart/movements";
    render(app(false));
    expect(screen.getByText("This page belongs to another desk")).toBeInTheDocument();
  });

  it("shows the closed screen if the new home has not arrived after the wait", () => {
    vi.useFakeTimers();
    // A closed page other than Home: Home itself sends the desk on to its own home (DR-06).
    nav.pathname = "/bedchart/movements";
    switchToExecutive();
    expect(screen.getByText("Opening the Executive desk")).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(DESK_SWITCH_WAIT_MS));
    expect(screen.getByText("This page belongs to another desk")).toHaveFocus();
  });
});
