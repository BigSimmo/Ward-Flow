/**
 * Which desks have opened Help on this device, so its "New" mark clears on the first open (REG-250).
 * Kept apart from the tour-seen list, which decides whether the tour still offers itself. Holds desk
 * role ids only, under the prefix kept at sign-out, as the tour-seen list does.
 */
import { createBrowserStore } from "@/lib/client-store-factory";

import { parseTourSeen, type WardTourRole } from "./ward-help-store";

export const HELP_OPENED_STORAGE_KEY = "ward_flow_choice_help_opened";
const CHANGE_EVENT = "ward-flow-help-opened-change";
/** The server and hydration read this, so nothing flashes a "New" mark before the store answers. */
const NOT_READ = "not-read";

let inMemoryFallback: string | undefined;

function readRaw(): string {
  if (inMemoryFallback !== undefined) return inMemoryFallback;
  try {
    return window.localStorage.getItem(HELP_OPENED_STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

const useRaw = createBrowserStore(subscribe, readRaw, NOT_READ);

/** Whether `role` has opened Help on this device. */
export function useHelpOpened(role: WardTourRole): boolean {
  const raw = useRaw();
  return raw === NOT_READ || parseTourSeen(raw).includes(role);
}

/** Records that `role` opened Help. */
export function markHelpOpened(role: WardTourRole): void {
  const opened = parseTourSeen(readRaw());
  if (opened.includes(role)) return;
  const next = [...opened, role].join(",");
  try {
    window.localStorage.setItem(HELP_OPENED_STORAGE_KEY, next);
    inMemoryFallback = undefined;
  } catch {
    inMemoryFallback = next;
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}
