/**
 * THE STATE FACADE — the one module every Ward Flow screen reads its shared figures and its routes
 * through.
 *
 * ⚠️ **WHY THIS EXISTS AT ALL.** Sixteen screens are being rebuilt in four lanes that never see each
 * other's code. **They agree on a figure only if something makes them agree**, and this module is
 * that something: one place where "how many beds are available" and "where does a patient's page
 * live" are each answered exactly once. Its companion test,
 * `tests/ward-facade-agrees-with-screens.test.ts`, is what turns that intention into a gate — it
 * renders the owning screen and compares the number in the markup against the number this module
 * hands back, over a base fixture and three mutated ones.
 *
 * ⚠️ **NOTHING HERE COMPUTES A CLINICAL FIGURE.** Every figure below wraps a derivation that already
 * exists and is already tested — `wardNavCounts` for the rail's counts, `taskItems` for the
 * task list. A second formula for a figure that already has one is the exact drift this file was
 * created to stop, so re-deriving anything here would defeat its own purpose. If a lane needs a
 * number this module does not carry, the derivation is added where the derivation lives and wrapped
 * here — never authored here.
 *
 * 🔴 **THIS MODULE IS NOT A CLIENT MODULE AND MUST NEVER BECOME ONE.** It carries no `"use client"`,
 * no hook and no React import, and that is a hard requirement rather than a tidiness preference:
 * every export of a client module reaches a Server Component as a client *reference* rather than as
 * a callable function, so a server page calling `patientHref` from a `"use client"` facade would
 * typecheck, pass every unit test, and throw on the first real request. `community-index.tsx`'s own
 * doc comment records that trap being hit once already, when the single team-href builder lived
 * inside a client screen. Adding a hook here — for the service scope below, or for anything else —
 * re-opens it for every route in the app at once.
 *
 * ⚠️ **LANES ADD THEIR OWN DERIVATIONS IN THEIR OWN DIRECTORIES, NEVER HERE.** This is the shared
 * surface only. A figure only one screen shows is that screen's business.
 *
 * ⚠️ **`Unit.held` IS NEVER READ.** It is a stored field nothing writes and nothing should read;
 * every "Held" on screen comes from `unitCapacity().held`, which derives it. (Plan issue I-9.)
 *
 * ⚠️ **NOTHING HERE CALLS `Date.now()`.** Time arrives as an `Instant` from the clock the provider
 * already resolved, so a figure computed here and a figure computed in a screen cannot be about two
 * different moments.
 */
import type { DueSoonThresholds, Instant } from "@/components/ward-management/ward-clock";
import type { PlannedAdmission } from "@/components/ward-management/ward-admissions";
import type {
  BedRelease,
  LeaveBed,
  Movement,
  Referral,
  ReferralSource,
  Site,
  Unit,
} from "@/components/ward-management/ward-model";
import type { CommunityTeam } from "@/components/ward-management/community/community-derivations";
import { taskItems, type TaskSource } from "@/components/ward-management/ward-act-now-items";
import { alertsNowFigures } from "@/components/ward-management/ward-alerts-figures";
import { defaultWardConfiguration } from "@/components/ward-management/ward-configuration";
import { wardNavCounts } from "@/components/ward-management/ward-nav-counts";
import { encodeRecordAddress } from "@/components/ward-management/shell/ward-record-address";

// Stable fallbacks, so `taskItems` can reuse its answer by input identity (H-0340).
const DEFAULT_CONFIGURATION = Object.freeze(defaultWardConfiguration());
const NO_SNOOZES = Object.freeze({});

