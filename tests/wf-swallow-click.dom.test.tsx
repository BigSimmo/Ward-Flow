import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Dialog, Menu } from "@/components/wf";
import { SWALLOW_CLICK_MS, swallowClickAfterPress } from "@/components/wf/swallow-click";

/* NAV-2 / STRESS-1: a dismissing press or a double tap must not reach the control underneath. */
function press(target: Element) {
  const listener = (event: Event) => swallowClickAfterPress(event);
  document.addEventListener("pointerdown", listener, { once: true });
  fireEvent.pointerDown(target);
  document.removeEventListener("pointerdown", listener);
}

describe("swallowClickAfterPress", () => {
  afterEach(() => vi.useRealTimers());

  it("swallows the click that follows on the same control, once", () => {
    const onClick = vi.fn();
    render(<button onClick={onClick}>under</button>);
    const button = screen.getByRole("button", { name: "under" });
    press(button);
    fireEvent.pointerUp(button);
    fireEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("does not swallow a click that lands on a different control", () => {
    const onOther = vi.fn();
    render(
      <>
        <button>pressed</button>
        <button onClick={onOther}>other</button>
      </>,
    );
    press(screen.getByRole("button", { name: "pressed" }));
    fireEvent.click(screen.getByRole("button", { name: "other" }));
    expect(onOther).toHaveBeenCalledTimes(1);
  });

  it("lets go on a cancelled press, so a touch scroll never eats the next tap", () => {
    const onClick = vi.fn();
    render(<button onClick={onClick}>under</button>);
    const button = screen.getByRole("button", { name: "under" });
    press(button);
    fireEvent.pointerCancel(button);
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("lets go when another press starts, and when no click follows the release", () => {
    vi.useFakeTimers();
    const onClick = vi.fn();
    render(<button onClick={onClick}>under</button>);
    const button = screen.getByRole("button", { name: "under" });
    press(button);
    fireEvent.pointerDown(button);
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
    press(button);
    fireEvent.pointerUp(button);
    act(() => vi.advanceTimersByTime(SWALLOW_CLICK_MS + 1));
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(2);
  });

  it("never holds back a press on a menu or popover trigger", () => {
    const onClick = vi.fn();
    render(
      <button aria-haspopup="menu" aria-expanded="false" onClick={onClick}>
        trigger
      </button>,
    );
    const trigger = screen.getByRole("button", { name: "trigger" });
    press(trigger);
    fireEvent.click(trigger);
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});

function TwoMenus({ onUnder }: { onUnder: () => void }) {
  return (
    <>
      <Menu
        label="First"
        items={[{ id: "one", label: "One", onSelect: () => undefined }]}
        trigger={(props) => <button {...props}>First</button>}
      />
      <Menu
        label="Second"
        items={[{ id: "two", label: "Two", onSelect: () => undefined }]}
        trigger={(props) => <button {...props}>Second</button>}
      />
      <button onClick={onUnder}>under</button>
    </>
  );
}

describe("Menu outside press", () => {
  it("closes on an outside press and swallows the click that follows it on a plain button", () => {
    const onUnder = vi.fn();
    render(<TwoMenus onUnder={onUnder} />);
    fireEvent.click(screen.getByRole("button", { name: "First" }));
    expect(screen.getByRole("menu")).toBeInTheDocument();
    const under = screen.getByRole("button", { name: "under" });
    fireEvent.pointerDown(under);
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    fireEvent.pointerUp(under);
    fireEvent.click(under);
    expect(onUnder).not.toHaveBeenCalled();
  });

  it("opens another menu on its first click while one is open", () => {
    render(<TwoMenus onUnder={() => undefined} />);
    fireEvent.click(screen.getByRole("button", { name: "First" }));
    const second = screen.getByRole("button", { name: "Second" });
    fireEvent.pointerDown(second);
    fireEvent.pointerUp(second);
    fireEvent.click(second);
    expect(screen.getByRole("menu", { name: "Second" })).toBeInTheDocument();
  });

  it("a press that becomes a scroll does not eat the next tap", () => {
    const onUnder = vi.fn();
    render(<TwoMenus onUnder={onUnder} />);
    fireEvent.click(screen.getByRole("button", { name: "First" }));
    const under = screen.getByRole("button", { name: "under" });
    fireEvent.pointerDown(under);
    fireEvent.pointerCancel(under);
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    fireEvent.click(under);
    expect(onUnder).toHaveBeenCalledTimes(1);
  });
});

/* STRESS-1: the second click of a double tap on a dialog's confirm button, wherever it comes from. */
function ConfirmPage({ onUnder }: { onUnder: () => void }) {
  const [open, setOpen] = useState(true);
  const [next, setNext] = useState(false);
  return (
    <>
      <button onClick={onUnder}>under</button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Confirm"
        primary={{
          label: "Confirm",
          onAction: () => {
            setOpen(false);
            setNext(true);
          },
        }}
      >
        body
      </Dialog>
      <Dialog open={next} onClose={() => setNext(false)} title="Next">
        <button>inside next</button>
      </Dialog>
    </>
  );
}

function LayerClosedBy({ open, onUnder }: { open: boolean; onUnder?: () => void }) {
  return (
    <>
      <button onClick={onUnder}>page row</button>
      <Dialog open={open} onClose={() => {}} title="Elsewhere">
        body
      </Dialog>
    </>
  );
}

describe("Dialog repeat click", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    // Unmounting arms a swallow like a close does; let it run out inside the fake clock.
    cleanup();
    act(() => vi.advanceTimersByTime(SWALLOW_CLICK_MS + 1));
    vi.useRealTimers();
  });

  const at = (x: number, y: number) => ({ clientX: x, clientY: y });

  it("swallows a second click at the closing control's spot, even a separate detail-1 click", () => {
    const onUnder = vi.fn();
    render(<ConfirmPage onUnder={onUnder} />);
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }), { detail: 1, ...at(300, 200) });
    fireEvent.click(screen.getByRole("button", { name: "under", hidden: true }), { detail: 1, ...at(302, 203) });
    expect(onUnder).not.toHaveBeenCalled();
  });

  it("never holds back a menu trigger at the closing spot (a phone page's Back sits over the bar's Menu)", () => {
    const onMenu = vi.fn();
    render(<ConfirmPage onUnder={vi.fn()} />);
    render(
      <button type="button" aria-haspopup="dialog" onClick={onMenu}>
        Menu
      </button>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }), { detail: 1, ...at(300, 200) });
    fireEvent.click(screen.getByRole("button", { name: "Menu", hidden: true }), { detail: 1, ...at(302, 203) });
    expect(onMenu).toHaveBeenCalledTimes(1);
  });

  it("lets a click elsewhere, a click in the newly opened dialog, and a late click through", () => {
    const onUnder = vi.fn();
    const first = render(<ConfirmPage onUnder={onUnder} />);
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }), { detail: 1, ...at(300, 200) });
    // The next dialog opened over the same spot: a tap on its own button is not a repeat.
    const inside = vi.fn();
    screen.getByRole("button", { name: "inside next" }).addEventListener("click", inside);
    fireEvent.click(screen.getByRole("button", { name: "inside next" }), { detail: 1, ...at(300, 200) });
    expect(inside).toHaveBeenCalledTimes(1);
    // Far from where the control was.
    fireEvent.click(screen.getByRole("button", { name: "under", hidden: true }), { detail: 1, ...at(40, 40) });
    expect(onUnder).toHaveBeenCalledTimes(1);
    first.unmount();

    render(<ConfirmPage onUnder={onUnder} />);
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }), { detail: 1, ...at(300, 200) });
    act(() => vi.advanceTimersByTime(SWALLOW_CLICK_MS + 1));
    fireEvent.click(screen.getByRole("button", { name: "under", hidden: true }), { detail: 1, ...at(300, 200) });
    expect(onUnder).toHaveBeenCalledTimes(2);
  });

  it("ignores a page tap that comes just before a layer closes, so the next tap near it goes through", () => {
    const onUnder = vi.fn();
    const { rerender } = render(<LayerClosedBy open />);
    // The tap is on the page, outside the open dialog; the dialog then closes for another reason.
    fireEvent.click(screen.getByRole("button", { name: "page row", hidden: true }), { detail: 1, ...at(120, 400) });
    rerender(<LayerClosedBy open={false} onUnder={onUnder} />);
    fireEvent.click(screen.getByRole("button", { name: "page row" }), { detail: 1, ...at(121, 402) });
    expect(onUnder).toHaveBeenCalledTimes(1);
  });

  it("ends the window at the first tap elsewhere, so a quick tap back at the spot goes through", () => {
    const onUnder = vi.fn();
    const onOther = vi.fn();
    render(<ConfirmPage onUnder={onUnder} />);
    const other = document.createElement("button");
    other.addEventListener("click", onOther);
    document.body.append(other);
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }), { detail: 1, ...at(300, 200) });
    fireEvent.click(other, { detail: 1, ...at(40, 600) });
    fireEvent.click(screen.getByRole("button", { name: "under", hidden: true }), { detail: 1, ...at(301, 201) });
    expect(onOther).toHaveBeenCalledTimes(1);
    expect(onUnder).toHaveBeenCalledTimes(1);
    other.remove();
  });

  it("does nothing after a keyboard close, which has no pointer position", () => {
    const onUnder = vi.fn();
    render(<ConfirmPage onUnder={onUnder} />);
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }), { detail: 0 });
    fireEvent.click(screen.getByRole("button", { name: "under", hidden: true }), { detail: 1, ...at(300, 200) });
    expect(onUnder).toHaveBeenCalledTimes(1);
  });
});
