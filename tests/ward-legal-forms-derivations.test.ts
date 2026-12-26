import { describe, expect, it } from "vitest";

import { buildActionInbox, elapsedLabel, isOpen } from "@/components/ward-management/ward-derivations";
import {
  currentLegalDueAt,
  formatReminderHours,
  isLegalDeadlineBreached,
  legalDeadlineText,
  legalFormBreakdown,
  legalFormGroupOf,
  legalFormGroupRows,
  legalFormOrdered,
  legalFormPopulation,
  legalFormRowClassification,
  legalExpiryReminderOf,
  legalExpiryReminderSummary,
  legalExpiryReminderText,
} from "@/components/ward-management/legal-forms/legal-forms-derivations";
import { recordedEdDeparture } from "@/components/ward-management/ward-ed-presence";
import { legalFormName } from "@/components/ward-management/ward-legal-forms";
import type { Movement } from "@/components/ward-management/ward-model";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { wardMovements } from "@/components/ward-management/ward-movements";

import { deriveCommandActivity } from "@/components/ward-management/shell/ward-command-activity";
import { FORM_TIMING_FACTOR_LABEL, waitFactors } from "@/components/ward-management/ward-priority";
import { edPressure } from "@/components/ward-management/ward-pressure";
import { defaultWardConfiguration } from "@/components/ward-management/ward-configuration";
import { publishedThresholds } from "@/components/ward-management/settings/settings-thresholds";
import { DEFAULT_DUE_SOON_THRESHOLDS } from "@/components/ward-management/ward-clock";
const NOW = NOW_ANCHOR;

/**
 * `wardMovements` is real seeded data — cloned rather than authored fresh, so a synthetic case
 * still carries every field `Movement` requires. Overrides below are the ONLY thing that makes
 * each synthetic case what it is; everything else comes from a real, open, legal-form-carrying
 * movement (`WF-001`), so a synthetic case cannot accidentally pass by being closed or voluntary.
 */
const templateMovement = wardMovements.find((movement) => movement.id === "WF-001");
if (!templateMovement) {
  throw new Error("WF-001 is not in the fixture any more — this test's synthetic template needs a new base");
}

function synthetic(overrides: Partial<Movement>): Movement {
  return { ...templateMovement, ...overrides } as Movement;
}

describe("legalFormPopulation (anti-vacuity floor)", () => {
  it("is non-empty on the real fixture, and contains both a structurally clockless form and a real dueAt", () => {
    const population = legalFormPopulation(wardMovements);
    expect(population.length).toBeGreaterThan(0);
    expect(population.some((movement) => movement.legalForm?.dueAt === undefined)).toBe(true);
    expect(population.some((movement) => movement.legalForm?.dueAt !== undefined)).toBe(true);
  });

  it("equals exactly the open movements that carry a legal form — nothing more, nothing fewer", () => {
    const expected = new Set(
      wardMovements
        .filter(isOpen)
        .filter((movement) => movement.legalForm !== undefined)
        .map((movement) => movement.id),
    );
    const actual = new Set(legalFormPopulation(wardMovements).map((movement) => movement.id));
    expect(actual).toEqual(expected);
  });

  it("never includes a closed movement, even one that carries a legal form", () => {
    const closedWithForm = synthetic({
      id: "WF-TEST-CLOSED",
      stage: "arrived",
      legalForm: { code: "3B", kind: "detention" },
    });
    expect(isOpen(closedWithForm)).toBe(false);
    const ids = legalFormPopulation([...wardMovements, closedWithForm]).map((movement) => movement.id);
    expect(ids).not.toContain("WF-TEST-CLOSED");
  });
});

