import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { defaultWardConfiguration } from "../src/components/ward-management/ward-configuration";
import {
  DECISION_TARGET_STEPS,
  decisionTargetInboxItems,
} from "../src/components/ward-management/ward-decision-targets";
import { absenceInboxItems, leaveReturnPassedInboxItems } from "../src/components/ward-management/ward-absence-tasks";
import {
  bedMeetingActionInboxItems,
  duplicateBedRequestInboxItems,
  leaveBedReminderInboxItems,
  homeReturnReviewInboxItems,
  overduePullNowInboxItems,
  silentWardReminderInboxItems,
  heldBedElsewhereInboxItems,
  bedAgreedPullInboxItems,
} from "../src/components/ward-management/ward-act-now-items";
import { buildActionInbox, type InboxItem } from "../src/components/ward-management/ward-derivations";
import {
  INBOX_CATEGORIES,
  inboxItemKindOf,
  seedWardFlowState,
  wardFlowReducer,
  type InboxItemKind,
} from "../src/components/ward-management/ward-flow-reducer";
import { legalEndInboxItems } from "../src/components/ward-management/ward-legal-end-alerts";
import { nurseInChargeItems } from "../src/components/ward-management/ward-nurse-in-charge-rows";
import { stuckRowItems } from "../src/components/ward-management/ward-stuck-rows";
import { type Decline, type Movement } from "../src/components/ward-management/ward-model";
import { wardMovements } from "../src/components/ward-management/ward-movements";
import { allUnits, NOW_ANCHOR } from "../src/components/ward-management/ward-sites";

const NOW = NOW_ANCHOR;
const DERIVATIONS = "src/components/ward-management/ward-derivations.ts";

const KINDS: readonly InboxItemKind[] = ["fact", "commitment"];

/**
 * Audit A3-1: emitted by `absenceInboxItems` (via `taskItems`), not by `buildActionInbox`. Item 3
 * (30 Nov 2026 rulings): `leaveReturnPassedInboxItems` beside it emits one more.
 */
const ABSENCE_CATEGORIES = 2;
/** Audit F-19: `duplicateBedRequestInboxItems` (`ward-act-now-items.ts`) emits one category. */
const DUPLICATE_CATEGORIES = 1;
/** Overall review (20 Oct 2026): `bedMeetingActionInboxItems` emits one category. */
const MEETING_ACTION_CATEGORIES = 1;
/** Audit M2 (14 Nov 2026): `overduePullNowInboxItems` (`ward-act-now-items.ts`) emits one category. */
const PULL_NOW_CATEGORIES = 1;
/** M11 (14 Nov 2026): `heldBedElsewhereInboxItems` (`ward-act-now-items.ts`) emits one category. */
const HELD_ELSEWHERE_CATEGORIES = 1;
/** K9 (5 Dec 2026): `bedAgreedPullInboxItems` (`ward-act-now-items.ts`) emits one category. */
const BED_AGREED_CATEGORIES = 1;
/** R-HOME-10: `silentWardReminderInboxItems` and `leaveBedReminderInboxItems` emit one category each. */
const TIMED_REMINDER_CATEGORIES = 2;
/** Clinical sitting 26 Dec 2026, Q19: `stuckRowItems` (`ward-stuck-rows.ts`) emits four categories. */
const STUCK_ROW_CATEGORIES = 4;
/** REG-31, BL-31 and PJ-13 (26 Dec 2026): `nurseInChargeItems` (`ward-nurse-in-charge-rows.ts`) emits three. */
const NURSE_IN_CHARGE_CATEGORIES = 3;
/** Same sitting, Q9 and Q10: `legalEndInboxItems` (`ward-legal-end-alerts.ts`) emits five categories. */
const FORM_END_CATEGORIES = 5;
/** R2-3-8 (26 Dec 2026): `homeReturnReviewInboxItems` (`ward-act-now-items.ts`) emits one category. */
const HOME_RETURN_REVIEW_CATEGORIES = 1;
/**
 * Overall review (20 Oct 2026): the daily check is a commitment the coordinator ticks off once a
 * day (`dailyCheckId`). It names a day, not a row, so no list ever emits it.
 */
const NON_ROW_CATEGORIES: readonly (keyof typeof INBOX_CATEGORIES)[] = ["daily_check"];
// D-189 item 9(a): `destination_unlawful` is still emitted by its own block, but only through
// `authorisationBlocksPlacement`, which is false for every ward until Q42 is signed, so no movement
// can reach it today. Its refusal is still walked below by id.
const DORMANT_CATEGORIES: readonly string[] = ["destination_unlawful"];
const ROW_CATEGORIES = Object.keys(INBOX_CATEGORIES).filter(
  (key) => !(NON_ROW_CATEGORIES as readonly string[]).includes(key),
);

