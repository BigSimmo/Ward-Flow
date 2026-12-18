/** @vitest-environment node */
import { describe, expect, it } from "vitest";

import { bedCountMarker, oldestBedCountMarker } from "@/components/ward-management/ward-bed-count-marker";

describe("item 2: one age marker for a ready-bed count", () => {
  it("says how old the count is, in the one set of words", () => {
    expect(bedCountMarker(1000 - 12, 1000)).toBe("Confirmed 12 min ago");
    expect(bedCountMarker(1000 - 119, 1000)).toBe("Confirmed 119 min ago");
    expect(bedCountMarker(1000 - 180, 1000)).toBe("Confirmed 3 h ago");
    expect(bedCountMarker(1000 - 3 * 1440, 1000)).toBe("Confirmed 3 days ago");
  });

  it("reads just now for a fresh or future stamp", () => {
    expect(bedCountMarker(1000, 1000)).toBe("Confirmed just now");
    expect(bedCountMarker(1010, 1000)).toBe("Confirmed just now");
  });

  it("names the oldest count for a total over several wards, and nothing for none", () => {
    expect(oldestBedCountMarker([], 1000)).toBeUndefined();
    expect(oldestBedCountMarker([990], 1000)).toBe("Confirmed 10 min ago");
    expect(oldestBedCountMarker([990, 900, 995], 1000)).toBe("Oldest count: confirmed 100 min ago");
    // A ward with no stamp makes the total not confirmed, instead of being skipped.
    expect(oldestBedCountMarker([990, 900], 1000, 1)).toBe("Not confirmed");
    expect(oldestBedCountMarker([], 1000, 2)).toBe("Not confirmed");
  });
});
