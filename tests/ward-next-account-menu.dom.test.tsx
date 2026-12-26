// DK1 (Josh, 3 Nov 2026): the rail's person opens an account menu, not "Go to a desk". It names the
// person, then Settings, Switch desk (an account with more than one membership) or, in the
// local demo, "Try another desk (demo)", and Sign out when signed in. The phone Menu's who row names
// the person and the same account actions are plain rows. All data here is synthetic.
import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

const router = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/bedchart",
  useRouter: () => ({ push: router.push, replace: vi.fn(), prefetch: vi.fn(), back: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { NextRailBody } from "@/components/ward-management/shell-next/next-rail-body";
import { NextPhoneMenu } from "@/components/ward-management/shell-next/next-phone-menu";
import { openWardMenu } from "@/components/ward-management/shell/ward-drawer-bus";
import {
  SharedSessionContext,
  type SharedSession,
} from "@/components/ward-management/shell/ward-shared-session-context";
import { ToastProvider } from "@/components/wf/toast-provider";
import { resetWardAccessStoreForTests, setWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { setWardFeatureFlagOnDevice } from "@/components/ward-management/shell/ward-feature-flag-store";
import { SEED_UNITS } from "@/components/ward-management/shell/ward-access-labels";
import { WardFlowOverride, WardFlowProvider, useWardFlow } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

import { installMatchMediaStub } from "./setup/jsdom.setup";

afterEach(() => {
  cleanup();
  act(() => setWardFeatureFlagOnDevice("role-access", null));
  resetWardAccessStoreForTests();
  installMatchMediaStub(false);
  router.push.mockReset();
});

function session(overrides: Partial<SharedSession> = {}): SharedSession {
  return {
    signOut: vi.fn(),
    logRecordView: vi.fn(),
    accountEmail: "synthetic-coordinator@example.invalid",
    ...overrides,
  };
}

function renderRail(signedIn: SharedSession | null = null, onOpenOperatorModal?: () => void) {
  return render(
    // Inside the provider: its own shared-access layer supplies no session in the local demo.
    <ToastProvider>
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <SharedSessionContext.Provider value={signedIn}>
          <NextRailBody onOpenOperatorModal={onOpenOperatorModal} />
        </SharedSessionContext.Provider>
      </WardFlowProvider>
    </ToastProvider>,
  );
}

function openAccountMenu() {
  const trigger = screen.getByTestId("ward-rail-persona-trigger");
  fireEvent.click(trigger);
  return screen.getByRole("menu", { name: "Account" });
}

function itemNames(menu: HTMLElement) {
  return within(menu)
    .getAllByRole("menuitem")
    .map((item) => item.textContent);
}

describe("rail account menu (DK1)", () => {
  it("is a menu button named for the person, not Go to a desk", () => {
    renderRail();
    const trigger = screen.getByTestId("ward-rail-persona-trigger");
    expect(trigger).toHaveAttribute("aria-haspopup", "menu");
    expect(trigger.getAttribute("aria-label")).toMatch(/^Dr S\. Orlenby, Bed coordinator\. Account menu$/u);
    expect(trigger.getAttribute("aria-label")).not.toMatch(/Go to a desk/u);
  });

  it("in the local demo offers Settings and Try another desk (demo), and no Sign out", () => {
    const openDesk = vi.fn();
    renderRail(null, openDesk);
    const menu = openAccountMenu();
    expect(within(menu).getByText("Dr S. Orlenby")).toBeInTheDocument();
    expect(within(menu).getByText(/^Bed coordinator/u)).toBeInTheDocument();
    expect(itemNames(menu)).toEqual([
      "Lock now",
      "Settings",
      "Try another desk (demo)",
      "More display settings",
      "Reset demo",
    ]);
    expect(within(menu).queryByRole("menuitem", { name: /Sign out/u })).toBeNull();

    fireEvent.click(within(menu).getByRole("menuitem", { name: "Try another desk (demo)" }));
    expect(openDesk).toHaveBeenCalledTimes(1);
  });

  // D-693: Reset demo's one home, with the confirm it had in Tools.
  it("asks before Reset demo, and says so once the demo is reset", () => {
    renderRail();
    fireEvent.click(within(openAccountMenu()).getByRole("menuitem", { name: "Reset demo" }));
    let dialog = screen.getByRole("dialog", { name: "Reset the demo?" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByText("Demo reset")).toBeNull();
    fireEvent.click(within(openAccountMenu()).getByRole("menuitem", { name: "Reset demo" }));
    dialog = screen.getByRole("dialog", { name: "Reset the demo?" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Reset demo" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByText("Demo reset")).toBeInTheDocument();
  });

  it("leaves Reset demo out where demo controls are off", () => {
    function Off({ children }: { children: ReactNode }) {
      return <WardFlowOverride value={{ ...useWardFlow(), demoControlsAvailable: false }}>{children}</WardFlowOverride>;
    }
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <Off>
          <SharedSessionContext.Provider value={session()}>
            <NextRailBody />
          </SharedSessionContext.Provider>
        </Off>
      </WardFlowProvider>,
    );
    expect(itemNames(openAccountMenu())).toEqual(["Lock now", "Settings", "More display settings", "Sign out"]);
  });

  it("goes to Settings from the menu", () => {
    renderRail();
    fireEvent.click(within(openAccountMenu()).getByRole("menuitem", { name: "Settings" }));
    expect(router.push).toHaveBeenCalledWith("/bedchart/settings");
  });

  it("signed in with several memberships: Switch desk and Sign out, and no separate rows", () => {
    const signedIn = session({ switchRole: vi.fn() });
    renderRail(signedIn);
    // Sign out and Switch role moved into the menu from their own rail rows.
    expect(screen.queryByTestId("ward-account-sign-out")).toBeNull();
    expect(screen.queryByTestId("ward-account-switch-role")).toBeNull();

    let menu = openAccountMenu();
    expect(within(menu).getByText("synthetic-coordinator@example.invalid")).toBeInTheDocument();
    expect(itemNames(menu)).toEqual([
      "Lock now",
      "Settings",
      "Switch desk",
      "More display settings",
      "Reset demo",
      "Sign out",
    ]);
    expect(within(menu).getByRole("separator")).toBeInTheDocument();
    fireEvent.click(within(menu).getByRole("menuitem", { name: "Switch desk" }));
    expect(signedIn.switchRole).toHaveBeenCalledTimes(1);

    menu = openAccountMenu();
    fireEvent.click(within(menu).getByRole("menuitem", { name: "Sign out" }));
    expect(signedIn.signOut).toHaveBeenCalledTimes(1);
  });

  it("signed in with one membership: no Switch desk and no demo desk", () => {
    renderRail(session());
    const menu = openAccountMenu();
    expect(itemNames(menu)).toEqual(["Lock now", "Settings", "More display settings", "Reset demo", "Sign out"]);
  });

  // Live audit item 22 (11 Nov 2026): on a front-door site the public demo offers Leave the demo,
  // which ends the demo code's pass through DELETE /api/session and opens the sign-in page.
  it("on a front-door demo site offers Leave the demo, which ends the pass", async () => {
    document.cookie = "wf_door=1; path=/";
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);
    const replace = vi.fn();
    vi.spyOn(window, "location", "get").mockReturnValue({ ...window.location, replace } as Location);
    try {
      renderRail();
      const menu = openAccountMenu();
      expect(itemNames(menu)).toEqual([
        "Lock now",
        "Settings",
        "Try another desk (demo)",
        "More display settings",
        "Reset demo",
        expect.stringMatching(/^Leave the demo/u),
      ]);
      fireEvent.click(within(menu).getByRole("menuitem", { name: /^Leave the demo/u }));
      await vi.waitFor(() => expect(replace).toHaveBeenCalledWith("/sign-in"));
      expect(fetchMock).toHaveBeenCalledWith("/api/session", expect.objectContaining({ method: "DELETE" }));
    } finally {
      document.cookie = "wf_door=; path=/; max-age=0";
      vi.unstubAllGlobals();
      vi.restoreAllMocks();
    }
  });

  // Review of PR #1626: a pass the server did not end still opens the demo, so the sign-in page is
  // not opened; a toast says so and the item stays to try again.
  it("stays on the demo and says so when the pass could not be ended", async () => {
    document.cookie = "wf_door=1; path=/";
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(null, { status: 500 })),
    );
    const replace = vi.fn();
    vi.spyOn(window, "location", "get").mockReturnValue({ ...window.location, replace } as Location);
    try {
      renderRail();
      fireEvent.click(within(openAccountMenu()).getByRole("menuitem", { name: /^Leave the demo/u }));
      expect(await screen.findByText("The demo could not end")).toBeInTheDocument();
      expect(replace).not.toHaveBeenCalled();
    } finally {
      document.cookie = "wf_door=; path=/; max-age=0";
      vi.unstubAllGlobals();
      vi.restoreAllMocks();
    }
  });

  // Review of PR #1626: a pass end the server confirms after the deadline removes the marker; the
  // page still offers Leave the demo, so trying again needs no reload.
  it("keeps Leave the demo on offer when the pass ends after the deadline", async () => {
    document.cookie = "wf_door=1; path=/";
    let reply: (response: Response) => void = () => {};
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise<Response>((resolve) => (reply = resolve))),
    );
    const replace = vi.fn();
    vi.spyOn(window, "location", "get").mockReturnValue({ ...window.location, replace } as Location);
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      renderRail();
      fireEvent.click(within(openAccountMenu()).getByRole("menuitem", { name: /^Leave the demo/u }));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(8_000);
      });
      expect(screen.getByText("The demo could not end")).toBeInTheDocument();
      // The late reply ends the pass and removes the marker.
      document.cookie = "wf_door=; path=/; max-age=0";
      await act(async () => {
        reply(new Response(null, { status: 204 }));
      });
      cleanup();
      renderRail();
      expect(itemNames(openAccountMenu())).toContainEqual(expect.stringMatching(/^Leave the demo/u));
      expect(replace).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
      document.cookie = "wf_door=; path=/; max-age=0";
      vi.unstubAllGlobals();
      vi.restoreAllMocks();
    }
  });

  it("never offers Leave the demo in a signed-in session, even on a front-door site", () => {
    document.cookie = "wf_door=1; path=/";
    try {
      renderRail(session());
      expect(itemNames(openAccountMenu())).not.toContain("Leave the demo");
    } finally {
      document.cookie = "wf_door=; path=/; max-age=0";
    }
  });
});

