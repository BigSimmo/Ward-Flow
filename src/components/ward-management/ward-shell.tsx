// src/components/ward-management/ward-shell.tsx
"use client";

import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";

import { usePathname } from "next/navigation";

import { onWardSessionEnd } from "@/components/ward-management/ward-browser-data";
import { useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { wardPlaceFor } from "@/components/ward-management/ward-place";

import styles from "./ward-shell.module.css";

/**
 * Where each page was left. Outside the component because a patient or movement page is drawn inside the
 * record gate, which draws a new ground: held inside it, the places went when one was opened (Fix 50).
 * `openers` is the link last opened on each page, so Back puts focus on it rather than on <body>
 * (usability review, 24 Oct 2026). Memory only: never stored, logged or put in the address, and
 * forgotten when the session ends.
 */
const kept = {
  positions: new Map<string, number>(),
  openers: new Map<string, OpenedLink>(),
  historyPath: null as string | null,
  mounted: false,
};
onWardSessionEnd(() => {
  kept.positions.clear();
  kept.openers.clear();
});

/**
 * The ground Ward Flow's panels float on — mounted once, in
 * `src/app/bedchart/layout.tsx`, rather than reinvented per screen
 * (docs/history/superpowers/plans/2026-09-04-ward-flow-navigation-shell.md).
 *
 * Renders NO `<h1>` and NO `<main>`; it is a plain wrapper `<div>` so it can sit above every
 * route's own landmarks without adding one of its own. `layout.tsx` wraps `children` — the whole
 * of every route's output, `<main>` included — inside this component, so the ground is a real
 * ancestor of every route's content, not a sibling that merely happens to sit next to it. That
 * placement is the thing this component could not do on its own while it was bundled with the
 * header: `ClinicalRail`, which owned the header's phone-bar-era home, was a SIBLING of every
 * screen's `<main>` at every one of its call sites, and no edit confined to it could ever have
 * changed that. (The figure that stood here, "~26", was already low when it was written and later
 * read as 35 — `grep -rn "<ClinicalRail" src --include=*.tsx`. Task 8, 2026-09-11, removed every
 * one of those call sites in favour of the single mount this component's own header describes, so
 * the grep now finds none at all; re-run it rather than trusting that this stays true. The
 * argument never depended on the number, so no replacement number is recorded here either.)
 */
export function WardGround({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const groundRef = useRef<HTMLDivElement>(null);
  const currentPath = useRef(pathname);

  useEffect(() => {
    // Drawer history on the same page must not change the next route's scroll behaviour.
    const markHistory = (path: string) => {
      if (path !== currentPath.current) kept.historyPath = path;
    };
    const onHistory = () => markHistory(window.location.pathname);
    // Count leak (D-137): a held first load mounts this ground after hydration, and the route can then
    // commit before `popstate` reaches it. The Navigation API's `navigate` event comes before either,
    // so it marks Back and Forward where the browser has it; `popstate` stays for the others.
    const navigation = (window as Window & { navigation?: EventTarget }).navigation;
    const onNavigate = (event: Event) => {
      const { navigationType, destination } = event as Event & {
        navigationType?: string;
        destination?: { url: string };
      };
      if (navigationType === "traverse" && destination) markHistory(new URL(destination.url).pathname);
    };
    window.addEventListener("popstate", onHistory);
    navigation?.addEventListener("navigate", onNavigate);
    return () => {
      window.removeEventListener("popstate", onHistory);
      navigation?.removeEventListener("navigate", onNavigate);
    };
  }, []);

  useLayoutEffect(() => {
    const scroller = groundRef.current?.parentElement;
    currentPath.current = pathname;
    const restore = kept.historyPath === pathname;
    kept.historyPath = null;
    // The first load already opens at the top. Writing scrollTop here would force a full layout of
    // the page before its first paint, a visible cost on a phone (fix list 7.6, October 2026).
    const firstLoad = !kept.mounted;
    kept.mounted = true;
    if (!scroller || (firstLoad && !restore)) return;
    // Next manages the document on phone/tablet. This owns the separate desktop column:
    // new routes start at the top; Back/Forward returns to the place the user left.
    const top = restore ? (kept.positions.get(pathname) ?? 0) : 0;
    if (!window.location.hash) scroller.scrollTop = top;
    let frame = 0;
    if (restore && !window.location.hash) {
      // The incoming hero measures its band after mounting. Restore once that layout
      // has settled too, otherwise scroll anchoring shifts the saved position by its lip.
      frame = window.requestAnimationFrame(() => {
        frame = window.requestAnimationFrame(() => {
          frame = 0;
          scroller.scrollTop = top;
          restoreOpenedLinkFocus(scroller, kept.openers.get(pathname));
        });
      });
    }
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [pathname]);

  useEffect(() => {
    const scroller = groundRef.current?.parentElement;
    if (!scroller) return undefined;
    let frame = 0;
    const onScroll = () => {
      // Capture before a route commit can replace the DOM and clamp this scroller.
      const path = currentPath.current;
      kept.positions.set(path, scroller.scrollTop);
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        // Do not overwrite an old route's captured value with the new route's clamped offset.
        if (currentPath.current === path) kept.positions.set(path, scroller.scrollTop);
      });
    };
    scroller.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      scroller.removeEventListener("scroll", onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  useEffect(() => {
    const ground = groundRef.current;
    if (!ground) return undefined;
    const onClick = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest<HTMLElement>("a[href]") : null;
      const href = link?.getAttribute("href");
      if (!link || !href) return;
      // Several rows can link to the same place (two movements to one ward), so remember which one by
      // its words, and by position only among rows that read the same.
      const label = link.textContent?.trim() ?? "";
      const index = sameLinks(ground, href, label).indexOf(link);
      kept.openers.set(currentPath.current, { href, label, index });
    };
    ground.addEventListener("click", onClick, true);
    return () => ground.removeEventListener("click", onClick, true);
  }, []);

  return (
    <div ref={groundRef} className={styles.shell} data-ward-ground>
      {children}
    </div>
  );
}

/**
 * Usability review, 24 Oct 2026: after Back, focus returns to the link the user opened, unless
 * something else already holds focus. A link that is no longer on the page is left alone.
 */
type OpenedLink = { href: string; label: string; index: number };

const sameLinks = (root: ParentNode, href: string, label: string) =>
  Array.from(root.querySelectorAll<HTMLElement>(`a[href="${CSS.escape(href)}"]`)).filter(
    (link) => (link.textContent?.trim() ?? "") === label,
  );

function restoreOpenedLinkFocus(scroller: HTMLElement, opened: OpenedLink | undefined) {
  if (!opened) return;
  const active = document.activeElement;
  if (active !== null && active !== document.body) return;
  const ground = scroller.querySelector("[data-ward-ground]");
  const link = ground ? sameLinks(ground, opened.href, opened.label)[opened.index] : undefined;
  if (!link?.isConnected) return;
  link.focus({ preventScroll: true });
  const box = scroller.getBoundingClientRect();
  const rect = link.getBoundingClientRect();
  if (rect.top < box.top || rect.bottom > box.bottom) link.scrollIntoView?.({ block: "nearest" });
}

/**
 * The place a route puts you in, rendered once per route as ordinary in-flow content.
 *
 * ⚠️ **Decision 3, amended 2026-09-04.** The original plan wanted this nested inside
 * `ClinicalRail`'s fixed phone bar below 40rem, to avoid becoming a second top-anchored phone
 * element. `.phoneBar` (`ward-sidebar.module.css`) turned out to be a tight, fully-occupied fixed
 * row (brand link + menu button) with no spare room for a second control, so the amendment
 * achieves the same goal a different way: on every viewport this header is ORDINARY IN-FLOW
 * CONTENT — never `position: fixed` or `sticky` — so it cannot become a second top-anchored
 * element regardless of where in the DOM it sits. This is the same treatment `.workspaceHeader`
 * now gets, so the two are consistent rather than differently special.
 * `tests/ward-chrome-owner.test.ts` is the guard that keeps this true.
 *
 * Takes NO props. It derives the place itself from the current route via `usePathname` and
 * `wardPlaceFor` — the one function a pathname resolves to a name through — rather than a caller
 * passing `place` down, which would mean `layout.tsx` doing route parsing that `ward-place.ts`
 * exists to own. It reads the provider's live `units` (`useWardFlow()`) to pass into
 * `wardPlaceFor`, the same live collection every other unit-resolving surface uses — never the
 * frozen `ward-sites.ts` fixture, which a scenario can have renamed or altered.
 *
 * ⚠️ Renders nothing at all when the route has no place (`wardPlaceFor` returns `undefined` on 7
 * of the 10 approved prototypes, and every route without one) — never a placeholder like "—" or
 * "All wards". See `ward-place.ts`'s own warning against inventing a scope a screen does not have.
 *
 * ⚠️ Carries NO role switcher. The original plan's Decision 1 said "the header carries the role",
 * written without checking whether anything already did: `ClinicalRail`
 * (`ward-management-navigation.tsx:214`) already renders `WardRoleSwitcher`, in the rail, and has
 * for a long time. That clause is superseded by the fact that it was already true — a second
 * switcher here would not be a design, it would be the same control rendered twice on one screen.
 */
export function WardShellHeader() {
  const pathname = usePathname();
  const { units } = useWardFlowSelect("units");
  const place = wardPlaceFor(pathname, units);
  if (!place) return null;

  return (
    <div className={styles.header} data-testid="ward-shell-header">
      <span className={styles.place} data-testid="ward-shell-place">
        {place.name}
      </span>
    </div>
  );
}
