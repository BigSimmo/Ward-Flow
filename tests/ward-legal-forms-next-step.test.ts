import { describe, expect, it } from "vitest";

import { nextStep } from "@/components/ward-management/legal-forms/legal-forms-next-step";
import type { Movement } from "@/components/ward-management/ward-model";
import { wardMovements } from "@/components/ward-management/ward-movements";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

/**
 * The Forms side panel's one next step (1 Nov 2026). Synthetic: each case is the seeded WF-001 move
 * with only the fields that make it that case overridden.
 */
const template = wardMovements.find((movement) => movement.id === "WF-001");
if (!template) throw new Error("WF-001 seed missing");

const NOW = NOW_ANCHOR;
const move = (overrides: Partial<Movement>): Movement => ({
  ...template,
  legalStatus: "Detained awaiting examination",
  legalForm: { code: "1A", dueAt: NOW + 120 },
  formedAt: NOW - 60,
  legalFormReceivedAt: NOW - 30,
  examination: undefined,
  closure: undefined,
  ...overrides,
});

describe("nextStep", () => {
  it("asks for the next form once the form has moved on", () => {
    const step = nextStep(move({ closure: { outcome: "arrived" } as Movement["closure"] }), NOW);
    // D-170 item 1 and A1: no form number for the next form, and the form stays as recorded.
    expect(step).toMatchObject({ action: "next-form", title: "Next form to record" });
    expect(step.detail).toBe("On Form 1A at arrival.");
  });

  // Clinical sitting 26 Dec 2026, Q10: the one sentence every page says, and that the form still counts.
  it("says to check the paper form once the typed end time has gone by", () => {
    const step = nextStep(move({ legalForm: { code: "1A", dueAt: NOW - 10 }, formedAt: undefined }), NOW);
    expect(step.action).toBe("extend");
    expect(step.title).toBe("Recorded end time passed. Check the paper form.");
    expect(step.detail).toBe("Form 1A still counts as current until someone records how it ended.");
  });

  it("asks for the time written before anything else still to record", () => {
    expect(nextStep(move({ formedAt: undefined, legalFormReceivedAt: undefined }), NOW)).toMatchObject({
      action: "written",
      title: "Add the time written",
    });
  });

  it("does not ask for a written time this page cannot record", () => {
    const step = nextStep(move({ legalForm: { code: "4A", dueAt: NOW + 120 }, formedAt: undefined }), NOW);
    expect(step.action).not.toBe("written");
  });

  it("then asks for the paper form, then the examination", () => {
    expect(nextStep(move({ legalFormReceivedAt: undefined }), NOW)).toMatchObject({
      action: "received",
      title: "Mark Form 1A received",
    });
    expect(nextStep(move({}), NOW)).toMatchObject({ action: "examination", title: "Record the examination" });
  });

  it("says plainly when nothing is left to record", () => {
    expect(nextStep(move({ legalStatus: "Involuntary inpatient" }), NOW)).toMatchObject({
      action: "none",
      title: "Nothing to record now",
    });
  });
});
