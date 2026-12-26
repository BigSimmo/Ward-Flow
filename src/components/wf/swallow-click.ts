import { useEffect } from "react";

/** How long after a dismissal a stray click is still swallowed. */
export const SWALLOW_CLICK_MS = 350;
/** How near the closing control a repeat click must land to count as the same double tap. */
const SWALLOW_REPEAT_RADIUS_PX = 24;

const INTERACTIVE = "a,button,input,select,textarea,label,summary,[role=button],[role=menuitem],[role=link],[tabindex]";
const POPUP_TRIGGER = "[aria-haspopup],[aria-expanded]";
/** FE-29: the idle lock covers everything, so its button works first time even with a menu left open behind. */
const IDLE_LOCK = '[aria-labelledby="ward-idle-lock-title"]';
const OPEN_LAYER = '[role="dialog"],[role="alertdialog"],dialog[open]';
/** An overlay's own surface: the portal it renders into, or a sheet's in-place backdrop. */
const LAYER_SURFACE = `[data-overlay-layer],[data-wf-layer-surface],${OPEN_LAYER}`;

let cancelPending: (() => void) | undefined;

function owner(target: EventTarget | null): Element | null {
  if (!(target instanceof Element)) return null;
  return target.closest(INTERACTIVE) ?? target;
}

/**
 * NAV-2: an outside press only dismisses; the click that follows it must not also activate what was
 * pressed. Call this from the dismissing `pointerdown` / `mousedown`. It swallows that one click, and
 * only if it lands on the control that was pressed. It lets go when the press is cancelled (a touch
 * scroll or drag), when another press starts, or `SWALLOW_CLICK_MS` after the press is released with
 * no click. A press on another menu or popover trigger is never held back, so that one opens first time.
 */
export function swallowClickAfterPress(event: Event): void {
  if (typeof document === "undefined") return;
  const pressed = owner(event.target);
  if (!pressed || pressed.closest(POPUP_TRIGGER) || pressed.closest(IDLE_LOCK)) return;
  cancelPending?.();
  let timer: number | undefined;
  const remove = () => {
    if (typeof document === "undefined") return;
    document.removeEventListener("click", onClick, true);
    document.removeEventListener("pointerup", onRelease, true);
    document.removeEventListener("mouseup", onRelease, true);
    document.removeEventListener("pointercancel", remove, true);
    document.removeEventListener("pointerdown", remove, true);
    window.clearTimeout(timer);
    if (cancelPending === remove) cancelPending = undefined;
  };
  function onRelease() {
    window.clearTimeout(timer);
    timer = window.setTimeout(remove, SWALLOW_CLICK_MS);
  }
  function onClick(click: MouseEvent) {
    if (owner(click.target) === pressed) {
      click.stopPropagation();
      click.preventDefault();
    }
    remove();
  }
  cancelPending = remove;
  // A press that never releases or cancels (a lost pointer) must not hold the next tap for long.
  timer = window.setTimeout(remove, 5000);
  document.addEventListener("click", onClick, true);
  document.addEventListener("pointerup", onRelease, true);
  document.addEventListener("mouseup", onRelease, true);
  document.addEventListener("pointercancel", remove, true);
  document.addEventListener("pointerdown", remove, true);
}

type Point = { x: number; y: number; at: number };

/**
 * STRESS-1: a double tap on a closing dialog's confirm button must not tap the page under it. The
 * closing click is recorded; a second click inside `SWALLOW_CLICK_MS` that lands where the closing
 * control was (whatever its `detail`, so two separate taps count) is swallowed. A click inside a
 * newly opened dialog or sheet, or anywhere else on the page, is left alone. Only a click inside an
 * overlay (its panel or scrim) counts as the closing click: a tap on the page that happens to come
 * just before some layer closes (a "Show all" row, say) is a tap on the page, and the next tap near it
 * is meant. Likewise the first tap away from the closing spot ends the window, and so does a tap on a
 * menu or popover trigger, which is never held back.
 */
export function useSwallowRepeatClickAfterClose(open: boolean): void {
  useEffect(() => {
    if (!open) return;
    let last: Point | undefined;
    const record = (event: MouseEvent) => {
      // A keyboard or scripted click has no pointer position, so it cannot be a double tap.
      if (event.clientX === 0 && event.clientY === 0) {
        last = undefined;
        return;
      }
      if (!(event.target instanceof Element) || !event.target.closest(LAYER_SURFACE)) return;
      last = { x: event.clientX, y: event.clientY, at: Date.now() };
    };
    document.addEventListener("click", record, true);
    return () => {
      document.removeEventListener("click", record, true);
      const closing = last;
      if (!closing || Date.now() - closing.at > SWALLOW_CLICK_MS) return;
      const remove = () => {
        document.removeEventListener("click", swallow, true);
        window.clearTimeout(timer);
      };
      function swallow(event: MouseEvent) {
        if (Date.now() - closing!.at > SWALLOW_CLICK_MS) return remove();
        if (event.target instanceof Element && event.target.closest(OPEN_LAYER)) return;
        // A menu or popover trigger always opens first time, as with NAV-2: a phone page's Back sits
        // where the bar's Menu is, so Back then Menu is not a double tap.
        if (event.target instanceof Element && event.target.closest(POPUP_TRIGGER)) return remove();
        const near = Math.hypot(event.clientX - closing!.x, event.clientY - closing!.y) <= SWALLOW_REPEAT_RADIUS_PX;
        // A tap somewhere else is the user acting on the page: the double-tap window is over.
        if (!near) return remove();
        event.stopPropagation();
        event.preventDefault();
        remove();
      }
      const timer = window.setTimeout(remove, SWALLOW_CLICK_MS);
      document.addEventListener("click", swallow, true);
    };
  }, [open]);
}
