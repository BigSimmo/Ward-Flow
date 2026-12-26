/**
 * WARD SMART SEARCH ENGINE
 *
 * Unified multi-entity search engine for Ward Flow.
 * Matches across:
 * - Patients (via `findPatients` from `ward-patients.ts`)
 * - Movements (via `searchMovements` from `ward-derivations.ts`, filtered by `isOpen`)
 * - Wards (`allUnits` from `ward-sites.ts`) - name, siteCode, site name, ready bed count
 * - Emergency Departments (`allEmergencyDepartments` from `ward-sites.ts`) - name, siteCode
 * - Community Teams (`COMMUNITY_TEAM_PAGES` from `community/community-derivations.ts`) - name
 * - Legal Forms (`SEARCHABLE_LEGAL_FORMS` from `ward-legal-forms.ts`) - code, official title via `legalFormName`
 * - Core Views/Tools (`CORE_SEARCH_VIEWS`) - navigation routes and tool pages
 * - Action Inbox Tasks (`buildActionInbox(movements.filter(isOpen), now ?? 0, units)`) - task summary, title, keyword "task"
 * - Queued referrals still awaiting an answer - the patient's name and UMRN, referral id, origin and region
 * - Never a near spelling of a person's name or UMRN (Josh, 31 Oct 2026): a typo match risks the wrong patient
 * - Beds ("Graylands bed 4") and wards with a ready bed ("free beds"), from `search-places.ts`
 *
 * STANDARD §8.6 ENFORCEMENT:
 * - Unranked candidate discipline: within a group, a prefix or word-start match is listed before a
 *   match buried mid-word. There is no numeric score, and nothing is labelled a best match.
 * - Truthfulness: only genuine matches are returned; empty state makes no claims about reality.
 * - Zero LLM or external provider calls: purely local, deterministic TypeScript matching.
 */

import {
  acceptedReferralAwaitingMovement,
  buildActionInbox,
  destinationUnit,
  isOpen,
  searchMovements,
  stageCopy,
  type InboxItem,
  type MovementSearchQuery,
} from "@/components/ward-management/ward-derivations";
import { SEARCHABLE_LEGAL_FORMS, legalFormName } from "@/components/ward-management/ward-legal-forms";
import { readyBedsNow, type ReservationReferral } from "@/components/ward-management/ward-bed-states";
import type { Admission } from "@/components/ward-management/ward-admissions";
import type {
  BedRelease,
  EmergencyDepartment,
  LegalForm,
  Movement,
  Referral,
  Unit,
} from "@/components/ward-management/ward-model";
import { createPatientResolver, resolveSubjectPatient } from "@/components/ward-management/ward-patient-resolver";
import {
  findPatients,
  foldPatientSearchHaystack,
  foldPatientSearchText,
  patientDisplayName,
  patientGoesBy,
  type Patient,
} from "@/components/ward-management/ward-patients";
import { isAwaitingAnswer, referralState } from "@/components/ward-management/ward-referrals";
import { allEmergencyDepartments, siteByCode, siteDirectory } from "@/components/ward-management/ward-sites";
import { COMMUNITY_TEAM_PAGES, type CommunityTeam } from "@/components/ward-management/community/community-derivations";
import {
  movementHref,
  teamHref,
  unitHref,
  wardStatisticsHref,
  edStatisticsHref,
  communityStatisticsHref,
  serviceStatisticsHref,
} from "../shell/ward-facade";
import type { ExecutiveReportingFoundation } from "../statistics/executive-statistics-contract";
import { everyWordIsWhole, readPatientQuery } from "@/components/ward-management/ward-patient-query";
import { isBedNumberQuery, isReadyBedQuery, searchBeds, type BedSearchResult } from "./search-places";
import { searchContacts, searchSuburbs, type ContactSearchResult, type SuburbSearchResult } from "./search-directory";
import { fieldsMatchEveryWord, fieldsNearlyMatch } from "./search-text";
import { wardShortNames } from "./ward-short-names";

export type CoreSearchView = {
  key: string;
  title: string;
  href: string;
  keywords?: string[];
  description?: string;
};