/**
 * A real, valid, open fixture movement to spread from — same template and the same `Object.assign`
 * reason as `tests/ward-derivations.test.ts`'s `movementFrom` (a spread widens every overridden
 * field back to optional under TypeScript's spread-merge rules).
 */
const baseMovement = wardMovements.find((movement) => movement.id === "WF-002");
if (!baseMovement)
  throw new Error("Fixture movement WF-002 is required as a template for the inbox classification tests");

/** Mechanism review (1 Dec 2026), item 6: one ward closed to admissions, for `accepted_ward_closed`. */
const CLOSED_UNIT_ID = "fsh-older-adult";
function unitsWithOneClosed() {
  return allUnits().map((unit) => (unit.id === CLOSED_UNIT_ID ? { ...unit, isClosed: true } : unit));
}

function movementFrom(id: string, overrides: Partial<Movement>): Movement {
  return Object.assign({}, baseMovement, overrides, { id: id as Movement["id"] });
}

/**
 * ⚠️ **EVERY CATEGORY, INCLUDING THE TWO THE REAL FIXTURE LEAVES EMPTY.** Measured on 2026-09-06,
 * the seeded state emits only three of the five categories — no breached statutory form and no
 * unlawful destination exist in it. A classification test that ran only over the seed would
 * therefore never look at the two rows the whole safety property was written for. These injected
 * movements exist so all five are exercised; the seeded state is asserted separately below,
 * because it is the population the running app actually shows.
 */
function movementsCoveringEveryCategory(): Movement[] {
  return [
    // destination_unlawful — dormant under D-189 item 9(a): this movement at a flagged ward raises nothing.
    movementFrom("WF-T01", { legalStatus: "Involuntary inpatient", acceptedUnitId: "sjgs-adult-open" }),
    // legal_timing_breached — a form carrying a deadline already in the past.
    movementFrom("WF-T02", { legalForm: { code: "4A", kind: "transport", dueAt: NOW - 90 } }),
    // bed_pull_expired — a hold that has lapsed.
    movementFrom("WF-T03", { stage: "pulled", pullExpiresAt: NOW - 30 }),
    // destinations_declined — the real fixture movement that already carries five declines.
    wardMovements.find((movement) => movement.id === "WF-009")!,
    // no_eligible_bed — the real fixture movement for which no ward in its cohort can take or be referred
    // to (WF-009 has a ward that failed only a prior decline, so it does not raise this row).
    wardMovements.find((movement) => movement.id === "WF-308")!,
    // transport_awaiting_departure — a transport that has not set off, with an arrival time (26 Dec 2026, Q19).
    (() => {
      const base = wardMovements.find((movement) => movement.id === "WF-005")!;
      return { ...base, id: "WF-T14", transport: { ...base.transport!, estimatedAt: NOW + 30 } };
    })(),
    // transport_booking_estimate_passed (P068): a booked job whose booking estimate passed 13 minutes ago.
    (() => {
      const base = wardMovements.find((movement) => movement.id === "WF-005")!;
      return { ...base, id: "WF-T10", transport: { ...base.transport!, estimatedAt: NOW - 13 } };
    })(),
    // arrival_late (D-221): the same job more than the signed grace past its booking estimate.
    (() => {
      const base = wardMovements.find((movement) => movement.id === "WF-005")!;
      return { ...base, id: "WF-T11", transport: { ...base.transport!, estimatedAt: NOW - 90 } };
    })(),
    // transport_diverted (D-221): a collected journey diverted elsewhere, its bed still pulled.
    (() => {
      const base = wardMovements.find((movement) => movement.id === "WF-005")!;
      return {
        ...base,
        id: "WF-T12",
        stage: "moving" as const,
        transport: {
          ...base.transport!,
          diversion: { at: NOW - 5, by: "officer" as const, place: "Synthetic General ED", reason: "synthetic" },
        },
      };
    })(),
    // accepted_ward_closed (item 6): an accepted person whose accepting ward has closed to admissions.
    movementFrom("WF-T13", { stage: "accepted_awaiting_bed", acceptedUnitId: CLOSED_UNIT_ID, referredUnitIds: [] }),
    // Stream A, 9 Oct 2026: the three decision-target categories, each long past its default.
    movementFrom("WF-T04", {
      stage: "destination_review",
      referredAt: NOW - 600,
      referredUnitIds: ["rph-adult-secure"],
    }),
    movementFrom("WF-T05", {
      stage: "accepted_awaiting_bed",
      acceptedUnitId: "rph-adult-secure",
      acceptedAt: NOW - 600,
      referredUnitIds: [],
    }),
    movementFrom("WF-T06", {
      stage: "pulled",
      acceptedUnitId: "rph-adult-secure",
      referredUnitIds: [],
      stageChanges: [{ at: NOW - 600, to: "pulled", by: "ward" }],
    }),
    // The same three targets still running: their pending (countdown) categories.
    movementFrom("WF-T07", {
      stage: "destination_review",
      referredAt: NOW - 10,
      referredUnitIds: ["rph-adult-secure"],
    }),
    movementFrom("WF-T08", {
      stage: "accepted_awaiting_bed",
      acceptedUnitId: "rph-adult-secure",
      acceptedAt: NOW - 10,
      referredUnitIds: [],
    }),
    movementFrom("WF-T09", {
      stage: "pulled",
      acceptedUnitId: "rph-adult-secure",
      referredUnitIds: [],
      stageChanges: [{ at: NOW - 10, to: "pulled", by: "ward" }],
    }),
  ];
}

