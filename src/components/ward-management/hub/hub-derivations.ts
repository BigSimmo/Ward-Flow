import { capacityConfirmer } from "@/components/ward-management/ward-capacity-confirmer";
import { allEmergencyDepartments, siteByCode } from "@/components/ward-management/ward-sites";
import { COMMUNITY_TEAM_PAGES } from "@/components/ward-management/community/community-derivations";
import { bedsPendingPreparationToOffer } from "@/components/ward-management/ward-bed-availability";
import { bedStates, type ReservationReferral } from "@/components/ward-management/ward-bed-states";
import type { Admission } from "@/components/ward-management/ward-admissions";
import type { BedRelease, LeaveBed, Site, Unit } from "@/components/ward-management/ward-model";
import type { Instant } from "@/components/ward-management/ward-clock";
import { isBedCountStale } from "@/components/ward-management/ward-clinical-values";

/**
 * THE MASTER SEARCH HUB'S PURE LOGIC — one screen to search every ward, emergency department and
 * community team, with a preview pane. This module produces the flat, searchable list and its
 * summaries; it renders nothing and owns no state.
 *
 * Every number below is READ from the model's own derivations, never re-derived:
 * `bedStates` (ward-bed-states.ts) for the four ruled bed boxes, `bedsPendingPreparation`
 * (ward-bed-availability.ts) for the pending-preparation count. The one piece of arithmetic this
 * file DOES own — `security()` — has no home elsewhere: `Unit.lockedBeds` is a raw count, and
 * nothing in `ward-bed-designation.ts` classifies a unit as Open/Locked/Mixed from it (that file
 * only ever asks "how many", never "which of the three").
 */

export type HubKind = "ward" | "ed" | "community";

export type HubEntry = {
  /** Stable and unique across every kind — a unit id, an ED id, or a community region slug. None
   *  of the three id spaces collides with another in the real fixture; `tests/ward-hub-derivations
   *  .test.ts` pins that as a property rather than trusting it by inspection. */
  id: string;
  kind: HubKind;
  name: string;
  href: string;
  /** Hospital name — ward and ED only. */
  site?: string;
  /** Health service (ward/ED) or WA region (community). */
  service?: string;
  /** Ward only. */
  cohort?: string;
  security?: "Open" | "Locked" | "Mixed";
  beds?: number;
  ready?: number;
  /**
   * The ruled bed boxes (`ward-bed-states.ts`) — ward only. Ready · Pulled · Closed · Occupied add
   * up to `beds`. Out-of-service beds are not recorded in the model and fold into Closed.
   *
   * ⚠️ **CLOSED IS A DIFFERENT FACT FROM `pendingPreparation`, AND BOTH ARE REAL.** `closed` is
   * physically empty beds the ward is NOT offering (and no one is pulled into) — the box once
   * mislabelled "Held". `pendingPreparation` is narrower and comes from a different source
   * entirely: bed releases flagged `preparing`, i.e. discharged and being cleaned, and it sits
   * INSIDE Ready. **A screen that shows one and calls it the other is wrong**, and the two
   * genuinely differ in the fixture — Mental Health Unit is 2 ready / 3 closed / 0 being cleaned.
   */
  pulled?: number;
  closed?: number;
  occupied?: number;
  /** Inside `occupied`: beds held for a patient on leave. A marker, never a fifth box. */
  onLeave?: number;
  pendingPreparation?: number;
  confirmedAt?: Instant;
  /** The role that confirmed the bed count (FR-17, D-711); absent when nobody did. */
  confirmedByRole?: string;
  stale?: boolean;
  /** How many of the ward's beds are designated locked. Ward only; `wardSecurity` reduces this to
   *  Open/Locked/Mixed for the badge, but the NUMBER is what a coordinator placing a specific
   *  patient needs, so it is carried too. */
  lockedBeds?: number;
  /** A forensic ward — independent of locked/open, per `Unit.forensic`'s own doc comment. */
  forensic?: boolean;
  /** Who this ward's beds may hold, as a CONSTRAINT. `"Undesignated"` accepts either sex and is
   *  therefore not worth a badge; anything else is. */
  sexDesignation?: string;
  /**
   * The wards that sit on this ED's own site — emergency departments only.
   *
   * ⚠️ **AN EMPTY ARRAY IS A FACT, NOT A MISSING VALUE.** Joondalup and Peel genuinely run
   * emergency departments with no mental health beds of their own, which is a real asymmetry in
   * this network and the reason the screen says so in a sentence rather than printing "0".
   */
  onSiteUnits?: string[];
};