/**
 * THE MOVEMENT VERDICT, RE-EXPORTED RATHER THAN WRAPPED.
 *
 * 🔴 **THE BUILD PLAN SAYS TO CREATE `movementVerdict()`. IT WOULD HAVE BEEN A SECOND NAME FOR A
 * FUNCTION THAT ALREADY EXISTS.** `eligibility(movement, unit, now)` and `candidateReason(verdict)`
 * are already standalone exports of `ward-eligibility.ts`, and the coordinator console *imports*
 * them rather than owning them — so the Patient screen can already read the movement workspace's
 * verdict without editing any shared console file, which was the whole reason the plan asked for a
 * new function. Measured on this branch before writing a line of it.
 *
 * ⚠️ **AND ITS SIGNATURE TAKES A SINGLE UNIT, NOT A LIST**, so an adapter "smoothing over" a list
 * argument would have been an adapter for a shape nothing produces. Re-exported under its own name,
 * with no wrapper, so that the facade is one import for a lane without becoming a second definition
 * anybody could change independently.
 */
/* ══════════════════════════════════════════════════════════════════════════════════════════════
 * SHELL FIGURES — the numbers the rail and the bar show.
 * ══════════════════════════════════════════════════════════════════════════════════════════════ */

/**
 * The figures the shell carries, by id.
 *
 * ⚠️ **`delaysNeedingAttention` IS NAMED FOR WHAT IT COUNTS, AND THAT IS DELIBERATELY NOT "OPEN
 * DELAYS".** The obvious figure — how many delays are open — was considered and refused where the
 * derivation lives: `delayGroups` sorts EVERY open movement into a cause (`awaiting_coordinator` is
 * its fallback), so "open delays" is the open-movement count by construction, identical to
 * `openMovements` forever, with two different labels over it. `wardNavCounts` counts the three
 * severe causes instead — the number somebody acts on — as the Waiting count's `need`, and this
 * wraps that. A field here called
 * `openDelays` would have promised the refused figure and delivered the other one.
 *
 * ⚠️ **THE RAIL CARRIES A SIXTH COUNT THIS LIST DOES NOT.** `wardNavCounts` also returns
 * `discharges`, the blocked bed releases due today. It is absent here deliberately rather than by
 * oversight: `discharge-board.tsx`'s own comment records that its `blocked` group and
 * `CapacityBreakdown.blockedToday` are DIFFERENT populations on purpose — the board is a work queue
 * and includes a blocked release expected beyond tonight, the figure excludes it — so a facade
 * figure asserting the two agree would be a guard that fires on correct work. Adding it needs an
 * owner decision about which population the shell should show, not a wrapper.
 */
export const SHELL_FIGURE_IDS = [
  "bedsAvailable",
  "openMovements",
  "delaysNeedingAttention",
  "referralsWaiting",
  "tasks",
] as const;

export type ShellFigureId = (typeof SHELL_FIGURE_IDS)[number];

/**
 * One shell figure: the number, and what the number counts, in words.
 *
 * ⚠️ **THE NOUN TRAVELS WITH THE NUMBER**, for the reason `ward-nav-counts.ts` already records: a
 * bare numeral in chrome is read as "new since you last looked", and these are standing facts. Every
 * noun below comes from the derivation that produced the figure rather than being written here, so a
 * figure whose meaning changes carries its new words with it.
 */
export type ShellFigure = {
  readonly value: number;
  readonly noun: string;
};

/**
 * Everything the shell figures are derived from — the same collections `useWardFlow()` already hands
 * a screen, so a caller passes what it is holding and never fetches anything.
 */
export type ShellFigureInput = {
  readonly movements: Movement[];
  readonly units: Unit[];
  /** The scenario's network (`useWardNetwork().sites`). */
  readonly sites: readonly Site[];
  readonly referrals: Referral[];
  readonly bedReleases: readonly BedRelease[];
  readonly leaveBeds: readonly LeaveBed[];
  readonly now: Instant;
  readonly thresholds: DueSoonThresholds;
  readonly plannedAdmissions?: readonly PlannedAdmission[];
  /**
   * The rest of what the one task list (`taskItems`) reads, as the Tasks badge and drawer pass it.
   * Omitted records simply contribute no rows; an omitted configuration is the default one.
   */
  readonly configuration?: TaskSource["configuration"];
  readonly inboxSnoozes?: TaskSource["inboxSnoozes"];
  readonly admissions?: TaskSource["admissions"];
  readonly patients?: TaskSource["patients"];
  readonly supportNotifications?: TaskSource["supportNotifications"];
  readonly broadcastAlerts?: TaskSource["broadcastAlerts"];
  readonly homeServiceReturns?: TaskSource["homeServiceReturns"];
};

