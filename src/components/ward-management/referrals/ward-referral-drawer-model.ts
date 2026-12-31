import type { AlternativeMarks } from "./referral-alternatives";
import { Hospital, Siren, User, Users } from "lucide-react";
import { PATIENT_KEY_PREFIX } from "./referral-patient-key";
import { useMemo } from "react";
import { formTitleForCode } from "@/lib/form-register";
import { useOptionalWardFlow } from "@/components/ward-management/ward-flow-provider";
import { unitHasLockedBeds, unitHasOpenBeds } from "@/components/ward-management/ward-bed-designation";
import type { ReferralAgeBand } from "@/components/ward-management/ward-model-vocabulary";
import type { WardChoiceReasons } from "@/components/ward-management/ward-choice-checks";
import { involuntaryBedNeededForLegalStatus } from "@/components/ward-management/ward-eligibility";
import { SELECTABLE_LEGAL_FORMS } from "@/components/ward-management/ward-legal-forms";
import { calendarDateOf, type Instant } from "@/components/ward-management/ward-clock";
import { MONTH_SHORT } from "@/components/ward-management/ward-month-names";
import { bedStates, networkNamedHolds } from "@/components/ward-management/ward-bed-states";
import { typedClock } from "@/components/ward-management/ward-legal-time-as-typed";
import { currentLegalPosition } from "@/components/ward-management/ward-legal-form-progression";
import {
  RECORDED_SEXES,
  type AtsCategory,
  type HomeRegion,
  type RecordedSex,
  type ReferralGender,
  type Cohort,
  type HealthService,
  type Movement,
  type Referral,
  type ReferralDestination,
  type Unit,
} from "@/components/ward-management/ward-model";
import type { Admission } from "@/components/ward-management/ward-admissions";
import { resolveSubjectPatient } from "@/components/ward-management/ward-patient-resolver";
import { patientAgeYears, UMRN_TO_ALLOCATE, type Patient } from "@/components/ward-management/ward-patients";
import { unitHealthService } from "@/components/ward-management/ward-service-scope";
import { edById, siteByCode, siteDirectory } from "@/components/ward-management/ward-sites";
import { type NotOnSendingWardReason } from "@/components/ward-management/ward-change-reasons";
import { type CommunityReferralPurpose } from "@/components/ward-management/ward-model-referral-parts";
import {
  communityReferralPurposeLabel,
  COORDINATOR_TO_PLACE,
  COORDINATOR_TO_PLACE_RECIPIENT,
} from "@/components/ward-management/ward-referrals";
import type { DocumentationDraft } from "./referral-flow-panels";
import {
  GENDER_UNANSWERED,
  REFERRAL_GENDER_NOT_RECORDED,
  referralGenderOf,
  type ClearanceChecklist,
  type ReferralContact,
  type ReferralGenderAnswer,
  type ReferralNeeds,
  referrerPhoneError,
} from "./referral-submission";
import { originName, sourceWardName } from "@/components/ward-management/ward-movement-origin";

/**
 * The referral slide-out's constants, types and pure helpers, moved unchanged from
 * `ward-referral-drawer.tsx` so its sections can share them.
 */

/**
 * The legal-status choices, as bare register codes. Their visible text is built from the Chief
 * Psychiatrist register at render time by `legalStatusOptionLabel` below — never written here.
 *
 * WT-14 (walk-through, 26 Oct 2026): the referral offered only 1A, 4A and 5A while the ED raise,
 * Pull the bed and the ward's placement form offered the full intake list, so a patient on a 3B
 * could not be referred as one. The codes now come from the one intake list
 * (`SELECTABLE_LEGAL_FORMS`), in its order. The clinician chooses the form (product owner,
 * 24 Aug 2026), so no stage narrows it.
 *
 * `"Voluntary"` is not a form code and the register has no entry for it, so that option keeps its
 * own label and is not in this list.
 */
export const LEGAL_STATUS_FORM_CODES: readonly string[] = SELECTABLE_LEGAL_FORMS.map((form) => form.code);

