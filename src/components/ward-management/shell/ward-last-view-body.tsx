"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useWardFlowClock } from "@/components/ward-management/ward-flow-provider";
import { currentShiftStartInstant } from "@/components/ward-management/ward-board-time-features";
import { lastViewQuery, rememberLastView } from "./ward-last-view";
import { savableView } from "./ward-saved-views";
import styles from "./ward-last-view.module.css";

/** The filter-only part of an address, in the fixed order a saved view uses; "" when none. */
function filterQueryOf(pathname: string, search: string): { screen: boolean; query: string } {
  const view = savableView(pathname, search);
  if (!view) return { screen: false, query: "" };
  return { screen: true, query: view.href.split("?")[1] ?? "" };
}

/** Address parts the page already shows as its own tab or order; neither leaves anyone out. */
const NOT_A_FILTER = new Set(["tab", "order"]);

/** Whether a reopened address leaves anything out (R2-25-06: a tab alone is not a filter). */
function hidesSomething(query: string): boolean {
  return [...new URLSearchParams(query).keys()].some((key) => !NOT_A_FILTER.has(key));
}

/**
 * Item 17: on arriving at a main screen with nothing in its address, reopens its last view from this
 * shift; otherwise remembers the view as it changes. Shows a "Filtered" chip while a restored filter
 * is still on, with a way to show everything.
 */
export function WardLastViewBody() {
  const pathname = usePathname() ?? "";
  const params = useSearchParams();
  const router = useRouter();
  const shift = currentShiftStartInstant(useWardFlowClock(0));
  const search = params?.toString() ?? "";
  const previous = useRef<string | null>(null);
  const [restored, setRestored] = useState<{ pathname: string; query: string } | null>(null);

  useEffect(() => {
    const arrived = previous.current !== pathname;
    previous.current = pathname;
    const { screen, query } = filterQueryOf(pathname, search);
    if (!screen) return;
    // Only a bare arrival is restored: a link that names its own filter, or a record, is left alone.
    if (arrived && search === "") {
      const saved = lastViewQuery(pathname, shift);
      if (saved) {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- records that this arrival reopened a saved filter, so the chip can say so
        setRestored({ pathname, query: saved });
        router.replace(`${pathname}?${saved}`);
        return;
      }
    }
    rememberLastView(pathname, query, shift);
    setRestored((current) => (!arrived && current && current.pathname === pathname && query !== "" ? current : null));
  }, [pathname, search, shift, router]);

  const { screen, query } = filterQueryOf(pathname, search);
  if (!restored || !screen || restored.pathname !== pathname || !hidesSomething(query)) return null;
  return (
    <div className={styles.note} role="status" data-testid="ward-last-view-chip" data-print-hide>
      <span className={styles.chip}>Filtered</span>
      <span className={styles.text}>This page reopened as you left it earlier this shift.</span>
      <button
        type="button"
        className={styles.clear}
        onClick={() => {
          rememberLastView(pathname, "", shift);
          setRestored(null);
          router.replace(pathname);
        }}
      >
        Show everything
      </button>
    </div>
  );
}
