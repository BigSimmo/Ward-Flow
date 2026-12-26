import type { Movement, Site, ReferralAddressing } from "@/components/ward-management/ward-model";
import type { PatientSearchResult } from "@/components/ward-management/ward-derivations";
import { minutesUntil } from "@/components/ward-management/ward-clock";
import { isDetained } from "@/components/ward-management/ward-legal-meaning";
import { wardSites } from "@/components/ward-management/ward-sites";
import { SELECTABLE_LEGAL_FORMS, legalFormName } from "@/components/ward-management/ward-legal-forms";
import { currentLegalPosition } from "@/components/ward-management/ward-legal-form-progression";
import type { Admission } from "@/components/ward-management/ward-admissions";
import { movementSearchState } from "./search-operational-state";
import { isCommunityReferral } from "./community-referral";
export type PresenceFilter = "all" | "live" | "community" | "scheduled" | "past";

/**
 * The legal filter's options, in order. **Owner, 2026-08-24:** *"Just focus on voluntary and
 * involuntary and I can choose what option in the patient selection."* So the two statuses come
 * first, then one option per form the intake picker can actually record, each named by the Chief
 * Psychiatrist register through `legalFormName` — never a label written here.
 *
 * 🔴 **Replaced 2026-09-14.** The previous list read "Form 1A (ED 24h)", which attached the
 * departmental ED access target to a legal form (`ward-model.ts` says that target "is not a Mental
 * Health Act deadline"), and "Form 5A (Involuntary)", when the register titles 5A "Community
 * Treatment Order" and Ward Flow cannot record a 5A at all. No option carries a duration.
 */
export const LEGAL_FILTER_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: "Voluntary", label: "Voluntary" },
  { value: "Involuntary", label: "Involuntary" },
  ...SELECTABLE_LEGAL_FORMS.map((form) => ({ value: `Form ${form.code}`, label: legalFormName(form) })),
];

// Design audit 4 (5 Nov 2026): no typed status symbols (DESIGN-SYSTEM §4 Status marks). The chip
// words say the state, so the label and its query key are plain words. WORDS-31 (D-436): the labels are
// sentence case; the query keys stay as they are, because the filters compare against them.
export const QUICK_CHIPS = [
  { label: "On this board", query: "On this board" },
  { label: "Not in hospital", query: "Not in Hospital" },
  { label: "Past patients", query: "Past Patient" },
  { label: "Form 1A", query: "Form 1A" },
  { label: "Unplaced", query: "unplaced" },
  { label: "Waiting > 24 h", query: "over24" },
] as const;

// Rebuild only when the scenario changes network identity, never on a clock tick.
let indexedSites: readonly Site[] | undefined;
const siteByCode = new Map<string, Site>();
const siteByEdId = new Map<string, Site>();
const siteByUnitId = new Map<string, Site>();

function indexActiveSites(): void {
  if (indexedSites === wardSites) return;
  indexedSites = wardSites;
  siteByCode.clear();
  siteByEdId.clear();
  siteByUnitId.clear();
  for (const site of wardSites) {
    siteByCode.set(site.code, site);
    if (site.emergencyDepartment) siteByEdId.set(site.emergencyDepartment.id, site);
    for (const unit of site.units) siteByUnitId.set(unit.id, site);
  }
}

/**
 * How long a movement has waited, in hours. The one definition the search filters, the Show facets
 * (`patient-search-model.ts`) and the record preview share. A finished wait stops where it ended:
 * at `closure.at`, or at the recorded arrival for an arrived movement with no closure, so a closed
 * or arrived journey does not keep counting up and drift into the over-24-hours band.
 */
export function waitedHours(movement: Movement, now: number): number {
  const arrivedAt =
    movement.stage === "arrived" ? movement.stageChanges.findLast((change) => change.to === "arrived")?.at : undefined;
  const endedAt = movement.closure?.at ?? arrivedAt ?? now;
  return minutesUntil(endedAt, movement.openedAt) / 60;
}

export function matchesService(result: PatientSearchResult, service: string): boolean {
  indexActiveSites();
  if (service === "all") return true;

  if (result.kind === "movement") {
    const { originEdId, originCommunity, originUnitId } = result.movement;
    const originService = (
      originEdId === undefined
        ? originUnitId === undefined
          ? wardSites.find((site) => site.code === originCommunity?.siteCode)
          : siteByUnitId.get(originUnitId)
        : siteByEdId.get(originEdId)
    )?.service;
    const destService = result.movement.acceptedUnitId
      ? siteByUnitId.get(result.movement.acceptedUnitId)?.service
      : undefined;
    const anyReferred = result.movement.referredUnitIds.some(
      (uid: string) => siteByUnitId.get(uid)?.service === service,
    );
    return originService === service || destService === service || anyReferred;
  }

  if (result.kind === "referral") {
    const originService = siteByCode.get(result.referral.originSiteCode ?? "")?.service;
    const destMatches = result.referral.destinations.some((d: ReferralAddressing) => {
      if (d.destination.kind === "psychiatric_ward" && d.acceptedUnitId) {
        return siteByUnitId.get(d.acceptedUnitId)?.service === service;
      }
      if (d.destination.kind === "emergency_department") {
        return siteByEdId.get(d.destination.edId)?.service === service;
      }
      return false;
    });
    return originService === service || destMatches || result.referral.homeRegion === service;
  }

  return false;
}