/**
 * The words for the one figure not carried by `wardNavCounts`. `taskItems` returns rows, not
 * a labelled count, so the noun is stated here.
 *
 * `WardTasksDrawer` — the surface `shell/ward-bar.tsx` actually mounts — renders `"alerts"` beside
 * its total count for the coordinator desk, the only desk the bar hands a non-empty list (#362:
 * `<strong ...>N</strong> of M <span class="sr-only">invented </span>alerts`).
 * `tests/ward-facade-agrees-with-screens.test.ts` reads this noun back out of the drawer's rendered
 * markup, so a real divergence reddens instead of being described.
 */
const TASKS_NOUN = "alerts";

/**
 * Every shell figure, from one call.
 *
 * 🔴 **A MISSING FIGURE THROWS RATHER THAN READING AS ZERO.** `wardNavCounts` returns a
 * `Partial<Record<…>>` — a destination with no honest derivation gets no entry at all, which is that
 * module's own rule and a good one. But a zero substituted here for an absent entry would state that
 * there are no beds available, or nobody waiting, on the strength of nothing having been measured.
 * A count and no count are different statements, so an absence fails loudly.
 */
export function shellFigures(input: ShellFigureInput): Record<ShellFigureId, ShellFigure> {
  const counts = wardNavCounts({
    movements: input.movements,
    units: input.units,
    sites: input.sites,
    referrals: input.referrals,
    bedReleases: input.bedReleases,
    leaveBeds: input.leaveBeds,
    admissions: input.admissions,
    now: input.now,
    thresholds: input.thresholds,
  });

  function required(key: "capacity" | "movements" | "delays" | "referrals"): ShellFigure {
    const count = counts[key];
    if (count === undefined) {
      throw new Error(
        `ward-facade: wardNavCounts returned no "${key}" count. A shell figure with no derivation behind it ` +
          "must not be shown as 0 — that would state a measured result nobody measured.",
      );
    }
    return { value: count.value, noun: count.noun };
  }

  function severeDelays(): ShellFigure {
    const need = counts.delays?.need;
    if (need === undefined) {
      throw new Error(
        'ward-facade: wardNavCounts returned no severe "delays" figure. A shell figure with no derivation behind ' +
          "it must not be shown as 0.",
      );
    }
    return { value: need.value, noun: need.noun };
  }

  return {
    bedsAvailable: required("capacity"),
    openMovements: required("movements"),
    // The Waiting badge now shows Waiting's own title figure (overall review, 20 Oct 2026); the
    // severe causes this figure has always meant travel as that count's `need`.
    delaysNeedingAttention: severeDelays(),
    referralsWaiting: required("referrals"),
    // The same list the Tasks badge, drawer, Alerts and Home read (`taskItems`), so absence and
    // decision-target rows count here too. One person counts once (clinical sitting 26 Dec 2026, Q18).
    tasks: {
      value: alertsNowFigures(
        taskItems(
          {
            movements: input.movements,
            units: input.units,
            configuration: input.configuration ?? DEFAULT_CONFIGURATION,
            inboxSnoozes: input.inboxSnoozes ?? NO_SNOOZES,
            admissions: input.admissions,
            patients: input.patients,
            referrals: input.referrals,
            supportNotifications: input.supportNotifications,
            plannedAdmissions: input.plannedAdmissions,
            // The held list itself, not a copy: a fresh array missed the shared task-list memo on
            // every call and evicted the other callers' answers (production audit PERF-02).
            leaveBeds: input.leaveBeds,
            broadcastAlerts: input.broadcastAlerts,
            homeServiceReturns: input.homeServiceReturns,
          },
          input.now,
        ),
        0,
      ).outstanding,
      noun: TASKS_NOUN,
    },
  };
}