describe("legalFormOrdered (sort order)", () => {
  const rows = legalFormOrdered(wardMovements, NOW);

  it("is the same set of movements as legalFormPopulation, just reordered", () => {
    const orderedIds = new Set(rows.map((movement) => movement.id));
    const populationIds = new Set(legalFormPopulation(wardMovements).map((movement) => movement.id));
    expect(orderedIds).toEqual(populationIds);
  });

  it("never lets a later row's key sort before an earlier row's key (passed deadlines first, then soonest, then none)", () => {
    function key(movement: Movement): number {
      const dueAt = movement.legalForm?.dueAt;
      return dueAt === undefined ? Infinity : dueAt - NOW;
    }
    for (let i = 1; i < rows.length; i++) {
      expect(
        key(rows[i]),
        `row ${i} (${rows[i].id}) sorted before row ${i - 1} (${rows[i - 1].id})`,
      ).toBeGreaterThanOrEqual(key(rows[i - 1]));
    }
  });

  it("breaks a tie (typically: several rows with no end time recorded) by longest wait first", () => {
    function key(movement: Movement): number {
      const dueAt = movement.legalForm?.dueAt;
      return dueAt === undefined ? Infinity : dueAt - NOW;
    }
    for (let i = 1; i < rows.length; i++) {
      if (key(rows[i]) !== key(rows[i - 1])) continue;
      // Register item REG-18: the wait stops when they leave the ED, and they sort after those still there.
      const [leftPrev, leftCurr] = [rows[i - 1], rows[i]].map((row) => recordedEdDeparture(row) !== undefined);
      expect(leftPrev && !leftCurr, `${rows[i - 1].id} has left the ED but sorts first`).toBe(false);
      if (leftPrev !== leftCurr) continue;
      const waited = (row: Movement) => Math.min(NOW, recordedEdDeparture(row) ?? NOW) - row.openedAt;
      const waitedPrev = waited(rows[i - 1]);
      const waitedCurr = waited(rows[i]);
      expect(
        waitedCurr,
        `tied rows ${rows[i - 1].id} then ${rows[i].id} are not ordered by longest wait`,
      ).toBeLessThanOrEqual(waitedPrev);
    }
  });

  it("puts a synthetic breached deadline ahead of every real row (mutation target: `<` vs `<=`, ascending vs descending)", () => {
    const breached = synthetic({
      id: "WF-TEST-BREACHED",
      legalForm: { code: "4A", kind: "transport", dueAt: NOW - 500 },
    });
    const ordered = legalFormOrdered([...wardMovements, breached], NOW);
    expect(ordered[0].id).toBe("WF-TEST-BREACHED");
  });
});

describe("isLegalDeadlineBreached", () => {
  it("is false for every form with no dueAt, never treating absence as a breach", () => {
    const noClock = synthetic({ id: "WF-TEST-NOCLOCK", legalForm: { code: "1A", kind: "examination" } });
    expect(isLegalDeadlineBreached(noClock, NOW)).toBe(false);
  });

  it("is true once the real fixture's own dueAt has passed, false one minute before", () => {
    const almostBreached = synthetic({ legalForm: { code: "4A", kind: "transport", dueAt: NOW + 1 } });
    const justBreached = synthetic({ legalForm: { code: "4A", kind: "transport", dueAt: NOW - 1 } });
    expect(isLegalDeadlineBreached(almostBreached, NOW)).toBe(false);
    expect(isLegalDeadlineBreached(justBreached, NOW)).toBe(true);
  });
});