/**
 * Open / Locked / Mixed, derived from `Unit.lockedBeds` against `Unit.beds` — NEVER from prose.
 *
 * ⚠️ **`ward-sites.ts` calls `scgh-adult-open` and `fre-adult-open` "genuinely mixed" in a comment,
 * and both carry `lockedBeds: 0`.** By the numbers that is wholly Open, not Mixed — zero locked
 * beds is zero locked beds regardless of what the comment beside the fixture row says. This
 * function trusts the recorded count and reports `"Open"` for both; the discrepancy is real and is
 * exactly the case this rule exists to catch, not a bug in this function.
 */
function wardSecurity(unit: Unit): "Open" | "Locked" | "Mixed" {
  if (unit.lockedBeds === 0) return "Open";
  if (unit.lockedBeds === unit.beds) return "Locked";
  return "Mixed";
}

/**
 * A unit's own ward-confirmed capacity is stale once it is older than the one signed bed count time
 * (`bedCountFresh`, owner ruling 14 Nov 2026, superseding each ward's own `staleAfterMinutes`). `unit.allocatable` is the ward's own
 * confirmation (`CapacitySource: "ward"`), as opposed to `unit.empty`, which is the feed's belief
 * about physical vacancy — so this reads `allocatable`, not `empty`.
 */
function isStale(unit: Unit, now: Instant): boolean {
  return isBedCountStale(unit.allocatable.confirmedAt, now);
}

/**
 * 🔴 **THE `" (placeholder)"` SUFFIX IS NOT COSMETIC AND IS NEVER STRIPPED HERE.**
 *
 * This function used to exist and did strip it, on the reasoning that "the screen states the
 * placeholder caveat once for the whole list rather than on every row". **The screen did not state
 * it.** A caveat promised in one file and owed by another is a caveat nobody writes — and while it
 * was missing, ten invented team names rendered clean under a banner whose own words are *"the
 * wards, hospitals, emergency departments and health services are the real network this prototype
 * models"*. A coordinator reading that banner would have taken "Perth Metropolitan Community Mental
 * Health Team" for a real service. It is not one; `ward-teams.ts` says so in its own doc comment,
 * and the suffix is the mechanism by which it says so **at the point of the claim**, on every screen
 * that renders the name, without a second disclosure that can drift out of step with the first.
 *
 * So: `COMMUNITY_TEAMS[region]` is rendered verbatim. If a future screen wants a shorter label, the
 * honest way to get one is for the owner to supply real team names (a table swap in `ward-teams.ts`,
 * under an hour's work per that file's own note) — never by deleting the marker that says these are
 * not real.
 */

/**
 * ⚠️ **THERE IS NO WORKING DEEP LINK FOR A `COMMUNITY_TEAMS` ENTRY, AND THIS IS A REAL GAP, NOT AN
 * OVERSIGHT.** `/bedchart/community/[teamId]` resolves `teamId` against
 * `COMMUNITY_TEAM_PAGES` (`community/community-derivations.ts`), which is built from
 * `communityTeamOptions()` — the clinic names a REFERRAL actually records. `COMMUNITY_TEAMS` here
 * is a different, region-keyed placeholder vocabulary that shares no names with that list (by that
 * module's own comment, reading `COMMUNITY_TEAMS` into the community hub "would reintroduce
 * region-derived membership under a different name" — deliberately refused there). A href built by
 * slugifying a `COMMUNITY_TEAMS` name and pointing it at `[teamId]` would resolve to nothing and
 * land a coordinator on "No community team matches …" — an href that is not an arrival. Pointing at
 * the real index route instead is honest: it is a working page, just not a per-region one.
 */
function communityHref(teamId: string): string {
  return `/bedchart/community/${teamId}`;
}

/**
 * The flat, searchable list the hub renders from. `units`, `bedReleases`, `admissions` and
 * `leaveBeds` are supplied by the caller (typically `allUnits()` and live reducer state) — EDs and
 * community teams are read from their own fixed sources internally, since nothing else varies them.
 * Without `admissions` no pull can be told apart, so Pulled is 0 and a pulled patient stays inside
 * Occupied.
 */
