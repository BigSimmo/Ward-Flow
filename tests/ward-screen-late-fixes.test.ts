// Ward screen fixes of 26 Dec 2026: the rules behind them (REG-22, REG-95, REG-104, REG-211, R2-4-5,
// R2-10-16, R2-50-10, REG-11, REG-99, N-35). Synthetic seed data only.
import { describe, expect, it } from "vitest";

import { DELAYED_DISCHARGE_REASONS } from "@/components/ward-management/ward-admissions";
import type { WardFlowEvent } from "@/components/ward-management/ward-flow-events";
import { enteredLateOutage, enteredLateRefusal } from "@/components/ward-management/ward-entered-late";
import { eligibility } from "@/components/ward-management/ward-eligibility";
import { seedWardFlowState, wardFlowReducer } from "@/components/ward-management/ward-flow-reducer";
import { isValidStoredWardFlowState } from "@/components/ward-management/ward-flow-storage-validation";
import { latestOutage, type OutageWindowRecord } from "@/components/ward-management/ward-outage-catch-up";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { stayStandInMovements } from "@/components/ward-management/ward-stay-form-movement";
import { arrivalRows } from "@/components/ward-management/ward/ward-coming-and-going-rows";
import { stayStatus } from "@/components/ward-management/ward/ward-bed-dossier-bits";
import {
  bedGlyphTone,
  HELD_NOT_PULLED,
  namedBedWord,
  stayWord,
  type BedItem,
} from "@/components/ward-management/ward/ward-bed-tone";
import { referralsLinkText } from "@/components/ward-management/ward/ward-home-tab-props";
import { wardRecentAnswers } from "@/components/ward-management/ward/ward-recent-answers";

const NOW = NOW_ANCHOR;
const bed = (over: Partial<BedItem>): BedItem => ({
  bedNumber: 1,
  bedLabel: "Bed 01",
  status: "occupied",
  statusText: "",
  patientAlias: "Synthetic Person",
  ...over,
});

describe("a corrected outage (R2-50-10, D-339 item 3)", () => {
  const record = (id: number, from: number, to: number, recordedAt: number): OutageWindowRecord => ({
    id: `OUT-${id}`,
    from,
    to,
    recordedAt,
    by: "coordinator",
  });
  const first = record(1, NOW - 300, NOW - 60, NOW - 50);
  const corrected = record(2, NOW - 300, NOW - 120, NOW - 40);

  it("the time box uses the catch-up card's outage and refuses the time cut off", () => {
    const outageWindows = [first, corrected];
    expect(enteredLateOutage(outageWindows, NOW)).toBe(corrected);
    expect(enteredLateOutage(outageWindows, NOW)).toBe(latestOutage(outageWindows, NOW));
    // Any time in the last 24 hours is taken (D-521); before that it must sit in a standing outage.
    expect(enteredLateRefusal(NOW - 90, NOW, undefined, undefined, { outageWindows })).toBeNull();
    const day = 24 * 60;
    const older = [
      record(1, NOW - day - 300, NOW - day - 60, NOW - day - 50),
      record(2, NOW - day - 300, NOW - day - 120, NOW - day - 40),
    ];
    expect(enteredLateRefusal(NOW - day - 90, NOW, undefined, undefined, { outageWindows: older })).toBe(
      "The time it happened must be in the last 24 hours",
    );
    expect(enteredLateRefusal(NOW - day - 150, NOW, undefined, undefined, { outageWindows: older })).toBeNull();
  });

  it("a separate earlier outage still counts", () => {
    const outageWindows = [record(1, NOW - 600, NOW - 500, NOW - 490), corrected];
    expect(enteredLateRefusal(NOW - 550, NOW, undefined, undefined, { outageWindows })).toBeNull();
  });
});

describe("a cleared clinically ready date (REG-95)", () => {
  it("comes back exactly from Undo", () => {
    const seed = seedWardFlowState();
    const stay = seed.admissions.find((row) => row.state === "occupied" && !row.clinicallyReadySince)!;
    const base = { role: "ward", actingUnitId: stay.unitId, admissionId: stay.id } as const;
    const set = wardFlowReducer(seed, {
      ...base,
      type: "SET_CLINICALLY_READY",
      now: NOW,
      ready: { since: Math.floor(NOW / 1440) * 1440, reason: DELAYED_DISCHARGE_REASONS[0] },
    } as WardFlowEvent);
    expect(set.rejections).toEqual(seed.rejections);
    const cleared = wardFlowReducer(set, {
      ...base,
      type: "SET_CLINICALLY_READY",
      now: NOW + 1,
      ready: null,
    } as WardFlowEvent);
    const undone = wardFlowReducer(cleared, {
      ...base,
      type: "UNDO_BED_STEP",
      now: NOW + 2,
      stayStep: "clinically-ready",
    } as WardFlowEvent);
    expect(undone.rejections).toEqual(seed.rejections);
    const read = (state: typeof seed) => state.admissions.find((row) => row.id === stay.id)!;
    expect(read(cleared).clinicallyReadySince ?? null).toBeNull();
    expect(read(undone).clinicallyReadySince).toBe(read(set).clinicallyReadySince);
    expect(isValidStoredWardFlowState(JSON.parse(JSON.stringify({ ...undone, rejections: [] })))).toBe(true);
  });
});

