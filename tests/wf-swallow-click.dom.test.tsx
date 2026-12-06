import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Menu } from "@/components/wf";
import { swallowNextClick, SWALLOW_CLICK_MS } from "@/components/wf/swallow-click";

/* NAV-2 / STRESS-1: a dismissing press or a double tap must not reach the control underneath. */
describe("swallowNextClick", () => {
  afterEach(() => vi.useRealTimers());

  it("swallows the next click once, then lets clicks through", () => {
    const onClick = vi.fn();
    render(<button onClick={onClick}>under</button>);
    swallowNextClick();
    fireEvent.click(screen.getByRole("button", { name: "under" }));
    expect(onClick).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "under" }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("with onlyRepeats lets a single click through and swallows a repeat", () => {
    const onClick = vi.fn();
    render(<button onClick={onClick}>under</button>);
    swallowNextClick(true);
    fireEvent.click(screen.getByRole("button", { name: "under" }), { detail: 1 });
    expect(onClick).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "under" }), { detail: 2 });
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("gives up after the window", () => {
    vi.useFakeTimers();
    const onClick = vi.fn();
    render(<button onClick={onClick}>under</button>);
    swallowNextClick();
    act(() => vi.advanceTimersByTime(SWALLOW_CLICK_MS + 1));
    fireEvent.click(screen.getByRole("button", { name: "under" }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});

describe("Menu outside press", () => {
  it("closes on an outside press and swallows the click that follows it", () => {
    const onClick = vi.fn();
    render(
      <>
        <Menu
          label="Account"
          items={[{ id: "one", label: "One", onSelect: () => undefined }]}
          trigger={(props) => <button {...props}>Open</button>}
        />
        <button onClick={onClick}>under</button>
      </>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Open" }));
    expect(screen.getByRole("menu")).toBeInTheDocument();
    const under = screen.getByRole("button", { name: "under" });
    fireEvent.pointerDown(under);
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    fireEvent.click(under);
    expect(onClick).not.toHaveBeenCalled();
  });
});