function renderPhoneMenu(signedIn: SharedSession | null = null) {
  installMatchMediaStub(true);
  render(
    <ToastProvider>
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <SharedSessionContext.Provider value={signedIn}>
          <NextPhoneMenu
            returnFocusRef={createRef<HTMLButtonElement>()}
            tasksCount={0}
            activityUnread={0}
            onOpenDrawer={() => {}}
            onNewReferral={() => {}}
          />
        </SharedSessionContext.Provider>
      </WardFlowProvider>
    </ToastProvider>,
  );
  act(() => openWardMenu(null));
}

describe("phone Menu account rows (DK1)", () => {
  it("names the person and role in the who row, with no Go to a desk", async () => {
    renderPhoneMenu();
    const who = await screen.findByTestId("ward-phone-menu-who", {}, { timeout: 15_000 });
    expect(who).toHaveTextContent("Dr S. Orlenby");
    expect(who).toHaveTextContent("Bed coordinator");
    expect(who).not.toHaveTextContent("Go to a desk");
    expect(who.tagName).not.toBe("BUTTON");
  });

  it("offers Try another desk (demo) in the local demo, which opens the desk drawer", async () => {
    const user = userEvent.setup();
    renderPhoneMenu();
    const row = await screen.findByRole("button", { name: /Try another desk \(demo\)/u }, { timeout: 15_000 });
    expect(row).toHaveTextContent("Try another desk (demo)");
    expect(screen.queryByTestId("ward-phone-menu-sign-out")).toBeNull();
    await user.click(row);
    expect(await screen.findByRole("dialog", { name: "Go to a desk" }, { timeout: 15_000 })).toBeInTheDocument();
  });

  it("asks before Reset demo over the Menu, then closes the Menu", async () => {
    const user = userEvent.setup();
    renderPhoneMenu();
    await user.click(await screen.findByTestId("ward-phone-menu-reset-demo", {}, { timeout: 15_000 }));
    const dialog = screen.getByRole("dialog", { name: "Reset the demo?" });
    await user.click(within(dialog).getByRole("button", { name: "Reset demo" }));
    expect(await screen.findByText("Demo reset")).toBeInTheDocument();
    await vi.waitFor(() => expect(screen.queryByTestId("ward-phone-menu-reset-demo")).toBeNull());
  });

  it("signed in: Switch desk and Sign out rows call the session", async () => {
    const signedIn = session({ switchRole: vi.fn() });
    const user = userEvent.setup();
    renderPhoneMenu(signedIn);
    const row = await screen.findByRole("button", { name: /Switch desk/u }, { timeout: 15_000 });
    expect(row).toHaveTextContent("Switch desk");
    const signOut = screen.getByTestId("ward-phone-menu-sign-out");
    expect(signOut).toHaveTextContent("synthetic-coordinator@example.invalid");
    await user.click(signOut);
    expect(signedIn.signOut).toHaveBeenCalledTimes(1);
    // Switch desk closes the sheet first, so it is clicked last.
    await user.click(row);
    expect(signedIn.switchRole).toHaveBeenCalledTimes(1);
  });
});

