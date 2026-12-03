"use client";

import dynamic from "next/dynamic";
import { withLoadRetry } from "@/components/ward-management/load-retry";

import { preloadWhenIdle } from "../preload-when-idle";

/** Phone budget: the sign-in prompt renders nothing itself, so it loads when the browser is idle. */
const loadPrompt = () => import("./ward-phone-alerts-prompt");

export const WardPhoneAlertsPrompt = dynamic(
  withLoadRetry(() => loadPrompt().then((m) => m.WardPhoneAlertsPrompt)),
  { ssr: false, loading: () => null },
);

preloadWhenIdle(loadPrompt);
