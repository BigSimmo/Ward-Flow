import { describe, expect, it } from "vitest";

import {
  adjustSexMix,
  eligibility,
  genderEligibility,
  legalStatusMismatchWarning,
  referralEligibility,
  requiresAuthorisedDestination,
  sexDesignationAccepts,
  wardAddressings,
} from "../src/components/ward-management/ward-eligibility";
import type { LegalStatus, Movement, Referral, Unit } from "../src/components/ward-management/ward-model";
import { NOW_ANCHOR, unitById } from "../src/components/ward-management/ward-sites";

import { FIXTURE_HISTORY } from "./helpers/ward-referral-history";
import { GENERAL_OBSERVATION, observationAt } from "../src/components/ward-management/ward-observation";
const NOW = 10 * 60 + 42;

function unit(overrides: Partial<Unit> = {}): Unit {
  return {
    id: "u-test",
    siteCode: "RPH",
    name: "Test Unit",
    cohort: "Adult",
    // Wholly open by default — 0 locked beds, so `lockedBedsFree` is always 0 unless a test
    // overrides `lockedBeds`/`allocatableLocked` to build a locked or mixed ward.
    lockedBeds: 0,
    authorised: true,
    beds: 20,
    empty: { value: 3, source: "feed", confirmedAt: NOW - 2, staleAfterMinutes: 15 },
    allocatable: { value: 2, source: "ward", confirmedAt: NOW - 10, staleAfterMinutes: 120 },
    allocatableLocked: 0,
    held: 0,
    blocked: 0,
    sexMix: { Female: 10, Male: 8 },
    speciallingCapacity: 1,
    highAcuityCapacity: 1,
    sexDesignation: "Undesignated",
    forensic: false,
    ...overrides,
  };
}

function movement(overrides: Partial<Movement> = {}): Movement {
  return {
    id: "WF-001",
    originEdId: "ed-rph",
    openedAt: NOW - 300,
    flaggedUrgent: false,
    urgency: 2,
    cohort: "Adult",
    security: "Open",
    sex: "Female",
    observation: GENERAL_OBSERVATION,
    highAcuity: false,
    legalStatus: "Voluntary",
    statusChanges: [],
    urgencyChanges: [],
    overrides: [],
    stage: "destination_review",
    owner: "Bed coordinator",
    referredUnitIds: [],
    declines: [],
    blocker: "No blocker",
    withdrawnReferrals: [],
    unwinds: [],
    stageChanges: [],
    ...overrides,
  };
}

/**
 * A minimal ward referral, for the one cross-function test below that checks `eligibility` and
 * `referralEligibility` agree. Deliberately not shared with `ward-referral-matching.test.ts`'s own
 * `referral()` factory — that file's subject is which beds accept whom across many referral
 * shapes; this file's subject is the movement path, and this single fixture exists only to prove
 * the two paths give the same forensic verdict for the same bed, not to re-test referral matching.
 */
function referral(overrides: Partial<Omit<Referral, "destinations">> = {}): Referral {
  return {
    id: "RF-TEST",
    ageBand: "Adult",
    destinations: [
      {
        destination: {
          kind: "psychiatric_ward",
          sex: "Male",
          secureBedNeeded: true,
          involuntaryBedNeeded: false,
          highAcuityNursingNeeded: false,
        },
        state: "queued",
      },
    ],
    homeRegion: "Perth Metropolitan",
    suburb: { kind: "named", name: "Armadale" },
    source: "community",
    raisedAt: NOW - 30,
    urgency: 2,
    originSiteCode: "RPH",
    transportNeeded: false,
    ...FIXTURE_HISTORY,
    ...overrides,
  };
}