/** Every row any inbox builder emits: `buildActionInbox` (with the seeded planned admissions) plus the
 *  decision-target rows screens append. */
function allInboxRows(movements: Movement[]): InboxItem[] {
  return [
    ...buildActionInbox(movements, NOW, unitsWithOneClosed(), {
      ...recordsCoveringSupportNotifications(),
      plannedAdmissions: seedWardFlowState().plannedAdmissions,
    }),
    ...decisionTargetInboxItems(movements, NOW, defaultWardConfiguration()),
    // Audit A3-1 (13 Oct 2026): absent without leave on an order, from the stay's held bed.
    ...absenceInboxItems(absenceOnOrderRecords(), NOW),
    // Item 3 (30 Nov 2026 rulings): the same stay's typed return time passed, no absence recorded.
    ...leaveReturnPassedInboxItems(
      {
        ...absenceOnOrderRecords(),
        leaveBeds: [
          { ...absenceOnOrderRecords().leaveBeds[0]!, absentWithoutLeave: undefined, expectedReturn: NOW - 30 },
        ],
      },
      NOW,
    ),
    // Audit F-19: one person with two referrals still awaiting a ward answer.
    ...duplicateBedRequestInboxItems({
      movements: [],
      referrals: duplicateRequestRecords(),
      patients: seedWardFlowState().patients,
    }),
    ...bedMeetingActionInboxItems(meetingActionRecords(), NOW),
    // Audit M2 (14 Nov 2026): a Pull now nobody answered by its answer time.
    ...overduePullNowInboxItems(overduePullNowRecords(), NOW),
    // M11: a bed held for an accepted referral while the person is in a bed elsewhere.
    ...heldBedElsewhereInboxItems(heldBedElsewhereRecords()),
    // K9: a ward said yes to Ask wards and the bed is not pulled (the seeded state holds several).
    ...bedAgreedPullInboxItems({ movements: seedWardFlowState().movements, units: allUnits(), referrals: [] }),
    // R-HOME-10: a referral silent for the 4 hour reminder, and a leave bed held for the 24 hour prompt.
    ...silentWardReminderInboxItems(
      { units: allUnits(), configuration: defaultWardConfiguration(), referrals: silentReferralRecords() },
      NOW,
    ),
    ...leaveBedReminderInboxItems(
      {
        units: allUnits(),
        leaveBeds: [
          { ...absenceOnOrderRecords().leaveBeds[0]!, absentWithoutLeave: undefined, confirmedAt: NOW - 24 * 60 },
        ],
      },
      NOW,
    ),
    // R2-3-8: a home service review day that ended yesterday.
    ...homeReturnReviewInboxItems(
      {
        admissions: seedWardFlowState().admissions,
        homeServiceReturns: [
          {
            admissionId: "AD-RPHS-18",
            homeHospital: "BUN",
            requestedAt: NOW - 3 * 24 * 60,
            requestedBy: "coordinator",
            prerequisites: [],
            nextReviewAt: NOW - 24 * 60,
          },
        ],
      },
      NOW,
    ),
    // Clinical sitting 26 Dec 2026, Q19: no ward asked and no arrival time in the seed, and a booking no crew took.
    ...stuckRowItems({ movements: stuckMovements(), units: allUnits() }, NOW),
    // REG-31, BL-31 and PJ-13: every ward's reminders from the seed, and a delivered person not checked in.
    ...nurseInChargeItems(nurseInChargeRecords(), NOW),
    // Same sitting, Q9 and Q10: a typed end time soon and near, for the form on file and a replaced one.
    ...legalEndInboxItems({ movements: formEndMovements(), configuration: defaultWardConfiguration() }, NOW),
  ];
}

