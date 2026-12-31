import {
  WARD_COMMAND_HREF,
  WARD_ED_HREF,
  WARD_HOME_HREF,
  WARD_NAV,
  WARD_VIEWS,
  type WardNavItem,
  type WardViewItem,
  WARD_TRIAGE_NEW_HREF,
} from "@/components/ward-management/ward-nav";
import { BedSingle, type LucideIcon } from "lucide-react";

import { wardTasksAreActionableForRole, type WardChromeRole } from "@/components/ward-management/ward-chrome-role";
import { WARD_NAV_ICONS, WARD_VIEW_ICONS } from "@/components/ward-management/ward-nav-icons";
import type { WardFeatureFlag } from "@/components/ward-management/ward-feature-flags";

import { edHref } from "./ward-facade";

/**
 * The rail's grouped entries, shared by the desktop rail (`ward-rail.tsx`) and the phone menu
 * (`ward-phone-menu.tsx`), so the two can never list different pages under different names.
 */
export type RailEntry = {
  id: string;
  href: string;
  label: string;
  icon: (typeof WARD_VIEW_ICONS)[keyof typeof WARD_VIEW_ICONS];
  /** Shown only while this feature flag is on. */
  flag?: WardFeatureFlag;
};

// Owner-requested navigation, 2026-09-13. Select presentation entries only;
// the complete route registry and contextual links remain available to the product.
export const RAIL_GROUPS = [
  {
    label: "Today",
    entries: [
      ["command", "Home"],
      ["movements", "Movements"],
      ["capacity", "Capacity"],
      ["delays", "Waiting"],
      // Behind the `bed-meeting-tv` feature flag (15 Oct 2026).
      ["bed-meeting", "Bed meeting TV"],
    ],
  },
  {
    label: "Where",
    entries: [
      ["hub", "Find"],
      // shell-18 (Josh, 13 Oct 2026): one name per page, the same in Menu, header and h1.
      ["ed", "All EDs"],
      ["wards", "All wards"],
      ["officer", "Transport"],
    ],
  },
  {
    label: "Work",
    entries: [
      ["search", "Find"],
      ["referrals", "Referrals"],
      ["handover", "Handover"],
      ["discharges", "Discharges"],
    ],
  },
  {
    label: "Reports and reference",
    entries: [
      ["governance", "Governance"],
      ["statistics", "Statistics"],
      ["legal-forms", "Legal forms"],
      ["out-of-area", "Out of area"],
      ["alerts", "Alerts"],
      ["on-call", "On-call"],
    ],
  },
] as const;

/**
 * Pages that keep a rail entry for the rest of the app (Help's links, a desk's own menu) but sit in
 * no sidebar group, so no desk's More lists them (Josh, 3 Nov 2026, "yes to all"):
 * - Community: Places' Catchments tab holds the suburb lookup and the team list (PL1). Each team
 *   page stays as the community desk's own "My team".
 * - New referral: the top bar button, the phone + sheet and Tools open it (RF8). "Referrals" stays
 *   the decision queue.
 * - Seclusion: live episodes sit in Forms, Seclusion and restraint; finished ones in Governance (FS3).
 * - Privacy and data: linked from Settings, About (D-344, 5 Dec 2026), no longer under Reports and reference.
 */
const OUT_OF_GROUPS = [
  ["community", "Community"],
  ["referral-intake", "New referral"],
  ["seclusion", "Seclusion"],
  ["privacy", "Privacy and data"],
] as const;

/** The ids of the pages above, which no desk's More lists. */
export const OUT_OF_SIDEBAR_IDS: ReadonlySet<string> = new Set(OUT_OF_GROUPS.map(([id]) => id));

/**
 * B1 (Josh, 19 Oct 2026): each role's own short menu, in order. Everything else stays one tap away
 * under More, so no page is removed. Ids are rail entry ids, plus `BED_FINDER_MENU_ID`, which opens
 * the Tools bed finder rather than a page. A label here is what the role calls that page; an id the
 * desk cannot open is simply left out (the access filter runs first).
 *
 * The coordinator's menu reads as the B1 table does (overall review, 20 Oct 2026), led by Home. Josh,
 * 27 Oct 2026: "Home" is back on the desktop rail. Home v7 (22 Oct) had named it "My list" after
 * Home's first tab, and it no longer read as the way home. Only
 * the menu words change; the pages keep their names until B5 and B3 rename them. Waiting moved to
 * More on 20 Oct and came back with All EDs on 27 Oct (Josh). B1's officer
 * "Run sheet" has no screen yet (Movements' Run sheet button is not wired, and Movements is not part
 * of the officer desk), so the officer gets My jobs and Alerts until one is built.
 */
export const BED_FINDER_MENU_ID = "bed-finder";

export type RoleMenuItem = readonly [id: string, label: string];

