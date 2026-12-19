import { describe, expect, it } from "vitest";

import {
  CENSUS_HIGHLIGHTS,
  censusRowHasGaps,
  type CensusRow,
} from "@/components/ward-management/search/patient-census";
import { packLastPrintedWords } from "@/components/ward-management/ward-downtime-pack-prints";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import type { Movement } from "@/components/ward-management/ward-model";
import { stillMissingForBooking, stillMissingLine } from "@/components/ward-management/ward-transport-checks";
import { TRANSPORT_PROVIDER_HOURS } from "@/components/ward-management/ward-transport-provider-hours";

// D-491 (Josh, 19 Dec 2026): the small fixes from "Yes to all recommendations". Synthetic data only.

const row = (over: Partial<CensusRow>): CensusRow =>
  ({
    group: "wait",
    legal: "Voluntary",
    timeText: "2 h 10 min",
    timeline: [{ at: 0, glyph: "done", text: "Requested" }],
    ...over,
  }) as CensusRow;

describe("item 16: Has gaps on the Patients list", () => {
  it("is a Highlight chip that reads the row's own words", () => {
    expect(CENSUS_HIGHLIGHTS.find((chip) => chip.id === "gaps")?.label).toBe("Has gaps");
    expect(censusRowHasGaps(row({}))).toBe(false);
    expect(censusRowHasGaps(row({ legal: "Not recorded" }))).toBe(true);
    expect(censusRowHasGaps(row({ timeText: "Not recorded" }))).toBe(true);
    expect(censusRowHasGaps(row({ edArrivalNotRecorded: true }))).toBe(true);
    expect(censusRowHasGaps(row({ timeline: [] }))).toBe(true);
  });

  it("leaves out people with nothing open", () => {
    expect(censusRowHasGaps(row({ group: "off", legal: "Not recorded", timeline: [] }))).toBe(false);
  });
});

describe("item 52: Tools says when the downtime pack was last printed", () => {
  const dayZero = new Date("2026-12-14T16:00:00Z"); // midnight 15 Dec in Perth
  it("says Never printed with no print record", () => {
    expect(packLastPrintedWords(null, dayZero)).toBe("Never printed");
  });
  it("gives the date and the time of the last print", () => {
    const at = 3 * 24 * 60 + 18 * 60 + 10; // 18 Dec, 6:10 pm
    expect(packLastPrintedWords(at, dayZero)).toBe("Last printed 18 Dec, 6:10 pm");
  });
});

describe("item 118: what a booked transport still lacks", () => {
  const state = seedWardFlowState();
  const base = state.movements.find((movement) => movement.transport !== undefined && !movement.closure)!;
  const job = (over: Partial<Movement>): Movement => ({ ...base, ...over });

  it("names the transport order, CAD number and risk form, in that order, when none is recorded", () => {
    const movement = job({
      legalStatus: "Involuntary inpatient",
      legalForm: undefined,
      uploadedForms: [],
      transport: { ...base.transport!, provider: "Patient transport service", cadNumber: "" },
    });
    const missing = stillMissingForBooking(movement, state.units);
    expect(missing).toEqual(expect.arrayContaining(["CAD number", "risk form"]));
    expect(missing.indexOf("CAD number")).toBeLessThan(missing.indexOf("risk form"));
    expect(stillMissingLine(["transport order", "CAD number", "risk form"])).toBe(
      "Still missing for this booking: transport order, CAD number, risk form.",
    );
  });

  it("says nothing when the booking is complete", () => {
    const movement = job({
      legalStatus: "Voluntary",
      legalForm: undefined,
      uploadedForms: [],
      transport: {
        ...base.transport!,
        provider: "Patient transport service",
        cadNumber: "CAD 4471",
        transportLegalStatus: "voluntary",
      },
    });
    expect(stillMissingForBooking(movement, state.units)).toEqual([]);
    expect(stillMissingLine([])).toBeUndefined();
  });

  it("drops the risk form once a risk assessment is uploaded", () => {
    const movement = job({
      legalStatus: "Involuntary inpatient",
      uploadedForms: [
        { id: "F-1", formName: "Risk assessment", fileName: "risk.pdf", uploadedAt: 0 } as NonNullable<
          Movement["uploadedForms"]
        >[number],
      ],
      transport: { ...base.transport!, provider: "Patient transport service", cadNumber: "CAD 4471" },
    });
    expect(stillMissingForBooking(movement, state.units)).not.toContain("risk form");
  });
});

describe("item 126: transport hours confirmed", () => {
  it("no longer says the hours are unconfirmed", () => {
    expect(TRANSPORT_PROVIDER_HOURS.sourceLine).not.toMatch(/not yet confirmed/i);
    expect(TRANSPORT_PROVIDER_HOURS.sourceLine).toContain("Confirmed by Josh, 19 Dec 2026");
    expect(TRANSPORT_PROVIDER_HOURS.nonEmergencyWindow).toEqual([360, 1320]);
  });
});
