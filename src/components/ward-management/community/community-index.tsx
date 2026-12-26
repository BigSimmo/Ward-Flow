"use client";

import { useAddressChips, useAddressFilter, useAddressPick } from "@/components/ward-management/ward-url-state";
import { fieldsMatchEveryWord } from "@/components/ward-management/search/search-text";
import { areCharacterShortcutsEnabled } from "@/components/ward-management/shell/ward-character-shortcuts";

import { wardScrollBehavior } from "@/components/ward-management/ward-scroll";
import { clockZoneLabel, demoDayZero, formatSheetMoment } from "@/components/ward-management/ward-clock";
import { useClockZoneLabel } from "@/components/ward-management/use-clock-zone-label";
import { useOptionalWardFlowSelect, useWardClock } from "@/components/ward-management/ward-flow-provider";
import Link from "next/link";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  ArrowRight,
  ChevronRight,
  Download,
  FileText,
  History,
  Info,
  Map as MapIcon,
  MapPin,
  Plus,
  Users,
  X,
} from "lucide-react";

import {
  BarList,
  Button,
  Card,
  CardBody,
  CardHead,
  Drawer,
  FilterChip,
  FolderTabs,
  Hero,
  HeroFigures,
  HeroQuickChips,
  HeroTop,
  SearchField,
  cx,
  folderTabClasses,
  heroChipClassName,
  Icon,
  GroupHead,
  Segmented,
  Select,
  SrOnly,
  StatusGlyph,
  buttonClass,
  tableClasses,
  useIsPhone,
  type BarListRow,
} from "@/components/wf";
import {
  COMMUNITY_TEAM_PAGES,
  communityTeamSlug,
  type CommunityTeam,
} from "@/components/ward-management/community/community-derivations";
import { communityTeamHref } from "@/components/ward-management/shell/ward-facade";
import { PLACES_CATCHMENTS_HREF, PLACES_HREF } from "@/components/ward-management/hub/places-hrefs";
import topTitle from "@/components/ward-management/shell/page-top-title.module.css";
import {
  communityNameCollisions,
  communityNamesInCollisions,
  type CommunityNameCollision,
} from "@/components/ward-management/community/community-vocabulary";
import { createBrowserStore } from "@/lib/client-store-factory";
import { ignoreUnavailableActivation } from "@/components/ui-primitives";
import { WardPrototypeFooter } from "@/components/ward-management/shell/ward-prototype-footer";
import { mapClinicToServiceAndHospital } from "@/components/ward-management/tools/ward-catchment-mapping";
import { S2015_CATCHMENT_ROWS, parseFollowUpClinicSet } from "@/components/ward-management/ward-catchment";
import { downloadCsv } from "@/components/ward-management/statistics/statistics-csv";

import guideStyles from "./community-guide.module.css";
import styles from "./community-index.module.css";
import { PageLiveChip, usePageLive } from "@/components/ward-management/ward-page-live";
import { recordSuburbLookup, useRecentSuburbs } from "./community-recent-suburbs";
import { SuburbLookupCard } from "./community-suburb-lookup-card";

/**
 * THE COMMUNITY TEAM INDEX — the front door to `community/[teamId]`.
 *
 * **Why it exists.** That dynamic route serves one page per team in `COMMUNITY_TEAM_PAGES`, and
 * before this page existed **nothing linked to it from anywhere a person could get to**.
 * `community-screen.tsx` once rendered an "Other community teams" switcher (cut in the last audit)
 * that linked every team but the one you were looking at, which only helped somebody already standing
 * on a team page — and the way onto a team page was to type its address. Every one of those pages had a single entry condition,
 * and that condition was knowing a URL. This page is what closes that.
 *
 * ⚠️ **NO COUNT OF TEAMS IS WRITTEN INTO THIS COMMENT, AND THAT IS DELIBERATE.** An earlier draft
 * named the size of the derived list, in words, more than once. It was true the day it was written,
 * it is a property of the seed rather than of this page, and nothing would have gone red when the
 * seed changed — the exact class of sentence `statistics-derivations.ts` records as having falsified
 * itself silently four times on one paragraph. The list is derived, so the derivation is the only
 * honest answer to "how many"; a count that is RENDERED from live state is fine, and a count typed
 * into prose is the defect. `tests/ward-community-index.test.ts` scans this comment for a numeral
 * or a spelled-out count and records why the size pin belongs to the fixture's own suite, not here.
 *
 * ⚠️ **THE INDEX'S OWN REACHABILITY IS THE POINT, NOT A DETAIL.** An index that links every derived
 * team confers none of that reachability on any of them unless the index is itself reachable.
 * Reachability is transitive: a page that is not itself reachable passes none of it on to what it
 * links. This page's own reachability is no longer in question — it is registered in `ward-nav.ts`'s
 * `WARD_NAV` list under the id "community", and the root rail renders that entry.
 * `tests/ward-community-index.dom.test.tsx` proves it, as an ordinary passing assertion now rather
 * than the inverted `it.fails` tripwire it started life as; that test's own comment records why the
 * response to a tripwire going red is to delete the `.fails`, and never to bring it back.
 *
 * ⚠️ **ONE FLAT, ALPHABETICAL LIST. THE ABSENCE OF GROUPING IS ENFORCED BY THE TYPE, AND THE PAGE
 * SAYS SO OUT LOUD.** `CommunityTeam` is `{ id, name }` and nothing else, and
 * `community-derivations.ts` records that the missing `region` field is "enforcement rather than
 * tidying: a screen cannot fall back to region-derived membership if no team here knows a region".
 * The region-keyed `COMMUNITY_TEAMS` table in `ward-teams.ts` is deliberately not read by this hub,
 * for the same reason, and is not read here either. `id` is a slug derived from `name`, so it is not
 * an independent field to group on. That leaves exactly two ways to render a grouped index: read a
 * table this code is barred from, or invent a category — and an invented category on this prototype
 * reads to a coordinator as a real one. The gateway redesign below breaks this same flat list into
 * letter-headed sections with a jump rail, which is presentation over the alphabet, not a category:
 * every team still reaches the page by name alone, and the letter it lands under is read off that
 * same name rather than assigned by anything this page invented.
 *
 * So the page states, in its own copy rather than only in this comment, that the teams are listed
 * alphabetically **because the record holds a name and nothing else to group by**. That sentence is
 * the honest version of the grouping that was asked for. Two chats recommended grouping by health
 * service before anybody read the type; the sentence is the record of what reading it settled.
 *
 * **Deliberately not a second caseload board.** No count of people, no discharges, no waiting
 * figure, nothing this page renders answers a question a team's own page already answers. That is
 * `ward-index.tsx`'s ruling applied here verbatim: "Two surfaces answering one question in wording
 * that can drift is this project's most reliable defect." A team's name and a link cannot drift
 * against a figure, because neither is a figure.
 *
 * **Enumerated, never listed.** The teams come from `COMMUNITY_TEAM_PAGES`, which derives from the
 * referral picker's own vocabulary — a team reaches this page by appearing in the catchment source
 * and by nothing else. A hand-written list of teams here would be a second home for that vocabulary
 * and would silently disagree with it the first time the source document is replaced.
 *
 * **A client component.** It used to need no hooks; the gateway redesign below added live search,
 * jump-navigation and a localStorage-backed recent list, all of which are hooks, so this boundary is
 * now doing double duty rather than an unused formality.
 *
 * ⚠️ **AND IT USED TO BE DOING A JOB IT NO LONGER HAS TO.** The team-href builder lived in
 * `community-screen.tsx`, which is `"use client"` — and every export of a client module reaches a
 * Server Component as a client *reference* rather than as a callable function, so a server component
 * calling it would typecheck, pass every unit test, and throw on the first real request. That is why
 * the boundary here used to move rather than the builder. `communityTeamHref` now
 * lives in
 * `shell/ward-facade.ts`, which carries no client directive at all, so the constraint is gone and
 * this file stays a client component for its own hooks alone. **The lesson is not gone with it:** a
 * shared builder must never be defined inside a `"use client"` module, which is why the facade's own
 * header forbids that file ever acquiring the directive. (No date is cited here on purpose — this
 * comment is scanned for numerals, because a figure typed into prose is a claim nothing re-checks.)
 */

