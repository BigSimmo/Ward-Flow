/**
 * Item 7 (Josh approved 4 Dec 2026): the oldest browsers BedChart supports. Written down in
 * docs/testing.md ("Supported browsers"). A browser below these gets a plain note, never a block.
 */
export const BROWSER_FLOOR_TEXT = "Chrome or Edge 111, Safari 16.4, Firefox 128";

export const BROWSER_TOO_OLD_NOTICE = `This browser is too old for BedChart, so some screens may not look or work right. Use ${BROWSER_FLOOR_TEXT}, or newer.`;

export type BrowserFloorFacts = {
  /** `CSS.supports`, or undefined when the browser has none (itself a sign of an old browser). */
  cssSupports: ((property: string, value: string) => boolean) | undefined;
  /** Whether regular expressions accept look-behind (Safari 16.4 and later). */
  regexLookbehind: boolean;
  userAgent: string;
};

const FIREFOX_FLOOR = 128;

/**
 * Whether the browser is below the floor. Features first, not the user agent: `color-mix()` arrived
 * in Chrome and Edge 111, and regex look-behind in Safari 16.4. Firefox 128 is not marked by one
 * feature, so only its own version number is read.
 */
export function browserBelowFloor(facts: BrowserFloorFacts): boolean {
  if (facts.cssSupports === undefined) return true;
  try {
    if (!facts.cssSupports("color", "color-mix(in srgb, red, blue)")) return true;
  } catch {
    return true;
  }
  if (!facts.regexLookbehind) return true;
  const firefox = /\bFirefox\/(\d+)/u.exec(facts.userAgent);
  return firefox !== null && Number(firefox[1]) < FIREFOX_FLOOR;
}

function supportsLookbehind(): boolean {
  try {
    return new RegExp("(?<=a)b", "u").test("ab");
  } catch {
    return false;
  }
}

/** Reads this browser. Only call in the browser. */
export function currentBrowserBelowFloor(): boolean {
  if (typeof window === "undefined") return false;
  // Shot recipe only: `?oldBrowser=1` forces the note outside a production build.
  try {
    if (process.env.NODE_ENV !== "production" && new URLSearchParams(window.location.search).get("oldBrowser") === "1")
      return true;
  } catch {
    // No address to read: fall through to the real check.
  }
  return browserBelowFloor({
    cssSupports: typeof CSS !== "undefined" && typeof CSS.supports === "function" ? CSS.supports.bind(CSS) : undefined,
    regexLookbehind: supportsLookbehind(),
    userAgent: window.navigator.userAgent,
  });
}
