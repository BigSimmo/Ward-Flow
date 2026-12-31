import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import { createBrowserStore } from "@/lib/client-store-factory";
import { onWardDemoReset } from "@/components/ward-management/ward-browser-data";

/**
 * DA-15 (design audit, 19 Oct 2026): a screen's chosen view, filters and order live in the web
 * address, so a reload or a shared link opens the same list. Search text never goes in the address,
 * because it can hold a patient's name.
 *
 * Next.js keeps its router in step with the browser's own `history.replaceState`, which carries no
 * reload and no new Back entry. The browser fires no event for it, so the history methods are
 * wrapped once to announce every change (moved from the Delays screen, which used it first).
 */

const LOCATION_CHANGE_EVENT = "ward-flow:locationchange";
const HISTORY_PATCHED_KEY = "__wardFlowLocationPatched";

function ensureLocationHistoryPatched() {
  if (typeof window === "undefined") return;
  const win = window as Window & { [HISTORY_PATCHED_KEY]?: boolean };
  if (win[HISTORY_PATCHED_KEY]) return;
  win[HISTORY_PATCHED_KEY] = true;
  const origPushState = window.history.pushState.bind(window.history);
  const origReplaceState = window.history.replaceState.bind(window.history);
  window.history.pushState = function patchedPushState(...args) {
    origPushState(...args);
    queueMicrotask(() => window.dispatchEvent(new Event(LOCATION_CHANGE_EVENT)));
  };
  window.history.replaceState = function patchedReplaceState(...args) {
    origReplaceState(...args);
    queueMicrotask(() => window.dispatchEvent(new Event(LOCATION_CHANGE_EVENT)));
  };
}

/** For `useSyncExternalStore`: calls `listener` on Back, Forward and every push or replace. */
function subscribeToLocation(listener: () => void) {
  ensureLocationHistoryPatched();
  window.addEventListener("popstate", listener);
  window.addEventListener(LOCATION_CHANGE_EVENT, listener);
  return () => {
    window.removeEventListener("popstate", listener);
    window.removeEventListener(LOCATION_CHANGE_EVENT, listener);
  };
}

/**
 * Sets (a string) or removes (`null`) each named query parameter in place, keeping every other
 * parameter, the path, the hash and the router's history state. No new Back entry, no reload.
 */
export function replaceSearchParams(updates: Readonly<Record<string, string | null>>) {
  const url = new URL(window.location.href);
  for (const [key, value] of Object.entries(updates)) {
    if (value === null) url.searchParams.delete(key);
    else url.searchParams.set(key, value);
  }
  if (url.href === window.location.href) return;
  window.history.replaceState(window.history.state, "", url.toString());
  // Announce now, not only from the patched history's microtask, so the tap that chose the view
  // re-renders in the same batch as its other state (H-0186: Home's list and its cleared selection).
  window.dispatchEvent(new Event(LOCATION_CHANGE_EVENT));
}

/** The address's query string (`?a=1`), kept current. Empty on the server and during hydration. */
export const useLocationSearch = createBrowserStore(subscribeToLocation, () => window.location.search, "");

/**
 * DA-15 (overall review, 20 Oct 2026): a screen's chosen tab, kept in the web address under `key`,
 * so a reload or a shared link opens the same tab. Only a fixed id from `allowed` is ever written or
 * read, never a name or typed text (archived D-11). An unknown or missing value reads as `fallback`, and
 * choosing `fallback` removes the key, so the plain address stays plain. Like Waiting's filters, the
 * address is read once the page is running: the first paint shows `fallback`.
 */
export function useAddressTab<T extends string>(
  key: string,
  allowed: readonly T[],
  fallback: T,
  /** A tab whose address word differs from its id. Its old id is still read, so old links open (REG-220). */
  addressWords?: Partial<Record<T, string>>,
): [T, (next: T) => void] {
  const search = useLocationSearch();
  const value = new URLSearchParams(search).get(key);
  const chosen =
    value === null ? fallback : (allowed.find((id) => id === value || addressWords?.[id] === value) ?? fallback);
  const choose = useCallback(
    (next: T) => {
      replaceSearchParams({ [key]: next === fallback ? null : (addressWords?.[next] ?? next) });
    },
    [key, fallback, addressWords],
  );
  return [chosen, choose];
}

