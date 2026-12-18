"use client";

/*
 * Item 120 (mock-up, review fix 18 Dec 2026): the person whose row opened Record contact. The sheet
 * records a 7-day follow-up result for that person only; opened from the page top, it has no person
 * and shows no follow-up pick. This browser only, cleared when the sheet closes.
 */

import { useSyncExternalStore } from "react";

let target: string | null = null;
const listeners = new Set<() => void>();

export function setMidlandFollowUpTarget(umrn: string | null) {
  if (target === umrn) return;
  target = umrn;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useMidlandFollowUpTarget(): string | null {
  return useSyncExternalStore(
    subscribe,
    () => target,
    () => null,
  );
}
