import { act, fireEvent, render } from "@testing-library/react";
import type { ReactElement, ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

let pathname = "/bedchart/search";
vi.mock("next/navigation", () => ({ usePathname: () => pathname }));
import { WardGround } from "@/components/ward-management/ward-shell";

afterEach(() => {
  pathname = "/bedchart/search";
  window.history.replaceState(null, "", pathname);
});

describe("Ward desktop scroll history", () => {
  it("starts new pages at the top and returns to the old offset on Back", () => {
    window.history.replaceState(null, "", pathname);
    const view = () => (
      <div data-wf-scroller="">
        <WardGround>
          <p>{pathname}</p>
        </WardGround>
      </div>
    );
    const { container, rerender } = render(view());
    const column = container.firstElementChild as HTMLElement;
    // jsdom does not fire `scroll` for a scrollTop write; a browser does for the user's scroll.
    column.scrollTop = 420;
    fireEvent.scroll(column);
    // A shorter destination can clamp the old column during the route commit.
    column.scrollTop = 0;
    pathname = "/bedchart/wards";
    window.history.pushState(null, "", pathname);
    rerender(view());
    expect(column.scrollTop).toBe(0);
    column.scrollTop = 75;
    fireEvent.scroll(column);
    pathname = "/bedchart/search";
    window.history.replaceState(null, "", pathname);
    act(() => window.dispatchEvent(new PopStateEvent("popstate")));
    rerender(view());
    expect(column.scrollTop).toBe(420);
  });

  // Fix 50: the record gate draws a patient or movement page inside a new ground.
  it("returns to the old offset when the page between was drawn in its own ground", () => {
    window.history.replaceState(null, "", pathname);
    const view = () => (
      <div>
        <WardGround key={pathname}>
          <p>{pathname}</p>
        </WardGround>
      </div>
    );
    const { container, rerender } = render(view());
    const column = container.firstElementChild as HTMLElement;
    column.scrollTop = 1100;
    fireEvent.scroll(column);
    pathname = "/bedchart/people/synthetic-p1";
    window.history.pushState(null, "", pathname);
    rerender(view());
    expect(column.scrollTop).toBe(0);
    pathname = "/bedchart/search";
    window.history.replaceState(null, "", pathname);
    act(() => window.dispatchEvent(new PopStateEvent("popstate")));
    rerender(view());
    expect(column.scrollTop).toBe(1100);
  });

  it("does not treat same-page drawer history as a later route restoration", () => {
    window.history.replaceState(null, "", pathname);
    const view = () => (
      <div>
        <WardGround>
          <p>{pathname}</p>
        </WardGround>
      </div>
    );
    const { container, rerender } = render(view());
    const column = container.firstElementChild as HTMLElement;
    column.scrollTop = 420;
    fireEvent(window, new PopStateEvent("popstate"));
    pathname = "/bedchart/wards";
    rerender(view());
    expect(column.scrollTop).toBe(0);
    pathname = "/bedchart/search";
    rerender(view());
    expect(column.scrollTop).toBe(0);
  });

  // Usability review, 24 Oct 2026: Back puts focus on the link the user opened, not on <body>.
  describe("focus on the opened link after Back", () => {
    const LIST = "/bedchart/search";
    const RECORD = "/bedchart/patients/synthetic-p1";
    const afterFrames = () =>
      act(
        () =>
          new Promise<void>((resolve) =>
            window.requestAnimationFrame(() => window.requestAnimationFrame(() => resolve())),
          ),
      );

    function renderAt(listContent: () => ReactNode) {
      pathname = LIST;
      window.history.replaceState(null, "", pathname);
      const view = () => (
        <div>
          <WardGround>{pathname === LIST ? listContent() : <p>record</p>}</WardGround>
        </div>
      );
      const result = render(view());
      return { ...result, view };
    }

    function goToRecordAndBack(rerender: (ui: ReactElement) => void, view: () => ReactElement) {
      pathname = RECORD;
      window.history.pushState(null, "", pathname);
      rerender(view());
      (document.activeElement as HTMLElement | null)?.blur();
      pathname = LIST;
      window.history.replaceState(null, "", pathname);
      act(() => window.dispatchEvent(new PopStateEvent("popstate")));
      rerender(view());
    }

    it("returns focus to the link that was opened", async () => {
      const { getByRole, rerender, view } = renderAt(() => (
        <>
          <a href="/bedchart/patients/synthetic-p0">First</a>
          <a href={RECORD}>Second</a>
        </>
      ));
      fireEvent.click(getByRole("link", { name: "Second" }));
      goToRecordAndBack(rerender, view);
      expect(document.activeElement).toBe(document.body);
      await afterFrames();
      expect(getByRole("link", { name: "Second" })).toHaveFocus();
    });

    it("returns focus to the opened row when several rows link to the same place", async () => {
      const { getByRole, rerender, view } = renderAt(() => (
        <>
          <a href={RECORD}>Earlier row</a>
          <a href={RECORD}>Later row</a>
        </>
      ));
      fireEvent.click(getByRole("link", { name: "Later row" }));
      goToRecordAndBack(rerender, view);
      await afterFrames();
      expect(getByRole("link", { name: "Later row" })).toHaveFocus();
    });

    it("finds the opened row by its words when an earlier row has gone", async () => {
      let showEarlier = true;
      const { getByRole, rerender, view } = renderAt(() => (
        <>
          {showEarlier ? <a href={RECORD}>Earlier row</a> : null}
          <a href={RECORD}>Later row</a>
        </>
      ));
      fireEvent.click(getByRole("link", { name: "Later row" }));
      showEarlier = false;
      goToRecordAndBack(rerender, view);
      await afterFrames();
      expect(getByRole("link", { name: "Later row" })).toHaveFocus();
    });

    it("keeps one opener per page so a second Back still returns to the list", async () => {
      const NEXT = "/bedchart/patients/synthetic-p2";
      pathname = LIST;
      window.history.replaceState(null, "", pathname);
      const view = () => (
        <div>
          <WardGround>
            {pathname === LIST ? (
              <a href={RECORD}>Record</a>
            ) : pathname === RECORD ? (
              <a href={NEXT}>Next</a>
            ) : (
              <p>next</p>
            )}
          </WardGround>
        </div>
      );
      const { getByRole, rerender } = render(view());
      fireEvent.click(getByRole("link", { name: "Record" }));
      pathname = RECORD;
      window.history.pushState(null, "", pathname);
      rerender(view());
      fireEvent.click(getByRole("link", { name: "Next" }));
      pathname = NEXT;
      window.history.pushState(null, "", pathname);
      rerender(view());
      for (const [back, name] of [
        [RECORD, "Next"],
        [LIST, "Record"],
      ] as const) {
        (document.activeElement as HTMLElement | null)?.blur();
        pathname = back;
        window.history.replaceState(null, "", pathname);
        act(() => window.dispatchEvent(new PopStateEvent("popstate")));
        rerender(view());
        await afterFrames();
        expect(getByRole("link", { name })).toHaveFocus();
      }
    });

    it("leaves focus on <body> without throwing when the link is no longer there", async () => {
      let showLink = true;
      const { getByRole, rerender, view } = renderAt(() => (showLink ? <a href={RECORD}>Second</a> : <p>no rows</p>));
      fireEvent.click(getByRole("link", { name: "Second" }));
      showLink = false;
      goToRecordAndBack(rerender, view);
      await afterFrames();
      expect(document.activeElement).toBe(document.body);
    });

    it("does not take focus from a control that already holds it", async () => {
      const { getByRole, rerender, view } = renderAt(() => (
        <>
          <button type="button">Filter</button>
          <a href={RECORD}>Second</a>
        </>
      ));
      fireEvent.click(getByRole("link", { name: "Second" }));
      goToRecordAndBack(rerender, view);
      getByRole("button", { name: "Filter" }).focus();
      await afterFrames();
      expect(getByRole("button", { name: "Filter" })).toHaveFocus();
    });
  });
});
