import { wardsNotLoaded, wardsUnknownText } from "@/components/ward-management/ward-not-loaded";
import { BED_RELEASE_BLOCKED_FIGURE_LABEL, isOpen } from "@/components/ward-management/ward-derivations";
import { SEVERE_CAUSES, delayGroups } from "@/components/ward-management/delays/delays-derivations";
import { serviceRollup } from "@/components/ward-management/ward-morning-rollup";
import { referralQueueOrder } from "@/components/ward-management/ward-referrals";
import type { DueSoonThresholds, Instant } from "@/components/ward-management/ward-clock";
import { rememberLastCall } from "@/components/ward-management/ward-last-call";
import type {
  BedRelease,
  HealthService,
  LeaveBed,
  Movement,
  Referral,
  Site,
  Unit,
} from "@/components/ward-management/ward-model";
import type { WardMode, WardNavId } from "@/components/ward-management/ward-nav";
import {
  movementBelongsToService,
  referralBelongsToService,
  unitHealthService,
  waitingUnderService,
} from "@/components/ward-management/ward-service-scope";
import {
  acceptedNotPulled,
  acceptedReferralsAwaitingPull,
} from "@/components/ward-management/ward-accepted-awaiting-pull";
import { readyBedsByWard } from "@/components/ward-management/ward-bed-states";
import type { Admission } from "@/components/ward-management/ward-admissions";
import { referralsAwaitingDecision } from "@/components/ward-management/figures/decision-counts";
import { askedByDeskWards, referralDeskCount } from "@/components/ward-management/referrals/home-ward-offers";
import { wardPlaceLookup } from "@/components/ward-management/ward-access-places";
import { unitInScope, type WardAccessScope } from "@/components/ward-management/ward-role-access";

/**
 * **THE NUMBERS BESIDE THE SIDEBAR'S DESTINATIONS — owner's approved header/sidebar, 2026-09-06.**
 *
 * 🔴 **A COUNT AND NO COUNT ARE DIFFERENT STATEMENTS, WHICH IS WHY MOST DESTINATIONS GET NEITHER.**
 * A destination with no honest derivation gets nothing at all rather than a zero: a `0` beside
 * "Governance" asserts that the screen is empty, and nobody measured that. Every entry below names
 * the derivation it reads and none is computed here — the sidebar is the last place a clinical
 * figure should be authored.
 *
 * 🔴 **A BADGE SHOWS THE NUMBER ITS SCREEN LEADS WITH, IN THE SAME WORDS** (overall review,
 * 20 Oct 2026, idea A2). The Waiting badge used to count the three severe delay causes ("2 at a
 * time limit or with nowhere to go") while the Waiting screen led with "70 people waiting", so the
 * menu and the page disagreed on sight. Waiting now leads with the one "waiting" figure,
 * `waitingInEds` (people physically in a department awaiting a bed), and so does its badge. That is
 * still never Movements' figure: Movements counts every open journey, including people already on
 * the road ("still open"), so the two numbers differ whenever anybody is in transit and each says
 * what it counts. The severe count lives on as `need`, for the phone menu's Needs you row, which
 * opens Waiting filtered to exactly those people.
 *
 * ⚠️ **THE NOUN TRAVELS WITH THE NUMBER.** A bare numeral in a chip is read as "new since you last
 * looked" — the same misreading the header's Tasks control carries words to prevent. Each count
 * states what it counts, and `wardNavCountLabel` composes that into the link's accessible name so a
 * screen-reader user hears the meaning rather than a digit adrift from its label.
 */
/**
 * Audit 24-4 NA2-02 (Josh, 24 Oct 2026): the menu and TV figure is bed releases due today or
 * tomorrow with a blocker (`capacityBreakdown().blockedToday`). "Discharges held up" stays for
 * patients in a bed with a recorded hold (Handover, Statistics), a different count. Decision 15
 * (26 Oct 2026) gave Capacity, the ward board and Home the same words, so this is that one label.
 */
export const RELEASES_HELD_UP_LABEL = BED_RELEASE_BLOCKED_FIGURE_LABEL;

/**
 * A9-04 (Josh, 13 Nov 2026): the menu's Discharges line says "held up due by tomorrow", the TV's
 * words for the same count (`blockedToday`, overdue dates included). "Releases held up" stays on
 * the Ward page only (words list, Q305), and Capacity's "any date" count is a different span. No
 * comma, so the More pages row shows the span and not only "held up".
 */
