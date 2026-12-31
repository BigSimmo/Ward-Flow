import type { PlaceWishes } from "./ward-place-wish-choices";
import { everyWordIsWhole, readPatientQuery } from "@/components/ward-management/ward-patient-query";
import { TYPED_TEXT_NOT_KEPT } from "@/components/ward-management/ward-flow-demo-storage-constants";
import { calendarDateOf, perthCalendarDay, type Instant } from "@/components/ward-management/ward-clock";
import {
  OLDER_ADULT_AGE_BAND_FROM_YEARS,
  YOUTH_AGE_BAND_UNDER_YEARS,
  YOUTH_SERVICE_NOTE_UP_TO_YEARS,
} from "@/components/ward-management/ward-operational-defaults";
/**
 * A person, as distinct from a request for a bed or a stay in one.
 *
 * WHY THIS EXISTS, AND WHY IT IS NOT AN ADMISSION. The owner's flow is: search for a patient, and
 * if nobody comes up, ADD them, then refer from their own screen. The person being added has never
 * been referred, never moved and never arrived — so a record created by any of those events is too
 * late for the one moment the flow describes.
 *
 * That distinction is easy to lose because the wrong version looks right everywhere it is visible.
 * A patient record created at arrival renders correctly on every screen that shows admitted people,
 * which is every screen anybody would think to check. It fails only at "if nobody comes up, add
 * them", and no test written for the admission path goes near that. So the deciding test for this
 * type is a lifecycle one — a patient with no movement, no referral and no admission, created,
 * searched for and found — and it is in `tests/ward-patient-model.test.ts`.
 *
 * `Admission` is not being replaced. An admission IS the arrival: it is a stay in a particular bed,
 * correctly born when somebody reaches a ward, and it ends when they leave. A patient outlives every
 * one of them. Two records, two lifecycles, and a LINK between them rather than a copy.
 *
 * IDENTITY LIVES HERE AND NOWHERE ELSE. Owner ruling PD-1, 2026-08-30, in his words: "I give
 * explicit permission to update this guard and enable holding a name or record number for patients",
 * "Allow names", and "Either the patient UMRN or the patient Name, Age and DOB. Note to search
 * patients with related name from this."
 *
 * That ruling authorises identity on THIS record. It does not authorise it on `Admission` or on
 * `Referral`, whose own guards stay exactly as they are — an admission links to a patient, and a
 * referral references one. A link is not a copy, and it is what stops one permission becoming three.
 *
 * WHAT IS NOT PERMITTED, and stays denied. Narrative history stays closed OVER the allowlist: a
 * field called `nextOfKinContact` or `progressNotes` fails even with a plausible decision id beside
 * it. Silence is not permission, and the one thing a widening must not do is widen by implication.
 *
 * OWNER RULING R-2026-09-04-A, 2026-09-04 (`docs/history/archive/dated-notes/owner-rulings-2026-09-04.md` section A),
 * widened the record beyond PD-1's five fields: address, suburb, GP, catchment community team,
 * legal status, interpreter/preferred language, Aboriginal or Torres Strait Islander status, plus
 * two the owner delegated and were selected narrowly — sex/gender (already carried on the
 * referral's ward arm, so this records something the system holds rather than collecting something
 * new) and preferred name (a dignity fact, no clinical inference attaches). Risk flags, diagnosis,
 * next of kin and medication were explicitly asked about and explicitly refused — each is a larger
 * clinical surface than the nine approved fields, and "any others you think may be clinically
 * relevant" was not read as authorising them. Those nine fields are OPTIONAL: the owner's
 * add-patient flow (`ward-flow-reducer.ts`, `ADD_PATIENT`) still collects only identity, so a
 * freshly added person legitimately has none of them recorded yet.
 *
 * ⚠️ TWO OF THE NINE ARE NOT SETTLED FOR DISPLAY. Whether Aboriginal or Torres Strait Islander
 * status and interpreter/preferred language belong on a screen at all remains open with the
 * Aboriginal health review — the ruling is only that the record may HOLD them. Where a screen does
 * render them, the placement rule from the ruling stands: not adjacent to each other, and neither
 * directly above a past-psychiatric-history panel. See `person-screen.tsx`.
 *
 * 🔴 OWNER RULING, 2026-09-09/2026-09-10 (`docs/history/archive/dated-notes/owner-decisions-2026-09-09.md` §8-§9),
 * SPLITS THE FIELD ABOVE. What R-2026-09-04-A approved as one merged "sex/gender" fact turned out
 * to hide a real clinical difference: a recorded SEX is one fact about a person, and GENDER — which
 * decides which bed they may go to — is a second, separate one. His words: *"Have sex please and
 * for gender use that as what bed."* Then, asked how many genders and what happens when the two
 * disagree: *"Only two genders as it is for beds… No... treat trans woman as a woman for gender…
 * Clinician fills in gender if not already saved on patient profile."*
 *
 * So the field previously named `sexOrGender` is RENAMED to `sex`, with every seeded value kept
 * exactly as it was — nothing recorded is dropped, only relabelled to say truthfully what it always
 * held: a free-text clinical fact, unconstrained, same as before. `gender` is a NEW, separate
 * field: `"Female" | "Male"`, or `undefined` meaning **not yet recorded** — a distinct state the
 * ruling requires (two fixed values cannot describe every person, and the clinician can only
 * complete what is representably missing). **`gender` is never derived from `sex`.** A person whose
 * `sex` is recorded and whose `gender` is `undefined` is, correctly, a person the gender gate cannot
 * yet place — collapsing the two back together the moment one is absent would silently undo the
 * whole split. See `GENDERS`/`Gender` below and `genderEligibility` in `ward-eligibility.ts`, which
 * is the bed-matching half of this ruling.
 */