/**
 * H-0281 (27 Oct 2026): the one menu definition. The desktop rail, its More panel and the phone
 * menu all read it, so a role's menu order lives in one place.
 */
type RoleMenuDefinition = {
  /** The role's own short menu, in order, with the role's labels. */
  main: readonly RoleMenuItem[];
  /**
   * The ids that come first inside each More group, in this order. An id not named keeps its
   * `RAIL_GROUPS` position after the named ones, so this only ever reorders: forgetting an id costs
   * it a good position and nothing else (owner ruling 2026-09-06, "reorder real screens only").
   */
  moreFirst: readonly string[];
};

const ROLE_MENU_DEFINITIONS: Record<WardChromeRole, RoleMenuDefinition> = {
  coordinator: {
    main: [
      // Josh, 27 Oct 2026: the rail's Home button, as it was before Home v7 named it My list.
      ["command", "Home"],
      // Josh, 21 Oct 2026 (UX audit): the rail uses the page's own name, Capacity, now that D-74
      // keeps the current screens and the B5 rename to Beds will not happen.
      ["capacity", "Capacity"],
      ["movements", "Movements"],
      // Josh, 27 Oct 2026: Waiting and All EDs came back to the coordinator's own menu. Audit two
      // (B11, #26, 27 Nov 2026): Find, which holds the EDs and Wards tabs, takes All EDs' slot, so
      // one row lights on every Find tab. No decisions.md ruling fixes the All EDs row.
      ["delays", "Waiting"],
      ["hub", "Find"],
      ["referrals", "Referrals"],
      ["handover", "Handover"],
    ],
    // The rail's own curated order (owner-approved 2026-09-13).
    moreFirst: [],
  },
  ward: {
    main: [
      ["wards", "My ward"],
      // U55 (Q5, Josh 30 Nov 2026): the rail says Movements, as the dock and the page do, and the ward
      // home card's title is "Movements" too.
      ["movements", "Movements"],
      ["referrals", "Referrals"],
      // D-285: the patient finder is "Find" on every login.
      ["search", "Find"],
      ["handover", "Handover"],
    ],
    // A nurse in charge wants their beds and who is coming to them first, then the other places,
    // then the ward's own daily work: discharges are what frees their beds.
    moreFirst: [
      "capacity",
      "delays",
      "command",
      "ed",
      "hub",
      "officer",
      "discharges",
      "search",
      "governance",
      "statistics",
      "out-of-area",
    ],
  },
  ed: {
    main: [
      ["ed", "My ED board"],
      ["referrals", "Referrals"],
      [BED_FINDER_MENU_ID, "Find a bed"],
      // D-285: the patient finder is "Find" on every login. After Find a bed, which keeps the narrow strip.
      ["search", "Find"],
    ],
    // An ED is waiting on other people: where its patients have got to and what holds them up come
    // before capacity, which it cannot act on.
    moreFirst: [
      "movements",
      "delays",
      "capacity",
      "command",
      "wards",
      "hub",
      "officer",
      "search",
      "handover",
      "discharges",
      "governance",
      "statistics",
      "out-of-area",
    ],
  },
  officer: {
    main: [
      ["officer", "My jobs"],
      ["alerts", "Alerts"],
    ],
    moreFirst: ["command", "delays", "capacity", "movements", "governance"],
  },
  // Not in the B1 table: the same idea, the desk's own place first and its daily work after it.
  community: {
    main: [
      ["community", "My team"],
      ["referrals", "Referrals"],
      ["alerts", "Alerts"],
      ["search", "Find"],
    ],
    moreFirst: [],
  },
  bed_manager: {
    main: [
      ["capacity", "Capacity"],
      // D-285 (Josh, 29 Nov 2026): "Find" on every login, as on the full-access demo; Wards is its tab.
      ["hub", "Find"],
      ["movements", "Movements"],
      ["delays", "Waiting"],
      // #821 (multi-account test, 26 Oct 2026): its own wards' incoming referrals, read only (D-80),
      // were reachable only from Waiting's "Open Referrals" link.
      ["referrals", "Referrals"],
      ["handover", "Handover"],
    ],
    moreFirst: [],
  },
  executive: {
    main: [
      ["statistics", "Statistics"],
      // Josh, 27 Oct 2026: bed counts as well as statistics, no names.
      ["capacity", "Capacity"],
    ],
    moreFirst: [],
  },
};

/** Each role's own short menu, read from `ROLE_MENU_DEFINITIONS`. */
export const ROLE_MENUS = Object.fromEntries(
  Object.entries(ROLE_MENU_DEFINITIONS).map(([role, definition]) => [role, definition.main]),
) as Record<WardChromeRole, readonly RoleMenuItem[]>;

