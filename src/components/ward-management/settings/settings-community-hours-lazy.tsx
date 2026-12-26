"use client";

import dynamic from "next/dynamic";
import { withLoadRetry } from "@/components/ward-management/load-retry";

/** The hours form draws inside a closed fold few visits open, so its code loads on its own. */
export const SettingsCommunityHours = dynamic(
  withLoadRetry(() => import("./settings-community-hours").then((m) => m.SettingsCommunityHours)),
  { ssr: false, loading: () => null },
);