function stuckMovements(): Movement[] {
  const booked = wardMovements.find((movement) => movement.id === "WF-005")!;
  return [
    ...seedWardFlowState().movements,
    { ...booked, id: "WF-T15", transport: { ...booked.transport!, bookedAt: NOW - 24 * 60, acceptedAt: undefined } },
    // No treatment order made while a bed is pulled.
    {
      ...booked,
      id: "WF-T21",
      stage: "handover_ready",
      closure: undefined,
      examination: { at: NOW - 30, recordedAt: NOW - 30, outcome: "revoked", by: "ed" } as Movement["examination"],
    },
  ];
}

function nurseInChargeRecords() {
  const seed = seedWardFlowState();
  const collected = seed.movements.find((movement) => movement.stage === "moving" && movement.transport)!;
  return {
    ...seed,
    movements: [{ ...collected, transport: { ...collected.transport!, arrivedAt: NOW - 5, diversion: undefined } }],
    ownWardIds: allUnits().map((unit) => unit.id),
  };
}

function formEndMovements(): Movement[] {
  const form = (dueAt: number) => ({ code: "4A" as const, kind: "transport" as const, dueAt });
  const replaced = (id: string, dueAt: number) =>
    movementFrom(id, {
      legalForm: { ...form(NOW + 24 * 60), code: "4C", earlierForms: [{ ...form(dueAt), at: NOW - 60, by: "ed" }] },
    });
  return [
    movementFrom("WF-T16", { legalForm: form(NOW + 120) }),
    movementFrom("WF-T17", { legalForm: form(NOW + 30) }),
    replaced("WF-T18", NOW + 120),
    replaced("WF-T19", NOW + 30),
    replaced("WF-T20", NOW - 30),
  ];
}

/** Seed referrals still awaiting a ward answer, asked a day ago. */
function silentReferralRecords() {
  return duplicateRequestRecords().map((referral) => ({
    ...referral,
    raisedAt: NOW - 24 * 60,
    destinations: referral.destinations.map((arm) => ({ ...arm, referredAt: NOW - 24 * 60 })),
  }));
}

/** A Pull now raised 20 minutes ago on a seed journey, with no asked ward answering (audit M2). */
function overduePullNowRecords() {
  const raised = wardFlowReducer(seedWardFlowState(), {
    type: "RAISE_PULL_NOW",
    role: "coordinator",
    now: NOW - 20,
    movementId: "WF-003",
  });
  return { movements: raised.movements, units: raised.units, broadcastAlerts: raised.broadcastAlerts };
}

/** A seed referral's accepted ward arm holding bed 1, and its person in a bed at another ward. */
function heldBedElsewhereRecords() {
  const seed = seedWardFlowState();
  const referral = seed.referrals.find(
    (candidate) =>
      candidate.patientId !== undefined &&
      candidate.destinations.some(
        (arm) => arm.destination.kind === "psychiatric_ward" && arm.state === "accepted" && arm.acceptedUnitId,
      ),
  )!;
  const heldAt = referral.destinations.find((arm) => arm.state === "accepted")!.acceptedUnitId!;
  const stay = seed.admissions.find((admission) => admission.state === "occupied" && admission.unitId !== heldAt)!;
  return {
    ...seed,
    referrals: seed.referrals.map((candidate) =>
      candidate === referral
        ? {
            ...candidate,
            destinations: candidate.destinations.map((arm) =>
              arm.state === "accepted" ? { ...arm, heldBedNumber: 1 } : arm,
            ),
          }
        : candidate,
    ),
    admissions: [
      ...seed.admissions,
      { ...stay, id: "AD-held-elsewhere", patientId: referral.patientId!, referralId: null, movementId: null },
    ],
  };
}

/** One open action agreed at the bed meeting, on a seed bed request. */
function meetingActionRecords() {
  const seed = seedWardFlowState();
  const [first, ...rest] = seed.movements;
  return {
    movements: [
      {
        ...first!,
        meetingActions: [
          { kind: "book_transport" as const, owner: "coordinator" as const, dueAt: NOW + 60, recordedAt: NOW },
        ],
      },
      ...rest,
    ],
    units: allUnits(),
    admissions: seed.admissions,
  };
}