/**
 * THE V6 REBUILD, 7 October 2026 — `design/pages-v6/Community.png` and its state shots. The page
 * keeps the gateway's rules and changes its frame: one hero band names the page and counts what the
 * record holds; the A to Z card lists every team with its health service and how many catchment
 * suburbs name it; the side column looks a suburb up, sets names that read alike side by side and
 * counts teams by service.
 *
 * ⚠️ **THIS PAGE STILL COMPUTES NO "READS ALIKE" GROUPING OF ITS OWN.** Every marker, family and
 * count reads `communityNameCollisions()` and `communityNamesInCollisions()` from
 * `community-vocabulary.ts`. The suburb lookup is the one shared card (`community-suburb-lookup-card.tsx`,
 * D-91): it reads `lookupCatchment()`, takes a suburb, alias or postcode, and states its own note
 * when a suburb is contested, unreviewed or unknown; it never picks a team for a reader.
 *
 * **A row carries catchment facts and nothing about people.** The service code comes from the
 * catchment resolver's mapping and the suburb figure from the catchment rows. Neither is a count
 * of people, a discharge or a follow-up, so the page is still a way in, not a caseload.
 *
 * **Left out, because the record cannot support it:** a nearest emergency department per team (the
 * catchment table's hospital column is stale by the owner's ruling and is not carried), times on the
 * recently opened strip (the strip stores names only), and a selected-team bar with a "Refer to this
 * team" action (the referral form takes no team from its address).
 */
/*
 * #8 (audit two, 27 Nov 2026): the filter tabs say North, South, East, WACHS (then CAHS and Private,
 * the order every service filter uses, where a page has them; no community team maps to either), and
 * the long names stay in group heads (`label`, read by Statistics Teams).
 */
export const COMMUNITY_SERVICE_OPTIONS = [
  { value: "all", label: "All", short: "All" },
  { value: "NMHS", label: "North Metro (NMHS)", short: "North" },
  { value: "EMHS", label: "East Metro (EMHS)", short: "East" },
  { value: "SMHS", label: "South Metro (SMHS)", short: "South" },
  { value: "WACHS", label: "Country Health (WACHS)", short: "WACHS" },
] as const;

type ServiceFilter = (typeof COMMUNITY_SERVICE_OPTIONS)[number]["value"];
const TEAM_PANES = ["az", "suburb", "alike", "services"] as const;
const TEAM_MARKS = ["alike", "shared"] as const;
const toggled = <T,>(current: ReadonlySet<T>, id: T): ReadonlySet<T> =>
  new Set(current.has(id) ? [...current].filter((entry) => entry !== id) : [...current, id]);
const COMMUNITY_SERVICES: readonly ServiceFilter[] = COMMUNITY_SERVICE_OPTIONS.map((option) => option.value);

/** The bar label for each service on "Teams by service", read from the options above. */
const SERVICE_BAR_LABEL: Record<Exclude<ServiceFilter, "all">, string> = {
  NMHS: "North Metro, NMHS",
  SMHS: "South Metro, SMHS",
  EMHS: "East Metro, EMHS",
  WACHS: "Country, WACHS",
};

/** The same key `communityTeamOptions()` folds spellings with: case, whitespace and punctuation. */
function clinicKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, " ")
    .trim();
}

type TeamFacts = { service: string; suburbs: number };

/**
 * What the team search reads for one team: its name, service labels, suburbs and their postcodes,
 * each its own field. Kept apart so a number matches within one postcode: joined into one string,
 * the digits ran together and "626" matched a team covering 6062 and 6063 (A1 finding, 31 Oct 2026).
 */
export function communityTeamSearchFields(
  teamName: string,
  suburbs: readonly string[],
  postcodesBySuburb: ReadonlyMap<string, ReadonlySet<string>>,
): string[] {
  const mapping = mapClinicToServiceAndHospital(teamName);
  const postcodes = suburbs.flatMap((suburb) => [...(postcodesBySuburb.get(suburb) ?? [])]);
  return [teamName, mapping.code, mapping.name, mapping.displayName, ...suburbs, ...postcodes].filter(
    (field): field is string => Boolean(field),
  );
}