describe("legalDeadlineText (byte-for-byte — the wording the build contract's §5 pins)", () => {
  it("states a real, upcoming deadline", () => {
    const movement = synthetic({ legalForm: { code: "4A", kind: "transport", dueAt: NOW + 90 } });
    // D-93 (31 Oct 2026): the typed time only, never "Form expires in 1 h 30 min".
    expect(legalDeadlineText(movement, NOW)).toBe("Ends 12:12 pm");
  });

  it("states a real, passed deadline", () => {
    const movement = synthetic({ legalForm: { code: "4C", kind: "transfer", dueAt: NOW - 45 } });
    // D-93 (31 Oct 2026): the typed time only, never "Form expiry passed 45 min ago".
    expect(legalDeadlineText(movement, NOW)).toBe("Ended 9:57 am");
  });

  it("uses the shortlist panel's exact wording for a structurally clockless form (1A, 3B, 3D), always paired with real elapsed time", () => {
    const oneA = synthetic({ legalForm: { code: "1A", kind: "examination" } });
    expect(legalDeadlineText(oneA, NOW)).toBe(
      `No end time recorded; ${elapsedLabel(oneA, NOW)} in the emergency department`,
    );
    // Never the bare phrase alone — the build contract's central rule.
    expect(legalDeadlineText(oneA, NOW)).not.toBe("No end time recorded");
  });

  /**
   * 🔴 THIS CASE IS REVERSED FROM WHAT IT ASSERTED, BY RULING — Ward Lead, 2026-09-12.
   *
   * It required a SECOND wording for a clock-bearing form (4A/4C) whose `dueAt` was merely
   * unrecorded, saying the form type "is usually given one". ⚠️ **That asserts what a form type
   * usually gets — a statutory-adjacent claim this prototype makes nowhere else — and its branch
   * is UNREACHABLE on today's seed, where every 4A and 4C carries a real deadline.** So it bought
   * nothing and carried a claim.
   *
   * ✅ **The distinction it was reaching for is now STRUCTURAL**: the screen groups by what the
   * record holds, so a reader sees the difference without the screen asserting anything. A design
   * that shows the difference beats a sentence that claims it, because a sentence can be edited
   * back and a group cannot be collapsed without the grouping test going red.
   *
   * So this now pins the opposite: ONE wording for an absent deadline, whatever the form's kind.
   */
  it("uses ONE wording for an absent deadline, whatever the form's kind, and asserts nothing about what a type usually gets", () => {
    const clockBearing = synthetic({ legalForm: { code: "4A", kind: "transport" } });
    const structural = synthetic({ legalForm: { code: "1A", kind: "examination" } });

    expect(legalDeadlineText(clockBearing, NOW)).toBe(
      `No end time recorded; ${elapsedLabel(clockBearing, NOW)} in the emergency department`,
    );
    for (const movement of [clockBearing, structural]) {
      const text = legalDeadlineText(movement, NOW);
      expect(text, "an absent deadline is stated bare - it must be paired with real elapsed time").toMatch(
        /in the emergency department/,
      );
      expect(
        text,
        "the sentence asserts something about what a form type usually gets, or about statute. It may " +
          "report what THIS RECORD holds and nothing more.",
      ).not.toMatch(/usually|statutory|never carries|does not expire/i);
    }
  });

  it("throws rather than guessing for a movement with no legal form at all", () => {
    const noForm = synthetic({ legalForm: undefined });
    expect(() => legalDeadlineText(noForm, NOW)).toThrow();
  });
});

describe("the group split reads the record, never the form code", () => {
  /**
   * 🔴 THIS CASE EXISTS BECAUSE EIGHT CAREFULLY-WRITTEN ONES COULD NOT TELL THE DIFFERENCE, AND A
   * MUTATION PROVED IT. Carried across from lane C's own build at Ward Lead's instruction.
   *
   * Keying the split on the form CODE instead of the record — `code === "1A" || code === "3B" ?
   * undefined : dueAt` — left every case green. ⚠️ **Not because the assertions were weak, but
   * because the two readings COINCIDE in this fixture**: every seeded 1A and 3B genuinely has no
   * `dueAt`, so "what the record holds" and "what the code implies" return the same answer for
   * every row that exists.
   *
   * **A property whose two sides agree on every available case cannot discriminate, however
   * carefully it is written.** The remedy is not a stronger assertion — it is CONSTRUCTING the
   * specimen that separates them, which the seed does not contain.
   *
   * ⚠️ **This asserts nothing about whether a Form 1A SHOULD carry a deadline.** The owner's
   * instruction of 2026-08-23 is that it does not. It asserts where the code must READ that from:
   * the day the model gains such a record is the day a code-keyed split starts HIDING a real legal
   * deadline.
   *
   * 🔴 **DO NOT "SIMPLIFY" THIS CASE. It is the ONLY one in this codebase that can separate a
   * record-keyed split from a code-keyed one.** It looks like a duplicate of the cases around it
   * because it asserts the same shape of thing — and it is not, because every OTHER case runs
   * against seeded rows where the two readings agree, and therefore passes under both. Delete this
   * and the distinction becomes untestable while the suite stays green, which is the exact state
   * it was written to end.
   */
  it("puts a Form 1A that DOES carry a deadline in the with-deadline group", () => {
    const specimen = synthetic({ legalForm: { code: "1A", kind: "examination", dueAt: NOW + 45 } });

    expect(legalFormGroupOf(specimen), "grouped by the form code rather than by the record").toBe("with-deadline");
    expect(
      legalFormGroupRows([specimen], NOW, "with-deadline").map((movement) => movement.id),
      "a Form 1A carrying a real deadline was filed as having none - the split is reading the form code " +
        "rather than the record, and would hide a genuine legal deadline the day one exists",
    ).toEqual([specimen.id]);
    expect(legalFormGroupRows([specimen], NOW, "no-deadline"), "the specimen appears in both groups").toEqual([]);
  });

  it("puts a 4A with no recorded deadline in the no-deadline group, by the same rule", () => {
    const specimen = synthetic({ legalForm: { code: "4A", kind: "transport" } });
    expect(legalFormGroupOf(specimen)).toBe("no-deadline");
  });
});

