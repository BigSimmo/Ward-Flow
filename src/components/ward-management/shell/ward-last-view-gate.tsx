"use client";

import dynamic from "next/dynamic";
import { withLoadRetry } from "@/components/ward-management/load-retry";

/**
 * Item 17 (18 Dec 2026): the layout carries only this gate (phone size limits); the code that
 * restores a page's last view, and its "Filtered" chip, loads after the page does.
 */
const Body = dynamic(
  withLoadRetry(() => import("./ward-last-view-body").then((m) => m.WardLastViewBody)),
  { ssr: false },
);

export function WardLastView() {
  return <Body />;
}
