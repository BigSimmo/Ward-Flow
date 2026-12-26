import { SettingsScreen } from "../src/components/ward-management/settings/settings-screen";
import { StatisticsScreen } from "../src/components/ward-management/statistics/statistics-screen";
import { StatisticsOverviewScreen } from "../src/components/ward-management/statistics/statistics-overview-screen";
import { StatisticsCompareScreen } from "../src/components/ward-management/statistics/statistics-compare-screen";
import { StatisticsWardScreen } from "../src/components/ward-management/statistics/statistics-ward-screen";
import { StatisticsEdScreen } from "../src/components/ward-management/statistics/statistics-ed-screen";
import { StatisticsCommunityScreen } from "@/components/ward-management/statistics/statistics-community-screen";
import { StatisticsServiceScreen } from "../src/components/ward-management/statistics/statistics-service-screen";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { isRedesignMockup } from "./helpers/redesign-design-copies";
import { createElement, Fragment, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { COMMUNITY_TEAM_PAGES } from "../src/components/ward-management/community/community-derivations";
import { CommunityScreen } from "../src/components/ward-management/community/community-screen";
import { CommunityIndex } from "../src/components/ward-management/community/community-index";
import { stripSourceComments } from "./helpers/strip-source-comments";

/**
 * Task 7 (D8). Same "SSR-string component test" pattern tests/ward-landmarks.test.ts uses (see
 * that file's own header comment for the full reasoning): this file is `.test.ts`, so it
 * collects under vitest.config.mts's "node" project rather than jsdom, and `renderToStaticMarkup`
 * renders each route's real component tree to a string without needing `document`. The two
 * mocks below are the same ones that file needs for the same reasons: `ClinicalRail` renders
 * `next/link` anchors, and `ContextualBackLink` (mounted by `WardPatientWorkspace`) calls
 * `next/navigation`'s `useRouter` synchronously during render — and, since this file also renders
 * `AddPatientForm`, `useSearchParams` for the same reason. This is the
 * `node` project with no `window` at all, so the mock returns an always-empty `URLSearchParams`
 * rather than reading a real querystring nothing here has.
 */
vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string; [key: string]: unknown }) =>
    createElement("a", { href, ...rest }, children),
}));

const router = vi.hoisted(() => ({
  back: vi.fn(),
  replace: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  // The Ward Flow sidebar derives its role from the route (ward-nav-role-order.ts), so every
  // suite that renders a rail needs a pathname. A whole-module mock without one makes
  // `usePathname` undefined, which throws at render rather than returning a wrong answer.
  usePathname: () => "/bedchart",
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams(),
}));

import { NextRailBody as WardRail } from "@/components/ward-management/shell-next/next-rail-body";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { CoordinatorScreen } from "@/components/ward-management/coordinator/coordinator-screen";
import { WardModeWorkspace } from "@/components/ward-management/ward-management-modes";
import { EdScreen } from "@/components/ward-management/ed/ed-screen";
import { DischargeBoard } from "@/components/ward-management/discharges/discharge-board";
import { OnCallScreen } from "@/components/ward-management/on-call/on-call-screen";
import { SeclusionScreen } from "@/components/ward-management/restrictive-practice/seclusion-screen";
import { LeaveScreen } from "@/components/ward-management/leave/leave-screen";
import { BedMeetingAgendaScreen } from "@/components/ward-management/bed-meeting/bed-meeting-agenda-screen";
import { BedMeetingTvScreen } from "@/components/ward-management/bed-meeting/bed-meeting-tv";
import { HandoverPage } from "@/components/ward-management/handover/handover-page";
import { HubScreen } from "@/components/ward-management/hub/hub-screen";
import { PatientSearchPage } from "@/components/ward-management/search/patient-search";
import { MovementsScreen } from "@/components/ward-management/movements/movements-screen";
import { OfficerScreen } from "@/components/ward-management/officer/officer-screen";
import { OutOfAreaBoard } from "@/components/ward-management/out-of-area/out-of-area-board";
import { ReferralBoard } from "@/components/ward-management/referrals/referral-board";
import { AddPatientForm } from "@/components/ward-management/patients/add-patient";
import { WardBoard } from "@/components/ward-management/board/ward-board";
import { WardScreen } from "@/components/ward-management/ward/ward-screen";
import { WardPatientWorkspace } from "@/components/ward-management/ward-management-console";
import { WardIndex } from "@/components/ward-management/wards/ward-index";
import { wardServiceOrder } from "@/components/ward-management/ward-derivations";
import { HEALTH_SERVICES } from "@/components/ward-management/ward-model";
import type { Unit } from "@/components/ward-management/ward-model";
import { allEmergencyDepartments, allUnits, NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { wardMovements } from "@/components/ward-management/ward-movements";
import { wardPatients } from "@/components/ward-management/ward-patients-seed";
import { PatientNowScreen } from "@/components/ward-management/patients/patient-now-screen";
import { TriageScreen, TriageStartScreen } from "@/components/ward-management/triage/triage-risk-form";
import { DelaysScreen } from "@/components/ward-management/delays/delays-screen";
import { CapacityScreen } from "@/components/ward-management/capacity/capacity-screen";
import { LegalFormsScreen } from "@/components/ward-management/legal-forms/legal-forms-screen";
import { AlertsScreen } from "@/components/ward-management/alerts/alerts-screen";
import { DowntimePackScreen } from "@/components/ward-management/reports/downtime-pack-screen";
import { TodaysReviewScreen } from "@/components/ward-management/review/todays-review-screen";
import { AboutDemoScreen } from "@/components/ward-management/about/about-demo-screen";
import { PrivacyTrackerScreen } from "@/components/ward-management/privacy/privacy-tracker-screen";
import { PatientChronologyScreen } from "@/components/ward-management/reports/patient-chronology-screen";
import { WeeklyReportScreen } from "@/components/ward-management/reports/weekly-report-screen";
import { StatisticsServicesIndexScreen } from "@/components/ward-management/statistics/statistics-services-index";
import { StatisticsWardsIndexScreen } from "@/components/ward-management/statistics/statistics-wards-index";
import { StatisticsEdsIndexScreen } from "@/components/ward-management/statistics/statistics-eds-index";
import { StatisticsTeamsIndexScreen } from "@/components/ward-management/statistics/statistics-teams-index";

import {
  WARD_DEVELOPER_HUB_HREF,
  WARD_HOME_HREF,
  WARD_NAV,
  WARD_MODES,
  WARD_MODES_NOT_LISTED,
  WARD_NAV_INTENTIONALLY_UNLISTED,
  WARD_NEW_REFERRAL_MENU,
  WARD_PRIMARY_ACTIONS,
  WARD_REFERRAL_INTAKE_HREF,
  WARD_VIEWS,
  resolveWardPrimaryAction,
} from "../src/components/ward-management/ward-nav";
import { WARD_NAV_ICONS } from "../src/components/ward-management/ward-nav-icons";
import { raiseReferralHref } from "../src/components/ward-management/shell/ward-facade";

const REPO_ROOT = path.resolve(__dirname, "..");
const WARD_FLOW_ROOT = path.join(REPO_ROOT, "src", "app", "bedchart");
const ROUTE_PREFIX = "/bedchart";

type WardFlowRoute = { route: string; dynamic: boolean };

/**
 * Recursively collects every `page.tsx` under the Ward Flow route tree and converts its file path
 * into the route it serves. Enumerated straight from the filesystem, **never** a hand-written
 * list — a hand-written list of routes is exactly the shape of the D8 defect this file exists to
 * prevent from recurring: a route that nobody remembered to add to the list stays invisible to
 * both sides of the check.
 */
function collectWardFlowRoutes(dir: string, segments: string[] = []): WardFlowRoute[] {
  const routes: WardFlowRoute[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      routes.push(...collectWardFlowRoutes(path.join(dir, entry.name), [...segments, entry.name]));
    } else if (entry.name === "page.tsx") {
      const dynamic = segments.some((segment) => segment.startsWith("[") && segment.endsWith("]"));
      const route = segments.length === 0 ? ROUTE_PREFIX : `${ROUTE_PREFIX}/${segments.join("/")}`;
      routes.push({ route, dynamic });
    }
  }
  return routes;
}

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Converts a dynamic route like `/bedchart/ward/[unitId]` into a matcher for any one
 *  concrete instance, e.g. `/bedchart/ward/rph-adult-secure`. */
function routeToPattern(route: string): RegExp {
  const pattern = route
    .split("/")
    .map((segment) => (/^\[.+\]$/.test(segment) ? "[^/]+" : escapeRegex(segment)))
    .join("/");
  return new RegExp(`^${pattern}$`);
}

const wardFlowRoutes = collectWardFlowRoutes(WARD_FLOW_ROOT);
const staticRoutes = wardFlowRoutes.filter((entry) => !entry.dynamic).map((entry) => entry.route);
const dynamicRoutes = wardFlowRoutes.filter((entry) => entry.dynamic).map((entry) => entry.route);
const dynamicPatterns = wardFlowRoutes.filter((entry) => entry.dynamic).map((entry) => routeToPattern(entry.route));

describe("BedChart route enumeration (sanity check on the scan itself)", () => {
  it("finds every known page.tsx under src/app/bedchart, both static and dynamic", () => {
    // 22 page.tsx files measured on the merged tree: 18 static + 4 dynamic. Both branches added a
    // route independently and both moved this number to 21 for different routes — Phase 8 for the
    // out-of-area ledger, the ward board branch for board/[unitId] — so 22 is the merged truth and
    // neither side's copy held it. Resolved by hand at the fold, taking both nav entries; the count
    // moved only after both routes were confirmed reachable from the rail.
    // (ed/[edId], patients/[patientId] — since moved to movements/[movementId] — ward/[unitId],
    // board/[unitId]) — Task 6 added the discharges board,
    // Phase 6 Task 2 added the morning bed state page, Phase 7 Task 4 added the referral intake
    // form's route (referrals/new), Phase 7 Task 5 added the referral board's route (referrals),
    // Phase 8 Task 5 added the out-of-area ledger's route (out-of-area), and the ward board
    // branch added the board's route (board/[unitId]).
    // A silently broken scan (e.g. resolving the wrong directory) would collapse this to 0 or a
    // handful, and every assertion below would then vacuously pass — so this is checked before
    // trusting any of them.
    // 23, not 22: Phase 8 added `/wards` (`WardIndex`), the ward index — one page listing every
    // ward in the network, grouped by health service, each linking to its own ward screen. It is
    // the answer to the `Owner decision pending on where a full ward index belongs` line that
    // WARD_DYNAMIC_ROUTE_ORPHANS carried for `ward/[unitId]`.
    // 24, not 23: 2026-08-30 added `/people/[patientId]` (`PersonScreen`) — a PERSON's own screen,
    // distinct from `/patients/[patientId]`, which despite its name looked a MOVEMENT up by id.
    // 25 stays 25: `/patients/[patientId]` has since moved to `/movements/[movementId]`, nested
    // under the existing `/movements` mode page — one dynamic route swapped for another, same count.
    // 31, not 30: 2026-09-01 added `/community` (`CommunityIndex`), the community team index — one
    // page listing every team a referral can name, each linking to its own team page. It is the
    // front door `community/[teamId]` shipped without, and it was registered in ward-nav.ts in the
    // same change that moved this number, because an index nothing links to makes nothing more
    // reachable than it already was.
    // 33, not 32: MERGE 01 (owner-approved 2026-09-05) added `/delays` (`DelaysScreen`), which
    // folds the priority queue, the exceptions inbox and the escalation board into one screen.
    // `/queue`, `/exceptions` and `/escalation` all stay on disk as redirect stubs to `/delays`
    // rather than being deleted, so this is one route ADDED, none removed: 32 + 1 = 33.
    // STAYS 33: MERGE 02 (owner-approved 2026-09-05) folds `/capacity` and `/morning` into one
    // screen, but adds no route (`/capacity` already existed) and deletes none (`/morning` becomes
    // a redirect stub rather than being removed from disk) — no change to this figure. What DOES
    // move is the renderable/redirect split the RENDERABLE_ROUTES coverage test below records.
    /*
     * 🔴 **35, AND NEITHER SIDE OF THIS CONFLICT SAID 35.** Both branches said 34, both counted the
     * disk correctly before their own change, and both were right alone — Ward Builder Two added
     * `/statistics/service/[serviceId]`, Ward Builder One added `/hub`, in the same window on
     * separate branches. **Taking either side would have been wrong, and bumping the previous
     * literal by one would have been wrong for whichever route was not the one you were thinking
     * about.** Counted on disk at the moment of the merge with both routes present:
     * `find src/app/bedchart -name page.tsx | wc -l` = 35. Renderable 29 + redirect-only 6.
     *
     * ⚠️ **This exact collision was written down in the assignment register hours before it
     * happened**, precisely because the obvious repair is the wrong one and the person resolving it
     * would not be the person who created it. It is recorded here too, in the file it actually
     * lands in, because a warning that lives only in a coordination document reaches whoever reads
     * that document rather than whoever hits the conflict.
     *
     * **Both sides' own reasoning is preserved below, because both are true and both routes exist.**
     */
    // 34, not 33: Task 4 (2026-09-06) added `/bedchart/statistics/service/[serviceId]`
    // (`StatisticsServiceScreen`), the health-service detail route — the fourth statistics section,
    // one dynamic route serving all five `HEALTH_SERVICES`. Counted by hand on disk immediately
    // before this change (`find src/app/bedchart -name page.tsx | wc -l` = 33) rather than
    // by incrementing the previous literal, per this file's own standing rule that a bumped literal
    // is the repair that is wrong for whichever other branch is adding a route at the same time.
    // 34, not 33, as of 2026-09-06: `/hub` (`HubScreen`) — the master search hub, built from the
    // owner-approved mockup. One route ADDED, none removed or redirected: 33 + 1 = 34.
    // 36, not 35, as of 2026-09-08: `/bedchart/statistics/community/[teamId]`
    // (`StatisticsCommunityScreen`), the fifth statistics section — the hub indexed four kinds of
    // place while the network has five. COUNTED ON DISK at the moment of the change
    // (`find src/app/bedchart -name page.tsx | wc -l` = 36), not incremented, per the
    // paragraph above: a bumped literal is the repair that is wrong for whichever other branch is
    // adding a route at the same time. Renderable 30 + redirect-only 6.
    /*
     * 🔴 **40, AND THIS IS THE THIRD TIME THIS EXACT COLLISION HAS HAPPENED IN THIS FILE. THE
     * PARAGRAPH ABOVE PREDICTED IT, THE LAST RESOLUTION RECORDED IT HAPPENING AGAIN, AND IT STILL
     * HAPPENED.** One side said 39 (`/alerts`), the other said 38 (`/settings`), each counted its own
     * disk correctly, and **nobody wrote 40**.
     *
     * ⚠️ **A WARNING THAT HAS NOW FAILED THREE TIMES IS NOT A CONTROL.** Reading it does not stop
     * it; only re-deriving does. **Count on disk at the moment of the merge — never pick a side, never
     * increment.** Incrementing is right only if exactly two lanes collided, and nothing in a diff says
     * how many did. Counted here with everything present:
     * `find src/app/bedchart -name page.tsx | wc -l` = 40, renderable 34 + redirect-only 6.
     *
     * 🔴 **AND THIS TIME THE TWO SIDES DISAGREED, WHICH IS NOT THE SAFER CASE.** The earlier
     * collisions were dangerous because both hunks said the SAME number, so they did not look like a
     * disagreement at all. Here one said 38 and the other 39 — and a conflict that LOOKS like a
     * disagreement feels like it has been read. **"Take the larger" and "take the newer" both give 39,
     * and 39 is wrong.** Neither reflex counts anything. Contributed by the lane that resolved the
     * same merge independently an hour later and arrived at 40 by the only method that works.
     *
     * ⚠️ **AND THE POPULATION IS WRITTEN HERE BECAUSE THE WALK COMMAND DOES NOT SAY WHAT IT COUNTS.**
     * It counts the ward-flow SUBTREE. 🔴 **`/bedchart-sign-in` is a SIBLING directory, not a
     * child, so it is OUTSIDE this figure** — measured, not assumed: the walk returns zero paths
     * containing `sign-in`, and that directory holds one more `page.tsx` of its own. **40 is right for
     * "routes under the ward-flow subtree" and wrong for "ward screens".**
     *
     * Both sides' reasoning is kept, because both routes exist and both reasons are still true:
     *
     * • `/alerts` — a `page.tsx` rendering a screen, registered in `WARD_NAV` with an icon, and
     *   covered by `tests/ward-alerts-screen.dom.test.tsx`. A route added without all three fails one
     *   of the three gates below rather than this count, which is why this number moving ALONE is the
     *   thing to distrust.
     * • `/settings` — a genuine new build. ⚠️ **It is deliberately NOT in `WARD_NAV`**, by the
     *   drawing's own instruction ("Settings has no rail item of its own … it opens from Tools on every
     *   screen"), so it is registered in `WARD_NAV_INTENTIONALLY_UNLISTED` with a reason saying plainly
     *   that the Tools link is another lane's file and is not built yet.
     */
    // Routes are unique and every discovered route belongs to one render class.
    expect(wardFlowRoutes.length).toBeGreaterThan(0);
    expect(new Set(wardFlowRoutes.map((entry) => entry.route)).size).toBe(wardFlowRoutes.length);
    expect(staticRoutes.length + dynamicRoutes.length).toBe(wardFlowRoutes.length);
    expect(staticRoutes).toContain(ROUTE_PREFIX);
    expect(staticRoutes).toContain(`${ROUTE_PREFIX}/handover`);
    expect(staticRoutes).toContain(`${ROUTE_PREFIX}/escalation`);
    expect(staticRoutes).toContain(`${ROUTE_PREFIX}/search`);
    expect(staticRoutes).toContain(`${ROUTE_PREFIX}/discharges`);
    // `/morning` was removed from this list by item 41 (owner-approved 2026-09-17), which retires
    // the route itself rather than merely folding its board into Capacity (MERGE 02). The count
    // above (41) still includes it until the deletion commit lands — see that commit for the drop
    // to 40 — because decrementing it here, before the route file is actually gone, would fail
    // this assertion against the real filesystem scan.
    expect(staticRoutes).toContain(`${ROUTE_PREFIX}/referrals/new`);
    expect(staticRoutes).toContain(`${ROUTE_PREFIX}/referrals`);
    expect(staticRoutes).toContain(`${ROUTE_PREFIX}/out-of-area`);
    expect(staticRoutes).toContain(`${ROUTE_PREFIX}/wards`);
    expect(staticRoutes).toContain(`${ROUTE_PREFIX}/community`);
    expect(staticRoutes).toContain(`${ROUTE_PREFIX}/transport/officer`);
    expect(dynamicPatterns.some((pattern) => pattern.test(`${ROUTE_PREFIX}/ward/rph-adult-secure`))).toBe(true);
    expect(dynamicPatterns.some((pattern) => pattern.test(`${ROUTE_PREFIX}/ed/peel-ed`))).toBe(true);
  });
});

