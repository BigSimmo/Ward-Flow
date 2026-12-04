import { SHARED_REFRESH_MS } from "@/components/ward-management/ward-operational-defaults";

/**
 * Engine audit item 9 (LIVE-1, 1 Dec 2026): the "Not updating" cue used to come on 2 x 3 s after the
 * last good read. The next read starts 3 s after the previous one FINISHES, so on a slow but healthy
 * link (a read that takes 4 s) every cycle was longer than the limit and the cue flickered on and off.
 *
 * One check is one observed cycle: the time between the last two good reads. The cue now comes on
 * only after two such checks in a row have been missed, and never sooner than the old 6 s. The cycle
 * is capped so that one long outage followed by a good read cannot hide the next real one for long.
 */
export const STALE_MISSED_CHECKS = 2;
export const MAX_OBSERVED_CYCLE_MS = 5 * SHARED_REFRESH_MS;

export function observedCycleMs(previousReceivedAt: number | undefined, receivedAt: number): number {
  if (previousReceivedAt === undefined || receivedAt <= previousReceivedAt) return SHARED_REFRESH_MS;
  return Math.min(Math.max(receivedAt - previousReceivedAt, SHARED_REFRESH_MS), MAX_OBSERVED_CYCLE_MS);
}

/** How old the last good read may be before it counts as two missed checks. */
export function staleAfterMsFor(cycleMs: number): number {
  return STALE_MISSED_CHECKS * Math.max(cycleMs, SHARED_REFRESH_MS);
}
