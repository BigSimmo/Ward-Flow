/**
 * The pages search finds by name (`searchCoreViews`). Own module so the list can grow without the
 * search engine's file; `ward-smart-search.ts` re-exports it.
 */
export type CoreSearchView = {
  key: string;
  title: string;
  href: string;
  keywords?: string[];
  description?: string;
  /**
   * R2-30-7: listed so typing the page's name finds it. Such a page is not one of the main screens
   * whose filters My views saves and the last view reopens (`shell/ward-saved-views.ts`).
   */
  nameOnly?: true;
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
    keywords: [
      "waiting",
      "waiting list",
      "delays",
      "transfer delays",
      "past due",
      "wait",
      // SA-15: the old Escalation address opens this same page, so its words find it here, once.
      "escalation",
      "desk",
      "escalation desk",
      "priority",
    ],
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
    // SA-15, D-285: the page's own name on every desk. A desk with no Find hub opens its Find page (`deskFindView`).
    title: "Find",
    href: "/bedchart/hub",
    keywords: ["find", "people", "patients", "places", "hub", "facilities", "facilities hub", "site overview"],
    description: "People, wards, EDs and teams",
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
  // R2-30-7: every other page by its own name. Each desk is offered only the pages it may open.
  {
    key: "command",
    title: "Home",
    href: "/bedchart",
    keywords: ["home", "my list"],
    description: "Your list for today",
    nameOnly: true,
  },
  {
    key: "wards",
    title: "All wards",
    href: "/bedchart/wards",
    keywords: ["wards", "all wards", "ward list"],
    description: "Every ward and its beds",
    nameOnly: true,
  },
  {
    key: "ed",
    title: "All EDs",
    href: "/bedchart/ed",
    keywords: ["ed", "eds", "all eds", "emergency", "emergency departments"],
    description: "Every emergency department",
    nameOnly: true,
  },
  {
    key: "officer",
    title: "Transport",
    href: "/bedchart/transport/officer",
    keywords: ["transport", "jobs", "my jobs", "crew"],
    description: "Transport jobs",
    nameOnly: true,
  },
  {
    key: "discharges",
    title: "Discharges",
    href: "/bedchart/discharges",
    keywords: ["discharges", "discharge", "leaving", "expected discharge"],
    description: "Expected and completed discharges",
    nameOnly: true,
  },
  {
    key: "alerts",
    title: "Alerts",
    href: "/bedchart/alerts",
    keywords: ["alerts", "alert", "notifications"],
    description: "Alerts for this desk",
    nameOnly: true,
  },
  {
    key: "governance",
    title: "Governance",
    href: "/bedchart/governance",
    keywords: ["governance", "review", "audit", "today's review"],
    description: "Review and change history",
    nameOnly: true,
  },
  {
    key: "seclusion",
    title: "Seclusion",
    href: "/bedchart/seclusion",
    keywords: ["seclusion", "restraint"],
    description: "Seclusion and restraint",
    nameOnly: true,
  },
  {
    key: "out-of-area",
    title: "Out of area",
    href: "/bedchart/out-of-area",
    keywords: ["out of area", "out-of-area", "repatriation"],
    description: "People placed out of area",
    nameOnly: true,
  },
  {
    key: "bed-meeting-agenda",
    title: "Bed meeting",
    href: "/bedchart/bed-meeting/agenda",
    keywords: ["bed meeting", "meeting", "agenda"],
    description: "Meeting agenda and actions",
    nameOnly: true,
  },
  {
    key: "referral-intake",
    title: "New referral",
    href: "/bedchart/referrals/new",
    keywords: ["new referral", "refer"],
    description: "Start a referral",
    nameOnly: true,
  },
  {
    key: "triage-new",
    title: "Start a triage",
    href: "/bedchart/triage/new",
    keywords: ["triage", "new triage", "start a triage"],
    description: "Choose who the triage is for",
    nameOnly: true,
  },
  {
    key: "bed-meeting-tv",
    title: "Bed meeting TV",
    href: "/bedchart/bed-meeting",
    keywords: ["bed meeting tv", "tv", "tv view", "big screen"],
    description: "Meeting room screen",
    nameOnly: true,
  },
  {
    key: "downtime",
    title: "Downtime pack",
    href: "/bedchart/reports/downtime",
    keywords: ["downtime", "downtime pack", "outage", "print"],
    description: "Lists to print for an outage",
    nameOnly: true,
  },
  {
    key: "chronology",
    title: "Patient chronology",
    href: "/bedchart/reports/chronology",
    keywords: ["chronology", "patient chronology", "timeline"],
    description: "One person's events in order",
    nameOnly: true,
  },
  {
    key: "privacy",
    title: "Privacy and data",
    href: "/bedchart/privacy",
    keywords: ["privacy", "data"],
    description: "Privacy requirements",
    nameOnly: true,
  },
  {
    key: "about",
    title: "About this demo",
    href: "/bedchart/about",
    keywords: ["about", "about this demo", "demo"],
    description: "What this demo holds",
    nameOnly: true,
  },
];

/** The Find page of a desk that has no Find hub (ward, ED and community desks). */
const FIND_PAGE_HREF = "/bedchart/search";

/** Points Find at the address this desk may open; every other page is returned as it is. */
export function deskFindView<T extends { id: string; href: string }>(
  view: T,
  canOpenHref: (href: string) => boolean,
): T {
  return view.id === "hub" && !canOpenHref(view.href) && canOpenHref(FIND_PAGE_HREF)
    ? { ...view, href: FIND_PAGE_HREF }
    : view;
}
