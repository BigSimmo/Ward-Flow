"use client";

import dynamic from "next/dynamic";
import { withLoadRetry } from "@/components/ward-management/load-retry";

import { preloadWhenIdle } from "../preload-when-idle";

/**
 * Phone budget (27 Dec 2026): building a downtime pack reads risks, legal forms and every ward asked,
 * so it stays off every page's first load and is fetched when the browser is idle. The first pack
 * already waited for that moment (F-11), so nothing is taken later than before.
 */
const loadLine = () => import("./ward-downtime-pack-line");

export const WardDowntimePackLine = dynamic(
  withLoadRetry(() => loadLine().then((m) => m.WardDowntimePackLine), "The downtime pack did not load"),
  {
    ssr: false,
    loading: () => null,
  },
);

preloadWhenIdle(loadLine);