export function CommunityIndex({
  teams = COMMUNITY_TEAM_PAGES,
  inPlaces: inPlacesProp = false,
  pageSwitch,
  heroTabs,
  findRow = true,
  initialQuery = "",
  onQueryChange,
  findView = "teams",
}: {
  teams?: readonly CommunityTeam[];
  /** Find (mock-up): Suburbs is the lookup and Read alike; Community teams is the A to Z. */
  findView?: "suburbs" | "teams";
  /**
   * Find (mock-up, 26 Nov 2026): the Find tabs take the Places switch's place in this page's tab row.
   * Everything else reads as inside Places (the header's New referral is the one way in).
   */
  pageSwitch?: ReactNode;
  /** Find (mock-up): the Find tabs, drawn at the top of the hero. */
  heroTabs?: ReactNode;
  /** Find: false when the tab row would hold only an empty pins strip; the row is then not drawn. */
  findRow?: boolean;
  /** Find: words carried from another tab's search box. */
  initialQuery?: string;
  /** Find: the search box's words, handed back so the next tab can carry them. */
  onQueryChange?: (query: string) => void;
  /**
   * PL1 (Josh, 3 Nov 2026): rendered as the Catchments tab of Places. The band then carries the
   * Places switch, and the recently opened teams move to its right-hand side.
   */
  inPlaces?: boolean;
}) {
  const inPlaces = inPlacesProp || pageSwitch !== undefined;
  // Sorted here rather than trusted from upstream: this page makes the alphabetical claim in its own
  // copy, so it holds the sort itself. The id tie-break keeps the order total.
  const allTeams = useMemo(
    () => [...teams].sort((left, right) => left.name.localeCompare(right.name) || left.id.localeCompare(right.id)),
    [teams],
  );

  const boardDayZero = useOptionalWardFlowSelect("dayZero")?.dayZero;
  const zone = useClockZoneLabel();
  const boardNow = useWardClock(Number.NaN);

  // One call to the shared derivation, indexed by name for each row's marker.
  const collisionByName = useMemo(() => {
    const map = new Map<string, CommunityNameCollision>();
    for (const collision of communityNameCollisions()) {
      for (const entry of collision.names) map.set(entry.name, collision);
    }
    return map;
  }, []);

  // The family card is deliberately NOT scoped to the `teams` prop: it is the same derivation
  // whichever subset a caller renders, so an override to `[]` still gets the real families.
  const familyGroups = useMemo(() => communityNameCollisions(), []);

  // Suburbs per clinic key, from the catchment rows. Feeds search, the row figure, the lookup and
  // the side-by-side families, so all four read one map.
  const suburbsByClinicKey = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const row of S2015_CATCHMENT_ROWS) {
      for (const clinic of parseFollowUpClinicSet(row.followUpClinicVerbatim)) {
        const key = clinicKey(clinic);
        if (!key) continue;
        const set = map.get(key) ?? new Set<string>();
        set.add(row.suburb);
        map.set(key, set);
      }
    }
    return map;
  }, []);

  const factsFor = useCallback(
    (name: string): TeamFacts => ({
      service: mapClinicToServiceAndHospital(name).code,
      suburbs: suburbsByClinicKey.get(clinicKey(name))?.size ?? 0,
    }),
    [suburbsByClinicKey],
  );

  const teamFacts = useMemo(() => {
    const map = new Map<string, TeamFacts>();
    for (const team of allTeams) map.set(team.name, factsFor(team.name));
    return map;
  }, [allTeams, factsFor]);

  // Suburb names, their postcodes and service labels, so search matches what the box promises
  // ("Team, suburb or postcode"), not only names. Postcodes added 31 Oct 2026.
  const teamSearchHaystack = useMemo(() => {
    const postcodesBySuburb = new Map<string, Set<string>>();
    for (const row of S2015_CATCHMENT_ROWS) {
      if (!row.postcode) continue;
      const bucket = postcodesBySuburb.get(row.suburb) ?? new Set<string>();
      bucket.add(row.postcode);
      postcodesBySuburb.set(row.suburb, bucket);
    }
    const map = new Map<string, string[]>();
    for (const team of allTeams) {
      const suburbs = [...(suburbsByClinicKey.get(clinicKey(team.name)) ?? [])];
      map.set(team.name, communityTeamSearchFields(team.name, suburbs, postcodesBySuburb));
    }
    return map;
  }, [allTeams, suburbsByClinicKey]);

  const teamByKey = useMemo(() => {
    const map = new Map<string, CommunityTeam>();
    for (const team of allTeams) map.set(clinicKey(team.name), team);
    return map;
  }, [allTeams]);

  const [query, setQuery] = useState(initialQuery);
  useEffect(() => {
    onQueryChange?.(query);
  }, [query, onQueryChange]);
  const [serviceFilter, setServiceFilter] = useAddressFilter<ServiceFilter>("service", COMMUNITY_SERVICES, "all");
  const [marks, setMarks] = useAddressChips("chips", TEAM_MARKS);
  const alikeOnly = marks.has("alike");
  /** Hero chip: highlight the teams a suburb row names together with another team. */
  const sharedSuburbOnly = marks.has("shared");
  const [familyIndex, setFamilyIndex] = useState(0);
  const [drawerOpen, setDrawerOpen] = useState(false);
  /** Phone (v10): A to Z, Suburb, Alike and Services are one tap apart. */
  const isPhone = useIsPhone();
  const [pickedPane, setPhonePane] = useAddressPick("pane", TEAM_PANES);
  const phonePane = pickedPane ?? (pageSwitch !== undefined && findView === "teams" ? "az" : "suburb");

  // `useSyncExternalStore` through `createBrowserStore`: the recent list lives in localStorage, and
  // a server render (and `renderToStaticMarkup` in tests) sees the empty server snapshot.
  const storedRecentNames = useRecentTeamNames();
  // Audit three #65: the lookup's picks become the suburbs last looked up on this device, once any are.
  // A suburb is recorded after the words have rested on one known suburb for a moment, by its document
  // spelling only (community-recent-suburbs.ts).
  const recentSuburbs = useRecentSuburbs();
  const live = usePageLive();
  useEffect(() => {
    if (!query.trim()) return;
    const timer = window.setTimeout(() => recordSuburbLookup(query), 900);
    return () => window.clearTimeout(timer);
  }, [query]);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const drawerTriggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    /*
     * ⚠️ **`stopPropagation()` IS LOAD-BEARING, NOT DEFENSIVE.** `WardGlobalSearch` binds the same
     * "/" shortcut on `window`, and a keydown bubbles from `document` to `window` afterwards, so
     * without this call the header's handler refocused its own input a moment later. This page's
     * own field owns "/" on this page, which is what its "/" hint promises.
     */
    function handleKeyDown(event: KeyboardEvent) {
      if (!areCharacterShortcutsEnabled() || event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey)
        return;
      if (document.activeElement === searchInputRef.current) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      searchInputRef.current?.focus();
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, []);

  // A row's marker selects that row's family on the side-by-side card and brings the card into view.
  const openFamily = useCallback(
    (collision: CommunityNameCollision) => {
      const index = familyGroups.findIndex((family) => family.names[0]?.name === collision.names[0]?.name);
      if (index >= 0) setFamilyIndex(index);
      const card = document.getElementById(FAMILY_CARD_ID);
      if (!card) return;
      card.scrollIntoView?.({ behavior: wardScrollBehavior(), block: "start" });
    },
    [familyGroups],
  );

  // `document.getElementById` rather than a ref map: which letters exist depends on the filters.
  const jumpToLetter = useCallback((letter: string) => {
    const heading = document.getElementById(letterHeadingId(letter));
    if (!heading) return;
    heading.scrollIntoView?.({ behavior: wardScrollBehavior(), block: "start" });
    heading.focus({ preventScroll: true });
  }, []);

  // One source-validated recent list feeds the strip, so a renamed or removed name never shows.
  const recentNames = useMemo(() => {
    const known = new Set(allTeams.map((team) => team.name));
    return storedRecentNames.filter((name) => known.has(name));
  }, [allTeams, storedRecentNames]);

  const normalizedQuery = query.trim().toLowerCase();

  // Suburbs whose own catchment row names two or more teams, and the teams those rows name.
  const sharedSuburbs = useMemo(() => {
    const suburbs = new Set<string>();
    const teams = new Set<string>();
    for (const row of S2015_CATCHMENT_ROWS) {
      const clinics = parseFollowUpClinicSet(row.followUpClinicVerbatim);
      if (clinics.length < 2) continue;
      suburbs.add(row.suburb.toLowerCase());
      for (const clinic of clinics) {
        const team = teamByKey.get(clinicKey(clinic));
        if (team) teams.add(team.name);
      }
    }
    return { suburbs: suburbs.size, teams };
  }, [teamByKey]);

  // v10 rule 5: filters highlight and dim. Every team name stays in the A to Z, in place.
  const filteredTeams = useMemo(
    () =>
      allTeams.filter((team) => {
        if (serviceFilter !== "all" && teamFacts.get(team.name)?.service !== serviceFilter) return false;
        if (alikeOnly && !collisionByName.has(team.name)) return false;
        if (sharedSuburbOnly && !sharedSuburbs.teams.has(team.name)) return false;
        if (normalizedQuery) {
          const fields = teamSearchHaystack.get(team.name) ?? [team.name];
          if (!fieldsMatchEveryWord(normalizedQuery, fields)) return false;
        }
        return true;
      }),
    [
      allTeams,
      serviceFilter,
      alikeOnly,
      sharedSuburbOnly,
      sharedSuburbs,
      teamFacts,
      collisionByName,
      teamSearchHaystack,
      normalizedQuery,
    ],
  );
  const matchingNames = useMemo(() => new Set(filteredTeams.map((team) => team.name)), [filteredTeams]);

  const grouped = useMemo(() => {
    const map = new Map<string, CommunityTeam[]>();
    for (const team of allTeams) {
      const letter = team.name.charAt(0).toUpperCase();
      const bucket = map.get(letter);
      if (bucket) bucket.push(team);
      else map.set(letter, [team]);
    }
    return map;
  }, [allTeams]);

  const serviceCounts = useMemo(() => {
    const counts = new Map<string, { teams: number; alike: number }>();
    for (const team of allTeams) {
      const service = teamFacts.get(team.name)?.service ?? "";
      const entry = counts.get(service) ?? { teams: 0, alike: 0 };
      entry.teams += 1;
      if (collisionByName.has(team.name)) entry.alike += 1;
      counts.set(service, entry);
    }
    return counts;
  }, [allTeams, teamFacts, collisionByName]);

  const alikeTeamCount = useMemo(
    () => allTeams.filter((team) => collisionByName.has(team.name)).length,
    [allTeams, collisionByName],
  );

  // Distinct suburbs whose catchment row names at least one team on this page.
  const suburbsMapped = useMemo(() => {
    const suburbs = new Set<string>();
    for (const row of S2015_CATCHMENT_ROWS) {
      if (parseFollowUpClinicSet(row.followUpClinicVerbatim).some((clinic) => teamByKey.has(clinicKey(clinic)))) {
        suburbs.add(row.suburb.toLowerCase());
      }
    }
    return suburbs.size;
  }, [teamByKey]);

  const filtersActive = query.trim() !== "" || serviceFilter !== "all" || alikeOnly || sharedSuburbOnly;

  function resetFilters() {
    setQuery("");
    setServiceFilter("all");
    setMarks(() => new Set());
  }

  // "Show in list" clears the filters first; the focus waits a tick so the row has rendered.
  function showInList(team: CommunityTeam) {
    resetFilters();
    window.setTimeout(() => {
      const link = document.getElementById(teamRowId(team.id))?.querySelector("a");
      if (!(link instanceof HTMLElement)) return;
      link.scrollIntoView?.({ behavior: wardScrollBehavior(), block: "center" });
      link.focus({ preventScroll: true });
    }, 0);
  }

  function exportTeamList() {
    // The board's time, as every other export is stamped (time audit D8). Outside a provider there is
    // no board, so the device's own Perth time stands in, and that is real Perth time: AWST (F-113).
    const onBoard = boardDayZero instanceof Date && Number.isFinite(boardNow);
    const dayZero = onBoard ? boardDayZero : demoDayZero(new Date());
    const at = onBoard ? boardNow : Math.floor((Date.now() - dayZero.getTime()) / 60_000);
    const lines: (string | number)[][] = [["Team", "Health service", "Catchment suburbs", "Similar names"]];
    for (const team of allTeams) {
      const facts = teamFacts.get(team.name);
      lines.push([team.name, facts?.service ?? "", facts?.suburbs ?? 0, collisionByName.has(team.name) ? "Yes" : "No"]);
    }
    downloadCsv("bedchart-synthetic-community-team-list.csv", lines, {
      asAt: formatSheetMoment(at, dayZero, { includeYearAndZone: true, zone: onBoard ? zone : clockZoneLabel(true) }),
      scope: "Community team directory; all teams",
      period: "Reference directory at export time; not a clinical snapshot",
    });
  }

  const serviceItems = COMMUNITY_SERVICE_OPTIONS.map((option) => ({
    id: option.value,
    label: option.short,
    count: option.value === "all" ? allTeams.length : (serviceCounts.get(option.value)?.teams ?? 0),
  }));

  const recentStrip =
    recentNames.length > 0 ? (
      <section className={styles.recentStrip} aria-label="Recently opened">
        <span className={styles.recentLabel}>
          <Icon icon={History} size={14} />
          Recently opened
        </span>
        {recentNames.map((name) => {
          const team = teamRef(name);
          return (
            <Link
              key={team.id}
              className={buttonClass({ variant: "onHero", size: "sm" })}
              href={communityTeamHref(team)}
              data-testid="community-gateway-recent-link"
              onClick={() => recordVisit(name)}
            >
              {name}
            </Link>
          );
        })}
      </section>
    ) : null;

  const teamsFind = pageSwitch !== undefined && findView === "teams";
  const resultLine = (
    <p
      className={cx(styles.resultLine, teamsFind && styles.resultLineEnd)}
      aria-live="polite"
      data-testid="community-gateway-result-line"
    >
      {/* Core pages review: the count shows only when a filter narrows it; the title already says 64. */}
      {filtersActive ? (
        <>
          <strong>{filteredTeams.length}</strong> of {allTeams.length} synthetic team names
          <span className={styles.resultHint}>, all names stay</span>
        </>
      ) : null}
    </p>
  );

  const chipRow = (
    <HeroQuickChips
      label="Catchment actions"
      items={[
        {
          id: "guide",
          label: "Catchment guide",
          node: (
            <button
              ref={drawerTriggerRef}
              type="button"
              className={heroChipClassName}
              onClick={() => setDrawerOpen(true)}
              data-testid="community-action-catchment-guide"
              aria-haspopup="dialog"
              aria-expanded={drawerOpen}
            >
              <FileText size={16} strokeWidth={1.75} aria-hidden="true" />
              Catchment guide
            </button>
          ),
        },
        ...(pageSwitch !== undefined && findView === "suburbs"
          ? []
          : [
              {
                id: "shared",
                label: "Shared suburbs",
                icon: <Users strokeWidth={1.75} aria-hidden="true" />,
                count: sharedSuburbs.suburbs,
                countTone: "quiet" as const,
                countLabel: "suburbs",
                pressed: sharedSuburbOnly,
                onClick: () => setMarks((current) => toggled(current, "shared")),
                testId: "community-action-shared-suburbs",
              },
            ]),
        // Find: its tabs are the way back, so the phone's Places chip is not drawn there.
        ...(inPlaces && isPhone && !pageSwitch
          ? [
              {
                id: "places",
                label: "Places",
                icon: <MapIcon strokeWidth={1.75} aria-hidden="true" />,
                href: PLACES_HREF,
              },
            ]
          : []),
        // PL1: inside Places the header's own New referral is the one way in.
        ...(inPlaces
          ? []
          : [
              {
                id: "referral",
                label: "New referral",
                icon: <Plus strokeWidth={1.75} aria-hidden="true" />,
                href: "/bedchart/referrals/new",
                testId: "community-action-raise-referral",
              },
            ]),
      ]}
    />
  );

  // Audit four #63: on Find the phone has no pane row of its own; the Find tabs are the panes. Teams is the
  // A to Z with the Read alike chip beside the regions; Suburbs stacks the lookup, Read alike and Services.
  const folderTabs =
    isPhone && pageSwitch === undefined ? (
      <FolderTabs label="Catchment panes" value={phonePane} className={styles.paneTabs} testId="community-index-panes">
        <Segmented
          className={folderTabClasses.switch}
          label="Show"
          size="md"
          value={phonePane}
          onChange={setPhonePane}
          items={[
            // Suburb leads: "which team covers this suburb" is the phone job.
            { id: "suburb" as const, label: "Suburb" },
            { id: "az" as const, label: "A to Z" },
            { id: "alike" as const, label: "Similar names" },
            { id: "services" as const, label: "Services" },
          ]}
        />
        {/* Find (mock-up): the pinned and recent places, once used, take their own line under the panes. */}
        {pageSwitch}
      </FolderTabs>
    ) : pageSwitch ? (
      findRow ? (
        <FolderTabs
          label={findView === "suburbs" ? "Suburbs views" : "Community teams views"}
          value={findView}
          testId={`find-${findView}-track`}
        >
          {pageSwitch}
        </FolderTabs>
      ) : null
    ) : inPlaces ? (
      <FolderTabs label="Places views" value="catchments" testId="places-track">
        {/* Review finding 25 (12 Nov 2026): the linked switch draws its own nav, so it takes its own
          name; two navs both called "Places views" failed axe's landmark-unique. */}
        <Segmented
          className={folderTabClasses.switch}
          label="Places or Catchments"
          size="md"
          value="catchments"
          items={[
            { id: "places" as const, label: "Places", href: PLACES_HREF },
            { id: "catchments" as const, label: "Catchments", count: allTeams.length, href: PLACES_CATCHMENTS_HREF },
          ]}
        />
      </FolderTabs>
    ) : null;

  return (
    <div className={styles.screen} data-testid="community-index">
      <main id="main-content" className={styles.main}>
        {/* Page-top redesign (Josh, 9 Nov 2026): the question the page answers, three figures, one search
            that both answers a suburb and narrows the A–Z, the source line, then the page's own actions
            as chips. The panes (phone) or Places and Catchments (desktop) follow as folder tabs. */}
        <Hero
          level={1}
          className={cx(topTitle.hero, folderTabs && folderTabClasses.hero)}
          phoneEyebrow={heroTabs ? "show" : undefined}
          // Audit four #23: on Find the Demo chip ends the tab row, as on the other Find tabs.
          aside={
            pageSwitch !== undefined ? (
              // Gate r10 FIX 3: on Suburbs the pill drops its clock, so "Which team covers a suburb"
              // holds one line on a phone.
              <PageLiveChip paused={live.paused} onTogglePause={live.togglePause} compact={findView === "suburbs"} />
            ) : undefined
          }
          eyebrow={
            heroTabs ?? (
              <SrOnly>
                {pageSwitch
                  ? `Find · ${findView === "suburbs" ? "Suburbs" : "Community teams"} · Statewide`
                  : inPlaces
                    ? "Places · Catchments · Statewide"
                    : "Community · Statewide"}
              </SrOnly>
            )
          }
          title={
            pageSwitch !== undefined && findView === "teams" ? (
              <>
                Community teams <span className={topTitle.soft}>A to Z</span>
              </>
            ) : (
              <>
                Which team <span className={topTitle.soft}>covers a suburb</span>
              </>
            )
          }
        >
          <HeroTop
            // The search takes the act row's place: beside the figures on wider screens, under them on a phone.
            act={
              <div className={styles.topAsk}>
                <SearchField
                  className={styles.topSearch}
                  inputRef={searchInputRef}
                  label="Suburb or postcode"
                  placeholder={
                    pageSwitch !== undefined && findView === "teams"
                      ? "Team, suburb or postcode"
                      : "Suburb, alias or postcode"
                  }
                  autoComplete="off"
                  value={query}
                  onValueChange={setQuery}
                  onKeyDown={(event) => {
                    if (event.key === "Escape" && query) {
                      event.stopPropagation();
                      setQuery("");
                    }
                  }}
                  shortcut={!isPhone}
                />
              </div>
            }
            figures={
              <HeroFigures
                label="Catchment figures"
                items={[
                  // Tier 3 item 11: "read alike" toggles the read-alike filter. #88 (audit two, 27 Nov
                  // 2026): Find's Suburbs hero shows its three figures again, as Teams does and as the
                  // approved shot; Catchments keeps the one figure.
                  ...(pageSwitch !== undefined
                    ? [
                        {
                          id: "teams",
                          value: allTeams.length,
                          label: "community teams",
                          testId: "community-figure-teams",
                        },
                        { id: "suburbs", value: suburbsMapped, label: "suburbs" },
                      ]
                    : []),
                  {
                    id: "alike",
                    value: alikeTeamCount,
                    label: "similar names",
                    pressed: alikeOnly,
                    onClick: () => setMarks((current) => toggled(current, "alike")),
                    testId: "community-figure-alike",
                  },
                ]}
              />
            }
            chips={chipRow}
          >
            {recentStrip}
          </HeroTop>
        </Hero>

        {folderTabs}

        <div
          className={styles.layout}
          data-phone-pane={
            isPhone ? (pageSwitch !== undefined ? (findView === "teams" ? "az" : undefined) : phonePane) : undefined
          }
          data-find-view={pageSwitch !== undefined ? findView : undefined}
        >
          {/* Core pages review: the suburb lookup, the most common job, is a full-width bar above the list. */}
          <div data-pane="suburb" className={`${styles.paneWrap} ${styles.suburbBar}`}>
            {/* D-91: the one suburb lookup card, shared with the ward's Discharges tab and Tools. */}
            <SuburbLookupCard
              layout="bar"
              query={query}
              onQueryChange={setQuery}
              plainOnPhone
              examples={SUBURB_EXAMPLES}
              picks={recentSuburbs}
              picksLabel="Suburbs looked up recently in this session"
              picksHeading="Recent"
              teamMeta={(clinic) => {
                const facts = factsFor(clinic);
                return `${facts.service} · ${facts.suburbs} suburbs`;
              }}
              teamActions={(clinic) => {
                const team = teamByKey.get(clinicKey(clinic));
                return team ? (
                  <>
                    {/* Core pages review: each team the suburb names gets its own button to its page. */}
                    <Link
                      href={communityTeamHref(team)}
                      className={buttonClass({ variant: "sec", size: "sm" })}
                      onClick={() => recordVisit(team.name)}
                      aria-label={`Open ${clinic}`}
                    >
                      Open
                      <Icon icon={ChevronRight} size={14} />
                    </Link>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setPhonePane("az");
                        showInList(team);
                      }}
                    >
                      Show in list
                    </Button>
                  </>
                ) : null;
              }}
            />
          </div>

          <Card
            className={styles.directoryCard}
            data-pane="az"
            aria-label="A–Z"
            data-testid="community-index-teams"
            data-ward-primitive="panel"
          >
            {/* #87 (audit two, 27 Nov 2026): on Find's Community teams the hero already says "A to Z", so
                the card head goes and its result line moves to the end of the filter row. */}
            {teamsFind ? null : (
              <div data-ward-primitive="panel-header">
                <CardHead title="A–Z" eyebrow aside={resultLine} />
              </div>
            )}
            <div className={cx(styles.toolbar, teamsFind && styles.toolbarTop)}>
              <Segmented
                label="Filter team names"
                items={serviceItems}
                value={serviceFilter}
                onChange={setServiceFilter}
              />
              <FilterChip
                pressed={alikeOnly}
                onPressedChange={() => setMarks((current) => toggled(current, "alike"))}
                tone="warning"
              >
                Similar names
              </FilterChip>
              {filtersActive ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    resetFilters();
                    searchInputRef.current?.focus();
                  }}
                  aria-label="Reset all search and filter parameters"
                >
                  Reset
                </Button>
              ) : null}
              {teamsFind ? resultLine : null}
            </div>
            <div className={styles.directoryBody}>
              <nav className={styles.azRail} aria-label="Jump to letter">
                {/*
                 * ⚠️ `aria-disabled`, NOT native `disabled`: an empty letter is unavailable for a
                 * stated reason that changes with the filters, and a natively disabled button drops
                 * out of the Tab order, so a keyboard user would never reach it to learn why. The
                 * reason is a sibling span, not a child, so the button's name stays the letter.
                 */}
                {ALPHABET.map((letter) => {
                  const present = grouped.has(letter);
                  const blockedReason = present ? undefined : "No teams under this letter";
                  const blockedId = present ? undefined : azRailBlockedId(letter);
                  return (
                    <Fragment key={letter}>
                      <button
                        type="button"
                        className={styles.azRailButton}
                        aria-disabled={present ? undefined : "true"}
                        aria-describedby={blockedId}
                        title={blockedReason}
                        onClick={present ? () => jumpToLetter(letter) : ignoreUnavailableActivation}
                      >
                        {letter}
                      </button>
                      {blockedId ? (
                        <span id={blockedId} className="sr-only">
                          {blockedReason}
                        </span>
                      ) : null}
                    </Fragment>
                  );
                })}
              </nav>
              {allTeams.length === 0 ? (
                /*
                 * An empty SOURCE is a stated absence, never an empty list: a blank list looks like
                 * a loaded page for a service with no teams. Checked before the filters, because an
                 * empty source and a search that matched nothing are different facts.
                 */
                <div className={styles.emptyNotice} data-testid="community-index-empty">
                  <p>
                    <strong>This list is empty.</strong> The team derivation returned no teams, which does not mean this
                    prototype has no community teams.
                  </p>
                </div>
              ) : (
                <div className={styles.listWrap} role="region" aria-label="Community team directory">
                  {filteredTeams.length === 0 ? <SearchEmptyNotice query={query.trim()} alikeOnly={alikeOnly} /> : null}
                  <div className={styles.columnHead} aria-hidden="true">
                    <span>Team</span>
                    <span>Service</span>
                    <span className={styles.numHead}>Suburbs</span>
                    <span>Similar names</span>
                    <span />
                  </div>
                  {[...grouped.keys()].sort().map((letter) => (
                    <section key={letter} className={styles.letterSection} aria-labelledby={letterHeadingId(letter)}>
                      {/* v10: the shared GroupHead letter row; the heading role and id keep the letter jump. */}
                      <div
                        id={letterHeadingId(letter)}
                        role="heading"
                        aria-level={2}
                        tabIndex={-1}
                        className={styles.letterHeading}
                      >
                        <GroupHead
                          variant="letter"
                          title={letter}
                          aside={
                            isPhone ? (
                              (grouped.get(letter) ?? []).length
                            ) : (
                              <span aria-hidden="true">{teamCountLabel((grouped.get(letter) ?? []).length)}</span>
                            )
                          }
                          className={styles.letterRow}
                        />
                      </div>
                      <ul className={styles.teamList}>
                        {(grouped.get(letter) ?? []).map((team) => (
                          <TeamRow
                            key={team.id}
                            team={team}
                            facts={teamFacts.get(team.name)}
                            query={normalizedQuery}
                            collision={collisionByName.get(team.name)}
                            onOpenFamily={openFamily}
                            dim={filtersActive && !matchingNames.has(team.name)}
                          />
                        ))}
                      </ul>
                    </section>
                  ))}
                </div>
              )}
            </div>
          </Card>

          {/* Core pages review: the shorter side column pins under the bar while the A to Z uses the page scroll. */}
          <div className={styles.side} data-testid="community-index-side" data-wf-rail>
            <Card
              id={FAMILY_CARD_ID}
              className={styles.sideCard}
              aria-labelledby="community-gateway-family-title"
              data-testid="community-gateway-family-panel"
              data-pane="alike"
            >
              <CardHead
                id="community-gateway-family-title"
                title="Similar names"
                eyebrow
                aside={
                  <span className={styles.headNote}>
                    {communityNamesInCollisions()} names in {familyGroups.length} groups
                  </span>
                }
              />
              <CardBody className={styles.familyBody}>
                {familyGroups.length === 0 ? (
                  <p className={styles.muted} data-testid="community-gateway-family-empty">
                    No name in this list is similar to another.
                  </p>
                ) : (
                  <>
                    <Select
                      aria-label="Names to set side by side"
                      value={String(familyIndex)}
                      onChange={(event) => setFamilyIndex(Number(event.target.value))}
                    >
                      {familyGroups.map((family, index) => (
                        <option key={family.names[0]?.name ?? index} value={index}>
                          {family.names[0]?.name} · {family.names.length} spellings
                        </option>
                      ))}
                    </Select>
                    {familyGroups.map((family, index) => (
                      <FamilySideBySide
                        key={family.names[0]?.name ?? index}
                        family={family}
                        hidden={index !== familyIndex}
                        factsFor={factsFor}
                        suburbsByClinicKey={suburbsByClinicKey}
                      />
                    ))}
                  </>
                )}
                <p className={styles.note}>
                  <Icon icon={Info} size={14} />
                  <span>Not merged. Abbreviations and renamings carry no marker.</span>
                </p>
              </CardBody>
            </Card>

            <Card className={styles.sideCard} aria-labelledby="community-gateway-service-title" data-pane="services">
              <CardHead
                id="community-gateway-service-title"
                title="Teams by service"
                eyebrow
                aside={<span className={styles.headNote}>Teams, and how many have similar names</span>}
              />
              <CardBody>
                <ServiceBars serviceCounts={serviceCounts} />
              </CardBody>
            </Card>
          </div>
        </div>

        {/*
         * Q107 (approved 1 Nov 2026): background caveats sit in one closed "About this data" section.
         * These were screen-reader-only notes; each still carries the claim its tests pin.
         */}
        <details className={styles.about} data-testid="community-index-about-this-data">
          <summary>
            <Icon icon={Info} size={16} />
            About this data
          </summary>
          <div className={styles.aboutBody}>
            <p data-testid="community-index-about">
              Every community team a referral can name in this prototype, derived from referral vocabulary.
            </p>
            <p data-testid="community-index-provenance">
              Teams are listed alphabetically because the record holds a team&apos;s name and nothing else to group by.
              Any grouping here would be one this prototype invented.
            </p>
            <p data-testid="community-index-restraint">
              This is a way in, not a caseload. Rows show no counts of people, no discharges and no follow-up.
            </p>
            <p data-testid="community-index-marker-explanation">
              A Similar to marker means a name is spelt like another, never that they are the same service. No marker is
              not a guarantee a name appears only once.
            </p>
            <p data-testid="community-index-source">
              Every team and suburb listed here comes from the referral catchment documents, and no team has agreed to
              be represented. Names come from referral vocabulary, not a roster of WA services. Nothing has been checked
              against a real service.
            </p>
          </div>
        </details>
        <WardPrototypeFooter testId="community-index-governance" />

        <Drawer
          open={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          title="Catchment guide"
          returnFocusRef={drawerTriggerRef}
          testId="community-catchment-guide"
          footer={
            // v10 phone: the guide's one pinned action opens the Suburb pane on its lookup.
            isPhone ? (
              <Button
                variant="pri"
                icon={MapPin}
                className={guideStyles.guideFootAction}
                onClick={() => {
                  setDrawerOpen(false);
                  setPhonePane("suburb");
                  requestAnimationFrame(() =>
                    document
                      .querySelector<HTMLInputElement>('[data-pane="suburb"] input[aria-label="Suburb or postcode"]')
                      ?.focus(),
                  );
                }}
              >
                Look up a suburb
              </Button>
            ) : undefined
          }
        >
          <div className={guideStyles.guide}>
            <section className={guideStyles.guideSection} aria-labelledby="community-guide-source">
              <h3 id="community-guide-source" className={guideStyles.guideHead}>
                Source
              </h3>
              <dl className={guideStyles.guideList}>
                <div>
                  <dt>Table</dt>
                  <dd>S2015 catchment rows</dd>
                </div>
                <div>
                  <dt>Team names</dt>
                  <dd>{allTeams.length}</dd>
                </div>
                <div>
                  <dt>Suburbs mapped</dt>
                  <dd>{suburbsMapped}</dd>
                </div>
                <div>
                  <dt>Roster and hours</dt>
                  <dd>Not recorded</dd>
                </div>
              </dl>
              <p className={styles.muted}>Derived from WA catchment documents.</p>
            </section>
            <section className={guideStyles.guideSection} aria-labelledby="community-guide-similar">
              <h3 id="community-guide-similar" className={guideStyles.guideHead}>
                Similar names
              </h3>
              <ul className={guideStyles.guideLegend}>
                <li>
                  <StatusGlyph tone="warning" size={9} />
                  <strong>Similar to N</strong>
                  <span>spelling close to another name</span>
                </li>
                <li>
                  <StatusGlyph tone="neutral" size={9} />
                  <strong>No marker</strong>
                  <span>does not prove a name is unique</span>
                </li>
                <li>
                  <Icon icon={X} size={14} />
                  <strong>Never merged</strong>
                  <span>each name keeps its own page</span>
                </li>
              </ul>
            </section>
            {/* v10 phone: the guide is reading only; its actions live on the page and in the foot. */}
            {isPhone ? null : (
              <section className={guideStyles.guideSection} aria-labelledby="community-guide-actions">
                <h3 id="community-guide-actions" className={guideStyles.guideHead}>
                  Actions
                </h3>
                <div className={guideStyles.guideActions}>
                  <Link href="/bedchart/referrals/new" className={buttonClass({ variant: "sec" })}>
                    <Icon icon={Plus} size={16} />
                    New referral
                  </Link>
                  <Link href="/bedchart/referrals" className={buttonClass({ variant: "sec" })}>
                    <Icon icon={ArrowRight} size={16} />
                    Open referrals
                  </Link>
                  <Button variant="sec" icon={Download} onClick={exportTeamList}>
                    Export team list
                  </Button>
                </div>
              </section>
            )}
          </div>
        </Drawer>
      </main>
    </div>
  );
}