/**
 * "Form 4A (Transport order)" — the register's own title, looked up at render time.
 *
 * Mirrors `ward-legal-forms.ts`'s `legalFormName` exactly, including its `null` contract: a code
 * the register does not list renders as the BARE code, never a substituted or locally-invented
 * title. It is a small function of its own rather than a call to that one because `legalFormName`
 * takes a whole `LegalForm`, and this select owns bare codes with no form record behind them —
 * casting a `{ code }` object into a `LegalForm` would assert a shape that does not exist here.
 *
 * ⚠️ **THE POINT IS THAT THE TITLE IS NEVER SOURCE TEXT.**
 * `tests/ward-form-labels-from-register.test.ts` scans this directory's string literals and JSX
 * text for `Form <code> (<description>)` and fails on any match, on the reasoning that a correctly
 * built label is computed by a function call and so cannot appear as a literal. Writing a title
 * back into the JSX re-breaks that guard, which is how the three labels this replaced were caught.
 */
export function legalStatusOptionLabel(code: string): string {
  const title = formTitleForCode(code);
  return title === null ? `Form ${code}` : `Form ${code} (${title})`;
}

export type WardReferralDrawerProps = {
  onClose: () => void;
  onSelectPatient?: (patientId: string) => void;
  withBackdrop?: boolean;
  /** Where the referral comes from. Sets the sample patient and the referring source. */
  initialCategory?: "community" | "ed" | "ward";
  /** Where the referral goes: the slide-out's first choice, Refer to. */
  initialDestination?: "ward" | "community" | "ed";
  /** A `Patient.id` from a Refer link. Used only when the record holds that person. */
  initialPatientId?: string;
  /** A `siteDirectory` code from a Refer link, for the referring site. */
  initialOriginSiteCode?: string;
  /** The referring community team's name, when the slide-out is opened from that team's page. */
  initialSendingTeam?: string;
  /** The community team to refer to, when it was chosen before opening (REG-269). */
  initialRecipientTeam?: string;
  /** Wards chosen before opening (Home's shortlist), preselected on the Wards step. */
  initialUnitIds?: readonly string[];
  /**
   * Filled with the slide-out's own close, which asks before discarding a draft. The sheet around
   * it calls this for Escape and its backdrop so those ask too.
   */
  closeRequestRef?: React.MutableRefObject<(() => void) | null>;
};

export type MockPatientProfile = {
  id: string;
  name: string;
  /** Whole years, or empty when the record holds no date of birth. */
  age: string;
  /** The first letter of the recorded sex, or empty when none is recorded. */
  gender: string;
  umrn: string;
  dob: string;
  medicare: string;
  origin: string;
  legalStatus: string;
  recordedExpiry: string;
  security: string;
  initials: string;
  provisionalDiag: string;
  doctorNote: string;
  clinicalSummary: string;
  cohort: string;
  suburb: string;
  catchment: string;
  destType: string;
  urgency: string;
  transitNote: string;
  riskFlags: {
    aggression: boolean;
    absconding: boolean;
    medical: boolean;
    vulnerable: boolean;
    suicide: boolean;
    securityEscort: boolean;
    fallsRisk: boolean;
    cognitiveImpairment: boolean;
    needsHelpToMove: boolean;
    guardianAppointed: boolean;
  };
};

export const NOT_RECORDED = "Not recorded";

/**
 * D-69's one rule lives with the eligibility gates (`ward-eligibility.ts`), which acceptance also
 * reads; the drawer re-exports it so the two can never disagree.
 */
export { involuntaryBedNeededForLegalStatus };

export { GENDER_UNANSWERED, REFERRAL_GENDER_NOT_RECORDED, referralGenderOf, type ReferralGenderAnswer };

/**
 * WS-01: the person's recorded sex and gender identity, for the drawer to start from. The patient
 * record comes first; where it has none, the person's open journey (the ED board row a referral is
 * written from, which `patientKeyFor` opens the drawer on) is used, because that is what the board
 * already shows. Nothing is guessed: with neither recorded, sex reads "Not recorded" and gender
 * stays unanswered for the referrer.
 */
