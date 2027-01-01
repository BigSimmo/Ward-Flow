// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { pageKind, startLinkWarmUp, warmableHref } from "@/components/ward-management/shell/link-warm-up";

const fetched = vi.fn();
let stop: () => void = () => {};

function page(html: string) {
  document.body.innerHTML = html;
  // jsdom lays nothing out, so a link counts as shown unless the test hides it.
  for (const link of document.querySelectorAll("a"))
    link.getClientRects = () => (link.dataset.hidden ? [] : [{}]) as unknown as DOMRectList;
}
const link = (id: string) => document.getElementById(id) as HTMLAnchorElement;
const connection = (value: unknown) => Object.defineProperty(navigator, "connection", { configurable: true, value });

beforeEach(() => {
  vi.useFakeTimers();
  window.history.replaceState(null, "", "/bedchart");
  fetched.mockReset();
});
afterEach(() => {
  stop();
  vi.useRealTimers();
  connection(undefined);
  document.body.innerHTML = "";
});

describe("fetching the next page ahead of the press", () => {
  it("only names an in-app page a plain press would open here", () => {
    page(`
      <a id="in" href="/bedchart/capacity?ward=a#top"></a>
      <a id="same" href="/bedchart#lower"></a>
      <a id="tab" href="/bedchart/capacity" target="_blank"></a>
      <a id="file" href="/bedchart/list" download></a>
      <a id="other" href="/bedcharts"></a>
      <a id="api" href="/api/session"></a>
      <a id="away" href="https://example.org/bedchart/capacity"></a>`);
    expect(warmableHref(link("in"), window.location)).toBe("/bedchart/capacity?ward=a");
    for (const id of ["same", "tab", "file", "other", "api", "away"])
      expect(warmableHref(link(id), window.location), id).toBeNull();
  });

  it("counts every record's page as one kind", () => {
    expect(pageKind("/bedchart/people/one")).toBe(pageKind("/bedchart/people/two?from=home"));
    expect(pageKind("/bedchart/people")).not.toBe(pageKind("/bedchart/people/one"));
    expect(pageKind("/bedchart")).not.toBe(pageKind("/bedchart/people"));
  });

  it("fetches on a press or a keyboard focus, once for each address", () => {
    page(`<a id="a" href="/bedchart/capacity"><span id="word">Capacity</span></a><a id="b" href="/bedchart/find"></a>`);
    stop = startLinkWarmUp(fetched);
    document.getElementById("word")!.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    document.getElementById("word")!.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    expect(fetched.mock.calls).toEqual([["/bedchart/capacity"]]);
    link("b").focus();
    expect(fetched.mock.calls).toEqual([["/bedchart/capacity"], ["/bedchart/find"]]);
  });

  it("waits for a mouse to rest on a link", () => {
    page(`<a id="a" href="/bedchart/capacity"></a><p id="text"></p>`);
    stop = startLinkWarmUp(fetched);
    const over = (target: Element) =>
      target.dispatchEvent(Object.assign(new Event("pointerover", { bubbles: true }), { pointerType: "mouse" }));
    over(link("a"));
    vi.advanceTimersByTime(30);
    over(document.getElementById("text")!);
    vi.advanceTimersByTime(200);
    expect(fetched).not.toHaveBeenCalled();
    over(link("a"));
    vi.advanceTimersByTime(60);
    expect(fetched.mock.calls).toEqual([["/bedchart/capacity"]]);
  });

  it("then readies one shown link to each kind of page, navigation first, and stops when it leaves", () => {
    page(`
      <main><a href="/bedchart/people/one"></a><a href="/bedchart/people/two"></a><a href="/bedchart/alerts"></a></main>
      <nav><a data-hidden="1" href="/bedchart/night"></a><a href="/bedchart/capacity"></a></nav>`);
    stop = startLinkWarmUp(fetched);
    vi.advanceTimersByTime(2_000);
    expect(fetched).not.toHaveBeenCalled();
    vi.advanceTimersByTime(20_000);
    expect(fetched.mock.calls.flat()).toEqual(["/bedchart/capacity", "/bedchart/people/one", "/bedchart/alerts"]);
    stop();
    fetched.mockReset();
    document.querySelector("nav a")!.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    expect(fetched).not.toHaveBeenCalled();
  });

  it("with Data Saver or a 2G signal fetches nothing until the press", () => {
    connection({ saveData: true });
    page(`<nav><a id="a" href="/bedchart/capacity"></a></nav>`);
    stop = startLinkWarmUp(fetched);
    vi.advanceTimersByTime(20_000);
    link("a").focus();
    expect(fetched).not.toHaveBeenCalled();
    link("a").dispatchEvent(new Event("pointerdown", { bubbles: true }));
    expect(fetched.mock.calls).toEqual([["/bedchart/capacity"]]);
  });
});
