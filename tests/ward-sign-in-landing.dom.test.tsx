// #804, #797 (multi-account test, 26 Oct 2026): a sign-in lands on whatever page the tab last
// showed, often another account's. A page closed to the new desk opens that desk's home instead of
// "This page belongs to another desk". Moving on clears the mark, so a later closed page is refused as before.
import "@testing-library/jest-dom/vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

const nav = vi.hoisted(() => ({ pathname: "/bedchart/capacity", replace: vi.fn() }));

vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useRouter: () => ({ push: vi.fn(), replace: nav.replace, prefetch: vi.fn(), back: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { WardAccessGate, WardAccessScope } from "@/components/ward-management/shell/ward-access";
import {
  markSignInLanding,
  resetWardAccessStoreForTests,
  setWardAccess,
} from "@/components/ward-management/shell/ward-access-store";
import { setWardFeatureFlagOnDevice } from "@/components/ward-management/shell/ward-feature-flag-store";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { rememberScreenReturn, takeScreenReturn } from "@/components/ward-management/ward-screen-return";
import type { WardAccess } from "@/components/ward-management/ward-role-access";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

const WARD2: WardAccess = { role: "ward", scope: { kind: "ward", unitIds: ["fsh-adult-secure"] } };

function renderGate() {
  return render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <WardAccessScope>
        <WardAccessGate>
          <p>Page body</p>
        </WardAccessGate>
      </WardAccessScope>
    </WardFlowProvider>,
  );
}

function signInAs(access: WardAccess, landedOn: string) {
  act(() => {
    setWardFeatureFlagOnDevice("role-access", true);
    setWardAccess(access, { fromServer: true });
    markSignInLanding(landedOn);
  });
}

afterEach(() => {
  cleanup();
  nav.pathname = "/bedchart/capacity";
  nav.replace.mockReset();
  act(() => {
    setWardFeatureFlagOnDevice("role-access", null);
    resetWardAccessStoreForTests();
  });
});

describe("a sign-in that lands on a page closed to the new desk", () => {
  it("opens the desk's own home, not the refusal (#804)", () => {
    signInAs(WARD2, "/bedchart/capacity");
    renderGate();
    expect(nav.replace).toHaveBeenCalledWith("/bedchart/ward/fsh-adult-secure");
    expect(screen.getByText("Opening your home")).toHaveAttribute("role", "status");
    expect(screen.queryByText("This page belongs to another desk")).toBeNull();
  });

  it("says no refusal when the page was left open by the person before (REG-298)", () => {
    rememberScreenReturn("/bedchart/capacity", "account-a");
    signInAs(WARD2, "/bedchart/capacity");
    renderGate();
    expect(screen.getByText("Opening your home")).toHaveAttribute("role", "status");
    expect(screen.queryByTestId("ward-access-own-home-notice")).toBeNull();
    expect(takeScreenReturn("account-b")).toBe("/bedchart");
  });

  it("opens the ED desk's own home when landing on bed-meeting with query parameters", () => {
    nav.pathname = "/bedchart/bed-meeting";
    signInAs({ role: "ed", scope: { kind: "ed", edId: "rph-ed" } }, "/bedchart/bed-meeting?ward=rph-adult");
    renderGate();
    expect(nav.replace).toHaveBeenCalledWith("/bedchart/ed/rph-ed");
    expect(screen.getByText("Opening your home")).toHaveAttribute("role", "status");
    expect(screen.queryByText("This page belongs to another desk")).toBeNull();
  });

  it("opens the desk's own home when the landed path includes query parameters", () => {
    nav.pathname = "/bedchart/capacity";
    signInAs(WARD2, "/bedchart/capacity?view=site");
    renderGate();
    expect(nav.replace).toHaveBeenCalledWith("/bedchart/ward/fsh-adult-secure");
    expect(screen.getByText("Opening your home")).toHaveAttribute("role", "status");
    expect(screen.queryByText("This page belongs to another desk")).toBeNull();
  });

  it("says a page was not found only when the address matches no page (REG-239)", () => {
    document.title = "Before";
    nav.pathname = "/bedchart/no-such-page";
    signInAs(WARD2, "/bedchart/somewhere-else");
    const view = renderGate();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Page not found");
    expect(document.title).toBe("Page not found — BedChart");
    // An unknown ward answers as a refused one does (WF-13).
    nav.pathname = "/bedchart/ward/no-such-ward";
    view.unmount();
    // REG-212: the tab's own title comes back when the refusal leaves.
    expect(document.title).toBe("Before");
    renderGate();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("This page belongs to another desk");
    expect(document.title).toBe("This page belongs to another desk — BedChart");
  });

  it("still refuses a closed page the person moves to later", () => {
    signInAs(WARD2, "/bedchart/somewhere-else");
    renderGate();
    expect(screen.getByText("This page belongs to another desk")).toBeInTheDocument();
    expect(nav.replace).not.toHaveBeenCalled();
  });
});