describe("legalFormRowClassification (the visibly-different-row requirement)", () => {
  it("gives a breached deadline danger tone and a naming chip", () => {
    const movement = synthetic({ legalForm: { code: "4C", kind: "transfer", dueAt: NOW - 10 } });
    const classification = legalFormRowClassification(movement, NOW, DEFAULT_DUE_SOON_THRESHOLDS);
    expect(classification.tone).toBe("danger");
    expect(classification.chip).toEqual({ level: "urgent", text: "Recorded end time passed" });
    expect(classification.reasonLevel).toBe("danger");
  });

  it("gives an unrecorded clock-bearing gap warning tone and a DIFFERENT chip from a breach", () => {
    const movement = synthetic({ legalForm: { code: "4A", kind: "transport" } });
    const classification = legalFormRowClassification(movement, NOW, DEFAULT_DUE_SOON_THRESHOLDS);
    expect(classification.tone).toBe("warning");
    expect(classification.chip).toEqual({ level: "stalled", text: "No end time recorded" });
    // ⚠️ The chip may not say anything about the TYPE. It says only what
    // this record holds.
    expect(classification.chip?.text, "the chip asserts something about the form type").not.toMatch(
      /form type|usually|statutory/i,
    );
    expect(classification.chip?.text).not.toBe("Recorded end time passed");
  });

  it("flags any current form with no end time typed, and never an ended form or a Form 3E (P-251)", () => {
    const classify = (legalForm: Movement["legalForm"]) =>
      legalFormRowClassification(synthetic({ legalForm }), NOW, DEFAULT_DUE_SOON_THRESHOLDS);
    expect(classify({ code: "1A", kind: "examination" })).toMatchObject({
      tone: "warning",
      chip: { level: "stalled", text: "No end time recorded" },
    });
    for (const form of [
      { code: "1A", endedBy: "revoked" },
      { code: "4A", kind: "transport", endedBy: "replaced" },
      { code: "3E" },
    ] as Movement["legalForm"][]) {
      expect(classify(form)).toEqual({ tone: "neutral", reasonLevel: "ok" });
    }
  });

  it("gives a real, not-yet-due deadline neutral tone and no chip too — only a breach or a gap earns one", () => {
    const movement = synthetic({ legalForm: { code: "4A", kind: "transport", dueAt: NOW + 500 } });
    const classification = legalFormRowClassification(movement, NOW, DEFAULT_DUE_SOON_THRESHOLDS);
    expect(classification.tone).toBe("neutral");
    expect(classification.chip).toBeUndefined();
  });
});

describe("legalFormBreakdown (cannot disagree structurally with the rows it describes)", () => {
  const rows = legalFormOrdered(wardMovements, NOW);
  const breakdown = legalFormBreakdown(rows, NOW);

  it("is non-empty on the real fixture (anti-vacuity floor)", () => {
    expect(breakdown.length).toBeGreaterThan(0);
  });

  it("sums its open counts back to exactly the row count it was given", () => {
    const total = breakdown.reduce((sum, form) => sum + form.openCount, 0);
    expect(total).toBe(rows.length);
  });

  it("gives each form's open and breached counts that agree with counting the same rows directly", () => {
    for (const form of breakdown) {
      const matching = rows.filter((movement) => movement.legalForm?.code === form.code);
      expect(form.openCount, `openCount for ${form.code}`).toBe(matching.length);
      expect(form.breachedCount, `breachedCount for ${form.code}`).toBe(
        matching.filter((movement) => isLegalDeadlineBreached(movement, NOW)).length,
      );
      expect(form.name).toBe(legalFormName(matching[0].legalForm!));
    }
  });
});

