import { homeHrefFor, screenDecision, screenForPath, type PlaceLookup, type WardAccess } from "./ward-role-access";

const KEY = "ward-flow:return-screen-v1";
const HOME = "/bedchart";
let memory: string | undefined;

/** A known screen pathname only: no origin, encoded record, query, fragment or patient address. */
export function safeScreenReturn(raw: string): string | undefined {
  const path = raw.split(/[?#]/)[0].replace(/\/+$/, "");
  if (!/^\/bedchart(?:\/[a-z0-9-]+)*$/.test(path)) return undefined;
  const address = screenForPath(path);
  // A patient address always has screen "patient" (screenForPath), so the screen check covers it
  // without reading the patient link (archived D-14).
  if (!address || address.movementId || address.screen === "patient") return undefined;
  return path;
}

export function authorisedScreenReturn(raw: string, access: WardAccess, places: PlaceLookup): string {
  const path = safeScreenReturn(raw);
  return path && screenDecision(access, screenForPath(path), places).open ? path : homeHrefFor(access, places.teamSlug);
}

/**
 * Call after session cleanup. `accountId` is the account signing out, so the page reopens for that
 * account alone (REG-298); it must still pass its own access check.
 */
export function rememberScreenReturn(raw: string, accountId?: string | null): void {
  memory = undefined;
  const path = `${safeScreenReturn(raw) ?? HOME}|${accountId ?? ""}`;
  try {
    sessionStorage.setItem(KEY, path);
  } catch {
    memory = path; // A memory-only screen is safe too, used only when storage could not hold it.
  }
}

/** Whether a sign-out left a page to come back to, not yet taken: this sign-in opened no link of its own. */
export function screenReturnPending(): boolean {
  try {
    return (sessionStorage.getItem(KEY) ?? memory) !== undefined;
  } catch {
    return memory !== undefined;
  }
}

/** The remembered page for the same account, or the home address for anyone else. */
export function takeScreenReturn(accountId?: string | null): string | undefined {
  let path = memory;
  try {
    path = sessionStorage.getItem(KEY) ?? memory;
    sessionStorage.removeItem(KEY);
  } catch {
    /* Memory fallback. */
  }
  memory = undefined;
  if (!path) return undefined;
  const [screen, owner = ""] = path.split("|");
  return owner === (accountId ?? "") ? safeScreenReturn(screen) : HOME;
}
