import { DISCHARGE_ROLE_LABELS, type Admission } from "@/components/ward-management/ward-admissions";
import type { TentativeDiagnosisBlock } from "@/components/ward-management/ward-diagnosis";
import type {
  BedRelease,
  Cohort,
  HomeRegion,
  LeaveBed,
  LegalForm,
  LegalStatus,
  Movement,
  MovementStage,
  Referral,
  ReferralAddressing,
  ReferralSource,
  Security,
  Sex,
  SexDesignation,
  Site,
  Unit,
} from "@/components/ward-management/ward-model";
import type { Gender, Patient, PatientId } from "@/components/ward-management/ward-patients";
import { mixSexOf } from "@/components/ward-management/ward-eligibility";
import { NOW_ANCHOR, STANDARD_WARD_SITES } from "@/components/ward-management/ward-sites";
import { withSeededDateHistory } from "@/components/ward-management/ward-discharge-date-trail";
import { GENERAL_OBSERVATION, observationAt } from "@/components/ward-management/ward-observation";
import { addDeskPressure, HOME_REGION_WAITS, type HomeRegionWait } from "./ward-demo-desk-pressure-seed";
import { COUNTRY_SITE_REGION } from "./ward-local";
import { DEMO_WARD_SPECS, OPEN, demoSites, demoWard, type WardSpec } from "./ward-demo-topology";
import { completeSyntheticReferralIntake } from "./ward-referral-intake-seed";
import { withSampleLegalStatusFromForm } from "./ward-sample-legal-status";
import { sampleReferralRaisedAt } from "./ward-sample-working-hours";
import { sampleDayPullHoldMinutes, sampleDayPullLimit } from "./ward-seeded-pull-holds";

/*
 * THE DEMONSTRATION NETWORKS: "EMHS demo" and "EMHS surge". Owner rulings 2026-09-25 10:08.
 * The one-tap demo resets (Josh, 15 Oct 2026) add "quiet" (beds free, short ED waits), "winter"
 * (every ward full or one short, more people waiting) and "ed-crisis" (surge wards with long EMHS
 * ED waits). Each comes from this same generator with its own fixed seed; demo and surge are unchanged.
 *
 * ⚠️ **EVERYTHING HERE IS SYNTHETIC.** No ward, bed count, patient or event is real. The sites keep
 * their public names and codes (so travel bands, distances, catchment routing and service colours
 * still resolve), but every ward is a plain demo label ("Bentley Women's Acute"), never a real
 * ward name, so nobody mistakes a made-up bed count for a claim about a real ward.
 *
 * 🔴 **NO STANDALONE NUMBERS (owner rule 6).** Every figure a screen can show is derived from the
 * records built here:
 *   - a ward's empty beds are its beds minus the admissions occupying it;
 *   - its sex mix is the count of those admissions by the sex they are counted under;
 *   - its allocatable beds are its empty beds minus the beds held for a pulled patient (the
 *     engine's own model: pulling a patient lowers allocatable, arrival lowers empty);
 *   - ED waiting counts are the open movements at each department;
 *   - discharges due are admissions whose expected discharge falls today, each with its release.
 * Held and blocked beds, which no record here can back, are zero.
 *
 * Every person on every record is a generated patient (`PT-DN-nnnn`, synthetic UMRN `UM7nnnnn`)
 * with a family name from a fixed list of minerals, so the data is obviously synthetic. The UMRN is
 * two letters and six digits, a shape no real WA UMRN takes, and no Medicare or PSOLIS number
 * appears anywhere. Optional details (preferred name, GP, interpreter, Aboriginal and Torres Strait
 * Islander status, address) are deliberately left
 * empty so screens show "Not recorded".
 *
 * Legal status uses only the app's existing form wording, with no section numbers and no
 * computed deadline: no generated legal form carries a `dueAt`.
 *
 * ⏸ **Patients whose gender is not recorded, and non-binary patients, are held back** until the
 * engine's matching rule for them (owner ruling 4, 10:08) is on the ward line.
 */

/** The variants whose occupancy each ward spec states directly. */
type StatedVariant = "demo" | "surge";
export type DemoNetworkVariant = StatedVariant | "quiet" | "winter" | "ed-crisis";

export type DemoNetwork = {
  /** The live-build substitute carries place topology but no synthetic records. */
  topologyOnly?: true;
  sites: Site[];
  patients: Patient[];
  admissions: Admission[];
  movements: Movement[];
  referrals: Referral[];
  bedReleases: BedRelease[];
  leaveBeds: LeaveBed[];
};

/**
 * People waiting in each emergency department: minutes since they arrived, longest first. Kept
 * modest on purpose (Armadale's longest is 38 hours). Bentley, Fremantle and Graylands have no ED.
 */
const ED_WAITS: Record<DemoNetworkVariant, Record<string, readonly number[]>> = {
  demo: {
    "rph-ed": [26 * 60, 14 * 60, 7 * 60, 3 * 60, 2 * 60, 40],
    "arm-ed": [38 * 60, 20 * 60, 9 * 60, 4 * 60, 90],
    "sjgm-ed": [18 * 60, 6 * 60, 150, 60],
    "scgh-ed": [11 * 60, 3 * 60],
    "fsh-ed": [9 * 60, 2 * 60],
    "jhc-ed": [5 * 60],
    "peel-ed": [7 * 60],
    "rgh-ed": [4 * 60],
  },
  surge: {
    "rph-ed": [31 * 60, 22 * 60, 16 * 60, 12 * 60, 8 * 60, 5 * 60, 3 * 60, 90, 25],
    "arm-ed": [38 * 60, 27 * 60, 19 * 60, 11 * 60, 7 * 60, 4 * 60, 2 * 60, 50],
    "sjgm-ed": [24 * 60, 15 * 60, 9 * 60, 6 * 60, 3 * 60, 100, 30],
    "scgh-ed": [11 * 60, 3 * 60],
    "fsh-ed": [9 * 60, 2 * 60],
    "jhc-ed": [5 * 60],
    "peel-ed": [7 * 60],
    "rgh-ed": [4 * 60],
  },
  // A quiet day: a handful of short waits, the longest seven hours.
  quiet: {
    "rph-ed": [7 * 60, 4 * 60, 2 * 60, 70],
    "arm-ed": [5 * 60, 80],
    "sjgm-ed": [3 * 60],
    "fsh-ed": [100],
  },
  // Winter: like the surge, with more people waiting everywhere.
  winter: {
    "rph-ed": [33 * 60, 25 * 60, 19 * 60, 14 * 60, 10 * 60, 8 * 60, 6 * 60, 4 * 60, 3 * 60, 90, 30],
    "arm-ed": [40 * 60, 29 * 60, 21 * 60, 13 * 60, 9 * 60, 6 * 60, 4 * 60, 2 * 60, 45],
    "sjgm-ed": [26 * 60, 18 * 60, 12 * 60, 8 * 60, 5 * 60, 3 * 60, 100, 20],
    "scgh-ed": [13 * 60, 5 * 60, 2 * 60],
    "fsh-ed": [10 * 60, 4 * 60, 80],
    "jhc-ed": [6 * 60, 2 * 60],
    "peel-ed": [8 * 60],
    "rgh-ed": [5 * 60, 90],
  },
  // An ED crisis: many more people in the East Metro EDs, several past a day and a few past two.
  "ed-crisis": {
    "rph-ed": [
      54 * 60,
      37 * 60,
      30 * 60,
      26 * 60,
      21 * 60,
      17 * 60,
      14 * 60,
      11 * 60,
      9 * 60,
      7 * 60,
      5 * 60,
      4 * 60,
      3 * 60,
      2 * 60,
      70,
      25,
    ],
    "arm-ed": [50 * 60, 34 * 60, 25 * 60, 19 * 60, 15 * 60, 11 * 60, 8 * 60, 6 * 60, 4 * 60, 2 * 60, 50],
    "sjgm-ed": [49 * 60, 28 * 60, 22 * 60, 16 * 60, 12 * 60, 9 * 60, 6 * 60, 3 * 60, 100, 30],
    "scgh-ed": [11 * 60, 3 * 60],
    "fsh-ed": [9 * 60, 2 * 60],
    "jhc-ed": [5 * 60],
    "peel-ed": [7 * 60],
    "rgh-ed": [4 * 60],
  },
};

