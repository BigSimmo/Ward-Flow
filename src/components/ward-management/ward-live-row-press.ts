import type { PointerEvent as ReactPointerEvent } from "react";

/** Keep a stationary press on its original record control if a live list moves it before release. */
export function holdLiveRowPress(event: ReactPointerEvent<HTMLButtonElement>) {
  if (!event.isPrimary || event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey)
    return;
  const control = event.currentTarget;
  const { pointerId, clientX, clientY } = event;
  const initial = control.getBoundingClientRect();
  const document = control.ownerDocument;
  const window = document.defaultView;
  if (!window) return;
  const scrollPositions = new Map<Element, { left: number; top: number }>();
  for (let ancestor = control.parentElement; ancestor; ancestor = ancestor.parentElement) {
    scrollPositions.set(ancestor, { left: ancestor.scrollLeft, top: ancestor.scrollTop });
  }
  const didScroll = (element: Element) => {
    const initialScroll = scrollPositions.get(element);
    return (
      initialScroll !== undefined &&
      (element.scrollLeft !== initialScroll.left || element.scrollTop !== initialScroll.top)
    );
  };
  const lifetime = new AbortController();
  const options = { capture: true, signal: lifetime.signal };
  const cancel = () => lifetime.abort();
  const moved = (next: PointerEvent) => Math.hypot(next.clientX - clientX, next.clientY - clientY) > 5;

  // A release beyond the document is not guaranteed to send pointerup here.
  document.addEventListener(
    "pointerdown",
    (next) => {
      if (next.pointerId === pointerId) cancel();
    },
    options,
  );
  document.addEventListener(
    "pointermove",
    (next) => {
      if (next.pointerId === pointerId && (next.buttons === 0 || moved(next))) cancel();
    },
    options,
  );
  document.addEventListener(
    "pointercancel",
    (next) => {
      if (next.pointerId === pointerId) cancel();
    },
    options,
  );
  document.addEventListener(
    "scroll",
    (event) => {
      // A scroll notification queued before the press may arrive with the same offsets afterward.
      const scroller = event.target === document ? document.scrollingElement : event.target;
      if (scroller instanceof Element && didScroll(scroller)) cancel();
    },
    options,
  );
  // Cancel when the window loses focus. Reordering a focused row can blur its button too.
  window.addEventListener("blur", cancel, { signal: lifetime.signal });
  document.addEventListener(
    "pointerup",
    (up) => {
      if (up.pointerId !== pointerId) return;
      cancel();
      if (moved(up) || !control.isConnected || control.disabled || control.closest("[inert], [aria-disabled=true]"))
        return;
      for (const scroller of scrollPositions.keys()) {
        if (didScroll(scroller)) return;
      }
      if (up.target instanceof Node && control.contains(up.target)) return; // The native click can finish.
      const current = control.getBoundingClientRect();
      if (current.x === initial.x && current.y === initial.y) return;
      if (
        up.clientX >= current.left &&
        up.clientX < current.right &&
        up.clientY >= current.top &&
        up.clientY < current.bottom
      )
        return;
      if (current.width === 0 || current.height === 0) return;

      // Chromium may send the subsequent native click to the old and new controls’ common ancestor.
      // Only consume that click. The original button still uses its usual handler and checks.
      const nextClick = new AbortController();
      document.addEventListener(
        "click",
        (click) => {
          if (
            !click.isTrusted ||
            click.detail === 0 ||
            Math.abs(click.clientX - up.clientX) > 1 ||
            Math.abs(click.clientY - up.clientY) > 1
          )
            return;
          click.preventDefault();
          click.stopImmediatePropagation();
          nextClick.abort();
        },
        { capture: true, signal: nextClick.signal },
      );
      window.setTimeout(() => nextClick.abort(), 0);
      control.click();
    },
    options,
  );
}