export function recordedSexAndGender(
  record: Pick<Patient, "sex" | "gender"> | undefined,
  journey: Pick<Movement, "sex" | "gender"> | undefined,
): { sex: RecordedSex; gender: ReferralGender | "" } {
  const recordSex = RECORDED_SEXES.find((sex) => sex === record?.sex && sex !== "Not recorded");
  const journeySex = journey?.sex === "Not recorded" ? undefined : journey?.sex;
  return {
    sex: recordSex ?? journeySex ?? "Not recorded",
    gender: record?.gender ?? journey?.gender ?? "",
  };
}

/** The ward destinations a referral drawer sends, one per chosen unit, from what the drawer records. */
export function wardReferralDestinations(
  unitIds: readonly string[],
  needs: {
    sex: RecordedSex;
    gender: ReferralGenderAnswer;
    security: string;
    legalStatus: string | null | undefined;
    highAcuity: boolean;
  },
): Extract<ReferralDestination, { kind: "psychiatric_ward" }>[] {
  return unitIds.map((unitId) => ({
    kind: "psychiatric_ward",
    unitId,
    sex: needs.sex,
    gender: referralGenderOf(needs.gender),
    secureBedNeeded: needs.security === "Secure",
    involuntaryBedNeeded: involuntaryBedNeededForLegalStatus(needs.legalStatus),
    highAcuityNursingNeeded: needs.highAcuity,
  }));
}

/** Item 28 (D-305): the one ward arm the bed coordinator places, when no ward matches. */
export function coordinatorToPlaceDestination(
  needs: Parameters<typeof wardReferralDestinations>[1],
): Extract<ReferralDestination, { kind: "psychiatric_ward" }> {
  const arm = wardReferralDestinations(["none"], needs)[0]!;
  delete arm.unitId;
  return { ...arm, coordinatorToPlace: true };
}

/**
 * The drawer's sample patients: four real movements and one unregistered walk-in. Only the form
 * mode and the transport picked first are set here; every fact about the person comes from the
 * record through `sampleProfile`.
 *
 * These used to be typed-in profiles laid over real movement ids, each with a made-up name,
 * Medicare number, diagnosis, doctor, clinical summary and risk flags. WF-009 read "Tobias Wren"
 * where the record says Bao Davenport, and the medical-clearance switch below writes to that real
 * movement (25 September 2026 audit, A6). Josh chose "Real details" on 25 September 2026: the
 * record's own name, record number, origin, legal status and urgency, "Not recorded" where it holds
 * none, and the free-text fields start empty.
 */
export const SAMPLE_PATIENTS: Record<string, { destType: string }> = {
  "WF-009": { destType: "ward" },
  "WF-004": { destType: "ward" },
  "WF-002": { destType: "community" },
  "WF-006": { destType: "ward" },
  custom: { destType: "ward" },
};

/**
 * A2-3 (audit 13 Oct 2026): a sheet opened with no named person starts on nobody, never a demo
 * person from another site. Sending stays blocked until a patient is found or added.
 */
export const NO_PATIENT_KEY = "none";

/**
 * A9-11: a ward referral requests transport only when the referrer chose a vehicle. Transport left
 * "Not chosen" ("") or "Family or carer" asks for none.
 */
export function transportRequested(destType: DrawerCategory, transport: string): boolean {
  return destType === "ward" && transport !== "" && transport !== "carer" && transport !== "Family or carer";
}

/**
 * A9-10 (Josh, 13 Nov 2026, Q2: no clinical choice starts selected): the bed security a referral
 * opens with is what the record says, and nothing when the record says nothing. Never "Open".
 */
export function recordedBedSecurity(recorded: string): "Secure" | "Open" | "" {
  const word = recorded.trim().toLowerCase();
  if (word.includes("secure") || word === "locked") return "Secure";
  return word === "open" ? "Open" : "";
}

/** A registered person with no open movement is picked by this key, `patient:<id>`. */
export { PATIENT_KEY_PREFIX };

const NO_RISK_FLAGS: MockPatientProfile["riskFlags"] = {
  aggression: false,
  absconding: false,
  medical: false,
  vulnerable: false,
  suicide: false,
  securityEscort: false,
  fallsRisk: false,
  cognitiveImpairment: false,
  needsHelpToMove: false,
  guardianAppointed: false,
};

