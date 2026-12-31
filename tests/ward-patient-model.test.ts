import { describe, expect, it } from "vitest";

import { seedWardFlowState, wardFlowReducer } from "@/components/ward-management/ward-flow-reducer";
import {
  ADMIN_DETAIL_FIELDS,
  PATIENT_FIELDS,
  findPatients,
  patientAgeYears,
  patientDisplayName,
  type Patient,
} from "@/components/ward-management/ward-patients";
import { perthMidnight } from "@/components/ward-management/ward-clock";

const NOW = 10 * 60 + 42;

/**
 * `Patient` holds identity, and this file is the reason that is a decision rather than a drift.
 *
 * Owner ruling PD-1, 2026-08-30: name, record number, date of birth and age are permitted ON THIS
 * RECORD. `address` and narrative history were NOT ruled on, and silence is not permission.
 *
 * The guard has three legs because each catches something the others cannot:
 *
 *   1. EXACT SET EQUALITY against a fully-populated literal. Catches a field added to the type, and
 *      catches one added at runtime and not to the type — a type-only check runs under `tsc` and is
 *      absent from a plain `vitest run`.
 *   2. EVERY AUTHORISED FIELD CARRIES A DECISION ID THAT RESOLVES. An allowlist whose reasons are
 *      free text is a list of assertions nobody can check; one whose ids must exist is a governance
 *      record. Mutation-proved below with an invented id.
 *   3. THE UNRULED STEMS ARE DENIED OVER THE ALLOWLIST. A field matching them fails even with a
 *      plausible decision id beside it, because the failure this leg exists for is somebody widening
 *      by implication — reading "he allowed names" as "he allowed identity".
 */
const DECISIONS = new Map<string, string>([
  [
    "NOTE3-2026-11-08",
    "Josh's Note 3 (8 Nov 2026): add the details healthcare administrators and clerks record for a " +
      "patient to Add patient as optional additions, never requirements; and his decision the same " +
      "day to allow next of kin and nominated person or carer details as optional record-only fields, " +
      "replacing R-2026-09-04-A's refusal of next of kin. All are record detail, withheld from boards.",
  ],
  [
    "JOURNEY-AUDIT-2026-10-18",
    "The 18 October journey audit remediation request covers restoring a newly registered patient " +
      "to its authorised source desk. registrationScope is bounded access metadata derived from " +
      "existing place scope, not a new clinical fact or free text; its bridge ends at encounter linkage. " +
      "Implementation and boundaries: docs/ward-flow/code-map/engine.md, Journey integrity.",
  ],
  [
    "CARD-17-2026-12-26",
    "Josh, 26 Dec 2026 (decision card 17, 'Identity, discharge, left ward'): the recording desk or the " +
      "coordinator may correct a saved UMRN, name or date of birth, and the old entry stays, marked " +
      "Corrected, with the role and the time. Covers `identityCorrections` only: values PD-1 already allows.",
  ],
  [
    "PD-1",
    "Owner, 2026-08-30: explicit permission to hold a name or record number for patients, and to " +
      "search by either the UMRN or the name, age and date of birth.",
  ],
  [
    "R-2026-09-04-A",
    "Owner, 2026-09-04 (docs/history/archive/dated-notes/owner-rulings-2026-09-04.md section A): explicit permission " +
      "to hold address, suburb, GP, catchment community team, legal status, interpreter/preferred " +
      "language, Aboriginal or Torres Strait Islander status, sex/gender and preferred name. Risk " +
      "flags, diagnosis, next of kin and medication were explicitly asked about and explicitly " +
      "refused, and are not covered by this id.",
  ],
  [
    "D-38",
    "Owner, 2026-10-09 (docs/ward-flow/decisions.md D-38): a community treatment order may be held " +
      "on the patient record as Form 5A with when it was recorded and by which role. No lapse or " +
      "review time, and no typed text. Covers `communityTreatmentOrder` only.",
  ],
  [
    "V10-2026-10-10-ADDED-AT",
    "Josh, 2026-10-10 (v10 build, pass 2 engine brief): add an 'added at' time for patients created " +
      "through Add patient, so the page can show 'Added today'. A fact about the record, never the " +
      "person. Covers `addedAt` only.",
  ],
  [
    "OWNER-2026-09-10-GENDER",
    "Owner, 2026-09-09/2026-09-10 (docs/history/archive/dated-notes/owner-decisions-2026-09-09.md sections 8-9): sex " +
      "and gender are split into two separate fields; gender is Female or Male, held on the patient " +
      "profile, or not yet recorded — a real, distinct state, never defaulted from sex — completed " +
      "by the clinician at referral if absent. This id covers the new `gender` field only; the " +
      "renamed `sex` field (formerly `sexOrGender`) stays covered by R-2026-09-04-A, which approved " +
      "its content first.",
  ],
  [
    "D-104",
    "Josh, 9 Nov 2026 (docs/ward-flow/decisions.md D-104): care plans and safety flags defaults. Covers `carePlans` " +
      "(structured plan, short typed contact and one short line, attachment type and size only), " +
      "`tribunalHearing` (typed date and outcome, never a countdown) and `culturalSupportRequested` " +
      "(asked for by the person or family, never derived from the Aboriginal status field).",
  ],
  [
    "SITTING-2026-12-26-Q28G",
    "Josh, clinical sitting 26 Dec 2026, Q28g: a Details section 'Where they want to be' with the " +
      "person's and the family's answers. Chosen from a fixed list, never typed. Covers `placeWishes` only.",
  ],
]);