export const CORE_SEARCH_VIEWS: readonly CoreSearchView[] = [
  {
    key: "handover",
    title: "Handover",
    href: "/bedchart/handover",
    keywords: ["handover", "shift", "shift handover", "nursing", "notes"],
    description: "Handover notes",
  },
  {
    key: "capacity",
    title: "Capacity",
    href: "/bedchart/capacity",
    keywords: ["capacity", "bed map", "beds", "occupancy", "capacity bed map"],
    description: "Beds and occupancy",
  },
  {
    key: "delays",
    title: "Waiting",
    href: "/bedchart/waiting",
    keywords: ["waiting", "waiting list", "delays", "transfer delays", "past due", "wait"],
    description: "Waiting list and transfer delays",
  },
  {
    key: "movements",
    title: "Movements",
    href: "/bedchart/movements",
    keywords: ["movements", "horizon", "intake", "transfers"],
    description: "Open movements",
  },
  {
    key: "escalation",
    title: "Waiting",
    href: "/bedchart/escalation",
    keywords: ["escalation", "desk", "escalation desk", "priority", "alerts"],
    description: "Same as Waiting",
  },
  {
    key: "statistics",
    title: "Statistics",
    href: "/bedchart/statistics",
    keywords: ["statistics", "stats", "reports", "metrics", "system statistics"],
    description: "Figures for this demo",
  },
  {
    key: "on-call",
    title: "On-call",
    href: "/bedchart/on-call",
    keywords: ["on-call", "on call", "oncall", "roster", "specialist", "doctors", "registrar", "consultant"],
    description: "Contacts — no roster in this prototype",
  },
  {
    key: "hub",
    title: "Places",
    href: "/bedchart/hub",
    keywords: ["hub", "facilities", "facilities hub", "site overview"],
    description: "Wards, ED and teams",
  },
  {
    key: "settings",
    title: "Settings",
    href: "/bedchart/settings",
    keywords: ["settings", "configuration", "preferences", "system settings"],
    description: "This browser",
  },
  {
    key: "legal-forms",
    title: "Forms",
    href: "/bedchart/legal-forms",
    keywords: ["legal-forms", "legal forms", "forms", "mha", "mental health act", "mental health act forms"],
    description: "Recorded forms (demo)",
  },
  {
    // Feature 23: the Leave page, also reached from the Tools sheet's Leave due ("See all leave").
    key: "leave",
    title: "Leave",
    href: "/bedchart/leave",
    keywords: ["leave", "on leave", "due back", "overdue", "absent", "absent without leave", "awol"],
    description: "Everyone on leave and due back",
  },
  {
    key: "referrals",
    title: "Referrals",
    href: "/bedchart/referrals",
    keywords: ["referrals", "intake", "board", "queue"],
    // The rail's count noun (ward-nav-counts.ts), so a page is described one way (UX audit).
    description: "Awaiting a decision",
  },
  {
    key: "community",
    // PL1 (3 Nov 2026): the community team list is Places' Catchments tab.
    title: "Catchments",
    href: "/bedchart/hub/catchments",
    keywords: ["community", "teams", "directory", "clinics", "catchment", "suburb"],
    description: "Which community team covers a suburb",
  },
];

type WardSearchResult = {
  unit: Unit;
  /** Null when the ward has not confirmed both its empty and allocatable figures. */
  readyBeds: number | null;
  siteName: string;
  href: string;
};

type EdSearchResult = {
  ed: EmergencyDepartment;
  href: string;
};

type CommunityTeamSearchResult = {
  team: CommunityTeam;
  href: string;
};

type LegalFormSearchResult = {
  form: LegalForm;
  title: string;
  href: string;
};

type ViewSearchResult = {
  view: CoreSearchView;
  href: string;
};

type TaskSearchResult = {
  task: InboxItem;
  href: string;
};

/**
 * Calculates ready bed count for a unit per Standard §8.6.
 * Ready beds = min(allocatable, empty). With either figure missing the count is not recorded
 * (null): until 25 Sept 2026 it fell back to `unit.beds`, calling every bed on the ward ready.
 * Calls the canonical reservation-aware Ready selector (ruling R-B-09, WF-FIG-017) — never a fifth
 * inline copy of the Ready expression.
 */
export function unitReadyBedCount(
  unit: Unit,
  admissions: readonly Admission[],
  /** The named holds: open journeys and accepted referrals (D-115 item 3). */
  referrals: readonly ReservationReferral[],
  /**
   * The bed releases, so a bed still being made ready is not counted as Ready (M7, mechanics audit
   * 14 Nov 2026; D-179 item 8). Capacity, Home and the nav pass them; leaving them out here made the
   * ward peek and Search one higher whenever a bed was being made ready.
   */
  bedReleases: readonly BedRelease[],
): number | null {
  if (unit.allocatable && unit.empty) {
    return readyBedsNow(unit, admissions, bedReleases, referrals);
  }
  return null;
}

/** Every word must occur in the supplied record's fields; category words only select its kind. */
function matchesSearchWords(
  query: string,
  fields: readonly (string | undefined)[],
  categoryWords: readonly string[] = [],
): boolean {
  return fieldsMatchEveryWord(query, fields, categoryWords);
}

/**
 * Places and screens forgive a slip ("Graylnds", "handovr") when nothing matched exactly. People,
 * record numbers, referrals and movements never do (`search-text.ts`).
 */
function withNearSpellings<T>(
  nearly: boolean,
  items: readonly T[],
  exact: readonly T[],
  query: string,
  fieldsOf: (item: T) => readonly (string | undefined)[],
  categoryWords: readonly string[] = [],
): T[] {
  if (exact.length > 0 || !nearly) return [...exact];
  return items.filter((item) => fieldsNearlyMatch(query, fieldsOf(item), categoryWords));
}

/**
 * Matches wards by name, siteCode, unit id, or site name.
 */