/** Two seed referrals pointed at one person, each still awaiting a ward answer (audit F-19). */
function duplicateRequestRecords() {
  const seed = seedWardFlowState();
  const person = seed.patients[0]?.id;
  const base = seed.referrals.find((referral) =>
    referral.destinations.some((addressing) => addressing.destination.kind === "psychiatric_ward"),
  );
  if (person === undefined || base === undefined) throw new Error("the seed has no patient or ward referral");
  return ["R-dup-a", "R-dup-b"].map((id, index) => ({
    ...base,
    id,
    patientId: person,
    raisedAt: NOW - 60 + index,
    destinations: base.destinations.map((addressing) => ({
      ...addressing,
      state: "queued" as const,
      withdrawnAt: undefined,
    })),
  }));
}

/** One occupied stay of a person on an order, recorded absent without leave. */
function absenceOnOrderRecords() {
  const seed = seedWardFlowState();
  const stay = seed.admissions.find((admission) => admission.state === "occupied")!;
  const patient = seed.patients.find((candidate) => candidate.id === stay.patientId);
  return {
    leaveBeds: [
      {
        id: "LB-T01",
        unitId: stay.unitId,
        admissionId: stay.id,
        expectedReturn: NOW + 60,
        confirmedAt: NOW - 30,
        confirmedBy: "Ward",
        absentWithoutLeave: { since: NOW - 30, steps: [] },
      },
    ],
    admissions: [{ ...stay, movementId: null }],
    movements: [],
    patients: patient ? [{ ...patient, legalStatus: "Involuntary inpatient" }] : [],
    referrals: seed.referrals,
    units: allUnits(),
  };
}

/**
 * The two carer, PSP and MHAS categories (9 Oct 2026) come from the whole record, not the open
 * movements: an involuntary arrival completed an hour ago, and the seed's involuntary discharge.
 */
function recordsCoveringSupportNotifications() {
  const seed = seedWardFlowState();
  const arrived = movementFrom("WF-T04", {
    legalStatus: "Involuntary inpatient",
    stage: "arrived",
    closure: { at: NOW - 60, outcome: "arrived", reason: "Synthetic arrival" },
  });
  return {
    movements: [...seed.movements, arrived],
    admissions: seed.admissions,
    patients: seed.patients,
    referrals: seed.referrals,
    supportNotifications: [],
  };
}

/**
 * Categories whose rows a producer module builds and \`buildActionInbox\` appends, so the source
 * scan below finds their blocks in that module rather than in \`buildActionInbox\` itself.
 */
const DELEGATED_PRODUCERS: ReadonlyArray<{ call: string; file: string; fn: string; categories: number }> = [
  {
    call: "supportNotificationInboxItems(",
    file: "src/components/ward-management/ward-support-notifications.ts",
    fn: "export function supportNotificationInboxItems",
    // Its one block emits both categories, chosen by occasion: arrival (admission or transfer) and
    // discharge. The runtime test above proves each is reached.
    categories: 2,
  },
];

function categoryKeyOf(item: InboxItem): string | undefined {
  return Object.entries(INBOX_CATEGORIES).find(([, entry]) => item.id.startsWith(entry.idPrefix))?.[0];
}