describe("authorisation", () => {
  it("requires an authorised destination for every non-voluntary status", () => {
    expect(requiresAuthorisedDestination("Voluntary")).toBe(false);
    expect(requiresAuthorisedDestination("Referred for psychiatric examination")).toBe(true);
    expect(requiresAuthorisedDestination("Detained awaiting examination")).toBe(true);
    expect(requiresAuthorisedDestination("Involuntary inpatient")).toBe(true);
  });

  // D-189 items 8(a) and 9(a): every ward's authorisation is "not stated" until Q42 is signed, so a
  // unit the sample data flags false no longer blocks. The gate is information only and marks the need.
  it("D-189: does not block a detained patient at a unit flagged false, and marks the need", () => {
    const verdict = eligibility(
      movement({ legalStatus: "Detained awaiting examination" }),
      unit({ authorised: false }),
      NOW,
    );
    expect(verdict.gates.find((gate) => gate.gate === "authorisation")).toEqual({
      gate: "authorisation",
      pass: true,
      info: true,
      need: true,
      detail: "Involuntary admissions: not stated",
      authorisation: "not_stated",
    });
  });

  it("treats unknown-status movements as needing an involuntary-capable bed (D-69), as information", () => {
    const verdict = eligibility(
      // A movement whose legal status never arrived. Cast deliberately: the point of the
      // test is the runtime fail-safe, not the type system.
      movement({ legalStatus: undefined as unknown as LegalStatus }),
      unit({ authorised: false }),
      NOW,
    );
    expect(verdict.gates.find((gate) => gate.gate === "authorisation")).toMatchObject({ pass: true, need: true });
  });
});

