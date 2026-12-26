import { describe, expect, it } from "vitest";

import { DEFAULT_DUE_SOON_THRESHOLDS } from "@/components/ward-management/ward-clock";
import { seedWardFlowState, wardFlowReducer } from "@/components/ward-management/ward-flow-reducer";
import { legalEndInboxItems } from "@/components/ward-management/ward-legal-end-alerts";
import {
  endTimeAlreadyPassed,
  legalEndMarks,
  openEarlierForms,
} from "@/components/ward-management/ward-legal-end-time";
import type { LegalForm, Movement } from "@/components/ward-management/ward-model";
import { NOW_ANCHOR as NOW } from "@/components/ward-management/ward-sites";
import { searchHelp } from "@/components/ward-management/help/ward-help-search-index";

/** Clinical sitting 26 Dec 2026, Q9, Q10 and Q28o: typed form end times. Synthetic records only. */
const seeded = seedWardFlowState();
const base = seeded.movements.find((movement) => !movement.closure)!;
const withForm = (legalForm: LegalForm): Movement => ({ ...base, legalForm, formedAt: NOW - 600 });
const marks = (legalForm: LegalForm) =>
  legalEndMarks(withForm(legalForm), NOW, DEFAULT_DUE_SOON_THRESHOLDS).map((mark) => [mark.formWords, mark.standing]);
const replaced = (dueAt: number, code = "1A"): LegalForm =>
  ({ code: "3A", kind: "detention", earlierForms: [{ code, dueAt, at: NOW - 60, by: "ed" }] }) as LegalForm;
const rowsFor = (legalForm: LegalForm) =>
  legalEndInboxItems({ movements: [withForm(legalForm)], configuration: seeded.configuration }, NOW);

describe("a form ending soon (Q9)", () => {
  it("is amber inside 3 hours, red inside 1 hour, and says nothing before that", () => {
    expect(marks({ code: "1A", dueAt: NOW + 181 })).toEqual([]);
    expect(marks({ code: "1A", dueAt: NOW + 180 })).toEqual([["Form 1A", "soon"]]);
    expect(marks({ code: "1A", dueAt: NOW + 60 })).toEqual([["Form 1A", "urgent"]]);
    expect(rowsFor({ code: "1A", dueAt: NOW + 120 }).map((row) => [row.title, row.tone])).toEqual([
      ["Form ends within 3 h", "warning"],
    ]);
    expect(rowsFor({ code: "1A", dueAt: NOW + 30 }).map((row) => [row.title, row.tone])).toEqual([
      ["Form ends within 1 h", "danger"],
    ]);
  });

  it("gives each stage its own row id, so a snooze never hides the next stage", () => {
    const ids = [120, 30].map((minutes) => rowsFor({ code: "1A", dueAt: NOW + minutes })[0]!.id);
    expect(new Set(ids).size).toBe(2);
  });

  it("says nothing for a form with no typed end time or one recorded as ended", () => {
    expect(marks({ code: "1A" })).toEqual([]);
    expect(marks({ code: "1A", dueAt: NOW - 5, endedBy: "revoked" })).toEqual([]);
  });
});

describe("a replaced form keeps its own line (Q10)", () => {
  it("stays until someone records how it ended", () => {
    expect(marks(replaced(NOW - 5))).toEqual([["Earlier Form 1A", "passed"]]);
    expect(rowsFor(replaced(NOW - 5))[0]!.title).toBe("Earlier form: recorded end time passed. Check the paper form.");
    const state = { ...seeded, movements: [withForm(replaced(NOW - 5))] };
    const event = {
      type: "RECORD_LEGAL_FORM_DETAILS" as const,
      role: "ed" as const,
      now: NOW,
      movementId: base.id,
      formCode: "1A",
      endedBy: "replaced" as const,
      earlierFormIndex: 0,
    };
    const saved = wardFlowReducer(state, event);
    expect(saved.rejections).toEqual(state.rejections);
    expect(openEarlierForms(saved.movements[0]!)).toEqual([]);
    // The form on file is untouched, and the same ending is not recorded twice.
    expect(saved.movements[0]!.legalForm?.endedBy).toBeUndefined();
    expect(wardFlowReducer(saved, event).rejections.length).toBe(saved.rejections.length + 1);
  });

  it("follows the later end time when the same form was recorded again", () => {
    const again = { ...replaced(NOW - 5), code: "1A", dueAt: NOW + 600 } as LegalForm;
    expect(openEarlierForms(withForm(again))).toEqual([]);
  });
});

describe("recording and finding", () => {
  it("records the same form again as a new form once the last one ended (MR-08)", () => {
    const ended = withForm({ code: "1A", kind: "examination", dueAt: NOW - 5, endedBy: "ended_as_typed" });
    const next = wardFlowReducer(
      { ...seeded, movements: [ended] },
      { type: "RECORD_LEGAL_FORM_CODE", role: "ed", now: NOW, movementId: base.id, formCode: "1A" },
    );
    expect(next.rejections).toEqual(seeded.rejections);
    expect(next.movements[0]!.legalForm?.endedBy).toBeUndefined();
    expect(next.movements[0]!.legalForm?.dueAt).toBeUndefined();
  });

  it("asks to check the date only when the typed end is already past", () => {
    expect([NOW - 1, NOW, undefined].map((typed) => endTimeAlreadyPassed(typed, NOW))).toEqual([true, false, false]);
  });

  it("finds the two urgent guides from everyday words (Q28o)", () => {
    expect(JSON.stringify(searchHelp("patient missing", "ed"))).toContain("missing from the ED");
    expect(JSON.stringify(searchHelp("form expired", "ed"))).toContain("end time has passed");
  });
});