/* ══════════════════════════════════════════════════════════════════════════════════════════════
 * IDENTIFIER HELPERS — every route in every screen comes from here.
 * ══════════════════════════════════════════════════════════════════════════════════════════════ */

/**
 * ⚠️ **EACH BUILDER WRITES ITS WHOLE ROUTE PATH OUT, AND THE DUPLICATED PREFIX IS A REACHABILITY
 * REQUIREMENT RATHER THAN AN OVERSIGHT.** `tests/ward-nav.test.ts` proves a dynamic route is
 * reachable by scanning `src` for LITERAL route text; a path assembled from a shared constant is
 * invisible to it, however correct the string it produces. Two real, linked statistics routes were
 * reported as reachable by nothing at all on 2026-09-01 for exactly that reason. Compose these from
 * a common prefix and the scan stops seeing any of them at once.
 *
 * ⚠️ **`encodeURIComponent` ON THE WAY OUT, BECAUSE THE ROUTES `decodeURIComponent` ON THE WAY IN.**
 * The pair has to be symmetric or an id needing an escape resolves on one side of the link and not
 * the other. Today's ids are plain slugs, which is precisely why this would go unnoticed if it were
 * wrong.
 */
// Defined beside the task list's imports so that list can link a person without a cycle back here.
export { patientHref } from "@/components/ward-management/shell/ward-patient-href";

/**
 * A ward's own screen. See `patientHref` — same two reasons.
 *
 * ⚠️ **THIS IS THE WARD ROUTE, NOT THE BED BOARD.** `/bedchart/board/[unitId]` is a second,
 * different page about the same unit. Its Change ward control uses `wardBoardHref` below;
 * keeping the two builders distinct prevents navigation to the wrong kind of ward page.
 */
export { unitHref } from "@/components/ward-management/shell/ward-hrefs";

/**
 * The bed board for a unit. Simplification 26 Nov 2026 (mock-up): the board is the Ward page's Grid
 * view of Every bed, so this is the ward route with that view on; `/bedchart/board/[unitId]` redirects here.
 */
export function wardBoardHref(unitId: string): string {
  return `/bedchart/ward/${encodeURIComponent(unitId)}?view=grid`;
}

/**
 * A community team's operational page. See `patientHref` — same two reasons.
 *
 * ⚠️ **THE ID IS A SLUG, NOT A TEAM NAME.** `communityTeamSlug` has already removed everything that
 * does not belong in a path segment, so the encoded form is normally identical to the input; a
 * caller passing a raw team NAME by mistake produces an id that resolves to nothing rather than a
 * broken URL, which is the honest failure `communityTeamById` is built to give.
 */
export function teamHref(teamId: string): string {
  return `/bedchart/community/${encodeURIComponent(teamId)}`;
}

/**
 * The same route, for the many callers that hold the team rather than its id.
 *
 * ⚠️ **A DELEGATE, NEVER A SECOND BUILDER — the distinction is the whole point of this module.** It
 * writes no path of its own, so there is exactly one literal for this route in the repository and it
 * is in `teamHref` above. This name is kept because six call sites and two test files already use
 * it, and renaming them would be churn in files four lanes are about to own.
 *
 * ⚠️ **IT MOVED HERE FROM `community-screen.tsx` ON 2026-09-10**, which is a `"use client"` module —
 * so this builder used to be unusable from a Server Component, a limit that file's own comment
 * records. It is now a plain function in a plain module and that limit is gone.
 */
export function communityTeamHref(team: CommunityTeam): string {
  return teamHref(team.id);
}