function searchWards(
  query: string,
  units?: Unit[],
  nearly = false,
  admissions: readonly Admission[] = [],
  referrals: readonly ReservationReferral[] = [],
  bedReleases: readonly BedRelease[] = [],
): WardSearchResult[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [];

  const candidateUnits = units ?? [];
  const isWardKeyword = needle === "ward" || needle === "wards";
  // "free beds": every ward with a recorded ready bed, in the network's own order (search-places.ts).
  const readyOnly = isReadyBedQuery(needle);

  const wardFields = (unit: Unit) => [
    unit.name,
    unit.siteCode,
    unit.id,
    siteByCode(unit.siteCode)?.name ?? "",
    ...wardShortNames(unit),
  ];
  const exact = candidateUnits.filter((unit) => {
    if (readyOnly) return (unitReadyBedCount(unit, admissions, referrals, bedReleases) ?? 0) > 0;
    if (isWardKeyword) return true;
    return matchesSearchWords(query, wardFields(unit), ["ward", "wards"]);
  });
  const matched = readyOnly
    ? exact
    : withNearSpellings(nearly, candidateUnits, exact, query, wardFields, ["ward", "wards"]);
  return matched.map((unit) => {
    const site = siteByCode(unit.siteCode);
    const siteName = site?.name ?? unit.siteCode;
    const readyBeds = unitReadyBedCount(unit, admissions, referrals, bedReleases);
    return {
      unit,
      readyBeds,
      siteName,
      href: unitHref(unit.id),
    };
  });
}

/**
 * Matches emergency departments by name or siteCode.
 */
function searchEmergencyDepartments(query: string, eds?: EmergencyDepartment[], nearly = false): EdSearchResult[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [];

  const candidateEds = eds ?? allEmergencyDepartments();
  const isEdKeyword = needle === "ed" || needle === "emergency";

  const edFields = (ed: EmergencyDepartment) => [ed.name, ed.siteCode, ed.id, siteByCode(ed.siteCode)?.name ?? ""];
  const exact = candidateEds.filter(
    (ed) => isEdKeyword || matchesSearchWords(query, edFields(ed), ["ed", "emergency"]),
  );
  return withNearSpellings(nearly, candidateEds, exact, query, edFields, ["ed", "emergency"]).map((ed) => ({
    ed,
    href: `/bedchart/ed/${ed.id}`,
  }));
}

/**
 * Matches community teams by name or slug id.
 */
function searchCommunityTeams(
  query: string,
  teams: readonly CommunityTeam[] = COMMUNITY_TEAM_PAGES,
  nearly = false,
): CommunityTeamSearchResult[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [];

  const isCommunityKeyword = needle === "community" || needle === "team" || needle === "teams";

  const teamFields = (team: CommunityTeam) => [team.name, team.id];
  const teamWords = ["community", "team", "teams"];
  const exact = teams.filter((team) => isCommunityKeyword || matchesSearchWords(query, teamFields(team), teamWords));
  return withNearSpellings(nearly, teams, exact, query, teamFields, teamWords).map((team) => ({
    team,
    href: teamHref(team.id),
  }));
}

/**
 * Matches legal forms by code (e.g. "1A", "3A", "Form 1A") or official register title.
 */
function searchLegalForms(query: string, nearly: boolean): LegalFormSearchResult[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [];

  const strippedCode = needle.replace(/^form\s*/i, "").trim();
  const isFormKeyword =
    needle === "form" ||
    needle === "forms" ||
    needle === "legal" ||
    needle === "legal form" ||
    needle === "legal forms";

  const exact = SEARCHABLE_LEGAL_FORMS.filter((form) => {
    if (isFormKeyword) return true;
    const code = form.code.toLowerCase();
    const formTitle = legalFormName(form).toLowerCase();
    const bareFormCode = `form ${code}`;
    const compactFormCode = `form${code}`;

    return (
      code === needle ||
      code === strippedCode ||
      code.includes(needle) ||
      bareFormCode.includes(needle) ||
      compactFormCode.includes(needle) ||
      formTitle.includes(needle) ||
      matchesSearchWords(query, [code, formTitle], ["form", "forms"])
    );
  });
  return withNearSpellings(nearly, SEARCHABLE_LEGAL_FORMS, exact, query, (form) => [legalFormName(form)], [
    "form",
    "forms",
  ]).map((form) => ({
    form,
    title: legalFormName(form),
    href: "/bedchart/legal-forms",
  }));
}

/** Observed dictated phrases. Recovery searches places or form references only. */
const DICTATED_SEARCH_ALIASES = new Map<string, { kind: "place" | "form"; query: string }>([
  ["free mantle", { kind: "place", query: "Fremantle" }],
  ["june dollop", { kind: "place", query: "Joondalup" }],
  ["rpj", { kind: "place", query: "RPH" }],
  ["form three hey", { kind: "form", query: "Form 3A" }],
]);

/**
 * Matches core views and navigation pages by title, key, keywords, or description.
 */
export function searchCoreViews(
  query: string,
  views: readonly CoreSearchView[] = CORE_SEARCH_VIEWS,
  nearly = false,
): ViewSearchResult[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [];

  const isViewKeyword = needle === "view" || needle === "views" || needle === "tool" || needle === "tools";

  const viewFields = (view: CoreSearchView) => [view.key, view.title, view.description, ...(view.keywords ?? [])];
  const exact = views.filter((view) => isViewKeyword || matchesSearchWords(query, viewFields(view)));
  return withNearSpellings(nearly, views, exact, query, viewFields).map((view) => ({
    view,
    href: view.href,
  }));
}

