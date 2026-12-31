import { act, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { WardDemoReset } from "@/components/ward-management/demo-reset/ward-demo-reset";
import { setWardFeatureFlagOnDevice } from "@/components/ward-management/shell/ward-feature-flag-store";
import { WardSharedSaveContext } from "@/components/ward-management/shell/ward-shared-save-context";
import { WardDemoClockPopover } from "@/components/ward-management/ward-demo-controls";
import { WardDemoPanel } from "@/components/ward-management/tools/ward-demo-panel";
import { WardFlowOverride, WardFlowProvider, useWardFlow } from "@/components/ward-management/ward-flow-provider";
import { WardGlobalSearch } from "@/components/ward-management/ward-global-search";
import { DEMO_CONTROLS_OFF } from "@/components/ward-management/ward-flow-raise";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

import { ResetDemoButton } from "./helpers/ward-reset-demo-button";

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn(), back: vi.fn() }),
  usePathname: () => "/bedchart",
  useSearchParams: () => new URLSearchParams(),
}));

/**
 * The Backend PR (#329) lets the shared workspace switch demo controls off. Every demo control then
 * shows as unavailable with its reason, instead of offering a change the server refuses.
 */

function SharedOff({ children }: { children: ReactNode }) {
  const value = useWardFlow();
  return <WardFlowOverride value={{ ...value, demoControlsAvailable: false }}>{children}</WardFlowOverride>;
}

function renderOff(node: ReactNode) {
  return render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <SharedOff>{node}</SharedOff>
    </WardFlowProvider>,
  );
}

afterEach(() => {
  act(() => setWardFeatureFlagOnDevice("demo-reset", null));
});

describe("demo controls when the shared workspace switches them off", () => {
  it("are on by default on this device", () => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <WardDemoPanel />
      </WardFlowProvider>,
    );
    expect(screen.getByRole("button", { name: "+15 min" })).toBeEnabled();
    expect(screen.queryByText(DEMO_CONTROLS_OFF)).toBeNull();
  });

  it("the Tools demo panel disables its scenario and clock controls and says why", () => {
    renderOff(<WardDemoPanel />);
    const note = screen.getByTestId("ward-tools-demo-off");
    expect(note).toHaveTextContent(DEMO_CONTROLS_OFF);
    for (const name of ["+15 min", "+1 hour", "Load from file"]) {
      const button = screen.getByRole("button", { name });
      expect(button, name).toBeDisabled();
      expect(button.getAttribute("aria-describedby"), name).toBe(note.id);
    }
    for (const radio of within(screen.getByRole("group", { name: "Demo scenario" })).getAllByRole("button")) {
      expect(radio).toBeDisabled();
    }
  });

  it("Reset demo is not offered while demo controls are off (D-693)", () => {
    renderOff(<ResetDemoButton />);
    expect(screen.queryByTestId("reset-demo")).toBeNull();
  });

  it("the Tools demo panel says why once, and its demo reset points at that one note", () => {
    act(() => setWardFeatureFlagOnDevice("demo-reset", true));
    renderOff(<WardDemoPanel />);
    const note = screen.getByTestId("ward-tools-demo-off");
    expect(screen.getAllByText(DEMO_CONTROLS_OFF)).toHaveLength(1);
    expect(screen.queryByTestId("ward-demo-reset-off")).toBeNull();
    expect(screen.getByTestId("ward-demo-reset-winter-surge").getAttribute("aria-describedby")).toContain(note.id);
  });

  it("the one tap demo reset disables its choices and never opens the confirm", () => {
    act(() => setWardFeatureFlagOnDevice("demo-reset", true));
    renderOff(<WardDemoReset />);
    const off = screen.getByTestId("ward-demo-reset-off");
    const choice = screen.getByTestId("ward-demo-reset-winter-surge");
    expect(choice).toBeDisabled();
    expect(choice.getAttribute("aria-describedby")).toContain(off.id);
    fireEvent.click(choice);
    expect(screen.queryByTestId("ward-demo-reset-confirm")).toBeNull();
  });

  it("the search clock command is disabled and described by a visible reason", () => {
    function Search() {
      const { movements, patients, referrals, units } = useWardFlow();
      return (
        <WardGlobalSearch
          movements={movements}
          patients={patients}
          referrals={referrals}
          units={units}
          now={NOW_ANCHOR}
        />
      );
    }
    renderOff(<Search />);
    fireEvent.focus(screen.getByTestId("ward-global-search-input"));
    const note = screen.getByTestId("ward-global-search-demo-off");
    expect(note).toHaveTextContent(DEMO_CONTROLS_OFF);
    const clock = screen.getByTestId("ward-global-search-cmd-advance-clock");
    // Unavailable but still focusable, so the reason beside it can be reached and read.
    expect(clock).toHaveAttribute("aria-disabled", "true");
    expect(clock.getAttribute("aria-describedby")).toBe(note.id);
  });
});

describe("the Demo tool on the signed-in site (REG-172, D-770)", () => {
  const signedIn = { unconfirmedSave: false, status: "ready" as const, error: null, retry: vi.fn() };
  const clock = <WardDemoClockPopover />;

  it("has no way in where the server switched its controls off", () => {
    renderOff(<WardSharedSaveContext.Provider value={signedIn}>{clock}</WardSharedSaveContext.Provider>);
    expect(screen.getByTestId("ward-demo-clock-pill")).toHaveTextContent(/^Board time/);
    expect(screen.queryByRole("button", { name: /Open demo controls/ })).toBeNull();
  });

  it("stays where the server allows it, and on the public demo", () => {
    const { unmount } = render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <WardSharedSaveContext.Provider value={signedIn}>{clock}</WardSharedSaveContext.Provider>
      </WardFlowProvider>,
    );
    expect(screen.getByRole("button", { name: /Open demo controls/ })).toBeInTheDocument();
    unmount();
    renderOff(clock);
    expect(screen.getByRole("button", { name: /Open demo controls/ })).toBeInTheDocument();
  });
});
