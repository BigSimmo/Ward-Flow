"use client";

import { useCallback, useEffect, useRef } from "react";

/**
 * NAV-1 (bug hunt, 7 Dec 2026; Josh yes, card 3): the phone or browser Back button closes an open
 * sheet first, instead of leaving the page under it. One shared rule for `Sheet` and `PhoneSheet`.
 *
 * Opening a sheet adds one history entry on the same address, marked with the sheet's token. Back
 * from that entry closes the sheet. Closing the sheet any other way (X, Escape, scrim, a button)
 * with its own X, Escape, scrim or swipe steps Back over its own entry, so the next Back leaves the
 * page as before. A close made by the screen (a Save, a button that opens another page or sheet)
 * only unmarks the entry: stepping Back then could cancel the page change the button started.
 *
 * Overlays that already keep their own entry (the bar's drawers, the bed panel, a movement's record,
 * the round's card) push it in the same tap that opens them. A sheet whose open follows a history
 * change made since the last press is left to that owner, so it never gets a second entry.
 */

const TOKENS_KEY = "wfSheets";
/** A Back that never lands (the browser dropped it) stops waiting after this. */
const PENDING_BACK_TIMEOUT_MS = 1500;
/** A sheet still open this long after Back asked it to close chose to stay open. */
const REOPEN_CHECK_MS = 120;

type SheetEntry = { token: string; close: () => void; isOpen: () => boolean; closedByUser: () => boolean };

type BackStepApproval = {
  approve: () => void;
  withdraw: () => void;
  /** The last Back or Forward was undone to keep unsaved work, so it closes nothing. */
  cancelled?: () => boolean;
};

/** Sheets whose own entry is in history, bottom first. */
const stack: SheetEntry[] = [];
let pendingBack: { token: string; timer: number } | null = null;
let approval: BackStepApproval | null = null;
let installed = false;
let counter = 0;
/**
 * History's state at the last press, click or key. A push or replace since then gives a new state
 * object, so an owner has already given this open its own entry.
 */
let stateAtInput: unknown = null;
/** The history position at the last press, where the guard stamps one (some browsers hand back a new state object each read). */
let positionAtInput: number | null = null;

function markInput(): void {
  stateAtInput = window.history.state;
  positionAtInput = positionOf(stateAtInput);
}

/** History changed since the last press: a push, Back, or (without positions) any write. */
function historyChangedSinceInput(): boolean {
  const position = positionOf(window.history.state);
  if (position !== null && positionAtInput !== null) return position !== positionAtInput;
  return window.history.state !== stateAtInput;
}
/** Counts presses, so a close asked for by the sheet's own control is known to be this press's. */
let pressCount = 0;
/** The press number of the last click on a control marked `data-sheet-close` (a sheet's own X drawn by its content). */
let closeControlPress: number | null = null;
/** The last click followed a link to another page, so a sheet closing now must not step Back. */
let linkFollowed = false;

/**
 * An unsaved-changes guard answers every Back. A sheet's own Back stays on the same page, so the
 * guard registers how to let that one step through (the same approval the bar's drawers use).
 */
export function registerSheetBackApproval(next: BackStepApproval | null): void {
  approval = next;
}

function tokensOf(state: unknown): string[] {
  if (!state || typeof state !== "object") return [];
  const tokens = (state as Record<string, unknown>)[TOKENS_KEY];
  return Array.isArray(tokens) ? tokens.filter((token): token is string => typeof token === "string") : [];
}

function currentState(): Record<string, unknown> {
  const state = window.history.state;
  return state && typeof state === "object" ? (state as Record<string, unknown>) : {};
}

/** Changes history for this module; its own change is not an owner's, so the next sheet still gets its entry. */
function writeHistory(write: () => void): void {
  const unchanged = !historyChangedSinceInput();
  write();
  if (unchanged) markInput();
}

