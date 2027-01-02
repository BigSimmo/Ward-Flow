"use client";

import { createBrowserStore } from "@/lib/client-store-factory";
import { onWardDemoReset, onWardSessionEnd } from "@/components/ward-management/ward-browser-data";

/**
 * A short list Tools keeps on this device only (Remind me, the call log). Every signed-in tab on the
 * browser shares it, so each read takes what is stored now: a save never writes back an older copy, and
 * another tab's save shows here at once. Emptied at sign-out and by Reset demo.
 */
export function createDeviceList<T>(key: string, isItem: (value: unknown) => value is T) {
  const empty: readonly T[] = [];
  let items = empty;
  let loaded = false;
  // False while storage is blocked or full: this tab's copy is then the only one, so it is kept.
  let stored = true;
  const listeners = new Set<() => void>();
  const tell = () => listeners.forEach((listener) => listener());

  function read(): readonly T[] {
    if (loaded) return items;
    loaded = true;
    try {
      const parsed: unknown = JSON.parse(window.localStorage.getItem(key) ?? "[]");
      items = Array.isArray(parsed) ? parsed.filter(isItem) : empty;
    } catch {
      items = empty;
    }
    return items;
  }

  function set(next: readonly T[]) {
    items = next;
    loaded = true;
    try {
      if (next.length === 0) window.localStorage.removeItem(key);
      else window.localStorage.setItem(key, JSON.stringify(next));
      stored = true;
    } catch {
      stored = false;
    }
    tell();
  }

  if (typeof window !== "undefined") {
    window.addEventListener("storage", (event) => {
      if (!stored || (event.key !== null && event.key !== key)) return;
      loaded = false;
      tell();
    });
    onWardSessionEnd((scope) => {
      if (scope !== "tab") return set(empty);
      // Another tab may still be signed in and using the list: this tab forgets only its own copy.
      items = empty;
      loaded = false;
      stored = true;
      tell();
    });
    // D-197 item 2: the day 0 is the calendar day and a reset keeps it (item 3), so the day filter
    // alone would show the demo day's entries again after a reset.
    onWardDemoReset(() => set(empty));
  }

  return {
    /** Changes the list from what is stored now, not from this tab's last look at it. */
    change(next: (now: readonly T[]) => readonly T[]) {
      if (stored) loaded = false;
      set(next(read()));
    },
    useList: createBrowserStore(
      (onChange) => {
        listeners.add(onChange);
        return () => listeners.delete(onChange);
      },
      read,
      empty,
    ),
  };
}