/** Fields permitted to match an identity stem, each with the ruling that permitted it. */
const AUTHORISED_IDENTITY_FIELDS = new Map<string, string>([
  ["givenName", "PD-1"],
  ["familyName", "PD-1"],
  ["dateOfBirth", "PD-1"],
  ["preferredName", "R-2026-09-04-A"],
]);

/**
 * The nine fields R-2026-09-04-A adds beyond PD-1's five, each with the id that permits it. This is
 * the mutation guard the ruling asked for: a tenth field added here without a citation, or added to
 * `Patient`/`PATIENT_FIELDS` without a line here, fails the leg below.
 */
const PLACEMENT_FIELDS = new Map<string, string>([
  ["preferredName", "R-2026-09-04-A"],
  ["sex", "R-2026-09-04-A"],
  ["address", "R-2026-09-04-A"],
  ["suburb", "R-2026-09-04-A"],
  ["generalPractitioner", "R-2026-09-04-A"],
  ["catchmentCommunityTeam", "R-2026-09-04-A"],
  ["legalStatus", "R-2026-09-04-A"],
  ["aboriginalOrTorresStraitIslanderStatus", "R-2026-09-04-A"],
  ["interpreterLanguage", "R-2026-09-04-A"],
]);

/**
 * `gender`, the one field the 2026-09-09/2026-09-10 ruling adds — kept out of `PLACEMENT_FIELDS`
 * deliberately, because that map's own test below fixes its size at nine to match what
 * R-2026-09-04-A named explicitly. Folding a tenth field from a LATER ruling into a NINE-field map
 * would misattribute which ruling authorised it, which is the exact provenance failure this file's
 * governance model exists to catch.
 */