describe("clinical and operational gates", () => {
  it("keeps ward and community referral destinations distinct", () => {
    const request = referral();
    const ward = request.destinations[0]!;
    const community: Referral["destinations"][number] = {
      destination: { kind: "community_team", teamName: "Albany Community Mental Health" },
      state: "queued",
    };
    expect(wardAddressings({ ...request, destinations: [community, ward] })).toEqual([ward]);
  });

  it("warns only when the accepted bed need disagrees with the chosen legal status", () => {
    expect(legalStatusMismatchWarning(false, "Voluntary")).toBeNull();
    expect(legalStatusMismatchWarning(true, "Voluntary")).toContain("Check legal status");
  });

  it("keeps occupancy above or at zero and limits a change to the named count", () => {
    const mix = { Female: 0, Male: 1 };
    expect(adjustSexMix(mix, "Female", -1)).toEqual(mix);
    expect(adjustSexMix(mix, "Female", 1)).toEqual({ Female: 1, Male: 1 });
  });

  it("retains the undesignated compatibility for both recorded sexes and non-binary gender", () => {
    expect(sexDesignationAccepts("Undesignated", "Female")).toBe(true);
    expect(sexDesignationAccepts("Undesignated", "Male")).toBe(true);
    expect(genderEligibility({ gender: "Non-binary" }, unit()).pass).toBe(true);
    expect(genderEligibility({ gender: "Non-binary" }, unit({ sexDesignation: "Female only" })).pass).toBe(false);
  });

  it("refuses a cohort mismatch", () => {
    const verdict = eligibility(movement({ cohort: "Older adult" }), unit({ cohort: "Adult" }), NOW);
    const cohortGate = verdict.gates.find((gate) => gate.gate === "cohort");
    expect(cohortGate?.pass).toBe(false);
    // Grammar: "an older adult movement", never "a older adult movement".
    expect(cohortGate?.detail).toContain("an older adult movement");
  });

  it("gives the cohort gate a different detail string on pass than on fail", () => {
    const failing = eligibility(movement({ cohort: "Older adult" }), unit({ cohort: "Adult" }), NOW);
    const passing = eligibility(movement({ cohort: "Adult" }), unit({ cohort: "Adult" }), NOW);
    const failDetail = failing.gates.find((gate) => gate.gate === "cohort")?.detail;
    const passDetail = passing.gates.find((gate) => gate.gate === "cohort")?.detail;
    expect(failDetail).not.toBe(passDetail);
  });

  it("gives the security gate a different detail string on pass than on fail", () => {
    const failing = eligibility(movement({ security: "Secure" }), unit(), NOW);
    const passing = eligibility(movement({ security: "Open" }), unit(), NOW);
    const failGate = failing.gates.find((gate) => gate.gate === "security");
    const passGate = passing.gates.find((gate) => gate.gate === "security");
    expect(failGate?.pass).toBe(false);
    expect(passGate?.pass).toBe(true);
    expect(failGate?.detail).not.toBe(passGate?.detail);
  });

  it("gives a soft advisory pass when the ward cannot staff the required specialling", () => {
    const verdict = eligibility(
      movement({ observation: observationAt("within_sight") }),
      unit({ speciallingCapacity: 0 }),
      NOW,
    );
    const gate = verdict.gates.find((g) => g.gate === "specialling");
    expect(gate?.pass).toBe(true);
    expect(gate?.detail).toContain("additional shift staffing required upon admission");
  });

  /**
   * 🔴 **ADDED 2026-09-06 BECAUSE THIS FILE DID NOT TEST THE GATE ITS OWN MODULE IS NAMED FOR.**
   *
   * Measured, not suspected: blinding `sameSexOccupants` in `ward-eligibility.ts` to `0` reddened
   * **22 tests across `ward-flow-reducer`, `ward-pull-admission-lifecycle` and `ward-scenarios` —
   * and NOT this file.** The property was safe; **the naming was the trap.** Somebody editing
   * `ward-eligibility.ts` runs `ward-eligibility.test.ts`, sees green, and believes they are
   * covered. That is a narrower check standing in for a wider one and its silence read as evidence.
   *
   * ⚠️ **THE 22 WERE NOT MOVED HERE AND MUST NOT BE.** They exercise the gate through the reducer,
   * which is the truer test — a refusal a coordinator actually meets. This is a SECOND, independent
   * catcher at the module boundary, not a restatement of them.
   *
   * **The gate's real condition is a disjunction, so one direction proves nothing.**
   * `pass: sameSexOccupants > 0 || unit.allocatable.value > 1` — mixing is acceptable when somebody
   * of this person's sex is already on the ward, OR when more than one bed is free so the ward is
   * not being committed to a single-occupant mix. Each arm is exercised alone below, with the other
   * arm held false, or a change to either would be invisible.
   */
  it("refuses a lone-occupant sex mix, and accepts it by EITHER of the two things that make it safe", () => {
    const female = movement({ sex: "Female" });

    // Neither arm holds: nobody of her sex on the ward, and only one bed free.
    const refused = eligibility(
      female,
      unit({
        sexMix: { Female: 0, Male: 8 },
        allocatable: { value: 1, source: "ward", confirmedAt: NOW - 10, staleAfterMinutes: 120 },
      }),
      NOW,
    );
    const refusedGate = refused.gates.find((gate) => gate.gate === "sex_mix");
    expect(refusedGate?.pass, "a lone-occupant sex mix was accepted").toBe(false);
    expect(refusedGate?.detail, "the refusal does not say which of the two things is missing").toMatch(
      /No same-sex occupants/u,
    );

    // Arm one alone: same-sex occupants present, still only one bed free.
    const byOccupants = eligibility(
      female,
      unit({
        sexMix: { Female: 10, Male: 8 },
        allocatable: { value: 1, source: "ward", confirmedAt: NOW - 10, staleAfterMinutes: 120 },
      }),
      NOW,
    );
    const occupantsGate = byOccupants.gates.find((gate) => gate.gate === "sex_mix");
    expect(occupantsGate?.pass, "existing same-sex occupants no longer make a mix acceptable").toBe(true);
    expect(occupantsGate?.detail, "the pass does not name the occupants it relied on").toMatch(/10 female occupants/u);

    // Arm two alone: nobody of her sex, but more than one bed free.
    const byBeds = eligibility(
      female,
      unit({
        sexMix: { Female: 0, Male: 8 },
        allocatable: { value: 2, source: "ward", confirmedAt: NOW - 10, staleAfterMinutes: 120 },
      }),
      NOW,
    );
    expect(
      byBeds.gates.find((gate) => gate.gate === "sex_mix")?.pass,
      "more than one free bed no longer makes a mix acceptable",
    ).toBe(true);
  });

  it("refuses a unit that has already declined this movement", () => {
    const declined = movement({ declines: [{ unitId: "u-test", at: NOW - 60, reason: "no_suitable_bed" }] });
    const verdict = eligibility(declined, unit(), NOW);
    expect(verdict.gates.find((gate) => gate.gate === "prior_decline")?.pass).toBe(false);
  });

  it("does not count a wait list answer that still stands (No suitable bed) as a decline (A9-05)", () => {
    const waitlisted = movement({
      referredUnitIds: ["u-test"],
      waitlistedUnitIds: ["u-test"],
      declines: [{ unitId: "u-test", at: NOW - 60, reason: "no_suitable_bed" }],
    });
    const verdict = eligibility(waitlisted, unit(), NOW);
    expect(verdict.gates.find((gate) => gate.gate === "prior_decline")?.pass).toBe(true);
  });

  it("drops a unit whose allocatable figure has gone stale rather than showing it hopefully", () => {
    const stale = unit({
      allocatable: { value: 4, source: "ward", confirmedAt: NOW - 200, staleAfterMinutes: 120 },
    });
    const verdict = eligibility(movement(), stale, NOW);
    expect(verdict.gates.find((gate) => gate.gate === "capacity_freshness")?.pass).toBe(false);
  });

  it("passes every gate for a well-matched voluntary movement", () => {
    const verdict = eligibility(movement(), unit(), NOW);
    expect(verdict.eligible).toBe(true);
    expect(verdict.gates.every((gate) => gate.pass)).toBe(true);
  });
});