/** Synthetic and clearly fictional. See `ward-patients-seed.ts` for why the names are shaped the way
 *  they are — name-like enough that related-name search can be demonstrated, implausible enough as a
 *  Perth patient list that nobody in a room can mistake one for a real person or find their own. */
/**
 * A PERSON's id, distinct from `MovementId` at the type level so the two cannot be interchanged.
 * See `MovementId` in `ward-model.ts` for why. Every patient id in the fixture is `PT-###`.
 */
export type PatientId = `PT-${string}`;

/**
 * `Patient.gender`'s two values, owner ruling 2026-09-09/2026-09-10 (`docs/history/archive/dated-notes/owner-decisions-2026-09-09.md`
 * §9): **"Only two genders as it is for beds. I.e. male bed, female bed."** Deliberately the same
 * two literal values as `Sex` in `ward-model.ts` — the two are read by the same bed-designation
 * check (`sexDesignationAccepts` / `genderEligibility` in `ward-eligibility.ts`) — but this is a
 * SEPARATE type on a SEPARATE field. `Sex` there is a property of a `Movement`/`Referral`; `Gender`
 * here is a property of the person. Nothing narrows one to the other, and nothing should.
 */
/**
 * 🔴 WIDENED BY OWNER RULING R7, 25 September 2026 (`docs/ward-flow/decisions.md`): gender identity
 * is Female, Male, Non-binary or Different term, or not recorded (the field absent) — the same
 * four values as `REFERRAL_GENDERS` (`ward-model.ts`). The two-value history above is kept as
 * written. A person whose gender or sex is anything other than female or male needs a
 * coordinator's recorded review before allocation (`genderReviewNeeded`).
 */
export const GENDERS = ["Female", "Male", "Non-binary", "Different term"] as const;
export type Gender = (typeof GENDERS)[number];

export type Patient = {
  /** Source desk keeps access while registration is not yet linked to a referral. */
  registrationScope?: import("./ward-patient-registration").PatientRegistrationScope;
  id: PatientId;
  /**
   * The record number a clinician would search by. Synthetic, and one of the two search keys the
   * owner named — the other being name plus date of birth.
   */
  umrn: string;
  givenName: string;
  familyName: string;
  /**
   * ISO `YYYY-MM-DD`. **Age is derived from this and never stored**, which is the one-place-per-fact
   * rule arriving where it is most tempting to break: the owner said "Name, Age and DOB", and
   * holding both would let a record state an age that disagrees with its own date of birth. There is
   * one fact here and `patientAgeYears` reads it.
   */
  dateOfBirth: string;

  // ── R-2026-09-04-A. All nine OPTIONAL — see the file header for why. ──────────────────────────

  /** A dignity fact, not a clinical one: how this person wants to be addressed. No inference
   *  attaches to it. */
  preferredName?: string;
  /**
   * A recorded clinical fact on the person, SEPARATE from `gender` below — owner ruling
   * 2026-09-09/2026-09-10 split what this field used to hold as one merged "sex/gender" value.
   * Free text rather than a fixed enum, deliberately: it is a clinical fact, not a bed-matching
   * input, and a closed list picked without clinical input would be a second decision riding on
   * this one's back. Renamed from `sexOrGender`; every seeded value is unchanged.
   */
  sex?: string;
  /**
   * WHICH BED THIS PERSON MAY GO TO — owner ruling 2026-09-09/2026-09-10, and the reason it is a
   * fixed two-value type rather than free text like `sex` above: bed designation itself is only
   * ever `"Female only"` / `"Male only"` / `"Undesignated"`, so a matching field cannot hold a
   * value the thing it is matched against cannot express.
   *
   * `undefined` means **not yet recorded**, a real and expected state — not a default, and NEVER
   * filled in from `sex`. His words: *"Clinician fills in gender if not already saved on patient
   * profile."* Read through `genderEligibility` (`ward-eligibility.ts`), which is the bed-matching
   * gate for this field and refuses to guess when it is absent, with no override.
   */
  gender?: Gender;
  /** Street-level only; the record is not a mailing system. */
  address?: string;
  /** The key a catchment lookup would use (see `ward-catchment.ts`) — not wired to one here. */
  suburb?: string;
  /** Name and, where known, clinic — free text, same reasoning as `sex` above. */
  generalPractitioner?: string;
  /** Which community mental health team covers this person, by name. Not derived from `suburb`:
   *  that derivation is a separate decision `ward-catchment.ts` exists to make carefully, and this
   *  field holds whatever a clinician has actually recorded. */
  catchmentCommunityTeam?: string;
  /** Under the Mental Health Act 2014 (WA) or otherwise — free text; no status machine attaches. */
  legalStatus?: string;
  /** ⚠️ NOT SETTLED FOR DISPLAY. The record may hold it; whether a screen may show it is open with
   *  the Aboriginal health review — see `person-screen.tsx`. */
  aboriginalOrTorresStraitIslanderStatus?: string;
  /** ⚠️ NOT SETTLED FOR DISPLAY, same review, same caveat as the field above. */
  interpreterLanguage?: string;
  /**
   * A community treatment order in force (owner approval 9 Oct 2026). Form code and when it was
   * recorded, by role. D5: no lapse time is held or computed; a person ends it by recording that it
   * ended (`END_COMMUNITY_TREATMENT_ORDER`).
   */
  communityTreatmentOrder?: CommunityTreatmentOrder;
  /** Clinical sitting 26 Dec 2026, Q28g: where the person and their family want them to be. */
  placeWishes?: PlaceWishes;
  /**
   * Note 3 (Josh, 8 Nov 2026): the administrative details a ward clerk records at registration,
   * each optional, typed or chosen as recorded and never inferred. They are record detail: no board,
   * list or transport view carries them (`ward-shared-record-detail.ts`). Listed, in form order, in
   * `ADMIN_DETAIL_FIELDS` below.
   */
  mobilePhone?: string;
  otherPhone?: string;
  email?: string;
  postcode?: string;
  nextOfKinName?: string;
  nextOfKinRelationship?: string;
  nextOfKinPhone?: string;
  supportPersonRole?: string;
  supportPersonName?: string;
  supportPersonPhone?: string;
  medicareNumber?: string;
  medicareReference?: string;
  medicareExpiry?: string;
  dvaFileNumber?: string;
  healthFund?: string;
  concessionCard?: string;
  gpPhone?: string;
  countryOfBirth?: string;
  interpreterRequired?: string;
  maritalStatus?: string;
  advanceHealthDirective?: string;
  enduringGuardian?: string;
  /**
   * WHEN THIS RECORD WAS ADDED through Add patient (`ADD_PATIENT`) — v10 pass 2 (Josh, 10 Oct 2026),
   * so the Add patient page can count "Added today". A fact about the RECORD, never about the person.
   * Absent on every seeded patient and on any patient saved before this field existed.
   */
  addedAt?: Instant;
  /** R2-14-6: identity details a correction replaced, kept and marked Corrected. Absent when none. */
  identityCorrections?: import("./ward-corrections").IdentityCorrection[];
  /**
   * Care plans (Josh, 9 Nov 2026, care plans and safety flags thread: defaults approved). Newest
   * last; recording a new one marks the previous Current one Superseded, never deleted. An
   * attachment keeps its file type and size only. See `ward-patient-care-plans.ts`.
   */
  carePlans?: import("./ward-patient-care-plans").CarePlan[];
  /** A Mental Health Tribunal hearing date as typed, and later its outcome. Never a countdown (D-93). */
  tribunalHearing?: import("./ward-patient-care-plans").TribunalHearing;
  /** Set only when the person or family asks. NEVER derived from the Aboriginal status field. */
  culturalSupportRequested?: import("./ward-patient-care-plans").CulturalSupportRequest;
};

