"use client";

/*
 * REG-291: the Midland caseload's "Show" filter, kept outside the list so a figure on the page's top
 * ("CTO reviews 3") opens the list on the people it counted. A view choice only, never a record.
 */

import { useSyncExternalStore } from "react";

export type MidlandCaseloadFilter = "all" | "hosp" | "cto" | "ctoDue" | "notSeen" | "unalloc";

let filter: MidlandCaseloadFilter = "all";
const listeners = new Set<() => void>();

export function setMidlandCaseloadFilter(next: MidlandCaseloadFilter) {
  filter = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useMidlandCaseloadFilter(): MidlandCaseloadFilter {
  return useSyncExternalStore(
    subscribe,
    () => filter,
    () => "all",
  );
}