/** One emergency department's screen. See `patientHref` — same two reasons. */
export function edHref(edId: string): string {
  return `/bedchart/ed/${encodeURIComponent(edId)}`;
}

/** One movement's record. See `patientHref` — same two reasons. */
export function movementHref(movementId: string): string {
  return `/bedchart/movements/${encodeURIComponent(encodeRecordAddress(movementId))}`;
}

/** One discharged stay, opened in the discharges board detail. The id is a synthetic admission id. */
export function dischargeHref(admissionId: string): string {
  return `/bedchart/discharges?admissionId=${encodeURIComponent(encodeRecordAddress(admissionId))}`;
}

/** Fixed shell destinations live beside the parameterised builders so chrome never retypes them. */
export function handoverHref(): string {
  return "/bedchart/handover";
}

export function patientSearchHref(): string {
  return "/bedchart/search";
}

export function settingsHref(): string {
  return "/bedchart/settings";
}

export function officerHref(): string {
  return "/bedchart/transport/officer";
}

export function onCallHref(): string {
  return "/bedchart/on-call";
}

/** The digest is a sibling GET document because it must not inherit the interactive Ward shell. */
export function digestHref(): string {
  return "/mockups/ward-flow-digest";
}

/** The demonstration sign-in is a sibling page because it intentionally has no Ward shell. */
export function signInHref(): string {
  return "/bedchart-sign-in";
}

/**
 * The statistics detail route for one ward. Moved here from `statistics/statistics-sections.ts` on
 * 2026-09-10 — lane D is about to own that file, and a builder every lane needs cannot live inside
 * one lane's file without every other lane having to edit it.
 *
 * See `patientHref` for why the whole path is written out and why the id is encoded. The literal is
 * pinned against this function in `tests/ward-statistics-sections.test.ts`, which reads this file's
 * source text, so tidying the path back into a shared constant goes red there rather than silently
 * unreaching the page.
 */
export function wardStatisticsHref(unitId: string): string {
  return `/bedchart/statistics/ward/${encodeURIComponent(unitId)}`;
}

/** The statistics detail route for one emergency department. See `wardStatisticsHref` — same reasons. */
export function edStatisticsHref(edId: string): string {
  return `/bedchart/statistics/ed/${encodeURIComponent(edId)}`;
}

/**
 * The statistics detail route for one health service. See `wardStatisticsHref` — same reasons.
 *
 * ⚠️ **THE ARGUMENT IS A SERVICE NAME, AND EVERY REAL ONE NEEDS ESCAPING.** All five
 * `HEALTH_SERVICES` members contain a literal space ("North Metro"), so the encoded segment always
 * carries a `%20`. That percent sign falls outside `tests/ward-nav.test.ts`'s own concrete-segment
 * character class, so even a hand-written literal href for one service could never register as a
 * "concrete" instance there — a limit of that scan, recorded on the route's own orphan entry rather
 * than worked around by inventing a URL-safe slug, which would be a second name for the same five
 * services.
 *
 * 🔴 **THIS IS THE DIFFERENCE FROM `communityStatisticsHref` BELOW: A NAME, NOT A SLUG.** Passing a
 * slug here, or a name there, produces an href that looks right and resolves to nothing.
 */
export function serviceStatisticsHref(serviceId: string): string {
  return `/bedchart/statistics/service/${encodeURIComponent(serviceId)}`;
}

/**
 * The statistics detail route for one community team. See `wardStatisticsHref` — same reasons.
 *
 * ⚠️ **THE ID HERE IS A SLUG, NOT A NAME, AND THAT IS THE DIFFERENCE FROM `serviceStatisticsHref`.**
 * `communityTeamSlug` has already removed everything that does not belong in a path segment.
 * `encodeURIComponent` stays anyway: it is what makes the route's own `decodeURIComponent`
 * symmetric, and a caller passing a raw team NAME by mistake produces an id that resolves to nothing
 * rather than a broken URL. With sixty-odd community teams derived from the catchment source, a
 * builder that quietly accepted a name would produce that many hrefs that look right and resolve
 * wrong.
 */