describe("legal expiry reminders (item 13 synthetic demo, typed expiries only)", () => {
  it("reminds inside the Settings warning windows and nowhere else", () => {
    const at = (offset: number) => synthetic({ legalForm: { code: "3A", kind: "detention", dueAt: NOW + offset } });
    expect(legalExpiryReminderOf(at(30), NOW, DEFAULT_DUE_SOON_THRESHOLDS)).toBe("within-urgent");
    expect(legalExpiryReminderOf(at(120), NOW, DEFAULT_DUE_SOON_THRESHOLDS)).toBe("within-soon");
    expect(legalExpiryReminderOf(at(500), NOW, DEFAULT_DUE_SOON_THRESHOLDS)).toBeUndefined();
    // A passed expiry is the breach row, not a reminder.
    expect(legalExpiryReminderOf(at(-5), NOW, DEFAULT_DUE_SOON_THRESHOLDS)).toBeUndefined();
    // No typed expiry means no reminder: nothing is ever computed from the form code.
    expect(
      legalExpiryReminderOf(
        synthetic({ legalForm: { code: "1A", kind: "examination" } }),
        NOW,
        DEFAULT_DUE_SOON_THRESHOLDS,
      ),
    ).toBeUndefined();
  });

  it("gives a row inside a window a warning chip that names the window", () => {
    const urgent = legalFormRowClassification(
      synthetic({ legalForm: { code: "3A", dueAt: NOW + 30 } }),
      NOW,
      DEFAULT_DUE_SOON_THRESHOLDS,
    );
    expect(urgent).toEqual({
      tone: "warning",
      chip: { level: "urgent", text: "Ends within 1 h" },
      reasonLevel: "warning",
    });
    const soon = legalFormRowClassification(
      synthetic({ legalForm: { code: "3A", dueAt: NOW + 120 } }),
      NOW,
      DEFAULT_DUE_SOON_THRESHOLDS,
    );
    expect(soon.chip).toEqual({ level: "stalled", text: "Ends within 3 h" });
  });

  it("summarises open forms only, and labels the sentence as a synthetic, not legally checked demo", () => {
    const movements = [
      synthetic({ id: "WF-R1", legalForm: { code: "3A", dueAt: NOW + 30 } }),
      synthetic({ id: "WF-R2", legalForm: { code: "4A", kind: "transport", dueAt: NOW + 90 } }),
      synthetic({ id: "WF-R3", legalForm: { code: "4C", kind: "transfer", dueAt: NOW + 150 } }),
      synthetic({ id: "WF-R4", legalForm: { code: "3A", dueAt: NOW + 30 }, stage: "arrived" }),
    ];
    const summary = legalExpiryReminderSummary(movements, NOW, DEFAULT_DUE_SOON_THRESHOLDS);
    expect(summary).toEqual({ withinUrgent: 1, withinSoon: 2, urgentHours: 1, soonHours: 3 });
    const text = legalExpiryReminderText(summary);
    expect(text).toContain(
      "Synthetic demo reminder: 3 recorded form end times are close (1 within 1 h, 2 within 3 h).",
    );
    // D-218 (Josh, 14 Nov 2026): the "not legally checked" tail is gone; "Synthetic demo" stays.
    expect(text).not.toContain("not legally checked");
    expect(text, "no Act section numbers on screen (D5)").not.toMatch(/\bs(?:ection)?\.?\s*\d/i);
    expect(legalExpiryReminderText({ withinUrgent: 0, withinSoon: 0, urgentHours: 1, soonHours: 3 })).toBeUndefined();
  });
});