/* ------------------------------------------------------------------------------------------ *
 * The DYNAMIC half of the D8 check.
 *
 * `staticRoutes` above is filtered to static routes, so until now a dynamic route was checked for
 * pattern SHAPE only — never for whether anything links it. The one orphan this programme found,
 * the board's ward-detail route, was dynamic, which is exactly why nothing caught it.
 *
 * **What these assertions prove, stated precisely, because the obvious version of this guard is
 * wrong.** A source scan can see that a route is REFERENCED. It cannot see that every instance
 * the route serves is REACHABLE, and the difference is not academic: a link built inside a
 * `.map()` may iterate the whole collection or a context-derived subset of three, and the two are
 * textually identical. `ward-role-switcher.tsx` builds `/bedchart/ward/${unit.id}` over
 * `wardCandidates`, which is EMPTY unless a movement is focused and is otherwise that movement's
 * accepted unit or its referred units — nought to three. So `ward/[unitId]` HAS a link builder
 * while twenty-two of its twenty-three wards have no route in at all. A guard reading that
 * builder as reachability would certify those twenty-two as fine, which is the same defect class
 * as the orphan it was written to catch. Nothing below claims reachability.
 *
 * The property that IS mechanical: how many of a route's instances are named by a CONCRETE href
 * somewhere in `src/` — an href a reader can follow with nothing selected and no state at all.
 * That number is computed by the scan, the number of instances is read from the live fixture, and
 * any shortfall must be recorded in `WARD_DYNAMIC_ROUTE_ORPHANS` with BOTH numbers written out in
 * full. A reason can be vague and still satisfy a check; a coverage figure cannot, because the
 * scan recomputes both halves of it and compares them to the words. Seed a twenty-fourth unit and
 * every entry that says "of 23" goes red until somebody re-counts.
 * ------------------------------------------------------------------------------------------ */

const SRC_ROOT = path.join(REPO_ROOT, "src");

/** Every `.ts`/`.tsx` file under `src/`, so a link may live anywhere — the developer hub that
 *  opens the sandbox is not under `src/components/ward-management/`. */
function collectSourceFiles(dir: string, acc: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) collectSourceFiles(full, acc);
    else if (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx")) acc.push(full);
  }
  return acc;
}

// The redesign mock-up copies and their viewer (D-89, D-91) are design-only, blocked in production and
// deleted page by page; their links are not app navigation, so they stay out of the D8 scan.
const sourceFiles = collectSourceFiles(SRC_ROOT).filter((file) => !isRedesignMockup(file));

/** The three characters a JSX/TS href can sit between. Built by concatenation rather than written
 *  into a template literal, because `${` inside one is an interpolation and a regex escape that
 *  survives review can still arrive as a different byte — this project has lost a whole guard to a
 *  literal `\b` becoming 0x08 four times. */
const HREF_QUOTE = "[\"'`]";
/** A real href may select a tab or anchor after the path. */
const HREF_QUERY = "(?:[?#][^\"'`\\s]*)?";
/** One concrete path segment: `rph-adult-secure`, `peel-ed`. Deliberately cannot start with `[`,
 *  which is what keeps a prose mention of `/bedchart/ward/[unitId]` out of the results. */
const CONCRETE_SEGMENT = "[A-Za-z0-9][A-Za-z0-9._-]*";
/** A template hole: `${unit.id}`. */
const BUILT_SEGMENT = "\\$\\{[^}]*\\}";

function dynamicRouteLinkPatterns(route: string) {
  const segments = route.split("/");
  const dynamicIndex = segments.findIndex((segment) => /^\[.+\]$/.test(segment));
  const prefix = segments.slice(0, dynamicIndex).map(escapeRegex).join("/");
  const suffix = segments
    .slice(dynamicIndex + 1)
    .map(escapeRegex)
    .join("/");
  const suffixPattern = suffix.length > 0 ? `/${suffix}` : "";
  return {
    concrete: new RegExp(
      HREF_QUOTE + prefix + "/(" + CONCRETE_SEGMENT + ")" + suffixPattern + HREF_QUERY + HREF_QUOTE,
      "g",
    ),
    built: new RegExp(HREF_QUOTE + prefix + "/" + BUILT_SEGMENT + suffixPattern + HREF_QUERY + HREF_QUOTE),
  };
}

type DynamicRouteScan = {
  /** Distinct concrete instances named by a literal href — `{"rph-adult-secure"}`. */
  concreteInstances: Set<string>;
  /** Repo-relative files holding at least one concrete href for this route. */
  concreteSites: string[];
  /** Repo-relative files that BUILD an href for this route. What they iterate is not visible. */
  builtSites: string[];
};

/** A route's own `page.tsx` directory cannot vouch for the route — a route referencing itself is
 *  not a way in. Sibling Ward Flow pages still count; they are real links. */
function ownRouteDir(route: string) {
  return path.join(WARD_FLOW_ROOT, ...route.slice(ROUTE_PREFIX.length).split("/").filter(Boolean));
}

function scanDynamicRoute(route: string): DynamicRouteScan {
  const { concrete, built } = dynamicRouteLinkPatterns(route);
  const ownDir = ownRouteDir(route) + path.sep;
  /**
   * The unescaped prefix, used to ask whether a matched segment is really a SIBLING STATIC ROUTE
   * rather than an instance of this dynamic one.
   *
   * ⚠️ ADDED 2026-09-02, and a real route exposed it. `/bedchart/people/new` is a static
   * page — the screen for adding a person who is not in the system yet — but to a source scan the
   * segment `new` is indistinguishable from a patient id, so the href counted as one patient
   * "reachable without state". Nobody is reachable through it: it serves no instance at all.
   *
   * The fix is here rather than in the recorded figure deliberately. Updating the entry to say
   * "1 of 8" would have made the guard green while recording something FALSE — that a patient can
   * be reached without state, when what exists is a sibling route being miscounted. **A number
   * changed to match a miscount ratifies the miscount.**
   *
   * ⚠️ OBSERVED, NOT ASSUMED, and the distinction is the reason this paragraph is long. The skip
   * rests on a static segment resolving ahead of a dynamic sibling — and that rule is NOT stated
   * anywhere in this repo's own Next 16.3.0 docs for the App Router. The only precedence sentence
   * in the whole local docs tree is about PAGES-router API routes
   * (`02-pages/.../07-api-routes.md:413`); `dynamic-routes.md` defines a static segment as "a
   * literal value matched exactly" and never says what happens when both siblings match. Control:
   * 93 files under `01-app` mention "segment", so the search reaches the App Router docs and the
   * absence is real. This repository's standing rule is that Next 16 differs from training data,
   * so "I know how Next works" is exactly the reasoning it forbids.
   *
   * So it was MEASURED instead: on 2026-09-02, `/bedchart/people/new` was loaded in a
   * browser against the running dev server and rendered the ADD-A-PATIENT FORM — page title
   * "Add a patient — Ward Flow" — not a patient page with `new` read as an id. The static route
   * wins here, so a concatenated path that is a real static route on disk genuinely cannot reach
   * the dynamic route, and the skip is exact rather than heuristic.
   *
   * ⚠️ RE-RUN THAT PAGE LOAD IF THIS EVER LOOKS WRONG, and do not accept this guard being green as
   * evidence: it is green BECAUSE the skip is in place, so if the assumption were false the guard
   * would be green precisely because it had stopped looking. A passing test and the truth point in
   * opposite directions here, and only the browser separates them.
   */
  const plainBase = route
    .split("/")
    .filter((segment) => !/^\[.+\]$/.test(segment))
    .join("/");
  const scan: DynamicRouteScan = { concreteInstances: new Set(), concreteSites: [], builtSites: [] };
  for (const file of sourceFiles) {
    if (file.startsWith(ownDir)) continue;
    // Comments are stripped before this scan: a mutation proved on 2026-09-04 that renaming the
    // board route's one real seeded href away in ward-nav.ts, and leaving a `//` comment
    // containing the same quoted string, restored every downstream D8 assertion to green —
    // including "Ward Flow route/render-map coverage" and the exampleOnly pin — with no real
    // link anywhere. This is the primary orphan-route mechanism for every Ward Flow dynamic
    // route (WARD_DYNAMIC_ROUTE_INSTANCES / WARD_DYNAMIC_ROUTE_ORPHANS both read from this scan),
    // so leaving it unstripped defeated the whole D8 dynamic-route safety net with a comment.
    const text = stripSourceComments(readFileSync(file, "utf8"));
    const relative = path.relative(REPO_ROOT, file).split(path.sep).join("/");
    concrete.lastIndex = 0;
    let found = false;
    for (let match = concrete.exec(text); match !== null; match = concrete.exec(text)) {
      if (staticRoutes.includes(`${plainBase}/${match[1]}`)) continue;
      scan.concreteInstances.add(match[1]);
      found = true;
    }
    if (found) scan.concreteSites.push(relative);
    if (built.test(text)) scan.builtSites.push(relative);
  }
  return scan;
}

const dynamicRouteScans = new Map(dynamicRoutes.map((route) => [route, scanDynamicRoute(route)]));

/**
 * How many instances each dynamic route can serve, read from the live fixture rather than written
 * down — so the coverage figures below cannot quietly go stale the way this branch's "22 units"
 * comments did when Phase 7 seeded the twenty-third.
 */
const WARD_DYNAMIC_ROUTE_INSTANCES: ReadonlyMap<string, () => number> = new Map([
  ["/bedchart/ward/[unitId]", () => allUnits().length],
  ["/bedchart/ward/[unitId]/answer", () => allUnits().length],
  ["/bedchart/board/[unitId]", () => allUnits().length],
  ["/bedchart/ed/[edId]", () => allEmergencyDepartments().length],
  ["/bedchart/movements/[movementId]", () => wardMovements.length],
  ["/bedchart/people/[patientId]", () => wardPatients.length],
  // Triage and risk (7 Nov 2026): one triage form per person, so the same population as the record.
  ["/bedchart/people/[patientId]/triage", () => wardPatients.length],
  ["/bedchart/community/[teamId]", () => COMMUNITY_TEAM_PAGES.length],
  ["/bedchart/statistics/ward/[unitId]", () => allUnits().length],
  ["/bedchart/statistics/ed/[edId]", () => allEmergencyDepartments().length],
  ["/bedchart/statistics/service/[serviceId]", () => HEALTH_SERVICES.length],
  // The statistics view of a team, distinct from the operational `/community/[teamId]` above. Same
  // instance count, and deliberately the same source for it — two entries computing one population
  // by two routes is how the two figures come to disagree.
  ["/bedchart/statistics/community/[teamId]", () => COMMUNITY_TEAM_PAGES.length],
]);

/**
 * Dynamic routes that do NOT name every instance they serve, each recording the coverage as a
 * figure the scan recomputes: the entry must contain the exact words "<linked> of <instances>
 * instances reachable without state". Both numbers are computed, so neither can drift, and an
 * entry cannot be satisfied by prose alone.
 *
 * "Without state" is the whole qualification. Three of the four routes are also reachable through
 * a context-derived builder — but only after a coordinator has selected something, and only for
 * whatever that selection implies. That is described in each entry and is deliberately NOT
 * counted, because nothing here can see how many instances such a builder actually covers.
 */
/**
 * The ward count the record below quotes for what the INDEX covers, computed from the same source
 * the scan's own figure is computed from — `WARD_DYNAMIC_ROUTE_INSTANCES` maps the ward route to
 * `() => allUnits().length`.
 *
 * An expression rather than a literal, and that is the whole reason it exists. The leading
 * "1 of N instances reachable without state" in that entry is recomputed by `coverageSentence` and
 * pinned by the coverage test, so a twenty-fourth ward turns it red — but a second figure beside a
 * pinned one, written as a literal, is how a record goes half-stale: whoever clears that red edits
 * the number the test names and leaves the other standing as a false claim. Two figures where one
 * is checked and one is decorative is not a record.
 */
const WARD_INDEX_COVERED_UNITS = allUnits().length;

