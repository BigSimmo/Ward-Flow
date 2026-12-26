import { describe, expect, it } from "vitest";
import {
  seedWardFlowState,
  wardFlowReducer,
  type WardFlowState,
} from "../src/components/ward-management/ward-flow-reducer";
import { NOW_ANCHOR } from "../src/components/ward-management/ward-sites";
import { formatUmrn, UMRN_TO_ALLOCATE } from "../src/components/ward-management/ward-patients";

/*
 * FLOW-17 (D-441 item 5, Josh, 14 Dec 2026, mock-up first): a person may be added with the UMRN
 * "to allocate later", shows the gap, and gets it later from their record. Synthetic names only.
 */

const NOW = NOW_ANCHOR;

function addLater(state: WardFlowState, givenName = "Ari") {
  return wardFlowReducer(state, {
    type: "ADD_PATIENT",
    role: "coordinator",
    now: NOW,
    umrn: "",
    umrnToAllocate: true,
    givenName,
    familyName: "Example",
    dateOfBirth: "1990-01-01",
  });
}

describe("FLOW-17: UMRN to allocate later", () => {
  it("adds a person with a blank UMRN only when that is the stated choice", () => {
    const seed = seedWardFlowState();
    const next = addLater(seed);
    expect(next.rejections).toEqual(seed.rejections);
    expect(next.patients.at(-1)).toMatchObject({ umrn: "", givenName: "Ari", familyName: "Example" });
    const blank = wardFlowReducer(seed, {
      type: "ADD_PATIENT",
      role: "coordinator",
      now: NOW,
      umrn: "",
      givenName: "Ari",
      familyName: "Example",
      dateOfBirth: "1990-01-01",
    });
    expect(blank.rejections.at(-1)?.reason).toBe("ADD_PATIENT needs a UMRN");
    const both = wardFlowReducer(seed, {
      type: "ADD_PATIENT",
      role: "coordinator",
      now: NOW,
      umrn: "UM900777",
      umrnToAllocate: true,
      givenName: "Ari",
      familyName: "Example",
      dateOfBirth: "1990-01-01",
    });
    expect(both.rejections.at(-1)?.reason).toContain("UMRN to allocate later");
  });

  it("never matches two people by their empty UMRNs", () => {
    const seed = seedWardFlowState();
    const two = addLater(addLater(seed, "Ari"), "Bo");
    expect(two.rejections).toEqual(seed.rejections);
    expect(two.patients.filter((patient) => patient.umrn === "")).toHaveLength(2);
  });

  it("fills the UMRN once, refuses one already on file, and never changes a recorded one", () => {
    const added = addLater(seedWardFlowState());
    const person = added.patients.at(-1)!;
    const taken = added.patients.find((patient) => patient.umrn !== "")!.umrn;
    const fill = (state: WardFlowState, umrn: string) =>
      wardFlowReducer(state, {
        type: "RECORD_PATIENT_UMRN",
        role: "coordinator",
        now: NOW + 5,
        patientId: person.id,
        umrn,
      });
    expect(fill(added, taken).rejections.at(-1)?.reason).toBe("This UMRN is already on file.");
    for (const word of ["UMRN not recorded", "to allocate", "UMRN to allocate", "TBC", "---"]) {
      expect(fill(added, word).rejections.at(-1)?.reason).toBe("Type the real UMRN, not a placeholder.");
    }
    const filled = fill(added, " UM900888 ");
    expect(filled.rejections).toEqual(added.rejections);
    expect(filled.patients.find((patient) => patient.id === person.id)?.umrn).toBe("UM900888");
    expect(fill(filled, "UM900999").rejections.at(-1)?.reason).toBe("This person already has a UMRN");
  });

  it("refuses a placeholder word as a new person's UMRN (REG-45, D-771)", () => {
    const seed = seedWardFlowState();
    const add = (umrn: string) =>
      wardFlowReducer(seed, {
        type: "ADD_PATIENT",
        role: "coordinator",
        now: NOW,
        umrn,
        givenName: "Ari",
        familyName: "Example",
        dateOfBirth: "1990-01-01",
      });
    for (const word of ["TBC", "unknown", "UNKNOWN", "pending", "N/A", "???"]) {
      const next = add(word);
      expect(next.rejections.at(-1)?.reason, word).toBe("Type the real UMRN, not a placeholder.");
      expect(next.patients, word).toHaveLength(seed.patients.length);
    }
    // An unusual number is still a number: no format is enforced.
    expect(add("X-12").patients).toHaveLength(seed.patients.length + 1);
  });

  it("reads as UMRN to allocate where a UMRN shows", () => {
    expect(UMRN_TO_ALLOCATE).toBe("UMRN to allocate");
    expect(formatUmrn("")).toBe(UMRN_TO_ALLOCATE);
  });
});
