"use client";

import { useOptionalWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import type { Instant } from "@/components/ward-management/ward-clock";
import { lastDowntimeSyncAt } from "@/components/ward-management/reports/downtime-pack-store";

/**
 * N-36: the board time this page's information was last received, for an "Updated" or "as at" line.
 * It is the time the offline notice names (`lastDowntimeSyncAt`), so the two lines agree. A reading
 * under two minutes old is current, and before any reading (or on a held page) `now` stands.
 */
export function useLastReceivedAt(now: Instant): Instant {
  const worldGeneration = useOptionalWardFlowSelect("worldGeneration")?.worldGeneration;
  const last = lastDowntimeSyncAt(worldGeneration ?? null, now);
  return last !== null && now - last > 1 ? last : now;
}