export const DISCHARGES_HELD_UP_NAV_NOUN = "held up due by tomorrow";

export type WardNavCount = {
  value: number;
  /**
   * G6 (30 Nov 2026 friction review): true when the figure could not be worked out because the data it
   * reads has not loaded (no wards at all), so `value` is 0 only by default. A screen says "unknown"
   * and never prints that 0, which a coordinator would read as "no beds ready".
   */
  unknown?: boolean;
  /** BL-23 (D-715): wards that did not load, so `value` leaves them out and the words say so. */
  wardsUnknown?: number;
  /** What the number counts, in words. Becomes part of the link's accessible name. */
  noun: string;
  /**
   * True when the figure is something somebody must act on today.
   *
   * ⚠️ Consumed as ONE INPUT to the styling, never as the only one — see the stylesheet. Colour
   * alone cannot carry this: a forced-colours or colour-blind reader would lose it entirely.
   */
  urgent: boolean;
  /**
   * A narrower figure from the same screen that somebody must act on, for the phone menu's Needs you
   * row (overall review, 20 Oct 2026). The badge itself always shows the figure its screen leads
   * with, in the same words (rule A2, "badges mean what the screen means"); a severe subset that the
   * screen does not lead with travels here, under its own noun, never in the badge.
   */
  need?: { value: number; noun: string };
  /**
   * Item 5 (count breakdown): for the ready figure, the wards it counts and each one's ready beds.
   * `value` is their sum, so a breakdown of the figure always adds up to it.
   */
  readyWards?: readonly { unit: Unit; ready: number }[];
};

/**
 * G6: the beds-ready figure and noun for a ready count, in words. A count that is unknown (no wards
 * loaded) reads "Unknown" beside "bed count", never "0 beds ready now".
 */
export function readyBedsWords(
  count: Pick<WardNavCount, "value" | "unknown" | "wardsUnknown"> | undefined,
  fallback: number,
) {
  if (count?.unknown === true) return { figure: "Unknown", noun: "bed count", known: false as const };
  const value = count?.value ?? fallback;
  const leftOut = wardsUnknownText(count?.wardsUnknown ?? 0);
  return {
    figure: String(value),
    noun: `${value === 1 ? "bed" : "beds"} ready now${leftOut ? `, ${leftOut}` : ""}`,
    known: true as const,
  };
}

/** D-672: a service's own share of the ready beds a figure counts, from the same rows. */
export function serviceReadyBeds(count: Pick<WardNavCount, "readyWards"> | undefined, service: HealthService): number {
  return (count?.readyWards ?? []).reduce(
    (sum, ward) => sum + (unitHealthService(ward.unit) === service ? ward.ready : 0),
    0,
  );
}

/**
 * Counts keyed by the id the sidebar already renders, so a destination and its number are joined
 * by the id in `ward-nav.ts` rather than by a second hand-written list of labels.
 */
export type WardNavCounts = Partial<Record<WardMode | WardNavId, WardNavCount>>;

export type WardNavCountInput = {
  movements: Movement[];
  units: Unit[];
  /** The scenario's network (`useWardNetwork().sites`). */
  sites: readonly Site[];
  referrals: Referral[];
  bedReleases: readonly BedRelease[];
  leaveBeds: readonly LeaveBed[];
  /**
   * Read so "beds ready now" leaves out a bed pulled for an incoming patient (`readyBedsNow`).
   * Every screen passes it; it stays optional for test fixtures with no pulls. Omitted, no pull is left out.
   */
  admissions?: readonly Admission[];
  now: Instant;
  thresholds: DueSoonThresholds;
  /** The service chosen in the header (`useServiceScope`); Waiting's badge follows it as its title does. */
  service?: HealthService | null;
  /**
   * The desk's access scope (`useEffectiveWardAccess().scope`). Omitted, the counts are the whole
   * network's (statewide). R-STRUCT-24 (D-220): every desk adjustment of a badge lives here, so the
   * rail's two hook forks cannot drift apart.
   */
  scope?: WardAccessScope;
  /**
   * The community team page's "Referrals to answer" figure (`teamReferralsToAnswer`), read on a team
   * desk only. The team page counts its own list, so the team desk's Referrals badge reads it too.
   */
  teamReferrals?: number;
};