/** A structural subset of the validated aggregate report, with no domain records or figures. */
export type ExecutiveSearchCatalogue = {
  wards: readonly Pick<ExecutiveReportingFoundation["wards"][number], "id" | "name" | "siteCode" | "service">[];
  emergencyDepartments: readonly Pick<
    ExecutiveReportingFoundation["emergencyDepartments"][number],
    "id" | "name" | "siteCode" | "service"
  >[];
  teams: readonly Pick<ExecutiveReportingFoundation["teams"][number], "id" | "name" | "code" | "service">[];
  services: readonly Pick<ExecutiveReportingFoundation["services"][number], "service">[];
  catalogue: ExecutiveReportingFoundation["catalogue"];
  openableEmergencyDepartmentIds: readonly string[];
  openableCommunityTeamIds: readonly string[];
  openableServiceIds: readonly string[];
};
export type PublicSearchChoice = {
  key: string;
  title: string;
  description?: string;
  href: string;
  kind: "ward" | "ed" | "team" | "site" | "service" | "view";
  kindLabel: string;
};

/** Match only public metadata actually present in the report, with the engine's existing ranking. */
export function searchExecutiveCatalogue(query: string, report: ExecutiveSearchCatalogue): PublicSearchChoice[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [];
  const sites = new Map(report.catalogue.sites.map((site) => [site.code, site]));
  const matches = (fields: readonly (string | null | undefined)[], aliases: readonly string[]) =>
    aliases.includes(needle) ||
    needle.split(/\s+/).every((word) => fields.some((field) => field?.toLowerCase().includes(word)));
  const choices: PublicSearchChoice[] = [
    ...report.wards
      .filter((ward) => matches([ward.name, ward.id, ward.siteCode, sites.get(ward.siteCode)?.name], ["ward", "wards"]))
      .map((ward) => ({
        key: ward.id,
        title: ward.name,
        description: sites.get(ward.siteCode)?.name ?? ward.siteCode,
        href: wardStatisticsHref(ward.id),
        kind: "ward" as const,
        kindLabel: "Ward",
      })),
    ...report.emergencyDepartments
      .filter(
        (ed) =>
          report.openableEmergencyDepartmentIds.includes(ed.id) &&
          matches([ed.name, ed.id, ed.siteCode, sites.get(ed.siteCode)?.name], ["ed", "emergency"]),
      )
      .map((ed) => ({
        key: ed.id,
        title: ed.name,
        description: sites.get(ed.siteCode)?.name ?? ed.siteCode,
        href: edStatisticsHref(ed.id),
        kind: "ed" as const,
        kindLabel: "ED",
      })),
    ...report.teams
      .filter(
        (team) =>
          report.openableCommunityTeamIds.includes(team.id) &&
          matches([team.name, team.id, team.code], ["community", "team", "teams"]),
      )
      .map((team) => ({
        key: team.id,
        title: team.name,
        description: team.service ?? "Community team",
        href: communityStatisticsHref(team.id),
        kind: "team" as const,
        kindLabel: "Team",
      })),
    ...report.catalogue.sites
      .filter(
        (site) =>
          report.openableServiceIds.includes(site.service) &&
          matches([site.name, site.code, site.service], ["site", "sites"]),
      )
      .map((site) => ({
        key: site.code,
        title: site.name,
        description: site.service,
        href: serviceStatisticsHref(site.service),
        kind: "site" as const,
        kindLabel: "Site",
      })),
    ...report.services
      .filter(
        (service) =>
          report.openableServiceIds.includes(service.service) && matches([service.service], ["service", "services"]),
      )
      .map((service) => ({
        key: service.service,
        title: service.service,
        description: "Health service",
        href: serviceStatisticsHref(service.service),
        kind: "service" as const,
        kindLabel: "Service",
      })),
  ];
  return rankAndLimit(choices, needle, (choice) => [choice.title, choice.key, choice.description], choices.length);
}

/**
 * Matches action inbox tasks by summary/detail, title, id, or keyword "task" or "alert" (the
 * inbox is named Alerts on screen).
 */
/** The words that ask for the inbox by name. Alerts is its name on screen; task is the older word. */
const TASK_KEYWORDS = ["task", "tasks", "alert", "alerts"];

function searchTasks(query: string, tasks: readonly InboxItem[]): TaskSearchResult[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [];

  const isTaskKeyword = TASK_KEYWORDS.includes(needle);

  return tasks
    .filter((task) => {
      if (isTaskKeyword) return true;
      return matchesSearchWords(query, [task.title, task.detail, task.movementId, task.id, task.owner], TASK_KEYWORDS);
    })
    .map((task) => ({
      task,
      href: task.href ?? movementHref(task.movementId),
    }));
}

/**
 * What the typed query is asking for. A label for the dropdown, not a rank and not a score.
 *
 * Checked in this order: PT-/WF- identifier, form word or form code, mostly-digits identifier,
 * place word or site token, view word, task word, a name (letters, spaces, apostrophe, hyphen),
 * then general. A query that hits more than one keyword keeps the earlier category.
 */
export type SearchIntent = "person" | "identifier" | "place" | "form" | "view" | "task" | "general";

export type SearchIntentLabel = "People" | "Movements" | "Places" | "Forms" | "Views" | "Alerts" | "All";

const SEARCH_GROUP_ORDER = [
  "people",
  "movements",
  "referrals",
  "beds",
  "wards",
  "eds",
  "teams",
  "suburbs",
  "forms",
  "views",
  "tasks",
  "contacts",
  "help",
] as const;

export type SearchGroupKey = (typeof SEARCH_GROUP_ORDER)[number];

