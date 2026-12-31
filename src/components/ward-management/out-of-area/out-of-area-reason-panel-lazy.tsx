"use client";

import dynamic from "next/dynamic";
import { withLoadRetry } from "@/components/ward-management/load-retry";

import { preloadWhenIdle } from "../preload-when-idle";

/** Phone budget: drawn only inside an opened return plan, as the home service steps are. */
const loadOutOfAreaReasonPanel = () => import("./out-of-area-reason-panel");

export const OutOfAreaReasonPanel = dynamic(
  withLoadRetry(() => loadOutOfAreaReasonPanel().then((m) => m.OutOfAreaReasonPanel)),
  { loading: () => null },
);

preloadWhenIdle(loadOutOfAreaReasonPanel);