/** The part of the desk scope a count depends on, as a key that keeps its identity across renders. */
function scopeCountKey(scope: WardAccessScope | undefined): string {
  switch (scope?.kind) {
    case "site":
      return `site:${scope.siteCode}`;
    case "service":
      return `service:${scope.service}`;
    case "ward":
      return `ward:${scope.unitIds.join(",")}`;
    case "team":
      return "team";
    case "ed":
      // B3: an ED desk's Referrals badge is its own figure, so it must not share the network's cache entry.
      return `ed:${scope.edId}`;
    default:
      return "network";
  }
}

/**
 * The rail, the phone dock and menu and the sidebar all ask for these counts on every render, and
 * the delay groups behind them are costly, so the answer is shared until a record or the clock
 * minute changes (`ward-last-call.ts`).
 */
export const wardNavCounts = rememberLastCall(
  deriveWardNavCounts,
  (input: WardNavCountInput) => [
    input.movements,
    input.units,
    input.sites,
    input.referrals,
    input.bedReleases,
    input.leaveBeds,
    input.admissions,
    input.now,
    input.thresholds,
    // Audit EDR-04: no service chosen is one answer, whether a caller passes null or leaves it out.
    input.service ?? null,
    scopeCountKey(input.scope),
    input.scope?.kind === "team" ? (input.teamReferrals ?? null) : null,
  ],
  // The coordinator screen asks across every service while the rail asks for the chosen one: keep
  // both answers so neither evicts the other on each render.
  2,
);