export function communityStatisticsHref(teamId: string): string {
  return `/bedchart/statistics/community/${encodeURIComponent(teamId)}`;
}

/*
 * 🔴 THE QUERY CARRIES MODEL VALUES. D-18, and the owner's ruling of 2026-09-11.
 *
 * This file used to declare its own union — `"ed" | "community" | "gp"` — a SECOND vocabulary for a
 * fact `ward-model.ts` already names. ⚠️ A union restated in a second place can drift from the first,
 * and it did: `gp` existed here and has never been a member of `REFERRAL_SOURCES`, so the menu
 * offered "From a GP or private practice", the link resolved, and the form could not have recorded
 * what it was even if it had read the parameter.
 *
 * The owner's answer, 2026-09-11, verbatim: **"NO. They come through ED or community."** There is no
 * GP referral source. So the type is no longer restated here — it is the model's own, quoted, and
 * anything this file can put in a link is something `Referral.source` can hold.
 */
export type RaiseReferralTarget = {
  readonly patientId?: string;
  /** Where the referral comes from. Optional: the bar's "New referral" menu names only where it goes. */
  readonly source?: ReferralSource;
  /** Where the referral goes — the slide-out's first choice, "Refer to" (Josh, 8 Oct 2026). */
  readonly refer?: "ward" | "community" | "ed";
  /** The emergency department the person is being referred FROM, when the source is `"ed"`. */
  readonly originEdId?: string;
  /** The community team the person is being referred FROM, when the source is `"community"`. */
  readonly teamId?: string;
  /** Wards already chosen where the referral starts (Home's placement shortlist), preselected. */
  readonly unitIds?: readonly string[];
};

/**
 * WHERE A REFERRAL IS RAISED FROM — the one thing in the app that builds the referral link.
 *
 * ⚠️ **THE QUERY IS BUILT HERE AND NOWHERE ELSE.** Three different surfaces raise a referral from
 * three different starting points (an emergency department, a community team, a GP), and each one
 * typing its own querystring is three chances to spell a parameter differently. `URLSearchParams`
 * escapes every value, so a team name or a department id containing a character that needs escaping
 * cannot break the link.
 *
 * ⚠️ **AN ABSENT FIELD IS OMITTED, NEVER SENT EMPTY.** A `patientId=` with nothing after it is a
 * parameter that was supplied and is blank; leaving it out says it was not supplied. The receiving
 * form has to be able to tell those apart, and this is the only place that distinction can be made.
 *
 * **WHO READS THEM (8 Oct 2026).** The full-page intake form is retired; the referral slide-out is
 * the one place a referral is written. `referrals/referral-sheet-link.ts` reads `patientId`,
 * `source`, `refer` and `originEdId` from this link, and the bar (`shell/ward-bar.tsx`) opens the
 * slide-out with them, in place, wherever the link is clicked. `teamId` is read only as a key into
 * the community team pages (`communityTeamById`), and the slide-out receives the team's NAME as the
 * referring team; an id that names no team is dropped, never stored as a name.
 */
export function raiseReferralHref(target: RaiseReferralTarget): string {
  const query = new URLSearchParams();
  if (target.patientId !== undefined) query.set("patientId", encodeRecordAddress(target.patientId));
  if (target.source !== undefined) query.set("source", target.source);
  if (target.refer !== undefined) query.set("refer", target.refer);
  if (target.originEdId !== undefined) query.set("originEdId", target.originEdId);
  if (target.teamId !== undefined) query.set("teamId", target.teamId);
  if (target.unitIds !== undefined && target.unitIds.length > 0) query.set("units", target.unitIds.join(","));
  return `/bedchart/referrals/new?${query.toString()}`;
}
