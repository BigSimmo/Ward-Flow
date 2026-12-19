/**
 * RESTORE EACH PAGE'S LAST VIEW (item 17, 18 Dec 2026): coming back to a main screen with no filter
 * in its address reopens it as it was left, in the same browser tab session only.
 *
 * Privacy and safety (D-91, and "a hidden filter can hide a person"):
 * - Per tab session (`sessionStorage`), never per person and never across sessions or devices.
 * - Never across shifts: a remembered view carries the start of the shift it was left in, and a
 *   later shift ignores it.
 * - Only the address's filter parts are kept, the same set a saved "My view" keeps, so no record,
 *   patient or typed text is ever stored.
 * - A restored filter is always shown by a "Filtered" chip with a way to clear it (the body).
 */
const KEY = "ward-flow:last-views-v1";

type Remembered = { query: string; shift: number };
let memory: Record<string, Remembered> = {};

function read(): Record<string, Remembered> {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return memory;
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, Remembered>) : {};
  } catch {
    return memory;
  }
}

function write(all: Record<string, Remembered>): void {
  memory = all;
  try {
    sessionStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    /* Memory only: still the same page session, and never persisted. */
  }
}

/** Remembers a screen's filter query for this shift; an empty query forgets it (cleared on purpose). */
export function rememberLastView(pathname: string, query: string, shift: number): void {
  const all = { ...read() };
  if (query) all[pathname] = { query, shift };
  else delete all[pathname];
  write(all);
}

/**
 * Forgets every remembered view. Show me opens a screen as it normally is, and some addresses redirect
 * (Patients is Find), so the screen it lands on may not be the one it named.
 */
export function forgetLastViews(): void {
  write({});
}

/** The filter query last left on this screen in this shift, or "" for none. */
export function lastViewQuery(pathname: string, shift: number): string {
  const found = read()[pathname];
  return found && found.shift === shift && typeof found.query === "string" ? found.query : "";
}

/** Test-only reset. */
export function resetLastViewsForTests(): void {
  memory = {};
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* Nothing to clear. */
  }
}