function deriveWardNavCounts(input: WardNavCountInput): WardNavCounts {
  const { movements, units, sites, referrals, bedReleases, leaveBeds, admissions, now, thresholds, service, scope } =
    input;
  // Waiting's screen filters to the chosen service before titling itself, so its badge counts the same people.
  const waitingMovements = service
    ? movements.filter((movement) => movementBelongsToService(movement, service, units))
    : movements;

  // D-674: with a service chosen, the Movements badge counts that service's, as its page leads with.
  const open = waitingMovements.filter(isOpen);
  // FLOW-1: accepted, bed not pulled, counts beside Home's list (`accepted-awaiting-pull.ts`).
  const acceptedItems = acceptedReferralsAwaitingPull(referrals, units, movements).filter(
    (item) => !service || referralBelongsToService(item.referral, service, units),
  );
  // Item 11 (30 Nov 2026 rulings, R2): with a service chosen, the held-up figure counts that service's
  // wards, as Capacity does. A ward with no recorded service stays in, as `movementBelongsToService` keeps one.
  const serviceUnits = service
    ? units.filter((unit) => {
        const unitService = unitHealthService(unit);
        return unitService === undefined || unitService === service;
      })
    : units;
  const rollup = serviceRollup(sites, serviceUnits, [...bedReleases], [...leaveBeds], now);

  /*
   * `SEVERE_CAUSES` is `delays-derivations.ts`'s own list — a breached statutory deadline, one
   * expiring inside the hour, and a patient with nowhere lawful to go. Read from there rather than
   * restated here, so a cause the owner later promotes or demotes moves this figure with it.
   */
  // Item 11 (30 Nov 2026 rulings, R2): the service-filtered people, as Waiting's own badge beside it.
  const severe = delayGroups(waitingMovements, units, now, thresholds)
    .filter((group) => SEVERE_CAUSES.includes(group.cause))
    .reduce((total, group) => total + group.movements.length, 0);

  /*
   * Capacity counts the desk's own place (Josh, 30 Oct 2026, the new sidebar and header): a desk held
   * to a site, service or ward keeps every ward's beds in view (they hold no patient), so its Capacity
   * counted the network's ready beds for a site bed manager. The figure is the same rule over the
   * desk's own wards only, and its breakdown lists those wards, so the two still add up. People
   * (journeys, referrals, waits) and bed releases are already narrowed by the workspace scope.
   */
  const places =
    scope?.kind === "site" || scope?.kind === "service" || scope?.kind === "ward" ? wardPlaceLookup(units) : null;
  const placeUnits = places && scope ? units.filter((unit) => unitInScope(scope, unit.id, places)) : units;
  const readyWards = readyBedsByWard(placeUnits, admissions ?? [], bedReleases, [...movements, ...referrals]);
  // BL-23 (D-715): the desk's own wards that did not load are unknown, never counted as 0 ready.
  const missing = wardsNotLoaded(sites, units);
  const missingPlaces = places && missing.length > 0 ? wardPlaceLookup(missing) : null;
  const wardsUnknown =
    missingPlaces && scope
      ? missing.filter((unit) => unitInScope(scope, unit.id, missingPlaces)).length
      : missing.length;
  // Item 11 (30 Nov 2026 rulings, R2): with a service chosen, the referrals to decide are that
  // service's, as Home's Needs you count filters them (`referralBelongsToService`).
  const queued = referralsAwaitingDecision(
    service ? referrals.filter((referral) => referralBelongsToService(referral, service, units)) : referrals,
  ).length;

  const counts: WardNavCounts = {
    // Audit 6 (Josh, 20 Oct 2026): the one ready figure, which leaves out beds pulled for an incoming patient.
    // D-115 (Josh, 9 Nov 2026): and a bed named for an accepted referral, as the TV and print do.
    capacity: {
      value: readyWards.reduce((sum, ward) => sum + ward.ready, 0),
      noun: "beds ready now",
      // G6: no wards at all means the ward list has not loaded, not that no bed is ready.
      ...(units.length === 0 || (readyWards.length === 0 && wardsUnknown > 0) ? { unknown: true } : {}),
      ...(wardsUnknown > 0 ? { wardsUnknown } : {}),
      urgent: false,
      readyWards,
    },
    movements: { value: open.length + acceptedNotPulled(acceptedItems).length, noun: "still open", urgent: false },
    // Overall review, 20 Oct 2026: the badge is Waiting's own title figure, in its words. The severe
    // causes (Josh, 25 Sept 2026) stay as the Needs you figure, which opens Waiting filtered to them.
    delays: {
      value: waitingUnderService(movements, referrals, units, now, service),
      noun: "waiting in ED",
      urgent: false,
      need: { value: severe, noun: "at a time limit or with nowhere to go" },
    },
    discharges: {
      value: rollup.service.blockedToday,
      noun: DISCHARGES_HELD_UP_NAV_NOUN,
      urgent: rollup.service.blockedToday > 0,
    },
    referrals: {
      /*
       * The referrals still waiting on somebody's answer (`referralsAwaitingDecision`). A9-30 (F-27,
       * 13 Nov 2026): on a ward desk, a bed offered straight to the ward is the ward's to answer too,
       * as the board's title and My ward's "Awaiting your answer" count it. R-STRUCT-24 (D-220): a
       * community team desk reads the team page's own figure, so the badge and the page agree.
       * R-BEDS-13: the figure also keeps a community referral every asked ward declined, which is
       * the coordinator's to act on; a ward desk's count leaves it out, as its board does.
       */
      value:
        scope?.kind === "team" && input.teamReferrals !== undefined
          ? input.teamReferrals
          : referralDeskCount(
              scope?.kind === "ward"
                ? { kind: "ward", deskUnitIds: scope.unitIds }
                : scope?.kind === "site"
                  ? { kind: "site" }
                  : scope?.kind === "ed"
                    ? { kind: "ed", edId: scope.edId }
                    : { kind: "queue" },
              // The ward and site desks count the whole referral queue (their boards list it unfiltered by service).
              // PJ-21: a ward's own request to another ward is not its to answer.
              scope?.kind === "ward"
                ? referralQueueOrder(referrals).filter((referral) => !askedByDeskWards(referral, scope.unitIds)).length
                : scope?.kind === "site"
                  ? referralQueueOrder(referrals).length
                  : queued,
              movements,
              referrals,
            ),
      noun: scope?.kind === "ed" ? "open" : "to decide",
      urgent: false,
    },
  };

  return counts;
}

/**
 * The link's accessible name: the label, then the number and what it counts.
 *
 * Mirrors `mobileSectionItemLabel` in `clinical-dashboard/dashboard-nav.tsx`, which composes the
 * same shape for the same reason. **The visible chip shows only the digit** — the words are what a
 * screen reader gets, and what stops "Delays 2" being heard as "Delays, two".
 */
export function wardNavCountLabel(label: string, count: WardNavCount | undefined): string {
  if (count === undefined) return label;
  return `${label}, ${count.value} ${count.noun}`;
}
