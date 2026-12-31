"use client";

import { activeActNowItems } from "@/components/ward-management/ward-act-now-items";
import type { InboxItem } from "@/components/ward-management/ward-derivations";
import { useOptionalWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { INBOX_CATEGORIES } from "@/components/ward-management/ward-inbox-reducer";

/**
 * L11-6 and REG-59: the people the shared act-now list shows as "No eligible bed", so Movements,
 * Waiting, the patient page and Handover name the same next step for them.
 */
export function isNoEligibleItem(item: InboxItem): boolean {
  return item.tone === "danger" && item.id.startsWith(INBOX_CATEGORIES.no_eligible_bed.idPrefix);
}

// Every row on a page asks at once, so the list is worked out once per state and minute.
const cache = new WeakMap<object, { key: readonly unknown[]; ids: ReadonlySet<string> }>();
const NOBODY: ReadonlySet<string> = new Set();

function noEligibleIds(state: Parameters<typeof activeActNowItems>[0], now: number): ReadonlySet<string> {
  const key = [state.units, state.configuration, state.inboxSnoozes, now];
  const held = cache.get(state.movements);
  if (held && key.every((part, index) => part === held.key[index])) return held.ids;
  const ids = new Set(
    activeActNowItems(state, now)
      .filter(isNoEligibleItem)
      .map((item) => item.movementId),
  );
  cache.set(state.movements, { key, ids });
  return ids;
}

export function useNoEligibleIds(now: number): ReadonlySet<string> {
  const state = useOptionalWardFlowSelect("movements", "units", "configuration", "inboxSnoozes");
  return state ? noEligibleIds(state, now) : NOBODY;
}