/** How many recently-opened teams the strip remembers. */
const RECENT_LIMIT = 5;

/** The `localStorage` key the "recently opened" strip reads and writes. */
const RECENT_STORAGE_KEY = "ward-community-gateway-recent";

/** Fired after a same-tab write; the native `storage` event only reaches other tabs. */
const RECENT_CHANGE_EVENT = "ward-community-gateway-recent-change";

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

/** The id a letter's heading renders under, and the id the jump rail looks up. */
/** Three searches that each find a team: two suburbs and a postcode. */
const SUBURB_EXAMPLES = ["Midland", "Gosnells", "6056"] as const;

function teamCountLabel(count: number): string {
  return `${count} ${count === 1 ? "team" : "teams"}`;
}

function letterHeadingId(letter: string): string {
  return `community-gateway-letter-${letter}`;
}

/** The id an empty rail letter's `aria-describedby` points at. */
function azRailBlockedId(letter: string): string {
  return `community-gateway-az-blocked-${letter}`;
}

/** The id of the side-by-side card, so a row's marker can bring it into view. */
const FAMILY_CARD_ID = "community-gateway-family";

/** The id of a team's row, so "Show in list" can focus its link. */
function teamRowId(teamId: string): string {
  return `community-gateway-row-${teamId}`;
}

