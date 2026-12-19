"use client";

import dynamic from "next/dynamic";
import { withLoadRetry } from "@/components/ward-management/load-retry";

import { preloadWhenIdle } from "../preload-when-idle";

/**
 * Item 104 (19 Dec 2026): the phone Filter sheet for the bed map stays out of the Capacity page's
 * first load, which is at its hard script ceiling. Only a phone shows it, and it is fetched when the
 * browser is idle, so it is normally there before anyone reaches for it.
 */
const loadFold = () => import("@/components/wf/phone");

export const CapacityMapFilterFold = dynamic(
  withLoadRetry(() => loadFold().then((m) => m.PhoneFilterFold)),
  {
    loading: () => null,
  },
);

preloadWhenIdle(loadFold);