export function hubEntries(input: {
  units: Unit[];
  /** The scenario's network (`useWardNetwork().sites`), for the wards on each emergency department's site. */
  sites: readonly Site[];
  bedReleases: BedRelease[];
  admissions?: readonly Admission[];
  leaveBeds?: readonly LeaveBed[];
  /**
   * Every journey and referral that may hold a named bed (`networkNamedHolds`), so the hub's Ready
   * is Capacity's Ready (A16-25, 3.4). Required: `[]` only where there are truly none.
   */
  namedHolds: readonly ReservationReferral[];
  now: Instant;
}): HubEntry[] {
  const { units, sites, bedReleases, admissions = [], leaveBeds = [], namedHolds, now } = input;

  const wardEntries: HubEntry[] = units.map((unit) => {
    const site = siteByCode(unit.siteCode);
    const states = bedStates(unit, admissions, bedReleases, leaveBeds, namedHolds);
    return {
      id: unit.id,
      kind: "ward",
      name: unit.name,
      href: `/bedchart/ward/${unit.id}`,
      site: site?.name,
      service: site?.service,
      cohort: unit.cohort,
      security: wardSecurity(unit),
      beds: unit.beds,
      // `bedStates().ready` IS Ready, and leaves out beds still being made ready (D-179 item 8);
      // `pendingPreparation` sits beside it as its own number.
      ready: states.ready,
      pulled: states.pulled,
      closed: states.closed,
      occupied: states.occupied,
      onLeave: states.onLeave,
      pendingPreparation: bedsPendingPreparationToOffer(unit, bedReleases),
      confirmedAt: unit.allocatable.confirmedAt,
      confirmedByRole: capacityConfirmer(unit),
      stale: isStale(unit, now),
      lockedBeds: unit.lockedBeds,
      forensic: unit.forensic,
      sexDesignation: unit.sexDesignation,
    };
  });

  const edEntries: HubEntry[] = allEmergencyDepartments().map((ed) => {
    const site = siteByCode(ed.siteCode);
    return {
      id: ed.id,
      kind: "ed",
      name: ed.name,
      href: `/bedchart/ed/${ed.id}`,
      site: site?.name,
      service: site?.service,
      // Read off the SITE, which is where the model keeps them — never inferred from a name match.
      // The wards are the scenario's, so from the active network rather than the site's identity.
      onSiteUnits: (sites.find((candidate) => candidate.code === ed.siteCode)?.units ?? []).map((unit) => unit.name),
    };
  });

  // The sixty-five real WA teams the rest of the app already uses, derived from the catchment
  // table — not the ten region placeholders this list carried until 2026-09-18. Owner ruling Q-5
  // (2026-09-10): the placeholders are retired when a real list arrives, and it has.
  //
  // ⚠️ THE ID IS WHY THE LINK NOW WORKS. `/community/[teamId]` resolves against COMMUNITY_TEAM_PAGES,
  // so taking the id from the same list means each row points at its own page instead of the bare
  // index. The old rows could not: a slugified region name resolved to no team, and this module's
  // comment used to explain that gap rather than close it.
  //
  // ⚠️ NO `service`. The old rows set it to the home region, which is the one association Ward Flow
  // must not make — the owner ruled on 17 September that lists narrow by sending and receiving
  // service, never home area, and the reference pack refuses to route on contested catchments by
  // name (Lynwood, Butler/Wanneroo). A team's health service is a real fact, but it is not this
  // one, and inventing it here would put a guess in a searchable field.
  //
  // UX review 20 Nov 2026 (Josh "yes"): Midland is the one team page with a demo caseload
  // (`MIDLAND_DEMO_TEAM`), so it leads the Teams list; the rest keep their order. A to Z still
  // sorts every row by name.
  const communityEntries: HubEntry[] = [
    ...COMMUNITY_TEAM_PAGES.filter((team) => team.id === "midland"),
    ...COMMUNITY_TEAM_PAGES.filter((team) => team.id !== "midland"),
  ].map((team) => ({
    id: team.id,
    kind: "community",
    name: team.name,
    href: communityHref(team.id),
  }));

  return [...wardEntries, ...edEntries, ...communityEntries];
}