/**
 * The ward's own sex designation, on the MOVEMENT path.
 *
 * `referralEligibility` has gated on `unit.sexDesignation` since Phase 7; `eligibility` never
 * did, so a Female Adult movement needing a Secure bed was returned as eligible for
 * `fsh-adult-secure` — the network's Male-only Secure bed — because every gate the movement path
 * builds passed. `sex_mix` is not a substitute and is deliberately left exactly as it was: it
 * asks whether mixing sexes is acceptable given who is ALREADY on the ward, and passes for
 * either sex whenever more than one bed is free. Designation is a property of the bed; mix is a
 * property of its occupants. Both must hold.
 */
/**
 * 🔴 RENAMED FROM "sex designation, on the movement path", T10 (item 8, owner answer 17 September
 * 2026): the gate now reads `movement.gender` — recorded AT REFERRAL — never `movement.sex`. Every
 * fixture below now supplies `gender` explicitly so it keeps testing the designation rule itself,
 * not the separate "not yet recorded" branch (`tests/ward-gender-at-referral.test.ts` covers that).
 */
describe("gender designation, on the movement path", () => {
  it("refuses a Female-gender movement at the network's live Male-only Secure bed", () => {
    const maleOnly = unitById("fsh-adult-secure");
    // Non-vacuity: the demonstration is only worth anything if the seeded unit still is what the
    // test says it is. A renamed id would otherwise make this pass by finding nothing.
    expect(maleOnly).toBeDefined();
    expect(maleOnly?.sexDesignation).toBe("Male only");

    const verdict = eligibility(
      movement({ sex: "Female", gender: "Female", cohort: "Adult", security: "Secure" }),
      maleOnly as Unit,
      NOW_ANCHOR,
    );

    expect(verdict.gates.find((gate) => gate.gate === "gender_designation")?.pass).toBe(false);
    expect(verdict.eligible).toBe(false);
  });

  it("still offers that same bed to a Male-gender movement, so the gate is not a blanket refusal", () => {
    // Task 3 gave `ward-sites.ts` real locked/open splits, so this reads the seeded unit directly
    // rather than patching one on — `fsh-adult-secure` is now genuinely mixed (12 of 18 beds
    // locked, 2 of 3 allocatable beds locked free), which still exercises the bed-kind gate
    // against a real network unit.
    const secureBed = unitById("fsh-adult-secure") as Unit;
    const verdict = eligibility(
      movement({ sex: "Male", gender: "Male", cohort: "Adult", security: "Secure" }),
      secureBed,
      NOW_ANCHOR,
    );
    expect(verdict.gates.find((gate) => gate.gate === "gender_designation")?.pass).toBe(true);
    expect(verdict.eligible).toBe(true);
  });

  it("accepts either gender at an undesignated ward, which is most of the network", () => {
    for (const gender of ["Female", "Male", "Non-binary"] as const) {
      const verdict = eligibility(movement({ gender }), unit({ sexDesignation: "Undesignated" }), NOW);
      const gate = verdict.gates.find((g) => g.gate === "gender_designation");
      expect(gate?.pass).toBe(true);
      expect(gate?.detail).toContain("takes any gender");
    }
  });

  it("refuses a Male-gender movement at a Female-only ward, the same rule for the other gender", () => {
    const verdict = eligibility(movement({ gender: "Male" }), unit({ sexDesignation: "Female only" }), NOW);
    expect(verdict.gates.find((gate) => gate.gate === "gender_designation")?.pass).toBe(false);
  });

  it("refuses a Non-binary movement at a single-gender ward, unlike either sex-shaped value", () => {
    const verdict = eligibility(movement({ gender: "Non-binary" }), unit({ sexDesignation: "Female only" }), NOW);
    expect(verdict.gates.find((gate) => gate.gate === "gender_designation")?.pass).toBe(false);
  });

  it("states the rule the way the referral path states it, so the two paths do not diverge", () => {
    const ward = unit({ sexDesignation: "Male only", name: "Test Unit" });
    const refused = eligibility(movement({ gender: "Female" }), ward, NOW);
    const accepted = eligibility(movement({ gender: "Male" }), ward, NOW);
    expect(refused.gates.find((gate) => gate.gate === "gender_designation")?.detail).toBe(
      "Test Unit is male only and does not suit this patient",
    );
    expect(accepted.gates.find((gate) => gate.gate === "gender_designation")?.detail).toBe(
      "Test Unit is male only and suits this patient",
    );
  });

  it("refuses when gender is not yet recorded at a single-gender ward, and never reads sex as a fallback", () => {
    // `sex: "Male"` would, under the OLD sex-based gate, have passed a male-only ward. Gender is
    // deliberately left unset so this proves the new gate never falls back to it.
    const verdict = eligibility(
      movement({ sex: "Male", gender: undefined }),
      unit({ sexDesignation: "Male only" }),
      NOW,
    );
    const gate = verdict.gates.find((g) => g.gate === "gender_designation");
    expect(gate?.pass).toBe(false);
    // R7 (owner ruling, 25 September 2026): still refused without a coordinator's recorded review,
    // and still never by reading sex; the detail now names the review instead of "Record gender first".
    expect(gate?.detail.toLowerCase()).toContain("not recorded as female or male");
    expect(gate?.detail).toContain("needs a coordinator's recorded review");
  });
});

