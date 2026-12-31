import { useSyncExternalStore } from "react";

/**
 * Card 26 (R2-24-4): one phone buzzes for one desk. The server says which, for this account's own
 * record only; it is a role and a place, never a patient. Memory only.
 */
let raw: string | null = null;
const listeners = new Set<() => void>();

/** What the server last said this account's phone buzzes for, whichever desk is open now. */
export function setPhonePushDesk(desk: unknown): void {
  const next = desk ? JSON.stringify(desk) : null;
  if (next === raw) return;
  raw = next;
  for (const hear of listeners) hear();
}

/** That desk as the server's JSON, or null when it named none. */
export function usePhonePushDesk(): string | null {
  return useSyncExternalStore(
    (hear) => {
      listeners.add(hear);
      return () => listeners.delete(hear);
    },
    () => raw,
    () => null,
  );
}
