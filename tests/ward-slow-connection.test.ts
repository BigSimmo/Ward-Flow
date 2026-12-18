/** @vitest-environment node */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  isConnectionSlow,
  QUICK_REQUEST_MS,
  recordRequestDuration,
  resetSlowConnection,
  SLOW_REQUEST_MS,
  SLOW_REQUESTS_IN_A_ROW,
  SLOW_WINDOW_MS,
  subscribeSlowConnection,
  timedFetch,
} from "@/components/ward-management/ward-slow-connection";

describe("item 60: the slow connection signal is conservative", () => {
  beforeEach(() => resetSlowConnection());
  afterEach(() => resetSlowConnection());

  it("does not raise on one or two slow requests", () => {
    recordRequestDuration(SLOW_REQUEST_MS + 1000, 1000);
    recordRequestDuration(SLOW_REQUEST_MS + 1000, 2000);
    expect(isConnectionSlow(3000)).toBe(false);
  });

  it("raises after several slow requests in a row", () => {
    for (let i = 0; i < SLOW_REQUESTS_IN_A_ROW; i += 1) recordRequestDuration(SLOW_REQUEST_MS, 1000 + i);
    expect(isConnectionSlow(2000)).toBe(true);
  });

  it("a middling request neither counts nor clears; a quick one clears at once", () => {
    for (let i = 0; i < SLOW_REQUESTS_IN_A_ROW; i += 1) recordRequestDuration(SLOW_REQUEST_MS, 1000 + i);
    recordRequestDuration(QUICK_REQUEST_MS + 500, 2000);
    expect(isConnectionSlow(2001)).toBe(true);
    recordRequestDuration(QUICK_REQUEST_MS, 2002);
    expect(isConnectionSlow(2003)).toBe(false);
  });

  it("old slow requests stop counting, and the signal lapses by itself", () => {
    recordRequestDuration(SLOW_REQUEST_MS, 0);
    recordRequestDuration(SLOW_REQUEST_MS, 1);
    recordRequestDuration(SLOW_REQUEST_MS, SLOW_WINDOW_MS + 10);
    expect(isConnectionSlow(SLOW_WINDOW_MS + 11)).toBe(false);
    for (let i = 0; i < SLOW_REQUESTS_IN_A_ROW; i += 1) recordRequestDuration(SLOW_REQUEST_MS, 1000 + i);
    expect(isConnectionSlow(1010)).toBe(true);
    expect(isConnectionSlow(1010 + SLOW_WINDOW_MS + 1)).toBe(false);
  });

  it("ignores nonsense durations", () => {
    recordRequestDuration(Number.NaN, 1);
    recordRequestDuration(-5, 1);
    expect(isConnectionSlow(2)).toBe(false);
  });

  it("reading is pure: an expired signal is only cleared by its timer, which tells listeners", () => {
    vi.useFakeTimers();
    try {
      const heard = vi.fn();
      const stop = subscribeSlowConnection(heard);
      const now = Date.now();
      for (let i = 0; i < SLOW_REQUESTS_IN_A_ROW; i += 1) recordRequestDuration(SLOW_REQUEST_MS, now);
      expect(heard).toHaveBeenCalledTimes(1);
      expect(isConnectionSlow(now + SLOW_WINDOW_MS + 5)).toBe(false);
      expect(heard).toHaveBeenCalledTimes(1);
      vi.advanceTimersByTime(SLOW_WINDOW_MS + 5);
      expect(heard).toHaveBeenCalledTimes(2);
      stop();
    } finally {
      vi.useRealTimers();
    }
  });

  it("timedFetch records a failed request, and a slow failure counts as slow", async () => {
    vi.useFakeTimers();
    try {
      const failing = (async () => {
        await new Promise((resolve) => setTimeout(resolve, SLOW_REQUEST_MS));
        throw new Error("timeout");
      }) as unknown as typeof fetch;
      for (let i = 0; i < SLOW_REQUESTS_IN_A_ROW; i += 1) {
        const call = timedFetch(failing)("/x").catch(() => undefined);
        await vi.advanceTimersByTimeAsync(SLOW_REQUEST_MS);
        await call;
      }
      expect(isConnectionSlow()).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });
});