describe("current form deadlines across operational outputs", () => {
  it("retains an ended form expiry as history without generating work, pressure, activity or points", () => {
    const live = synthetic({
      id: "WF-ENDED-FORM",
      stage: "placement_requested",
      closure: undefined,
      examination: undefined,
      legalStatus: "Involuntary inpatient",
      legalForm: { code: "1A", kind: "examination", dueAt: NOW - 5 },
    });
    // A1 (Josh, 13 Nov 2026): only a recorded end makes the typed time history. The examination is
    // kept on this record to show it no longer ends the form by itself.
    const ended = {
      ...live,
      examination: { at: NOW - 10, outcome: "inpatient_order" as const },
      legalForm: { code: "1A", kind: "examination" as const, dueAt: NOW - 5, endedBy: "replaced" as const },
    };
    const activity = (movement: Movement) =>
      deriveCommandActivity({
        movements: [movement],
        patients: [],
        units: [],
        sites: [],
        referrals: [],
        rejections: [],
        bedReleases: [],
        leaveBeds: [],
        refreshRequests: [],
        now: NOW,
        thresholds: DEFAULT_DUE_SOON_THRESHOLDS,
      }).content.changes;
    const legalTasks = (movement: Movement) =>
      buildActionInbox([movement], NOW, []).filter(
        (item) => item.title === "Recorded end time passed. Check the paper form.",
      );
    const legalFactors = (movement: Movement) =>
      waitFactors(movement, NOW, DEFAULT_DUE_SOON_THRESHOLDS).filter(
        (factor) => factor.label === FORM_TIMING_FACTOR_LABEL,
      );
    const breaches = (movement: Movement) => edPressure(NOW, [movement]).reduce((sum, row) => sum + row.breaching, 0);
    const publishedBreaches = (movement: Movement) =>
      publishedThresholds([movement], NOW, defaultWardConfiguration()).find((row) => row.id === "legal-form-deadline")
        ?.reached;

    expect(currentLegalDueAt(live)).toBe(NOW - 5);
    expect(legalTasks(live)).toHaveLength(1);
    expect(legalFactors(live)).toHaveLength(1);
    expect(breaches(live)).toBe(1);
    expect(publishedBreaches(live)).toBe(1);
    expect(activity(live).some((event) => event.id.startsWith("legal-deadline:"))).toBe(true);

    expect(ended.legalForm?.dueAt).toBe(NOW - 5);
    expect(currentLegalDueAt(ended)).toBeUndefined();
    expect(isLegalDeadlineBreached(ended, NOW)).toBe(false);
    expect(legalTasks(ended)).toHaveLength(0);
    expect(legalFactors(ended)).toHaveLength(0);
    expect(breaches(ended)).toBe(0);
    expect(publishedBreaches(ended)).toBe(0);
    expect(activity(ended).some((event) => event.id.startsWith("legal-deadline:"))).toBe(false);
  });

  it("names exact 15-minute and 75-minute warning settings without rounding", () => {
    const thresholds = { urgentMinutes: 75, soonMinutes: 90 };
    const urgent = synthetic({ legalForm: { code: "1A", dueAt: NOW + 70 } });
    const soon = synthetic({ legalForm: { code: "1A", dueAt: NOW + 80 } });
    expect(legalFormRowClassification(urgent, NOW, thresholds).chip?.text).toBe("Ends within 1 h 15 min");
    expect(
      legalFormRowClassification(synthetic({ legalForm: { code: "1A", dueAt: NOW + 10 } }), NOW, {
        urgentMinutes: 15,
        soonMinutes: 90,
      }).chip?.text,
    ).toBe("Ends within 15 min");
    const summary = legalExpiryReminderSummary([urgent, soon], NOW, thresholds);
    expect(summary).toEqual({ withinUrgent: 1, withinSoon: 1, urgentHours: 1.25, soonHours: 1.5 });
    expect(legalExpiryReminderText(summary)).toContain("1 within 1 h 15 min, 1 within 1 h 30 min");
    expect(formatReminderHours(1)).toBe("1 h");
    // A window built from whole minutes prints whole minutes, never float residue.
    for (const minutes of [7, 41, 100, 107, 173, 599]) {
      expect(formatReminderHours(minutes / 60)).toMatch(/^(?:\d+ h(?: \d{2} min)?|\d+ min)$/);
    }
    expect(formatReminderHours(100 / 60)).toBe("1 h 40 min");
  });
});