/** A `CommunityTeam` built from a name, for surfaces that carry only a name and need a link. */
function teamRef(name: string): CommunityTeam {
  return { id: communityTeamSlug(name), name };
}

/** Every stored recent name; a read failure (private browsing) is absorbed, never thrown. */
function readRecentTeamNames(): string[] {
  try {
    const raw = window.localStorage.getItem(RECENT_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((entry): entry is string => typeof entry === "string").slice(0, RECENT_LIMIT);
  } catch {
    return [];
  }
}

/** The write half: a failed write must not crash the page that just navigated somewhere. */
function writeRecentTeamNames(names: readonly string[]): void {
  try {
    window.localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(names));
  } catch {
    // Private browsing or quota exhaustion: the strip will not remember this visit.
  }
  try {
    window.dispatchEvent(new Event(RECENT_CHANGE_EVENT));
  } catch {
    // Nothing else depends on the notification having gone out.
  }
}

/** Prepends `teamName`, drops any earlier occurrence, caps the length, and writes it back. */
function recordVisit(teamName: string): void {
  const current = readRecentTeamNames();
  const next = [teamName, ...current.filter((name) => name !== teamName)].slice(0, RECENT_LIMIT);
  writeRecentTeamNames(next);
}

/*
 * The `useSyncExternalStore` plumbing behind the recent strip. The snapshot is cached against the
 * raw string, because `getSnapshot` must return a stable value when nothing changed or React loops.
 */