export function sampleProfile(
  key: string,
  record: {
    movements: Movement[];
    patients: Patient[];
    referrals: Referral[];
    dayZero: Date;
    /** WF-J03: with these, a ward-to-ward journey's origin is its sending ward. */
    admissions?: readonly Pick<Admission, "id" | "unitId">[];
    units?: readonly Pick<Unit, "id" | "name">[];
  },
  now: Instant,
): MockPatientProfile {
  const sample = SAMPLE_PATIENTS[key] ?? SAMPLE_PATIENTS.custom!;
  const movement = record.movements.find((candidate) => candidate.id === key);
  const registered = key.startsWith(PATIENT_KEY_PREFIX)
    ? record.patients.find((candidate) => candidate.id === key.slice(PATIENT_KEY_PREFIX.length))
    : undefined;
  const blank = {
    id: key,
    medicare: NOT_RECORDED,
    provisionalDiag: "",
    doctorNote: "",
    clinicalSummary: "",
    destType: sample.destType,
    transitNote: "",
    riskFlags: NO_RISK_FLAGS,
  };
  if (!movement && registered) {
    const years = patientAgeYears(registered, calendarDateOf(now, record.dayZero));
    // "Not recorded" is a placeholder, never a marker: fall through to the recorded gender.
    const sexOrGender = registered.sex && registered.sex !== "Not recorded" ? registered.sex : registered.gender;
    return {
      ...blank,
      name: `${registered.familyName}, ${registered.givenName}`,
      age: Number.isFinite(years) && years >= 0 ? String(years) : "",
      gender: sexOrGender ? sexOrGender.charAt(0).toUpperCase() : "",
      umrn: registered.umrn || UMRN_TO_ALLOCATE,
      dob: registered.dateOfBirth || NOT_RECORDED,
      origin: NOT_RECORDED,
      // A registered person with no ED stay has no legal status on record here; never assume one.
      legalStatus: NOT_RECORDED,
      recordedExpiry: "not recorded",
      // A9-10 (Q2 ruling, 13 Nov 2026): nothing recorded, so bed security starts unanswered.
      security: "",
      initials: `${registered.givenName.charAt(0)}${registered.familyName.charAt(0)}`.toUpperCase(),
      cohort: NOT_RECORDED,
      suburb: registered.suburb ?? "",
      catchment: registered.catchmentCommunityTeam ?? "",
      urgency: "",
    };
  }
  if (!movement && key === NO_PATIENT_KEY) {
    return {
      ...blank,
      name: "No patient chosen",
      age: "",
      gender: "",
      umrn: NOT_RECORDED,
      dob: NOT_RECORDED,
      origin: NOT_RECORDED,
      legalStatus: NOT_RECORDED,
      recordedExpiry: "not recorded",
      // A9-10 (Q2 ruling, 13 Nov 2026): nothing recorded, so bed security starts unanswered.
      security: "",
      initials: "",
      cohort: NOT_RECORDED,
      suburb: "",
      catchment: "",
      urgency: "",
    };
  }
  if (!movement) {
    return {
      ...blank,
      name: "Unregistered Walk-In",

      age: "",
      gender: "",
      umrn: NOT_RECORDED,
      dob: NOT_RECORDED,
      origin: NOT_RECORDED,
      legalStatus: NOT_RECORDED,
      recordedExpiry: "not recorded",
      // A9-10 (Q2 ruling, 13 Nov 2026): nothing recorded, so bed security starts unanswered.
      security: "",
      initials: "UR",
      cohort: NOT_RECORDED,
      suburb: "",
      catchment: "",
      urgency: "",
    };
  }
  const info = resolveSubjectPatient(movement, record);
  const patient = info.patient;
  const years = patient ? patientAgeYears(patient, calendarDateOf(now, record.dayZero)) : Number.NaN;
  // Audit H4 (14 Nov 2026): the one current legal position. A form a person recorded as ended, and
  // its old typed end, are never sent on as current (D-210 (Josh, 14 Nov 2026), ruling 7).
  const position = currentLegalPosition(movement);
  const dueAt = position.dueAt;
  const movementSexOrGender = patient?.sex ?? patient?.gender ?? movement.sex;
  return {
    ...blank,
    // Surname first in the header and Before you send list (D-83, bug list row 18).
    name: info.formalName,
    age: Number.isFinite(years) && years >= 0 ? String(years) : "",
    gender:
      movementSexOrGender && movementSexOrGender !== "Not recorded" ? movementSexOrGender.charAt(0).toUpperCase() : "",
    umrn: info.umrn,
    dob: patient?.dateOfBirth ?? NOT_RECORDED,
    origin:
      (record.admissions && record.units ? sourceWardName(movement, record.admissions, record.units) : undefined) ??
      originName(movement) ??
      NOT_RECORDED,
    legalStatus: position.formWords && !position.ended ? position.formWords : movement.legalStatus,
    recordedExpiry:
      dueAt === undefined ? "not recorded" : `${typedClock(dueAt, now, record.dayZero)}, clinician-entered`,
    security: movement.security,
    initials: info.initials,
    cohort: movement.cohort,
    suburb: patient?.suburb ?? "",
    catchment: patient?.catchmentCommunityTeam ?? "",
    urgency: String(movement.urgency),
  };
}

