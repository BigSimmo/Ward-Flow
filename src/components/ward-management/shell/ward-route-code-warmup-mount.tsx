"use client";

import { WF_PHONE_QUERY } from "@/components/wf";
import { startRouteCodeWarmup } from "./ward-route-code-warmup";

// Runs once, when the shell's code first runs in the browser: the earliest point the address is known,
// before the first render, so the page's lazy parts are asked for in one wave (see the module above).
if (typeof window !== "undefined") {
  const phone = typeof window.matchMedia === "function" && window.matchMedia(WF_PHONE_QUERY).matches;
  startRouteCodeWarmup(
    window.location.pathname,
    phone,
    (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection,
  );
}

/** Draws nothing. Mounting it in the layout is what pulls the module above into the first load. */
export function WardRouteCodeWarmup() {
  return null;
}