/** Form 5A is the community treatment order form under the Mental Health Act 2014 (WA).
 *  When the order ends, `endedAt` is set on the same record (Documents keeps the Closed form;
 *  mode "cto" only applies while `endedAt` is absent). Recording a new order after an ended one
 *  moves the ended one into `earlier`, inside this same D-38 field, so a second CTO never erases
 *  the first (D-40). Form, times and role only; no lapse time and no typed text. */
export type CommunityTreatmentOrder = {
  form: "5A";
  recordedAt: Instant;
  recordedBy: string;
  endedAt?: Instant;
  /**
   * D-332 (Josh, 2 Dec 2026), item 13: the end time typed from the form when the order was
   * recorded, if one was. Never calculated (D-70, D-93). The ward desk flags it with the Settings
   * bands, as for a form (`communityOrderEndStandings`).
   */
  dueAt?: Instant;
  /** Orders that ended before this one, oldest first. Each has ended, so `endedAt` is required. */
  earlier?: EndedCommunityTreatmentOrder[];
};

type EndedCommunityTreatmentOrder = {
  form: "5A";
  recordedAt: Instant;
  recordedBy: string;
  endedAt: Instant;
  /** D-332 item 13: the end time typed from the form, kept when the next order is recorded. */
  dueAt?: Instant;
};

/** True while a Form 5A is in force (not yet ended). */
export function activeCommunityTreatmentOrder(patient: Patient | undefined): CommunityTreatmentOrder | undefined {
  const order = patient?.communityTreatmentOrder;
  return order && order.endedAt === undefined ? order : undefined;
}

/**
 * The field names, at runtime, so the guard can check the SHAPE rather than the type — a type-only
 * check passes `vitest run` with no `tsc` involved and would let a field through on any run that
 * skipped typecheck.
 */
export const PATIENT_FIELDS = [
  "id",
  "umrn",
  "givenName",
  "familyName",
  "dateOfBirth",
  "preferredName",
  "sex",
  "gender",
  "address",
  "suburb",
  "generalPractitioner",
  "catchmentCommunityTeam",
  "legalStatus",
  "aboriginalOrTorresStraitIslanderStatus",
  "interpreterLanguage",
  "communityTreatmentOrder",
  "placeWishes",
  "addedAt",
  "registrationScope",
  "identityCorrections",
  "mobilePhone",
  "otherPhone",
  "email",
  "postcode",
  "nextOfKinName",
  "nextOfKinRelationship",
  "nextOfKinPhone",
  "supportPersonRole",
  "supportPersonName",
  "supportPersonPhone",
  "medicareNumber",
  "medicareReference",
  "medicareExpiry",
  "dvaFileNumber",
  "healthFund",
  "concessionCard",
  "gpPhone",
  "countryOfBirth",
  "interpreterRequired",
  "maritalStatus",
  "advanceHealthDirective",
  "enduringGuardian",
  "carePlans",
  "tribunalHearing",
  "culturalSupportRequested",
] as const;

/** Note 3 (Josh, 8 Nov 2026): the optional administrative details, in the order Add patient asks. */
export const ADMIN_DETAIL_FIELDS = [
  "mobilePhone",
  "otherPhone",
  "email",
  "postcode",
  "nextOfKinName",
  "nextOfKinRelationship",
  "nextOfKinPhone",
  "supportPersonRole",
  "supportPersonName",
  "supportPersonPhone",
  "medicareNumber",
  "medicareReference",
  "medicareExpiry",
  "dvaFileNumber",
  "healthFund",
  "concessionCard",
  "gpPhone",
  "countryOfBirth",
  "interpreterRequired",
  "maritalStatus",
  "advanceHealthDirective",
  "enduringGuardian",
] as const satisfies readonly (keyof Patient)[];