/** A role menu item that opens a tool instead of a page (B1's ED "Find a bed"). */
export type RoleMenuAction = { kind: "bed-finder"; id: typeof BED_FINDER_MENU_ID; label: string; icon: LucideIcon };

export type RoleMenuItemEntry = RailEntry | RoleMenuAction;

export function isRoleMenuAction(item: RoleMenuItemEntry): item is RoleMenuAction {
  return "kind" in item && item.kind === "bed-finder";
}

/**
 * Audit two (B11, #26): the coordinator's phone menu has one Find row, which holds the EDs and Wards
 * tabs, so its All EDs and All wards rows are not listed again.
 */
export function findHolds(role: WardChromeRole, entryId: string): boolean {
  // D-285: the coordinator's Find also holds People, so its old Patients address is not listed again.
  return role === "coordinator" && (entryId === "ed" || entryId === "wards" || entryId === "search");
}

/**
 * States review 07 (27 Nov 2026): once Find holds All EDs and All wards, the phone menu's Where group
 * is one Transport row under its own head. That lone row leads the Work group instead, so no head
 * sits over a single row.
 */
export function foldLoneWhere<G extends { label: string; entries: readonly unknown[] }>(groups: G[]): G[] {
  const where = groups.findIndex((group) => group.label === "Where");
  const work = groups.findIndex((group) => group.label === "Work");
  if (where < 0 || work < 0 || groups[where].entries.length !== 1) return groups;
  return groups.flatMap((group, index) =>
    index === where
      ? []
      : index === work
        ? [{ ...group, entries: [...groups[where].entries, ...group.entries] }]
        : [group],
  );
}

export type RoleMenu = {
  /** The role's own short menu, in its order, with the role's labels. */
  main: RoleMenuItemEntry[];
  /** Every other page the desk may open, in the rail's groups. */
  more: { label: string; entries: RailEntry[] }[];
};

/**
 * Splits `entries` (already filtered for flags and the desk's access) into the role's own menu and
 * More. Nothing else is dropped: an entry is in exactly one of the two, except Alerts on the desk
 * whose header bell is the Alerts button (P116, Josh, 27 Oct 2026: Alerts lives in the header bell
 * only). Each More group puts the role's
 * `moreFirst` ids first, then the rest in their `RAIL_GROUPS` order. `accessAdmin` puts Governance
 * first in the access admin's own menu.
 */
export function roleMenu(entries: readonly RailEntry[], role: WardChromeRole, accessAdmin = false): RoleMenu {
  const menu = deskRoleMenu(entries, role);
  if (!accessAdmin) return menu;
  // The access admin borrows the executive's chrome, whose own menu (Statistics, Capacity) it may
  // not open, so its rail was an empty list with Governance waiting under More (Josh, 30 Oct 2026).
  // Governance, which it may open, now leads its own menu. Everything else stays where it was.
  const governance = entries.find((entry) => entry.id === "governance");
  if (!governance || menu.main.some((item) => item.id === governance.id)) return menu;
  return {
    main: [governance, ...menu.main],
    more: menu.more
      .map((group) => ({ ...group, entries: group.entries.filter((entry) => entry.id !== governance.id) }))
      .filter((group) => group.entries.length > 0),
  };
}

/** The pages Find shows as its own tabs (People, Wards, EDs). */
const FIND_TAB_PAGES: readonly string[] = ["search", "wards", "ed"];

/**
 * D-285 (Josh, 29 Nov 2026): Find is one entry on every login. A menu that lists Find (`hub`, which
 * holds People) does not list the old Patients address (`search`) again under More, and a desk whose
 * Find is its People page (`search`) does not list `hub` again.
 */
export function heldByMenuFind(mainIds: ReadonlySet<string>, id: string): boolean {
  return (id === "search" && mainIds.has("hub")) || (id === "hub" && mainIds.has("search"));
}

function deskRoleMenu(entries: readonly RailEntry[], role: WardChromeRole): RoleMenu {
  const { main: mainItems, moreFirst } = ROLE_MENU_DEFINITIONS[role];
  const byId = new Map(entries.map((entry) => [entry.id, entry]));
  const main: RoleMenuItemEntry[] = mainItems.flatMap(([id, label]): RoleMenuItemEntry[] => {
    if (id === BED_FINDER_MENU_ID) return [{ kind: "bed-finder", id: BED_FINDER_MENU_ID, label, icon: BedSingle }];
    const entry = byId.get(id);
    return entry ? [{ ...entry, label }] : [];
  });
  const inMain = new Set(main.map((item) => item.id));
  if (wardTasksAreActionableForRole(role)) inMain.add("alerts");
  for (const id of ["hub", "search"]) if (heldByMenuFind(inMain, id)) inMain.add(id);
  // R3 navigation tidy (5 Dec 2026): Find holds People, Wards and EDs as tabs, and the old index pages
  // hand over to those tabs (`find-redirect.tsx`). On any desk that may open Find, More no longer lists
  // them a second time (audit two B11 did this for the coordinator's phone menu alone).
  if (byId.has("hub")) for (const id of FIND_TAB_PAGES) inMain.add(id);
  const rank = (id: string) => {
    const at = moreFirst.indexOf(id);
    return at === -1 ? Number.MAX_SAFE_INTEGER : at;
  };
  const more = RAIL_GROUPS.map((group) => ({
    label: group.label,
    entries: entries
      .filter((entry) => !inMain.has(entry.id) && group.entries.some(([id]) => id === entry.id))
      .toSorted((left, right) => rank(left.id) - rank(right.id)),
  })).filter((group) => group.entries.length > 0);
  return { main, more };
}

