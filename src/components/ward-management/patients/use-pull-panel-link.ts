"use client";

import { useEffect, useRef } from "react";
import type { Movement } from "@/components/ward-management/ward-model";
import { useOptionalRouter } from "@/components/ward-management/ward/ward-screen-helpers";

/**
 * D-670: Home's Pull the bed opens the patient page with `?pull=1`, which opens the pull panel once.
 * Nothing is pulled: every gate and confirm stays on the panel, and a desk that may not pull just
 * sees the page.
 */
export function usePullPanelLink(movement: Movement | undefined, pullAllowed: boolean, open: () => void): void {
  const movementId = movement?.id;
  const mayPull = pullAllowed && movement?.stage === "accepted_awaiting_bed";
  const router = useOptionalRouter();
  const handled = useRef(false);
  useEffect(() => {
    if (handled.current || movementId === undefined) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("pull") !== "1") return;
    handled.current = true;
    params.delete("pull");
    const rest = params.toString();
    router?.replace(`${window.location.pathname}${rest ? `?${rest}` : ""}${window.location.hash}`, { scroll: false });
    if (mayPull) queueMicrotask(open);
  }, [movementId, mayPull, open, router]);
}