const GENDER_RULING_FIELDS = new Map<string, string>([["gender", "OWNER-2026-09-10-GENDER"]]);
/** `communityTreatmentOrder`, the one field D-38 adds, kept apart for the same provenance reason. */
const CTO_RULING_FIELDS = new Map<string, string>([["communityTreatmentOrder", "D-38"]]);
/** `addedAt`, the record fact the v10 pass 2 brief adds, kept apart for the same provenance reason. */
const REGISTRATION_ACCESS_FIELDS = new Map<string, string>([["registrationScope", "JOURNEY-AUDIT-2026-10-18"]]);
const ADDED_AT_FIELDS = new Map<string, string>([["addedAt", "V10-2026-10-10-ADDED-AT"]]);
/** The replaced identity details card 17 keeps, apart for the same provenance reason. */
const CORRECTION_FIELDS = new Map<string, string>([["identityCorrections", "CARD-17-2026-12-26"]]);
/** Note 3's administrative details, each optional, kept apart for the same provenance reason. */
const NOTE3_FIELDS = new Map<string, string>(ADMIN_DETAIL_FIELDS.map((field) => [field, "NOTE3-2026-11-08"]));
/** The three fields the 9 Nov 2026 care plans and safety flags thread adds. */
const CARE_PLAN_FIELDS = new Map<string, string>([
  ["carePlans", "D-104"],
  ["tribunalHearing", "D-104"],
  ["culturalSupportRequested", "D-104"],
]);

/** "Where they want to be": the person's and family's answers, chosen from a list. */
const PLACE_WISH_FIELDS = new Map<string, string>([["placeWishes", "SITTING-2026-12-26-Q28G"]]);

/** Fields that predate R-2026-09-04-A and are not its concern — PD-1's own five. */
const PD1_FIELDS = new Set(["id", "umrn", "givenName", "familyName", "dateOfBirth"]);

/** Never permitted on any Ward Flow record, and NOT openable by the allowlist above. Risk flags,
 *  diagnosis, next of kin and medication were each asked about by name in R-2026-09-04-A and each
 *  explicitly refused — "clinically relevant" was not read as authorising them. */
const NEVER_PERMITTED_STEMS = [
  "history",
  "notes",
  "note",
  "comment",
  "narrative",
  "diagnos",
  "risk",
  "alert",
  "kin",
  "carer",
  "medicat",
];

/** Permitted only when the field is named in `AUTHORISED_IDENTITY_FIELDS`. */
const IDENTITY_STEMS = ["name", "dob", "birth", "umrn", "patient"];

function aPatient(): Required<Patient> {
  return {
    id: "PT-T01",
    umrn: "UM900000",
    givenName: "Testable",
    familyName: "Quillfeather",
    dateOfBirth: "1990-06-01",
    preferredName: "Testy",
    sex: "Female",
    gender: "Female",
    address: "No. 1, Fictionvale",
    suburb: "Fictionvale",
    generalPractitioner: "Dr Notreal, Fictionvale Family Medical",
    catchmentCommunityTeam: "Fictionvale Community Team",
    legalStatus: "Voluntary",
    aboriginalOrTorresStraitIslanderStatus: "Not stated",
    interpreterLanguage: "English — no interpreter required",
    communityTreatmentOrder: { form: "5A", recordedAt: 0, recordedBy: "Community team" },
    addedAt: 0,
    identityCorrections: [{ at: 0, by: "coordinator", familyName: "Synthetic" }],
    registrationScope: { kind: "ed", placeId: "rph" },
    mobilePhone: "Synthetic",
    otherPhone: "Synthetic",
    email: "Synthetic",
    postcode: "Synthetic",
    nextOfKinName: "Synthetic",
    nextOfKinRelationship: "Synthetic",
    nextOfKinPhone: "Synthetic",
    supportPersonRole: "Synthetic",
    supportPersonName: "Synthetic",
    supportPersonPhone: "Synthetic",
    medicareNumber: "Synthetic",
    medicareReference: "Synthetic",
    medicareExpiry: "Synthetic",
    dvaFileNumber: "Synthetic",
    healthFund: "Synthetic",
    concessionCard: "Synthetic",
    gpPhone: "Synthetic",
    countryOfBirth: "Synthetic",
    interpreterRequired: "Synthetic",
    maritalStatus: "Synthetic",
    advanceHealthDirective: "Synthetic",
    enduringGuardian: "Synthetic",
    carePlans: [],
    tribunalHearing: { date: "2026-11-01", recordedAt: 0, recordedBy: "ward" },
    culturalSupportRequested: "Aboriginal liaison officer",
    placeWishes: { person: { choice: "close_to_home", at: 0, by: "ward" } },
  };
}

