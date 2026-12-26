import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { COMMUNITY_TEAM_PAGES } from "@/components/ward-management/community/community-derivations";
import { NextRailBody as WardRail } from "@/components/ward-management/shell-next/next-rail-body";
// CB-1 (Josh, 6 Nov 2026): three cases stay on the retired rail until Josh decides, because the live
// rail has no equivalent. Its person opens the account menu, not "Go to a desk" (DK1, 3 Nov 2026),
// and its menu follows the desk's access role, not the persona-sync event.
import { WardRail as RetiredWardRail } from "@/components/ward-management/shell/ward-rail";
import { dispatchPersonaSyncForRole } from "@/components/ward-management/settings/persona-sync";
import { popSheet, pushSheet } from "@/components/wf/sheet-focus";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { resetWardAccessStoreForTests, setWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { setWardFeatureFlagOnDevice } from "@/components/ward-management/shell/ward-feature-flag-store";

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: React.ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const route = { pathname: "/bedchart" };
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn(), back: vi.fn() }),
  usePathname: () => route.pathname,
  useSearchParams: () => new URLSearchParams(),
}));

afterEach(() => {
  cleanup();
  route.pathname = "/bedchart";
  act(() => dispatchPersonaSyncForRole("coordinator"));
});

function trigger() {
  return screen.getByTestId("ward-rail-persona-trigger");
}

describe("rail persona follows the desk", () => {
  it("shows a transport officer for the Transport desk and a community clinician for the Community desk", () => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <WardRail />
      </WardFlowProvider>,
    );

    act(() => dispatchPersonaSyncForRole("officer"));
    expect(trigger().getAttribute("aria-label")).toContain("Transport officer");
    expect(trigger().getAttribute("aria-label")).not.toContain("psychiatrist");

    act(() => dispatchPersonaSyncForRole("community"));
    expect(trigger().getAttribute("aria-label")).toContain("Community team clinician");
  });
});

describe("rail menu follows the chosen desk (Q201)", () => {
  it("links My ward to the ward chosen in Go to a desk, not the all-wards index", () => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <RetiredWardRail />
      </WardFlowProvider>,
    );
    act(() => dispatchPersonaSyncForRole("ward", "test-ward", "/bedchart/ward/test-ward"));
    const myWard = screen.getByRole("link", { name: /My ward/u });
    expect(myWard).toHaveAttribute("href", "/bedchart/ward/test-ward");
  });
});

describe("rail popover and sheets share one Escape", () => {
  // The rail's own Appearance button is gone (Josh, 26 Dec 2026): its choices sit in the account
  // menu, so Escape is pinned there.
  it("closes the account menu, which holds the appearance choices, and returns to its button", async () => {
    const user = userEvent.setup();
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <WardRail />
      </WardFlowProvider>,
    );
    expect(screen.queryByTestId("ward-rail-appearance-toggle")).toBeNull();
    await user.click(trigger());
    expect(trigger()).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("menuitemradio", { name: "Dark" })).toBeInTheDocument();
    // REG-205: Bright light has a preview of its own, and its name stays its words alone.
    const bright = screen.getByRole("menuitemradio", { name: "Bright light" });
    expect(bright.querySelector('[data-theme-preview="glare"]')).not.toBeNull();
    await user.keyboard("{Escape}");
    expect(trigger()).toHaveAttribute("aria-expanded", "false");
    expect(trigger()).toHaveFocus();
  });

  it("leaves the retired rail's popover open while a sheet is open, and closes it on the next press", () => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <RetiredWardRail />
      </WardFlowProvider>,
    );
    const appearance = screen.getByTestId("ward-rail-appearance-toggle");
    fireEvent.click(appearance);
    expect(appearance).toHaveAttribute("aria-expanded", "true");

    const sheetNode = document.createElement("div");
    document.body.appendChild(sheetNode);
    pushSheet("test-rail-sheet", sheetNode);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(appearance).toHaveAttribute("aria-expanded", "true");

    popSheet("test-rail-sheet");
    sheetNode.remove();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(appearance).toHaveAttribute("aria-expanded", "false");
    expect(appearance).toHaveFocus();
  });
});