function pushEntry(entry: SheetEntry): void {
  const state = currentState();
  const tokens = [...tokensOf(state), entry.token];
  const left = leftBehind(state) || (leftEntry && window.history.state === leftEntry.state ? leftEntry.count : 0);
  if (left > 0) {
    // The entry a closed sheet left behind is reused, so closed sheets never pile up entries.
    const { [LEFT_KEY]: _left, ...rest } = state;
    void _left;
    const next =
      left > 1
        ? { ...rest, [TOKENS_KEY]: tokens, [LEFT_KEY]: { at: positionOf(state), count: left - 1 } }
        : { ...rest, [TOKENS_KEY]: tokens };
    leftEntry = left > 1 ? leftEntry : null;
    writeHistory(() => window.history.replaceState(next, ""));
    if (left > 1 && leftEntry) leftEntry = { state: window.history.state, count: left - 1 };
  } else {
    writeHistory(() => window.history.pushState({ ...state, [TOKENS_KEY]: tokens }, ""));
  }
  stack.push(entry);
}

/**
 * The entry left behind when the screen closed a sheet, and how many closed sheets' entries sit at the
 * top of history with it. Each looks exactly like the entry under it, so a `history.back()` made
 * from it (a bed panel or drawer stepping back over its own entry, or a Back link) steps over them
 * too: otherwise that Back would land on the closed sheet's twin and do nothing, or reopen a panel.
 */
let leftEntry: { state: unknown; count: number } | null = null;

const LEFT_KEY = "wfLeft";

/** The history position the unsaved-changes guard stamps on every entry, when it is loaded. */
function positionOf(state: unknown): number | null {
  const position = state && typeof state === "object" ? (state as Record<string, unknown>).__wfHistoryIndex : null;
  return typeof position === "number" ? position : null;
}

/** How many closed sheets' entries the current entry stands for, read from the entry itself. */
function leftBehind(state: unknown): number {
  if (!state || typeof state !== "object") return 0;
  const left = (state as Record<string, unknown>)[LEFT_KEY] as { at?: unknown; count?: unknown } | undefined;
  const position = positionOf(state);
  // An entry pushed on top copies the mark, but at another position, so it does not count there.
  if (!left || position === null || left.at !== position || typeof left.count !== "number") return 0;
  return left.count;
}

/** How many entries at the top of history belong to sheets on this page (open, or closed and left behind). */
export function sheetHistoryEntries(): number {
  if (typeof window === "undefined") return 0;
  const state = window.history.state;
  const left = leftBehind(state) || (leftEntry && state === leftEntry.state ? leftEntry.count : 0);
  return tokensOf(state).length + left;
}

function onPageBack(back: () => void): void {
  const state = window.history.state;
  const left = leftBehind(state) || (leftEntry && state === leftEntry.state ? leftEntry.count : 0);
  if (left > 0) {
    leftEntry = null;
    window.history.go(-(left + 1));
    return;
  }
  back();
}

function clearPendingBack(): void {
  if (!pendingBack) return;
  window.clearTimeout(pendingBack.timer);
  pendingBack = null;
}

function onPress(event?: Event): void {
  // Escape is the sheet's own close, which may be handled before this listener runs.
  if (!(event instanceof KeyboardEvent && event.key === "Escape")) pressCount += 1;
  markInput();
  linkFollowed = false;
}

function onClick(event: MouseEvent): void {
  onPress(event);
  if (event.target instanceof Element && event.target.closest("[data-sheet-close]")) closeControlPress = pressCount;
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const anchor = event.target instanceof Element ? event.target.closest("a[href]") : null;
  if (!(anchor instanceof HTMLAnchorElement) || anchor.target === "_blank") return;
  const target = new URL(anchor.href, window.location.href);
  linkFollowed =
    target.origin === window.location.origin &&
    (target.pathname !== window.location.pathname || target.search !== window.location.search);
}

