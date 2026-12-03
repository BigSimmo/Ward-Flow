import type { Cohort, SexDesignation, Site, Unit } from "./ward-model";
import { STANDARD_WARD_SITES } from "./ward-sites";
import { legacySampleAuthorisationFlag } from "./ward-authorisation";

// The five demo variants share the same wards and EDs. This module holds no person or journey data.
type WardDefinition = {
  id: string;
  siteCode: string;
  name: string;
  cohort: Cohort;
  beds: number;
  lockedBeds: number;
  sexDesignation: SexDesignation;
  specialling: number;
  highAcuity: number;
  authorised?: false;
};

export const OPEN: SexDesignation = "Undesignated";

/** East Metropolitan: the detailed part of the demonstration. 11 wards, 168 beds. */
const EMHS_WARDS = [
  {
    id: "dn-rph-acute",
    siteCode: "RPH",
    name: "Royal Perth Adult Acute",
    cohort: "Adult",
    beds: 24,
    lockedBeds: 0,
    sexDesignation: OPEN,
    specialling: 2,
    highAcuity: 2,
  },
  {
    id: "dn-rph-hdu",
    siteCode: "RPH",
    name: "Royal Perth High Dependency",
    cohort: "Adult",
    beds: 8,
    lockedBeds: 8,
    sexDesignation: OPEN,
    specialling: 2,
    highAcuity: 4,
  },
  {
    id: "dn-rph-older",
    siteCode: "RPH",
    name: "Royal Perth Older Adult",
    cohort: "Older adult",
    beds: 14,
    lockedBeds: 0,
    sexDesignation: OPEN,
    specialling: 1,
    highAcuity: 1,
  },
  {
    id: "dn-bty-secure",
    siteCode: "BTY",
    name: "Bentley Men's Secure",
    cohort: "Adult",
    beds: 16,
    lockedBeds: 16,
    sexDesignation: "Male only",
    specialling: 2,
    highAcuity: 3,
  },
  {
    id: "dn-bty-women",
    siteCode: "BTY",
    name: "Bentley Women's Acute",
    cohort: "Adult",
    beds: 14,
    lockedBeds: 0,
    sexDesignation: "Female only",
    specialling: 1,
    highAcuity: 1,
  },
  {
    id: "dn-bty-youth",
    siteCode: "BTY",
    name: "Bentley Youth",
    cohort: "Youth",
    beds: 12,
    lockedBeds: 2,
    sexDesignation: OPEN,
    specialling: 1,
    highAcuity: 1,
  },
  {
    id: "dn-bty-older",
    siteCode: "BTY",
    name: "Bentley Older Adult",
    cohort: "Older adult",
    beds: 12,
    lockedBeds: 0,
    sexDesignation: OPEN,
    specialling: 1,
    highAcuity: 1,
  },
  {
    id: "dn-arm-acute",
    siteCode: "ARM",
    name: "Armadale Adult Acute",
    cohort: "Adult",
    beds: 20,
    lockedBeds: 4,
    sexDesignation: OPEN,
    specialling: 2,
    highAcuity: 2,
  },
  {
    id: "dn-arm-older",
    siteCode: "ARM",
    name: "Armadale Older Adult",
    cohort: "Older adult",
    beds: 12,
    lockedBeds: 0,
    sexDesignation: OPEN,
    specialling: 1,
    highAcuity: 1,
  },
  {
    id: "dn-mid-acute",
    siteCode: "SJGM",
    name: "Midland Adult Acute",
    cohort: "Adult",
    beds: 20,
    lockedBeds: 0,
    sexDesignation: OPEN,
    specialling: 2,
    highAcuity: 2,
  },
  {
    id: "dn-mid-secure",
    siteCode: "SJGM",
    name: "Midland Adult Secure",
    cohort: "Adult",
    beds: 16,
    lockedBeds: 16,
    sexDesignation: OPEN,
    specialling: 2,
    highAcuity: 3,
  },
] as const satisfies readonly WardDefinition[];

