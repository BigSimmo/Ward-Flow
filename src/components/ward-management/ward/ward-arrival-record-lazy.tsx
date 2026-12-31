"use client";

import dynamic from "next/dynamic";

import { withLoadRetry } from "@/components/ward-management/load-retry";

// Loaded after the row: the facts read the seeded referral letters, which the ward page's phone size
// limit has no room for in its first load (clinical sitting 26 Dec 2026, Q4).
export const WardArrivalRecordLazy = dynamic(
  withLoadRetry(() => import("./ward-arrival-record").then((m) => m.WardArrivalRecord)),
);