describe("one switcher from the rail (B6) and no persona listbox (DA-05 pattern)", () => {
  // B6: "Go to a desk" is the one switcher. The person on the rail opens it directly, and the old
  // Switch persona list (an ARIA listbox holding buttons, an aria-required-children error) is gone.
  it("opens Go to a desk from the keyboard and returns focus to the person when it closes", async () => {
    const user = userEvent.setup();
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <RetiredWardRail />
      </WardFlowProvider>,
    );
    expect(trigger()).toHaveAttribute("aria-haspopup", "dialog");
    expect(trigger().getAttribute("aria-label")).toMatch(/Go to a desk\.$/u);
    trigger().focus();
    await user.keyboard("{Enter}");
    expect(await screen.findByRole("dialog", { name: "Go to a desk" }, { timeout: 15_000 })).toBeInTheDocument();
    expect(trigger()).toHaveAttribute("aria-expanded", "true");
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Go to a desk" })).not.toBeInTheDocument());
    expect(trigger()).toHaveAttribute("aria-expanded", "false");
    expect(trigger()).toHaveFocus();
  });

  it("has no listbox, no persona options and no second switcher in the rail", async () => {
    const user = userEvent.setup();
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <WardRail />
        <button type="button">Next on the page</button>
      </WardFlowProvider>,
    );
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(screen.queryAllByRole("option")).toHaveLength(0);
    expect(screen.queryByText("Switch persona")).toBeNull();
    expect(screen.queryByTestId("ward-rail-persona-popover")).toBeNull();
    // Nothing traps Tab: from the person, focus moves on to the page.
    trigger().focus();
    await user.tab();
    expect(trigger()).not.toHaveFocus();
  });

  it("opens the switcher on a press even when the press does not focus the button (Safari, macOS Firefox)", async () => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <RetiredWardRail />
      </WardFlowProvider>,
    );
    // WebKit does not focus a pressed <button>; the click alone must open the drawer.
    fireEvent.click(trigger());
    expect(await screen.findByRole("dialog", { name: "Go to a desk" }, { timeout: 15_000 })).toBeInTheDocument();
  });
});

describe("the person follows the desk (B6)", () => {
  afterEach(() => {
    act(() => setWardFeatureFlagOnDevice("role-access", null));
    resetWardAccessStoreForTests();
  });

  it("shows the ward's nurse in charge after a reload on a ward desk, not the coordinator", () => {
    act(() => setWardFeatureFlagOnDevice("role-access", true));
    act(() => setWardAccess({ role: "ward", scope: { kind: "ward", unitIds: ["rph-adult-secure"] } }));
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <WardRail />
      </WardFlowProvider>,
    );
    expect(trigger().getAttribute("aria-label")).toContain("Nurse in charge");
    expect(trigger().getAttribute("aria-label")).not.toContain("Bed coordinator");
  });
});

describe("a desk opened by its link (overall review, 20 Oct 2026)", () => {
  function renderAt(pathname: string) {
    route.pathname = pathname;
    return render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <WardRail />
      </WardFlowProvider>,
    );
  }

  it("keeps the coordinator and says which desk is being viewed", () => {
    renderAt("/bedchart/ed/rph-ed");
    expect(screen.getByTestId("ward-rail-viewing-desk")).toHaveTextContent("Viewing RPH ED as Bed coordinator");
    expect(trigger().getAttribute("aria-label")).toContain(
      // Q226 (Josh, 2 Nov 2026): the person card names the person as written.
      "Dr S. Orlenby, Bed coordinator. Viewing RPH ED as Bed coordinator.",
    );
  });

  it("names the ward and the transport desk the same way", () => {
    renderAt("/bedchart/ward/rph-adult-secure");
    expect(screen.getByTestId("ward-rail-viewing-desk")).toHaveTextContent(/^Viewing .+ as Bed coordinator$/u);
    cleanup();
    renderAt("/bedchart/transport/officer");
    expect(screen.getByTestId("ward-rail-viewing-desk")).toHaveTextContent(
      "Viewing the transport desk as Bed coordinator",
    );
  });

  it("names a community team by its own name, and stays general on the team index", () => {
    const team = COMMUNITY_TEAM_PAGES[0];
    renderAt(`/bedchart/community/${team.id}`);
    expect(screen.getByTestId("ward-rail-viewing-desk")).toHaveTextContent(`Viewing ${team.name} as Bed coordinator`);
    cleanup();
    renderAt("/bedchart/community/no-such-team");
    expect(screen.getByTestId("ward-rail-viewing-desk")).toHaveTextContent(
      "Viewing a community team as Bed coordinator",
    );
  });

  it("shows no viewing line on a network page or on the person's own kind of desk", () => {
    renderAt("/bedchart");
    expect(screen.queryByTestId("ward-rail-viewing-desk")).toBeNull();
    cleanup();
    act(() => dispatchPersonaSyncForRole("ed"));
    renderAt("/bedchart/ed/rph-ed");
    expect(screen.queryByTestId("ward-rail-viewing-desk")).toBeNull();
    expect(trigger().getAttribute("aria-label")).toContain("Triage liaison nurse");
  });
});
