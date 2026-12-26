"use client";

import dynamic from "next/dynamic";

import { withLoadRetry } from "@/components/ward-management/load-retry";

// The facts read the seeded referral letters, which a ward page's phone size limit has no room for
// in its first load (clinical sitting 26 Dec 2026, Q4).
export const MovementAcceptFactsLazy = dynamic(
  withLoadRetry(() => import("./movement-accept-facts").then((m) => m.MovementAcceptFacts)),
);