let cachedRecentRaw: string | null = null;
let cachedRecentNames: readonly string[] = [];
const NO_RECENT_NAMES: readonly string[] = [];

function getRecentNamesSnapshot(): readonly string[] {
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(RECENT_STORAGE_KEY);
  } catch {
    raw = null;
  }
  if (raw === cachedRecentRaw) return cachedRecentNames;
  cachedRecentRaw = raw;
  cachedRecentNames = readRecentTeamNames();
  return cachedRecentNames;
}

function subscribeToRecentNames(onChange: () => void): () => void {
  window.addEventListener("storage", onChange);
  window.addEventListener(RECENT_CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(RECENT_CHANGE_EVENT, onChange);
  };
}

const useRecentTeamNames = createBrowserStore(subscribeToRecentNames, getRecentNamesSnapshot, NO_RECENT_NAMES);

/** Highlights every case-insensitive occurrence of `query` inside `name` with a real `<mark>`. */
function HighlightedName({ name, query }: { name: string; query: string }) {
  if (!query) return <>{name}</>;
  const lower = name.toLowerCase();
  const parts: ReactNode[] = [];
  let from = 0;
  let at = lower.indexOf(query, from);
  let key = 0;
  while (at !== -1) {
    if (at > from) parts.push(name.slice(from, at));
    parts.push(
      <mark key={`match-${key}`} className={styles.match}>
        {name.slice(at, at + query.length)}
      </mark>,
    );
    key += 1;
    from = at + query.length;
    at = lower.indexOf(query, from);
  }
  if (from < name.length) parts.push(name.slice(from));
  return <>{parts}</>;
}