export type AdminDetailField = (typeof ADMIN_DETAIL_FIELDS)[number];

/** Whether this record was added through Add patient on the same demonstration day as `now`
 *  (instants are minutes from day zero's midnight, so a day is 1440 of them). */
export function patientAddedOnDayOf(patient: Patient, now: Instant): boolean {
  return (
    typeof patient.addedAt === "number" &&
    Number.isFinite(patient.addedAt) &&
    Math.floor(patient.addedAt / 1440) === Math.floor(now / 1440)
  );
}

/** Whole years, from the stored date of birth and a supplied "today". Never stored: see the field's
 *  own comment. `today` is passed rather than read so this stays deterministic. */
export function patientAgeYears(patient: Pick<Patient, "dateOfBirth">, today: Date): number {
  // Read the birth date's own calendar fields. `new Date("YYYY-MM-DD")` is UTC midnight, which
  // local getters read as the day before in zones west of UTC.
  const [year, month, day] = patient.dateOfBirth.slice(0, 10).split("-").map(Number);
  // Compare on the Perth calendar day, not the browser's: a browser west of Perth would otherwise
  // read the day before and show someone a year younger around their birthday.
  const perthToday = perthCalendarDay(today);
  let age = perthToday.year - year;
  const monthDelta = perthToday.monthIndex + 1 - month;
  if (monthDelta < 0 || (monthDelta === 0 && perthToday.day < day)) age -= 1;
  return age;
}

/**
 * D-181 item 11 (Josh, 13 Nov 2026): what a person counts as when their record gives no age, such
 * as a typed date of birth held on this device as the "Typed text not kept" placeholder. Never
 * Adult: an unreadable date used to fall through every band test and land on Adult.
 */
export const AGE_NOT_RECORDED = "Age not recorded";

/** Cohort label derived from date of birth, or `AGE_NOT_RECORDED` when the date gives no age. */
export function patientCohort(
  dateOfBirth: string,
  today: Date | string | number = new Date(),
): "Adult" | "Older adult" | "Youth" | typeof AGE_NOT_RECORDED {
  const now = typeof today === "string" || typeof today === "number" ? new Date(today) : today;
  const age = patientAgeYears({ dateOfBirth }, now);
  if (!/^\d{4}-\d{2}-\d{2}/u.test(dateOfBirth) || !Number.isFinite(age) || age < 0) return AGE_NOT_RECORDED;
  if (age < YOUTH_AGE_BAND_UNDER_YEARS) return "Youth";
  if (age >= OLDER_ADULT_AGE_BAND_FROM_YEARS) return "Older adult";
  return "Adult";
}

/** True when a record's age group fits the date of birth on that day. A Youth band also fits an
 *  18 to 24 year old, because youth services may accept people up to 24 (Josh, 27 Oct 2026).
 *  With no age recorded (D-181 item 11) nothing on the record contradicts the band, so it is not
 *  flagged or refused; no band is guessed from it either. */
export function cohortFitsAge(band: string, dateOfBirth: string, today: Date): boolean {
  const recorded = patientCohort(dateOfBirth, today);
  if (recorded === AGE_NOT_RECORDED) return true;
  if (band === recorded) return true;
  return (
    band === "Youth" &&
    recorded === "Adult" &&
    patientAgeYears({ dateOfBirth }, today) <= YOUTH_SERVICE_NOTE_UP_TO_YEARS
  );
}

/** A UMRN as people type or paste it into an address (shell-6): the synthetic two letters then
 *  digits, or the real WA shape of one letter then seven digits. Either is refused in an address. */
export const UMRN_IN_ADDRESS = /^[A-Za-z]{1,2}\d+$/u;

/**
 * FLOW-17 (D-441 item 5, Josh, 14 Dec 2026): a person added with the UMRN "to allocate later" has a
 * blank UMRN, and it shows as this gap wherever the UMRN shows, until it is filled.
 */
export const UMRN_TO_ALLOCATE = "UMRN to allocate";

/**
 * A UMRN with its label, "UMRN UM100047". A person's blank UMRN reads "UMRN to allocate" (FLOW-17,
 * D-441); a record with no linked person keeps "UMRN not recorded".
 */
export function formatUmrn(umrn: string): string {
  if (umrn === "UMRN not recorded") return "UMRN not recorded";
  if (!umrn?.trim()) return UMRN_TO_ALLOCATE;
  if (umrn.toUpperCase().startsWith("UMRN")) return umrn;
  return `UMRN ${umrn}`;
}

/**
 * `Family, Given`: the one way a list or identity line names a patient (shell-8, 13 Oct 2026), the
 * same order Home, referrals and Recently added already use. `patientDisplayName` stays for speech
 * and boards.
 */
export function patientListName(patient: Pick<Patient, "givenName" | "familyName">): string {
  return `${patient.familyName}, ${patient.givenName}`;
}

/** A date of birth as DD/MM/YYYY, the one format every list shows (shell-8). */
export function formatDateOfBirth(iso: string | null | undefined): string {
  if (!iso) return "DOB not recorded";
  const [y, m, d] = iso.slice(0, 10).split("-");
  return y && m && d ? `${d}/${m}/${y}` : iso;
}

/** `Given Family`, the order a name is spoken and written on a board. */
export function patientDisplayName(patient: Patient): string {
  return `${patient.givenName} ${patient.familyName}`;
}

