"use client";

import dynamic from "next/dynamic";
import { withLoadRetry } from "@/components/ward-management/load-retry";

import { preloadWhenIdle } from "./preload-when-idle";

/** Phone budget: the guard renders nothing itself, so it loads when the browser is idle. */
const loadGuard = () => import("./page-form-leave-guard");

export const PageFormLeaveGuard = dynamic(
  withLoadRetry(() => loadGuard().then((m) => m.PageFormLeaveGuard)),
  { ssr: false, loading: () => null },
);

preloadWhenIdle(loadGuard);
