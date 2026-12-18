"use client";

import dynamic from "next/dynamic";
import { withLoadRetry } from "@/components/ward-management/load-retry";

/**
 * Items 17 and 15 (18 Dec 2026): the layout carries only these gates (phone size limits). The code
 * that restores a page's last view, and its "Filtered" chip, and the code that watches for a ward
 * declining, load after the page does, through one shared loader.
 */
const Late = dynamic(
  withLoadRetry(() => import("./ward-late-watchers").then((m) => m.WardLateWatchers)),
  { ssr: false },
);

export function WardLastView() {
  "use no memo";
  return <Late which="lastView" />;
}

/** Mounted by the patient peek host, so it stays behind the access gate. */
export function WardDeclineWatcher() {
  "use no memo";
  return <Late which="decline" />;
}