/**
 * Search by record number or by RELATED name — the owner asked for related-name matching
 * specifically, so this is deliberately not exact-match.
 *
 * "Related" is kept to two rules a person can read and check, rather than a similarity score:
 * a fold that removes case, accents, apostrophes and hyphens; and a prefix match on either name
 * part. So "oconnor" finds "O'Connor", "MARIE-CLAIRE" finds "Marie-Claire", and "hal" finds
 * "Halloway".
 *
 * NOT a fuzzy distance metric, and that is a decision rather than a shortcut. A score threshold
 * cannot be reviewed by anybody: it produces a near-miss nobody can explain and hides a miss nobody
 * can find. Two stated rules can be argued with, which is what a clinician needs from a patient
 * search more than they need cleverness.
 *
 * The record number matches as a SUBSTRING too, the same as the name fields — nothing in this
 * file's own history or the owner's ruling above says the record number must be typed in full.
 * Before this was a substring match, "100001" found nobody while "UM100001" found Talia Halloway,
 * which is backwards from how a clinician actually remembers a record number: the digits are the
 * part they recall, "UM" is the part they don't bother with.
 */
/**
 * Normalizes and checks if a query matches a patient's date of birth across formats:
 * - ISO: YYYY-MM-DD
 * - AU/UK: DD/MM/YYYY, D/M/YYYY, DD-MM-YYYY, DD.MM.YYYY
 * - Digits only: DDMMYYYY, YYYYMMDD
 * - Partial: DD/MM, MM/YYYY, YYYY
 */
function matchDateOfBirth(dobIso: string, query: string): boolean {
  if (!dobIso || !query) return false;
  const clean = query.trim();
  if (clean.length < 2) return false;

  const parts = dobIso.split("-");
  if (parts.length !== 3) return false;
  const [yyyy, mm, dd] = parts;
  const dInt = parseInt(dd, 10);
  const mInt = parseInt(mm, 10);

  const auSlash = `${dd}/${mm}/${yyyy}`;
  const auSlashShort = `${dInt}/${mInt}/${yyyy}`;
  const auHyphen = `${dd}-${mm}-${yyyy}`;
  const auDot = `${dd}.${mm}.${yyyy}`;
  const partialDayMonth = `${dd}/${mm}`;
  const partialMonthYear = `${mm}/${yyyy}`;
  const digitsAu = `${dd}${mm}${yyyy}`;
  const digitsIso = `${yyyy}${mm}${dd}`;

  const qFold = fold(clean);
  const qClean = clean.replace(/\s+/g, "");

  if (
    dobIso.includes(qFold) ||
    auSlash.includes(qClean) ||
    auSlashShort.includes(qClean) ||
    auHyphen.includes(qClean) ||
    auDot.includes(qClean) ||
    partialDayMonth === qClean ||
    partialMonthYear === qClean ||
    digitsAu.includes(qClean) ||
    digitsIso.includes(qClean)
  ) {
    return true;
  }

  const auMatch = clean.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/);
  if (auMatch) {
    const [, qDay, qMonth, qYear] = auMatch;
    const qYearFull = qYear.length === 2 ? (parseInt(qYear, 10) > 30 ? `19${qYear}` : `20${qYear}`) : qYear;
    if (parseInt(qDay, 10) === dInt && parseInt(qMonth, 10) === mInt && (yyyy === qYearFull || yyyy.endsWith(qYear))) {
      return true;
    }
  }

  return false;
}

export type PatientSearchContext = {
  movements?: readonly { acceptedUnitId?: string; clinicalNote?: string; blocker?: string; [key: string]: unknown }[];
  referrals?: readonly {
    destinations?: readonly { acceptedUnitId?: string }[];
    clinicalNote?: string;
    [key: string]: unknown;
  }[];
  units?: readonly { id: string; name: string }[];
};

function getPatientOptionalField(
  patient: Patient,
  field: "primaryDiagnosis" | "presentingComplaint" | "clinicalNotes" | "assignedWard",
): string | undefined {
  if (typeof patient === "object" && patient !== null && field in patient) {
    const val = Reflect.get(patient, field);
    return typeof val === "string" ? val : undefined;
  }
  return undefined;
}

/**
 * The recorded preferred name, shown on search rows as "Goes by" (Josh, card 27, 26 Dec 2026), or
 * `undefined` when none is recorded, this device did not keep it, or it is the given name anyway.
 */
export function patientGoesBy(patient: Pick<Patient, "givenName" | "preferredName"> | undefined): string | undefined {
  const name = patient?.preferredName?.trim();
  return !name || name === TYPED_TEXT_NOT_KEPT || name === patient?.givenName ? undefined : name;
}

