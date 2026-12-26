"use client";

import { useEffect, useSyncExternalStore } from "react";

/** The slot the bar draws beside the service badge. */
export const WARD_BAR_PAGE_TOOLS_ID = "ward-bar-page-tools";

/**
 * A page's own name for the bar while one of its views is open (page tops, 10 Nov 2026: Legal
 * forms' Seclusion tab names the bar "Seclusion"). The name carries the path it was set on, so a
 * name left behind never shows on another page. Wording only: nothing else in the bar changes.
 */
type PageTitle = { pathname: string; title: string };
let pageTitle: PageTitle | undefined;
const titleListeners = new Set<() => void>();
const setPageTitle = (next: PageTitle | undefined) => {
  pageTitle = next;
  titleListeners.forEach((listener) => listener());
};
const subscribeTitle = (listener: () => void) => {
  titleListeners.add(listener);
  return () => titleListeners.delete(listener);
};
const readTitle = () => pageTitle;
const noTitleOnServer = () => undefined;

/** Page side: name the bar `title` while mounted on `pathname`; `undefined` keeps the route's name. */
export function useWardBarPageTitle(pathname: string, title: string | undefined) {
  useEffect(() => {
    if (title === undefined) {
      // A name handed over for this path (`presetWardBarPageTitle`) does not outlive its view.
      if (pageTitle?.pathname === pathname) setPageTitle(undefined);
      return;
    }
    const own = { pathname, title };
    setPageTitle(own);
    return () => {
      if (pageTitle === own) setPageTitle(undefined);
    };
  }, [pathname, title]);
}

/**
 * A route that hands over to `pathname` names its bar ahead of the page (phone load audit, 10 Nov
 * 2026: the old Seclusion address flipped the bar Seclusion, Legal forms, Seclusion). Not cleared
 * on unmount: the page takes the name over, or drops it, when it mounts.
 */
export function presetWardBarPageTitle(pathname: string, title: string) {
  setPageTitle({ pathname, title });
}

/** Bar side: the page's own name for `pathname`, if the page set one. */
export function useWardBarPageTitleFor(pathname: string): string | undefined {
  const current = useSyncExternalStore(subscribeTitle, readTitle, noTitleOnServer);
  return current?.pathname === pathname ? current.title : undefined;
}
