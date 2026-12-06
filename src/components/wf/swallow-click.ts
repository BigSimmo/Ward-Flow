import { useEffect } from "react";

/** How long after a dismissal a stray click is still swallowed. */
export const SWALLOW_CLICK_MS = 350;

/**
 * Stops the click that follows a dismissal from reaching the page underneath. `onlyRepeats` limits it
 * to a repeated click (a double tap on the control that just closed the layer), so a deliberate
 * next click is never blocked. Removes itself after one swallowed click or `SWALLOW_CLICK_MS`.
 */
export function swallowNextClick(onlyRepeats = false): void {
  if (typeof document === "undefined") return;
  const remove = () => {
    // The timer can outlive the page (a test environment torn down, a route left).
    if (typeof document === "undefined") return;
    document.removeEventListener("click", swallow, true);
    window.clearTimeout(timer);
  };
  function swallow(event: MouseEvent) {
    if (onlyRepeats && event.detail <= 1) return;
    event.stopPropagation();
    event.preventDefault();
    remove();
  }
  const timer = window.setTimeout(remove, SWALLOW_CLICK_MS);
  document.addEventListener("click", swallow, true);
}

/** STRESS-1: a double tap on a closing dialog's confirm button must not tap the page under it. */
export function useSwallowRepeatClickAfterClose(open: boolean): void {
  useEffect(() => {
    if (!open) return;
    return () => swallowNextClick(true);
  }, [open]);
}
