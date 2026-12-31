import { describe, expect, it } from "vitest";

import { DELAYED_DISCHARGE_REASONS, DISCHARGE_BARRIERS } from "@/components/ward-management/ward-admissions";
import { stayStatus } from "@/components/ward-management/ward/ward-bed-dossier-bits";
import { BED_RELEASE_BLOCKERS } from "@/components/ward-management/ward-change-reasons";
import {
  WHY_NOT_LEAVING,
  WHY_NOT_LEAVING_KEPT_WORD,
  WHY_NOT_LEAVING_NOT_OFFERED,
  WHY_NOT_LEAVING_SOURCE_WORDS,
  whyNotLeavingAnswer,
  whyNotLeavingChoice,
  whyNotLeavingChoicesFor,
  whyNotLeavingDelayReason,
  whyNotLeavingShown,
  whyNotLeavingWrites,
} from "@/components/ward-management/ward-why-not-leaving";

const both = { barrier: true, blocker: true };

describe("one why-not-leaving list (A2 / CP 23a, Josh 5 Dec 2026)", () => {
  it("invents no words: every offered word is already on an approved list", () => {
    for (const { word } of WHY_NOT_LEAVING) expect(WHY_NOT_LEAVING_SOURCE_WORDS).toContain(word);
  });

  it("places every word of the four lists: kept, folded into a kept word, or named as not offered", () => {
    const offered = new Set(WHY_NOT_LEAVING.map((choice) => choice.word));
    for (const word of WHY_NOT_LEAVING_SOURCE_WORDS) {
      const kept = WHY_NOT_LEAVING_KEPT_WORD[word];
      if (kept !== undefined) expect(offered.has(kept)).toBe(true);
      else expect(WHY_NOT_LEAVING_NOT_OFFERED[word]).toBeDefined();
    }
  });

  it("writes only values each field already accepts, and keeps every long-stay and occupied hold-up word", () => {
    for (const choice of WHY_NOT_LEAVING) {
      if (choice.barrier) expect(DISCHARGE_BARRIERS).toContain(choice.barrier);
      if (choice.blocker) expect(BED_RELEASE_BLOCKERS).toContain(choice.blocker);
    }
    const barriers = WHY_NOT_LEAVING.map((choice) => choice.barrier).filter(Boolean);
    expect(barriers).toEqual([...DISCHARGE_BARRIERS]);
    const blockers = WHY_NOT_LEAVING.map((choice) => choice.blocker).filter(Boolean);
    expect(new Set(blockers)).toEqual(new Set(BED_RELEASE_BLOCKERS.filter((word) => word !== "Awaiting clean")));
  });

  it("offers the two Discharges waiting-on words and records each as the stay's hold-up (Josh, 5 Dec 2026)", () => {
    for (const word of ["Awaiting ward round", "Awaiting legal or Mental Health Act process"]) {
      const choice = whyNotLeavingChoice(word)!;
      expect(choice).toEqual({ word, barrier: null, blocker: word });
      expect(BED_RELEASE_BLOCKERS).toContain(word);
      expect(WHY_NOT_LEAVING_KEPT_WORD[word]).toBe(word);
      expect(WHY_NOT_LEAVING_NOT_OFFERED[word]).toBeUndefined();
      expect(whyNotLeavingChoicesFor({ barrier: false, blocker: true }).map((c) => c.word)).toContain(word);
      expect(whyNotLeavingWrites(choice, { dischargeBarrier: "NDIS" }, both)).toEqual({ blocker: word, barrier: null });
      expect(whyNotLeavingAnswer({ blockReason: word })).toEqual([word]);
    }
  });

  it("shows the kept word for a synonym, and an old value off every list as stored", () => {
    expect(whyNotLeavingAnswer({ blockReason: "Awaiting accommodation" })).toEqual(["Accommodation / Housing"]);
    expect(
      whyNotLeavingAnswer({ blockReason: "Awaiting accommodation", dischargeBarrier: "Accommodation / Housing" }),
    ).toEqual(["Accommodation / Housing"]);
    expect(whyNotLeavingAnswer({ blockReason: "Awaiting clean" })).toEqual(["Awaiting clean"]);
    expect(whyNotLeavingAnswer({ blockReason: "Awaiting pharmacy", dischargeBarrier: "NDIS" })).toEqual([
      "NDIS",
      "Awaiting pharmacy",
    ]);
    expect(whyNotLeavingAnswer({})).toEqual([]);
  });

  it("gives the clinically ready record its reason only from the delay list", () => {
    expect(whyNotLeavingDelayReason({ blockReason: "Awaiting family or carer arrangement" })).toBe("Social / Family");
    expect(whyNotLeavingDelayReason({ dischargeBarrier: "Clinical / Treatment" })).toBeNull();
    expect(whyNotLeavingDelayReason({ blockReason: "Awaiting pharmacy" })).toBeNull();
    for (const reason of DELAYED_DISCHARGE_REASONS)
      expect(whyNotLeavingDelayReason({ dischargeBarrier: reason })).toBe(reason);
  });

  it("one answer: a long-stay word replaces a different hold-up, a synonym already stored stays", () => {
    const housing = whyNotLeavingChoice("Accommodation / Housing")!;
    expect(whyNotLeavingWrites(housing, { blockReason: "Awaiting pharmacy" }, both)).toEqual({
      barrier: "Accommodation / Housing",
      blocker: null,
    });
    expect(whyNotLeavingWrites(housing, { blockReason: "Awaiting accommodation" }, both)).toEqual({
      barrier: "Accommodation / Housing",
    });
    const pharmacy = whyNotLeavingChoice("Awaiting pharmacy")!;
    expect(whyNotLeavingWrites(pharmacy, { dischargeBarrier: "NDIS" }, both)).toEqual({
      blocker: "Awaiting pharmacy",
      barrier: null,
    });
    expect(whyNotLeavingWrites(pharmacy, { blockReason: "Awaiting pharmacy" }, both)).toEqual({});
  });

  it("Clear empties both fields; a desk that records only hold-ups writes a pair word as its hold-up", () => {
    expect(whyNotLeavingWrites(null, { blockReason: "Awaiting transport", dischargeBarrier: "NDIS" }, both)).toEqual({
      barrier: null,
      blocker: null,
    });
    const family = whyNotLeavingChoice("Social / Family")!;
    expect(whyNotLeavingWrites(family, {}, { barrier: false, blocker: true })).toEqual({
      blocker: "Awaiting family or carer arrangement",
    });
    expect(whyNotLeavingChoicesFor({ barrier: false, blocker: true }).map((choice) => choice.word)).not.toContain(
      "NDIS",
    );
  });
});

describe("the clinically ready record's reason on the bed panel, read only (FE-40, D-763)", () => {
  type Bed = NonNullable<Parameters<typeof stayStatus>[0]>;
  const past = { admissionId: "ADM-SYN-1", status: "occupied", pastDate: true } as unknown as Bed;

  it("adds the recorded reason to the answer once, and leaves the picker's own answer alone", () => {
    const stored = { blockReason: null, dischargeBarrier: null };
    expect(whyNotLeavingShown(stored, "NDIS")).toEqual(["NDIS"]);
    expect(whyNotLeavingAnswer(stored)).toEqual([]);
    expect(whyNotLeavingShown({ blockReason: "Awaiting accommodation" }, "Accommodation / Housing")).toEqual([
      "Accommodation / Housing",
    ]);
    expect(whyNotLeavingShown(stored, null)).toEqual([]);
  });

  it("never says nothing is recorded while a reason is", () => {
    expect(stayStatus(past, "NDIS")?.text).toBe("Clinically ready, waiting on NDIS.");
    expect(stayStatus({ ...past, dischargeBarrier: "Several" } as Bed)?.text).toBe("Long-stay reason: Several.");
    expect(stayStatus(past)?.text).toBe("Nothing is recorded as holding them up.");
  });
});
