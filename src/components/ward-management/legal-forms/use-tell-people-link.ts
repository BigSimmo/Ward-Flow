"use client";

import { useEffect } from "react";

const TELL_PEOPLE_ID = "tell-people";

/**
 * REG-186: an alert's link to `/bedchart/legal-forms#tell-people` opens the sheet that holds the
 * "Tell people" card and brings the card into view. The router changes a fragment on this same page
 * without a `hashchange`, so a click on such a link opens it too, a second time as well as the first.
 */
export function useTellPeopleLink(open: () => void) {
  useEffect(() => {
    let frame = 0;
    const show = () => {
      open();
      // The card is drawn once the sheet has opened.
      frame = window.requestAnimationFrame(() => {
        frame = window.requestAnimationFrame(() =>
          document.getElementById(TELL_PEOPLE_ID)?.scrollIntoView?.({ block: "start" }),
        );
      });
    };
    const fromAddress = () => {
      if (window.location.hash === `#${TELL_PEOPLE_ID}`) show();
    };
    const fromClick = (event: MouseEvent) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest(`a[href$="#${TELL_PEOPLE_ID}"]`) : null;
      if (link) show();
    };
    fromAddress();
    window.addEventListener("hashchange", fromAddress);
    document.addEventListener("click", fromClick);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("hashchange", fromAddress);
      document.removeEventListener("click", fromClick);
    };
  }, [open]);
}
