import type { MouseEvent } from "react";

// On its own, so a page that needs only this handler does not load the class recipes and their merger.
/**
 * The click handler for an `aria-disabled` placeholder — a control whose feature
 * is not built yet, or whose action needs data this record does not have.
 *
 * Those controls carry `aria-disabled="true"` rather than the native `disabled`
 * attribute, because `disabled` takes a button out of the tab order: a keyboard
 * user (and a screen-reader user moving by Tab rather than by virtual cursor)
 * can never land on it, so the `title` and the `aria-describedby` reason we went
 * to the trouble of writing are never reached. `aria-disabled` keeps the tab
 * stop and the announcement — "dimmed"/"unavailable" plus the description — and
 * moves the job of doing nothing to this handler.
 *
 * It stops propagation as well as preventing the default, because that is what
 * the native attribute did: a disabled button fires no click at all, so nothing
 * bubbled to a clickable ancestor. Without `stopPropagation` a placeholder
 * inside a clickable row would start activating the row.
 */
export function ignoreUnavailableActivation(event: MouseEvent<HTMLElement>) {
  event.preventDefault();
  event.stopPropagation();
}
