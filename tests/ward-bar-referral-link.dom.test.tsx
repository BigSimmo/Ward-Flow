import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

/**
 * The referral slide-out is the one place a referral is written (Josh, 8 Oct 2026). Every link to
 * `/bedchart/referrals/new` — the patient page's Refer, the board's New referral, a search
 * preview — opens the slide-out in place, and arriving on that route opens it over the board.
 */

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const route = { pathname: "/bedchart" };
const replace = vi.fn();
vi.mock("next/navigation", () => ({
  usePathname: () => route.pathname,
  useRouter: () => ({ push: vi.fn(), replace, refresh: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
}));

import { discardReferralDraft } from "@/components/ward-management/referrals/referral-draft-store";
import { NextBar as WardBar } from "@/components/ward-management/shell-next/next-bar";
import { CLOSING_BACK_TIMEOUT_MS } from "@/components/ward-management/shell/ward-bar-model";
import { WardLiveRegion, resetWardLiveRegionForTests } from "@/components/ward-management/shell/ward-live-region";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { resetServiceScopeForTests } from "@/components/ward-management/shell/ward-service-store";
import { useDirtyStateGuard } from "@/components/ward-management/use-dirty-state-guard";

function DirtyPage() {
  useDirtyStateGuard({ isDirty: true, confirmMessage: "Keep the other form open?" });
  return null;
}

function renderBarWith(children?: ReactNode) {
  return render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <WardLiveRegion />
      <WardBar primaryAction={{ kind: "none" }} />
      {children}
    </WardFlowProvider>,
  );
}

afterEach(() => {
  resetWardLiveRegionForTests();
  discardReferralDraft();
  route.pathname = "/bedchart";
  replace.mockReset();
  window.history.replaceState(null, "", "/");
  resetServiceScopeForTests();
});

describe("a link to the referral route opens the slide-out in place", () => {
  it.each(["indexed", "legacy"])(
    "closes a %s drawer in one tap over another dirty form, which stays, and a later Back off the page still asks (X loop, 7 Dec 2026)",
    async (entry) => {
      renderBarWith(<DirtyPage />);
      fireEvent.click(screen.getByTestId("ward-bar-tools-trigger"));
      const tools = await screen.findByRole("dialog", { name: "Tools" });
      const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
      // A compensating step lands at once, so no suppressed popstate is left for later tests.
      const go = vi.spyOn(window.history, "go").mockImplementation(() => {
        fireEvent.popState(window, { state: window.history.state });
      });
      const back = vi.spyOn(window.history, "back").mockImplementation(() => {
        fireEvent.popState(window, {
          state:
            entry === "indexed"
              ? { ...window.history.state, __wfHistoryIndex: window.history.state.__wfHistoryIndex - 1 }
              : null,
        });
      });
      try {
        fireEvent.click(within(tools).getByRole("button", { name: /^Close$/ }));
        expect(back).toHaveBeenCalledTimes(1);
        // The drawer's Back stays on this page: the other form is not asked about and does not undo it.
        expect(confirm).not.toHaveBeenCalled();
        expect(go).not.toHaveBeenCalled();
        await waitFor(() => expect(screen.queryByRole("dialog", { name: "Tools" })).toBeNull());
        if (entry === "indexed") {
          // The approval was used up: a real Back off the page still asks for the dirty form.
          const index = window.history.state.__wfHistoryIndex as number;
          fireEvent.popState(window, { state: { ...window.history.state, __wfHistoryIndex: index - 1 } });
          expect(confirm).toHaveBeenCalledTimes(1);
        }
      } finally {
        back.mockRestore();
        go.mockRestore();
        confirm.mockRestore();
      }
    },
  );

  it("keeps the chosen-service announcement after the pending history close", async () => {
    renderBarWith();
    fireEvent.click(screen.getByTestId("ward-bar-service-trigger"));
    const panel = await screen.findByTestId("ward-bar-service-panel");
    const back = vi.spyOn(window.history, "back").mockImplementation(() => {});
    try {
      fireEvent.click(within(panel).getByRole("button", { name: /^East Metro\b/ }));
      expect(back).toHaveBeenCalledOnce();
      expect(screen.getByTestId("ward-live-region")).toHaveTextContent("Service set to East Metro.");
      window.history.replaceState(null, "");
      fireEvent.popState(window);
      await waitFor(() => expect(screen.queryByTestId("ward-bar-service-panel")).toBeNull());
      expect(screen.getByTestId("ward-live-region")).toHaveTextContent("Service set to East Metro.");
    } finally {
      back.mockRestore();
    }
  });

  it("closes the sheet at once and holds a new open until its history step lands (Josh, 16 Nov 2026)", async () => {
    renderBarWith();
    fireEvent.click(screen.getByTestId("ward-bar-tools-trigger"));
    const tools = await screen.findByRole("dialog", { name: "Tools" });
    const back = vi.spyOn(window.history, "back").mockImplementation(() => {});
    try {
      fireEvent.click(within(tools).getByRole("button", { name: /^Close$/ }));
      expect(back).toHaveBeenCalledOnce();
      // The X answers straight away: the sheet does not wait for the browser's Back to land.
      await waitFor(() => expect(screen.queryByRole("dialog", { name: "Tools" })).toBeNull());

      // A tap on an opener while that Back is still landing is kept, not dropped, and runs after it.
      fireEvent.click(screen.getByTestId("ward-bar-tools-trigger"));
      expect(screen.queryByRole("dialog", { name: "Tools" })).toBeNull();
      window.history.replaceState(null, "");
      fireEvent.popState(window);
      await screen.findByRole("dialog", { name: "Tools" });
      expect(window.history.state.wardDrawer).toBe("tools");
      expect(back).toHaveBeenCalledOnce();
    } finally {
      back.mockRestore();
    }
  });

  it("stops waiting for a closing Back that never lands", async () => {
    renderBarWith();
    fireEvent.click(screen.getByTestId("ward-bar-tools-trigger"));
    const tools = await screen.findByRole("dialog", { name: "Tools" });
    const back = vi.spyOn(window.history, "back").mockImplementation(() => {});
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      fireEvent.click(within(tools).getByRole("button", { name: /^Close$/ }));
      fireEvent.click(screen.getByTestId("ward-bar-tools-trigger"));
      expect(screen.queryByRole("dialog", { name: "Tools" })).toBeNull();
      act(() => {
        vi.advanceTimersByTime(CLOSING_BACK_TIMEOUT_MS);
      });
    } finally {
      vi.useRealTimers();
      back.mockRestore();
    }
    await screen.findByRole("dialog", { name: "Tools" });
  });

  it("opens the referral sheet and does not navigate", async () => {
    renderBarWith(<a href="/bedchart/referrals/new?patientId=PT-001&source=community&refer=community">Refer</a>);
    expect(screen.queryByTestId("ward-bar-referral-sheet")).toBeNull();

    const link = screen.getByRole("link", { name: "Refer" });
    const notPrevented = fireEvent.click(link);

    // `fireEvent` returns false when a handler called preventDefault: the browser follows nothing.
    expect(notPrevented, "the click still navigates").toBe(false);
    const sheet = await screen.findByTestId("ward-bar-referral-sheet");
    expect(within(sheet).getByTestId("ward-referral-refer-to-community")).toHaveAttribute("aria-pressed", "true");
    expect(replace).not.toHaveBeenCalled();
  });

  it("puts the referral route in the address bar on an in-app click, and Back restores the page (P150)", async () => {
    window.history.replaceState(null, "", "/bedchart/patients");
    renderBarWith(<a href="/bedchart/referrals/new?refer=community">Refer</a>);

    fireEvent.click(screen.getByRole("link", { name: "Refer" }));
    await screen.findByTestId("ward-bar-referral-sheet");
    expect(window.location.pathname + window.location.search).toBe("/bedchart/referrals/new?refer=community");
    expect(window.history.state?.wardDrawer).toBe("referral");

    const back = vi.spyOn(window.history, "back").mockImplementation(() => {
      window.history.replaceState(null, "", "/bedchart/patients");
      fireEvent.popState(window, { state: null });
    });
    try {
      fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
      await waitFor(() => expect(screen.queryByTestId("ward-bar-referral-sheet")).toBeNull());
      expect(back).toHaveBeenCalledTimes(1);
      expect(window.location.pathname).toBe("/bedchart/patients");
      expect(replace).not.toHaveBeenCalled();
    } finally {
      back.mockRestore();
    }
  });

  it("opens the slide-out again when Forward returns to its route after Back (P150)", async () => {
    window.history.replaceState(null, "", "/bedchart/patients");
    const tree = () => (
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <WardLiveRegion />
        <WardBar primaryAction={{ kind: "none" }} />
        <a href="/bedchart/referrals/new?refer=community">Refer</a>
      </WardFlowProvider>
    );
    const view = render(tree());
    fireEvent.click(screen.getByRole("link", { name: "Refer" }));
    await screen.findByTestId("ward-bar-referral-sheet");

    const back = vi.spyOn(window.history, "back").mockImplementation(() => {
      window.history.replaceState(null, "", "/bedchart/patients");
      fireEvent.popState(window, { state: null });
    });
    try {
      fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
      await waitFor(() => expect(screen.queryByTestId("ward-bar-referral-sheet")).toBeNull());
    } finally {
      back.mockRestore();
    }

    // Forward: the address bar and the router's path are back on the slide-out route.
    window.history.replaceState(null, "", "/bedchart/referrals/new?refer=community");
    route.pathname = "/bedchart/referrals/new";
    view.rerender(tree());
    expect(await screen.findByTestId("ward-bar-referral-sheet")).toBeInTheDocument();
  });

  it("leaves a modified click (new tab) and every other link alone", () => {
    renderBarWith(
      <>
        <a href="/bedchart/referrals/new">New referral</a>
        <a href="/bedchart/referrals">Referrals</a>
      </>,
    );

    expect(fireEvent.click(screen.getByRole("link", { name: "New referral" }), { ctrlKey: true })).toBe(true);
    expect(fireEvent.click(screen.getByRole("link", { name: "Referrals" }))).toBe(true);
    expect(screen.queryByTestId("ward-bar-referral-sheet")).toBeNull();
  });
});

describe("arriving on the referral route opens the slide-out over the board", () => {
  it("opens once with what the query asks for, and settles the URL on the board when closed", async () => {
    route.pathname = "/bedchart/referrals/new";
    window.history.replaceState(null, "", "/bedchart/referrals/new?refer=ed");
    renderBarWith();

    const sheet = await screen.findByTestId("ward-bar-referral-sheet");
    expect(within(sheet).getByTestId("ward-referral-refer-to-ed")).toHaveAttribute("aria-pressed", "true");

    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });

    await waitFor(() => expect(screen.queryByTestId("ward-bar-referral-sheet")).toBeNull());
    expect(replace).toHaveBeenCalledWith("/bedchart/referrals");
  });
});
