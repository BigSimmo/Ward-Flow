/**
 * Whether a page is waiting to be reopened after sign-in. Apart from `ward-screen-return.ts`, which
 * saves and checks that page, because every page asks this and only sign-in and sign-out need the rest.
 */
export const SCREEN_RETURN_KEY = "ward-flow:return-screen-v1";

/** Used only when the browser would not store the page. */
export const heldScreenReturn: { path: string | undefined } = { path: undefined };

/** Whether a sign-out left a page to come back to, not yet taken: this sign-in opened no link of its own. */
export function screenReturnPending(): boolean {
  try {
    return (sessionStorage.getItem(SCREEN_RETURN_KEY) ?? heldScreenReturn.path) !== undefined;
  } catch {
    return heldScreenReturn.path !== undefined;
  }
}