/** "42M" as before when both are recorded; otherwise it says which part is missing. */
export function ageSexLabel(profile: MockPatientProfile): string {
  if (profile.age && profile.gender) return `${profile.age}${profile.gender}`;
  if (profile.age) return `${profile.age}, sex not recorded`;
  if (profile.gender) return `age not recorded, ${profile.gender}`;
  return "age and sex not recorded";
}

export type WardCapacityRecord = {
  unitId: string;
  siteCode: string;
  name: string;
  hospital: string;
  healthService: HealthService | undefined;
  cohort: Cohort;
  security: "Open" | "Secure";
  /** REG-179: a ward with both kinds of bed is offered for either need. */
  hasLockedBeds: boolean;
  hasOpenBeds: boolean;
  readyBeds: number;
  /** `bedStates().pulled` — allocated to a named patient who has not arrived yet. */
  pulledBeds: number;
  /** `bedStates().closed` — physically empty, but the ward is not offering it. */
  closedBeds: number;
  /** Beside `readyBeds`, never inside it: how many are still being made ready (D-179 item 8). */
  pendingPreparation?: number;
};

/**
 * Every ward in the network, with its live bed figures, read from the model.
 *
 * This used to be a typed-in list of eleven wards with typed bed counts. Five of those wards do not
 * exist in the network, and outside the provider the typed counts were shown as they stood (25
 * September 2026 audit, A6). "Secure" means a wholly locked ward, the meaning the model's own
 * restriction notice gives it (`isMoreRestrictiveThanRequired`, `ward-derivations.ts`).
 */
export function useWardCapacity(): WardCapacityRecord[] {
  // Outside the provider this returns null, so the drawer shows no capacity rows rather than
  // throwing. Same result as the old try/catch around useWardFlow, without breaking hook rules.
  const flow = useOptionalWardFlow();
  const units = flow?.units;
  const bedReleases = flow?.bedReleases;
  const admissions = flow?.admissions;
  const leaveBeds = flow?.leaveBeds;
  const movements = flow?.movements;
  const referrals = flow?.referrals;
  return useMemo(() => {
    if (!units || !bedReleases) return [];
    // A16-25 (3.4): a bed named for an incoming patient is held, as on Capacity.
    const holds = networkNamedHolds(movements ?? [], referrals ?? []);
    return units.map((unit) => {
      // The ruled bed boxes (`ward-bed-states.ts`): Ready · Pulled · Closed · Occupied.
      const states = bedStates(unit, admissions ?? [], bedReleases, leaveBeds ?? [], holds);
      return {
        unitId: unit.id,
        siteCode: unit.siteCode,
        name: unit.name,
        hospital: siteByCode(unit.siteCode)?.name ?? unit.siteCode,
        healthService: unitHealthService(unit),
        cohort: unit.cohort,
        security: unitHasOpenBeds(unit) ? "Open" : "Secure",
        hasLockedBeds: unitHasLockedBeds(unit),
        hasOpenBeds: unitHasOpenBeds(unit),
        readyBeds: states.ready,
        pulledBeds: states.pulled,
        closedBeds: states.closed,
        // D-179 item 8: the beds taken off `readyBeds` above, from the same `bedStates` call.
        pendingPreparation: states.beingMadeReady,
      };
    });
  }, [units, bedReleases, admissions, leaveBeds, movements, referrals]);
}

