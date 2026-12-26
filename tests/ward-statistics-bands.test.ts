import { describe, expect, it } from "vitest";

import { arrivalBandsFor } from "@/components/ward-management/statistics/statistics-bands";

describe("pull to arrival bands follow the hold time set in Settings", () => {
  it.each([
    [240, ["<2h", "2–4h", "4–8h", "8h+"]],
    [120, ["<1h", "1–2h", "2–4h", "4h+"]],
    [180, ["<1.5h", "1.5–3h", "3–6h", "6h+"]],
    [45, ["<22.5m", "22.5–45m", "45–90m", "90m+"]],
  ])("labels a %i minute hold with its true edges", (hold, labels) => {
    expect(arrivalBandsFor(hold).map((band) => band.label)).toEqual(labels);
  });
});
