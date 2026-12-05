"use client";

import { useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";

import { useCanOpenHref } from "@/components/ward-management/shell/ward-access";

const CAPACITY_HREF = "/bedchart/capacity";

/**
 * C-02 (5 Dec 2026, D-375): the old All wards address hands over to Capacity. The desk's access is
 * known only in the browser, so this replaces the address (Back skips the old page) only when the desk
 * may open Capacity; a desk gated off Capacity keeps the old page. Nothing is drawn while it hands
 * over, so the old page never flashes (review fix, 5 Dec 2026).
 */
export function RedirectToCapacity({ children }: { children: ReactNode }) {
  const router = useRouter();
  const canOpen = useCanOpenHref();
  const go = canOpen(CAPACITY_HREF);
  useEffect(() => {
    if (go) router.replace(CAPACITY_HREF);
  }, [go, router]);
  return go ? null : <>{children}</>;
}