describe("every action-inbox category is classified as a fact or a commitment", () => {
  /**
   * 🔴 **THE ENUMERATION, DERIVED FROM THE CODE RATHER THAN FROM A LIST WRITTEN HERE.** The rows
   * come from `buildActionInbox` itself and the categories from `INBOX_CATEGORIES`; nothing in this
   * test names a category. A sixth category added to the builder emits rows whose id matches no
   * table prefix, so `categoryKeyOf` returns `undefined` and this goes red until somebody has
   * decided what kind of thing the new row is — which is the point.
   */
  it("gives every row a kind, and every row's kind is the one its category declares", () => {
    // The seeded planned admissions include one past its expected arrival (stream D), which is the
    // only producer of the planned-arrival category.
    const items = allInboxRows(movementsCoveringEveryCategory());

    // ANTI-VACUITY. Without this the whole test passes over an empty array — the enumeration
    // "silently returning nothing" failure. Five categories, at least one row each.
    expect(items.length, "the injected movements no longer populate the inbox at all").toBeGreaterThanOrEqual(
      ROW_CATEGORIES.length - DORMANT_CATEGORIES.length,
    );

    const unclassified = items.filter((item) => categoryKeyOf(item) === undefined);
    expect(
      unclassified.map((item) => item.id),
      "a row whose id matches no INBOX_CATEGORIES prefix is a category nobody has classified",
    ).toEqual([]);

    for (const item of items) {
      const key = categoryKeyOf(item) as keyof typeof INBOX_CATEGORIES;
      expect(KINDS, `${item.id} carries a kind outside the union`).toContain(item.kind);
      // The row and the reducer's refusal must classify identically. Two lists that agree today
      // is exactly the drift this asserts away: both read the same table entry.
      expect(item.kind, `${item.id} disagrees with INBOX_CATEGORIES.${key}`).toBe(INBOX_CATEGORIES[key].kind);
      expect(inboxItemKindOf(item.id), `${item.id} is classified differently by id than by row`).toBe(item.kind);
    }

    // ANTI-VACUITY, second half: every category in the table was actually reached. A table entry
    // no row can produce would otherwise sit here unexercised, and a category deleted from the
    // builder while its entry remained would pass silently.
    const covered = new Set(items.map((item) => categoryKeyOf(item)));
    expect([...covered].sort()).toEqual(ROW_CATEGORIES.filter((key) => !DORMANT_CATEGORIES.includes(key)).sort());
  });

  /**
   * ⚠️ **THE ROT GUARD, AND IT READS THE SOURCE BECAUSE NOTHING ELSE CAN SEE A CATEGORY THAT WAS
   * NEVER GIVEN A TABLE ENTRY.** The runtime test above catches a new category only when the
   * fixture happens to populate it; two of the five are empty on the real seed, so "a category
   * exists but nothing triggers it" is a real state this inbox has been in for months. Counting the
   * `items.push({` blocks inside `buildActionInbox` catches it the moment it is written.
   */
  it("has exactly one INBOX_CATEGORIES entry per row-emitting block in buildActionInbox", () => {
    const source = readFileSync(DERIVATIONS, "utf8");
    const start = source.indexOf("export function buildActionInbox");
    expect(start, "buildActionInbox is no longer declared where this guard looks for it").toBeGreaterThan(-1);
    const end = source.indexOf("\n}", source.indexOf("return items;", start));
    expect(end).toBeGreaterThan(start);
    const body = source.slice(start, end);

    const pushes = body.match(/items\.push\(\{/g) ?? [];
    // Anti-vacuity on the scan itself: a body that matched nothing would agree with an empty table.
    expect(pushes.length, "the scan found no row-emitting blocks — it is measuring the wrong text").toBeGreaterThan(0);
    // A delegated producer counts only while buildActionInbox still calls it and it still emits.
    let delegated = 0;
    for (const producer of DELEGATED_PRODUCERS) {
      expect(body, `buildActionInbox no longer calls ${producer.call}`).toContain(producer.call);
      const producerSource = readFileSync(producer.file, "utf8");
      const producerStart = producerSource.indexOf(producer.fn);
      expect(producerStart, `${producer.fn} is no longer where this guard looks`).toBeGreaterThan(-1);
      const producerBody = producerSource.slice(
        producerStart,
        producerSource.indexOf("\n}", producerSource.indexOf("return items;", producerStart)),
      );
      expect(producerBody, `${producer.fn} no longer emits rows`).toMatch(/items\.push\(\{/);
      delegated += producer.categories;
    }
    // The decision-target categories are emitted by `decisionTargetInboxItems`, one per step.
    const targetCategories = DECISION_TARGET_STEPS.flatMap((entry) => [entry.category, entry.pendingCategory]);
    expect(targetCategories.every((key) => key in INBOX_CATEGORIES)).toBe(true);
    expect(
      pushes.length + delegated,
      "buildActionInbox emits a number of categories that INBOX_CATEGORIES does not account for",
    ).toBe(
      ROW_CATEGORIES.length -
        targetCategories.length -
        ABSENCE_CATEGORIES -
        DUPLICATE_CATEGORIES -
        MEETING_ACTION_CATEGORIES -
        PULL_NOW_CATEGORIES -
        HELD_ELSEWHERE_CATEGORIES -
        BED_AGREED_CATEGORIES -
        TIMED_REMINDER_CATEGORIES -
        STUCK_ROW_CATEGORIES -
        FORM_END_CATEGORIES -
        NURSE_IN_CHARGE_CATEGORIES -
        HOME_RETURN_REVIEW_CATEGORIES,
    );
  });

  /**
   * 🔴 **THE ANTI-VACUITY ASSERTION THE BRIEF ASKED FOR, IN THE ONLY HONEST FORM AVAILABLE.**
   *
   * The brief required BOTH kinds to be non-empty in the seeded state. They are not, and forcing
   * that would have meant classifying a row as a commitment to make a test pass — the exact failure
   * this task exists to prevent. What it was guarding against was a classification that made
   * everything a commitment, or an enumeration that measured nothing; both are caught here instead:
   * the seeded inbox is non-empty, and every row in it is a fact, so flipping the table wholesale to
   * `"commitment"` goes red on this line rather than passing quietly.
   *
   * ⚠️ **THIS DOES NOT ASSERT THAT NO COMMITMENT MAY EVER EXIST.** It asserts what today's seed
   * holds. When a genuine commitment category is added, this reads `factRows > 0 && commitmentRows
   * >= 0` — so widen the second half then, and do not weaken the first.
   */
  it("the seeded state really contains fact rows — the refusal below is not tested over an empty list", () => {
    const state = seedWardFlowState();
    const items = buildActionInbox(state.movements, NOW, state.units);

    expect(items.length, "the seeded state produces no inbox rows at all").toBeGreaterThan(0);
    const factRows = items.filter((item) => item.kind === "fact");
    expect(factRows.length, "no fact rows in the seed leaves the completion refusal untested").toBeGreaterThan(0);

    /*
     * 🔴 **THE TWO THAT CAN NEVER BE ANYTHING BUT FACTS, PINNED SO NO LATER RULING CAN MOVE THEM.**
     * The other three are the owner's to classify; a breached statutory form and a placement the
     * Mental Health Act does not authorise are not. Asserted against the table rather than against
     * today's rows, because both categories are empty on this fixture — an assertion over the
     * seeded rows alone would pass over nothing at all, which is how a category with no current
     * population goes unguarded (this inbox has been in that state for months).
     *
     * ⚠️ A blanket "the seed contains no commitments" was written here first and removed: it would
     * go red the day the owner correctly rules one of the two provisional categories a commitment,
     * which is a guard reddening on the work it exists to permit.
     */
    expect(INBOX_CATEGORIES.legal_timing_breached.kind).toBe("fact");
    expect(INBOX_CATEGORIES.destination_unlawful.kind).toBe("fact");
  });
});

describe("COMPLETE_INBOX_ITEM refuses a fact", () => {
  /**
   * 🔴 **THE SAFETY PROPERTY: nobody may silence a live legal breach by ticking a box.**
   *
   * Every row the real seeded state shows a coordinator, one at a time — not one representative
   * row, because a refusal that fires on the first category and not the fourth would look identical
   * to this test if it only checked one.
   */
  it("refuses every fact row the seeded state actually shows, and records nothing against it", () => {
    const state = seedWardFlowState();
    const items = buildActionInbox(state.movements, NOW, state.units).filter((item) => item.kind === "fact");
    expect(items.length, "no fact rows to refuse — this test would pass over nothing").toBeGreaterThan(0);

    for (const item of items) {
      const next = wardFlowReducer(state, {
        type: "COMPLETE_INBOX_ITEM",
        role: "coordinator",
        now: NOW,
        inboxItemId: item.id,
      });
      expect(next.rejections, `${item.id} was ticked off despite stating a live fact`).toHaveLength(1);
      expect(next.rejections[0].reason).toContain("live fact");
      expect(next.inboxCompletions[item.id]).toBeUndefined();
    }
  });

  /**
   * The two categories the seed leaves empty are the two the safety property was written for — a
   * breached statutory form and an unlawful destination. Injected, because a guard that never walks
   * them is a guard that has never been tested on the case that matters.
   */
  it("refuses the breached-form and unlawful-destination rows, which the real seed never produces", () => {
    const state = seedWardFlowState();
    const injected = movementsCoveringEveryCategory();
    const items = buildActionInbox(injected, NOW, allUnits()).filter(
      (item) =>
        item.id.startsWith(INBOX_CATEGORIES.legal_timing_breached.idPrefix) ||
        item.id.startsWith(INBOX_CATEGORIES.destination_unlawful.idPrefix),
    );
    // D-189 item 9(a): the unlawful-destination row is not raised while authorisation is not stated,
    // so its id is refused directly as well.
    expect(items.map((item) => item.id).sort()).toEqual(["legal-WF-T02"]);

    for (const item of [...items, { id: `${INBOX_CATEGORIES.destination_unlawful.idPrefix}WF-T01` }]) {
      const next = wardFlowReducer(state, {
        type: "COMPLETE_INBOX_ITEM",
        role: "coordinator",
        now: NOW,
        inboxItemId: item.id,
      });
      expect(next.rejections, `${item.id} was ticked off`).toHaveLength(1);
      expect(next.inboxCompletions[item.id]).toBeUndefined();
    }
  });

  /**
   * ⚠️ **FAILS CLOSED.** An id no category claims cannot be ticked off either — otherwise a sixth
   * category added without a table entry would be silently completable, and the enumeration test
   * above would be the only thing standing between that and a coordinator ticking away a breach.
   */
  it("refuses an id no category claims, rather than letting an unclassified row through", () => {
    const state = seedWardFlowState();
    const next = wardFlowReducer(state, {
      type: "COMPLETE_INBOX_ITEM",
      role: "coordinator",
      now: NOW,
      inboxItemId: "some-future-category-WF-001",
    });
    expect(next.rejections).toHaveLength(1);
    expect(next.rejections[0].reason).toContain("not a classified inbox category");
    expect(inboxItemKindOf("some-future-category-WF-001")).toBeUndefined();
  });

  /**
   * ACKNOWLEDGEMENT IS THE THING A FACT DOES HAVE. The refusal above would be a removal of function
   * rather than a safeguard if it left a coordinator with no way to say "I am on this" — so the
   * same row that cannot be completed is asserted here to be acknowledgeable, and the row is
   * asserted to survive the acknowledgement unchanged.
   */
  it("still lets a coordinator acknowledge the fact it refuses to let them tick off", () => {
    const state = seedWardFlowState();
    const before = buildActionInbox(state.movements, NOW, state.units);
    const fact = before.find((item) => item.kind === "fact");
    expect(fact, "no fact row to acknowledge").toBeDefined();

    const next = wardFlowReducer(state, {
      type: "ACKNOWLEDGE_INBOX_ITEM",
      role: "coordinator",
      now: NOW,
      inboxItemId: fact!.id,
    });
    expect(next.rejections).toEqual([]);
    expect(next.inboxAcknowledgements[fact!.id]).toHaveLength(1);
    expect(buildActionInbox(next.movements, NOW, next.units)).toEqual(before);
  });
});

/**
 * Item 20, owner decision 2026-09-17: the "Multiple destinations declined" row used to ignore
 * acceptance entirely — `movement.declines.length >= PARALLEL_REFERRAL_CAP` alone, with no check
 * on `acceptedUnitId`. A movement declined by three wards and then accepted by a fourth kept
 * warning the coordinator to widen a search that was already over.
 */
describe("destinations_declined respects acceptance (item 20)", () => {
  function decline(unitId: string, at: number): Decline {
    return { unitId, at, reason: "no_suitable_bed" };
  }

  it("raises no row for a movement that has since been accepted, even with the cap of declines on record", () => {
    const accepted = movementFrom("WF-T-RA2-01", {
      referredUnitIds: [],
      acceptedUnitId: "bty-adult-secure",
      declines: [
        decline("rph-adult-secure", NOW - 90),
        decline("fsh-adult-secure", NOW - 60),
        decline("gry-adult-secure", NOW - 30),
      ],
    });

    const items = buildActionInbox([accepted], NOW, allUnits());
    expect(
      items.find((item) => item.movementId === "WF-T-RA2-01"),
      "an accepted movement should raise no inbox row at all here — nothing is unresolved",
    ).toBeUndefined();
  });

  it("control: the same three declines with nothing accepted still raise the row", () => {
    const stillOpen = movementFrom("WF-T-RA2-02", {
      referredUnitIds: [],
      declines: [
        decline("rph-adult-secure", NOW - 90),
        decline("fsh-adult-secure", NOW - 60),
        decline("gry-adult-secure", NOW - 30),
      ],
    });

    const items = buildActionInbox([stillOpen], NOW, allUnits());
    const row = items.find((item) => item.movementId === "WF-T-RA2-02");
    expect(row?.id, "the control must still raise the row, or the exclusion above proves nothing").toBe(
      `${INBOX_CATEGORIES.destinations_declined.idPrefix}WF-T-RA2-02`,
    );
  });
});

describe("bed_pull_expired uses the same expiry boundary as the delay view", () => {
  const rowFor = (id: string, pullExpiresAt: number) =>
    buildActionInbox([movementFrom(id, { stage: "pulled", pullExpiresAt })], NOW, allUnits()).find(
      (item) => item.movementId === id,
    );

  // Audit L2, D-210 (Josh, 14 Nov 2026): the one clock rule. A hold runs out once the clock is past
  // its minute, the same minute a legal form's time passes; the delay view reads the same rule.
  it("raises the row the minute after the hold's end, as a legal breach is raised", () => {
    expect(rowFor("WF-T-BP-02", NOW - 1)?.id).toBe(`${INBOX_CATEGORIES.bed_pull_expired.idPrefix}WF-T-BP-02`);
  });

  it("control: a hold with time left, or at its own end minute, raises no expiry row", () => {
    expect(rowFor("WF-T-BP-01", NOW)).toBeUndefined();
    expect(rowFor("WF-T-BP-03", NOW + 1)).toBeUndefined();
  });
});