// The context argument is part of the public signature that search callers already pass; matching is
// currently patient-record-only, so it is accepted and deliberately unused.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function findPatients(patients: readonly Patient[], typed: string, _context?: PatientSearchContext): Patient[] {
  const query = readPatientQuery(typed);
  const needle = fold(commaNameAsGivenFamily(query));
  if (needle.length === 0) return [];
  // "UM 100001" is the same UMRN as "UM100001".
  const umrnNeedle = needle.replace(/ /g, "");
  return patients.filter((patient) => {
    // 1. Core identity matching: UMRN, given name, family name, full display name
    if (
      fold(patient.umrn).replace(/ /g, "").includes(umrnNeedle) ||
      fold(patient.givenName).startsWith(needle) ||
      fold(patient.familyName).startsWith(needle) ||
      foldPatientSearchHaystack(patientDisplayName(patient)).includes(needle)
    ) {
      return true;
    }
    // Card 27 (26 Dec 2026): surname and first name in either order, and the recorded preferred
    // name, by whole words only.
    const spokenName = `${patientDisplayName(patient)} ${patientGoesBy(patient) ?? ""}`;
    if (everyWordIsWhole(needle, foldPatientSearchHaystack(spokenName))) return true;

    // 2. Date of birth matching (supports DD/MM/YYYY, YYYY-MM-DD, D/M/YYYY, etc.)
    if (matchDateOfBirth(patient.dateOfBirth, query)) {
      return true;
    }

    // 3. Clinical diagnosis & complaint keywords on patient profile
    // These free-text fields are not on the Patient type; read them only if a record carries them.
    const primaryDiagnosis = getPatientOptionalField(patient, "primaryDiagnosis");

    if (primaryDiagnosis && fold(primaryDiagnosis).includes(needle)) {
      return true;
    }
    const presentingComplaint = getPatientOptionalField(patient, "presentingComplaint");
    if (presentingComplaint && fold(presentingComplaint).includes(needle)) {
      return true;
    }
    const clinicalNotes = getPatientOptionalField(patient, "clinicalNotes");
    if (clinicalNotes && fold(clinicalNotes).includes(needle)) {
      return true;
    }

    // 4. Assigned ward matching on patient profile
    const assignedWard = getPatientOptionalField(patient, "assignedWard");
    if (assignedWard && fold(assignedWard).includes(needle)) {
      return true;
    }

    // 5. REMOVED 26 Sept 2026 (Josh, "Yes both"; decisions D-23): matching a patient through the
    // referrals and movements linked to them. It read the patient link outside the allowlist, and
    // typing a ward's name listed everyone accepted there, which disclosed where a person had been
    // referred. Search matches the person's own record only.

    return false;
  });
}

/**
 * Names that differ from what was typed by ONE KEYSTROKE — offered only to a clinician the search
 * has already told "nobody is known", and never as a match.
 *
 * ⚠️ THIS FILE ALREADY REFUSED A FUZZY DISTANCE METRIC, AND THAT REFUSAL STANDS. `findPatients`'s
 * own comment says a score threshold "cannot be reviewed by anybody: it produces a near-miss nobody
 * can explain and hides a miss nobody can find". That objection is right about a SEARCH, whose
 * answer is authoritative — "found" and "not found" are conclusions a clinician acts on.
 *
 * This is not a search and it asserts nothing. It offers names for a human to compare, and the
 * human decides. The asymmetry is what makes it safe: a suggestion this MISSES leaves the clinician
 * exactly where they are today, while a suggestion it WRONGLY offers is bounded, because it is
 * never presented as a match and every candidate is shown with the record number and date of birth
 * that distinguish it.
 *
 * ⚠️ AND THE THRESHOLD IS NOT TUNED — IT IS ONE KEYSTROKE, which is a rule a clinician can read and
 * argue with, exactly the standard `findPatients` set. A letter added, a letter removed, a letter
 * changed, or two adjacent letters swapped. "Halowin" reaches "Hallowin"; "Marowby" reaches
 * "Marrowby"; nothing reaches a different person's name, because real names do not sit one
 * keystroke apart by accident.
 *
 * ⚠️ NEVER MATCHES THE RECORD NUMBER, and this is the sharpest rule here. A record number one
 * keystroke away from another IS ANOTHER PATIENT — there is no near-miss to be helpful about, and
 * suggesting one would invite the exact misattribution this whole feature exists to prevent.
 *
 * Returns candidates in the order the patient list holds them. ⚠️ Deliberately UNRANKED: presenting
 * a "best" match is an invitation, and on this screen an invitation is the hazard. If two names are
 * equally near, the clinician compares two records rather than being nudged at one.
 */
export function nearPatients(patients: readonly Patient[], terms: readonly string[]): Patient[] {
  // ⚠️ A LIST OF TERMS, NOT ONE STRING, AND THE REASON IS THE CASE THIS EXISTS FOR. The search
  // screen supplies one term. The add-patient screen supplies two — and on the exact journey that
  // creates a duplicate, the FAMILY NAME BOX IS EMPTY and the surname is sitting in the forename
  // box, because the prefill puts the whole typed string into `givenName`. A matcher that compared
  // a caller's given name against seeded given names would find nothing for "Halowin". So every
  // term is compared against BOTH name fields of every patient, in both directions.
  //
  // The alternative — one string, called twice, merged by the caller — puts dedupe logic outside
  // this function and lets two result sets disagree about who is nearby. One matcher, one call,
  // one answer.
  // ⚠️ The floor is TWO, not four. A short name one keystroke away ("Ine" vs "Ines") is the exact
  // false negative the old four-character floor produced: a near-spelling warning that could never
  // fire for a short name. Two still refuses the empty string and keeps "one keystroke" meaningful,
  // and `withinOneKeystroke`'s own length check (`|a - b| <= 1`) is what bounds the false positives.
  const needles = terms.map(fold).filter((needle) => needle.length >= 2);
  if (needles.length === 0) return [];
  return patients.filter((patient) => {
    const names = [fold(patient.givenName), fold(patient.familyName)];
    // ⚠️ THERE IS NO "ALREADY FOUND" GUARD HERE, AND ITS REMOVAL IS THE FIX FOR A REAL DEFECT.
    //
    // One stood here: drop a patient when any term exactly matches any of their name fields, on the
    // premise that an exact hit means `findPatients` already showed them. TRUE OF THE SEARCH SCREEN,
    // which passes one term. FALSE OF THE ADD SCREEN, which passes two, because the search that
    // brought the clinician there used only one of them.
    //
    // What it cost: the prefill drops "Halowin" into the given-name box and the warning fires; the
    // clinician does the obvious tidy-up, moving the surname across and typing "Marcus" — and the
    // warning VANISHED, because "marcus" exactly matches a real given name. Right first name,
    // misspelt surname, is the commonest real duplicate there is, and it was the one shape that
    // produced nothing. Found by Ward Builder Two verifying this contract as the caller rather than
    // reading it as a reviewer.
    //
    // Removing it is safe because it was never load-bearing: `withinOneKeystroke` already returns
    // false for identical strings, so a term that exactly matches a name yields no near hit on its
    // own. The guard could only ever subtract, and the only thing it subtracted was this.
    //
    // ⚠️ CONSEQUENCE FOR CALLERS, STATED BECAUSE IT IS A HOLE IF NOBODY OWNS IT: this function
    // cannot report an EXACT duplicate, by construction. `["Marcus", "Hallowin"]` — a clinician
    // re-entering somebody already in the system — returns nothing here and always will. That is
    // correct for a NEAR-spelling matcher, and it means a creation screen needs its own exact-match
    // check beside this one.
    return needles.some((needle) => names.some((name) => name.length >= 2 && withinOneKeystroke(name, needle)));
  });
}