/**
 * One row: the team's own link, its service and catchment suburbs, the name check and a chevron.
 *
 * ⚠️ **THE MARKER IS A SIBLING OF THE LINK, NEVER A DESCENDANT OF IT.** A button inside an anchor is
 * invalid HTML and fires the navigation on top of the button. The link's `::after` stretches over
 * the row instead, and the marker sits above it.
 *
 * Every cell other than the name and the marker carries `data-row-detail`, so the gateway test can
 * check that what sits beside the name is a catchment fact and never a figure about people.
 */
function TeamRow({
  team,
  facts,
  query,
  collision,
  onOpenFamily,
  dim = false,
}: {
  team: CommunityTeam;
  facts: TeamFacts | undefined;
  query: string;
  collision: CommunityNameCollision | undefined;
  onOpenFamily: (collision: CommunityNameCollision) => void;
  /** A filter or hero chip does not match this name: it stays in place and dims by colour. */
  dim?: boolean;
}) {
  return (
    <li className={styles.teamRow} id={teamRowId(team.id)} data-dim={dim ? "true" : undefined}>
      <Link
        className={styles.teamRowLink}
        href={communityTeamHref(team)}
        data-testid="community-index-link"
        onClick={() => recordVisit(team.name)}
      >
        <HighlightedName name={team.name} query={query} />
      </Link>
      <span className={styles.service} data-row-detail="service" data-service={facts?.service}>
        {facts?.service}
      </span>
      {/* v10 phone: the meta line ends "· reads like N others". It is drawn from `data-alike` by the
          phone stylesheet only (hidden from screen readers, which hear the marker's own words), so
          the row's text stays the name and the catchment facts. */}
      <span
        className={styles.suburbs}
        data-row-detail="suburbs"
        data-one={facts?.suburbs === 1 ? "true" : undefined}
        data-alike={
          collision
            ? `similar to ${collision.names.length - 1} ${collision.names.length - 1 === 1 ? "other" : "others"}`
            : undefined
        }
      >
        {facts?.suburbs ?? 0}
      </span>
      <span className={styles.check}>
        {collision ? (
          <ReadsAlikeMarker collision={collision} onOpen={() => onOpenFamily(collision)} />
        ) : (
          // Blank when there is nothing to say (device audit 11 Oct 2026: "No marker" on 42 rows).
          <span className={styles.noMarker} data-row-detail="no-marker">
            <SrOnly>No marker</SrOnly>
          </span>
        )}
      </span>
      <Icon icon={ChevronRight} size={14} className={styles.teamRowGo} />
    </li>
  );
}