const WARD_DYNAMIC_ROUTE_ORPHANS: ReadonlyMap<string, string> = new Map([
  [
    "/bedchart/ward/[unitId]",
    // REWRITTEN when /wards landed, and the number in it did NOT move — read this before
    // changing it. The scan measures CONCRETE hrefs: literal quoted paths. The ward index builds
    // its hrefs (`/bedchart/ward/${unit.id}`) inside a map, so the scan classifies it as
    // a BUILT site and counts nought new instances from it. That is this scan working exactly as
    // its own header demands — it says, in full, that a link built inside a `.map()` may iterate
    // the whole collection or a context-derived subset of three and the two are textually
    // identical, so reading a builder as reachability would be the same defect class as the
    // orphan the guard was written to catch. Teaching it to count this one would be loosening it.
    //
    // So the shortfall this figure records is now a limit on what a SOURCE SCAN can establish,
    // not a gap in the navigation. What the index actually covers is established by rendering it
    // and reading the links back out of the markup — the `Ward index` describe block below, which
    // pins the linked set against `allUnits()` exactly and fails on a single missing ward.
    "1 of 22 instances reachable without state — ward-nav.ts's one seeded example (rph-adult-secure), " +
      "carried as exampleOnly, is still the only CONCRETE ward href in the source, and this scan counts " +
      "concrete hrefs only. The navigation itself no longer orphans anything: /bedchart/wards " +
      "(WardIndex) lists every ward in the network, grouped by health service, and links each one — " +
      `${WARD_INDEX_COVERED_UNITS} of ${WARD_INDEX_COVERED_UNITS}, established by rendering that page and ` +
      "counting its links rather than by this scan, in " +
      "the 'Ward index' describe block in this file. The Switch workstation drawer behind Change view " +
      "also links every ward, through the facade's unitHref inside a map, so this scan counts nought from it.",
  ],
  [
    "/bedchart/community/[teamId]",
    // REWRITTEN when /community landed, and the number in it did NOT move — read this before
    // changing it. It now records a limit of the SCAN rather than a gap in the navigation, exactly
    // like the ward entry above and the two statistics entries below. The community team index
    // (community-index.tsx) links every derived team, one row each, but builds its hrefs inside a
    // `.map()` via communityTeamHref — so this scan classifies it as a BUILT site and counts nought
    // concrete instances from it. That is the scan working as its own header demands: reading a
    // builder as reachability is the defect class this guard exists to catch, and teaching it to
    // count this one would be loosening it. What the index actually covers is established by
    // rendering it and reading the links back out of the markup — tests/ward-community-index.dom.test.tsx
    // pins the linked set against COMMUNITY_TEAM_PAGES exactly and goes red on a single missing team.
    // The entry stays because the figure stays; deleting it would delete the record of why 0 is 0.
    //
    // ⚠️ 65 → 64 ON 2026-09-06, and the DENOMINATOR is the only part that moved. `Midalnd` was
    // `Midland` with two letters transposed, routing Red Hill and Sawyers Valley to a team that
    // does not exist; both catchment rows were corrected (authorised by Ward Lead), so one derived
    // team page ceased to exist and COMMUNITY_TEAM_PAGES went from 65 to 64. The leading 0 is
    // unchanged and unchanged for the same reason as before: the index builds its hrefs in a map.
    "0 of 64 instances reachable without state — and this is a limit of a source scan, not an orphan " +
      "in the navigation any more. /bedchart/community (CommunityIndex) is the front door: " +
      "it lists every team a referral can name, alphabetically, and links each one, and ward-nav.ts " +
      "carries it as the `community` entry so the index is itself reachable from the rail. Its hrefs " +
      "are built inside a map (communityTeamHref in community-screen.tsx), which this scan counts as " +
      "nought concrete instances by design, so the figure above cannot move however complete the index " +
      "is. The set it really links is pinned by rendering it, in tests/ward-community-index.dom.test.tsx, " +
      "against COMMUNITY_TEAM_PAGES.",
  ],
  [
    "/bedchart/board/[unitId]",
    "0 of 22 instances reachable without state — since the r10 build (26 Nov 2026) /bedchart/board/[unitId] is a " +
      "redirect backstop for old links, and the rail's Example bed board entry is gone. Every in-app bed-board " +
      "link goes through wardBoardHref, which now builds the ward route's Grid view, so no source href names " +
      "this route at all. The redirect itself is covered by its own test.",
  ],
  [
    "/bedchart/ward/[unitId]/answer",
    "0 of 22 instances reachable without state — the answer view is reached from a ward's own overview, " +
      "and its link is built from the selected unit. The source scan records the builder but cannot count " +
      "the instances produced through that dynamic path. Rendering proves the component mounts; the " +
      "overview link and browser journey provide separate reachability evidence.",
  ],
  [
    "/bedchart/ed/[edId]",
    "1 of 10 instances reachable without state — ward-nav.ts's one seeded example (peel-ed), which " +
      "the /ed redirect backstop now also opens (26 Sept 2026: it used to name fremantle-ed, which is " +
      "not a seeded ED, so it counted a department that does not exist). " +
      "The Switch workstation drawer behind Change view links every department through the facade's " +
      "edHref inside a map, which this scan counts as nought concrete instances by design. Was 7 until " +
      "2026-09-18, when King Edward Memorial and Perth Children's were added from the reference " +
      "register — two real public EDs with no psychiatric beds, so they widen the gap without " +
      "widening the navigation.",
  ],
  [
    "/bedchart/people/[patientId]",
    // Denominator moved 18 → 40 → 43 → 104 → 106 with the sample-data / seed growth (106: F-148's two
    // named planned admissions, D-191 item 13); the leading 0 is unchanged
    // and still means the same thing: a source scan finds no concrete `/people/<id>` href, because
    // the only route in builds links after a search query, never as a static list of everybody.
    "0 of 106 instances reachable without state — a person is reached by searching for them, never " +
      "from a list of everybody. patient-search.tsx's people list is the only route in and it renders " +
      "nothing until a query is typed, which is the owner's flow rather than a gap: search for a " +
      "patient, and if nobody comes up, add them. Until 2026-08-30 those rows were inert <li>s, so the " +
      "figure was 0 of 12 for a different and worse reason — there was nowhere for them to point.",
  ],
  [
    "/bedchart/people/[patientId]/triage",
    // Triage and risk (7 Nov 2026): the same people as the record, reached the same way.
    "0 of 106 instances reachable without state — a person's triage is reached from their record's " +
      "Triage action or by choosing them on Start a triage, whose search lists nobody until a query is " +
      "typed, so no concrete href names a person. The same owner's flow as the patient record above.",
  ],
  [
    "/bedchart/statistics/ward/[unitId]",
    "0 of 22 instances reachable without state — and unlike every other entry here, this one records " +
      "a limit of the SCAN rather than a gap in the navigation. The comparisons page " +
      "(statistics-compare-screen.tsx) links every ward in the network, one row each, built inside a " +
      "map — so the scan classifies it as a BUILT site and counts nought concrete instances from it, " +
      "exactly as it does for the ward index. What the page actually covers is established by " +
      "rendering it and reading the hrefs back out: tests/ward-statistics-sections.dom.test.tsx pins " +
      "the linked set against allUnits() exactly and goes red on a single missing ward.",
  ],
  [
    "/bedchart/statistics/ed/[edId]",
    "0 of 10 instances reachable without state — the same scan limit as the ward detail route above, " +
      "and established the same way. The comparisons page lists every emergency department and links " +
      "each one; tests/ward-statistics-sections.dom.test.tsx pins that set against " +
      "allEmergencyDepartments() exactly.",
  ],
  [
    "/bedchart/statistics/service/[serviceId]",
    // Task 4, 2026-09-06. A different flavour of scan limit from the two entries above: those two
    // register as BUILT sites because their chooser calls the href builder inside a `.map()` written
    // as a template literal at the CALL site. This route's own chooser (the statistics hub,
    // statistics-screen.tsx) calls `serviceStatisticsHref(service)` as a plain function call inside
    // a `.map()` — no template literal at that call site at all — so the hub itself registers as
    // NEITHER concrete nor built. What DOES register is `serviceStatisticsHref`'s own definition in
    // shell/ward-facade.ts, whose body is the template literal
    // `` `/bedchart/statistics/service/${encodeURIComponent(serviceId)}` `` — a real built
    // site by the same mechanism `wardStatisticsHref`'s and `edStatisticsHref`'s own definitions
    // already are for their routes.
    //
    // ⚠️ A concrete literal could not register here even if one were hand-written. `HealthService`
    // members contain a literal space ("North Metro"), so the encoded segment always carries a
    // `%20`, and `%` sits outside CONCRETE_SEGMENT's own character class above — a limit of this
    // scan specifically, not merely a consequence of how the chooser happens to be written.
    //
    // What the hub actually covers is established by rendering it and reading the links back out:
    // tests/ward-statistics-service-chooser.dom.test.tsx pins the linked set against
    // HEALTH_SERVICES exactly and fails on a single missing service.
    "0 of 6 instances reachable without state — and this is a limit of the SCAN rather than a gap in " +
      "the navigation, the same limit the two statistics entries above record. serviceStatisticsHref's " +
      "own definition in shell/ward-facade.ts is a real built site; the hub's own call site is a " +
      "plain function call and registers as neither concrete nor built. A concrete literal could not " +
      "register here regardless: HealthService members contain a space, so the encoded segment always " +
      "carries a %20, and % sits outside CONCRETE_SEGMENT's character class. What the hub actually " +
      "covers is established by rendering it and reading the links back out: " +
      "tests/ward-statistics-service-chooser.dom.test.tsx pins the linked set against HEALTH_SERVICES " +
      "exactly.",
  ],
  [
    "/bedchart/statistics/community/[teamId]",
    // 2026-09-08, the fifth statistics section. Same scan limit as the health-service entry above
    // and NOT the same reason, which is why this rationale is written out rather than pointed at
    // that one: the hub's chooser calls `communityStatisticsHref(team.id)` as a plain function call
    // inside a `.map()`, so the call site registers as neither concrete nor built, exactly as the
    // service chooser does.
    //
    // ⚠️ **BUT THE SECOND HALF OF THE SERVICE ENTRY'S REASONING DOES NOT APPLY HERE, AND COPYING IT
    // WOULD HAVE MADE THIS ENTRY STATE SOMETHING FALSE.** A health service name contains a space, so
    // its encoded segment always carries a `%20` and a concrete literal COULD NOT register for that
    // route whatever anybody wrote. A community team id is a slug — `communityTeamSlug` has already
    // reduced it to lower-case letters, digits and hyphens — so a concrete literal WOULD register
    // here perfectly well. None is written because there are 64 teams and hand-writing a literal per
    // team would be a second, silently-drifting copy of a list the referral form already owns.
    //
    // What the hub actually covers is established by rendering it and reading the links back out:
    // tests/ward-statistics-community-chooser.dom.test.tsx pins the linked set against
    // COMMUNITY_TEAM_PAGES exactly and fails on a single missing team.
    "0 of 64 instances reachable without state — a limit of the SCAN rather than a gap in the " +
      "navigation. communityStatisticsHref's own definition in shell/ward-facade.ts is a real built " +
      "site; the hub's own call site is a plain function call and registers as neither concrete nor " +
      "built. Unlike the health-service entry above, a concrete literal COULD register for this route " +
      "because a team id is a URL-safe slug; none is written because 64 hand-written literals would be " +
      "a second copy of the referral form's own list. What the hub covers is established by rendering " +
      "it and reading the links back out: tests/ward-statistics-community-chooser.dom.test.tsx pins " +
      "the linked set against COMMUNITY_TEAM_PAGES exactly.",
  ],
  [
    "/bedchart/movements/[movementId]",
    // Total movements 50 -> 61: the 2026-09-17 sample-data addition (WF-021..WF-031, eleven rows
    // giving WACHS and Private a movement at every stage plus one East Metro handover_ready).
    // 61 → 60: WF-024 removed (40-60 range), 17 Sept
    "0 of 60 instances reachable without state — nothing names a concrete movement anywhere. All four " +
      "builders (patient-search.tsx, live-tracker.tsx, ward-management-modes.tsx, " +
      "ward-management-network.tsx) work from a query or a selection, so which movements are reachable " +
      "depends entirely on what the coordinator has already done. Unlike the three above this is the " +
      "intended shape — a patient workspace is reached from a patient, never from a list of all 48 — but " +
      "it is recorded rather than exempted, because the figure is what makes the claim checkable.",
  ],
]);

function coverageSentence(route: string) {
  const scan = dynamicRouteScans.get(route);
  const instances = WARD_DYNAMIC_ROUTE_INSTANCES.get(route);
  return `${scan?.concreteInstances.size ?? 0} of ${instances ? instances() : 0} instances reachable without state`;
}

