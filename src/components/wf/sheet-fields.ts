"use client";

import { useCallback, useEffect, useRef, type RefObject } from "react";
import { modalFocusTargets } from "./focus-targets";
import { WF_PHONE_QUERY } from "./use-is-phone";

/**
 * Form behaviour shared by every kit pop-up (`Sheet`, `PhoneSheet`, `Dialog` and the hand-built
 * modals on `useModalFocus`): where focus starts in a form, what Enter does, and whether the pop-up
 * holds typed input. Friction fixes 149, 150 and 166 (Josh, 18 Dec 2026).
 */

/** The boxes a person types into. Select, radio, checkbox and date pickers are not "ready to type". */
const TYPED_FIELD =
  'input:not([type]), input[type="text"], input[type="search"], input[type="email"], input[type="tel"], input[type="url"], input[type="number"], input[type="password"], textarea';

/** A mouse or trackpad at a desktop width. A phone or touch tablet keeps focus on Close. */
const DESKTOP_POINTER_QUERY = "(hover: hover) and (pointer: fine)";

/**
 * Item 149: whether a form pop-up may open with focus in its first empty box. Desktop only: on a
 * phone or touch screen focusing a box pops the on-screen keyboard over the form, so focus stays on
 * Close there.
 */
export function prefersFieldFocus(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return !window.matchMedia(WF_PHONE_QUERY).matches && window.matchMedia(DESKTOP_POINTER_QUERY).matches;
}

/**
 * Item 149 (Josh, 18 Dec 2026): the first empty box a form pop-up opens on, on a desktop. Null on a
 * phone or touch screen, in a pop-up with no box to type in (a confirm keeps focus on Close), or when
 * every box already holds something. A box (or a part of the form) marked
 * `data-sheet-autofocus="false"` is never chosen.
 */
export function firstEmptyField(panel: HTMLElement | null): HTMLElement | null {
  if (!panel || !prefersFieldFocus()) return null;
  // A browser lays the panel out, so a box with no layout (display: none) is skipped; jsdom lays out
  // nothing, so there the visibility checks alone decide.
  const requireLayout = panel.getClientRects().length > 0;
  for (const target of modalFocusTargets(panel, false, requireLayout)) {
    if (!target.matches(TYPED_FIELD)) continue;
    const field = target as HTMLInputElement | HTMLTextAreaElement;
    if (field.value !== "" || field.readOnly || field.closest('[data-sheet-autofocus="false"]')) continue;
    return field;
  }
  return null;
}

/**
 * Item 149: a resolver for the opening focus that picks the first empty box once and then keeps it,
 * so the box the person starts typing in is never swapped for the next empty one while the sheet's
 * opening focus is still settling.
 */
export function fieldFocusResolver(getPanel: () => HTMLElement | null): () => HTMLElement | null {
  let field: HTMLElement | null = null;
  return () => {
    if (field?.isConnected && getPanel()?.contains(field)) return field;
    field = firstEmptyField(getPanel());
    return field;
  };
}

/** Marks a pop-up's Save button for Enter (item 150). `"off"` on a part of the form turns Enter off there. */
export const SHEET_ENTER_SAVE_ATTRIBUTE = "data-sheet-enter-save";

const ENTER_TEXT_TYPES = new Set(["text", "search", "email", "tel", "url", "number", "password"]);

/** Pop-ups whose Enter save has been asked for, until the person changes something again. */
const enterSaved = new WeakSet<HTMLElement>();

function canPress(button: HTMLButtonElement): boolean {
  return (
    button.isConnected &&
    !button.disabled &&
    button.getAttribute("aria-disabled") !== "true" &&
    button.getAttribute("aria-busy") !== "true"
  );
}

/**
 * Item 150 (Josh, 18 Dec 2026): Enter in a box presses the pop-up's Save, only where the pop-up has
 * opted in by marking its Save `data-sheet-enter-save` (a plain form: intake hours, a broadcast). It is
 * never on for seclusion or restraint times, legal form times, sign-offs or identity checks (D-308,
 * D-93): those sheets do not mark their Save, so Enter there does nothing, as before.
 *
 * Only a one-line box takes it: Enter in a text area is a new line, and Enter on a button, select,
 * checkbox or radio keeps what the browser does. A box inside a real `<form>` submits that form
 * itself. Save must already be allowed (not disabled, not busy), and one Enter asks once: a second
 * Enter does nothing until the person changes something, so a held or doubled key never saves twice.
 * Save is focused first, so a box that reads its text on leaving (the time box) has done so, then
 * pressed on the next task once the screen has caught up.
 */
export function handleEnterSave(event: KeyboardEvent, panel: HTMLElement | null): void {
  if (event.key !== "Enter" || event.defaultPrevented || event.repeat || event.isComposing) return;
  if (event.shiftKey || event.altKey || event.ctrlKey || event.metaKey) return;
  const field = event.target;
  if (!(field instanceof HTMLInputElement) || !ENTER_TEXT_TYPES.has(field.type)) return;
  if (!panel?.contains(field) || field.form || field.readOnly) return;
  // An open suggestion list (a combobox) uses Enter to choose.
  if (field.getAttribute("aria-expanded") === "true") return;
  if (field.closest(`[${SHEET_ENTER_SAVE_ATTRIBUTE}="off"]`)) return;
  const save = panel.querySelector<HTMLButtonElement>(
    `button[${SHEET_ENTER_SAVE_ATTRIBUTE}]:not([${SHEET_ENTER_SAVE_ATTRIBUTE}="off"])`,
  );
  if (!save || !canPress(save)) return;
  event.preventDefault();
  if (enterSaved.has(panel)) return;
  enterSaved.add(panel);
  // Any change in the pop-up makes the next Enter count again.
  panel.addEventListener("input", () => enterSaved.delete(panel), { once: true, capture: true });
  save.focus({ preventScroll: true });
  window.setTimeout(() => {
    if (canPress(save)) {
      save.click();
      return;
    }
    // Leaving the box showed a problem (Save is no longer allowed): back to the box, nothing sent.
    enterSaved.delete(panel);
    if (field.isConnected) field.focus({ preventScroll: true });
  }, 0);
}

/**
 * Item 166 (Josh, 18 Dec 2026, an exception to D-95(3)): whether the open pop-up holds typed input,
 * so a stray click outside it does not close it and lose the typing. Escape, Cancel, Close and Back
 * still close it. Typed means the person typed in a box or text area of this pop-up since it opened,
 * even if they then cleared it: a guess that keeps the pop-up open is the safe side.
 */
export function useTypedInput(panelRef: RefObject<HTMLElement | null>, open: boolean): () => boolean {
  const typedRef = useRef(false);
  useEffect(() => {
    typedRef.current = false;
    const panel = panelRef.current;
    if (!open || !panel) return;
    const onInput = (event: Event) => {
      const target = event.target;
      if (target instanceof HTMLElement && (target.matches(TYPED_FIELD) || target.isContentEditable)) {
        typedRef.current = true;
      }
    };
    panel.addEventListener("input", onInput, true);
    return () => panel.removeEventListener("input", onInput, true);
  }, [open, panelRef]);
  return useCallback(() => typedRef.current, []);
}
