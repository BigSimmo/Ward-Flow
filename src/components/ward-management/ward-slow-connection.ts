// Item 60: a conservative "slow connection" signal for the existing offline banner. It counts only
// requests that took a long time, and only says "slow" after several in a row inside a short window,
// so one slow reply on a busy server never raises it. One quick reply clears it. It stores nothing
// (nothing is written to the device) and reads no request content: only how long each one took.
import { useSyncExternalStore } from "react";

/** A request that takes this long counts as slow. */
export const SLOW_REQUEST_MS = 6000;
/** A request this quick clears the signal at once. */
export const QUICK_REQUEST_MS = 2500;
/** How many slow requests in a row raise it. */
export const SLOW_REQUESTS_IN_A_ROW = 3;
/** Slow requests older than this no longer count, and the signal lapses on its own after it. */
export const SLOW_WINDOW_MS = 3 * 60_000;

let slowAt: number[] = [];
let slow = false;
const listeners = new Set<() => void>();
let lapseTimer: ReturnType<typeof setTimeout> | undefined;

/** Clears the signal when the last slow request ages out, so a quiet page does not stay "slow". */
function scheduleLapse(now: number): void {
  if (lapseTimer !== undefined) clearTimeout(lapseTimer);
  lapseTimer = undefined;
  if (!slow || slowAt.length === 0) return;
  const delay = Math.max(0, slowAt[slowAt.length - 1] + SLOW_WINDOW_MS - now) + 1;
  lapseTimer = setTimeout(() => {
    lapseTimer = undefined;
    slowAt = [];
    publish(false);
  }, delay);
}

function publish(next: boolean): void {
  if (next === slow) return;
  slow = next;
  for (const listener of listeners) listener();
}

/** Record how long one finished (or timed out) request took, at `now` (ms). */
export function recordRequestDuration(durationMs: number, now: number = Date.now()): void {
  if (!Number.isFinite(durationMs) || durationMs < 0) return;
  if (durationMs <= QUICK_REQUEST_MS) {
    slowAt = [];
    publish(false);
    scheduleLapse(now);
    return;
  }
  if (durationMs < SLOW_REQUEST_MS) return;
  slowAt = [...slowAt.filter((at) => now - at <= SLOW_WINDOW_MS), now];
  publish(slowAt.length >= SLOW_REQUESTS_IN_A_ROW);
  scheduleLapse(now);
}

/** Whether the connection is currently slow by that rule, at `now` (ms). Pure: it writes nothing. */
export function isConnectionSlow(now: number = Date.now()): boolean {
  return slow && slowAt.length > 0 && now - slowAt[slowAt.length - 1] <= SLOW_WINDOW_MS;
}

/** Test and sign-out reset. */
export function resetSlowConnection(): void {
  slowAt = [];
  publish(false);
  scheduleLapse(Date.now());
}

export function subscribeSlowConnection(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** True while the connection is slow. The server snapshot says not slow, so first paint matches. */
export function useSlowConnection(): boolean {
  return useSyncExternalStore(
    subscribeSlowConnection,
    () => isConnectionSlow(),
    () => false,
  );
}

/** A fetch that records how long each reply took, for the slow connection note. Nothing else changes. */
export function timedFetch(send: typeof fetch): typeof fetch {
  return async (...args) => {
    const startedAt = Date.now();
    try {
      return await send(...args);
    } finally {
      // A failed or timed-out request still took that long, so it counts (a timeout is slow).
      recordRequestDuration(Date.now() - startedAt);
    }
  };
}