describe("BedChart dynamic routes — what links them, and what they leave orphaned (D8, dynamic half)", () => {
  /**
   * The floor, in the style of the route-enumeration canary above and for the same reason: three
   * of the four assertions below are "this list is empty", and an empty list is what a scan that
   * silently found nothing produces too.
   */
  it("scanned real routes and real source, and counts a prose mention as a link in neither direction", () => {
    // Written out in full rather than counted. A fifth dynamic route arriving here should cost
    // somebody a decision about how its instances are reached, not a number.
    expect([...dynamicRoutes].sort()).toEqual([
      "/bedchart/board/[unitId]",
      "/bedchart/community/[teamId]",
      "/bedchart/ed/[edId]",
      "/bedchart/movements/[movementId]",
      "/bedchart/people/[patientId]",
      "/bedchart/people/[patientId]/triage",
      "/bedchart/statistics/community/[teamId]",
      "/bedchart/statistics/ed/[edId]",
      "/bedchart/statistics/service/[serviceId]",
      "/bedchart/statistics/ward/[unitId]",
      "/bedchart/ward/[unitId]",
      "/bedchart/ward/[unitId]/answer",
    ]);

    // 436 .ts/.tsx files under src/ once PsychSift was removed (25 September 2026; 1306 before it).
    // Floored rather than pinned, because src/ grows
    // for reasons that have nothing to do with Ward Flow — but a walk that resolved the wrong root
    // or lost its extension filter returns 0 or a handful, and every per-route result below would
    // then read "nothing links this route" for reasons having nothing to do with the navigation.
    expect(sourceFiles.length).toBeGreaterThan(340);

    // Positive pins: the scan reads file CONTENT, and tells a concrete href from a built one.
    const board = dynamicRouteScans.get("/bedchart/board/[unitId]");
    // 26 Nov 2026 (r10, one bed record): the rail's "Example bed board" entry is gone and the route is a
    // redirect backstop to the ward's Grid view, so no concrete board href is left anywhere.
    expect(board?.concreteSites).toEqual([]);
    expect([...(board?.concreteInstances ?? [])]).toEqual([]);
    // TWO source-visible builders. The ward screen writes the template directly for its per-unit
    // "See every bed on this ward" link. The shared facade now owns the canonical literal-path and
    // encoding builder used by the board's Change ward disclosure. This textual scan sees the
    // helper definition, not the instances its indirect call site produces; the orphan record above
    // keeps that distinction explicit instead of inflating concrete reachability.
    //
    // Exact list, never `toContain` and never a count, for the reason stated three lines below for
    // the ward route: which builder is which is the entire subject of the coverage record, so a
    // second builder appearing here should cost somebody a decision rather than pass silently.
    //
    // It went red because the world improved — the board stopped being reachable only through one
    // seeded rail example. That is the failure mode a ratchet is supposed to have.
    // r10: wardBoardHref now builds the ward route, so nothing builds a board path any more.
    expect(board?.builtSites).toEqual([]);
    const ward = dynamicRouteScans.get("/bedchart/ward/[unitId]");
    // Three builders now, and the list stays exact rather than becoming a `toContain`: the ward
    // index (Phase 8) builds one href per unit over the whole network, the role switcher builds
    // nought to three over a selection, and the Delays screen once built one per LAPSED BED PULL.
    // Which is which is the entire subject of the coverage record above, so a fourth builder
    // appearing here should still cost somebody a decision.
    //
    // 🔴 **THE THIRD ENTRY IS THE DECISION THIS PIN ASKED FOR, TAKEN 2026-09-06 AND WRITTEN DOWN
    // RATHER THAN ABSORBED.** The exceptions inbox MERGE 01 folded into `DelaysScreen` offered
    // "reconfirm or release bed pull"; the screen that replaced it named the delay and stopped, so
    // a coordinator was told a bed reservation had expired and offered no next step — a bed held
    // for somebody who may never arrive. The row now links to the ward actually holding that bed,
    // which is where `RELEASE_PULL`'s control and the owner's four-reason picker already live.
    //
    // ⚠️ **IT IS A ROUTE, NOT A THIRD COPY OF THE CONTROL, AND THAT IS WHY IT SHOWS UP HERE RATHER
    // THAN AS A NEW DISPATCH SURFACE.** `RELEASE_PULL` has exactly two controls — the coordinator's
    // shortlist panel and the ward screen — and a third reason picker would be a third place for
    // `RELEASE_PULL_REASONS` to drift. What was missing was never the control; it was the way to it
    // from where the problem is reported. So the cost lands on this ledger, deliberately.
    //
    // ⚠️ **AND THIS PIN CAUGHT SOMETHING MY OWN TARGETED RUNS DID NOT.** I ran the delays, capacity,
    // landmarks and route-binding suites after that change and all were green; this file was not
    // among them, so the branch carried a red for three commits. A route ledger is invisible to
    // every screen test, because no screen test asks who ELSE links to a route.
    // FOUR as of 2026-09-06: the master search hub derives an href per ward, so `hub-derivations.ts`
    // is a fourth builder of this route. Added here rather than the pin being loosened to a count —
    // this file's own comment above says a route ledger is invisible to every screen test, and a
    // count would have absorbed this silently.
    //
    // FIVE AS OF 2026-09-10, AND THIS IS THE PIN DOING EXACTLY WHAT IT ASKS FOR. `shell/ward-facade.ts`
    // is the shared state facade the third-edition rebuild reads its routes through: sixteen screens
    // are being rebuilt in four lanes that never see each other's code, and `unitHref` is where they
    // are meant to get this route from rather than typing it. So the decision this pin demanded is
    // recorded rather than absorbed:
    //
    //   * the facade is the CANONICAL builder for this route from today;
    //   * the four sites above still build it themselves, and re-pointing each at `unitHref` is
    //     Phase 2 lane work in files this task does not own - so the count going 5 -> 2 -> 1 is the
    //     shape to expect, and a SIXTH hand-written builder is still a red worth having;
    //   * the list stays exact and does not become a `toContain` or a count. Which builder is which
    //     is the whole subject of the coverage record above, and this file's own comment says a route
    //     ledger is invisible to every screen test - a count would have absorbed the facade silently
    //     and then absorbed the next one too.
    //
    // EIGHT FROM 12 OCTOBER 2026 (site review): the Patient Now bed and receiving-ward values link
    // to the ward through `unitHref`.
    // SEVEN AS OF THE OCTOBER 2026 DELAYS BOARD: its release-the-bed link now takes `unitHref`
    // from the facade instead of typing the route, the re-pointing the note above expected.
    // SIX FROM 10 OCTOBER 2026: Change view (`ward-role-switcher.tsx`) no longer builds ward hrefs;
    // it opens the Switch workstation drawer, which takes `unitHref` from the facade.
    // The ward answer's own "Ward overview" back link went on 20 Oct 2026: the header Back
    // (`shell/ward-back.ts`) returns there, taking `unitHref` from the facade.
    expect([...(ward?.builtSites ?? [])].sort()).toEqual([
      // Capacity redesign (31 Oct 2026): the ward drawer's Open ward link and This shift's Confirm
      // link each build the ward href (the old side panel is gone). Wave 4 (D-191, ruling 8): the
      // phone Overview's Nearest ready beds card went, so its ward rows no longer build one; its
      // wards open the ward drawer, whose Open ward link reaches the page.
      "src/components/ward-management/capacity/capacity-ward-drawer.tsx",
      // C-02 (5 Dec 2026, D-375): All wards merged into Capacity, whose ward table links each ward's page.
      "src/components/ward-management/capacity/capacity-ward-table.tsx",
      "src/components/ward-management/discharges/discharge-board.tsx",
      "src/components/ward-management/hub/hub-derivations.ts",
      // r10 (26 Nov 2026): the bed board is the ward route's Grid view, so every `wardBoardHref` caller
      // below now builds the ward route; the ward-index card was split out of ward-index.tsx.
      "src/components/ward-management/movements/movement-drawer.tsx",
      "src/components/ward-management/movements/movements-stage-row.tsx",
      "src/components/ward-management/patients/patient-now-screen.tsx",
      // Accepted referrals open the ward's operational board tab to hold a bed.
      "src/components/ward-management/referrals/referral-board.tsx",
      // Census links select a numbered ward bed through a query.
      "src/components/ward-management/search/patient-census-view.tsx",
      "src/components/ward-management/shell/ward-facade.ts",
      // 26 Dec 2026: `unitHref` moved to a leaf file the facade passes on; the facade keeps `wardBoardHref`.
      "src/components/ward-management/shell/ward-hrefs.ts",
      "src/components/ward-management/ward/ward-home-tab.tsx",
      "src/components/ward-management/ward/ward-notification-center.tsx",
      "src/components/ward-management/wards/ward-index-card.tsx",
      "src/components/ward-management/wards/ward-index.tsx",
    ]);

    // NEGATIVE pin, and the reason this query is narrow enough to mean anything at all.
    // `ward-flow-events.ts` and `ward-flow-reducer.ts` both mention `/bedchart/ward/[unitId]`
    // in prose, wrapped in markdown backticks — so each sits between exactly the quote characters a
    // real href sits between, and only the leading `[` of the placeholder segment separates the two.
    // A pattern loose enough to admit them would report almost every route as linked while proving
    // nothing, and would read exactly like a passing result.
    const wardLinkSites = new Set([...(ward?.concreteSites ?? []), ...(ward?.builtSites ?? [])]);
    expect([...wardLinkSites]).not.toContain("src/components/ward-management/ward-flow-reducer.ts");
    expect([...wardLinkSites]).not.toContain("src/components/ward-management/ward-flow-events.ts");
  });

  /**
   * Direction 2 of the two-way check, for dynamic routes. Titled for what it proves: a route is
   * REFERENCED. It is the floor beneath the coverage assertion below — a route nothing mentions
   * anywhere is unreachable outright, which needs no argument about how many instances a builder
   * covers, and is the state the board's route shipped in.
   */
  it("every dynamic BedChart route is referenced by at least one link in src/ (referenced — NOT proven reachable)", () => {
    // r10 (26 Nov 2026): these two stay on disk only as backstops for old links and bookmarks. The board
    // redirects to the ward's Grid view; the ward answer view was folded into the ward page. Nothing
    // links them on purpose. A new route joins this list only by a recorded decision.
    const BACKSTOP_ROUTES: ReadonlySet<string> = new Set([
      "/bedchart/board/[unitId]",
      "/bedchart/ward/[unitId]/answer",
    ]);
    const unreferenced = dynamicRoutes.filter((route) => {
      if (BACKSTOP_ROUTES.has(route)) return false;
      const scan = dynamicRouteScans.get(route);
      return (scan?.concreteSites.length ?? 0) === 0 && (scan?.builtSites.length ?? 0) === 0;
    });
    // ⚠️ THE MESSAGE CARRIES THE DIAGNOSIS, because which SIBLING test also failed is not one.
    //
    // Both of the cases below produce an identical empty scan, and until now both produced an
    // identical sentence. A reader could tell them apart only by noticing whether the
    // "declares … the collection whose instances it serves" test had ALSO gone red - an inference
    // from a coincidence of coverage, available only to somebody who already knew to look for it,
    // and destroyed entirely by anybody who tidied up by adding a declaration for every route on
    // disk. A distinction nobody can read is not a distinction.
    //
    // ⚠️ AND THE LIMIT, because the inference is conventional rather than historical: a scan of the
    // current tree cannot know whether an href ever existed. What is actually known is whether the
    // route was DECLARED, and the convention is that a declaration is added when a route is wired.
    // Build a route, declare it, never link it, and it reports as registered-but-unlinked while
    // having never been linked at all. The message says declared, not linked, for that reason.
    const neverDeclared = unreferenced.filter((route) => !WARD_DYNAMIC_ROUTE_INSTANCES.has(route));
    const declaredButUnlinked = unreferenced.filter((route) => WARD_DYNAMIC_ROUTE_INSTANCES.has(route));
    expect(
      unreferenced,
      `Dynamic BedChart route(s) with no href anywhere under src/ — nothing can reach any instance of them.` +
        (declaredButUnlinked.length
          ? ` DECLARED BUT NOW UNLINKED — these carry a WARD_DYNAMIC_ROUTE_INSTANCES entry, so a route that was` +
            ` wired at some point has lost its href; look for a deleted or renamed link: ${declaredButUnlinked.join(", ")}.`
          : "") +
        (neverDeclared.length
          ? ` NEVER DECLARED — these have no WARD_DYNAMIC_ROUTE_INSTANCES entry either, so the route exists on disk` +
            ` and has not been wired in at all; this is a page nobody has linked yet, not a regression:` +
            ` ${neverDeclared.join(", ")}.`
          : ""),
    ).toEqual([]);
  });

  it("declares, for every dynamic BedChart route, the collection whose instances it serves", () => {
    const undeclared = dynamicRoutes.filter((route) => !WARD_DYNAMIC_ROUTE_INSTANCES.has(route));
    expect(
      undeclared,
      `Dynamic BedChart route(s) with no entry in WARD_DYNAMIC_ROUTE_INSTANCES, so no coverage figure can be computed for them: ${undeclared.join(", ")}`,
    ).toEqual([]);
    const stale = [...WARD_DYNAMIC_ROUTE_INSTANCES.keys()].filter((route) => !dynamicRoutes.includes(route));
    expect(stale, `WARD_DYNAMIC_ROUTE_INSTANCES entr(ies) for route(s) no longer on disk: ${stale.join(", ")}`).toEqual(
      [],
    );
  });

  /**
   * The assertion that goes red on a new orphan. It is satisfied EITHER by naming every instance
   * — which is the only thing a source scan can actually establish — OR by an entry stating the
   * shortfall as the two computed numbers. All four routes currently take the second branch, and
   * that is not a softening: it is the deficiency put on the record as a figure, which is what
   * anyone fixing it has to change.
   */
  it("every dynamic BedChart route names every instance it serves, or records exactly how many it orphans", () => {
    const unrecorded = dynamicRoutes
      .map((route) => {
        const linked = dynamicRouteScans.get(route)?.concreteInstances.size ?? 0;
        const instances = WARD_DYNAMIC_ROUTE_INSTANCES.get(route)?.() ?? 0;
        if (linked >= instances) return undefined;
        const recorded = WARD_DYNAMIC_ROUTE_ORPHANS.get(route);
        if (recorded === undefined) {
          return `${route}: ${coverageSentence(route)}, and WARD_DYNAMIC_ROUTE_ORPHANS has no entry for it`;
        }
        if (!recorded.includes(coverageSentence(route))) {
          return `${route}: the scan measures "${coverageSentence(route)}" but its WARD_DYNAMIC_ROUTE_ORPHANS entry does not say so`;
        }
        return undefined;
      })
      .filter((problem): problem is string => problem !== undefined);
    expect(unrecorded, `Dynamic BedChart route coverage problem(s):\n  ${unrecorded.join("\n  ")}`).toEqual([]);
  });

  it("WARD_DYNAMIC_ROUTE_ORPHANS has no entry for a route that is no longer dynamic, or no longer orphans anything", () => {
    for (const [route, reason] of WARD_DYNAMIC_ROUTE_ORPHANS) {
      expect(dynamicRoutes, `${route} is recorded as orphaning instances but is no longer a dynamic route`).toContain(
        route,
      );
      expect(reason.trim().length, `${route}'s recorded reason is empty`).toBeGreaterThan(0);
      const linked = dynamicRouteScans.get(route)?.concreteInstances.size ?? 0;
      const instances = WARD_DYNAMIC_ROUTE_INSTANCES.get(route)?.() ?? 0;
      expect(
        linked,
        `${route} now names all ${instances} of its instances — delete its WARD_DYNAMIC_ROUTE_ORPHANS entry rather than leaving a false record`,
      ).toBeLessThan(instances);
    }
  });
});

