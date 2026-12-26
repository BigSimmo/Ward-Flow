/** How long a step may take to answer (a shared save) before the hand-over is given up. */
const GIVE_UP_MS = 6_000;

function focusIsLost(): boolean {
  const active = document.activeElement;
  return active === null || active === document.body || !active.isConnected || active.matches(":disabled");
}

/**
 * REG-160: a control that goes once it is pressed (Seen, Clear, a picked reason) takes keyboard focus
 * with it. Call this as it is pressed: when the page next changes and focus has been lost, focus goes to
 * `find()`. Focus that has already moved somewhere, or a refused step, is left alone.
 */
export function refocusIfLost(find: () => HTMLElement | null): void {
  if (typeof document === "undefined" || typeof MutationObserver === "undefined") return;
  const pressed = document.activeElement;
  // A tap or click that never held focus has nothing to hand over.
  if (pressed === null || pressed === document.body) return;
  const watcher = new MutationObserver(() => {
    if (!focusIsLost()) {
      if (document.activeElement !== pressed) stop();
      return;
    }
    const target = find();
    if (!target) return;
    stop();
    // A heading or row takes focus only for this hand-over, so it never joins the tab order.
    if (target.tabIndex < 0 && !target.hasAttribute("tabindex")) {
      target.setAttribute("tabindex", "-1");
      target.addEventListener("blur", () => target.removeAttribute("tabindex"), { once: true });
    }
    target.focus({ preventScroll: true });
  });
  const timer = window.setTimeout(() => watcher.disconnect(), GIVE_UP_MS);
  const stop = () => {
    window.clearTimeout(timer);
    watcher.disconnect();
  };
  watcher.observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["disabled"],
  });
}