/**
 * Card 30 (Josh, 26 Dec 2026): the one rule for a list's filters and order. Each is a fixed id kept
 * in the address, so Back and a reload keep it, and the page's last view brings it back for the shift
 * with its "Filtered" note (`shell/ward-last-view.ts`). A name or typed word never passes `allowed`.
 *
 * Unlike `useAddressTab` the default is `null` (nothing chosen), and any choice is written as it is,
 * for a screen whose own default can change. The setter also takes a function of the current choice.
 */
export function useAddressPick<T extends string>(
  key: string,
  allowed: readonly T[] | ((value: string) => value is T),
): [T | null, (next: T | null | ((current: T | null) => T | null)) => void] {
  const search = useLocationSearch();
  const check = useRef(allowed);
  useEffect(() => {
    check.current = allowed;
  });
  const choose = useCallback(
    (next: T | null | ((current: T | null) => T | null)) => {
      const current = pickedFrom(window.location.search, key, check.current);
      replaceSearchParams({ [key]: typeof next === "function" ? next(current) : next });
    },
    [key],
  );
  return [pickedFrom(search, key, allowed), choose];
}

function pickedFrom<T extends string>(
  search: string,
  key: string,
  allowed: readonly T[] | ((value: string) => value is T),
): T | null {
  const value = new URLSearchParams(search).get(key);
  if (value === null) return null;
  const known = typeof allowed === "function" ? allowed(value) : (allowed as readonly string[]).includes(value);
  return known ? (value as T) : null;
}

/** The tab, filter and order keys the hooks here keep; Reset demo clears them from the open page. */
const VIEW_KEYS =
  "pane sub shape show mark chips group order status service cohort ward to age beds gender followup triage caseload inbed back".split(
    " ",
  );
onWardDemoReset(() => {
  if (typeof window !== "undefined") replaceSearchParams(Object.fromEntries(VIEW_KEYS.map((key) => [key, null])));
});

/** `useAddressPick` for a filter with an "all" (or usual order) that keeps the address plain. */
export function useAddressFilter<T extends string>(
  key: string,
  allowed: readonly T[],
  fallback: T,
): [T, (next: T | ((current: T) => T)) => void] {
  const [picked, pick] = useAddressPick(key, allowed);
  const choose = useCallback(
    (next: T | ((current: T) => T)) =>
      pick((current) => {
        const value = typeof next === "function" ? next(current ?? fallback) : next;
        return value === fallback ? null : value;
      }),
    [pick, fallback],
  );
  return [picked ?? fallback, choose];
}

/** A set of pressed chips under one key, their ids joined by "-" in the given order. */
export function useAddressChips<T extends string>(
  key: string,
  allowed: readonly T[],
): [ReadonlySet<T>, (next: (current: ReadonlySet<T>) => ReadonlySet<T>) => void] {
  const search = useLocationSearch();
  const chosen = useMemo(() => chipsFrom(search, key, allowed), [search, key, allowed]);
  const choose = useCallback(
    (next: (current: ReadonlySet<T>) => ReadonlySet<T>) => {
      const after = next(chipsFrom(window.location.search, key, allowed));
      replaceSearchParams({ [key]: allowed.filter((id) => after.has(id)).join("-") || null });
    },
    [key, allowed],
  );
  return [chosen, choose];
}

function chipsFrom<T extends string>(search: string, key: string, allowed: readonly T[]): ReadonlySet<T> {
  const ids = (new URLSearchParams(search).get(key) ?? "").split("-");
  return new Set(allowed.filter((id) => ids.includes(id)));
}

/**
 * For a screen that also remembers its own place on Back (`useReturnedView`): puts that place's
 * filters in the address once, where the address does not already name them.
 */
export function useAddressSeed(values: Readonly<Record<string, string | null | undefined>>): void {
  const [first] = useState(values);
  useBrowserLayoutEffect(() => {
    const has = new URLSearchParams(window.location.search);
    const missing = Object.entries(first).filter(([key, value]) => value && !has.has(key));
    if (missing.length > 0) replaceSearchParams(Object.fromEntries(missing) as Record<string, string>);
  }, [first]);
}
const useBrowserLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;