const SITE_NAME_NOISE = new Set([
  "hospital",
  "health",
  "service",
  "campus",
  "public",
  "general",
  "emergency",
  "department",
  "memorial",
  "royal",
  "children",
  "childrens",
  "john",
  "king",
  "edward",
  "saint",
]);

function mentionsKnownSite(query: string): boolean {
  const needle = query.trim().toLowerCase();
  const tokens = needle.split(/[^a-z0-9]+/).filter((token) => token.length >= 3);
  return siteDirectory.some((site) => {
    const code = site.code.toLowerCase();
    const name = site.name.toLowerCase();
    if (needle.length >= 3 && (code === needle || name.includes(needle))) return true;
    if (tokens.includes(code)) return true;
    const distinctive = name.split(/[^a-z0-9]+/).filter((word) => word.length >= 4 && !SITE_NAME_NOISE.has(word));
    return tokens.some((token) => distinctive.includes(token));
  });
}

function hasPlaceSignal(query: string): boolean {
  return /\b(?:wards?|ed|emergency|community|teams?)\b/i.test(query) || mentionsKnownSite(query);
}

export function detectSearchIntent(query: string): SearchIntent {
  const trimmed = query.trim();
  if (trimmed.length === 0) return "general";
  if (/^(?:pt|wf)-/i.test(trimmed)) return "identifier";
  if (/\b(?:forms?|legal)\b/i.test(trimmed) || /^\d{1,2}[a-z]?$/i.test(trimmed)) return "form";
  const alnum = trimmed.replace(/[^0-9a-z]/gi, "");
  const digits = alnum.replace(/\D/g, "").length;
  const letters = alnum.replace(/[^a-z]/gi, "").length;
  if (digits >= 3 && digits > letters) return "identifier";
  if (hasPlaceSignal(trimmed)) return "place";
  if (/\b(?:delays?|movements?|capacity|command|network|transport|horizon|governance)\b/i.test(trimmed)) {
    return "view";
  }
  if (/\b(?:tasks?|alerts?)\b/i.test(trimmed)) return "task";
  if (/^[\p{L}][\p{L}\s'’-]*$/u.test(trimmed)) return "person";
  return "general";
}

/** Dropdown label for a detected intent. Identifier follows the id: WF- is Movements, otherwise People. */
export function searchIntentLabel(intent: SearchIntent, query = ""): SearchIntentLabel {
  switch (intent) {
    case "person":
      return "People";
    case "identifier":
      return /^\s*wf-/i.test(query) ? "Movements" : "People";
    case "place":
      return "Places";
    case "form":
      return "Forms";
    case "view":
      return "Views";
    case "task":
      return "Alerts";
    default:
      return "All";
  }
}

/**
 * Header palette group order. The matching intent's groups lead; everything else keeps the fixed order.
 *
 * Search audit, 8 Nov 2026: `role` (the desk's role, optional) only reorders places, and only when the
 * text names a place or reads as nothing in particular: an ED desk sees EDs first, a community team
 * its teams and suburbs, a ward or bed desk its beds. It never adds or removes a result; what a desk
 * may see is decided by the scoped workspace before search runs.
 */
export function searchGroupOrder(intent: SearchIntent, query: string, role?: string): readonly SearchGroupKey[] {
  const front = roleLeadingGroups(leadingGroups(intent, query), intent, role);
  return [...front, ...SEARCH_GROUP_ORDER.filter((key) => !front.includes(key))];
}

const ROLE_PLACE_ORDER: Readonly<Record<string, readonly SearchGroupKey[]>> = {
  ed: ["eds", "wards", "beds", "teams", "suburbs"],
  community: ["teams", "suburbs", "wards", "beds", "eds"],
  ward: ["beds", "wards", "eds", "teams", "suburbs"],
  bed_manager: ["beds", "wards", "eds", "teams", "suburbs"],
};

function roleLeadingGroups(
  front: readonly SearchGroupKey[],
  intent: SearchIntent,
  role: string | undefined,
): readonly SearchGroupKey[] {
  const places = role === undefined ? undefined : ROLE_PLACE_ORDER[role];
  if (!places) return front;
  // A question ("how do I find a ward?") keeps Help first; the desk's places follow it.
  if (front[0] === "help") return intent === "place" ? ["help", ...places] : front;
  if (intent === "place") return places;
  // A query with no clear intent: the desk's own kind of place leads, after anything already leading.
  if (intent === "general" && front.length === 0) return [places[0]];
  return front;
}

function leadingGroups(intent: SearchIntent, query: string): readonly SearchGroupKey[] {
  // "How do I pull a bed?" asks about the app, so Help's answers come first (the same test as
  // `looksLikeHelpQuestion` in help/ward-help-events.ts, kept inline so no Help code loads here).
  if (/^\s*(how|where|why|what)\b\s*\S/i.test(query)) return ["help"];
  switch (intent) {
    case "person":
      return ["people"];
    case "identifier":
      return /^\s*wf-/i.test(query) ? ["movements", "people"] : ["people", "movements"];
    case "place":
      return ["beds", "wards", "eds", "teams", "suburbs"];
    case "form":
      return ["forms"];
    case "view":
      return ["views"];
    case "task":
      return ["tasks"];
    default:
      return [];
  }
}

/**
 * The searchable person text for each movement: display name and UMRN. L5 (site review, 12 Oct
 * 2026): "Wren" or his UMRN found Tobias Wren but not his open movement, because a movement linked
 * through its referral resolved to nobody (the referrals were not passed) and the UMRN was never
 * indexed. Every open movement is now findable by its patient's name and UMRN.
 */
function movementDisplayNames(
  movements: readonly Movement[],
  patients: readonly Patient[],
  referrals: readonly Referral[] = [],
): Record<string, string> {
  const resolve = createPatientResolver({ patients, movements, referrals });
  const names: Record<string, string> = {};
  for (const movement of movements) {
    const resolved = resolve(movement);
    if (!resolved.patient) continue;
    names[movement.id] = `${resolved.displayName} ${resolved.umrn}`;
  }
  return names;
}

type ReferralSearchResult = {
  referral: Referral;
  /** "Family, Given" through the resolver, or its honest not-recorded wording. */
  formalName: string;
  umrn: string;
};

/**
 * Queued referrals still waiting on an answer, found by the patient's name or UMRN as well as the
 * referral's own id, origin and region. The same rule `searchPatients` keeps, so a referral the
 * referrer withdrew is never offered. An accepted one is found as its movement once that exists;
 * until then it is offered here, because accepting creates no movement (audit A3-5).
 *
 * Until 19 October 2026 the header search left referrals out because a referral had no page of its
 * own. `referralBoardHref` now opens one referral on the board, so each row has a real destination.
 */
function searchReferrals(
  query: string,
  referrals: readonly Referral[],
  lookup: { patients: readonly Patient[]; movements: readonly Movement[]; referrals: readonly Referral[] },
  admissions: readonly Pick<Admission, "referralId">[] | undefined,
): ReferralSearchResult[] {
  const needle = foldPatientSearchText(query);
  if (needle.length < 2) return [];
  return referrals.flatMap((referral) => {
    const waiting = referralState(referral) === "queued" && referral.destinations.some(isAwaitingAnswer);
    // Without admissions a referral already admitted cannot be told apart, so only queued ones show.
    const awaitingMovement =
      admissions !== undefined && acceptedReferralAwaitingMovement(referral, lookup.movements, admissions);
    if (!waiting && !awaitingMovement) return [];
    const info = resolveSubjectPatient(referral, lookup);
    const words = foldPatientSearchHaystack(
      [info.displayName, info.formalName, info.umrn, referral.id, referral.originSiteCode, referral.homeRegion].join(
        " ",
      ),
    );
    const identifierMatch = info.umrn.replace(/\s+/gu, "").toLowerCase() === needle.replace(/\s+/gu, "");
    return words.includes(needle) || identifierMatch || everyWordIsWhole(needle, words)
      ? [{ referral, formalName: info.formalName, umrn: info.umrn }]
      : [];
  });
}

/**
 * 0 = a field equals the query, 1 = prefix or word-start, 2 = buried in a word, 3 = no text hit
 * (ties keep the original order). Audit 3 (#1566): an exact name or record number must lead, or
 * longer look-alikes ("Alex Morgans") listed earlier pushed "Alex Morgan" past the group limit.
 */
function matchTier(fields: readonly (string | undefined)[], needle: string): number {
  const q = foldPatientSearchText(needle);
  if (q.length === 0) return 0;
  const present = fields.filter((field): field is string => Boolean(field));
  if (present.some((field) => foldPatientSearchText(field) === q)) return 0;
  const haystacks = present.map(foldPatientSearchHaystack);
  const terms = q.split(" ");
  const words = haystacks.flatMap((hay) => hay.split(/[^\p{L}\p{N}]+/u));
  if (haystacks.some((hay) => hay.startsWith(q)) || terms.every((term) => words.some((word) => word.startsWith(term))))
    return 1;
  return terms.every((term) => haystacks.some((hay) => hay.includes(term))) ? 2 : 3;
}

function rankAndLimit<T>(
  items: readonly T[],
  needle: string,
  fieldsOf: (item: T) => readonly (string | undefined)[],
  limit: number,
): T[] {
  return items
    .map((item, index) => ({ item, index, tier: matchTier(fieldsOf(item), needle) }))
    .sort((left, right) => left.tier - right.tier || left.index - right.index)
    .slice(0, limit)
    .map((entry) => entry.item);
}

export type SmartSearchInput = {
  query: string;
  patients: readonly Patient[];
  movements: Movement[];
  units: Unit[];
  /** Referrals, so a movement linked to its patient through a referral is found by name and UMRN. */
  referrals?: readonly Referral[];
  now?: number;
  limitPerGroup?: number;
  plannedAdmissions?: readonly import("@/components/ward-management/ward-admissions").PlannedAdmission[];
  /** Ward admissions, so an accepted referral already admitted is not offered as still waiting. */
  admissions?: readonly Admission[];
  /** Bed releases, so a ward's ready count leaves out beds still being made ready (M7). */
  bedReleases?: readonly BedRelease[];
  precomputedTasks?: readonly InboxItem[];
  /** The board's day 0, so a task's typed legal time on another day prints its date (D1, D-93). */
  dayZero?: Date;
  /** The desk's own wards, so "bed 4" with no ward named finds that bed on them. */
  deskUnitIds?: readonly string[];
};

export type SmartSearchResults = {
  people: Patient[];
  movements: Movement[];
  referrals: ReferralSearchResult[];
  beds: BedSearchResult[];
  /** True when `wards` answers "free beds": only wards with a recorded ready bed. */
  readyBedsOnly: boolean;
  wards: WardSearchResult[];
  emergencyDepartments: EdSearchResult[];
  communityTeams: CommunityTeamSearchResult[];
  legalForms: LegalFormSearchResult[];
  views: ViewSearchResult[];
  tasks: TaskSearchResult[];
  /** On-call contacts (reference data, never people). */
  contacts: ContactSearchResult[];
  /** The catchment for a typed suburb or postcode. */
  suburbs: SuburbSearchResult[];
  hasAny: boolean;
  totalCount: number;
  /** Group keys whose matching records exceed the returned per-group limit. */
  truncatedGroups: string[];
  intent: SearchIntent;
};

/**
 * Audit round 2 (S-33): every list prints a person as "Surname, Given". A query typed that way
 * (or ending in a comma) reads as "Given Surname", which is how the name is matched. A query with a
 * digit in it (a UMRN, a date) is left alone.
 */
export function normaliseCommaNameQuery(query: string): string {
  const trimmed = query.trim();
  if (!trimmed.includes(",") || /\d/.test(trimmed)) return trimmed;
  const parts = trimmed
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
  if (parts.length === 2) return `${parts[1]} ${parts[0]}`;
  return parts.join(" ");
}

/**
 * Words the inbox titles are written in ("Pull expired, bed still pulled", "Transport awaiting departure", ...).
 * A query that is the start of one of them can match a task title, whatever intent it was given:
 * "bed" reads as a name and "transport" as a view, and deriving no tasks for either hid the real
 * action from every search surface (PR #285 review). Names are not caught by this: only a typed
 * prefix of one of these words, at least three letters long, opens the gate.
 */
const TASK_TITLE_WORDS = [
  "accepted",
  "arrival",
  "bed",
  "declined",
  "departure",
  "destination",
  "destinations",
  "expired",
  "legal",
  "planned",
  "pull",
  "transport",
] as const;

function queryStartsATaskTitleWord(typed: string): boolean {
  return typed
    .toLowerCase()
    .split(/[^a-z]+/)
    .some((token) => token.length >= 3 && TASK_TITLE_WORDS.some((word) => word.startsWith(token)));
}

/** Determines whether a query has potential task intent requiring inbox action derivation. */
export function shouldDeriveSearchTasks(query: string): boolean {
  const trimmed = normaliseCommaNameQuery(query);
  const typed = query.trim();
  if (typed.length === 0) return false;
  const intent = detectSearchIntent(trimmed);
  return (
    intent === "task" ||
    intent === "general" ||
    intent === "identifier" ||
    /\b(tasks?|alerts?|actions?|inbox|pending|overdue)\b/i.test(typed) ||
    queryStartsATaskTitleWord(typed)
  );
}

/**
 * Unified multi-entity search runner.
 * Prefix and word-start matches lead each group. No score, no provider calls.
 */
export function searchWardFlow(input: SmartSearchInput): SmartSearchResults {
  // The "Surname, Given" rewrite is for matching people (and movements by their name) only; places,
  // forms, views and tasks keep the query as typed, so "Ward A, Bed" is not read as "Bed Ward A".
  const trimmed = normaliseCommaNameQuery(readPatientQuery(input.query));
  const typed = input.query.trim();
  const intent = detectSearchIntent(trimmed);
  if (trimmed.length === 0) {
    return {
      people: [],
      movements: [],
      referrals: [],
      beds: [],
      readyBedsOnly: false,
      wards: [],
      emergencyDepartments: [],
      communityTeams: [],
      legalForms: [],
      views: [],
      tasks: [],
      contacts: [],
      suburbs: [],
      hasAny: false,
      totalCount: 0,
      truncatedGroups: [],
      intent,
    };
  }

  const limit = input.limitPerGroup ?? 6;
  const truncatedGroups: string[] = [];
  function rankGroup<T>(
    key: string,
    items: readonly T[],
    needle: string,
    fieldsOf: (item: T) => readonly (string | undefined)[],
  ): T[] {
    if (items.length > limit) truncatedGroups.push(key);
    return rankAndLimit(items, needle, fieldsOf, limit);
  }
  const names = movementDisplayNames(input.movements, input.patients, input.referrals);

  // Item 151: people in flow (an open movement) lead their match tier. Each person is listed once on screen
  // (`smartSearchGroups` drops a movement row for someone already under People). No "did you mean" or typo
  // matching (Josh ruled it out, 31 Oct 2026).
  const resolvePerson = createPatientResolver({
    patients: input.patients,
    movements: input.movements,
    referrals: input.referrals ?? [],
  });
  const inFlowIds = new Set<string>();
  for (const movement of input.movements) {
    if (!isOpen(movement)) continue;
    const patient = resolvePerson(movement).patient;
    if (patient) inFlowIds.add(patient.id);
  }
  const foundPatients = findPatients(input.patients, trimmed);
  const inFlowFirst = [
    ...foundPatients.filter((patient) => inFlowIds.has(patient.id)),
    ...foundPatients.filter((patient) => !inFlowIds.has(patient.id)),
  ];
  const people = rankGroup("people", inFlowFirst, trimmed, (patient) => [
    patientDisplayName(patient),
    patient.givenName,
    patient.familyName,
    patientGoesBy(patient),
    patient.umrn,
    patient.id,
  ]);

  const movementQuery: MovementSearchQuery = { text: trimmed, patientDisplayNames: names };
  const movements = rankGroup(
    "movements",
    // A bed number is a place question: "bed 4" is never matched against stage or journey words.
    isBedNumberQuery(typed) ? [] : searchMovements(input.movements, input.units, movementQuery),
    trimmed,
    (movement) => {
      const destination = destinationUnit(movement, input.units);
      return [
        names[movement.id],
        movement.id,
        movement.originEdId,
        destination?.id,
        destination?.name,
        stageCopy[movement.stage].label,
        movement.owner,
      ];
    },
  );

  const referrals = rankGroup(
    "referrals",
    searchReferrals(
      trimmed,
      input.referrals ?? [],
      {
        patients: input.patients,
        movements: input.movements,
        referrals: input.referrals ?? [],
      },
      input.admissions,
    ),
    trimmed,
    (result) => [result.formalName, result.umrn, result.referral.id],
  );
  // Near spellings of places, screens and contacts only when nothing of a person's matched, so a
  // name never pulls in a ward or a contact that happens to be one letter away.
  const nearly = people.length === 0 && movements.length === 0 && referrals.length === 0;
  const readyBedsOnly = isReadyBedQuery(typed);
  const allBeds = searchBeds(typed, input.units, input.deskUnitIds);
  if (allBeds.length > limit) truncatedGroups.push("beds");
  const beds = allBeds.slice(0, limit);
  const wardsFor = (query: string, similar: boolean) =>
    rankGroup(
      "wards",
      searchWards(
        query,
        input.units,
        similar,
        input.admissions,
        [...(input.referrals ?? []), ...input.movements],
        input.bedReleases,
      ),
      query,
      (ward) => [ward.unit.name, ward.unit.siteCode, ward.unit.id, ward.siteName, ...wardShortNames(ward.unit)],
    );
  const edsFor = (query: string, similar: boolean) =>
    rankGroup("eds", searchEmergencyDepartments(query, undefined, similar), query, (department) => [
      department.ed.name,
      department.ed.siteCode,
      department.ed.id,
    ]);
  const communityTeams = rankGroup("teams", searchCommunityTeams(typed, undefined, nearly), typed, (team) => [
    team.team.name,
    team.team.id,
  ]);
  const formsFor = (query: string, similar: boolean) =>
    rankGroup("forms", searchLegalForms(query, similar), query, (form) => [
      form.form.code,
      form.title,
      `Form ${form.form.code}`,
    ]);
  const views = rankGroup("views", searchCoreViews(typed, undefined, nearly), typed, (view) => [
    view.view.title,
    view.view.key,
    view.view.description,
    ...(view.view.keywords ?? []),
  ]);

  const contacts = rankGroup("contacts", searchContacts(typed, input.now, undefined, nearly), typed, (contact) => [
    contact.entry.name,
    contact.entry.place,
    contact.entry.groupTitle,
  ]);
  let wards = wardsFor(typed, nearly);
  let emergencyDepartments = edsFor(typed, nearly);
  let legalForms = formsFor(typed, nearly);
  let suburbs = searchSuburbs(typed).slice(0, limit);

  const shouldDeriveTasks = shouldDeriveSearchTasks(input.query);

  const tasksInbox = shouldDeriveTasks
    ? (input.precomputedTasks ??
      buildActionInbox(input.movements.filter(isOpen), input.now ?? 0, input.units, {
        plannedAdmissions: input.plannedAdmissions,
        dayZero: input.dayZero,
      }))
    : [];
  const tasks = shouldDeriveTasks
    ? rankGroup("tasks", searchTasks(typed, tasksInbox), typed, (task) => [
        task.task.title,
        task.task.detail,
        task.task.movementId,
        task.task.owner,
      ])
    : [];

  let totalCount =
    people.length +
    movements.length +
    referrals.length +
    beds.length +
    wards.length +
    emergencyDepartments.length +
    communityTeams.length +
    legalForms.length +
    views.length +
    tasks.length +
    contacts.length +
    suburbs.length;

  const alias = totalCount === 0 ? DICTATED_SEARCH_ALIASES.get(typed.toLowerCase().replace(/\s+/g, " ")) : undefined;
  if (alias?.kind === "place") {
    wards = wardsFor(alias.query, false);
    emergencyDepartments = edsFor(alias.query, false);
    suburbs = searchSuburbs(alias.query).slice(0, limit);
    totalCount = wards.length + emergencyDepartments.length + suburbs.length;
  } else if (alias?.kind === "form") {
    legalForms = formsFor(alias.query, false);
    totalCount = legalForms.length;
  }

  return {
    people,
    movements,
    referrals,
    beds,
    readyBedsOnly,
    wards,
    emergencyDepartments,
    communityTeams,
    legalForms,
    views,
    tasks,
    contacts,
    suburbs,
    hasAny: totalCount > 0,
    totalCount,
    truncatedGroups,
    intent: totalCount > 0 && alias ? alias.kind : intent,
  };
}