describe("BedChart navigation — single source (ward-nav.ts)", () => {
  // Every destination the rail, the panel and the drawer render, from the one file all three read.
  const navHrefs = new Set([...WARD_VIEWS, ...WARD_NAV].map((item) => item.href));

  // Direction 1: every WARD_NAV href must be a real route (static or one instance of a dynamic
  // route). This is the direction a purely "does every link work" check would already cover.
  it("every WARD_NAV href resolves to a real route under src/app/bedchart/", () => {
    const unresolved = WARD_NAV.filter(
      (item) => !staticRoutes.includes(item.href) && !dynamicPatterns.some((pattern) => pattern.test(item.href)),
    ).map((item) => item.href);
    expect(unresolved, `WARD_NAV href(s) with no matching route: ${unresolved.join(", ")}`).toEqual([]);
  });

  // Direction 2: every real STATIC route must appear in WARD_NAV or be recorded as intentionally
  // unlisted with a reason. This is the direction a one-way "is every link real" check cannot
  // see — and its absence is exactly how D8 shipped three boards with no rail entry.
  it("every static BedChart route appears in the navigation or is recorded as intentionally unlisted", () => {
    const missing = staticRoutes.filter((route) => !navHrefs.has(route) && !WARD_NAV_INTENTIONALLY_UNLISTED.has(route));
    expect(
      missing,
      `Static BedChart route(s) in neither the nav arrays nor WARD_NAV_INTENTIONALLY_UNLISTED: ${missing.join(", ")}`,
    ).toEqual([]);
  });

  // The eight views moved out of eight literal `<Link>` blocks and into `WARD_VIEWS` so the
  // labelled panel and drawer could render the same destinations the icon rail renders. Direction
  // 1 has to cover them too, or half the navigation would be unchecked.
  //
  // SEVEN, NOT EIGHT, as of MERGE 01 (owner-approved 2026-09-05): `queue` ("Priority queue") and
  // `exceptions` ("Exceptions") were two entries for the same waiting patients; both are now one
  // entry, `queue` relabelled "Delays" and pointed at `/bedchart/waiting`. See
  // ward-nav.ts's own comment on `WARD_VIEWS` for the full reasoning.
  // SIX, NOT SEVEN, as of MERGE 03 (owner-approved 2026-09-05): `movements` and `transport` were
  // two entries asking "where is everyone right now" two different ways; both are now one entry,
  // `movements`, rendering `MovementsScreen`. See ward-nav.ts's own comment on `WARD_VIEWS`.
  it("every WARD_VIEWS href resolves to a real static route, and ids and hrefs are unique", () => {
    const unresolved = WARD_VIEWS.filter((view) => !staticRoutes.includes(view.href)).map((view) => view.href);
    expect(unresolved, `WARD_VIEWS href(s) with no matching route: ${unresolved.join(", ")}`).toEqual([]);
    expect(new Set(WARD_VIEWS.map((view) => view.id)).size).toBe(WARD_VIEWS.length);
    expect(new Set(WARD_VIEWS.map((view) => view.href)).size).toBe(WARD_VIEWS.length);
    // Five since 19 Oct 2026, when the Network screen was retired.
    expect(WARD_VIEWS).toHaveLength(5);
  });

  it("no route is listed in both WARD_VIEWS and WARD_NAV", () => {
    const viewHrefs = new Set(WARD_VIEWS.map((view) => view.href));
    const overlap = WARD_NAV.filter((item) => viewHrefs.has(item.href)).map((item) => item.href);
    expect(overlap, `href(s) in both WARD_VIEWS and WARD_NAV — pick one: ${overlap.join(", ")}`).toEqual([]);
  });

  it("every destination carries a non-empty label, so the panel and drawer can name it", () => {
    for (const item of [...WARD_VIEWS, ...WARD_NAV]) {
      expect(item.label.trim().length, `${item.href} has an empty label`).toBeGreaterThan(0);
    }
  });

  it("WARD_NAV_INTENTIONALLY_UNLISTED has no stale entries, no empty reasons, and never overlaps the nav", () => {
    for (const [route, reason] of WARD_NAV_INTENTIONALLY_UNLISTED) {
      expect(
        staticRoutes,
        `${route} is recorded as intentionally unlisted but is no longer a static BedChart route`,
      ).toContain(route);
      expect(reason.trim().length, `${route}'s intentionally-unlisted reason is empty`).toBeGreaterThan(0);
      expect(navHrefs.has(route), `${route} is in both WARD_NAV and WARD_NAV_INTENTIONALLY_UNLISTED — pick one`).toBe(
        false,
      );
    }
  });

  /**
   * ⚠️ **THE TWO-WAY PROPERTY, APPLIED TO MODE IDS RATHER THAN ROUTES.** This file already refuses a
   * route with no nav entry and a nav entry with no route, because a one-way check is what let D8
   * ship three boards nobody could reach. Mode ids had no such check at all: `WardMode` was a
   * hand-written union sitting beside a hand-written `WARD_VIEWS` array, and nothing compared them.
   *
   * 🔴 **THE TWO TOTAL `Record`s OVER THE UNION LOOK LIKE THAT CHECK AND ARE NOT.**
   * `WARD_VIEW_ICONS` and `modeCopy` break the build when a member is ADDED WITHOUT AN ENTRY —
   * which is a real and valuable guarantee, and a completely different one. A total `Record` proves
   * every id HAS a value; it can never notice that six of `modeCopy`'s eight values are read by
   * nothing. Measured 2026-09-05: `modeCopy[mode]` is only ever indexed with `governance` or
   * `network`, the two modes a route can actually put on screen.
   *
   * The union is erased before this test runs, which is why `WARD_MODES` exists as a runtime list
   * with the type derived from it. A guard specified over a type cannot execute.
   */
  it("every WardMode id is either a listed view or recorded as deliberately unlisted, with a reason", () => {
    // The floor is on the POPULATION WALKED, never on the number of unlisted ids — a floor on the
    // exceptions goes red the day somebody legitimately retires one, which trains the next person
    // to delete the guard rather than fix the code.
    expect(WARD_MODES.length, "WARD_MODES is empty, so every assertion below is vacuous").toBeGreaterThan(0);

    const listed = new Set(WARD_VIEWS.map((view) => view.id));
    for (const mode of WARD_MODES) {
      const isListed = listed.has(mode);
      const isRecorded = WARD_MODES_NOT_LISTED.has(mode);
      expect(
        isListed || isRecorded,
        `the mode id "${mode}" is in neither WARD_VIEWS nor WARD_MODES_NOT_LISTED. Either give it a ` +
          `view, or record why it is kept — an id that is reachable from nothing and explained by ` +
          `nothing is the state a fold leaves behind and nobody notices.`,
      ).toBe(true);
      expect(isListed && isRecorded, `"${mode}" is both a listed view and recorded as unlisted — pick one`).toBe(false);
    }
  });

  it("WARD_MODES_NOT_LISTED names only real mode ids, each with a substantive reason", () => {
    for (const [mode, reason] of WARD_MODES_NOT_LISTED) {
      expect(
        WARD_MODES as readonly string[],
        `"${mode}" is recorded as an unlisted mode but is no longer a WardMode id at all`,
      ).toContain(mode);
      // Long enough to be a reason rather than a shrug. The same shape the route-level map uses,
      // which asks only for non-empty — this asks for more, because these entries exist to stop a
      // future reader deleting an id whose consequences live in three other files.
      expect(reason.trim().length, `"${mode}"'s reason is too short to tell anyone anything`).toBeGreaterThan(40);
    }
  });

  /**
   * ⚠️ **NOT A CLAIM THAT THE REST ARE DEAD.** `command` is excluded from `WardModeWorkspace`'s prop
   * type, and reading only that file it looks unused; it is in fact the most-consumed mode id in
   * the application. This pins the two consumers that make it live, so a future sweep counting
   * `WardModeWorkspace` call sites cannot conclude from that one absence that the id is dead.
   * Absent from ONE consumer and absent from ALL consumers are different claims that look identical
   * from inside the consumer you happen to be reading.
   *
   * ⚠️ **RE-DERIVED, Task 8, 2026-09-11.** The second consumer used to be `coordinator-screen.tsx`
   * itself, passing an explicit `activeMode="command"` prop into its own now-removed per-screen
   * rail mount so that ONE screen could highlight itself. That per-screen prop-passing mechanism
   * is gone entirely — `shell/ward-rail.tsx`, the layout's single mount, takes no such prop for
   * any mode id and instead derives every link's active state itself, by comparing `usePathname()`
   * against each `WARD_VIEWS`/`WARD_NAV` entry's own `href`. "command" is live now because the
   * root route renders `CoordinatorScreen`, at the exact path its own `WARD_VIEWS` entry names —
   * checked here, not assumed — which is what lets the rail highlight it with no screen-specific
   * wiring at all.
   */
  it("keeps 'command' as a live mode id — it is absent from WardModeWorkspace, not from the application", () => {
    expect(
      WARD_VIEWS.map((view) => view.id),
      "command lost its own view entry — it is the Command screen's own destination",
    ).toContain("command");
    expect(
      WARD_MODES_NOT_LISTED.has("command"),
      "command was recorded as an unlisted mode, but it IS listed — this map and WARD_VIEWS disagree",
    ).toBe(false);

    const commandHref = WARD_VIEWS.find((view) => view.id === "command")?.href;
    expect(commandHref, '"command" has no WARD_VIEWS entry to resolve an href from').not.toBeUndefined();

    // ⚠️ COMMENTS STRIPPED. A raw read would be satisfied by prose describing this very pin — the
    // trap `tests/route-reachability.test.ts` records in its own words, having once passed while
    // the real link it guarded had been mutated away.
    const rootPage = stripSourceComments(
      readFileSync(path.join(REPO_ROOT, "src", "app", "bedchart", "page.tsx"), "utf8"),
    );
    expect(
      rootPage,
      `"command"'s own href (${commandHref}) is the ward-flow root route, but that route's page.tsx ` +
        "no longer renders CoordinatorScreen there — if it moved, re-derive this pin against wherever it went",
    ).toMatch(/<CoordinatorScreen\s*\/>/u);
  });

  it("WARD_NAV item ids and hrefs are each unique", () => {
    expect(new Set(WARD_NAV.map((item) => item.id)).size).toBe(WARD_NAV.length);
    expect(new Set(WARD_NAV.map((item) => item.href)).size).toBe(WARD_NAV.length);
  });

  /**
   * WIDENED DELIBERATELY on 2026-08-29, from two to three. The ward board
   * (`board/[unitId]`) is a dynamic route of exactly the shape D10 describes: the rail can only
   * ever link one concrete instance of it, so it must be presented as an example entry point and
   * never as a section of the app in its own right.
   *
   * The list is written out in full rather than counted, so a third entry could not appear by
   * accident — which is the whole point of "and nothing else". A route arriving here should cost
   * somebody a decision, not a number.
   */
  it("marks exactly the two arbitrary hardcoded instances exampleOnly (D10), and nothing else", () => {
    const exampleOnlyHrefs = WARD_NAV.filter((item) => item.exampleOnly)
      .map((item) => item.href)
      .sort();
    expect(exampleOnlyHrefs).toEqual(["/bedchart/ed/peel-ed", "/bedchart/ward/rph-adult-secure"].sort());
  });

  /**
   * Task 6 (Phase 7), pinned by name rather than left to the two generic directions above.
   * Direction 2 is satisfied by a route being in EITHER a nav array OR
   * `WARD_NAV_INTENTIONALLY_UNLISTED`, so it stays green if the referral board silently moves
   * from the nav into the exemption map — it cannot tell "wired into nav" from "exempted with a
   * reason". This phase's whole premise is that the referral board IS the coordinator's front
   * door, so which of the two it lands in is the decision, and the decision is what needs an
   * assertion. The board is a `board` alongside Escalation and Discharges.
   *
   * ⚠️ THE LAST CLAUSE OF THIS COMMENT USED TO READ "the intake form is an action reached from it,
   * never a peer in the rail." The owner overruled that on 2026-09-03 — "I would like the referral
   * form/hub in the sidebar please" — and it is corrected here rather than left standing, because a
   * doc comment that still argues the old design is how the next reader concludes the test is wrong
   * and edits the assertion instead of asking. The reasoning itself is not lost: it is quoted in
   * full at the `referral-intake` entry in `ward-nav.ts`, where a decision is visible rather than
   * an absence.
   */
  /**
   * The full-page intake form (retired 8 Oct 2026) offered `PATIENT_SEARCH_HREF`, read off
   * `WARD_NAV` id `"search"`, as the only way out of its unknown-patient refusal. The patient search
   * stays a rail destination in its own right, and the referral slide-out's own refusal may offer
   * the same way out, so the pin stays.
   */
  it("keeps the patient search in WARD_NAV, the way back from a referral link that names nobody", () => {
    const search = WARD_NAV.find((item) => item.id === "search");
    expect(
      search,
      'WARD_NAV no longer holds id "search" — a clinician who followed a referral link naming ' +
        "nobody needs the person search as the way back.",
    ).toBeDefined();
    expect(search?.href, "the patient search href must resolve to a real route").toBe("/bedchart/search");
  });

  it("puts BOTH the referral board and the intake form in the rail, and neither replaces the other", () => {
    const board = WARD_NAV.find((item) => item.href === "/bedchart/referrals");
    expect(board, "the referral board must be a WARD_NAV destination, not an unlisted exemption").toBeDefined();
    expect(board?.group).toBe("board");
    expect(board?.label).toBe("Referrals");

    /*
     * ⚠️ INVERTED 2026-09-03 BY OWNER RULING — "I would like the referral form/hub in the sidebar
     * please." Until that date this block asserted the OPPOSITE, and the argument is preserved at
     * the `referral-intake` entry in `ward-nav.ts` rather than deleted.
     *
     * ⚠️ "form/hub" means AS WELL AS, not INSTEAD OF, which is why the board assertions above are
     * untouched and this test's name now says so. The failure mode this replaces the old one with
     * is a later tidy-up deciding the rail does not need both and quietly dropping one.
     */
    const intake = WARD_NAV.find((item) => item.href === WARD_REFERRAL_INTAKE_HREF);
    expect(intake, "the intake form must be a WARD_NAV destination since the ruling").toBeDefined();
    expect(intake?.group).toBe("board");

    // ⚠️ Still true and still worth pinning: the form is not one of the eight coordinator VIEWS.
    // The ruling put it in the rail's board list, which is a different array with a different job.
    expect(WARD_VIEWS.map((view) => view.href)).not.toContain(WARD_REFERRAL_INTAKE_HREF);

    // ⚠️ AND THE EXEMPTION MUST BE GONE. A route present in both the nav and the "deliberately
    // absent from the nav" map is a document contradicting itself, and this is the assertion that
    // makes removing the entry part of the same change rather than a later tidy-up.
    expect(WARD_NAV_INTENTIONALLY_UNLISTED.has(WARD_REFERRAL_INTAKE_HREF)).toBe(false);

    expect(WARD_REFERRAL_INTAKE_HREF).toBe("/bedchart/referrals/new");
    expect(staticRoutes, "the intake route the constant names must exist on disk").toContain(WARD_REFERRAL_INTAKE_HREF);
  });

  /**
   * Phase 8 Task 5, pinned by name for the same reason the referral board above is: direction 2 of
   * the two-way check is satisfied by a route being in EITHER a nav array OR
   * `WARD_NAV_INTENTIONALLY_UNLISTED`, so it stays green if the out-of-area ledger silently moves
   * out of the rail into the exemption map. Which of the two it lands in is the decision — the
   * ledger is the phase's headline screen and a coordinator has to be able to reach it — so that
   * is what needs the assertion.
   */
  it("puts the out-of-area ledger in the coordinator's boards", () => {
    const board = WARD_NAV.find((item) => item.href === "/bedchart/out-of-area");
    expect(board, "the out-of-area ledger must be a WARD_NAV destination, not an unlisted exemption").toBeDefined();
    expect(board?.group).toBe("board");
    expect(board?.label).toBe("Out of area");
    expect(staticRoutes, "the route the nav entry names must exist on disk").toContain("/bedchart/out-of-area");
  });

  it("groups every item as either a role screen or a specialist board", () => {
    for (const item of WARD_NAV) {
      expect(["role", "board"]).toContain(item.group);
    }
  });

  /**
   * Gap 5 (final review). `ward-management-navigation.tsx` and `ward-sidebar-content.tsx` both do
   * `const Icon = WARD_NAV_ICONS[item.id]` then `<Icon />`, with `WARD_NAV_ICONS` typed
   * `Record<string, LucideIcon>` — no compile-time link to `WARD_NAV`'s ids at all, so a missing
   * entry throws `Element type is invalid` at render, on EVERY Ward Flow screen (the rail mounts
   * on all of them), not just the one whose id lost its icon. This has already happened once in
   * this phase. Phase 7 is adding routes to `WARD_NAV` right now, which is exactly when a new id
   * is most likely to be added without its icon.
   */
  it("gives every WARD_NAV id an icon in WARD_NAV_ICONS, so no BedChart screen throws 'Element type is invalid'", () => {
    const missing = WARD_NAV.filter((item) => !(item.id in WARD_NAV_ICONS)).map((item) => item.id);
    expect(missing, `WARD_NAV id(s) with no icon in WARD_NAV_ICONS: ${missing.join(", ")}`).toEqual([]);
  });
});

describe("The BedChart rail's aria-label is honest for a sandboxed prototype (D11)", () => {
  /**
   * Every file that can put a link on a Ward Flow screen's chrome, concatenated: the live rail, the
   * bar, its phone menu, and the data they read. The old `ClinicalRail` sidebar and
   * its drawer were removed on 15 Oct 2026, and this guard moved to the chrome that replaced them.
   */
  const source = [
    "src/components/ward-management/shell/ward-rail.tsx",
    "src/components/ward-management/shell/ward-bar.tsx",
    "src/components/ward-management/shell/ward-phone-menu.tsx",
    "src/components/ward-management/ward-nav.ts",
  ]
    .map((file) => readFileSync(path.join(REPO_ROOT, file), "utf8"))
    .join("\n");
  // A comment-stripped view of the same four files, for the assertions below that check a real
  // attribute or literal is present — `source` itself stays raw for the two negative checks
  // further down, where an unstripped read is the conservative direction (a stray comment
  // mentioning forbidden text should still fail loudly, not be stripped into a silent pass).
  const strippedSource = stripSourceComments(source);

  it("no longer claims BedChart is a clinical application", () => {
    expect(source).not.toContain("Clinical applications");
  });

  it("labels the rail's own nav for BedChart, not for a set of applications", () => {
    // Comments are stripped before this check: a mutation proved on 2026-09-04 that removing the
    // real `aria-label="Ward Flow"` attribute and leaving only a `//` comment with the same text
    // satisfied the unstripped check.
    expect(strippedSource).toContain('aria-label="BedChart sections"');
  });

  /**
   * The sandbox rule, asserted rather than trusted. The rail used to carry Ward Flow's own copy of
   * the clinical application's app switcher — Clinical Answers, Documents, Services, Medication,
   * Tools, All applications — plus Favourites and Settings in the bottom block: eight links routing
   * out of the sandbox and into the application it is meant to stand apart from. The product
   * owner's instruction is that each prototype is "its own sandbox only interacting via the
   * developer page, otherwise standalone app".
   *
   * Removing them also fixed the last red browser test. The rail is a fixed-height flex column;
   * those eight icons pushed its content past a 1024px viewport, so `.railBottom` overlapped the
   * final nav links and swallowed their clicks — while every link stayed in the DOM and stayed
   * keyboard-reachable, so no unit test could see it. **That is why this guard is a source scan
   * rather than a render assertion: the defect it prevents is invisible to rendering.**
   */
  it("routes nowhere in the clinical application — the developer hub is the only way out", () => {
    // `"/"` is the clinical application's home, and it is in this list because it was the NINTH
    // exit — the logo. Eight were found by reading the source; the logo was missed, because a
    // brand mark linking to `/` looks completely unremarkable in source and only reads as wrong
    // once you see it sitting above a sandboxed prototype's own rail.
    const clinicalExits = ["/", "/documents", "/services", "/medications", "/tools", "/?mode=answer"];
    const found = clinicalExits.filter((href) => source.includes(`href="${href}"`) || source.includes(`"${href}",`));
    expect(found, `the sidebar must not link into the clinical app, but found: ${found.join(", ")}`).toEqual([]);
    // Non-vacuity: the one legitimate exit must still be there, or this test would also pass on a
    // sidebar with no links at all. The href is now a named constant shared by the rail and the
    // drawer, so both its value and its use are asserted.
    expect(WARD_DEVELOPER_HUB_HREF).toBe("/bedchart");
    expect(source).toContain("WARD_DEVELOPER_HUB_HREF");
    // Comments are stripped before this one: a mutation proved on 2026-09-04 that splitting the
    // real literal into a concatenation (`"/mockups/" + "ward-flow"`, same runtime value) and
    // leaving a `//` comment with the whole literal satisfied the unstripped check.
    expect(strippedSource).toContain('"/bedchart"');
  });
});

/**
 * Task 7 (D8). `aria-label="Ward Flow views"` is `WardModeNavigation`'s nav, mounted inside
 * `ClinicalRail` — the in-page navigation between Ward Flow's boards. It used to render only when
 * a screen passed `ClinicalRail` an `activeMode`, which only the eight `WardModeWorkspace`
 * screens plus the coordinator root and the live tracker did; the other six screens (the four
 * detail/role screens and two boards below) called `<ClinicalRail />` with no `activeMode` and
 * silently got no nav at all — a defect a user feels, because the rail alone never says which
 * board they are on.
 *
 * **Ruling (recorded here, the one place this decision needs to live): adopt the nav on every
 * route rather than carve out an exemption.** `ClinicalRail` now renders `WardModeNavigation`
 * unconditionally (see its own doc comment) instead of only when `activeMode` is set — no route
 * is exempt, so `WARD_NAV_INTENTIONALLY_UNLISTED`-style exemption data was not needed for this
 * decision. If a future screen needs to opt out, that exemption must be added here as data with a
 * reason, not created by a screen quietly omitting `activeMode` again.
 */