/**
 * D7, on the MOVEMENT path.
 *
 * `referralEligibility` has refused a forensic bed unconditionally since Phase 7; `eligibility`
 * never did, so a movement's shortlist could show `eligible: true` for a forensic bed — measured
 * at `f2abfba77` for 18 of the 35 seeded Adult movements against the network's forensic bed,
 * `brm-adult-secure`, at the same instant the referral path refused that same unit outright. The
 * gate reads nothing but `unit.forensic`, the same field both paths receive on the same `Unit`, so
 * there was never a reason it could live on only one path.
 *
 * The local `unit()` factory above already supports building a forensic unit — its `forensic:
 * false` default sits before `...overrides` in the returned object, so `unit({ forensic: true })`
 * overrides it exactly the way every other field override in this file already works. No change to
 * the factory itself was needed; the gap was that no test in this file exercised that override.
 */
describe("forensic, on the movement path", () => {
  it("refuses a forensic unit, and the refusal names it as forensic", () => {
    const verdict = eligibility(movement(), unit({ forensic: true, name: "Test Unit" }), NOW);
    const gate = verdict.gates.find((g) => g.gate === "forensic");
    expect(gate?.pass).toBe(false);
    expect(gate?.detail).toBe("Test Unit is a forensic ward and is never offered as a destination");
    expect(verdict.eligible).toBe(false);
  });

  it("still offers an otherwise-identical non-forensic unit, so the gate is not a blanket refusal", () => {
    const verdict = eligibility(movement(), unit({ forensic: false }), NOW);
    const gate = verdict.gates.find((g) => g.gate === "forensic");
    expect(gate?.pass).toBe(true);
    expect(verdict.eligible).toBe(true);
  });

  it("agrees with referralEligibility: the same forensic unit is refused on both paths at once", () => {
    const bed = unit({
      forensic: true,
      cohort: "Adult",
      lockedBeds: 20,
      allocatableLocked: 2,
      sexDesignation: "Undesignated",
      name: "Test Secure Unit",
    });

    const subjectReferral = referral({ ageBand: "Adult" });
    const ward = subjectReferral.destinations.find((addressing) => addressing.destination.kind === "psychiatric_ward");
    if (!ward || ward.destination.kind !== "psychiatric_ward") {
      throw new Error(`${subjectReferral.id} has no psychiatric ward destination, so it has no bed gates to run`);
    }

    const movementVerdict = eligibility(movement({ cohort: "Adult", security: "Secure", sex: "Male" }), bed, NOW);
    const referralVerdict = referralEligibility(subjectReferral, ward.destination, bed, NOW);

    expect(movementVerdict.eligible).toBe(false);
    expect(referralVerdict.eligible).toBe(false);
    expect(movementVerdict.gates.find((g) => g.gate === "forensic")?.pass).toBe(false);
    expect(referralVerdict.gates.find((g) => g.gate === "forensic")?.pass).toBe(false);
  });
});

