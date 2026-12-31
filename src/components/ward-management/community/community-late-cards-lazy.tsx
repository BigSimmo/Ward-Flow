"use client";

import dynamic from "next/dynamic";
import { withLoadRetry } from "@/components/ward-management/load-retry";

/** Loaded after the page, so the community screen keeps its phone script budget. */
export const CommunityLateCards = dynamic(
  withLoadRetry(() => import("./community-late-cards").then((m) => m.CommunityLateCards)),
  { loading: () => null },
);
