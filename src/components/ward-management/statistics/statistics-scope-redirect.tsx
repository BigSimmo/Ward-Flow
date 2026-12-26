"use client";

import { useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";

import { HeldDeskLoading } from "@/app/bedchart/loading-status";
import { useEffectiveWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { statisticsHeldToOwnPlace } from "@/components/ward-management/ward-role-access";
import { statisticsScopeHref, type StatisticsScope } from "./statistics-scope";

/**
 * G-01 (5 Dec 2026, D-375): an old per-place Statistics address opens the one Statistics page at
 * that scope. A desk held to its own place (ward, ED, team) keeps the old address, because its access
 * rule reads the address path (D-80), which the scope query does not yet carry (see NOTES.md).
 * The site bed manager's rule does not read the place, so it follows the redirect like the coordinator.
 */
export function StatisticsScopeRedirect({
  scope,
  browse,
  children,
}: {
  scope: StatisticsScope | null;
  browse?: string;
  children?: ReactNode;
}) {
  const router = useRouter();
  const access = useEffectiveWardAccess();
  const held = statisticsHeldToOwnPlace(access);
  const href = statisticsScopeHref(scope, browse);
  useEffect(() => {
    if (!held) router.replace(href);
  }, [held, href, router]);
  // DA-122: the loading picture stays up until the one Statistics page opens, never an empty page.
  return held ? <>{children}</> : <HeldDeskLoading label="Opening Statistics" />;
}