export function matchesSetting(
  result: PatientSearchResult,
  setting: string,
  admissions: readonly Admission[] = [],
): boolean {
  indexActiveSites();
  if (setting === "all") return true;

  if (result.kind === "movement") {
    if (setting === "transit" || setting === "inpatient" || setting === "ed" || setting === "community") {
      return movementSearchState(result.movement, admissions).setting === setting;
    }
    if (setting === "discharged") {
      return result.movement.closure !== undefined;
    }
    if (setting === "scheduled") {
      return false;
    }
  }

  if (result.kind === "referral") {
    if (setting === "ed") {
      // The recorded ED medical source and an ED-bearing origin site establish ED origin.
      // Other referring channels do not establish a patient's physical location.
      return (
        result.referral.source === "ed_medical" &&
        Boolean(siteByCode.get(result.referral.originSiteCode ?? "")?.emergencyDepartment)
      );
    }
    if (setting === "community") {
      return isCommunityReferral(result.referral);
    }
    if (setting === "transit" || setting === "inpatient" || setting === "scheduled" || setting === "discharged") {
      return false;
    }
  }

  return false;
}

export function matchesPresence(result: PatientSearchResult, presence: string): boolean {
  if (presence === "all") return true;

  if (presence === "live") {
    if (result.kind === "movement") return true;
    if (result.kind === "referral") {
      return (
        result.referral.source !== "community" &&
        !(result.referral.originSiteCode ?? "").includes("CMHT") &&
        !(result.referral.originSiteCode ?? "").includes("Clinic")
      );
    }
    return false;
  }

  if (presence === "community") {
    if (result.kind === "referral") {
      return isCommunityReferral(result.referral);
    }
    return false;
  }

  if (presence === "scheduled") {
    return false;
  }

  if (presence === "past") {
    if (result.kind === "movement") return result.movement.closure !== undefined;
    return false;
  }

  return true;
}

export function matchesLegal(result: PatientSearchResult, legal: string): boolean {
  if (legal === "all") return true;

  if (result.kind === "movement") {
    if (legal === "Voluntary") return result.movement.legalStatus === "Voluntary";
    // D-187 item 3 (Q24): "Involuntary" uses the named `isDetained` rule, the same as the detained
    // counts, so a person referred for psychiatric examination is left out (Act s 4; "Referred is
    // not involuntary", 9 Oct 2026). Before this it matched any status other than Voluntary.
    if (legal === "Involuntary") return isDetained(result.movement.legalStatus);
    // An exact code match against the form the record holds — never a substring, and never the
    // transport job's free-text `formRequired`, which is a known unvalidated string.
    return legal === `Form ${currentLegalPosition(result.movement).form?.code}`;
  }

  // A queued referral records no legal status and no form. `involuntaryBedNeeded` is, in the
  // model's own words, "never a legal determination" — so a referral matches no legal filter rather
  // than being given a status it does not hold.
  return false;
}

export function matchesWait(result: PatientSearchResult, wait: string, now: number): boolean {
  if (wait === "all") return true;

  const hours =
    result.kind === "movement" ? waitedHours(result.movement, now) : Math.max(0, now - result.referral.raisedAt) / 60;

  if (wait === "under6") return hours < 6;
  if (wait === "6to24") return hours >= 6 && hours < 24;
  if (wait === "over24") return hours >= 24;

  return true;
}

export function isQuickChipQuery(text: string): boolean {
  return QUICK_CHIPS.some((chip) => chip.query === text);
}

export function matchesQuickChip(result: PatientSearchResult, chipQuery: string, now: number): boolean {
  if (chipQuery === "On this board") {
    if (result.kind === "movement") return result.movement.closure === undefined && result.movement.stage !== "arrived";
    if (result.kind === "referral") {
      return !isCommunityReferral(result.referral);
    }
    return false;
  }
  if (chipQuery === "Not in Hospital") {
    if (result.kind === "referral") {
      return isCommunityReferral(result.referral);
    }
    return false;
  }
  if (chipQuery === "Past Patient") {
    if (result.kind === "movement") return result.movement.closure !== undefined;
    return false;
  }
  if (chipQuery === "Form 1A") {
    if (result.kind === "movement") {
      return currentLegalPosition(result.movement).form?.code === "1A";
    }
    return false;
  }
  if (chipQuery === "unplaced") {
    if (result.kind === "movement") {
      return (
        !result.movement.acceptedUnitId && result.movement.closure === undefined && result.movement.stage !== "arrived"
      );
    }
    if (result.kind === "referral") {
      return !result.referral.destinations.some((d) => d.acceptedUnitId);
    }
    return false;
  }
  if (chipQuery === "over24") {
    return matchesWait(result, "over24", now);
  }
  return true;
}