describe("Patient identity is a ruling, not a drift", () => {
  it("declares exactly the fields the ruling authorises, at runtime and in the type", () => {
    const expected = [
      "aboriginalOrTorresStraitIslanderStatus",
      // v10 pass 2 (Josh, 10 Oct 2026): when Add patient created the record. A record fact.
      "addedAt",
      "address",
      "carePlans",
      "catchmentCommunityTeam",
      "communityTreatmentOrder",
      "culturalSupportRequested",
      "dateOfBirth",
      "familyName",
      "gender",
      "generalPractitioner",
      "givenName",
      "id",
      "identityCorrections",
      "interpreterLanguage",
      "legalStatus",
      // Clinical sitting 26 Dec 2026, Q28g: "Where they want to be".
      "placeWishes",
      "preferredName",
      "registrationScope",
      "sex",
      "suburb",
      "tribunalHearing",
      "umrn",
      // Note 3 (Josh, 8 Nov 2026): the optional administrative details.
      ...ADMIN_DETAIL_FIELDS,
    ].sort();
    expect(
      [...PATIENT_FIELDS].sort(),
      "PATIENT_FIELDS no longer matches the authorised field set. A field added here is a widening " +
        "of what this prototype holds about a person, and it needs an owner ruling and a line in " +
        "PLACEMENT_FIELDS (or AUTHORISED_IDENTITY_FIELDS) — not a passing test.",
    ).toEqual(expected);
    expect(
      Object.keys(aPatient()).sort(),
      "a real Patient carries fields PATIENT_FIELDS does not declare. The runtime list is what the " +
        "guard can see without tsc, so the two must not drift apart.",
    ).toEqual(expected);
  });

  it("has every authorised identity field carry a decision id that resolves", () => {
    for (const [field, decision] of AUTHORISED_IDENTITY_FIELDS) {
      expect(
        DECISIONS.has(decision),
        `${field} is authorised by "${decision}", which is not a decision anybody can look up. An ` +
          "allowlist of free-text reasons is a list of assertions; one whose ids must resolve is a record.",
      ).toBe(true);
      expect([...PATIENT_FIELDS], `${field} is authorised but not declared`).toContain(field);
    }
  });

  it("refuses an invented decision id, which is what makes the leg above worth having", () => {
    // The mutation, run in-line rather than described: an entry citing a ruling that does not exist
    // must fail. Without this the leg above passes on any string at all.
    const invented = new Map([["somethingUnruled", "PD-99"]]);
    const unresolved = [...invented.values()].filter((decision) => !DECISIONS.has(decision));
    expect(unresolved, "an invented decision id must not resolve").toEqual(["PD-99"]);
  });

  it("has every R-2026-09-04-A field declared, decided, and citing a real decision", () => {
    // The count is fixed by the ruling itself: nine fields, named explicitly. A tenth slipping in
    // here uncaught would be exactly the widening-by-a-broad-grant the ruling warns against.
    expect(PLACEMENT_FIELDS.size, "R-2026-09-04-A named exactly nine fields").toBe(9);
    for (const [field, decision] of PLACEMENT_FIELDS) {
      expect(
        DECISIONS.has(decision),
        `${field} cites "${decision}", which does not resolve to a recorded decision`,
      ).toBe(true);
      expect([...PATIENT_FIELDS], `${field} is authorised by R-2026-09-04-A but not declared`).toContain(field);
    }

    // The reverse direction, which is the actual mutation guard: every field Patient declares that
    // PD-1 does not already cover must appear in PLACEMENT_FIELDS or GENDER_RULING_FIELDS with a
    // citation. A field added to PATIENT_FIELDS without a line in either fails here rather than
    // slipping through unnoticed.
    const unaccounted = [...PATIENT_FIELDS].filter(
      (field) =>
        !PD1_FIELDS.has(field) &&
        !PLACEMENT_FIELDS.has(field) &&
        !GENDER_RULING_FIELDS.has(field) &&
        !CTO_RULING_FIELDS.has(field) &&
        !ADDED_AT_FIELDS.has(field) &&
        !REGISTRATION_ACCESS_FIELDS.has(field) &&
        !NOTE3_FIELDS.has(field) &&
        !CORRECTION_FIELDS.has(field) &&
        !CARE_PLAN_FIELDS.has(field) &&
        !PLACE_WISH_FIELDS.has(field),
    );
    expect(
      unaccounted,
      "a field on Patient with no citation in PD1_FIELDS, PLACEMENT_FIELDS or GENDER_RULING_FIELDS " +
        "— the exact widening this guard exists to catch.",
    ).toEqual([]);
  });

  it("has the 2026-09-10 gender field declared, decided, and citing a real decision", () => {
    // The count is fixed by the ruling itself: exactly one new field, `gender`. A second field
    // slipping in here uncaught would be exactly the widening-by-a-broad-grant the ruling warns
    // against, the same discipline the R-2026-09-04-A test above applies to its own nine.
    expect(GENDER_RULING_FIELDS.size, "the 2026-09-10 ruling named exactly one new field").toBe(1);
    for (const [field, decision] of GENDER_RULING_FIELDS) {
      expect(
        DECISIONS.has(decision),
        `${field} cites "${decision}", which does not resolve to a recorded decision`,
      ).toBe(true);
      expect([...PATIENT_FIELDS], `${field} is authorised by the gender ruling but not declared`).toContain(field);
    }
  });

  it("has the D-38 community treatment order field declared, decided, and citing a real decision", () => {
    expect(CTO_RULING_FIELDS.size, "D-38 named exactly one new patient field").toBe(1);
    for (const [field, decision] of CTO_RULING_FIELDS) {
      expect(DECISIONS.has(decision), `${field} cites "${decision}", which does not resolve`).toBe(true);
      expect([...PATIENT_FIELDS], `${field} is authorised by D-38 but not declared`).toContain(field);
    }
  });

  it("has Note 3's administrative details declared, decided, and citing a real decision", () => {
    expect(NOTE3_FIELDS.size, "Note 3 named exactly twenty-two administrative details").toBe(22);
    for (const [field, decision] of NOTE3_FIELDS) {
      expect(DECISIONS.has(decision), `${field} cites "${decision}", which does not resolve`).toBe(true);
      expect([...PATIENT_FIELDS], `${field} is authorised by Note 3 but not declared`).toContain(field);
    }
  });

  it("has the v10 addedAt record field declared, decided, and citing a real decision", () => {
    expect(ADDED_AT_FIELDS.size, "the v10 pass 2 brief named exactly one new patient field").toBe(1);
    for (const [field, decision] of ADDED_AT_FIELDS) {
      expect(DECISIONS.has(decision), `${field} cites "${decision}", which does not resolve`).toBe(true);
      expect([...PATIENT_FIELDS], `${field} is authorised by the v10 brief but not declared`).toContain(field);
    }
  });

  it("has the 9 Nov 2026 care plan fields declared, decided, and citing a real decision", () => {
    expect(CARE_PLAN_FIELDS.size, "the care plans and safety flags thread named exactly three fields").toBe(3);
    for (const [field, decision] of CARE_PLAN_FIELDS) {
      expect(DECISIONS.has(decision), `${field} cites "${decision}", which does not resolve`).toBe(true);
      expect([...PATIENT_FIELDS], `${field} is authorised by the 9 Nov 2026 thread but not declared`).toContain(field);
    }
  });

  it("accounts for exactly the bounded source-access metadata required by the journey correction", () => {
    expect(REGISTRATION_ACCESS_FIELDS.size).toBe(1);
    for (const [field, decision] of REGISTRATION_ACCESS_FIELDS) {
      expect(DECISIONS.has(decision)).toBe(true);
      expect([...PATIENT_FIELDS]).toContain(field);
    }
    expect(Object.keys(aPatient().registrationScope).sort()).toEqual(["kind", "placeId"]);
  });

  it("keeps the unruled stems denied OVER the allowlist, so nothing widens by implication", () => {
    // Note 3 (8 Nov 2026): Josh's own later ruling lifts the next-of-kin and carer refusal for its
    // named fields only; any other "kin" or "carer" field is still caught.
    const offenders = [...PATIENT_FIELDS].filter(
      (field) => !NOTE3_FIELDS.has(field) && NEVER_PERMITTED_STEMS.some((stem) => field.toLowerCase().includes(stem)),
    );
    expect(
      offenders,
      "Patient declares a field the owner never ruled on. PD-1 permits identity; R-2026-09-04-A " +
        "additionally permits the nine named placement fields. It does not permit a risk flag, a " +
        "diagnosis, a next-of-kin contact, a medication or narrative history, and reading it as " +
        "though it did is the widening-by-implication this leg exists to stop. A new ruling, or " +
        "nothing.",
    ).toEqual([]);

    // Both stem lists really discriminate, in both directions — a list matching nothing, or
    // everything, is the check-that-cannot-fail shape either way. "nextOfKinContact" stands in for
    // the never-permitted case: next of kin is one of the four surfaces R-2026-09-04-A named by
    // name and explicitly refused, so it must stay caught by NEVER_PERMITTED_STEMS even now that
    // "address" — once the example here — has become an approved field.
    expect(NEVER_PERMITTED_STEMS.some((stem) => "nextOfKinContact".toLowerCase().includes(stem))).toBe(true);
    expect(IDENTITY_STEMS.some((stem) => "givenName".toLowerCase().includes(stem))).toBe(true);
    expect(NEVER_PERMITTED_STEMS.some((stem) => "givenName".toLowerCase().includes(stem))).toBe(false);
    // And the field the ruling actually approved must NOT be caught by the denial list any more —
    // the mutation this leg exists to prove: reverting "address" into NEVER_PERMITTED_STEMS must
    // redden the `offenders` assertion above, not this one, because "address" is now authorised.
    expect(NEVER_PERMITTED_STEMS.some((stem) => "address".toLowerCase().includes(stem))).toBe(false);
  });
});