describe("security gate — a mixed ward's locked beds are reachable", () => {
  it("keeps a ward with zero ready beds suitable for a secure referral while withholding immediate placement", () => {
    const candidate = unit({ lockedBeds: 1, allocatableLocked: 1 });
    const request = referral();
    const destination = request.destinations[0]?.destination;
    if (destination?.kind !== "psychiatric_ward") throw new Error("Fixture must ask for a ward.");
    for (const ready of [0, 1]) {
      const { gates } = referralEligibility(request, destination, candidate, NOW, () => ready);
      expect(gates.find(({ gate }) => gate === "security")?.pass).toBe(true);
      expect(gates.find(({ gate }) => gate === "locked_bed_free")?.pass).toBe(ready === 1);
      expect(gates.find(({ gate }) => gate === "allocatable_bed")?.pass).toBe(ready === 1);
      expect(gates.find(({ gate }) => gate === "specialling")?.detail).toContain("not recorded");
    }
  });

  // ⚠️ THE DEFECT THIS FIXES. Before 2026-09-04 the gate read
  //   `movement.security === "Open" || unit.security === "Secure"`
  // so a ward with locked beds but recorded as Open failed every Secure patient.
  it("passes a Secure movement at a mixed ward with a free locked bed", () => {
    const mixedWard = unit({
      beds: 17,
      lockedBeds: 4,
      allocatable: { value: 2, source: "ward", confirmedAt: NOW - 10, staleAfterMinutes: 120 },
      allocatableLocked: 1,
    });
    const verdict = eligibility(movement({ security: "Secure" }), mixedWard, NOW);
    const gate = verdict.gates.find((g) => g.gate === "security");
    expect(gate?.pass).toBe(true);
    expect(gate?.detail).toContain("1 locked bed");
  });

  // ⚠️ THIS TEST ASSERTED THE OPPOSITE UNTIL 2026-09-04, AND THE CHANGE IS DELIBERATE — read the
  // reason before restoring it, because the obvious "fix" is to put the old assertion back.
  //
  // It used to require that a Secure movement FAIL at a mixed ward whose locked beds are all
  // occupied. That made the security gate answer a capacity question, which duplicated
  // `allocatable_bed` and broke the leniency that gate deliberately carries — the movement path
  // passes on raw `allocatable`, and the guard that makes it safe is `PATIENT_ARRIVED` refusing
  // when `empty.value <= 0`, three events downstream. The observable symptom was the last-bed
  // reducer case: a second acceptance failed on the SECURITY gate instead of reaching the pull
  // guard that answers `bed_pulled_for_earlier_referral`.
  //
  // 🔴 SO THIS PINS A KNOWN RESIDUAL RATHER THAN A DESIRED BEHAVIOUR. The gate asks about KIND
  // only: has this ward locked beds at all. A mixed ward with every locked bed occupied and open
  // beds free still passes, and the old whole-ward flag could not have that problem, because a
  // wholly-Secure ward's free beds were necessarily locked ones.
  //
  // What would close it: teaching the CAPACITY gates about bed kind. That is a change to a
  // protected surface and belongs to the matcher. Until then the detail sentence must carry the
  // real locked-bed figures, so a coordinator sees the situation instead of a bare pass — which
  // is what the second assertion here exists to hold.
  it("passes a Secure movement at a mixed ward whose locked beds are all full — a known residual, and the detail must say so", () => {
    const mixedWard = unit({
      beds: 17,
      lockedBeds: 4,
      allocatable: { value: 2, source: "ward", confirmedAt: NOW - 10, staleAfterMinutes: 120 },
      allocatableLocked: 0,
    });
    const verdict = eligibility(movement({ security: "Secure" }), mixedWard, NOW);
    const gate = verdict.gates.find((g) => g.gate === "security");
    expect(gate?.pass, "kind is satisfied — capacity is allocatable_bed's question, not this gate's").toBe(true);
    expect(gate?.detail, "the pass must not be silent about there being no free locked bed right now").toContain(
      "no locked bed is free",
    );
  });

  it("fails a Secure movement at a wholly open ward", () => {
    const openWard = unit({
      beds: 17,
      lockedBeds: 0,
      allocatable: { value: 3, source: "ward", confirmedAt: NOW - 10, staleAfterMinutes: 120 },
      allocatableLocked: 0,
    });
    const verdict = eligibility(movement({ security: "Secure" }), openWard, NOW);
    expect(verdict.gates.find((g) => g.gate === "security")?.pass).toBe(false);
  });

  // Plan-author decision, not an owner ruling: an Open movement is not newly restricted — it
  // passes wherever any bed is free, and the detail names it when the only free bed is a locked
  // one, leaving the judgement with the coordinator.
  it("passes an Open movement wherever any bed is free, and says when only a locked one is", () => {
    const whollyLockedWard = unit({
      beds: 17,
      lockedBeds: 17,
      allocatable: { value: 2, source: "ward", confirmedAt: NOW - 10, staleAfterMinutes: 120 },
      allocatableLocked: 2,
    });
    const verdict = eligibility(movement({ security: "Open" }), whollyLockedWard, NOW);
    const gate = verdict.gates.find((g) => g.gate === "security");
    expect(gate?.pass).toBe(true);
    expect(gate?.detail).toContain("only locked");
  });

  it("S2-9: referralEligibility requires a free locked bed for a secure referral at a mixed ward and fails when allocatableLocked is 0", () => {
    const mixedWardWithFreeLocked = unit({
      beds: 17,
      lockedBeds: 5,
      allocatable: { value: 2, source: "ward", confirmedAt: NOW - 10, staleAfterMinutes: 120 },
      allocatableLocked: 1,
    });
    const subjectReferral = referral({ ageBand: "Adult" });
    const ward = subjectReferral.destinations.find((addressing) => addressing.destination.kind === "psychiatric_ward");
    if (!ward || ward.destination.kind !== "psychiatric_ward") throw new Error("no ward destination");

    const verdictWithFreeLocked = referralEligibility(subjectReferral, ward.destination, mixedWardWithFreeLocked, NOW);
    expect(verdictWithFreeLocked.gates.find((g) => g.gate === "security")?.pass).toBe(true);

    const mixedWardNoFreeLocked = unit({
      beds: 17,
      lockedBeds: 5,
      allocatable: { value: 2, source: "ward", confirmedAt: NOW - 10, staleAfterMinutes: 120 },
      allocatableLocked: 0,
    });
    const verdictNoFreeLocked = referralEligibility(subjectReferral, ward.destination, mixedWardNoFreeLocked, NOW);
    const referralSecurityGate = verdictNoFreeLocked.gates.find((g) => g.gate === "security");
    // H9 (D-210 (Josh, 14 Nov 2026)): `security` asks only the kind on both paths now; whether a
    // locked bed is free is the referral path's own capacity check, `locked_bed_free`.
    expect(referralSecurityGate?.pass).toBe(true);
    expect(referralSecurityGate?.detail).toContain("no locked bed is free");
    const lockedFreeGate = verdictNoFreeLocked.gates.find((g) => g.gate === "locked_bed_free");
    expect(lockedFreeGate?.pass).toBe(false);
    expect(lockedFreeGate?.detail).toContain("no locked bed is free now");

    // Contrast with movement `eligibility()`, which checks ward capability (`unitHasLockedBeds`) for
    // in-principle waitlist acceptance while `PULL_PATIENT` enforces `lockedBedsFree(unit) > 0`:
    const movementVerdictNoFreeLocked = eligibility(movement({ security: "Secure" }), mixedWardNoFreeLocked, NOW);
    const movementSecurityGate = movementVerdictNoFreeLocked.gates.find((g) => g.gate === "security");
    expect(movementSecurityGate?.pass).toBe(true);
    expect(movementSecurityGate?.detail).toBe(referralSecurityGate?.detail);

    const openWard = unit({
      beds: 17,
      lockedBeds: 0,
      allocatable: { value: 2, source: "ward", confirmedAt: NOW - 10, staleAfterMinutes: 120 },
      allocatableLocked: 0,
    });
    const openVerdict = referralEligibility(subjectReferral, ward.destination, openWard, NOW);
    expect(openVerdict.gates.find((g) => g.gate === "security")?.pass).toBe(false);
  });
});