/**
 * True when two strings differ by a single keystroke: one insertion, one deletion, one substitution,
 * or one transposition of adjacent characters (Damerau-Levenshtein distance of exactly 1).
 *
 * Written out rather than imported so the rule the clinician is told about and the rule the code
 * applies are the same thing, readable side by side.
 */
function withinOneKeystroke(a: string, b: string): boolean {
  if (a === b) return false;
  if (Math.abs(a.length - b.length) > 1) return false;

  if (a.length === b.length) {
    const differing: number[] = [];
    for (let i = 0; i < a.length; i += 1) {
      if (a[i] !== b[i]) differing.push(i);
      if (differing.length > 2) return false;
    }
    if (differing.length === 1) return true; // one letter changed
    if (differing.length === 2) {
      const [x, y] = differing;
      // two adjacent letters swapped
      return y === x + 1 && a[x] === b[y] && a[y] === b[x];
    }
    return false;
  }

  // One is exactly one character longer: it must be the shorter one with a single letter inserted.
  const longer = a.length > b.length ? a : b;
  const shorter = a.length > b.length ? b : a;
  let i = 0;
  let j = 0;
  let skipped = false;
  while (i < longer.length && j < shorter.length) {
    if (longer[i] === shorter[j]) {
      i += 1;
      j += 1;
      continue;
    }
    if (skipped) return false;
    skipped = true;
    i += 1;
  }
  return true;
}

/** The identity fields the add-patient form collects, and the only ones a duplicate check reads. */
export type PatientIdentityDraft = {
  umrn: string;
  givenName: string;
  familyName: string;
  dateOfBirth: string;
};

/**
 * Everything a creation screen needs to know about who this person might already be, in ONE call
 * and ONE answer, with each claim arriving already distinguished.
 *
 * ⚠️ THE TIERS ARE DIFFERENT CLAIMS, NOT DEGREES OF CONFIDENCE, and they are kept apart because a
 * screen must be able to say each one flatly. A caller that had to work out WHY somebody was
 * returned would be re-implementing this matcher in its renderer, and the two would drift.
 *
 * ⚠️ AND `nearSpelling` HERE EXCLUDES ANYONE ALREADY NAMED ABOVE. A person listed twice in one
 * notice — "this may be the same person" under a heading that already said "this IS that record" —
 * teaches a reader to skim both. Done here rather than left to the caller, because a rule that
 * depends on somebody remembering to subtract is a rule that eventually is not applied.
 */
export type DuplicateCandidates = {
  /**
   * ⚠️ NOT A RESEMBLANCE. A record number is unique by definition, so a typed one that already
   * exists is a COLLISION: either it is the same person, or somebody mistyped. There is no third
   * reading in which a new patient legitimately holds that number.
   */
  recordNumberCollision: Patient[];
  /** Given name, family name and date of birth all match. */
  sameNameSameBirthDate: Patient[];
  /**
   * Given and family name match and the date of birth DOES NOT CONFIRM they are the same person.
   * ⚠️ NAMED FOR WHAT IT KNOWS RATHER THAN "different date of birth", because it also covers a
   * draft with NO date of birth typed yet — and "different" would be a false statement about a
   * blank field. The clinician's action is the same either way: open the record and look. The
   * caller's wording has to be true of both, so the tier name is too.
   */
  sameNameBirthDateNotMatched: Patient[];
  /** One keystroke away — see `nearPatients`. Never anyone already named above. */
  nearSpelling: Patient[];
};

/**
 * ⚠️ THIS DOES NOT BLOCK AND MUST NEVER BE BUILT AS A GATE. A clinician who cannot proceed types a
 * DIFFERENT record number, which puts a knowingly wrong identifier into a clinical record — worse
 * than the duplicate this exists to prevent. It reports; the human decides.
 */
export function duplicateCandidates(patients: readonly Patient[], draft: PatientIdentityDraft): DuplicateCandidates {
  const umrn = fold(draft.umrn);
  const given = fold(draft.givenName);
  const family = fold(draft.familyName);
  const born = draft.dateOfBirth.trim();

  const recordNumberCollision = umrn.length === 0 ? [] : patients.filter((patient) => fold(patient.umrn) === umrn);

  const sameName =
    given.length === 0 || family.length === 0
      ? []
      : patients.filter((patient) => fold(patient.givenName) === given && fold(patient.familyName) === family);

  const sameNameSameBirthDate = born.length === 0 ? [] : sameName.filter((patient) => patient.dateOfBirth === born);
  const sameNameBirthDateNotMatched = sameName.filter((patient) => !sameNameSameBirthDate.includes(patient));

  const alreadyNamed = new Set<Patient>([
    ...recordNumberCollision,
    ...sameNameSameBirthDate,
    ...sameNameBirthDateNotMatched,
  ]);

  return {
    recordNumberCollision,
    sameNameSameBirthDate,
    sameNameBirthDateNotMatched,
    // ⚠️ The record number is deliberately NOT a term here. `nearPatients` never near-matches a
    // record number, and passing one in would be asking it to try.
    nearSpelling: nearPatients(patients, [draft.givenName, draft.familyName]).filter(
      (patient) => !alreadyNamed.has(patient),
    ),
  };
}

