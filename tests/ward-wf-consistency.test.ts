import { describe, expect, it } from "vitest";
import { durationSampleText } from "@/components/ward-management/reports/pilot-measures-section";
import { PLACE_NOT_RECORDED, placeDisplayName } from "@/components/ward-management/ward-place-names";
import { allUnits } from "@/components/ward-management/ward-sites";
import { patientAgeText } from "@/components/ward-management/ward-patients";

import { minutesInEd, minutesSinceReferral } from "@/components/ward-management/ward-shared-figures";

/** WF-02 (live test, 5 Nov 2026). Synthetic values only. */
describe("wait clocks (WF-02)", () => {
  it("counts since referral from referredAt and never falls back to openedAt", () => {
    expect(minutesSinceReferral({ referredAt: 100 }, 160)).toBe(60);
    expect(minutesSinceReferral({ referredAt: undefined }, 160)).toBeUndefined();
  });

  it("counts time in ED from openedAt, never negative", () => {
    expect(minutesInEd({ openedAt: 10 }, 70)).toBe(60);
    expect(minutesInEd({ openedAt: 90 }, 70)).toBe(0);
  });
});

describe("durationSampleText (WF-17)", () => {
  const withheld = { kind: "withheld" } as const;
  it("never splices 'not shown' into the sentence", () => {
    for (const text of [
      durationSampleText(withheld, withheld, "finished"),
      durationSampleText(withheld, 12, "finished"),
      durationSampleText(12, withheld, "finished"),
    ]) {
      expect(text).not.toMatch(/not shown/);
      expect(text).toMatch(/held back/);
    }
  });
  it("keeps exact counts as before", () => {
    expect(durationSampleText(7, 9, "finished")).toBe("from 7 of 9 finished");
    expect(durationSampleText(1, 1, "arrivals")).toBe("from 1 of 1 arrival");
    expect(durationSampleText(1, 1, "arrivals by transport")).toBe("from 1 of 1 arrival by transport");
  });
});

describe("patientAgeText (WF-03)", () => {
  const dayZero = new Date("2026-11-05T00:00:00+08:00");
  it("shows whole years beside the UMRN", () => {
    expect(patientAgeText({ dateOfBirth: "1984-01-01" }, dayZero, 0)).toBe(" · 42y");
  });
  it("is empty when unknown", () => {
    expect(patientAgeText(undefined, dayZero, 0)).toBe("");
    expect(patientAgeText({ dateOfBirth: "1984-01-01" }, undefined, 0)).toBe("");
  });
});

describe("placeDisplayName (WF-26/27)", () => {
  it("never prints an internal id", () => {
    expect(placeDisplayName("no-such-ward-slug")).toBe(PLACE_NOT_RECORDED);
    expect(placeDisplayName(undefined)).toBe(PLACE_NOT_RECORDED);
  });
  it("prefers the caller's units, then the network catalogue", () => {
    expect(placeDisplayName("x", [{ id: "x", name: "Ward X" }])).toBe("Ward X");
    const first = allUnits()[0];
    expect(placeDisplayName(first.id)).toBe(first.name);
  });
});

describe("Waiting wait figure (WF-02)", () => {
  it("keeps since-referral as the main figure beside time in ED", () => {
    const since = minutesSinceReferral({ referredAt: 100 }, 160);
    const inEd = minutesInEd({ openedAt: 0 }, 160);
    expect(since).toBe(60);
    expect(inEd).toBe(160);
    // Row copy: "1h since referral · 2 h 40 min in ED"
    expect(`${since} since referral · ${inEd} in ED`).toBe("60 since referral · 160 in ED");
  });
});