export type DrawerCategory = "community" | "ed" | "ward";
export type DrawerView = "new" | "inbox";
export type DrawerSection = "patient" | "referral" | "documentation" | "placement";

/**
 * Refer to, the slide-out's first choice (Josh, 8 Oct 2026, option B). Where the referral goes
 * names the last two steps and the list of places to choose from.
 */
export const DESTINATIONS: Record<
  DrawerCategory,
  { label: string; icon: typeof User; check: string; place: string; places: string; phrase: string }
> = {
  ward: { label: "Ward", icon: Hospital, check: "Clearance", place: "ward", places: "Wards", phrase: "a ward" },
  community: {
    label: "Community",
    icon: Users,
    check: "Documents",
    place: "team",
    // D-77 short form: a community referral goes to one team.
    places: "Team",
    phrase: "a community team",
  },
  ed: { label: "ED", icon: Siren, check: "Documents", place: "ED", places: "EDs", phrase: "an emergency department" },
};

const SECTION_IDS: readonly DrawerSection[] = ["patient", "referral", "documentation", "placement"];

const COMMUNITY_SECTION_IDS = SECTION_IDS.filter((id) => id !== "documentation");

/** D-77 short form: a community referral has no Documents step. Its one clearance question is on Referral. */
export function sectionIdsFor(destination: DrawerCategory): readonly DrawerSection[] {
  return destination === "community" ? COMMUNITY_SECTION_IDS : SECTION_IDS;
}

export function sectionLabel(id: DrawerSection, destination: DrawerCategory): string {
  if (id === "patient") return "Patient";
  if (id === "referral") return "Referral";
  return id === "documentation" ? DESTINATIONS[destination].check : DESTINATIONS[destination].places;
}

/** "1 ward" or "2 wards". */
export function countOf(count: number, destination: DrawerCategory): string {
  const { place, places } = DESTINATIONS[destination];
  return `${count} ${count === 1 ? place : places.toLowerCase() === "eds" ? "EDs" : places.toLowerCase()}`;
}

// H-0821: one risk flag list for every screen.
export { RISK_FLAG_LABELS } from "@/components/ward-management/referral-risk-flags";

export const DESTINATION_LABELS: Record<DrawerCategory, string> = {
  ward: "Ward bed",
  community: "Community team",
  ed: "ED psychiatry",
};

const MONTHS = MONTH_SHORT;

/** "1991-09-17" as "17 Sep 1991"; anything else is shown as recorded. */
export function formatDob(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return value;
  const month = MONTHS[Number(match[2]) - 1];
  return month ? `${Number(match[3])} ${month} ${match[1]}` : value;
}

/** How many answers the Documents step still needs, counted the way `documentationError` checks them. */
export function documentationNeeded(draft: DocumentationDraft): number {
  let needed = 0;
  if (!draft.medical) needed += 1;
  // FORM-REF (Josh, 5 Nov 2026): the expected clearance time and contact warn, never block.
  if (draft.additional === "yes" && !draft.charts.some((chart) => chart.kind === "other")) needed += 1;
  return needed;
}

/** Every answer the Documents step asks for, the denominator `documentationNeeded` counts against. */
export function documentationItems(draft: DocumentationDraft): number {
  return 1 + (draft.additional === "yes" ? 1 : 0);
}

/**
 * Per-field contact warnings for display. FORM-REF (Josh, 5 Nov 2026): none of them blocks a send,
 * and the email (finding 44) is never named.
 */