type RouteRender = { route: string; render: () => ReactNode };

const RENDERABLE_ROUTES: RouteRender[] = [
  // 2026-09-12: the Settings screen. Listed here rather than among the redirect-only stubs because
  // it genuinely renders — it is unlisted in the RAIL, which is a different register entirely.
  { route: `${ROUTE_PREFIX}/settings`, render: () => createElement(SettingsScreen) },
  { route: `${ROUTE_PREFIX}/statistics`, render: () => createElement(StatisticsScreen) },
  { route: `${ROUTE_PREFIX}/statistics/overview`, render: () => createElement(StatisticsOverviewScreen) },
  { route: `${ROUTE_PREFIX}/statistics/compare`, render: () => createElement(StatisticsCompareScreen) },
  {
    route: `${ROUTE_PREFIX}/statistics/ward/[unitId]`,
    render: () => createElement(StatisticsWardScreen, { unitId: "rph-adult-secure" }),
  },
  {
    route: `${ROUTE_PREFIX}/statistics/ed/[edId]`,
    render: () => createElement(StatisticsEdScreen, { edId: "peel-ed" }),
  },
  {
    route: `${ROUTE_PREFIX}/statistics/service/[serviceId]`,
    render: () => createElement(StatisticsServiceScreen, { serviceId: "North Metro" }),
  },
  {
    route: `${ROUTE_PREFIX}/statistics/community/[teamId]`,
    render: () => createElement(StatisticsCommunityScreen, { teamId: COMMUNITY_TEAM_PAGES[0].id }),
  },
  { route: ROUTE_PREFIX, render: () => createElement(CoordinatorScreen) },
  { route: `${ROUTE_PREFIX}/capacity`, render: () => createElement(CapacityScreen) },
  { route: `${ROUTE_PREFIX}/governance`, render: () => createElement(WardModeWorkspace, { mode: "governance" }) },
  { route: `${ROUTE_PREFIX}/movements`, render: () => createElement(MovementsScreen) },
  { route: `${ROUTE_PREFIX}/ed/[edId]`, render: () => createElement(EdScreen, { edId: "peel-ed" }) },
  {
    route: `${ROUTE_PREFIX}/community/[teamId]`,
    render: () => createElement(CommunityScreen, { teamId: COMMUNITY_TEAM_PAGES[0].id }),
  },
  { route: `${ROUTE_PREFIX}/discharges`, render: () => createElement(DischargeBoard) },
  /*
   * ⚠️ **REGISTERED HERE BECAUSE THE COVERAGE TEST WENT RED, NOT BECAUSE I REMEMBERED.** A new route
   * is invisible to this map until the filesystem scan disagrees with it — which is the design, and
   * is how `/morning` was found too. The count above moved 36 → 37 in the same change.
   */
  { route: `${ROUTE_PREFIX}/on-call`, render: () => createElement(OnCallScreen) },
  { route: `${ROUTE_PREFIX}/seclusion`, render: () => createElement(SeclusionScreen) },
  // Feature 23 (9 Nov 2026): everyone on leave across the desk's wards.
  { route: `${ROUTE_PREFIX}/leave`, render: () => createElement(LeaveScreen) },
  { route: `${ROUTE_PREFIX}/handover`, render: () => createElement(HandoverPage) },
  // 15 Oct 2026: the bed meeting TV view, behind the `bed-meeting-tv` feature flag (on in tests).
  { route: `${ROUTE_PREFIX}/bed-meeting`, render: () => createElement(BedMeetingTvScreen) },
  // 19 Oct 2026: the bed meeting agenda, behind the `bed-meeting-actions` feature flag.
  { route: `${ROUTE_PREFIX}/bed-meeting/agenda`, render: () => createElement(BedMeetingAgendaScreen) },
  { route: `${ROUTE_PREFIX}/search`, render: () => createElement(PatientSearchPage) },
  { route: `${ROUTE_PREFIX}/hub`, render: () => createElement(HubScreen) },
  { route: `${ROUTE_PREFIX}/transport/officer`, render: () => createElement(OfficerScreen) },
  { route: `${ROUTE_PREFIX}/ward/[unitId]`, render: () => createElement(WardScreen, { unitId: "rph-adult-secure" }) },
  // F69 (26 Dec 2026): forwards to the ward page's Referrals tab.
  {
    route: `${ROUTE_PREFIX}/ward/[unitId]/answer`,
    render: () => createElement(WardScreen, { unitId: "rph-adult-secure" }),
  },
  {
    route: `${ROUTE_PREFIX}/board/[unitId]`,
    render: () => createElement(WardBoard, { unitId: "rph-adult-secure" }),
  },
  {
    route: `${ROUTE_PREFIX}/movements/[movementId]`,
    render: () => createElement(WardPatientWorkspace, { movementId: "WF-001" }),
  },
  {
    route: `${ROUTE_PREFIX}/people/[patientId]`,
    render: () => createElement(PatientNowScreen, { patientId: wardPatients[0].id }),
  },
  // Since 8 Oct 2026 this route is the Referrals board with the referral slide-out opened over it.
  { route: `${ROUTE_PREFIX}/referrals/new`, render: () => createElement(ReferralBoard) },
  { route: `${ROUTE_PREFIX}/people/new`, render: () => createElement(AddPatientForm) },
  // Triage and risk (built 7 Nov 2026): a person's triage form and Start a triage.
  {
    route: `${ROUTE_PREFIX}/people/[patientId]/triage`,
    render: () => createElement(TriageScreen, { patientId: wardPatients[0].id }),
  },
  { route: `${ROUTE_PREFIX}/triage/new`, render: () => createElement(TriageStartScreen) },
  { route: `${ROUTE_PREFIX}/referrals`, render: () => createElement(ReferralBoard) },
  { route: `${ROUTE_PREFIX}/out-of-area`, render: () => createElement(OutOfAreaBoard) },
  { route: `${ROUTE_PREFIX}/wards`, render: () => createElement(WardIndex) },
  // PL1 (3 Nov 2026): the community index is Places' Catchments tab; `/community` redirects there.
  { route: `${ROUTE_PREFIX}/hub/catchments`, render: () => createElement(CommunityIndex, { inPlaces: true }) },
  { route: `${ROUTE_PREFIX}/waiting`, render: () => createElement(DelaysScreen) },
  { route: `${ROUTE_PREFIX}/legal-forms`, render: () => createElement(LegalFormsScreen) },
  { route: `${ROUTE_PREFIX}/alerts`, render: () => createElement(AlertsScreen) },
  // Read-only reports, 9 Oct 2026 (stream C).
  { route: `${ROUTE_PREFIX}/statistics/weekly`, render: () => createElement(WeeklyReportScreen) },
  // The four statistics index pages, 9 Oct 2026 (Statistics A).
  { route: `${ROUTE_PREFIX}/statistics/services`, render: () => createElement(StatisticsServicesIndexScreen) },
  { route: `${ROUTE_PREFIX}/statistics/wards`, render: () => createElement(StatisticsWardsIndexScreen) },
  { route: `${ROUTE_PREFIX}/statistics/eds`, render: () => createElement(StatisticsEdsIndexScreen) },
  { route: `${ROUTE_PREFIX}/statistics/teams`, render: () => createElement(StatisticsTeamsIndexScreen) },
  { route: `${ROUTE_PREFIX}/reports/downtime`, render: () => createElement(DowntimePackScreen) },
  { route: `${ROUTE_PREFIX}/reports/chronology`, render: () => createElement(PatientChronologyScreen) },
  { route: `${ROUTE_PREFIX}/review`, render: () => createElement(TodaysReviewScreen) },
  { route: `${ROUTE_PREFIX}/about`, render: () => createElement(AboutDemoScreen) },
  // D-260 (16 Nov 2026): Privacy and data, the requirements tracker under Reports and reference.
  { route: `${ROUTE_PREFIX}/privacy`, render: () => createElement(PrivacyTrackerScreen) },
];

describe("BedChart route/render-map coverage (D8 nav check — sanity check on the map)", () => {
  it("RENDERABLE_ROUTES covers every route the filesystem scan found except the redirect-only stubs, and nothing else", () => {
    const scanned = new Set(wardFlowRoutes.map((entry) => entry.route));
    const mapped = new Set(RENDERABLE_ROUTES.map((entry) => entry.route));
    // MERGE 02 (owner-approved 2026-09-05) added the Morning route to this set alongside
    // `/constellation`: its route became a `redirect()`-only stub (see its own doc comment, before
    // it was deleted — see below), so it rendered nothing of its own and had no RENDERABLE_ROUTES
    // entry, exactly like
    // `/constellation` already didn't. Unlike MERGE 01's `/queue`, `/exceptions` and `/escalation` —
    // which kept their old renders here because this test predates a REDIRECT_ONLY_ROUTES-style set
    // and nobody moved them — `/morning` takes the newer, correct path: a redirect-only route is
    // named here rather than mapped to a component nothing on disk actually renders any more.
    // ⚠️ **/queue, /exceptions and /escalation JOINED THIS SET ON 2026-09-06, AND THE COMMENT BELOW
    // HAD ALREADY NAMED THEM AS THE ONES NOBODY MOVED.** All three are `redirect()`-only stubs to
    // /delays — checked on disk, not assumed — and all three still carried a RENDERABLE_ROUTES entry
    // rendering a component no visit to that route reaches. Two of those entries rendered a
    // `WardModeWorkspace` mode that `src/` retired, which is exactly what
    // `tests/ward-mode-workspace-reachability.test.ts` exists to report — and it could not see them,
    // because they are built with `createElement(...)` and its pattern matched JSX only. That
    // pattern is widened in the same change; it named these two the moment it could.
    // `/morning` left this set on 2026-09-17 (item 41, owner-approved): unlike MERGE 01/03's
    // redirect stubs, `morning/page.tsx` was deleted outright, so the filesystem scan no longer
    // finds it at all — it needs no exclusion here, redirect-only or otherwise.
    const redirectOnlyRoutes = new Set([
      `${ROUTE_PREFIX}/command`,
      `${ROUTE_PREFIX}/constellation`,
      // The Network screen, retired 19 Oct 2026: `network/page.tsx` is now a redirect to Home.
      `${ROUTE_PREFIX}/network`,
      `${ROUTE_PREFIX}/transport`,
      `${ROUTE_PREFIX}/queue`,
      `${ROUTE_PREFIX}/exceptions`,
      `${ROUTE_PREFIX}/escalation`,
      // B4 step 3 (19 Oct 2026): Delays became Waiting; `delays/page.tsx` redirects to `/waiting`.
      `${ROUTE_PREFIX}/delays`,
      `${ROUTE_PREFIX}/ed`,
      // PL1 (3 Nov 2026): Community folded into Places; `community/page.tsx` redirects to Catchments.
      `${ROUTE_PREFIX}/community`,
      // WF-42: Activity/Help typed URLs open a shell panel then replace home (client stub, not a screen).
      `${ROUTE_PREFIX}/activity`,
      `${ROUTE_PREFIX}/help`,
      // C-03 (5 Dec 2026, D-375): Night view is gone; `night/page.tsx` redirects to Home.
      `${ROUTE_PREFIX}/night`,
    ]);
    const uncovered = [...scanned].filter((route) => !redirectOnlyRoutes.has(route) && !mapped.has(route));
    const stale = [...mapped].filter((route) => !scanned.has(route));
    expect(uncovered, `route(s) on disk with no test coverage: ${uncovered.join(", ")}`).toEqual([]);
    expect(stale, `mapped route(s) no longer on disk: ${stale.join(", ")}`).toEqual([]);
    // 21 at the fold. NOTE: this is the SECOND map named RENDERABLE_ROUTES — tests/ward-landmarks.test.ts
    // declares its own, with the same name and a near-identical route list. Two hand-maintained maps
    // sharing a name across two files is how one gets updated and the other silently does not; both
    // were moved together here, and a future route must move both.
    // 22 with the ward index (`/wards`, `WardIndex`) — Phase 8.
    // 23 with a person's own screen (`/people/[patientId]`, `PersonScreen`) — 2026-08-30. Moved in
    // both files together, which is exactly what the paragraph above asks of a future route.
    // 30 with the community team index (`/community`, `CommunityIndex`) — 2026-09-01. Moved in both
    // files together, again.
    // 32 with `/delays` (`DelaysScreen`) — MERGE 01, owner-approved 2026-09-05. Moved in both files
    // together, again; `/queue`, `/exceptions` and `/escalation` keep their existing entries here
    // unchanged, since this test only checks that every route on disk renders something sane, not
    // what a live visit to that route actually does.
    // 31, not 32: MERGE 02 (owner-approved 2026-09-05) folded the morning bed state board into
    // `CapacityScreen` (`/capacity`'s entry now points there, in place, so that swap costs no
    // count) and removed `/morning`'s entry entirely rather than leaving a stale render behind it —
    // see the redirectOnlyRoutes comment above. One entry removed, none added: 32 - 1 = 31.
    // 30, not 31: MERGE 03 (owner-approved 2026-09-05) folded the live vehicle tracker into
    // `MovementsScreen` (`/movements`'s entry now renders it, in place, so that swap costs no
    // count) and removed `/transport`'s entry entirely, joining `/transport` to redirectOnlyRoutes
    // above rather than leaving a stale `LiveTracker` render behind it. One entry removed, none
    // added: 31 - 1 = 30.
    // 27, not 30: /queue, /exceptions and /escalation joined redirectOnlyRoutes above on
    // 2026-09-06 rather than keeping renders of components no visit to those routes reaches. Three
    // entries removed, none added: 30 - 3 = 27.
    // 28, not 27: Task 4 (2026-09-06) added `/bedchart/statistics/service/[serviceId]`
    // (`StatisticsServiceScreen`), the fourth statistics section. One entry added, none removed:
    // 27 + 1 = 28. Moved in both files together, per the paragraph above.
    // 28, not 27: the Master Search Hub (`/hub`, `HubScreen`) — owner-approved 2026-09-06, built
    // from the mockup he picked over two alternatives. One entry added, none removed: 27 + 1 = 28.
    // ⚠️ **AND IT IS THE THIRD TALLY IN THIS FILE THAT ONE NEW ROUTE MOVES**, after the route-count
    // assertion and `builtSites`. Three hand-maintained numbers over one fact is the arrangement
    // that lets two of them stay right while the third quietly does not — which is exactly what
    // happened here: the first two were updated for this route and this one was missed, and only
    // running the file found it. Whoever adds route 29 should expect all three to move together.
    // 30, not 29, as of 2026-09-08: `/bedchart/statistics/community/[teamId]`
    // (`StatisticsCommunityScreen`). One entry added, none removed: 29 + 1 = 30. This is the third
    // of the three tallies the paragraph above warns move together, and all three were moved in the
    // same edit for exactly the reason recorded there.
    /*
     * 🔴 **34 = 30 + FOUR independent +1s, counted rather than chosen.** `/legal-forms`, `/on-call`,
     * `/alerts`, `/settings` — four lanes, four correct single increments from four different bases,
     * and the union is a number none of them wrote. See the note on the total above.
     *
     * ⚠️ **This is the third of the three hand-maintained tallies that paragraph warns move together**
     * — the route scan, this one, and `builtSites`. All three were moved in the same edit. When they
     * are not, two stay right and the third quietly does not, and only running the file finds it.
     */
    // 39, not 36: the three read-only reports (statistics/weekly, reports/downtime, reports/chronology), 9 Oct 2026.
    // 43, not 39: the four statistics index pages (services, wards, eds, teams), 9 Oct 2026.
    // 44: the bed meeting TV view, 15 Oct 2026.
    // 43, not 44: the Sovereign showcase route was deleted once the Top 25 items moved into the real screens, 15 Oct 2026.
    // 43: the Network screen was retired and `/network` became a redirect to Home, and the bed meeting
    // agenda (`/bed-meeting/agenda`) was added, both 19 Oct 2026. Moved in both files together.
    // 44: the seclusion, restraint and incident view (`/seclusion`, D-72), 21 Oct 2026.
    // 46: the triage and risk form (`/people/[patientId]/triage`) and Start a triage (`/triage/new`), 7 Nov 2026.
    // 47: Today's review (`/review`, Home notes 4, 9 Nov 2026).
    // 48: the Leave page (`/leave`, feature 23), 9 Nov 2026. Moved in both files together.
    // 49: the Night view (`/night`, feature plan item 29), 10 Nov 2026.
    // 50: About this demo (`/about`, F-77, Audit 15 A15-25), 13 Nov 2026. Moved in both files together.
    // 51: Privacy and data (`/privacy`, D-260), 16 Nov 2026.
    // 50: `/night` left the map at C-03 (5 Dec 2026, D-375).
    expect(RENDERABLE_ROUTES.length).toBe(50);
  });
});

