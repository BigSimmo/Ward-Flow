import { shouldSkipIdlePreload } from "@/components/ward-management/preload-when-idle";

/**
 * Speed review (1 Jan 2027): most in-app links fetched only the next page's frame ahead of the tap,
 * so the page's own code and styles started downloading when the finger lifted. On a phone that was
 * about a second with the old page still up.
 *
 * Two things start that download sooner, for every in-app link, without changing any link:
 *  - a press, a keyboard focus, or a mouse resting on a link fetches that page straight away;
 *  - once the page has settled, one link to each kind of page it offers is fetched, one at a time
 *    and navigation first. Every patient page shares its code, so one link readies them all.
 *
 * Only the page's code is fetched, never a patient or the board: the board is already in the app.
 * Each address is fetched at most once while the router keeps it. With Data Saver or a 2G signal
 * nothing is fetched until the person presses.
 */

/** The in-app address a plain press on this link would open, or null when it opens anything else. */
export function warmableHref(link: HTMLAnchorElement, here: Location): string | null {
  if ((link.target && link.target !== "_self") || link.hasAttribute("download")) return null;
  const url = new URL(link.href, here.href);
  if (url.origin !== here.origin || url.pathname === here.pathname) return null;
  if (!/^\/bedchart(\/|$)/u.test(url.pathname)) return null;
  return url.pathname + url.search;
}

/** The page an address opens, whichever record it names: "/bedchart/people/…" is one kind of page. */
export function pageKind(href: string): string {
  const [, root, page, record] = href.split(/[?#]/u)[0].split("/");
  return [root, page ?? "", record === undefined ? "" : "*"].join("/");
}

export function startLinkWarmUp(prefetch: (href: string) => void): () => void {
  const fetched = new Map<string, number>();
  const kinds = new Set<string>();
  let resting: ReturnType<typeof setTimeout> | undefined;
  let settling: ReturnType<typeof setTimeout> | undefined;

  const warm = (link: HTMLAnchorElement) => {
    const href = warmableHref(link, window.location);
    if (!href || navigator.onLine === false) return false;
    const now = Date.now();
    // The router keeps a full fetch for five minutes (Next `staleTimes.static`).
    if (now - (fetched.get(href) ?? -Infinity) < 290_000) return false;
    fetched.set(href, now);
    kinds.add(pageKind(href));
    try {
      prefetch(href);
    } catch {
      // The press itself still opens the page.
    }
    return true;
  };
  const linkAt = (event: Event) => {
    const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
    return link instanceof HTMLAnchorElement ? link : null;
  };
  const sparing = () =>
    shouldSkipIdlePreload(
      (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection,
    );

  const onPress = (event: Event) => {
    const link = linkAt(event);
    if (link) warm(link);
  };
  const onOver = (event: PointerEvent) => {
    clearTimeout(resting);
    if (event.pointerType !== "mouse" || sparing()) return;
    const link = linkAt(event);
    // A mouse passing over a list of links is not about to press one.
    if (link) resting = setTimeout(() => warm(link), 60);
  };
  const onFocus = (event: Event) => {
    if (!sparing()) onPress(event);
  };

  const ahead = () => {
    const links = [
      ...document.querySelectorAll<HTMLAnchorElement>("nav a[href]"),
      ...document.querySelectorAll<HTMLAnchorElement>("main a[href]"),
    ];
    return links.find((link) => {
      const href = warmableHref(link, window.location);
      return href !== null && !kinds.has(pageKind(href)) && link.getClientRects().length > 0;
    });
  };
  const next = (left: number) => {
    if (left <= 0 || document.visibilityState === "hidden" || sparing()) return;
    const link = ahead();
    if (link && warm(link)) settling = setTimeout(() => idle(() => next(left - 1)), 400);
  };
  const idle = (run: () => void) => {
    if (typeof window.requestIdleCallback === "function") window.requestIdleCallback(run, { timeout: 2_000 });
    else run();
  };
  // After the page has settled, at most eight kinds of page.
  settling = setTimeout(() => idle(() => next(8)), 2_500);

  document.addEventListener("pointerdown", onPress, { capture: true, passive: true });
  document.addEventListener("pointerover", onOver, { capture: true, passive: true });
  document.addEventListener("focusin", onFocus, true);
  return () => {
    clearTimeout(resting);
    clearTimeout(settling);
    document.removeEventListener("pointerdown", onPress, true);
    document.removeEventListener("pointerover", onOver, true);
    document.removeEventListener("focusin", onFocus, true);
  };
}