const ED_SITE: Record<string, string> = {
  "rph-ed": "RPH",
  "arm-ed": "ARM",
  "sjgm-ed": "SJGM",
  "scgh-ed": "SCGH",
  "fsh-ed": "FSH",
  "jhc-ed": "JHC",
  "peel-ed": "PEEL",
  "rgh-ed": "RGH",
};

const MINERALS = [
  "Basalt",
  "Quartz",
  "Feldspar",
  "Mica",
  "Garnet",
  "Jasper",
  "Onyx",
  "Beryl",
  "Calcite",
  "Dolomite",
  "Galena",
  "Gypsum",
  "Pyrite",
  "Topaz",
  "Zircon",
  "Agate",
  "Opal",
  "Obsidian",
  "Halite",
  "Malachite",
  "Olivine",
  "Rutile",
  "Spinel",
  "Hematite",
  "Magnetite",
  "Barite",
  "Fluorite",
  "Apatite",
  "Kyanite",
  "Tourmaline",
  "Azurite",
  "Cinnabar",
  "Corundum",
  "Epidote",
  "Gneiss",
  "Ilmenite",
  "Jadeite",
  "Lazurite",
  "Orthoclase",
  "Sphalerite",
];
const FEMALE_NAMES = [
  "Ava",
  "Chloe",
  "Grace",
  "Isla",
  "Mia",
  "Ruby",
  "Zoe",
  "Harper",
  "Ella",
  "Sienna",
  "Leah",
  "Tahlia",
  "Imogen",
  "Maya",
  "Nina",
  "Priya",
  "Aisha",
  "Mei",
  "Olivia",
  "Hannah",
  "Kirra",
  "Jade",
  "Freya",
  "Layla",
];
const MALE_NAMES = [
  "Liam",
  "Noah",
  "Jack",
  "Oscar",
  "Leo",
  "Ethan",
  "Lucas",
  "Henry",
  "Tom",
  "Samir",
  "Arjun",
  "Wei",
  "Daniel",
  "Kai",
  "Finn",
  "Hamish",
  "Ravi",
  "Joel",
  "Marcus",
  "Theo",
  "Callum",
  "Jarrah",
  "Omar",
  "Ben",
];

/** Suburbs with a reviewed community team in `ward-catchment.ts`, by the service they sit in. */
const SUBURBS: Record<string, readonly string[]> = {
  "East Metro": [
    "Armadale",
    "Kelmscott",
    "Gosnells",
    "Midland",
    "Ellenbrook",
    "Maddington",
    "Cannington",
    "Victoria Park",
    "Kalamunda",
    "Forrestfield",
    "Mundaring",
    "Byford",
    "Beckenham",
    "Rivervale",
    "Thornlie",
  ],
  "North Metro": ["Morley", "Joondalup", "Scarborough", "Nedlands", "Mirrabooka", "Balga", "Clarkson", "Wanneroo"],
  "South Metro": ["Fremantle", "Rockingham", "Kardinya", "Baldivis", "Spearwood", "Murdoch"],
  WACHS: ["Bunbury", "Albany", "Broome", "Geraldton", "Kununurra"],
  Private: ["Nedlands", "Scarborough"],
};

const DIAGNOSES: Record<Cohort, readonly (TentativeDiagnosisBlock | null)[]> = {
  Adult: ["F20–F29", "F30–F39", "F10–F19", null, "F60–F69", "F20–F29", "F40–F48", "F30–F39"],
  "Older adult": ["F00–F09", "F30–F39", "F00–F09", null, "F20–F29"],
  Youth: ["F30–F39", "F40–F48", "F50–F59", null, "F20–F29"],
};

const MINUTES_PER_DAY = 24 * 60;
/** End of the demonstration day: a discharge due "today" is expected before this instant. */
const END_OF_DAY = MINUTES_PER_DAY - 1;

