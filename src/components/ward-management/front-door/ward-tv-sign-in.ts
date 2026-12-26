/**
 * "Set up a ward TV" (D-772): the sign-in page's TV mode. While this tab is in it, the first board read
 * keeps only a ward TV account and signs any other account straight out, so a person's own account
 * is never left on a wall. Kept for the tab, because the sign-in page opens the app with a page load
 * and the check happens there. It holds no account, ward or name.
 */
import { isTvAccess, type WardAccess } from "@/components/ward-management/ward-role-access";

import type { SharedView } from "@/components/ward-management/ward-shared-client";

/** Not one of the prefixes a sign-in clears for a new person (`ward-browser-data.ts`): it must outlive that. */
export const TV_SETUP_STORAGE_KEY = "bedchart:tv-setup-v1";

export const NOT_A_TV_ACCOUNT =
  "That is not a ward TV account. It has been signed out. Ask an access admin for this ward's TV account.";

/** Whether this site offers ward TVs. The server decides for itself (`WARD_TV_SIGN_IN`). */
export function wardTvSignInOffered(): boolean {
  return process.env.NEXT_PUBLIC_WARD_TV_SIGN_IN?.trim() === "on";
}

let inMemory = false;
const listeners = new Set<() => void>();

/** For the sign-in page, which redraws when TV mode goes on or off. */
export function onTvSetupChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function tvSetupOn(): boolean {
  if (!wardTvSignInOffered()) return false;
  try {
    return window.sessionStorage.getItem(TV_SETUP_STORAGE_KEY) === "1" || inMemory;
  } catch {
    return inMemory;
  }
}

export function setTvSetup(on: boolean): void {
  inMemory = on;
  try {
    if (on) window.sessionStorage.setItem(TV_SETUP_STORAGE_KEY, "1");
    else window.sessionStorage.removeItem(TV_SETUP_STORAGE_KEY);
  } catch {
    // Storage refused: the copy in memory serves this page.
  }
  for (const listener of listeners) listener();
}

/** Once the server has said who this account is: a ward TV, some other account, or not known yet. */
export function tvAnswer(view: Pick<SharedView, "access" | "status">): "tv" | "other" | null {
  if (view.access) return isTvAccess(view.access as WardAccess) ? "tv" : "other";
  return view.status === "choose-role" || view.status === "no-role" ? "other" : null;
}
