// Engine audit item 9 (LIVE-1, 1 Dec 2026): the "Not updating" cue needs two missed checks in a row,
// where a check is the cycle actually observed, so a slow but healthy link does not flicker.
// Synthetic data only.
import { describe, expect, it } from "vitest";

import { SHARED_REFRESH_MS } from "../src/components/ward-management/ward-operational-defaults";
import {
  MAX_OBSERVED_CYCLE_MS,
  observedCycleMs,
  staleAfterMsFor,
} from "../src/components/ward-management/ward-shared-stale-limit";

describe("stale limit", () => {
  it("keeps the old 6 s limit on a normal link", () => {
    expect(staleAfterMsFor(observedCycleMs(1_000, 1_000 + SHARED_REFRESH_MS + 300))).toBe(
      2 * (SHARED_REFRESH_MS + 300),
    );
    expect(staleAfterMsFor(SHARED_REFRESH_MS)).toBe(2 * SHARED_REFRESH_MS);
    expect(staleAfterMsFor(observedCycleMs(undefined, 5_000))).toBe(2 * SHARED_REFRESH_MS);
  });

  it("does not flicker on a slow but healthy link: the longest healthy gap stays inside the limit", () => {
    // A read that takes 4 s, then 3 s of waiting: reads land every 7 s. The age just before the
    // next one lands is one full cycle, which must be under the limit.
    const cycle = observedCycleMs(0, 7_000);
    expect(cycle).toBe(7_000);
    expect(cycle).toBeLessThan(staleAfterMsFor(cycle));
    // The old fixed limit would have fired on this link every cycle.
    expect(cycle).toBeGreaterThan(2 * SHARED_REFRESH_MS);
  });

  it("still shows after two missed checks in a row", () => {
    const cycle = observedCycleMs(0, 7_000);
    expect(staleAfterMsFor(cycle)).toBe(2 * cycle);
  });

  it("caps the cycle so one long outage cannot hide the next", () => {
    expect(observedCycleMs(0, 75_000)).toBe(MAX_OBSERVED_CYCLE_MS);
    expect(staleAfterMsFor(MAX_OBSERVED_CYCLE_MS)).toBe(2 * MAX_OBSERVED_CYCLE_MS);
  });
});