/** A bed manager's desk: a desk with no drawn persona, which the public demo calls "Demo desk". */
function deskAsBedManager() {
  act(() => {
    setWardFeatureFlagOnDevice("role-access", true);
    setWardAccess({ role: "bed_manager", scope: { kind: "site", siteCode: SEED_UNITS[0]!.siteCode } });
  });
}

describe("Demo desk wording only in the public demo", () => {
  it("the account menu says Demo desk in the local demo and the rail says the role once on the shared signed-in site", () => {
    deskAsBedManager();
    const demo = renderRail();
    let trigger = screen.getByTestId("ward-rail-persona-trigger");
    // U56 (30 Nov 2026): the rail card names the desk by its role alone; the opened account menu
    // still says "Demo desk" once.
    expect(trigger).toHaveTextContent(/bed manager/iu);
    expect(screen.getByTestId("ward-rail")).not.toHaveTextContent(/Demo desk/u);
    expect(openAccountMenu()).toHaveTextContent("Demo desk");
    demo.unmount();

    renderRail(session());
    trigger = screen.getByTestId("ward-rail-persona-trigger");
    expect(trigger).toHaveTextContent(/bed manager/iu);
    expect(trigger).not.toHaveTextContent("Signed in");
    // The account's own name leads, the role follows once; the label carries the visible text.
    expect(trigger).toHaveTextContent("synthetic-coordinator");
    expect(trigger.getAttribute("aria-label")).toMatch(/^synthetic-coordinator, Site bed manager\./u);
    expect(screen.getByTestId("ward-rail")).not.toHaveTextContent(/Demo desk/u);
    expect(openAccountMenu()).not.toHaveTextContent(/Demo desk/u);
  });

  it("the phone Menu's who row shows the role once, not Demo desk, when signed in", async () => {
    deskAsBedManager();
    renderPhoneMenu(session());
    const who = await screen.findByTestId("ward-phone-menu-who", {}, { timeout: 15_000 });
    expect(who).toHaveTextContent(/bed manager/iu);
    expect(who).not.toHaveTextContent("Signed in");
    expect(who).not.toHaveTextContent("Demo desk");
  });

  it("the phone Menu's who row keeps Demo desk in the local demo", async () => {
    deskAsBedManager();
    renderPhoneMenu();
    const who = await screen.findByTestId("ward-phone-menu-who", {}, { timeout: 15_000 });
    expect(who).toHaveTextContent(/bed manager/iu);
    expect(who).toHaveTextContent("Demo desk");
  });
});
