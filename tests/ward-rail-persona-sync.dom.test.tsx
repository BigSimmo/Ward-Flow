import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { COMMUNITY_TEAM_PAGES } from "@/components/ward-management/community/community-derivations";
import { NextRailBody as WardRail } from "@/components/ward-management/shell-next/next-rail-body";
// CB-1 (Josh, 6 Nov 2026): three cases stay on the retired rail until Josh decides, because the live
// rail has no equivalent. Its person opens the account menu, not "Go to a desk" (DK1, 3 Nov 2026),
// and its menu follows the desk's access role, not the persona-sync event.
import { dispatchPersonaSyncForRole } from "@/components/ward-management/settings/persona-sync";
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
});

describe("one switcher from the rail (B6) and no persona listbox (DA-05 pattern)", () => {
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