export function contactFieldErrors(
  contact: ReferralContact,
  /** REG-175: required items are still left, so Send is locked and no warning may say you can send. */
  sendLocked = false,
): Partial<Record<keyof ReferralContact, string>> {
  const errors: Partial<Record<keyof ReferralContact, string>> = {};
  // C14: a typed number Send refuses says so in Send's own words; only a short one is a warning.
  const phoneRefused = referrerPhoneError(contact.phone);
  // REG-175: while Send refuses that number, no other field says you can still send.
  const gap = (words: string) => (phoneRefused || sendLocked ? words : `${words} You can still send.`);
  if (!contact.name.trim()) errors.name = gap("Name not recorded.");
  if (phoneRefused) errors.phone = phoneRefused;
  else if (!/^[+\d\s().-]+$/.test(contact.phone) || contact.phone.replace(/\D/g, "").length < 8)
    errors.phone = contact.phone.trim() ? gap("This phone number cannot be rung.") : gap("Phone number not recorded.");
  if (!contact.role.trim()) errors.role = gap("Role not recorded.");
  if (!contact.location.trim()) errors.location = gap("Location or service not recorded.");
  return errors;
}

/** D-74: a community team arm only once the referrer has said what it is for. */
export function communityDestinations(team: string, purpose: CommunityReferralPurpose | "") {
  return purpose ? [{ kind: "community_team" as const, teamName: team, purpose }] : [];
}

export function wardRecipientLabels(destinations: ReferralDestination[], wards: WardCapacityRecord[]): string[] {
  return destinations.flatMap((destination) => {
    if (destination.kind !== "psychiatric_ward") return [];
    const ward = wards.find((record) => record.unitId === destination.unitId);
    return ward ? [`${ward.hospital} · ${ward.name}`] : [];
  });
}

/** The one chosen community team or department, named; a team says what it is for once chosen (D-74). */
export function singleRecipientLabel(
  community: boolean,
  recipient: string,
  purpose: CommunityReferralPurpose | "",
): string {
  if (!community) return edById(recipient)?.name ?? recipient;
  return purpose ? `${recipient} (${communityReferralPurposeLabel(purpose)})` : recipient;
}

/** Why nothing can be sent yet: a chosen community team still needs its purpose (D-74). */
export function missingDestinationError(communityTeamChosen: boolean): string {
  return communityTeamChosen ? "Choose what the community referral is for." : "Select at least one referral location.";
}

/** "To Moodjar and 1 more", or the single name. */
export function recipientSummary(labels: string[], destType?: string): string {
  // Mock-up U35 (30 Nov 2026): a ward referral says what is missing in its own word.
  if (!labels.length)
    return destType === "ward"
      ? "No ward chosen yet"
      : destType === "community"
        ? "No team chosen yet"
        : destType === "ed"
          ? "No ED chosen yet"
          : "Nowhere chosen yet";
  // Item 28 (D-305): the one coordinator arm names who places it.
  if (labels.length === 1 && labels[0] === COORDINATOR_TO_PLACE) return COORDINATOR_TO_PLACE_RECIPIENT;
  const first = labels[0]!.split(" · ").at(-1);
  return labels.length === 1 ? `To ${first}` : `To ${first} and ${labels.length - 1} more`;
}

export const YES_NO = ["Yes", "No"] as const;
export const yesNo = (value: boolean | undefined) => (value === undefined ? undefined : value ? "Yes" : "No");

/** Everything a kept draft carries, so "Keep draft" can reopen exactly where the referrer stopped. */
export type KeptDraft = {
  submissionId?: string;
  activePatientKey: string;
  destType: DrawerCategory;
  activeSection: DrawerSection;
  ageBand: ReferralAgeBand | "";
  selectedUnitIds: string[];
  /** Q27b and P6: the listed reason given for each chosen ward that warned. */
  choiceReasons?: Record<string, WardChoiceReasons>;
  selectedRecipient: string;
  /** D-74: what a community referral is for. Omitted until chosen. */
  communityPurpose?: CommunityReferralPurpose;
  documentation: DocumentationDraft;
  contact: ReferralContact;
  catchmentSuburb: string;
  catchmentTeam: string;
  catchmentService: HealthService | "";
  catchmentConfirmed: boolean;
  /** Finding 40: "Catchment not known" was chosen for a ward or ED referral. Omitted when not. */
  catchmentNotKnown?: boolean;
  homeRegion: HomeRegion | "";
  sourceKind: "" | "community" | "ed";
  originSiteCode: string;
  sendingTeam: string;
  referralSex: RecordedSex;
  referralGender: ReferralGenderAnswer;
  highAcuity: boolean;
  arrivalEta: string;
  legalStatus: string;
  urgency: string;
  /** Clinician-recorded ATS category, independent of Ward Flow urgency. Omitted when unrecorded. */
  atsCategory?: AtsCategory;
  security: string;
  provisionalDiag: string;
  doctorNote: string;
  clinicalSummary: string;
  transport: string;
  transitNote: string;
  riskFlags: Record<string, boolean>;
  clearanceChecks: ClearanceChecklist;
  communityNeeds: CommunityNeeds;
  edNeeds: EdNeeds;
  /** "Not yet identified": a short description when no person on file can be named. */
  unidentified?: string | null;
  /** Why a ward refers someone not in its beds, kept with the ward it was answered for. */
  notOnWard?: { unitId: string; reason: NotOnSendingWardReason };
  /** Feature 26: alternatives to admission marked so far. Omitted when none. */
  alternatives?: AlternativeMarks;
};

