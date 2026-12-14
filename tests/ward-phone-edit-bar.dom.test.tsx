// Edit bottom bar (Josh, 16 Nov 2026): each desk chooses what the phone bar's four spots open, kept
// on this device. The + stays in the middle; a choice already in the bar swaps places. Synthetic data.
import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { createRef, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

const nav = vi.hoisted(() => ({ pathname: "/bedchart" }));

vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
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
import { openWardEditBar, openWardMenu } from "@/components/ward-management/shell/ward-drawer-bus";
import { resetWardAccessStoreForTests, setWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { setWardFeatureFlagOnDevice } from "@/components/ward-management/shell/ward-feature-flag-store";
import {
  DOCK_STORAGE_KEY,
  parseDockChoices,
  resetDockChoicesForTests,
} from "@/components/ward-management/shell/ward-dock-store";
import { ToastProvider } from "@/components/wf/toast-provider";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

import { installMatchMediaStub } from "./setup/jsdom.setup";

afterEach(() => {
  cleanup();
  nav.pathname = "/bedchart";
  resetWardAccessStoreForTests();
  resetDockChoicesForTests();
  setWardFeatureFlagOnDevice("role-access", null);
  installMatchMediaStub(false);
});

function renderPhoneMenu() {
  installMatchMediaStub(true);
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
}

async function openEditBar() {
  renderPhoneMenu();
  await screen.findByTestId("ward-phone-dock", {}, { timeout: 15_000 });
  // R3 navigation tidy (5 Dec 2026): Settings, Display is the one way in (its Edit button sends this).
  act(() => openWardEditBar());
  return screen.findByTestId("ward-phone-edit-bar", {}, { timeout: 15_000 });
}

const dockNames = () =>
  [...screen.getByTestId("ward-phone-dock").querySelectorAll("a, button")]
    .map((tab) => tab.textContent?.trim() ?? "")
    .filter((name) => name !== "");

describe("Edit bottom bar", () => {
  it("is no longer a row in the phone Menu (R3: it lives in Settings, Display)", async () => {
    renderPhoneMenu();
    await screen.findByTestId("ward-phone-dock", {}, { timeout: 15_000 });
    act(() => openWardMenu(null));
    await screen.findByTestId("ward-phone-menu-tools", {}, { timeout: 15_000 });
    expect(screen.queryByTestId("ward-phone-menu-edit-bar")).toBeNull();
  });

  // Review (16 Nov 2026): the transport officer's standard bar already carries the Alerts page, so
  // Alerts is offered once and choosing it swaps the tab rather than drawing a second Alerts.
  it("offers Alerts once on a desk whose bar already has the Alerts page", async () => {
    act(() => {
      setWardFeatureFlagOnDevice("role-access", true);
      setWardAccess({ role: "officer", scope: { kind: "jobs" } } as never);
    });
    const bar = await openEditBar();
    const alertsTiles = within(bar)
      .getAllByRole("button")
      .filter((tile) => tile.getAttribute("data-testid")?.startsWith("ward-phone-edit-bar-option-"))
      .filter((tile) => /Alerts/u.test(tile.textContent ?? ""));
    expect(alertsTiles).toHaveLength(1);
    fireEvent.click(within(bar).getByTestId("ward-phone-edit-bar-spot-0"));
    fireEvent.click(alertsTiles[0]!);
    expect(dockNames().filter((name) => name.includes("Alerts"))).toHaveLength(1);
  });

  it("draws the bar's spots, with the first picked", async () => {
    const bar = await openEditBar();
    const spots = within(within(bar).getByTestId("ward-phone-edit-bar-preview")).getAllByRole("button");
    expect(spots.map((spot) => spot.getAttribute("aria-label"))).toEqual([
      "Far left: Home",
      "Left of +: Waiting",
      "Right of +: Alerts",
      "Far right: Menu",
    ]);
    expect(spots[0]).toHaveAttribute("aria-pressed", "true");
    expect(within(bar).getByTestId("ward-phone-edit-bar-option-page:command")).toHaveAttribute("aria-pressed", "true");
  });

  it("places a page in a spot, swaps a choice already in the bar, and keeps it on this device", async () => {
    const bar = await openEditBar();
    fireEvent.click(within(bar).getByTestId("ward-phone-edit-bar-spot-1"));
    fireEvent.click(within(bar).getByTestId("ward-phone-edit-bar-option-page:capacity"));
    expect(dockNames().some((name) => name.includes("Capacity"))).toBe(true);
    expect(dockNames().some((name) => name.includes("Waiting"))).toBe(false);
    // Menu is already far right, so choosing it for the far left swaps the two.
    fireEvent.click(within(bar).getByTestId("ward-phone-edit-bar-spot-0"));
    fireEvent.click(within(bar).getByTestId("ward-phone-edit-bar-option-menu"));
    expect(parseDockChoices(window.localStorage.getItem(DOCK_STORAGE_KEY)).coordinator).toEqual([
      "menu",
      "page:capacity",
      "queue",
      "page:command",
    ]);
    fireEvent.click(within(bar).getByTestId("ward-phone-edit-bar-reset"));
    expect(window.localStorage.getItem(DOCK_STORAGE_KEY)).toBeNull();
  });
});

describe("the standard bar (D-436 item 5)", () => {
  it("draws a bar saved before the Menu slot existed as saved", async () => {
    window.localStorage.setItem(
      DOCK_STORAGE_KEY,
      JSON.stringify({ coordinator: ["page:command", "page:capacity", "queue", "tools"] }),
    );
    renderPhoneMenu();
    await screen.findByTestId("ward-phone-dock", {}, { timeout: 15_000 });
    const names = dockNames();
    expect(names.some((name) => name.includes("Capacity"))).toBe(true);
    expect(names.some((name) => name.includes("Tools"))).toBe(true);
    expect(screen.queryByTestId("ward-phone-dock-menu")).toBeNull();
  });

  it("lights the bar's Menu slot on a page no other tab owns, and not on Home", async () => {
    renderPhoneMenu();
    const menu = await screen.findByTestId("ward-phone-dock-menu", {}, { timeout: 15_000 });
    expect(menu).not.toHaveAttribute("data-here");
    cleanup();
    nav.pathname = "/bedchart/capacity";
    renderPhoneMenu();
    expect(await screen.findByTestId("ward-phone-dock-menu", {}, { timeout: 15_000 })).toHaveAttribute("data-here");
  });
});

describe("the bottom bar store", () => {
  it("keeps a bar saved before the Menu slot existed (FLOW-23)", () => {
    const saved = ["page:command", "page:capacity", "queue", "tools"];
    expect(parseDockChoices(JSON.stringify({ coordinator: saved })).coordinator).toEqual(saved);
    expect(parseDockChoices(JSON.stringify({ coordinator: ["menu", "alerts"] })).coordinator).toEqual([
      "menu",
      "alerts",
    ]);
  });

  it("keeps known desks and slot keys only", () => {
    expect(parseDockChoices("nope")).toEqual({});
    expect(
      parseDockChoices(
        JSON.stringify({
          coordinator: ["page:delays", "tools"],
          ward: ["page:<b>"],
          nobody: ["tools"],
          ed: ["a", "b", "c", "d", "e"],
        }),
      ),
    ).toEqual({ coordinator: ["page:delays", "tools"] });
  });
});