export type DuplicateMatchKind = "record-number" | "same-name-same-dob" | "same-name" | "near";

/** One wording for each tier, shared by Add a patient and the referral drawer's new-patient form. */
export const DUPLICATE_MATCH_LABEL: Record<DuplicateMatchKind, string> = {
  "record-number": "Record number collision",
  "same-name-same-dob": "Same name & DOB",
  "same-name": "Same name",
  near: "Similar spelling",
};

/** Every candidate once, strongest reason first: the exact tiers, then near spellings. */
export function orderedDuplicateMatches(
  candidates: DuplicateCandidates,
): { patient: Patient; kind: DuplicateMatchKind }[] {
  const out: { patient: Patient; kind: DuplicateMatchKind }[] = [];
  const add = (list: readonly Patient[], kind: DuplicateMatchKind) => {
    for (const patient of list) if (!out.some((entry) => entry.patient.id === patient.id)) out.push({ patient, kind });
  };
  add(candidates.recordNumberCollision, "record-number");
  add(candidates.sameNameSameBirthDate, "same-name-same-dob");
  add(candidates.sameNameBirthDateNotMatched, "same-name");
  add(candidates.nearSpelling, "near");
  return out;
}

export const NEAR_MATCH_MINIMUM_TERM_LENGTH = 4;

/**
 * Whether enough is typed for "no match" to mean something: a record number, both names, or one
 * name long enough to near-match.
 */
export function duplicateCheckHasInput(draft: PatientIdentityDraft): boolean {
  return (
    draft.umrn.trim().length > 0 ||
    (draft.givenName.trim().length > 0 && draft.familyName.trim().length > 0) ||
    [draft.givenName, draft.familyName].some((term) => term.trim().length >= NEAR_MATCH_MINIMUM_TERM_LENGTH)
  );
}

/**
 * Whether two record numbers (UMRNs) name the same person: surrounding spaces and letter case do
 * not count, the rule ADD_PATIENT's uniqueness check uses. Shared so every record-number match agrees.
 */
export function sameRecordNumber(left: string, right: string): boolean {
  return left.trim().toLowerCase() === right.trim().toLowerCase();
}

/**
 * Whether a typed UMRN is only a placeholder word ("UMRN not recorded", "to allocate", "TBC"), which
 * is no record number. No format is enforced beyond that: the app accepts the UMRNs the wards use.
 */
export const UMRN_PLACEHOLDER_REFUSAL = "Type the real UMRN, not a placeholder.";
export function umrnIsPlaceholder(umrn: string): boolean {
  const letters = umrn.toLowerCase().replace(/[^a-z]/gu, "");
  if (/\d/u.test(umrn)) return false;
  if (letters === "") return true;
  return /^(umrn)?(notrecorded|notallocated|toallocate|toallocatelater|allocatelater|unknown|none|nil|na|tbc|tba|pending)$/u.test(
    letters,
  );
}

// Letters NFD does not split into a base letter and a mark (CL-5, 5 Nov 2026): "ostergaard" finds
// Østergaard and "lukasz" finds Łukasz.
const UNSPLIT_LETTERS: Readonly<Record<string, string>> = { ø: "o", ł: "l", đ: "d", æ: "ae", œ: "oe", ß: "ss" };

function foldWith(value: string, joiner: string): string {
  // Audit 24-7 (CT-23): runs of spaces count as one, so a doubled space still matches.
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[øłđæœß]/g, (letter) => UNSPLIT_LETTERS[letter] ?? letter)
    .replace(/['’-]/g, joiner)
    .replace(/\s+/g, " ")
    .trim();
}

/** Fold text the way `findPatients` does before comparing needles and haystacks. */
export function foldPatientSearchText(value: string): string {
  return foldWith(value, "");
}

/**
 * A name or record folded as a haystack to search: the folded text, then again with each apostrophe
 * or hyphen read as a space when that differs, so "obrien" and "o brien" both find O'Brien and
 * "smith jones" finds Smith-Jones (CL-5, 5 Nov 2026). Fold the typed needle with
 * `foldPatientSearchText`; equality checks keep using that one form.
 */
export function foldPatientSearchHaystack(value: string): string {
  const joined = foldWith(value, "");
  const spaced = foldWith(value, " ");
  return joined === spaced ? joined : `${joined} ${spaced}`;
}

/**
 * "Family, Given" reads as "Given Family", the same rule as normaliseCommaNameQuery in
 * search/ward-smart-search.ts (inlined: that module imports this one).
 */
function commaNameAsGivenFamily(query: string): string {
  const trimmed = query.trim();
  if (!trimmed.includes(",") || /\d/.test(trimmed)) return trimmed;
  const parts = trimmed
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
  if (parts.length === 2) return `${parts[1]} ${parts[0]}`;
  return parts.join(" ");
}

function fold(value: string): string {
  return foldPatientSearchText(value);
}

/**
 * WF-03 (live test, 5 Nov 2026): two people can share a name, so a row shows the age beside the
 * UMRN. " · 42y", or "" when the person, the date of birth or the board's day zero is unknown.
 */
export function patientAgeText(
  patient: Pick<Patient, "dateOfBirth"> | undefined,
  dayZero: Date | undefined,
  now: Instant,
): string {
  if (!patient?.dateOfBirth || dayZero === undefined) return "";
  const years = patientAgeYears(patient, calendarDateOf(now, dayZero));
  return Number.isFinite(years) && years >= 0 ? ` · ${years}y` : "";
}