export type CommunityNeeds = Omit<Extract<ReferralNeeds, { kind: "community" }>, "kind">;
export type EdNeeds = Omit<Extract<ReferralNeeds, { kind: "ed" }>, "kind">;

/** The needs card's answers as the record holds them, for the destination chosen. */
export function needsFor(
  destination: DrawerCategory,
  community: CommunityNeeds,
  ed: EdNeeds,
): ReferralNeeds | undefined {
  if (destination === "community") return { kind: "community", ...community };
  if (destination === "ed") return { kind: "ed", ...ed };
  return undefined;
}

/** The pick key for a person: their open movement when they have one, else the record itself. */
export function patientKeyFor(
  patientId: string,
  record: { movements: Movement[]; patients: Patient[]; referrals: Referral[] },
): string | null {
  if (!record.patients.some((patient) => patient.id === patientId)) return null;
  const open = record.movements.find(
    (movement) => !movement.closure && resolveSubjectPatient(movement, record).patient?.id === patientId,
  );
  return open ? open.id : `${PATIENT_KEY_PREFIX}${patientId}`;
}

/** The "Where this case is" link asks through the drawer's own dialog, so this guard leaves it alone. */
export const isOwnLeaveGuardAnchor = (anchor: HTMLAnchorElement) => anchor.hasAttribute("data-own-leave-guard");

export type WardReferralDrawerContentProps = WardReferralDrawerProps & {
  view: DrawerView;
  onViewChange: (view: DrawerView) => void;
  onRestart: () => void;
  /** Reopens the form on the draft kept earlier for this person. */
  onOpenKeptDraft: (personId: string) => void;
};

/** Who the referral is from, in the rail, the header and the letter; blank until it is known. */
export function referralOriginLabel(from: {
  sendingWard: { name: string } | null | undefined;
  originValid: boolean;
  sourceKind: "" | "community" | "ed";
  originSiteCode: string;
  sendingTeam: string;
}): string {
  if (from.sendingWard) return from.sendingWard.name;
  // REG-175: the team is known before its location is chosen, so From names it straight away.
  if (!from.originValid) return from.sourceKind === "community" ? from.sendingTeam.trim() : "";
  const site = siteDirectory.find((listed) => listed.code === from.originSiteCode);
  if (from.sourceKind === "ed") return site?.emergencyDepartment?.name ?? from.originSiteCode;
  // REG-175: a community referral comes from its team; the location is where the team works.
  return [from.sendingTeam.trim(), site?.name ?? from.originSiteCode].filter(Boolean).join(", ");
}

/** The location of referral is a listed site, and an emergency department when the referral comes from one. */
export function isListedOrigin(originSiteCode: string, sourceKind: "community" | "ed"): boolean {
  return (
    !!originSiteCode &&
    siteDirectory.some((site) => site.code === originSiteCode && (sourceKind !== "ed" || !!site.emergencyDepartment))
  );
}

/** The chosen person's profile, with the form's own sex answer where the record holds none. */
export function profileWithSex(profile: MockPatientProfile, sex: string): MockPatientProfile {
  return !profile.gender && sex !== "Not recorded" ? { ...profile, gender: sex.charAt(0).toUpperCase() } : profile;
}