describe("a patient exists before anything happens to them", () => {
  /**
   * THE DECIDING TEST. If this cannot be written, the lifecycle is wrong whatever the type looks
   * like — and the wrong version passes everything else, because a patient created at arrival
   * renders correctly on every screen that shows admitted people.
   *
   * The owner's flow is: search, and if nobody comes up, ADD them. The person being added has never
   * been referred, never moved, and never arrived.
   */
  it("is created with no movement, no referral and no admission, and is then found by searching", () => {
    const before = seedWardFlowState();
    const after = wardFlowReducer(before, {
      type: "ADD_PATIENT",
      role: "ed",
      now: NOW,
      umrn: "UM900123",
      givenName: "Nerissa",
      familyName: "Blennerhast",
      dateOfBirth: "1979-02-11",
    });

    expect(after.rejections, "adding a patient must not be refused").toEqual([]);
    expect(after.patients.length, "exactly one person is added").toBe(before.patients.length + 1);

    const added = after.patients[after.patients.length - 1];

    // The whole point, asserted rather than assumed: this person is attached to nothing.
    expect(after.movements, "adding a patient must not create a movement").toHaveLength(before.movements.length);
    expect(after.referrals, "adding a patient must not create a referral").toHaveLength(before.referrals.length);
    expect(after.admissions, "adding a patient must not create an admission").toHaveLength(before.admissions.length);

    const found = findPatients(after.patients, "UM900123");
    expect(
      found.map((patient) => patient.id),
      "a patient who has never been referred, moved or admitted must be findable. If this fails, the " +
        "record is being created by the wrong event — the failure that looks correct on every screen " +
        "showing admitted people and appears only at 'if nobody comes up, add them'.",
    ).toEqual([added.id]);
  });

  /**
   * Owner ruling 2026-09-09/2026-09-10: `gender` may be recorded when a patient is added, not only
   * later. Optional, because most of `ADD_PATIENT`'s callers do not know it yet — the test above
   * omits it entirely and must keep passing unchanged, which is why it is asserted separately here
   * rather than folded into it.
   */
  it("accepts and stores gender when the caller supplies it, and leaves it unrecorded when they do not", () => {
    const before = seedWardFlowState();
    const withGender = wardFlowReducer(before, {
      type: "ADD_PATIENT",
      role: "ed",
      now: NOW,
      umrn: "UM900124",
      givenName: "Orin",
      familyName: "Thistledown",
      dateOfBirth: "1985-08-02",
      gender: "Male",
    });
    expect(withGender.rejections, "a valid gender must not be refused").toEqual([]);
    const addedWithGender = withGender.patients[withGender.patients.length - 1];
    expect(addedWithGender.gender, "the supplied gender must be stored, not dropped").toBe("Male");

    const withoutGender = wardFlowReducer(before, {
      type: "ADD_PATIENT",
      role: "ed",
      now: NOW,
      umrn: "UM900125",
      givenName: "Wren",
      familyName: "Ashgrove",
      dateOfBirth: "1985-08-02",
    });
    const addedWithoutGender = withoutGender.patients[withoutGender.patients.length - 1];
    expect(
      addedWithoutGender.gender,
      "omitting gender must leave it undefined — 'not yet recorded' — never a guessed or defaulted value",
    ).toBeUndefined();
  });

  it("refuses a gender that is not one of the two the ruling permits", () => {
    const before = seedWardFlowState();
    const after = wardFlowReducer(before, {
      type: "ADD_PATIENT",
      role: "ed",
      now: NOW,
      umrn: "UM900126",
      givenName: "Sasha",
      familyName: "Winterthorn",
      dateOfBirth: "1985-08-02",
      // @ts-expect-error — deliberately outside GENDERS, proving the reducer checks membership
      // rather than trusting the type, the same discipline `RECEIVE_REFERRAL` applies to `sex`.
      gender: "Other",
    });
    expect(after.rejections.length, "an unrecognised gender must be refused, not silently accepted").toBe(1);
    expect(after.patients.length, "a refused ADD_PATIENT must not add anyone").toBe(before.patients.length);
  });

  /**
   * R-2026-09-04-A: `suburb` may be recorded when a patient is added. Optional — omitting it leaves
   * the key absent ("not yet recorded"), matching `gender`'s discipline above.
   */
  it("accepts and stores suburb when the caller supplies it, and leaves it unrecorded when they do not", () => {
    const before = seedWardFlowState();
    const withSuburb = wardFlowReducer(before, {
      type: "ADD_PATIENT",
      role: "ed",
      now: NOW,
      umrn: "UM900127",
      givenName: "Mara",
      familyName: "Kelpwright",
      dateOfBirth: "1991-03-14",
      suburb: "Armadale",
    });
    expect(withSuburb.rejections, "a supplied suburb must not be refused").toEqual([]);
    const addedWithSuburb = withSuburb.patients[withSuburb.patients.length - 1];
    expect(addedWithSuburb.suburb, "the supplied suburb must be stored, not dropped").toBe("Armadale");

    const withoutSuburb = wardFlowReducer(before, {
      type: "ADD_PATIENT",
      role: "ed",
      now: NOW,
      umrn: "UM900128",
      givenName: "Quill",
      familyName: "Mossbank",
      dateOfBirth: "1991-03-14",
    });
    const addedWithoutSuburb = withoutSuburb.patients[withoutSuburb.patients.length - 1];
    expect(
      addedWithoutSuburb.suburb,
      "omitting suburb must leave it undefined — 'not yet recorded' — never a guessed or defaulted value",
    ).toBeUndefined();
  });

  /**
   * RF7 (Josh, 3 Nov 2026): Add a patient can record the rest of the person's details. Each is
   * optional: a supplied value is stored trimmed, and a blank one leaves the key absent.
   */
  it("stores the optional typed details trimmed and drops blank ones as not yet recorded", () => {
    const before = seedWardFlowState();
    const filled = wardFlowReducer(before, {
      type: "ADD_PATIENT",
      role: "ed",
      now: NOW,
      umrn: "UM900129",
      givenName: "Aria",
      familyName: "Testerton",
      dateOfBirth: "1990-05-20",
      preferredName: "  Ari ",
      address: " 12 Example Street ",
      generalPractitioner: "Dr Sample, Fictional Clinic",
      catchmentCommunityTeam: " Synthetic Community Team ",
      interpreterLanguage: "Auslan",
    });
    expect(filled.rejections, "optional details must never block a registration").toEqual([]);
    const added = filled.patients[filled.patients.length - 1];
    expect(added).toMatchObject({
      preferredName: "Ari",
      address: "12 Example Street",
      generalPractitioner: "Dr Sample, Fictional Clinic",
      catchmentCommunityTeam: "Synthetic Community Team",
      interpreterLanguage: "Auslan",
    });

    const blank = wardFlowReducer(before, {
      type: "ADD_PATIENT",
      role: "ed",
      now: NOW,
      umrn: "UM900130",
      givenName: "Bram",
      familyName: "Placeholder",
      dateOfBirth: "1990-05-20",
      preferredName: "",
      address: "   ",
      generalPractitioner: "",
      catchmentCommunityTeam: " ",
      interpreterLanguage: "",
    });
    expect(blank.rejections, "blank optional details must not block a registration").toEqual([]);
    const addedBlank = blank.patients[blank.patients.length - 1];
    for (const key of [
      "preferredName",
      "address",
      "generalPractitioner",
      "catchmentCommunityTeam",
      "interpreterLanguage",
    ] as const) {
      expect(key in addedBlank, `a blank ${key} must leave the key absent, never ""`).toBe(false);
    }
  });

  it("finds related names rather than only exact ones, which the owner asked for by name", () => {
    const patients = seedWardFlowState().patients;

    expect(
      findPatients(patients, "hallow")
        .map((patient) => patient.familyName)
        .sort(),
      "related-name search found fewer than the near-miss pair the fixture seeds for exactly this. " +
        "The seed carries Halloway beside Hallowin so this behaviour has something to prove.",
    ).toEqual(["Halloway", "Hallowin"]);

    expect(
      findPatients(patients, "oquinn")
        .map((patient) => patient.familyName)
        .sort(),
      "punctuation must not decide whether a person is found — the two spellings are one query",
    ).toEqual(["O'Quinn", "Oquinn"]);

    expect(findPatients(patients, ""), "an empty query finds nobody, never everybody").toEqual([]);
  });

  it("derives age from the stored date of birth rather than holding both", () => {
    // One fact, one home. The owner said "Name, Age and DOB"; holding both would let a record state
    // an age that disagrees with its own date of birth, and nothing would notice.
    const patient: Patient = { ...aPatient(), dateOfBirth: "1990-06-01" };
    expect(patientAgeYears(patient, perthMidnight(2026, 5, 1)), "on the birthday itself").toBe(36);
    expect(patientAgeYears(patient, perthMidnight(2026, 4, 31)), "the day before").toBe(35);
    // 23:30 UTC on 31 May is already 1 June in Perth, so the birthday has arrived whatever the
    // browser's own zone says the date is.
    expect(patientAgeYears(patient, new Date(Date.UTC(2026, 4, 31, 23, 30))), "Perth is already on the birthday").toBe(
      36,
    );
    expect(patientAgeYears(patient, new Date(Date.UTC(2026, 4, 31, 15, 30))), "Perth is still the day before").toBe(35);
    expect(patientDisplayName(patient)).toBe("Testable Quillfeather");
  });

  it("verifies that typing 'a' matches 100% of seeded patients as required by the typeahead scroll test invariant (WF-PAT-02)", () => {
    const patients = seedWardFlowState().patients;
    expect(findPatients(patients, "a").length).toBe(patients.length);
  });
});