/** The other services: smaller, from the same generator, identical on both variants. */
const OTHER_WARDS = [
  {
    id: "dn-scgh-acute",
    siteCode: "SCGH",
    name: "Sir Charles Gairdner Adult Acute",
    cohort: "Adult",
    beds: 20,
    lockedBeds: 0,
    sexDesignation: OPEN,
    specialling: 2,
    highAcuity: 2,
  },
  {
    id: "dn-scgh-older",
    siteCode: "SCGH",
    name: "Sir Charles Gairdner Older Adult",
    cohort: "Older adult",
    beds: 10,
    lockedBeds: 0,
    sexDesignation: OPEN,
    specialling: 1,
    highAcuity: 1,
  },
  {
    id: "dn-fsh-secure",
    siteCode: "FSH",
    name: "Fiona Stanley Men's Secure",
    cohort: "Adult",
    beds: 14,
    lockedBeds: 14,
    sexDesignation: "Male only",
    specialling: 2,
    highAcuity: 2,
  },
  {
    id: "dn-fsh-older",
    siteCode: "FSH",
    name: "Fiona Stanley Older Adult",
    cohort: "Older adult",
    beds: 10,
    lockedBeds: 0,
    sexDesignation: OPEN,
    specialling: 1,
    highAcuity: 1,
  },
  {
    id: "dn-rgh-secure",
    siteCode: "RGH",
    name: "Rockingham Adult Secure",
    cohort: "Adult",
    beds: 12,
    lockedBeds: 12,
    sexDesignation: OPEN,
    specialling: 1,
    highAcuity: 2,
  },
  {
    id: "dn-fre-acute",
    siteCode: "FRE",
    name: "Fremantle Adult Acute",
    cohort: "Adult",
    beds: 16,
    lockedBeds: 0,
    sexDesignation: OPEN,
    specialling: 1,
    highAcuity: 1,
  },
  {
    id: "dn-gry-secure",
    siteCode: "GRY",
    name: "Graylands Secure Adult",
    cohort: "Adult",
    beds: 14,
    lockedBeds: 14,
    sexDesignation: OPEN,
    specialling: 1,
    highAcuity: 2,
  },
  {
    id: "dn-alb-adult",
    siteCode: "ALB",
    name: "Albany Adult",
    cohort: "Adult",
    beds: 8,
    lockedBeds: 0,
    sexDesignation: OPEN,
    specialling: 1,
    highAcuity: 1,
  },
  {
    id: "dn-bun-adult",
    siteCode: "BUN",
    name: "Bunbury Adult",
    cohort: "Adult",
    beds: 10,
    lockedBeds: 0,
    sexDesignation: OPEN,
    specialling: 1,
    highAcuity: 1,
  },
  {
    id: "dn-brm-secure",
    siteCode: "BRM",
    name: "Broome Adult Secure",
    cohort: "Adult",
    // Confirmed public fact (Josh, 26 Sept 2026): 13 beds, two of them a high-dependency area.
    // Locked beds stay a sample figure.
    beds: 13,
    lockedBeds: 6,
    sexDesignation: OPEN,
    specialling: 1,
    highAcuity: 2,
  },
  {
    id: "dn-ger-adult",
    siteCode: "GER",
    name: "Geraldton Adult",
    cohort: "Adult",
    beds: 8,
    lockedBeds: 0,
    sexDesignation: OPEN,
    specialling: 1,
    highAcuity: 1,
  },
  {
    id: "dn-sjgs-adult",
    siteCode: "SJGS",
    name: "Subiaco Private Adult",
    cohort: "Adult",
    beds: 10,
    lockedBeds: 0,
    sexDesignation: OPEN,
    specialling: 1,
    highAcuity: 1,
    authorised: false,
  },
] as const satisfies readonly WardDefinition[];

type DemoWardId = (typeof EMHS_WARDS)[number]["id"] | (typeof OTHER_WARDS)[number]["id"];
export type WardSpec = WardDefinition & { id: DemoWardId };

export const DEMO_WARD_SPECS: readonly WardSpec[] = [...EMHS_WARDS, ...OTHER_WARDS];

export function demoSites(unitFromSpec: (spec: WardSpec) => Unit): Site[] {
  return STANDARD_WARD_SITES.map((site) => ({
    ...site,
    units: DEMO_WARD_SPECS.filter((spec) => spec.siteCode === site.code).map(unitFromSpec),
  }));
}

type WardCounts = Pick<Unit, "empty" | "allocatable" | "allocatableLocked" | "held" | "blocked" | "sexMix">;

// Keep the demo seed's field order. The stored-state equivalence sweep follows serialized order.
export function demoWard(spec: WardSpec, counts: WardCounts): Unit {
  return {
    id: spec.id,
    siteCode: spec.siteCode,
    name: spec.name,
    cohort: spec.cohort,
    authorised: legacySampleAuthorisationFlag(spec),
    lockedBeds: spec.lockedBeds,
    beds: spec.beds,
    ...counts,
    speciallingCapacity: spec.specialling,
    highAcuityCapacity: spec.highAcuity,
    sexDesignation: spec.sexDesignation,
    forensic: false,
  };
}