/**
 * The reads-alike marker. A real `<button type="button">`.
 *
 * ⚠️ **WORDING IS A CLINICAL-SAFETY RULE HERE, NOT A STYLE CHOICE.** It states a spelling property
 * and asks for a check. "Did you mean", or any wording implying sameness, is forbidden.
 */
function ReadsAlikeMarker({ collision, onOpen }: { collision: CommunityNameCollision; onOpen: () => void }) {
  const others = collision.names.length - 1;
  return (
    <button type="button" className={styles.readsAlike} data-testid="community-gateway-reads-alike" onClick={onOpen}>
      <StatusGlyph tone="warning" size={9} />
      Similar to {others} {others === 1 ? "other" : "others"}
      <SrOnly> — check you have the right one</SrOnly>
      <span className={styles.readsAlikePrint} aria-hidden="true">
        , check you have the right one
      </span>
    </button>
  );
}

/**
 * One family set side by side: each spelling's own link, its service and its catchment suburbs, and
 * the suburbs more than one spelling names. Hidden families stay in the document, so every
 * colliding name keeps a link on the page whichever family is showing.
 */
function FamilySideBySide({
  family,
  hidden,
  factsFor,
  suburbsByClinicKey,
}: {
  family: CommunityNameCollision;
  hidden: boolean;
  factsFor: (name: string) => TeamFacts;
  suburbsByClinicKey: ReadonlyMap<string, ReadonlySet<string>>;
}) {
  const lead = family.names[0]?.name ?? "";
  const total = family.names.length;
  const shared = useMemo(() => {
    const seen = new Map<string, number>();
    for (const entry of family.names) {
      for (const suburb of suburbsByClinicKey.get(clinicKey(entry.name)) ?? []) {
        seen.set(suburb, (seen.get(suburb) ?? 0) + 1);
      }
    }
    return [...seen.entries()]
      .filter(([, count]) => count > 1)
      .map(([suburb]) => suburb)
      .sort((left, right) => left.localeCompare(right));
  }, [family, suburbsByClinicKey]);

  return (
    <div className={styles.family} hidden={hidden} data-testid="community-gateway-family-card">
      <div className={styles.sideTableWrap}>
        <table className={`${tableClasses.table} ${styles.sideTable}`}>
          <caption className="sr-only">
            {lead}, {total} entries with similar names
          </caption>
          <thead>
            <tr>
              <th scope="col">Written as</th>
              {family.names.map((entry) => {
                const team = teamRef(entry.name);
                return (
                  <th key={team.id} scope="col">
                    <Link
                      className={styles.familyLink}
                      href={communityTeamHref(team)}
                      data-testid="community-gateway-family-link"
                      onClick={() => recordVisit(entry.name)}
                    >
                      {entry.name}
                    </Link>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">Service</th>
              {family.names.map((entry) => (
                <td key={entry.name} className={styles.mono}>
                  {factsFor(entry.name).service}
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row">Suburbs</th>
              {family.names.map((entry) => (
                <td key={entry.name} className={styles.mono}>
                  {factsFor(entry.name).suburbs}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
      {shared.length > 0 ? (
        <div className={styles.shared}>
          <h3 className={styles.subHead}>Suburbs more than one names</h3>
          <ul className={styles.tagList}>
            {shared.map((suburb) => (
              <li key={suburb} className={styles.tag}>
                {suburb}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

/** Teams per health service, with the mean as a tick and how many of each read alike. */
function ServiceBars({ serviceCounts }: { serviceCounts: ReadonlyMap<string, { teams: number; alike: number }> }) {
  const codes = COMMUNITY_SERVICE_OPTIONS.map((option) => option.value).filter(
    (value): value is Exclude<ServiceFilter, "all"> => value !== "all",
  );
  const present = codes.filter((code) => (serviceCounts.get(code)?.teams ?? 0) > 0);
  if (present.length === 0) return <p className={styles.muted}>No team on this page maps to a health service.</p>;
  const rows: BarListRow[] = present.map((code) => {
    const entry = serviceCounts.get(code) ?? { teams: 0, alike: 0 };
    return {
      id: code,
      label: SERVICE_BAR_LABEL[code],
      value: entry.teams,
      display: (
        <span className={styles.serviceFigure}>
          {entry.teams}
          <span className={styles.alikeFigure}>
            <StatusGlyph tone={entry.alike > 0 ? "warning" : "neutral"} size={9} />
            {entry.alike} alike
          </span>
        </span>
      ),
    };
  });
  return (
    <>
      <BarList
        rows={rows}
        label="Community teams by health service"
        labelWidth="9.5rem"
        className={styles.serviceBars}
      />
      <SrOnly>
        <ul>
          {present.map((code) => (
            <li key={code}>
              {SERVICE_BAR_LABEL[code]}, similar names: {serviceCounts.get(code)?.alike ?? 0}
            </li>
          ))}
        </ul>
      </SrOnly>
    </>
  );
}

/**
 * The empty state when the filters leave nothing — distinct from the empty SOURCE above. Each
 * variant states the absence in words and offers the next step.
 */
function SearchEmptyNotice({ query, alikeOnly }: { query: string; alikeOnly: boolean }) {
  if (query) {
    return (
      <div className={styles.emptyNotice} data-testid="community-gateway-search-empty">
        <p>
          <strong>No team name contains &ldquo;{query}&rdquo;.</strong>
        </p>
        <p>Try a shorter fragment.</p>
      </div>
    );
  }
  return (
    <div className={styles.emptyNotice} data-testid="community-gateway-search-empty">
      <p>
        <strong>{alikeOnly ? "No team in this service has a similar name." : "No team matches these filters."}</strong>
      </p>
      <p>Reset the filters to clear the highlight.</p>
    </div>
  );
}