function onPopState(event: PopStateEvent): void {
  leftEntry = null;
  const live = tokensOf(event.state);
  if (pendingBack) {
    const { token } = pendingBack;
    clearPendingBack();
    // A page change pushed while this Back was on its way, so it landed on the closed sheet's entry
    // instead of the page under it. Step forward to the page the person chose.
    if (live.includes(token)) window.history.forward();
    return;
  }
  const gone: SheetEntry[] = [];
  for (let index = stack.length - 1; index >= 0; index -= 1) {
    if (live.includes(stack[index].token)) continue;
    gone.push(stack[index]);
    stack.splice(index, 1);
  }
  if (gone.length === 0) return;
  // After this event's other listeners: an unsaved-changes guard may undo this step to keep a form, and
  // an owner that closes on Back (the bar) is then not asked twice.
  window.setTimeout(() => {
    if (approval?.cancelled?.()) {
      // The guard steps back to the sheet's entry, so the sheets stay open and keep their Back.
      for (const entry of gone.reverse()) if (entry.isOpen() && !stack.includes(entry)) stack.push(entry);
      return;
    }
    for (const entry of gone) {
      if (!entry.isOpen()) continue;
      entry.close();
      // A close that asks first ("Discard?") and is kept open keeps its Back, too. Checked once the
      // close has had time to render, so a sheet that is closing is not given its entry back.
      window.setTimeout(() => {
        if (entry.isOpen() && !stack.includes(entry)) pushEntry(entry);
      }, REOPEN_CHECK_MS);
    }
  }, 0);
}

function install(): void {
  if (installed || typeof window === "undefined") return;
  installed = true;
  markInput();
  document.addEventListener("pointerdown", onPress, true);
  document.addEventListener("keydown", onPress, true);
  document.addEventListener("click", onClick, true);
  window.addEventListener("popstate", onPopState);
  const back = window.history.back.bind(window.history);
  window.history.back = () => onPageBack(back);
}

// From the first import, so the press that opens the first sheet is already seen.
install();

function closeEntry(entry: SheetEntry): void {
  const index = stack.indexOf(entry);
  // Back already took the entry.
  if (index === -1) return;
  stack.splice(index, 1);
  const tokens = tokensOf(window.history.state);
  // A page change (or another sheet) sits above it now: leave history alone.
  if (tokens[tokens.length - 1] !== entry.token) return;
  if (!entry.closedByUser() || linkFollowed || pendingBack || typeof window.history.back !== "function") {
    // The screen closed it (perhaps to open another page), or a link is opening another page: Back
    // now could cancel that. Unmark the entry instead.
    const state = currentState();
    const count =
      (leftBehind(state) || (leftEntry && window.history.state === leftEntry.state ? leftEntry.count : 0)) + 1;
    writeHistory(() =>
      window.history.replaceState(
        { ...state, [TOKENS_KEY]: tokens.slice(0, -1), [LEFT_KEY]: { at: positionOf(state), count } },
        "",
      ),
    );
    leftEntry = { state: window.history.state, count };
    return;
  }
  const timer = window.setTimeout(() => {
    pendingBack = null;
    approval?.withdraw();
  }, PENDING_BACK_TIMEOUT_MS);
  pendingBack = { token: entry.token, timer };
  approval?.approve();
  window.history.back();
}

/**
 * Back closes this sheet while it is open. Returns the close for the sheet's own X, Escape, scrim
 * and swipe: a close through it also takes the sheet's history entry away again.
 */
export function useCloseOnBack(open: boolean, onClose: () => void): () => void {
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);
  const userClosePress = useRef<number | null>(null);
  const closeByUser = useCallback(() => {
    userClosePress.current = pressCount;
    onCloseRef.current();
  }, []);

  useEffect(() => {
    if (!open || typeof window === "undefined" || typeof window.history?.pushState !== "function") return;
    let mounted = true;
    counter += 1;
    const entry: SheetEntry = {
      token: `wf-sheet-${counter}`,
      close: () => onCloseRef.current(),
      isOpen: () => mounted,
      closedByUser: () => userClosePress.current === pressCount || closeControlPress === pressCount,
    };
    userClosePress.current = null;
    // After every effect of this commit, so an owner that pushes from its own effect has done so.
    queueMicrotask(() => {
      if (!mounted) return;
      if (historyChangedSinceInput()) return;
      // Browser tests of the unsaved-changes guard's own Forward and Back handling switch sheet entries
      // off, as opening a sheet would otherwise drop the Forward entries they test.
      if ((window as Window & { __wfSheetHistoryOff?: boolean }).__wfSheetHistoryOff) return;
      pushEntry(entry);
    });
    return () => {
      mounted = false;
      closeEntry(entry);
    };
  }, [open]);
  return closeByUser;
}
