"use client";

/*
 * Item 120: the person whose row opened Record contact. The sheet records a 7-day follow-up result for
 * that person only; opened from the page top, it has no person and shows no follow-up pick. Each
 * opening has its own number, so a pick never carries over to a later opening. Cleared when the sheet
 * closes. This is which row was pressed, not a record: the result itself is saved on the contact.
 */

import { useSyncExternalStore } from "react";

export type MidlandFollowUpTarget = { umrn: string; opening: number };

let target: MidlandFollowUpTarget | null = null;
let openings = 0;
const listeners = new Set<() => void>();

export function setMidlandFollowUpTarget(umrn: string | null) {
  if (umrn === null && target === null) return;
  openings += 1;
  target = umrn === null ? null : { umrn, opening: openings };
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useMidlandFollowUpTarget(): MidlandFollowUpTarget | null {
  return useSyncExternalStore(
    subscribe,
    () => target,
    () => null,
  );
}