describe("Recent answers (REG-211)", () => {
  it("leaves out the stand-in made when a form is recorded on a stay, and keeps a real answer", () => {
    const seed = seedWardFlowState();
    const standIn = stayStandInMovements(seed)[0]!;
    expect(standIn.acceptedUnitId).toBeTruthy();
    expect(wardRecentAnswers([standIn], standIn.acceptedUnitId!)).toEqual([]);
    expect(wardRecentAnswers([{ ...standIn, id: "WF-900" }], standIn.acceptedUnitId!)).toHaveLength(1);
  });
});

describe("bed words", () => {
  it("a bed held in principle reads as held, never as pulled or free (REG-22)", () => {
    const held = bed({ status: "ready", heldFor: "Synthetic Person", heldNotPulled: true });
    expect(namedBedWord(held)).toBe(HELD_NOT_PULLED);
    expect(bedGlyphTone(held)).toBe("info");
    expect(namedBedWord({ ...held, heldNotPulled: undefined })).toBe("Pulled");
  });

  it("counts one stay one way (REG-104, REG-211)", () => {
    expect(stayWord(bed({ stayDays: 37, stayDay: 38 }))).toBe("Day 38");
    expect(stayWord(bed({ stayDays: 0, stayDay: 1 }))).toBe("Day 1");
  });

  it("says when a planned leaver is due (REG-104)", () => {
    expect(stayStatus(bed({ admissionId: "AD-1", expectedDays: 1 }))?.text).toBe("Due to leave tomorrow.");
    expect(stayStatus(bed({ admissionId: "AD-1", expectedDays: 2 }))?.text).toBe("Due to leave in 2 days.");
  });

  it("points to the referrals the list leaves out (R2-10-16, R2-23-2)", () => {
    expect(referralsLinkText(0)).toBe("Answer one by one");
    expect(referralsLinkText(1)).toBe("1 more is waiting in the Referrals tab");
    expect(referralsLinkText(3)).toBe("3 more are waiting in the Referrals tab");
  });
});

describe("people on their way in (REG-11, REG-99)", () => {
  const seed = seedWardFlowState();
  const rowFor = (id: string, over: object = {}) => {
    const movement = { ...seed.movements.find((entry) => entry.id === id)!, ...over };
    return arrivalRows({
      accepted: [movement],
      beds: [],
      unit: seed.units.find((unit) => unit.id === movement.acceptedUnitId) ?? seed.units[0]!,
      now: NOW,
      nameOf: () => "Synthetic Person",
      desk: "ward",
    })[0]!;
  };

  it("shows when a recorded form ends, or that no end time is recorded, and neither when voluntary", () => {
    const onForm = seed.movements.find((entry) => entry.legalForm?.dueAt !== undefined && !entry.closure)!;
    const dueAt = NOW + 60;
    expect(rowFor(onForm.id, { legalForm: { ...onForm.legalForm, dueAt } }).legalEnd).toMatch(/ends .*(am|pm)/u);
    const noEnd = rowFor(onForm.id, { legalForm: { ...onForm.legalForm, dueAt: undefined } });
    expect(noEnd.legalEnd).toBeUndefined();
    expect(noEnd.legalEndMissing).toBe(true);
    const voluntary = rowFor(onForm.id, { legalForm: undefined, legalStatus: "Voluntary" });
    expect([voluntary.legalEnd, voluntary.legalEndMissing]).toEqual([undefined, undefined]);
  });

  it("groups by the stage reached, so a pulled bed with no number is not listed as needing a bed", () => {
    const pulled = seed.movements.find((entry) => entry.stage === "pulled")!;
    expect(rowFor(pulled.id).hasPulledBed).toBe(true);
    expect(rowFor(pulled.id, { stage: "accepted_awaiting_bed" }).hasPulledBed).toBe(false);
  });
});

describe("an old bed count (N-35)", () => {
  it("is aged in hours and called stale in the ward checks, never in raw minutes", () => {
    const seed = seedWardFlowState();
    const unit = { ...seed.units[0]! };
    unit.allocatable = { ...unit.allocatable, confirmedAt: NOW - 20 * 60 };
    const gate = eligibility(seed.movements[0]!, unit, NOW).gates.find((row) => row.gate === "capacity_freshness")!;
    expect(gate.detail).toBe("Last confirmed 20 h ago, stale");
  });
});
