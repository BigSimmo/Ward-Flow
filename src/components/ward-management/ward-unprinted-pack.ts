import { useSyncExternalStore } from "react";

import { requestConfirm } from "@/components/wf";

/**
 * R2-50-03 (Card 19, Josh, 26 Dec 2026): signing out clears the downtime pack held in this tab, so
 * sign-out and the "Still there?" warning say when it is not printed. The shell's pack line sets this
 * (`shell/ward-downtime-pack-line.tsx`); sign-out sits outside the board's provider and only reads it.
 * A yes or no in memory: nothing about the pack is kept here or on the device.
 */
let unprinted = false;
const listeners = new Set<() => void>();

export function setUnprintedPackWarning(next: boolean): void {
  if (unprinted === next) return;
  unprinted = next;
  for (const listener of listeners) listener();
}

export function unprintedPackWarning(): boolean {
  return unprinted;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useUnprintedPackWarning(): boolean {
  return useSyncExternalStore(subscribe, unprintedPackWarning, () => false);
}

export const UNPRINTED_PACK_WORDS = "Your downtime pack is not printed. Signing out clears it.";

/** R2-50-03: the question before a sign-out that clears an unprinted downtime pack. Loaded with the page, so it still asks offline. */
export const askUnprintedPack = (): Promise<boolean> =>
  requestConfirm({
    title: "Sign out without printing the pack?",
    message: `${UNPRINTED_PACK_WORDS} To print it, cancel and open Downtime pack.`,
    confirmLabel: "Sign out",
    cancelLabel: "Cancel",
  });