/**
 * ⚠️ **RE-DERIVED, Task 8, 2026-09-11.** Until this task, every route rendered `ClinicalRail`
 * itself (with `WardModeNavigation` nested inside it), so wrapping ONLY `entry.render()` in
 * `WardFlowProvider` was enough to see the landmark each screen carried on its own. The rail is
 * now mounted once, in `src/app/bedchart/layout.tsx`, NOT by any of these 30 screen
 * components — so a route's own D8 landmark is real only once its layout is part of what gets
 * rendered. `WardRail` is added to the fixture below for exactly that reason: it is the layout's
 * actual current source of the "Ward Flow views" nav (`ward-rail.tsx`'s own header explains why
 * it is a nested landmark rather than the rail's own outer one), so this reproduces what a real
 * visit to the route now shows, the same way `tests/ward-shell-mounted.dom.test.tsx` reproduces
 * `layout.tsx`'s composition for its own assertions.
 *
 * ⚠️ **This sentence used to say the fixture's empty check array "matches the layout's real mount",
 * because nothing under `src/` built a `WardReconciliationCheck[]`.** 🔴 **O-9 removed the prop and
 * gave the rail a publication store to read, so both halves are false** — and the mechanical strip
 * that removed the prop left an empty code span mid-sentence, which is the visible tell.
 */
describe("Every BedChart route carries the 'BedChart views' in-page nav (D8)", () => {
  for (const entry of RENDERABLE_ROUTES) {
    it(`renders the BedChart views nav on ${entry.route}`, () => {
      // `children` in the props object, not positional — `WardFlowProviderProps` declares it
      // required, so the positional form fails the type (TS2769). This file cannot use JSX
      // instead: it is deliberately `.test.ts` so it collects under vitest's "node" project
      // rather than jsdom (see the header). Same exception as tests/ward-landmarks.test.ts.
      // eslint-disable-next-line react/no-children-prop -- WardFlowProviderProps requires `children`
      const element = createElement(WardFlowProvider, {
        initialNow: NOW_ANCHOR,
        children: createElement(Fragment, null, createElement(WardRail, null), entry.render()),
      });
      const markup = renderToStaticMarkup(element);
      const matches = markup.match(/aria-label="BedChart views"/g) ?? [];
      expect(
        matches.length,
        `expected exactly one "BedChart views" nav on ${entry.route}, found ${matches.length}`,
      ).toBe(1);
    });
  }
});
/* ------------------------------------------------------------------------------------------ *
 * The ward index (`/bedchart/wards`).
 *
 * This is where the 23-of-23 claim is actually established. The source scan above cannot make it:
 * the index builds its hrefs inside a `.map()`, and that scan deliberately refuses to read a
 * builder as coverage — see its own header, and the rewritten WARD_DYNAMIC_ROUTE_ORPHANS entry for
 * `ward/[unitId]`. So the page is RENDERED and the links are read back out of the markup, which is
 * the only way to know what the map actually produced rather than what it was meant to.
 *
 * The linked set is compared to `allUnits()` by EQUALITY, not by count and not by a floor. A count
 * survives one ward being linked twice and another not at all; equality does not. Seed a
 * twenty-fourth ward and this goes red until the page reaches it.
 * ------------------------------------------------------------------------------------------ */

/**
 * Every ward href the INDEX ITSELF renders, in document order, duplicates kept.
 *
 * Scoped twice over, and the first version of this helper was scoped neither way — it matched every
 * ward href anywhere in the markup and went red on `rph-adult-secure` appearing twice, because the
 * `ClinicalRail` mounted on this page carries `ward-nav.ts`'s own seeded ward link. A helper that
 * had been written a shade more loosely would have counted the rail's example as the index's
 * twenty-third ward and reported full coverage while the page missed one. So:
 *
 *   1. The search is confined to the `<main id="main-content">` ELEMENT — opening tag to closing
 *      tag, both bounds asserted; see `mainRegionOf`, which says exactly what that does and does
 *      not guarantee. The rail renders outside that element, so it is excluded by containment.
 *   2. Inside that region only anchors carrying the index's own `data-testid` count.
 *
 * The testid is per-ward (`ward-index-link-${unit.id}`, fixed 2026-09 — 23 wards previously shared
 * the one literal `"ward-index-link"`, which made `getByTestId('ward-index-link')` ambiguous). The
 * `\1` backreference requires the testid's own id to match the href's, so this scan also catches a
 * ward whose link testid and href silently disagree — a bug the old literal-string match could not
 * even express.
 *
 * `linkCountIn` below is the companion floor: it counts the testid on its own, so a pattern that
 * silently stopped matching anchors reads as a mismatch rather than as a shorter list.
 *
 * Built with `new RegExp` from `ROUTE_PREFIX` rather than written as a literal, the convention this
 * file already uses above: an escape that survives review can still arrive as a different byte.
 */
function wardHrefsIn(markup: string): string[] {
  const main = mainRegionOf(markup);
  const pattern = new RegExp(
    '<a[^>]*href="' + ROUTE_PREFIX + '/ward/([^"/]+)"[^>]*data-testid="ward-index-link-\\1"',
    "g",
  );
  const found: string[] = [];
  for (let match = pattern.exec(main); match !== null; match = pattern.exec(main)) found.push(match[1]);
  return found;
}

/** How many index ward links the main region holds, counted from the testid prefix alone —
 *  independent of the href pattern above, so the two disagreeing is itself the failure. */
