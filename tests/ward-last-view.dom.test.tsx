import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const nav = vi.hoisted(() => {
  const replace = vi.fn();
  return { path: "/bedchart/waiting", search: "", replace, router: { replace, push: vi.fn() }, now: 1000 };
});
vi.mock("next/navigation", () => ({
  usePathname: () => nav.path,
  useSearchParams: () => new URLSearchParams(nav.search),
  useRouter: () => nav.router,
}));
vi.mock("@/components/ward-management/ward-flow-provider", () => ({ useWardFlowClock: () => nav.now }));
import { replaceSearchParams } from "@/components/ward-management/ward-url-state";
import { WardLastViewBody } from "@/components/ward-management/shell/ward-last-view-body";
import { resetLastViewsForTests } from "@/components/ward-management/shell/ward-last-view";

beforeEach(() => {
  resetLastViewsForTests();
  nav.path = "/bedchart/waiting";
  nav.search = "";
  nav.now = 1000;
  nav.replace.mockReset();
});
afterEach(cleanup);

/** Item 17 (18 Dec 2026): a page reopens as it was left, this shift only, with a Filtered chip. */
describe("restore each page's last view", () => {
  it("reopens the last filter on return, shows the chip, and clears on Show everything", () => {
    const view = render(<WardLastViewBody />);
    nav.search = "blocker=transport";
    view.rerender(<WardLastViewBody />);
    nav.path = "/bedchart/movements";
    nav.search = "";
    view.rerender(<WardLastViewBody />);
    nav.path = "/bedchart/waiting";
    view.rerender(<WardLastViewBody />);
    expect(nav.replace).toHaveBeenCalledWith("/bedchart/waiting?blocker=transport");
    nav.search = "blocker=transport";
    view.rerender(<WardLastViewBody />);
    expect(screen.getByTestId("ward-last-view-chip")).toHaveTextContent("Filtered");
    fireEvent.click(screen.getByRole("button", { name: "Show everything" }));
    expect(nav.replace).toHaveBeenLastCalledWith("/bedchart/waiting");
    nav.search = "";
    view.rerender(<WardLastViewBody />);
    expect(screen.queryByTestId("ward-last-view-chip")).toBeNull();
    // Cleared on purpose: the next return opens unfiltered.
    nav.path = "/bedchart/movements";
    view.rerender(<WardLastViewBody />);
    nav.replace.mockReset();
    nav.path = "/bedchart/waiting";
    view.rerender(<WardLastViewBody />);
    expect(nav.replace).not.toHaveBeenCalled();
  });

  it("keeps the chip while any filter is on, once a view was restored on that path", () => {
    const view = render(<WardLastViewBody />);
    nav.search = "blocker=transport";
    view.rerender(<WardLastViewBody />);
    nav.path = "/bedchart/movements";
    nav.search = "";
    view.rerender(<WardLastViewBody />);
    nav.path = "/bedchart/waiting";
    view.rerender(<WardLastViewBody />);
    nav.search = "blocker=transport";
    view.rerender(<WardLastViewBody />);
    nav.search = "blocker=beds";
    view.rerender(<WardLastViewBody />);
    expect(screen.getByTestId("ward-last-view-chip")).toBeTruthy();
    nav.search = "";
    view.rerender(<WardLastViewBody />);
    expect(screen.queryByTestId("ward-last-view-chip")).toBeNull();
  });

  it("never reopens Find's last tab: Find always opens on patient search (DA-004)", () => {
    nav.path = "/bedchart/hub";
    nav.search = "tab=eds";
    const view = render(<WardLastViewBody />);
    nav.path = "/bedchart/movements";
    nav.search = "";
    view.rerender(<WardLastViewBody />);
    nav.replace.mockReset();
    nav.path = "/bedchart/hub";
    view.rerender(<WardLastViewBody />);
    expect(nav.replace).not.toHaveBeenCalled();
    expect(screen.queryByTestId("ward-last-view-chip")).toBeNull();
  });

  it("reopens a tab without calling it filtered (R2-25-06)", () => {
    nav.path = "/bedchart/legal-forms";
    const view = render(<WardLastViewBody />);
    nav.search = "tab=eds";
    view.rerender(<WardLastViewBody />);
    nav.path = "/bedchart/movements";
    nav.search = "";
    view.rerender(<WardLastViewBody />);
    nav.path = "/bedchart/legal-forms";
    view.rerender(<WardLastViewBody />);
    expect(nav.replace).toHaveBeenCalledWith("/bedchart/legal-forms?tab=eds");
    nav.search = "tab=eds";
    view.rerender(<WardLastViewBody />);
    expect(screen.queryByTestId("ward-last-view-chip")).toBeNull();
    // A real filter that comes back beside the tab is still said.
    nav.search = "service=north&tab=eds";
    view.rerender(<WardLastViewBody />);
    expect(screen.getByTestId("ward-last-view-chip")).toHaveTextContent("Filtered");
  });

  it("remembers a filter tapped on the page, which Next's own search params never report (R2-25-01)", () => {
    window.history.replaceState({ __NA: true }, "", "/bedchart/waiting");
    const view = render(<WardLastViewBody />);
    act(() => replaceSearchParams({ blocker: "transport" }));
    expect(nav.search).toBe("");
    window.history.replaceState(null, "", "/bedchart/movements");
    nav.path = "/bedchart/movements";
    view.rerender(<WardLastViewBody />);
    window.history.replaceState(null, "", "/bedchart/waiting");
    nav.path = "/bedchart/waiting";
    view.rerender(<WardLastViewBody />);
    expect(nav.replace).toHaveBeenCalledWith("/bedchart/waiting?blocker=transport");
    window.history.replaceState(null, "", "/");
  });

  it("never restores across shifts", () => {
    const view = render(<WardLastViewBody />);
    nav.search = "blocker=transport";
    view.rerender(<WardLastViewBody />);
    nav.path = "/bedchart/movements";
    nav.search = "";
    view.rerender(<WardLastViewBody />);
    nav.now = 1000 + 24 * 60;
    nav.path = "/bedchart/waiting";
    view.rerender(<WardLastViewBody />);
    expect(nav.replace).not.toHaveBeenCalled();
    expect(screen.queryByTestId("ward-last-view-chip")).toBeNull();
  });

  it("leaves a link that names its own filter alone, and stores only filter parts", () => {
    nav.search = "blocker=beds&referral=RF-001";
    render(<WardLastViewBody />);
    expect(nav.replace).not.toHaveBeenCalled();
    expect(window.sessionStorage.getItem("ward-flow:last-views-v1")).not.toContain("RF-001");
  });

  it("never restores a patient or record page", () => {
    nav.path = "/bedchart/movements/WF-001";
    nav.search = "";
    render(<WardLastViewBody />);
    expect(nav.replace).not.toHaveBeenCalled();
    expect(act).toBeTypeOf("function");
  });
});

describe("forgetLastViews (Show me opens a screen as it normally is)", () => {
  it("drops every remembered view, whatever its shift", async () => {
    const { rememberLastView, lastViewQuery, forgetLastViews } =
      await import("@/components/ward-management/shell/ward-last-view");
    rememberLastView("/bedchart/hub", "tab=eds", 420);
    forgetLastViews();
    expect(lastViewQuery("/bedchart/hub", 420)).toBe("");
  });
});
