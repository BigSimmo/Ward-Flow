import { vi } from "vitest";

let latest = 0;

/**
 * MR-01: one-tap row buttons ignore a second press within 600 ms (`row-tap-guard.ts`). A scripted test
 * presses faster than a person, so it moves the clock on between two deliberate presses. The clock only
 * goes forward, across the file's tests too, and no timer runs. Call it after `vi.useFakeTimers()`.
 */
export function afterRowTapGuard(ms = 700): void {
  latest = Math.max(latest, Date.now()) + ms;
  vi.setSystemTime(latest);
}
