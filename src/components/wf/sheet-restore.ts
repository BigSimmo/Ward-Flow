"use client";

import { useEffect, useRef } from "react";

/**
 * Item 192 (Josh, 18 Dec 2026): refreshing the page keeps the open sheet. Which sheet is open is kept
 * in this tab's session storage, keyed by the page's address, and the sheet opens again after a
 * reload of the same page. Never in the address: no person code or record number goes in a URL (the
 * address-code privacy ruling). Only which sheet is open is kept, never anything typed in it (D-18).
 * Closing the sheet, or leaving the page in the app, forgets it.
 */

const STORAGE_PREFIX = "wfOpenSheet:";

type Stored = { key: string; value: string };

/** Read once when the page code first runs: was this document a reload, and of which address. */
const loadedByReload =
  typeof window !== "undefined" &&
  typeof performance !== "undefined" &&
  typeof performance.getEntriesByType === "function" &&
  (performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined)?.type === "reload";
const reloadedPath = typeof window !== "undefined" ? window.location.pathname : "";
/** Each sheet reopens once per reload, so a later visit to the page in the app never reopens it. */
const restoredKeys = new Set<string>();

function storageKey(pathname: string): string {
  return `${STORAGE_PREFIX}${pathname}`;
}

function readStored(pathname: string): Stored | null {
  try {
    const raw = window.sessionStorage.getItem(storageKey(pathname));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Stored>;
    return typeof parsed.key === "string" && typeof parsed.value === "string"
      ? { key: parsed.key, value: parsed.value }
      : null;
  } catch {
    return null;
  }
}

function writeStored(pathname: string, stored: Stored | null): void {
  try {
    if (stored) window.sessionStorage.setItem(storageKey(pathname), JSON.stringify(stored));
    else window.sessionStorage.removeItem(storageKey(pathname));
  } catch {
    // Storage refused (private mode, full): the sheet simply does not come back after a refresh.
  }
}

/**
 * Keeps a page's sheet across a refresh. `key` names the sheet on its page ("transport"); `value` is
 * which one is open (a sheet choice or a record's own id, kept only in this tab), or null while
 * closed. `reopen` is called once after a reload of the same page with the value that was open; the
 * page decides whether that sheet can still open.
 */
export function useSheetRestore(key: string, value: string | null, reopen: (value: string) => void): void {
  const reopenRef = useRef(reopen);
  useEffect(() => {
    reopenRef.current = reopen;
  }, [reopen]);

  // After a reload of this page, open the sheet that was open.
  useEffect(() => {
    if (typeof window === "undefined" || !loadedByReload) return;
    const pathname = window.location.pathname;
    if (pathname !== reloadedPath || restoredKeys.has(key)) return;
    restoredKeys.add(key);
    const stored = readStored(pathname);
    if (stored?.key === key) reopenRef.current(stored.value);
  }, [key]);

  // Remember the open sheet; forget it when it closes or the page goes in the app. A reload runs no
  // clean-up, so what was open is still there for the reloaded page.
  useEffect(() => {
    if (typeof window === "undefined" || value === null) return;
    const pathname = window.location.pathname;
    writeStored(pathname, { key, value });
    return () => {
      if (readStored(pathname)?.key === key) writeStored(pathname, null);
    };
  }, [key, value]);
}