/**
 * The rail's entries, without any whose feature flag is off. `flagOn` defaults to every flag on,
 * so a caller that does not know the flags sees the full registry.
 */
export function railEntries(flagOn: (flag: WardFeatureFlag | undefined) => boolean = () => true): RailEntry[] {
  const views: RailEntry[] = WARD_VIEWS.map((item: WardViewItem) => ({
    id: item.id,
    href: item.href,
    label: item.label,
    icon: WARD_VIEW_ICONS[item.id],
  }));
  const nav: RailEntry[] = WARD_NAV.map((item: WardNavItem) => ({
    id: item.id,
    href: item.href,
    label: item.label,
    icon: WARD_NAV_ICONS[item.id],
    ...(item.flag ? { flag: item.flag } : {}),
  }));
  const registry = new Map([...views, ...nav].map((entry) => [entry.id, entry]));
  // The rail's Emergency entry opens the statewide ED index rather than the `ed` nav entry's one
  // example department, the same way Wards opens All wards rather than one ward.
  const hrefOverride: Record<string, string> = { ed: WARD_ED_HREF };
  const listed: readonly (readonly [id: string, label: string])[] = [
    ...RAIL_GROUPS.flatMap((group): readonly (readonly [string, string])[] => group.entries),
    ...OUT_OF_GROUPS,
  ];
  return listed.flatMap(([id, label]) => {
    const entry = registry.get(id)!;
    return flagOn(entry.flag) ? [{ ...entry, label, href: hrefOverride[id] ?? entry.href }] : [];
  });
}

function normalizePath(p: string): string {
  return p.length > 1 && p.endsWith("/") ? p.slice(0, -1) : p;
}

/** Detail routes belong to their hub instead of restoring removed example links. */
const ACTIVE_BEYOND_HREF: Record<string, (norm: string, entryHref: string) => boolean> = {
  command: (norm) => norm === WARD_HOME_HREF || norm === WARD_COMMAND_HREF,
  wards: (norm) => new RegExp(`^${WARD_HOME_HREF}/(ward|board)/`).test(norm),
  ed: (norm) => norm === WARD_ED_HREF || norm.startsWith(edHref("")),
  community: (norm, entryHref) => norm.startsWith(`${entryHref}/`),
  // PL1 (Josh, 3 Nov 2026): Community left the sidebar for Places' Catchments tab, so its index and
  // team pages light Places. The community desk's own "My team" lights them too; Places sits under
  // its More, so the desk's own item is the one it sees.
  // R3 navigation tidy (5 Dec 2026): Find holds Wards and EDs as tabs, so a ward, board or ED page
  // lights Find on desks whose More no longer lists All wards or All EDs.
  hub: (norm, entryHref) =>
    norm.startsWith(`${entryHref}/`) ||
    norm === `${WARD_HOME_HREF}/community` ||
    norm.startsWith(`${WARD_HOME_HREF}/community/`) ||
    norm === `${WARD_HOME_HREF}/wards` ||
    isPeoplePath(norm) ||
    new RegExp(`^${WARD_HOME_HREF}/(ward|board)/`).test(norm) ||
    norm === WARD_ED_HREF ||
    norm.startsWith(edHref("")),
  movements: (norm, entryHref) => norm.startsWith(`${entryHref}/`),
  statistics: (norm, entryHref) => norm.startsWith(`${entryHref}/`),
  search: (norm) => isPeoplePath(norm),
};

/** F17: a person's pages (their triage too) and Start a triage sit under Find, which holds People. */
function isPeoplePath(norm: string): boolean {
  return norm.startsWith(`${WARD_HOME_HREF}/people/`) || norm === WARD_TRIAGE_NEW_HREF;
}

export function isActiveRailEntry(pathname: string, entry: RailEntry): boolean {
  const norm = normalizePath(pathname);
  const entryHref = normalizePath(entry.href);
  return norm === entryHref || (ACTIVE_BEYOND_HREF[entry.id]?.(norm, entryHref) ?? false);
}