function linkCountIn(markup: string): number {
  return (mainRegionOf(markup).match(/data-testid="ward-index-link-[^"]+"/g) ?? []).length;
}

/**
 * The `<main id="main-content">` ELEMENT's own markup — its opening tag through to the first
 * `</main>` after it, end bound included.
 *
 * Both bounds are asserted rather than assumed, and for the same reason: `indexOf` returns -1 when
 * it finds nothing, and a slice taken from -1 — or one left to run to the end of the string —
 * silently widens the scan to markup this region does not own, without failing.
 *
 * What the bounding does and does not guarantee, stated as what the code does. Because the slice is
 * closed at both ends by the element's own tags, anything rendered outside `<main>` — before it or
 * after it — is excluded by CONTAINMENT. Until the end bound existed the exclusion was document
 * order alone: everything from `<main>` onward was returned, and the `ClinicalRail` fell outside
 * only because the component happens to render it first. One reorder would have re-admitted the
 * rail's own seeded ward link, which is the exact false pass this scoping was written to prevent.
 * The one thing here NOT enforced by an assertion is that `<main>` does not nest — it cannot in
 * valid HTML, and this component renders exactly one — so the first `</main>` after the opening tag
 * is its closing tag.
 */
function mainRegionOf(markup: string): string {
  const start = markup.indexOf('<main id="main-content"');
  expect(start, 'the rendered page has no <main id="main-content"> to scope the link scan to').toBeGreaterThan(-1);
  const end = markup.indexOf("</main>", start);
  expect(end, "the rendered page has no </main> to bound the link scan at").toBeGreaterThan(start);
  return markup.slice(start, end);
}

/**
 * Every visible text fragment inside the region the index owns, in document order, trimmed, with
 * the empty ones dropped. Tags and comments are replaced by a boundary rather than deleted, so two
 * neighbouring text nodes stay two fragments instead of running together into a string that would
 * match no allowlist entry. Entities are decoded because the assertions below are about what a
 * reader sees: React writes an apostrophe as `&#x27;`, which carries the digits 2 and 7 and would
 * otherwise trip the digit check on its own.
 */
function renderedCopyIn(markup: string): string[] {
  return mainRegionOf(markup)
    .replace(/<[^>]*>/g, "\n")
    .split("\n")
    .map((fragment) =>
      fragment
        .replace(/&#x27;/g, "'")
        .replace(/&quot;/g, '"')
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&amp;/g, "&")
        .trim(),
    )
    .filter((fragment) => fragment.length > 0);
}

function renderWardIndex(units?: Unit[]): string {
  // `units` passed explicitly as possibly-undefined rather than as a conditional object: the union
  // `{ units: Unit[] } | {}` matches no `createElement` overload, and `undefined` here is exactly
  // what the component treats as "use the provider's live units".
  const children = createElement(WardIndex, { units });
  // eslint-disable-next-line react/no-children-prop -- WardFlowProviderProps requires `children`
  const element = createElement(WardFlowProvider, { initialNow: NOW_ANCHOR, children });
  return renderToStaticMarkup(element);
}

describe("Ward index — every ward in the network has a way in", () => {
  const markup = renderWardIndex();
  const linked = wardHrefsIn(markup);

  it("links every unit the fixture holds, exactly once each — counted from the rendered links", () => {
    const expected = allUnits().map((unit) => unit.id);

    // Non-vacuity floor first. Equality between two empty sets passes, and a page that rendered
    // nothing at all would satisfy every assertion below it.
    expect(expected.length, "the unit fixture is empty — nothing below this line proves anything").toBeGreaterThan(1);
    expect(linked.length, "the ward index rendered no ward links at all").toBeGreaterThan(0);

    // Equality, not containment and not a count: a count survives one ward linked twice while
    // another is missed, and containment survives a page that links every ward plus a unit that
    // does not exist.
    expect([...linked].sort()).toEqual([...expected].sort());
    expect(new Set(linked).size, "a ward is linked more than once").toBe(linked.length);

    // The two independent counts must agree, or the href pattern above has stopped seeing anchors
    // the page is still rendering.
    expect(linkCountIn(markup), "the href scan and the testid count disagree").toBe(linked.length);
  });

  it("the ward route's orphan record quotes the coverage THIS block measures, not a literal beside it", () => {
    // The record carries two figures. The leading "1 of N instances reachable without state" is
    // recomputed by `coverageSentence` and pinned in the dynamic-routes block above. The trailing
    // one is the index's own coverage, which only this block can measure — so it is pinned here,
    // against the links actually read out of the rendered markup. Without this the second figure
    // was decorative: whoever cleared the red on a twenty-fourth ward would edit the checked
    // number and leave the other standing as a false record.
    const record = WARD_DYNAMIC_ROUTE_ORPHANS.get(`${ROUTE_PREFIX}/ward/[unitId]`);
    expect(record, "no WARD_DYNAMIC_ROUTE_ORPHANS entry for the ward route").toBeDefined();
    expect(
      record,
      `the ward route's orphan record does not state the coverage this block measures (${linked.length} of ${WARD_INDEX_COVERED_UNITS})`,
    ).toContain(`${linked.length} of ${WARD_INDEX_COVERED_UNITS}`);
  });

  it("groups the wards under the health services in wardServiceOrder, in that order", () => {
    // The headings, read out of the markup in the order they render. `wardServiceOrder` is the one
    // canonical order and this page must not carry a second copy of it.
    const headings = [...markup.matchAll(/<h2[^>]*>([^<]*)/g)].map((match) => match[1].trim());
    for (const service of wardServiceOrder) {
      expect(headings, `no heading for the health service ${service}`).toContain(service);
    }
    const positions = wardServiceOrder.map((service) => headings.indexOf(service));
    expect(positions, "the service headings do not render in wardServiceOrder").toEqual(
      [...positions].sort((a, b) => a - b),
    );
  });

  it("renders a ward whose site cannot be resolved in an explicit 'not placed' group rather than dropping it", () => {
    // The seeded network has no broken site code, so this state cannot be reached through the live
    // fixture — which is exactly why it is worth a test: a silent drop is invisible until the day it
    // happens. A real unit, given a site code no site carries.
    const units = allUnits();
    const orphaned = { ...units[0], id: "wi-test-unplaced", siteCode: "no-such-site" };
    const withOrphan = renderWardIndex([...units, orphaned]);

    expect(withOrphan).toContain('data-testid="ward-index-unplaced"');
    expect(withOrphan).toContain("Not placed in a health service");
    // The point of the group: the ward is still on the page AND still has its link.
    expect(wardHrefsIn(withOrphan)).toContain("wi-test-unplaced");

    // And it appears exactly once — listed in the not-placed group, never also guessed into a
    // service group.
    expect(wardHrefsIn(withOrphan).filter((id) => id === "wi-test-unplaced").length).toBe(1);

    // The group is absent when nothing is unplaced, so its presence above means something.
    expect(markup).not.toContain('data-testid="ward-index-unplaced"');
  });

  it("each ward's own link testid is unique — no two wards are addressable by the same identifier", () => {
    // The defect this fixes, stated as a test: every `WardLink` used to render the one literal
    // `data-testid="ward-index-link"` for all 23 wards, so `getByTestId('ward-index-link')` was a
    // strict-mode violation with no way to say which ward was meant. Checked here as an exact count
    // of ONE for every unit's own `ward-index-link-${unit.id}` testid — never a floor, and never the
    // total element count, because the total was already correct while the bug was live: 23 `<a>`
    // elements existed, they just all carried the same value. A count-only check would have missed
    // exactly the bug this fixes, which is why the companion test below is a separate assertion
    // rather than folded into this one — a total can stay right while a value collides, and a value
    // can stay unique while the total drifts. Neither check stands in for the other.
    const main = mainRegionOf(markup);
    for (const unit of allUnits()) {
      const needle = `data-testid="ward-index-link-${unit.id}"`;
      const own = main.split(needle).length - 1;
      expect(own, `ward ${unit.id}'s own link testid should appear exactly once, found ${own}`).toBe(1);
    }
  });

  it("the shared 'ward-index-link-' prefix still selects every ward, counted from the live fixture", () => {
    // The collective handle a test asking for "all the ward links" uses — the same
    // `[data-testid^="prefix-"]` shape this codebase already uses elsewhere (`ward-network-card-`,
    // `ward-tracker-row-`, `developer-hub-panel-`, and more) — must resolve to exactly one element
    // per ward: never fewer (a ward silently missing from the page) and never more (a stray element
    // sharing the prefix). The expected figure is read live from `allUnits().length`, never typed as
    // a number beside it — a hard-coded count beside a list that grows is a defect this project has
    // hit more than once tonight.
    expect(linkCountIn(markup)).toBe(allUnits().length);
  });

  it("renders the owner-approved third-edition directory cards with live capacity and filter controls", () => {
    // Owner ruling (2026-09-17): Replaced the historical no-number restraint with the perfected
    // 23-Ward Directory Cards layout showing live capacity indicators and interactive filter ribbons.
    const units = allUnits();
    const liveCopy = renderedCopyIn(markup);

    // Non-vacuity floor: renders the cards, headings, and KPIs
    expect(liveCopy.length).toBeGreaterThan(units.length);

    // Verifies key sections and controls exist
    // v6 (approved Wards mockup, 7 Oct 2026): the hero band carries the statewide counts and one
    // filter card carries service, search, view, status, cohort and order.
    expect(markup).toContain("All wards");
    // Page tops (Josh, 9 Nov 2026): the statewide eyebrow left the hero; its figures carry the scope.
    expect(markup).toContain("Statewide counts");
    expect(markup).toContain("Ward filters");
    // Wave 4 (D-191, ruling 7): the shared bed squares key names "In use" and "Being made ready".
    expect(markup).toContain("Being made ready");
    // Page tops (9 Nov 2026): "Ready now" is the hero's "Ready" figure (wave 4 count label, D-191), and
    // the stale-counts chip is the rail's "Counts to check" list (with the confirmed pill in the hero).
    expect(markup).toContain('data-testid="ward-index-figure-ready"');
    expect(markup).toContain(">Ready<");
    expect(markup).toContain("Counts to check");
    // Owner ruling 2026-09-17: live capacity lives on each directory card; former footer Live-bed sentence removed.

    // All 23 units have their cards with link and capacity details
    for (const unit of units) {
      expect(markup).toContain(`data-testid="ward-index-link-${unit.id}"`);
      expect(markup).toContain(unit.name);
    }
  });
});

/**
 * Task 7 — `WARD_PRIMARY_ACTIONS`, the one-primary-action-per-route contract four lanes read and
 * none may edit. This is the anti-vacuity check the brief demands: iterating the list and checking
 * each entry is well-formed would pass just as happily over three entries as over twenty, so
 * every assertion below is pinned against an INDEPENDENT reference — the real route tree already
 * scanned above, or the twenty-route primary-action list below.
 */
describe("WARD_PRIMARY_ACTIONS — Task 7's one-action-per-route contract", () => {
  /**
   * The routes covered by the third-edition primary-action contract, written out in full rather than derived from
   * `design/third-edition-mockups/` — a doc directory is not source the app ships, and scanning it would
   * make this test depend on filenames nothing here enforces stay in step with the app's own routes.
   * The set is real and measured, not a guess: it includes the `### check.mjs <name>` runs
   * recorded in `design/third-edition-mockups/third-edition-kit/check-output.txt` (command, delays,
   * statistics-community, statistics, capacity, ward, bed-board, search-hub, raise-a-referral,
   * patient-search, community-team, statistics-ward, movement, emergency-department,
   * statistics-emergency-department, patient-now), plus the later Service statistics route that uses
   * the same existing Export the figures action.
   * `handover-third-edition.html` and `design-system-third-edition.html` also exist under that
   * mockups directory but are deliberately absent here: Handover was never a role-adaptive primary
   * action (`ward-chrome-header.tsx`'s `roleAction()` links it as a fixed control regardless of
   * role) and the design-system file is a reference sheet, not a screen.
   *
   * A route arriving here should cost somebody a decision, not a number — the same reasoning this
   * file's own `dynamicRoutes` and `WARD_NAV`'s `exampleOnly` lists already give for writing a list
   * out in full instead of counting it.
   */
  const THIRD_EDITION_MOCKUP_ROUTES: readonly string[] = [
    WARD_HOME_HREF, // Command
    "/bedchart/waiting", // Delays
    "/bedchart/capacity", // Capacity
    "/bedchart/wards", // All wards
    "/bedchart/ward/[unitId]", // Ward
    "/bedchart/ward/[unitId]/answer", // Ward answer
    "/bedchart/board/[unitId]", // Bed board
    "/bedchart/ed/[edId]", // Emergency department
    "/bedchart/movements", // Movements overview
    "/bedchart/movements/[movementId]", // Movement
    "/bedchart/community/[teamId]", // Community team
    "/bedchart/statistics", // Statistics
    "/bedchart/statistics/ward/[unitId]", // Ward statistics
    "/bedchart/statistics/community/[teamId]", // Community team statistics
    "/bedchart/statistics/ed/[edId]", // ED statistics
    "/bedchart/statistics/service/[serviceId]", // Service statistics
    "/bedchart/search", // Patient search
    "/bedchart/people/[patientId]", // Patient
    "/bedchart/hub", // Search hub
    WARD_REFERRAL_INTAKE_HREF, // Raise a referral
  ];

  /** The four routes whose primary "lives in a panel, or is the form's own Send" (brief, verbatim). */
  const NONE_IN_BAR_ROUTES: readonly string[] = [
    "/bedchart/search",
    "/bedchart/people/[patientId]",
    "/bedchart/hub",
    WARD_REFERRAL_INTAKE_HREF,
  ];

  const REFERRAL_MENU_ROUTES: readonly string[] = [
    WARD_HOME_HREF,
    "/bedchart/waiting",
    "/bedchart/capacity",
    "/bedchart/wards",
    "/bedchart/ward/[unitId]",
    "/bedchart/ward/[unitId]/answer",
    "/bedchart/board/[unitId]",
    "/bedchart/ed/[edId]",
    // v10 (10 Oct 2026): New referral is the one header primary on every page, Statistics included;
    // Export the figures moved into the statistics hero.
    "/bedchart/statistics",
    "/bedchart/statistics/community/[teamId]",
    "/bedchart/statistics/ed/[edId]",
    "/bedchart/statistics/service/[serviceId]",
    "/bedchart/statistics/ward/[unitId]",
    // Device audit, 11 Oct 2026 (stable shell): movements and a team page keep New referral too;
    // Record a decision and Contact a team live on those pages, not in the header.
    "/bedchart/movements",
    "/bedchart/movements/[movementId]",
    "/bedchart/community/[teamId]",
  ];

  // Catcher item 4 — the anti-vacuity floor itself. An empty WARD_PRIMARY_ACTIONS and an empty
  // reference list produce an identical (vacuous) pass on every assertion below, so this is
  // checked before any of them are trusted.
  it("is not empty, and neither is the reference route list it is pinned against (anti-vacuity floor)", () => {
    expect(WARD_PRIMARY_ACTIONS.length, "WARD_PRIMARY_ACTIONS is empty").toBeGreaterThan(0);
    expect(THIRD_EDITION_MOCKUP_ROUTES.length, "the third-edition mockup route list is empty").toBeGreaterThan(0);
  });

  // Catcher items 1 and 3 — every third-edition route appears exactly once, nothing else is
  // carried, and no route is duplicated. Checked as three separate, separately-diagnosable
  // failures rather than one combined boolean, because a single `toEqual` on two sorted arrays
  // would report ONLY "not equal" and force a human to diff twenty-item arrays by eye to find
  // which of "missing", "extra", or "duplicated" actually happened.
  it("carries exactly the twenty primary-action routes, each exactly once (both directions)", () => {
    const listedRoutes = WARD_PRIMARY_ACTIONS.map((entry) => entry.route);

    const missing = THIRD_EDITION_MOCKUP_ROUTES.filter((route) => !listedRoutes.includes(route));
    expect(missing, `third-edition route(s) with no WARD_PRIMARY_ACTIONS entry: ${missing.join(", ")}`).toEqual([]);

    const extra = listedRoutes.filter((route) => !THIRD_EDITION_MOCKUP_ROUTES.includes(route));
    expect(
      extra,
      `WARD_PRIMARY_ACTIONS route(s) not among the twenty primary-action routes: ${extra.join(", ")}`,
    ).toEqual([]);

    const counts = new Map<string, number>();
    for (const route of listedRoutes) counts.set(route, (counts.get(route) ?? 0) + 1);
    const duplicated = [...counts.entries()].filter(([, count]) => count > 1).map(([route]) => route);
    expect(duplicated, `route(s) listed more than once in WARD_PRIMARY_ACTIONS: ${duplicated.join(", ")}`).toEqual([]);

    expect(listedRoutes.length, "WARD_PRIMARY_ACTIONS should carry exactly twenty entries").toBe(20);
  });

  // "The routes named match the real route list rather than a hand-copy" — every route named in
  // WARD_PRIMARY_ACTIONS is checked against `staticRoutes`/`dynamicRoutes`, both derived by walking
  // the real filesystem earlier in this file, never against a second hand-typed array of hrefs.
  it("every WARD_PRIMARY_ACTIONS route resolves to a real BedChart route, never a hand-copy", () => {
    const unresolved = WARD_PRIMARY_ACTIONS.filter(
      (entry) => !staticRoutes.includes(entry.route) && !dynamicRoutes.includes(entry.route),
    ).map((entry) => entry.route);
    expect(unresolved, `WARD_PRIMARY_ACTIONS route(s) matching no real route: ${unresolved.join(", ")}`).toEqual([]);
  });

  // Catcher item 2 — the point of the task. Each of the four routes must carry an EXPLICIT "none",
  // not merely be absent from the list, or a forgotten screen and a deliberate one look identical.
  it("lists all four 'none in the bar' routes with an explicit none, not an absence", () => {
    expect(NONE_IN_BAR_ROUTES.length).toBe(4);
    for (const route of NONE_IN_BAR_ROUTES) {
      const entry = WARD_PRIMARY_ACTIONS.find((candidate) => candidate.route === route);
      expect(entry, `${route} has no WARD_PRIMARY_ACTIONS entry at all — absence is not "none"`).toBeDefined();
      expect(entry?.action.kind, `${route} does not carry an explicit "none"`).toBe("none");
    }
  });

  // The brief's table, checked row by row: every route carries the kind (and label) its row names,
  // and no other route does. A count-only check ("four are none-kind") would pass with the wrong
  // four; this pins the exact set for every kind, not just "none".
  it("assigns each action kind to exactly the routes the brief's table names, with the brief's own wording", () => {
    const routesOfKind = (kind: string) =>
      WARD_PRIMARY_ACTIONS.filter((entry) => entry.action.kind === kind)
        .map((entry) => entry.route)
        .sort();

    expect(routesOfKind("new-referral")).toEqual([...REFERRAL_MENU_ROUTES].sort());
    expect(routesOfKind("record-decision")).toEqual([]);
    expect(routesOfKind("contact-team")).toEqual([]);
    // v10: no route carries Export the figures in the header any more (it lives in the statistics
    // hero). The kind stays in the union and the bar still renders it (ward-primary-action tests).
    expect(routesOfKind("export-figures")).toEqual([]);
    expect(routesOfKind("none")).toEqual([...NONE_IN_BAR_ROUTES].sort());

    for (const entry of WARD_PRIMARY_ACTIONS) {
      if (entry.action.kind === "none") continue;
      const expectedLabel = {
        "new-referral": "New referral",
        "record-decision": "Record a decision",
        "contact-team": "Contact a team",
        "export-figures": "Export the figures",
      }[entry.action.kind];
      expect(entry.action.label, `${entry.route}'s label does not match the brief's wording`).toBe(expectedLabel);
    }
  });

  // Catcher item 5 — every New referral menu entry's href is produced by `raiseReferralHref`,
  // proven by recomputing the real function right here and comparing exactly, never by matching a
  // literal this file typed (a hand-typed href that merely LOOKS right would pass a shape-only
  // check just as easily).
  it("builds every New referral menu href through raiseReferralHref, proven by recomputing it", () => {
    /*
     * 8 Oct 2026 (Josh): the menu names where the referral GOES — the slide-out's first choice,
     * "Refer to" Ward / Community / ED — in that order. It used to name where it came from; the
     * owner's 2026-09-11 ruling that there is no GP source still holds for `source`, which this
     * menu no longer sends at all.
     *
     * ⚠️ The count is asserted as well as the members on purpose: a members check alone stays green
     * if a fourth entry is added.
     */
    expect(WARD_NEW_REFERRAL_MENU.length).toBe(3);
    expect(WARD_NEW_REFERRAL_MENU.map((entry) => entry.destination)).toEqual(["ward", "community", "ed"]);
    expect(WARD_NEW_REFERRAL_MENU.map((entry) => entry.label)).toEqual(["To a ward", "To community", "To an ED"]);

    for (const entry of WARD_NEW_REFERRAL_MENU) {
      expect(entry.href, `${entry.destination}'s href does not match raiseReferralHref's own output`).toBe(
        raiseReferralHref({ refer: entry.destination }),
      );
      // The shape, independently of the recompute above: every href names its own destination as a
      // query parameter, and no source — this is what the slide-out reads back off the link.
      const query = new URLSearchParams(entry.href.split("?")[1] ?? "");
      expect(query.get("refer"), `${entry.href} does not carry refer=${entry.destination}`).toBe(entry.destination);
      expect(query.has("source"), `${entry.href} names a source the menu does not know`).toBe(false);
      expect(entry.href.split("?")[0]).toBe(WARD_REFERRAL_INTAKE_HREF);
    }

    // One shared menu object, not independent copies that could drift apart — every
    // "New referral" route entry points at the very same array.
    const referralEntries = WARD_PRIMARY_ACTIONS.filter((entry) => entry.action.kind === "new-referral");
    expect(referralEntries.length).toBe(16); // 8 + five statistics routes (v10) + movements x2 and team (audit, 11 Oct)
    for (const entry of referralEntries) {
      if (entry.action.kind !== "new-referral") continue;
      expect(entry.action.menu, `${entry.route}'s New referral menu is not the shared WARD_NEW_REFERRAL_MENU`).toBe(
        WARD_NEW_REFERRAL_MENU,
      );
    }
  });
});

/**
 * `resolveWardPrimaryAction` — the D-16 seam (`docs/history/archive/dated-notes/owner-decisions-2026-09-1x.md`).
 * `WardBarMount` (`shell/ward-bar.tsx`) is the one caller today, resolving `usePathname()` against
 * this exact list; these tests exercise the pure function directly rather than through a rendered
 * component, so a failure here names the lookup rather than a DOM assertion two layers away from it.
 */
describe("resolveWardPrimaryAction — D-16's pathname-to-action lookup", () => {
  it("resolves every static WARD_PRIMARY_ACTIONS route to its own recorded action, by exact match", () => {
    for (const entry of WARD_PRIMARY_ACTIONS) {
      if (entry.route.includes("[")) continue;
      expect(resolveWardPrimaryAction(entry.route), `${entry.route} did not resolve to its own action`).toEqual(
        entry.action,
      );
    }
  });

  it("resolves a concrete instance of every dynamic WARD_PRIMARY_ACTIONS route to its own action", () => {
    const concreteInstances: Array<[string, string]> = [
      ["/bedchart/ward/[unitId]", "/bedchart/ward/rph-adult-secure"],
      ["/bedchart/ward/[unitId]/answer", "/bedchart/ward/rph-adult-secure/answer"],
      ["/bedchart/board/[unitId]", "/bedchart/board/rph-adult-secure"],
      ["/bedchart/ed/[edId]", "/bedchart/ed/peel-ed"],
      ["/bedchart/movements/[movementId]", "/bedchart/movements/mv-0001"],
      ["/bedchart/community/[teamId]", "/bedchart/community/some-team"],
      ["/bedchart/people/[patientId]", "/bedchart/people/pt-0001"],
      ["/bedchart/statistics/ward/[unitId]", "/bedchart/statistics/ward/rph-adult-secure"],
      ["/bedchart/statistics/community/[teamId]", "/bedchart/statistics/community/some-team"],
      ["/bedchart/statistics/ed/[edId]", "/bedchart/statistics/ed/peel-ed"],
      ["/bedchart/statistics/service/[serviceId]", "/bedchart/statistics/service/North%20Metro"],
    ];
    // Anti-vacuity: every dynamic WARD_PRIMARY_ACTIONS route has a concrete instance listed above,
    // and vice versa — a route added to the list with no fixture here would otherwise pass this
    // test having exercised nothing for it.
    const dynamicRoutes = WARD_PRIMARY_ACTIONS.filter((entry) => entry.route.includes("[")).map((entry) => entry.route);
    expect(concreteInstances.map(([route]) => route).sort()).toEqual([...dynamicRoutes].sort());

    for (const [route, concretePath] of concreteInstances) {
      const entry = WARD_PRIMARY_ACTIONS.find((candidate) => candidate.route === route)!;
      expect(resolveWardPrimaryAction(concretePath), `${concretePath} did not resolve ${route}'s own action`).toEqual(
        entry.action,
      );
    }
  });

  it("never matches a bracket-shaped segment in the dynamic matcher, nor a wrong-length path under the same prefix", () => {
    // A bracket-shaped segment in the ID position ("[teamId]" where a real id belongs) is not a
    // real path segment — a lookup that matched it by accident would also match "[anything]" the
    // app never navigates to. This pathname does not equal any LISTED route exactly (that would be
    // "board/[unitId]"), so it can only resolve — or fail to — through the dynamic matcher.
    expect(resolveWardPrimaryAction("/bedchart/board/[teamId]")).toBeUndefined();
    // One segment short of the dynamic route (no id at all) must not match either.
    expect(resolveWardPrimaryAction("/bedchart/ward")).toBeUndefined();
    // One segment too many must not match — this is what stops `ward/[unitId]` swallowing a route
    // that happens to start with the same prefix, e.g. a hypothetical nested detail page.
    expect(resolveWardPrimaryAction("/bedchart/ward/rph-adult-secure/extra")).toBeUndefined();
  });

  it("returns undefined for a route this list does not cover at all — the same absence as an explicit none", () => {
    // Handover is a real Ward Flow route, and deliberately NOT one of the primary-action
    // routes WARD_PRIMARY_ACTIONS covers (this list's own header comment names it explicitly).
    expect(resolveWardPrimaryAction("/bedchart/handover")).toBeUndefined();
    expect(resolveWardPrimaryAction("/not/a/real/bedchart/route/at/all")).toBeUndefined();
  });

  it("tolerates a single trailing slash, matching wardPlaceFor's own tolerance", () => {
    expect(resolveWardPrimaryAction("/bedchart/statistics/")).toEqual({
      kind: "new-referral",
      label: "New referral",
      menu: WARD_NEW_REFERRAL_MENU,
    });
  });
});