/** Deterministic pseudo-random numbers (mulberry32): the same data on every load. */
function random(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type PersonSpec = {
  cohort: Cohort;
  sex: Sex;
  /** `null` means gender is not recorded (held back, see the flag above). */
  gender: Gender | null;
  suburb?: string;
};

/** One fixed seed per variant, so every load builds the same records. */
const SEEDS: Record<DemoNetworkVariant, number> = {
  demo: 20260925,
  surge: 20260926,
  quiet: 20260927,
  winter: 20260928,
  "ed-crisis": 20260929,
};

class NetworkBuilder {
  readonly patients: Patient[] = [];
  readonly admissions: Admission[] = [];
  readonly movements: Movement[] = [];
  readonly referrals: Referral[] = [];
  readonly bedReleases: BedRelease[] = [];
  readonly leaveBeds: LeaveBed[] = [];
  /** The first person placed in Royal Perth High Dependency, whom the step-down referral names. */
  firstHighDependencyPatient: PatientId | undefined;
  /**
   * Who each waiting journey was written for, remembered as it is written, so a bed held for that
   * journey names the same person without reading a patient link back off a record (archived D-14).
   */
  readonly personOnJourney = new Map<string, PatientId>();
  /** The journey whose bed hold is about to pass its limit. */
  lapsingMovementId: string | undefined;
  private readonly next: () => number;

  constructor(readonly variant: DemoNetworkVariant) {
    this.next = random(SEEDS[variant]);
  }

  pick<T>(items: readonly T[]): T {
    return items[Math.floor(this.next() * items.length)];
  }

  chance(probability: number): boolean {
    return this.next() < probability;
  }

  between(low: number, high: number): number {
    return low + Math.floor(this.next() * (high - low + 1));
  }

  /** P005: full names already given, so no two synthetic people share one. */
  private readonly usedNames = new Set<string>();

  patient(person: PersonSpec): PatientId {
    const index = this.patients.length + 1;
    const number = String(index).padStart(4, "0");
    const id: PatientId = `PT-DN-${number}`;
    const names = person.sex === "Female" ? FEMALE_NAMES : MALE_NAMES;
    // A trans woman or man is named for their gender, not their recorded sex.
    const givenNames = person.gender === "Female" ? FEMALE_NAMES : person.gender === "Male" ? MALE_NAMES : names;
    const birthYear =
      person.cohort === "Older adult"
        ? this.between(1938, 1960)
        : person.cohort === "Youth"
          ? this.between(2003, 2009)
          : // Time audit G5: one year of headroom under the older-adult boundary (65), so no adult
            // turns 65 before the end of the year after the demonstration's own year.
            this.between(1963, 2001);
    const givenName = givenNames[index % givenNames.length];
    // P005: a clash takes the next family name along, so only the later namesake changes.
    let familyIndex = (index * 7) % MINERALS.length;
    for (let tries = 0; tries < MINERALS.length && this.usedNames.has(`${givenName} ${MINERALS[familyIndex]}`); tries++)
      familyIndex = (familyIndex + 1) % MINERALS.length;
    const familyName = MINERALS[familyIndex];
    this.usedNames.add(`${givenName} ${familyName}`);
    this.patients.push({
      id,
      umrn: `UM${700000 + index}`,
      givenName,
      familyName,
      dateOfBirth: `${birthYear}-${String(this.between(1, 12)).padStart(2, "0")}-${String(this.between(1, 28)).padStart(2, "0")}`,
      sex: person.sex,
      ...(person.gender ? { gender: person.gender } : {}),
      ...(person.suburb ? { suburb: person.suburb } : {}),
    });
    return id;
  }

  /** Sex and gender for one more person on a ward with this designation. */
  person(cohort: Cohort, designation: SexDesignation, service: string): PersonSpec {
    const suburb = this.chance(0.85) ? this.pick(SUBURBS[service] ?? SUBURBS["East Metro"]) : undefined;
    const roll = this.next();
    // About one person in thirty is trans; they are placed and counted by their gender.
    if (roll < 0.035) {
      const gender: Gender = designation === "Male only" ? "Male" : "Female";
      return { cohort, sex: gender === "Female" ? "Male" : "Female", gender, suburb };
    }
    const sex: Sex =
      designation === "Female only"
        ? "Female"
        : designation === "Male only"
          ? "Male"
          : this.chance(0.5)
            ? "Female"
            : "Male";
    return { cohort, sex, gender: sex, suburb };
  }
}

function serviceOf(siteCode: string): string {
  return STANDARD_WARD_SITES.find((site) => site.code === siteCode)?.service ?? "East Metro";
}

function homeRegionFor(siteCode: string): HomeRegion {
  return COUNTRY_SITE_REGION[siteCode] ?? "Perth Metropolitan";
}

/** The sex an admission counts under: gender where recorded (owner ruling, 25 Sept), else recorded sex. */
function countedSex(person: PersonSpec): Sex | undefined {
  // R7 (25 Sept 2026): never guess a bucket; `undefined` = counts in neither, so the caller skips it.
  return mixSexOf(person.gender ?? undefined, person.sex);
}

function occupiedAdmission(
  build: NetworkBuilder,
  spec: WardSpec,
  index: number,
  person: PersonSpec,
  patientId: PatientId,
  options: { dischargeAt: number | null; homeRegion: HomeRegion; locked: boolean },
): Admission {
  const stayDays = build.between(1, spec.cohort === "Older adult" ? 70 : 40);
  const arrivedAt = NOW_ANCHOR - stayDays * MINUTES_PER_DAY - build.between(30, 600);
  const hasDate = options.dischargeAt !== null;
  return {
    id: `AD-DN-${spec.id.slice(3)}-${String(index + 1).padStart(2, "0")}`,
    unitId: spec.id,
    // Fix plan item 10: the staffed beds alternate the two one-to-one levels (one staff each), and a
    // few others are on Intermittent, so the board shows each level without changing any staff count.
    observation:
      index < spec.specialling - 1
        ? observationAt(index % 2 === 0 ? "within_sight" : "arms_length")
        : index % 4 === 1
          ? observationAt("intermittent")
          : GENERAL_OBSERVATION,
    highAcuity: index < spec.highAcuity - 1,
    referralId: null,
    movementId: null,
    patientId,
    // R7: the admission records the person's own sex and gender; the count reads both (`mixSexOf`).
    sex: person.sex,
    ...(person.gender === null ? {} : { gender: person.gender }),
    homeRegion: options.homeRegion,
    tentativeDiagnosis: DIAGNOSES[spec.cohort][index % DIAGNOSES[spec.cohort].length],
    bedKind: options.locked ? "locked" : "open",
    state: "occupied",
    pulledAt: arrivedAt - 300,
    arrivedAt,
    awayAtEmergencyDepartmentSince: null,
    expectedDischargeAt: options.dischargeAt,
    dischargeDateMoves: hasDate ? index % 2 : 0,
    dischargeDateSetAt: hasDate ? NOW_ANCHOR - build.between(3, 30) * 60 : null,
    dischargeDateSetBy: hasDate ? DISCHARGE_ROLE_LABELS[index % DISCHARGE_ROLE_LABELS.length] : null,
    dischargeConfirmedAt: null,
    dischargeConfirmedBy: null,
    blockReason: null,
    leavingDestination: null,
    leftAt: null,
    followUp: null,
  };
}

/** Wards an accepted person could lawfully be placed on, by cohort, sex, security and legal status. */
function lawfulWards(
  cohort: Cohort,
  sex: Sex,
  security: Security,
  legalStatus: LegalStatus,
  siteCodes: readonly string[],
) {
  return DEMO_WARD_SPECS.filter(
    (spec) =>
      siteCodes.includes(spec.siteCode) &&
      spec.cohort === cohort &&
      (spec.sexDesignation === OPEN || spec.sexDesignation === (sex === "Female" ? "Female only" : "Male only")) &&
      (security === "Open" || spec.lockedBeds > 0) &&
      (legalStatus === "Voluntary" || spec.authorised !== false),
  );
}

const EMHS_SITES = ["RPH", "BTY", "ARM", "SJGM"];

/** A ward accepts a person ten minutes after they reach the ED at the earliest (synthetic). */
const ACCEPTED_AFTER_ARRIVAL_MINUTES = 10;
/** A held bed is pulled in steps of a quarter of an hour after the acceptance (synthetic). */
const PULLED_AFTER_ACCEPTANCE_MINUTES = 15;
/** The bed hold about to lapse runs out this many minutes after the anchor (synthetic). */
const LAPSING_HOLD_LEFT_MINUTES = 6;

/** When the lapsing bed was pulled: the signed hold before its limit, which falls just after now. */
function lapsingPullAt(): number {
  return NOW_ANCHOR + LAPSING_HOLD_LEFT_MINUTES - sampleDayPullHoldMinutes();
}

/**
 * Which ED wait carries the bed hold about to lapse. A16-13: its bed was pulled a whole signed hold
 * ago, so only a person who reached the ED and was accepted before that can hold it. The longest
 * such wait among the people the cycle already pulls a bed for is chosen; failing that, among those
 * it accepts; failing that, any. Returns `undefined` when nobody has waited that long.
 */
function lapsingHoldWait(variant: DemoNetworkVariant): { edId: string; index: number } | undefined {
  const earliestArrival = lapsingPullAt() - PULLED_AFTER_ACCEPTANCE_MINUTES - ACCEPTED_AFTER_ARRIVAL_MINUTES;
  const rank = (index: number) => (index % 5 === 3 ? 0 : index % 5 === 1 ? 1 : 2);
  const eligible = Object.entries(ED_WAITS[variant]).flatMap(([edId, waits]) =>
    waits.flatMap((waited, index) => (NOW_ANCHOR - waited <= earliestArrival ? [{ edId, index, waited }] : [])),
  );
  eligible.sort((a, b) => rank(a.index) - rank(b.index) || b.waited - a.waited);
  return eligible[0];
}

const REFERRED_1A = ["Referred for psychiatric examination", "1A"] as const;
const VOLUNTARY = ["Voluntary", null] as const;

/**
 * Each waiting person's tier, legal status and form, as one short story line (D-186 item 3, D-189
 * item 9(h), Josh 13 Nov 2026), so the three come from one authored decision rather than three
 * `index %` sums. The person in each ED's queue takes the line at their place in the cycle; their
 * wait is the ED's own authored list (`ED_WAITS`), and no review or reason is recorded for them.
 *
 * Agreement is mechanical only: each status and form pass the legal order rules. A Form 1A before
 * the examination goes with "Referred for psychiatric examination" (D-187 item 2, D-170 item 4): the
 * lines that read "Detained awaiting examination" with a 1A now read referred. Nothing here says
 * what a tier or a wait must show (Q17 stays open). Synthetic.
 */
const NETWORK_STORIES: readonly (readonly [tier: 1 | 2 | 3, status: LegalStatus, form: "1A" | null])[] = [
  [1, ...REFERRED_1A],
  [2, ...VOLUNTARY],
  [3, ...REFERRED_1A], // was "Detained awaiting examination" with a 1A
  [1, ...REFERRED_1A],
  [2, ...VOLUNTARY],
  [3, ...VOLUNTARY],
  [1, ...REFERRED_1A],
  [2, ...REFERRED_1A], // was "Detained awaiting examination" with a 1A
  [3, ...VOLUNTARY],
  [1, ...REFERRED_1A],
  [2, ...VOLUNTARY],
  [3, ...VOLUNTARY],
  [1, ...REFERRED_1A],
  [2, ...VOLUNTARY],
  [3, ...VOLUNTARY],
];

/**
 * One person waiting in an emergency department. Stages cycle so every ED shows a mix: most are
 * waiting for a bed; some are accepted and waiting for it to be ready; some have a bed held.
 */
function edMovement(
  build: NetworkBuilder,
  edId: string,
  waitedMinutes: number,
  index: number,
  heldBeds: Map<string, number>,
  lapse = false,
): Movement {
  const siteCode = ED_SITE[edId];
  const service = serviceOf(siteCode);
  const cohort: Cohort = index % 6 === 4 ? "Older adult" : index % 9 === 7 ? "Youth" : "Adult";
  const person = build.person(cohort, OPEN, service);
  const [urgency, legalStatus, formCode] = NETWORK_STORIES[index % NETWORK_STORIES.length]!;
  const security: Security = legalStatus === "Voluntary" ? "Open" : index % 2 === 0 ? "Secure" : "Open";
  const legalForm: LegalForm | undefined = formCode === null ? undefined : { code: formCode, kind: "examination" };
  const sameService =
    service === "East Metro"
      ? EMHS_SITES
      : DEMO_WARD_SPECS.filter((s) => serviceOf(s.siteCode) === service).map((s) => s.siteCode);
  const bucket = countedSex(person);
  const candidates = bucket === undefined ? [] : lawfulWards(cohort, bucket, security, legalStatus, sameService);
  const cycle = index % 5;
  let stage: MovementStage = cycle === 1 && candidates.length > 0 ? "accepted_awaiting_bed" : "placement_requested";
  if ((cycle === 3 || lapse) && candidates.length > 0) stage = "pulled";
  if (stage === "pulled") {
    // A bed can only be held on a ward with an empty bed not already held for someone else.
    const roomy = candidates.filter(
      (spec) => spec.beds - occupiedOn(spec, build.variant) - (heldBeds.get(spec.id) ?? 0) > 0,
    );
    if (roomy.length === 0) stage = "accepted_awaiting_bed";
    else candidates.splice(0, candidates.length, ...roomy);
  }
  const patientId = build.patient(person);
  const id = `WF-DN-${String(build.movements.length + 1).padStart(3, "0")}` as const;
  build.personOnJourney.set(id, patientId);
  const movement: Movement = {
    id,
    patientId,
    originEdId: edId,
    openedAt: NOW_ANCHOR - waitedMinutes,
    flaggedUrgent: false,
    urgency,
    cohort,
    security,
    sex: person.sex,
    ...(person.gender ? { gender: person.gender } : {}),
    homeRegion: homeRegionFor(siteCode),
    observation: index % 7 === 0 ? observationAt("within_sight") : GENERAL_OBSERVATION,
    highAcuity: index % 4 === 0,
    legalStatus,
    ...(legalForm ? { legalForm } : {}),
    statusChanges: [],
    urgencyChanges: [],
    overrides: [],
    stage,
    owner: index % 2 === 0 ? "Bed coordinator" : "ED mental health team",
    referredUnitIds: [],
    declines: [],
    blocker: stage === "placement_requested" ? "Awaiting destination response" : "No blocker",
    withdrawnReferrals: [],
    unwinds: [],
    stageChanges: [],
  };
  if (stage !== "placement_requested") {
    const ward = candidates[index % candidates.length];
    movement.acceptedUnitId = ward.id;
    movement.acceptedAt = NOW_ANCHOR - Math.min(waitedMinutes - ACCEPTED_AFTER_ARRIVAL_MINUTES, 120);
    if (stage === "pulled") {
      // A bed held for this person: an admission in state "pulled" on the ward, same patient.
      const heldIndex = heldBeds.get(ward.id) ?? 0;
      heldBeds.set(ward.id, heldIndex + 1);
      const admissionId = `AD-DN-${ward.id.slice(3)}-H${heldIndex + 1}`;
      // A16-13 (D-175 item 1): the pull comes from the journey's own times, after it reached the ED
      // and after the ward accepted, and the limit runs from the pull by the signed hold, as
      // PULL_PATIENT writes it. The pull was typed as 25 minutes ago with a limit of its own, so
      // WF-DN-010 on the surge day was pulled before it was accepted.
      let pulledAt: number;
      if (lapse) {
        pulledAt = lapsingPullAt();
        movement.acceptedAt = Math.max(
          movement.openedAt + ACCEPTED_AFTER_ARRIVAL_MINUTES,
          pulledAt - PULLED_AFTER_ACCEPTANCE_MINUTES,
        );
      } else {
        const sinceAccepted = NOW_ANCHOR - movement.acceptedAt;
        pulledAt =
          movement.acceptedAt +
          Math.min(PULLED_AFTER_ACCEPTANCE_MINUTES * (1 + (index % 4)), Math.floor(sinceAccepted / 2));
      }
      movement.admissionId = admissionId;
      movement.pullExpiresAt = sampleDayPullLimit(pulledAt);
      build.admissions.push(
        // The held bed is a locked one when the person needs it or the ward has no open beds.
        pulledAdmission(
          admissionId,
          ward.id,
          id,
          patientId,
          person,
          security === "Secure" || ward.lockedBeds >= ward.beds,
          pulledAt,
        ),
      );
    }
  }
  build.movements.push(movement);
  return movement;
}

type ReferralSpec = {
  source: ReferralSource;
  cohort: Cohort;
  sex: Sex;
  suburb: string;
  originSiteCode: string;
  secure: boolean;
  involuntary: boolean;
  urgency: 1 | 2 | 3;
  raisedMinutesAgo: number;
  /** Accepted onto this ward, declined by it, or still queued. */
  outcome?: { acceptedBy: string } | { declinedBy: string };
  history: string;
};

/**
 * Nine referrals covering every referrer kind. One is declined by the women's ward because the
 * person is a man: the sex designation check, which no override can force. Two are accepted and
 * hold a bed until the person arrives.
 */
const REFERRALS: readonly ReferralSpec[] = [
  {
    source: "community",
    cohort: "Youth",
    sex: "Female",
    suburb: "Kelmscott",
    originSiteCode: "ARM",
    secure: false,
    involuntary: false,
    urgency: 2,
    raisedMinutesAgo: 55,
    history: "Community team referral: low mood and withdrawal over three weeks; family worried.",
  },
  {
    source: "crisis_service",
    cohort: "Adult",
    sex: "Male",
    suburb: "Midland",
    originSiteCode: "SJGM",
    secure: true,
    involuntary: true,
    urgency: 1,
    raisedMinutesAgo: 35,
    history: "Crisis team referral after an overnight home visit.",
  },
  {
    source: "ed_medical",
    cohort: "Adult",
    sex: "Female",
    suburb: "Cannington",
    originSiteCode: "RPH",
    secure: true,
    involuntary: true,
    urgency: 1,
    raisedMinutesAgo: 80,
    history: "Brought in by police; examination arranged.",
  },
  {
    source: "ambulance",
    cohort: "Adult",
    sex: "Male",
    suburb: "Gosnells",
    originSiteCode: "ARM",
    secure: false,
    involuntary: false,
    urgency: 2,
    raisedMinutesAgo: 150,
    outcome: { acceptedBy: "dn-arm-acute" },
    history: "Ambulance referral; agreed to admission.",
  },
  {
    source: "inter_hospital",
    cohort: "Adult",
    sex: "Female",
    suburb: "Victoria Park",
    originSiteCode: "SCGH",
    secure: false,
    involuntary: false,
    urgency: 3,
    raisedMinutesAgo: 240,
    outcome: { acceptedBy: "dn-bty-women" },
    history: "Transfer back to her home service.",
  },
  {
    source: "ed_medical",
    cohort: "Older adult",
    sex: "Male",
    suburb: "Rivervale",
    originSiteCode: "RPH",
    secure: false,
    involuntary: false,
    urgency: 2,
    raisedMinutesAgo: 190,
    history: "Medically cleared on the medical ward; referred for an older adult bed.",
  },
  {
    source: "gp",
    cohort: "Adult",
    sex: "Female",
    suburb: "Thornlie",
    originSiteCode: "ARM",
    secure: false,
    involuntary: false,
    urgency: 3,
    raisedMinutesAgo: 300,
    history: "GP referral for planned admission.",
  },
  {
    source: "psychiatric_ward",
    cohort: "Adult",
    sex: "Male",
    suburb: "Ellenbrook",
    originSiteCode: "RPH",
    secure: false,
    involuntary: false,
    urgency: 3,
    raisedMinutesAgo: 120,
    history: "Step down from high dependency to an open ward nearer home.",
  },
  {
    source: "community",
    cohort: "Adult",
    sex: "Male",
    suburb: "Beckenham",
    originSiteCode: "BTY",
    secure: false,
    involuntary: false,
    urgency: 2,
    raisedMinutesAgo: 95,
    outcome: { declinedBy: "dn-bty-women" },
    history: "Community team referral; asked for Bentley.",
  },
];

function buildReferral(
  build: NetworkBuilder,
  spec: ReferralSpec,
  index: number,
  stepDownPatient: PatientId | undefined,
): Referral {
  const person: PersonSpec = { cohort: spec.cohort, sex: spec.sex, gender: spec.sex, suburb: spec.suburb };
  const patientId = stepDownPatient ?? build.patient(person);
  // A16-20 (D-175 item 1): a GP or community team refers inside the sample working day, by the
  // same shared rule as the Standard day (RF-DN-007's GP referral was raised at 05:42).
  const raisedAt = sampleReferralRaisedAt(spec.source, NOW_ANCHOR - spec.raisedMinutesAgo);
  const decidedAt = NOW_ANCHOR - Math.floor(spec.raisedMinutesAgo / 2);
  const destination = {
    kind: "psychiatric_ward" as const,
    // An answered arm belongs to the actual ward that accepted or declined it.
    ...(spec.outcome
      ? { unitId: "acceptedBy" in spec.outcome ? spec.outcome.acceptedBy : spec.outcome.declinedBy }
      : {}),
    sex: spec.sex,
    gender: spec.sex,
    secureBedNeeded: spec.secure,
    involuntaryBedNeeded: spec.involuntary,
    highAcuityNursingNeeded: false,
  };
  let addressing: ReferralAddressing = { destination, state: "queued" };
  if (spec.outcome && "acceptedBy" in spec.outcome) {
    addressing = {
      destination,
      state: "accepted",
      acceptedUnitId: spec.outcome.acceptedBy,
      decidedAt,
      decidedBy: "Bed coordinator",
    };
  } else if (spec.outcome) {
    const declinedBy = spec.outcome.declinedBy;
    const ward = DEMO_WARD_SPECS.find((candidate) => candidate.id === declinedBy);
    addressing = {
      destination,
      state: "declined",
      declineReason: "sex_designation_unavailable",
      decidedAt,
      decidedBy: `Nurse unit manager, ${ward?.name ?? "ward"}`,
    };
  }
  return completeSyntheticReferralIntake(
    {
      id: `RF-DN-${String(index + 1).padStart(3, "0")}`,
      patientId,
      destinations: [addressing],
      ageBand: spec.cohort,
      homeRegion: "Perth Metropolitan",
      suburb: { kind: "named", name: spec.suburb },
      source: spec.source,
      ...(spec.source === "psychiatric_ward" ? { originUnitId: "dn-rph-hdu" } : {}),
      raisedAt,
      urgency: spec.urgency,
      originSiteCode: spec.originSiteCode,
      transportNeeded: spec.source !== "gp",
      history: spec.history,
    },
    { anchor: NOW_ANCHOR },
  );
}

function pulledAdmission(
  id: string,
  unitId: string,
  movementId: Movement["id"],
  patientId: PatientId,
  person: PersonSpec,
  locked: boolean,
  pulledAt: number,
): Admission {
  return {
    id,
    unitId,
    observation: GENERAL_OBSERVATION,
    highAcuity: false,
    referralId: null,
    movementId,
    patientId,
    // R7: the person's own sex and gender, as on an occupied admission.
    sex: person.sex,
    ...(person.gender === null ? {} : { gender: person.gender }),
    homeRegion: "Perth Metropolitan",
    tentativeDiagnosis: null,
    bedKind: locked ? "locked" : "open",
    state: "pulled",
    pulledAt,
    arrivedAt: null,
    awayAtEmergencyDepartmentSince: null,
    expectedDischargeAt: null,
    dischargeDateMoves: 0,
    dischargeDateSetAt: null,
    dischargeDateSetBy: null,
    dischargeConfirmedAt: null,
    dischargeConfirmedBy: null,
    blockReason: null,
    leavingDestination: null,
    leftAt: null,
    followUp: null,
  };
}

/**
 * One involuntary transfer in transit: detained in Royal Perth's ED, accepted by Midland's secure
 * ward, collected by ambulance. Every required booking fact is present (CAD number, legal status
 * for transport, estimated arrival); the bed is held for them by a pulled admission.
 */
function inTransitTransfer(build: NetworkBuilder): void {
  const patientId = build.patient({ cohort: "Adult", sex: "Male", gender: "Male", suburb: "Mundaring" });
  const id = `WF-DN-${String(build.movements.length + 1).padStart(3, "0")}` as const;
  const admissionId = "AD-DN-mid-secure-T1";
  build.movements.push({
    id,
    patientId,
    originEdId: "rph-ed",
    openedAt: NOW_ANCHOR - 16 * 60,
    flaggedUrgent: false,
    urgency: 1,
    cohort: "Adult",
    security: "Secure",
    sex: "Male",
    gender: "Male",
    homeRegion: "Perth Metropolitan",
    observation: GENERAL_OBSERVATION,
    highAcuity: true,
    legalStatus: "Involuntary inpatient",
    legalForm: { code: "4A", kind: "transport" },
    statusChanges: [],
    urgencyChanges: [],
    overrides: [],
    stage: "moving",
    owner: "Bed coordinator",
    referredUnitIds: [],
    acceptedUnitId: "dn-mid-secure",
    acceptedAt: NOW_ANCHOR - 150,
    admissionId,
    declines: [],
    transport: {
      id: "TR-DN-001",
      provider: "Ambulance service",
      escortRequired: true,
      cadNumber: "DEMO-CAD-0001",
      transportLegalStatus: "involuntary",
      estimatedAt: NOW_ANCHOR + 35,
      acceptedAt: NOW_ANCHOR - 70,
      enRouteAt: NOW_ANCHOR - 30,
      collectedAt: NOW_ANCHOR - 12,
    },
    blocker: "None — in transit",
    withdrawnReferrals: [],
    unwinds: [],
    stageChanges: [],
  });
  build.admissions.push(
    pulledAdmission(
      admissionId,
      "dn-mid-secure",
      id,
      patientId,
      { cohort: "Adult", sex: "Male", gender: "Male" },
      true,
      NOW_ANCHOR - 90,
    ),
  );
}

/** A country resident waiting in a metropolitan ED for a bed in their home region (surge days only). */
function homeRegionMovement(build: NetworkBuilder, wait: HomeRegionWait, index: number): void {
  const sex: Sex = index % 2 === 0 ? "Male" : "Female";
  const patientId = build.patient({ cohort: "Adult", sex, gender: sex });
  const id = `WF-DN-${String(build.movements.length + 1).padStart(3, "0")}` as const;
  build.personOnJourney.set(id, patientId);
  build.movements.push({
    id,
    patientId,
    originEdId: wait.edId,
    openedAt: NOW_ANCHOR - wait.waited,
    flaggedUrgent: false,
    urgency: 3,
    cohort: "Adult",
    security: "Open",
    sex,
    gender: sex,
    homeRegion: wait.homeRegion,
    observation: GENERAL_OBSERVATION,
    highAcuity: false,
    legalStatus: "Voluntary",
    statusChanges: [],
    urgencyChanges: [],
    overrides: [],
    stage: "placement_requested",
    owner: "Bed coordinator",
    referredUnitIds: [],
    declines: [],
    blocker: "Awaiting destination response",
    withdrawnReferrals: [],
    unwinds: [],
    stageChanges: [],
  });
}

/** Out-of-area patients in East Metro beds: their home is in a country region. */
const OUT_OF_AREA: readonly { unitId: string; homeRegion: HomeRegion }[] = [
  { unitId: "dn-rph-acute", homeRegion: "Wheatbelt" },
  { unitId: "dn-mid-acute", homeRegion: "Goldfields-Esperance" },
  { unitId: "dn-arm-acute", homeRegion: "Pilbara" },
];

const DUE_TODAY: Record<DemoNetworkVariant, readonly string[]> = {
  demo: [
    "dn-rph-acute",
    "dn-rph-acute",
    "dn-rph-older",
    "dn-bty-secure",
    "dn-bty-older",
    "dn-arm-acute",
    "dn-mid-acute",
    "dn-mid-secure",
  ],
  surge: ["dn-rph-acute", "dn-bty-older", "dn-arm-acute", "dn-mid-acute", "dn-mid-secure"],
  quiet: [
    "dn-rph-acute",
    "dn-rph-acute",
    "dn-rph-acute",
    "dn-rph-older",
    "dn-bty-secure",
    "dn-bty-women",
    "dn-bty-youth",
    "dn-bty-older",
    "dn-arm-acute",
    "dn-arm-acute",
    "dn-arm-older",
    "dn-mid-acute",
    "dn-mid-acute",
    "dn-mid-secure",
  ],
  winter: ["dn-rph-acute", "dn-arm-acute", "dn-mid-secure"],
  "ed-crisis": ["dn-rph-acute", "dn-bty-older", "dn-mid-acute", "dn-mid-secure"],
};

const ON_LEAVE: Record<DemoNetworkVariant, readonly string[]> = {
  demo: ["dn-rph-acute", "dn-bty-women", "dn-bty-youth", "dn-arm-acute", "dn-mid-acute"],
  surge: ["dn-rph-acute", "dn-arm-acute", "dn-mid-acute"],
  quiet: [
    "dn-rph-acute",
    "dn-rph-acute",
    "dn-rph-older",
    "dn-bty-women",
    "dn-bty-youth",
    "dn-arm-acute",
    "dn-mid-acute",
  ],
  winter: ["dn-rph-acute", "dn-mid-acute"],
  "ed-crisis": ["dn-arm-acute", "dn-mid-acute"],
};

// Sample occupancy is used only by the fixture builder. The network's ward identities are shared.
const OCCUPIED_BY_WARD: Record<WardSpec["id"], readonly [demo: number, surge: number]> = {
  "dn-rph-acute": [22, 23],
  "dn-rph-hdu": [8, 8],
  "dn-rph-older": [13, 14],
  "dn-bty-secure": [15, 16],
  "dn-bty-women": [13, 14],
  "dn-bty-youth": [10, 11],
  "dn-bty-older": [11, 12],
  "dn-arm-acute": [18, 19],
  "dn-arm-older": [11, 11],
  "dn-mid-acute": [19, 19],
  "dn-mid-secure": [15, 15],
  "dn-scgh-acute": [17, 17],
  "dn-scgh-older": [9, 9],
  "dn-fsh-secure": [12, 12],
  "dn-fsh-older": [9, 9],
  "dn-rgh-secure": [10, 10],
  "dn-fre-acute": [14, 14],
  "dn-gry-secure": [12, 12],
  "dn-alb-adult": [7, 7],
  "dn-bun-adult": [8, 8],
  "dn-brm-secure": [5, 5],
  "dn-ger-adult": [6, 6],
  "dn-sjgs-adult": [8, 8],
};

/**
 * Beds with a person in them on this ward for a variant. Demo and surge read the spec. The others
 * are derived from it, so no ward carries a standalone figure for them:
 *   - quiet: about three quarters of the beds (never more than the demo day), and never fewer than
 *     the due-today, on-leave and out-of-area stays the ward must hold;
 *   - winter: every ward full or one short of full, and never below the surge;
 *   - ed-crisis: the surge wards.
 */
function occupiedOn(spec: WardSpec, variant: DemoNetworkVariant): number {
  const [demo, surge] = OCCUPIED_BY_WARD[spec.id];
  switch (variant) {
    case "demo":
      return demo;
    case "surge":
      return surge;
    case "quiet": {
      const due = DUE_TODAY.quiet.filter((unitId) => unitId === spec.id).length;
      const leave = ON_LEAVE.quiet.filter((unitId) => unitId === spec.id).length;
      const away = OUT_OF_AREA.filter((entry) => entry.unitId === spec.id).length;
      return Math.max(due + leave, away, Math.min(demo, Math.floor(spec.beds * 0.75)));
    }
    case "winter":
      return Math.max(surge, spec.beds - 1);
    case "ed-crisis":
      return surge;
  }
}

function fillWard(build: NetworkBuilder, spec: WardSpec): void {
  const variant = build.variant;
  const held = build.admissions.filter((admission) => admission.unitId === spec.id);
  const heldLocked = held.filter((admission) => admission.bedKind === "locked").length;
  const count = occupiedOn(spec, variant);
  const whollyLocked = spec.lockedBeds > 0 && spec.lockedBeds === spec.beds;
  // A mixed ward keeps one locked bed free on the demo day and the quiet day.
  const reserve = spec.lockedBeds > 0 && !whollyLocked && (variant === "demo" || variant === "quiet") ? 1 : 0;
  const lockedToFill = Math.max(0, Math.min(count, spec.lockedBeds - heldLocked - reserve));
  const service = serviceOf(spec.siteCode);
  const dueToday = DUE_TODAY[variant].filter((unitId) => unitId === spec.id).length;
  const onLeave = ON_LEAVE[variant].filter((unitId) => unitId === spec.id).length;
  const outOfArea = OUT_OF_AREA.filter((entry) => entry.unitId === spec.id);

  for (let index = 0; index < count; index += 1) {
    const person = build.person(spec.cohort, spec.sexDesignation, service);
    const patientId = build.patient(person);
    if (spec.id === "dn-rph-hdu" && index === 0) build.firstHighDependencyPatient = patientId;
    const isDueToday = index < dueToday;
    // Discharge dates: due today, a later day, or not recorded yet.
    const dischargeAt = isDueToday
      ? Math.min(END_OF_DAY, NOW_ANCHOR + 60 + index * 75)
      : build.chance(0.55)
        ? NOW_ANCHOR + build.between(1, 21) * MINUTES_PER_DAY
        : null;
    const away = outOfArea[count - 1 - index];
    const admission = occupiedAdmission(build, spec, index, person, patientId, {
      dischargeAt,
      homeRegion: away?.homeRegion ?? homeRegionFor(spec.siteCode),
      locked: whollyLocked || index < lockedToFill,
    });
    build.admissions.push(admission);
    if (isDueToday && dischargeAt !== null) {
      build.bedReleases.push({
        id: `WR-DN-${String(build.bedReleases.length + 1).padStart(3, "0")}`,
        unitId: spec.id,
        admissionId: admission.id,
        state: index % 2 === 0 ? "confirmed" : "expected",
        expectedAt: dischargeAt,
        waitingOn: null,
        blocker: null,
        blockedBy: null,
        preparing: false,
        preparationNote: null,
        confirmedAt: NOW_ANCHOR - 40,
        confirmedBy: `Nurse unit manager, ${spec.name}`,
      });
    }
    // People on leave are among the ward's occupants who are not going home today.
    if (!isDueToday && index >= count - onLeave) {
      build.leaveBeds.push({
        id: `WL-DN-${String(build.leaveBeds.length + 1).padStart(3, "0")}`,
        unitId: spec.id,
        admissionId: admission.id,
        expectedReturn: NOW_ANCHOR + 120 + build.leaveBeds.length * 90,
        confirmedAt: NOW_ANCHOR - 50,
        confirmedBy: `Nurse unit manager, ${spec.name}`,
      });
    }
  }
}

/** A ward's figures, every one derived from the records above. */
function deriveUnit(build: NetworkBuilder, spec: WardSpec): Unit {
  const onWard = build.admissions.filter((admission) => admission.unitId === spec.id);
  const here = onWard.filter((admission) => admission.state === "occupied");
  const heldForPull = onWard.filter((admission) => admission.state === "pulled");
  const empty = Math.max(0, spec.beds - here.length);
  const allocatable = Math.max(0, empty - heldForPull.length);
  const lockedFree = Math.max(0, spec.lockedBeds - onWard.filter((admission) => admission.bedKind === "locked").length);
  return demoWard(spec, {
    empty: { value: empty, source: "feed", confirmedAt: NOW_ANCHOR - 3, staleAfterMinutes: 15 },
    allocatable: { value: allocatable, source: "ward", confirmedAt: NOW_ANCHOR - 20, staleAfterMinutes: 90 },
    allocatableLocked: Math.min(allocatable, lockedFree),
    held: empty - allocatable,
    blocked: 0,
    sexMix: {
      // Counts follow gender, then recorded sex, never a guessed bucket (R7): the engine's `mixSexOf`.
      Female: here.filter((admission) => mixSexOf(admission.gender, admission.sex) === "Female").length,
      Male: here.filter((admission) => mixSexOf(admission.gender, admission.sex) === "Male").length,
    },
  });
}

function buildNetwork(variant: DemoNetworkVariant): DemoNetwork {
  const build = new NetworkBuilder(variant);
  const heldBeds = new Map<string, number>();

  // The transfer first, so its held bed is counted before any ED patient is offered one.
  inTransitTransfer(build);
  heldBeds.set("dn-mid-secure", 1);
  // The bed hold about to lapse: one held bed's limit falls six minutes from now. It was a limit typed
  // onto the first held bed, whose pull was 25 minutes ago, so its limit did not run from its pull.
  const lapsing = lapsingHoldWait(variant);
  for (const [edId, waits] of Object.entries(ED_WAITS[variant])) {
    waits.forEach((waited, index) => {
      const lapse = lapsing?.edId === edId && lapsing.index === index;
      const movement = edMovement(build, edId, waited, index, heldBeds, lapse);
      if (lapse) build.lapsingMovementId = movement.id;
    });
  }

  for (const spec of DEMO_WARD_SPECS) fillWard(build, spec);

  // The step-down referral is for a person already in a high-dependency bed: the first one
  // `fillWard` put there, remembered when the bed was filled rather than read back off the
  // admission (a ward never reads where else a patient has been, archived D-14).
  REFERRALS.forEach((spec, index) => {
    const patient = spec.source === "psychiatric_ward" ? build.firstHighDependencyPatient : undefined;
    build.referrals.push(buildReferral(build, spec, index, patient));
  });

  // R2-22-07: the two surge days also give the ward desks and the transport officer work to do.
  if (variant === "surge" || variant === "winter") {
    HOME_REGION_WAITS[variant].forEach((wait, index) => homeRegionMovement(build, wait, index));
    addDeskPressure({
      variant,
      now: NOW_ANCHOR,
      movements: build.movements,
      admissions: build.admissions,
      units: () => DEMO_WARD_SPECS.map((spec) => deriveUnit(build, spec)),
      siteOfEd: (edId) => ED_SITE[edId]!,
      serviceOf,
      untouchedMovementId: build.lapsingMovementId,
      holdBed: (admissionId, unitId, movement, locked, pulledAt) => ({
        ...pulledAdmission(
          admissionId,
          unitId,
          movement.id,
          build.personOnJourney.get(movement.id)!,
          { cohort: movement.cohort, sex: movement.sex as Sex, gender: movement.gender as Gender },
          locked,
          pulledAt,
        ),
        homeRegion: movement.homeRegion ?? null,
      }),
    });
  }

  return {
    sites: demoSites((spec) => deriveUnit(build, spec)),
    patients: build.patients,
    // NEW-41: a stay that says its date moved has the moves to show.
    admissions: build.admissions.map(withSeededDateHistory),
    // D-170 item 4: a sample person on a Form 4A with no examination is referred for examination.
    movements: build.movements.map(withSampleLegalStatusFromForm),
    referrals: build.referrals,
    bedReleases: build.bedReleases,
    leaveBeds: build.leaveBeds,
  };
}

const built = new Map<DemoNetworkVariant, DemoNetwork>();

/** The network for a variant. Built once and shared: callers copy it before changing anything. */
export function demoNetwork(variant: DemoNetworkVariant): DemoNetwork {
  let network = built.get(variant);
  if (!network) {
    network = buildNetwork(variant);
    built.set(variant, network);
  }
  return network;
}
