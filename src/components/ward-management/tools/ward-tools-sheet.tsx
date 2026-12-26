"use client";

import dynamic from "next/dynamic";
import { withLoadRetry } from "@/components/ward-management/load-retry";
import Link from "next/link";
import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { fieldsMatchEveryWord } from "@/components/ward-management/search/search-text";
import { siteByCode } from "@/components/ward-management/ward-sites";
import {
  AlarmClock,
  ArrowUpRight,
  ChartColumn,
  BedSingle,
  BellRing,
  CalendarCheck,
  CalendarClock,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Clock3,
  FileClock,
  FileText,
  FlaskConical,
  Inbox,
  Map as MapIcon,
  MapPinned,
  MessageSquareText,
  Phone,
  PhoneCall,
  PhoneOutgoing,
  Printer,
  Scale,
  SearchCheck,
  Ambulance,
  Tv,
  UserSearch,
  type LucideIcon,
} from "lucide-react";
import { useUnconfirmedWards, WardUpdatesRequest } from "./ward-tools-quick-actions";

import {
  useDueSoonThresholds,
  useWardFlowClock,
  useWardFlowSelect,
} from "@/components/ward-management/ward-flow-provider";
import { legalFormPopulation } from "@/components/ward-management/legal-forms/legal-forms-derivations";
import { clockStanding, isActNow } from "@/components/ward-management/legal-forms/legal-forms-view";
import { NO_TEAM_CONTACT } from "@/components/ward-management/reference/ward-reference-teams";
import { contactForTeam } from "@/components/ward-management/community/community-team-contact-mapping";
import { DOWNTIME_PACK_HREF, PATIENT_CHRONOLOGY_HREF } from "@/components/ward-management/reports/report-routes";
import { handoverHref } from "@/components/ward-management/shell/ward-facade";
import { useAccessNavFilter, useCanOpenHref } from "@/components/ward-management/shell/ward-access";
import { useEffectiveWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { useRoleGate, useRouteRole } from "@/components/ward-management/ward-role-gate";
import { lastPrintedByRole, packLastPrintedWords } from "@/components/ward-management/ward-downtime-pack-prints";
import { ownUnits } from "@/components/ward-management/ward-own-units";
import { useWardFeatureFlagCheck } from "@/components/ward-management/shell/ward-feature-flag-store";
import { railEntries } from "@/components/ward-management/shell/ward-rail-entries";
import { seesNetworkBedFigures, type WardAccessRole } from "@/components/ward-management/ward-role-access";
import {
  WardDemoConfirmHold,
  WardDemoPanel,
  useDemoConfirmHold,
} from "@/components/ward-management/tools/ward-demo-panel";
import { useDemoToolShown } from "@/components/ward-management/ward-flow-raise";
import { useWardNavCounts } from "@/components/ward-management/use-ward-nav-counts";
import { WARD_REFERRAL_INTAKE_HREF } from "@/components/ward-management/ward-nav";
import { useExecutiveStatisticsControl } from "@/components/ward-management/statistics/executive-statistics-context";
// D-91: the one suburb lookup card, shared with Community and the ward's Discharges tab.
import { SuburbLookupCard } from "@/components/ward-management/community/community-suburb-lookup-card";
import { openWardHelp } from "@/components/ward-management/help/ward-help-events";
import { buttonClass, Count, SearchField, SrOnly, StateLine } from "@/components/wf";

import { ToolFeed, ReceiveNextFeedMessage, useFeedWaitingCount } from "./ward-tool-feed";
import { ToolFigures } from "./ward-tool-figures";
import { ToolFindBed } from "./ward-tool-find-bed";
import { ToolFormTimes } from "./ward-tool-form-times";
import { ToolLeaveDue, useLeaveDueCount } from "./ward-tool-leave-due";
import { ToolMessages } from "./ward-tool-messages";
import { ToolOnCall } from "./ward-tool-on-call";
import { ToolRemindMe, useReminderCount } from "./ward-tool-remind-me";
import { ToolCallLog } from "./ward-tool-call-log";
import styles from "./ward-tools-sheet-v3.module.css";

// Log a delay loads when it is first opened, so the shell's first download does not grow.
const ToolLogDelay = dynamic(
  withLoadRetry(() => import("./ward-tool-log-delay").then((m) => m.ToolLogDelay)),
  {
    loading: () => <StateLine kind="loading" title="Loading" compact />,
  },
);

const root = "/bedchart";

export type ToolsSheetToolId =
  | "update-bed"
  | "remind"
  | "call-log"
  | "book-transport"
  | "feed"
  | "bed-finder"
  | "figures"
  | "leave-due"
  | "catchment"
  | "contacts"
  | "form-times"
  | "messages"
  | "quick-actions"
  | "log-delay"
  | "demo";

type EntryKey =
  | ToolsSheetToolId
  | "new-referral"
  | "legal-forms"
  | "out-of-area"
  | "handover"
  | "downtime"
  | "chronology"
  | "find-patient"
  | "bed-meeting"
  | "tv-board";

type GroupId = "do" | "look" | "share";

/**
 * Item 80 (Josh's review, 18 Dec 2026): the page links a desk's Menu already lists. Each is dropped
 * from Tools when one of its Menu ids is there for that desk. Find a patient is the Menu's Find (on a
 * desk whose Find is the hub, People is its tab). The Bed meeting row is gone on every desk (item 82):
 * Capacity's buttons and the Menu's Bed meeting TV are the ways in. Open on TV and the Downtime pack stay.
 */
const MENU_LISTED_PAGES: Partial<Record<EntryKey, readonly string[]>> = {
  "legal-forms": ["legal-forms"],
  "out-of-area": ["out-of-area"],
  handover: ["handover"],
  "find-patient": ["search", "hub"],
};

/** Kit rule: a long group shows its first rows, then Show more. */
const GROUP_SHOWN = 5;

export type WardToolsSheetProps = {
  isPhone: boolean;
  /** Two panes (Q311): the list on the left, the open tool on the right. Wide desktops only. */
  twoPane?: boolean;
  /** Who the screen is showing, in words ("Bed coordinator"). */
  roleLabel: string;
  /** Close the sheet; every link calls it as it navigates. */
  onNavigate: () => void;
  /** Opens the referral slide-out; the suburb result asks for the community destination. */
  onNewReferral: (destination?: "ward" | "community") => void;
  /** A tool to open on arrival, and a counter so the same request can be made again. */
  openRequest?: { tool: ToolsSheetToolId; seq: number };
  onRequestHandled?: () => void;
};

/**
 * Each desk's own order (Josh, 2 Nov 2026: "improve all the different modes"), so the tool a desk
 * reaches for most leads its group. A desk's gates below still drop what it may not use: this list
 * only orders, it never grants.
 */
const ROLE_ORDER: Record<WardAccessRole, Record<GroupId, readonly EntryKey[]>> = {
  coordinator: {
    do: ["call-log", "quick-actions", "new-referral", "update-bed", "remind", "book-transport", "log-delay", "feed"],
    look: [
      "bed-finder",
      "find-patient",
      "figures",
      "leave-due",
      "catchment",
      "contacts",
      "form-times",
      "legal-forms",
      "out-of-area",
    ],
    share: ["messages", "bed-meeting", "tv-board", "handover", "downtime", "chronology"],
  },
  bed_manager: {
    do: ["update-bed", "remind", "log-delay", "book-transport", "feed"],
    look: ["bed-finder", "find-patient", "leave-due", "figures", "contacts", "form-times", "catchment", "legal-forms"],
    share: ["messages", "bed-meeting", "tv-board", "handover", "downtime"],
  },
  ward: {
    do: ["update-bed", "remind", "log-delay", "book-transport", "feed"],
    look: ["leave-due", "find-patient", "form-times", "contacts", "bed-finder", "catchment", "legal-forms"],
    share: ["handover", "messages", "tv-board", "downtime"],
  },
  ed: {
    do: ["new-referral", "book-transport", "remind", "log-delay"],
    look: ["bed-finder", "find-patient", "form-times", "contacts", "catchment", "legal-forms"],
    share: ["handover", "tv-board", "downtime"],
  },
  community: {
    do: ["new-referral", "remind", "log-delay"],
    look: ["catchment", "contacts", "form-times", "legal-forms", "bed-finder"],
    share: ["downtime"],
  },
  officer: { do: ["remind"], look: ["contacts", "catchment"], share: [] },
  // The executive desk reads released reports only, so it has no tool that writes to or reads the live World.
  executive: {
    do: [],
    look: ["figures", "bed-finder", "contacts", "catchment", "form-times"],
    share: ["messages", "bed-meeting", "downtime"],
  },
  admin: { do: [], look: ["contacts", "catchment"], share: [] },
};

/** Q309: until a desk has used a tool, the row offers its three most likely ones. */
const ROLE_SUGGESTED: Record<WardAccessRole, readonly ToolsSheetToolId[]> = {
  coordinator: ["bed-finder", "update-bed", "call-log"],
  bed_manager: ["update-bed", "bed-finder"],
  ward: ["update-bed", "leave-due"],
  ed: ["bed-finder", "form-times"],
  community: ["catchment", "contacts"],
  officer: ["contacts", "catchment"],
  executive: ["figures", "messages"],
  admin: ["contacts", "catchment"],
};

/** The groups, in order. Each tints its row icons (Q315). */
const GROUPS: readonly { id: GroupId; title: string }[] = [
  { id: "do", title: "Do now" },
  { id: "look", title: "Look up" },
  { id: "share", title: "Print and share" },
];

// Q309: the last four tools opened, in this browser only (a convenience, never a record).
const RECENT_KEY = "ward-flow:tools-recent";
const recentListeners = new Set<() => void>();
const NO_RECENT: readonly ToolsSheetToolId[] = [];
let recentCache: readonly ToolsSheetToolId[] | null = null;
function readRecent(): readonly ToolsSheetToolId[] {
  if (recentCache) return recentCache;
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
    recentCache = Array.isArray(parsed)
      ? (parsed.filter((item) => typeof item === "string") as ToolsSheetToolId[])
      : NO_RECENT;
  } catch {
    recentCache = NO_RECENT;
  }
  return recentCache;
}
function pushRecent(id: ToolsSheetToolId) {
  if (id === "demo") return;
  recentCache = [id, ...readRecent().filter((item) => item !== id)].slice(0, 4);
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(recentCache));
  } catch {
    // Blocked storage: the row still works for this visit.
  }
  recentListeners.forEach((listener) => listener());
}
function useRecent(): readonly ToolsSheetToolId[] {
  return useSyncExternalStore(
    (listener) => {
      recentListeners.add(listener);
      return () => recentListeners.delete(listener);
    },
    readRecent,
    () => NO_RECENT,
  );
}

type Entry = {
  key: EntryKey;
  icon: LucideIcon;
  name: string;
  /** Q313: two to four words. */
  detail: string;
  /** Q312: a live count, in the kit's count badge. */
  count?: { n: number; label: string; act?: boolean };
  /** A link row opens a page; a tool row opens here. */
  href?: string;
  onClick?: () => void;
  body?: ReactNode;
};

/** WF-29 (live test, 4 Nov 2026): every Tools row carries its own accessible name. */

type Suggestion = {
  key: string;
  title: string;
  detail: string;
  n: number;
  tone: "danger" | "warning" | "info";
  tool?: ToolsSheetToolId;
  href?: string;
};

function rowName(entry: Entry, end: string): string {
  const count = entry.count && entry.count.n > 0 ? `, ${entry.count.n} ${entry.count.label}` : "";
  return `${entry.name}, ${entry.detail}${count}${end}`;
}

function RowText({ entry, group }: { entry: Entry; group: GroupId }) {
  const Icon = entry.icon;
  return (
    <>
      <span className={styles.rowIcon} data-group={group} aria-hidden="true">
        <Icon aria-hidden="true" strokeWidth={1.75} />
      </span>
      {/* axe 4.14 joins a row's visible words with no gap, so a space keeps "Find a bed" and its detail
          two words; the row and its text are flex and grid, where a space takes no room. */}
      <span className={styles.rowText}>
        <strong>{entry.name}</strong> <em>{entry.detail}</em>
      </span>{" "}
      {entry.count && entry.count.n > 0 ? (
        <Count
          n={entry.count.n}
          label={entry.count.label}
          className={entry.count.act ? styles.countAct : styles.count}
        />
      ) : null}
    </>
  );
}

/** P023: the wards a network desk may open, each to its own page. */
function UpdateBedWards({ onNavigate }: { onNavigate: () => void }) {
  const { units } = useWardFlowSelect("units");
  const canOpen = useCanOpenHref();
  const [query, setQuery] = useState("");
  const words = query.trim();
  // Search audit, 8 Nov 2026: every word, folded, across the ward, its hospital and its site code.
  const wards = units
    .filter((unit) => canOpen(`${root}/ward/${unit.id}`))
    .filter(
      (unit) => !words || fieldsMatchEveryWord(words, [unit.name, siteByCode(unit.siteCode)?.name, unit.siteCode]),
    );
  return (
    <div className={styles.toolBody}>
      <SearchField label="Find a ward" placeholder="Find a ward" value={query} onValueChange={setQuery} />
      <ul className={styles.wardList} aria-label="Choose a ward">
        {wards.slice(0, 8).map((unit) => (
          <li key={unit.id}>
            <Link href={`${root}/ward/${unit.id}`} className={styles.wardRow} onClick={onNavigate}>
              <span>{unit.name}</span>
              <ChevronRight aria-hidden="true" strokeWidth={1.75} />
            </Link>
          </li>
        ))}
      </ul>
      {wards.length > 8 ? <p className={styles.quiet}>Type to find the other {wards.length - 8} wards.</p> : null}
      {words && wards.length === 0 ? <p className={styles.quiet}>No ward matches that search.</p> : null}
    </div>
  );
}

/** Q316: hands the typed words to the header's Search Ward Flow box. The words stay in the app. */
/**
 * Q316: hand the words to the header search. The Patients page has no header search (it is the
 * search), so its own field takes them. With neither, the sheet stays open and says so.
 */
function searchWardFlow(words: string, close: () => void): boolean {
  const input =
    document.querySelector<HTMLInputElement>('input[placeholder="Search BedChart"]') ??
    document.querySelector<HTMLInputElement>('input[data-testid="ward-patient-typeahead-input"]');
  if (!input) return false;
  close();
  window.requestAnimationFrame(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, words);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.focus();
  });
  return true;
}

/**
 * The Tools sheet, overhauled (Q308-Q326, approved by Josh 2 Nov 2026). Search and a Recent row lead;
 * then Do now, Look up and Print and share in each desk's own order, with live counts and short lines.
 * One tool opens at a time and scrolls into view; from 1280 wide the open tool sits in its own pane.
 * Viewing as and the Demo controls sit together at the foot.
 */
/** Live counts on the rows. The executive desk has none: it never reads the operational World. */
type SheetCounts = {
  bedsReady?: number;
  feed?: number;
  reminders?: number;
  leave?: number;
  unconfirmed?: number;
  /** Open legal forms whose typed end time has passed or is close (the Legal forms "act now"). */
  formsActNow?: number;
  /** Item 52 (D-491): "Last printed 18 Dec, 6:10 pm" or "Never printed", for the Downtime pack row. */
  packPrinted?: string;
};

/** Open forms at "act now" on the Legal forms page: the same rule, read from the typed time only. */
function useFormsActNow(): number {
  const { movements } = useWardFlowSelect("movements");
  const now = useWardFlowClock();
  const thresholds = useDueSoonThresholds();
  return legalFormPopulation(movements).filter((movement) => isActNow(clockStanding(movement, now, thresholds))).length;
}

/** Item 52 (D-491): when this desk last printed its wards' downtime pack, as the pack page reads it. */
function usePackPrintedWords(): string {
  const { units, downtimePackPrints, dayZero } = useWardFlowSelect("units", "downtimePackPrints", "dayZero");
  const access = useEffectiveWardAccess();
  const role = useRouteRole();
  const unitIds = ownUnits(access, units).map((unit) => unit.id);
  return packLastPrintedWords(lastPrintedByRole(downtimePackPrints, unitIds, role), dayZero);
}

// Audit four #53 (28 Nov 2026): the once-per-device "Moved" label on the Demo group is gone.

export function WardToolsSheet(props: WardToolsSheetProps) {
  return useExecutiveStatisticsControl().executive ? (
    <ToolsSheetView {...props} executive counts={{}} />
  ) : (
    <OperationalToolsSheet {...props} />
  );
}

function OperationalToolsSheet(props: WardToolsSheetProps) {
  const { counts } = useWardNavCounts();
  const feed = useFeedWaitingCount();
  const reminders = useReminderCount();
  const leave = useLeaveDueCount();
  const unconfirmed = useUnconfirmedWards().waiting.length;
  const formsActNow = useFormsActNow();
  const packPrinted = usePackPrintedWords();
  return (
    <ToolsSheetView
      {...props}
      executive={false}
      counts={{ bedsReady: counts.capacity?.value, feed, reminders, leave, unconfirmed, formsActNow, packPrinted }}
    />
  );
}

function ToolsSheetView({
  executive,
  counts,
  isPhone,
  twoPane = false,
  onNavigate,
  onNewReferral,
  openRequest,
  onRequestHandled,
}: WardToolsSheetProps & { executive: boolean; counts: SheetCounts }) {
  const accessNav = useAccessNavFilter();
  const flagOn = useWardFeatureFlagCheck();
  const updateBedHref = accessNav([{ id: "wards", href: `${root}/wards`, label: "Update a bed" }])[0]?.href;
  const canOpen = useCanOpenHref();
  const access = useEffectiveWardAccess();
  const role: WardAccessRole = access.role;
  const networkFigures = seesNetworkBedFigures(role);
  const gate = useRoleGate();
  const canLogDelay = gate("RECORD_MOVEMENT_BLOCKER").allowed;
  const canRefer = canOpen(WARD_REFERRAL_INTAKE_HREF);
  const recent = useRecent();
  const unconfirmed = counts.unconfirmed ?? 0;

  const [asked, setOpen] = useState<ToolsSheetToolId | null>(null);
  // REG-172 (D-770): where the server switched demo controls off, nothing here opens or lists Demo.
  const demoShown = useDemoToolShown();
  const open = asked === "demo" && !demoShown ? null : asked;
  // Review E-14 (F-142): the demo panel's pending confirm lives here, above the two-pane switch, so
  // a window crossing 1280 wide (which redraws the panel elsewhere) keeps it. Closing Tools drops it.
  const demoConfirm = useDemoConfirmHold();
  // A pending confirm always keeps its panel on screen below two panes, so it can never sit unseen
  // while Escape closes Tools. Adjusted during render, not in an effect.
  if (demoShown && !twoPane && open === null && demoConfirm[0] !== null) setOpen("demo");
  const [query, setQuery] = useState("");
  const [noSearch, setNoSearch] = useState(false);
  const [expanded, setExpanded] = useState<ReadonlySet<GroupId>>(new Set());
  const searchRef = useRef<HTMLInputElement | null>(null);

  // Phone and tablet (Josh, 6 Nov 2026): a tool opens as its own page inside the sheet, with a Back
  // control, like iOS Settings. Nothing expands in the list, so the list never jumps.
  const [listScroll, setListScroll] = useState(0);
  const pendingFocusRef = useRef<
    | { readonly to: "page"; readonly id: ToolsSheetToolId }
    | { readonly to: "list"; readonly id: ToolsSheetToolId; readonly scrollTop: number }
    | null
  >(null);
  const sheetScroller = (): HTMLElement | null => {
    let node = document.querySelector<HTMLElement>('[data-testid="ward-tools-sheet-v3"]')?.parentElement ?? null;
    while (node && !/(auto|scroll)/.test(getComputedStyle(node).overflowY)) node = node.parentElement;
    return node;
  };

  const openTool = (id: ToolsSheetToolId) => {
    // Q310: one tool at a time; opening another closes the first.
    setOpen((current) => (current === id && !twoPane ? current : id));
    pushRecent(id);
    // A tool opened from a Recent chip may sit under Show more: keep its group open, so the row
    // (and keyboard focus on it) stays when the person comes back.
    const home = groups.find((group) => group.entries.findIndex((entry) => entry.key === id) >= GROUP_SHOWN);
    if (home) setExpanded((current) => new Set(current).add(home.id));
    if (twoPane) return;
    setListScroll(sheetScroller()?.scrollTop ?? 0);
    if (open === id) {
      focusPage(id);
      return;
    }
    pendingFocusRef.current = { to: "page", id };
  };

  const closeTool = () => {
    if (open === null) return;
    pendingFocusRef.current = { to: "list", id: open, scrollTop: listScroll };
    setOpen(null);
  };

  /** The tool's page takes focus, at the top of the sheet. */
  const focusPage = (id: ToolsSheetToolId) => {
    const scroller = sheetScroller();
    if (scroller) scroller.scrollTop = 0;
    document.getElementById(`ward-tools-page-${id}`)?.focus({ preventScroll: true });
  };

  // Focus moves once the page (or the list) this press asked for has rendered, not a frame later: on
  // a busy phone the render can land after that frame, and the row that had focus then leaves the
  // sheet, so focus fell to the page behind the open dialog (CI, 13 Dec 2026).
  const settleFocus = useEffectEvent(() => {
    const pending = pendingFocusRef.current;
    if (pending === null) return;
    if (pending.to === "page") {
      if (open !== pending.id) return;
      pendingFocusRef.current = null;
      focusPage(pending.id);
      return;
    }
    if (open !== null) return;
    pendingFocusRef.current = null;
    const scroller = sheetScroller();
    if (scroller) scroller.scrollTop = pending.scrollTop;
    // D-276: a tool opened from a chip may have no row in Most used; then focus goes back to Search.
    (
      document.querySelector<HTMLElement>(`[data-testid="ward-tools-toggle-${pending.id}"]`) ?? searchRef.current
    )?.focus({ preventScroll: true });
  });
  useLayoutEffect(() => settleFocus(), [open]);

  // Escape on a tool page goes back to the list first; a second Escape closes the sheet. The listener
  // is on document in the bubble phase: after React's handlers, so a menu or field inside the tool that
  // handles Escape keeps it, and before the Sheet's own window listener. Only an Escape from inside the
  // page counts, so a dialog stacked above the sheet keeps its own.
  const pageOpen = !twoPane && open !== null;
  const onEscape = useEffectEvent(() => closeTool());
  useEffect(() => {
    if (!pageOpen) return;
    const page = document.getElementById(`ward-tools-page-${open}`);
    if (!page) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (!(event.target instanceof Node) || !page.contains(event.target)) return;
      if (event.target instanceof HTMLElement && event.target.tagName === "SELECT") return;
      event.preventDefault();
      onEscape();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [pageOpen, open]);

  useEffect(() => {
    if (!openRequest) return;
    queueMicrotask(() => {
      setQuery("");
      setOpen(openRequest.tool);
      onRequestHandled?.();
    });
  }, [openRequest, onRequestHandled]);

  // Q316: "/" jumps to the search box while Tools is open.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing = target?.closest("input, textarea, select, [contenteditable='true']");
      if (event.key === "/" && !typing && !event.metaKey && !event.ctrlKey) {
        event.preventDefault();
        searchRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const all: Record<EntryKey, Entry | null> = {
    "quick-actions":
      role === "coordinator"
        ? {
            key: "quick-actions",
            icon: BellRing,
            name: "Check counts",
            detail: "Ask wards to confirm their beds",
            count: { n: unconfirmed, label: "wards not confirmed this shift", act: true },
            body: <WardUpdatesRequest />,
          }
        : null,
    // R3 navigation tidy (5 Dec 2026): New referral is the phone's + and the bar's New, so Tools no
    // longer offers it a third time.
    "new-referral": null,
    "update-bed":
      updateBedHref === `${root}/wards`
        ? {
            key: "update-bed",
            icon: BedSingle,
            name: "Update a bed",
            detail: "Open or close",
            body: <UpdateBedWards onNavigate={onNavigate} />,
          }
        : updateBedHref
          ? {
              key: "update-bed",
              icon: BedSingle,
              name: "Update a bed",
              detail: "Open or close",
              href: updateBedHref,
            }
          : null,
    remind: executive
      ? null
      : {
          key: "remind",
          icon: AlarmClock,
          name: "Remind me",
          detail: "A nudge at a set time",
          count: { n: counts.reminders ?? 0, label: "reminders set" },
          body: <ToolRemindMe onNavigate={onNavigate} />,
        },
    // Josh, 8 Nov 2026: the coordinator's phone work is ringing wards, so logging the call leads Do now.
    "call-log":
      role === "coordinator" && !executive
        ? {
            key: "call-log",
            icon: PhoneOutgoing,
            name: "Call and log",
            detail: "What a ward told you",
            body: <ToolCallLog />,
          }
        : null,
    // QA 2 Nov: Book transport opens the Transport desk, so it is a link row, like Log a delay.
    "book-transport":
      role === "officer" || role === "admin" || role === "executive"
        ? null
        : {
            key: "book-transport",
            icon: Ambulance,
            name: "Record transport booking",
            detail: "Record a transfer",
            href: canOpen(`${root}/transport/officer`) ? `${root}/transport/officer` : `${root}/movements`,
          },
    // Friction pass item 6c (Josh, 9 Nov 2026): a short form here in place of the Waiting page.
    "log-delay": canLogDelay
      ? { key: "log-delay", icon: Clock3, name: "Record a delay", detail: "Patient and reason", body: <ToolLogDelay /> }
      : null,
    feed:
      !executive && (role === "coordinator" || role === "bed_manager" || role === "ward")
        ? {
            key: "feed",
            icon: Inbox,
            name: "Hospital feed",
            detail: "Messages to confirm",
            count: { n: counts.feed ?? 0, label: "messages to confirm", act: true },
            body: <ToolFeed onNavigate={onNavigate} />,
          }
        : null,
    "bed-finder": networkFigures
      ? {
          key: "bed-finder",
          icon: SearchCheck,
          name: "Find a bed",
          detail: "Ready beds by ward",
          // WORDS-21 (D-436): no badge. The sidebar's "beds ready now" counts forensic wards, which this
          // finder leaves out, so a badge here disagreed with the panel's own total.
          body: <ToolFindBed onNavigate={onNavigate} />,
        }
      : null,
    figures: networkFigures
      ? {
          key: "figures",
          icon: ChartColumn,
          name: "Key figures",
          detail: "Beds, flow and waits",
          body: <ToolFigures onNavigate={onNavigate} />,
        }
      : null,
    "leave-due":
      executive || role === "officer" || role === "admin" || role === "community"
        ? null
        : {
            key: "leave-due",
            icon: CalendarCheck,
            name: "Due back",
            detail: "Leave ending today",
            count: { n: counts.leave ?? 0, label: "due back today" },
            body: <ToolLeaveDue onNavigate={onNavigate} />,
          },
    catchment: {
      key: "catchment",
      icon: MapIcon,
      name: "Suburb lookup",
      detail: "Team by suburb or postcode",
      body: (
        <SuburbLookupCard
          className={styles.suburbCard}
          teamMeta={(team) => {
            const clinic = contactForTeam(team);
            return (
              <span className={styles.clinicLine}>
                <Phone aria-hidden="true" strokeWidth={1.75} />
                {clinic === null
                  ? NO_TEAM_CONTACT
                  : clinic.publishedPhone
                    ? `Clinic ${clinic.publishedPhone}, invented demo number`
                    : "Clinic number not recorded"}
              </span>
            );
          }}
          teamActions={
            canRefer
              ? () => (
                  <button
                    type="button"
                    className={buttonClass({ variant: "sec", size: "sm" })}
                    onClick={() => onNewReferral("community")}
                  >
                    Refer to this team
                  </button>
                )
              : undefined
          }
        />
      ),
    },
    contacts: {
      key: "contacts",
      icon: PhoneCall,
      name: "On-call",
      detail: "Who is on now",
      body: <ToolOnCall onNavigate={onNavigate} />,
    },
    "form-times": {
      key: "form-times",
      icon: CalendarClock,
      // Item 84: one name, the Menu's: Legal forms. Review fix: only where the desk can open the Legal
      // forms page (the bed manager and executive desks cannot), so the tool never names a page it lacks.
      name: canOpen(`${root}/legal-forms`) ? "Legal forms" : "Form times",
      detail: "When a form runs out",
      body: <ToolFormTimes onNavigate={onNavigate} />,
    },
    "legal-forms": {
      key: "legal-forms",
      icon: Scale,
      name: "Legal forms",
      detail: "Every open form",
      href: `${root}/legal-forms`,
    },
    "out-of-area": isPhone
      ? {
          key: "out-of-area",
          icon: MapPinned,
          name: "Out of area",
          detail: "Beds far from home",
          href: `${root}/out-of-area`,
        }
      : null,
    messages: networkFigures
      ? {
          key: "messages",
          icon: MessageSquareText,
          name: "Messages",
          detail: "Email or Teams text",
          body: <ToolMessages onNavigate={onNavigate} />,
        }
      : null,
    handover: isPhone
      ? { key: "handover", icon: FileText, name: "Handover sheet", detail: "Review and print", href: handoverHref() }
      : null,
    downtime: {
      key: "downtime",
      icon: Printer,
      name: "Downtime pack",
      // Item 52 (D-491): when it was last printed; the executive desk keeps the plain line.
      detail: counts.packPrinted ?? "Print a snapshot",
      href: DOWNTIME_PACK_HREF,
    },
    chronology: {
      key: "chronology",
      icon: FileClock,
      name: "Patient chronology",
      detail: "PIR export",
      href: PATIENT_CHRONOLOGY_HREF,
    },
    // New rows (Josh, 6 Nov 2026: "add all other useful features to tools"). Each is a page this desk
    // may already open; canOpen drops any it may not.
    "find-patient": {
      key: "find-patient",
      icon: UserSearch,
      name: "Find a patient",
      detail: "By name, UMRN or place",
      href: `${root}/search`,
    },
    // Item 82: one way in to the bed meeting. Capacity's buttons (D-436 item 6) and the Menu hold it.
    "bed-meeting": null,
    "tv-board": {
      key: "tv-board",
      icon: Tv,
      name: "Open on TV",
      detail: "Large type, read only",
      href: `${root}/bed-meeting`,
    },
    demo: null,
  };

  // Audit two (#117, 27 Nov 2026): no Quick actions tile for a desk other than the coordinator's own
  // (its "Check counts" row above). The rows stay below, so search and Most used still find them.

  const words = query.trim();
  const order = ROLE_ORDER[role] ?? ROLE_ORDER.coordinator;
  // Item 80: the pages this desk's Menu lists (the same access and feature-flag filter the rail uses).
  const menuIds = new Set(accessNav(railEntries(flagOn)).map((entry) => entry.id));
  const menuListed = (key: EntryKey): boolean => {
    const ids = MENU_LISTED_PAGES[key];
    return ids !== undefined && ids.some((id) => menuIds.has(id));
  };
  const usable = (key: EntryKey): Entry | null => {
    const entry = all[key];
    if (!entry) return null;
    // Item 80: a page this desk's Menu already lists is not offered a second time. Tools keeps what
    // is done without leaving the page, the Downtime pack and Open on TV.
    if (menuListed(key)) return null;
    if (entry.href && !canOpen(entry.href)) return null;
    return entry;
  };
  // WORDS-21 (D-436): the coordinator's Needs you list already offers Due back, so Look up does not
  // list it a second time (a search still finds it).
  const dueBackOnce = !words && !executive && role === "coordinator" && (counts.leave ?? 0) > 0;
  const groups = GROUPS.map((group) => ({
    ...group,
    entries: order[group.id]
      .map(usable)
      .filter((entry): entry is Entry => entry !== null)
      .filter((entry) => !(dueBackOnce && entry.key === "leave-due"))
      .filter((entry) => !words || fieldsMatchEveryWord(words, [entry.name, entry.detail])),
  })).filter((group) => group.entries.length > 0);
  // On wide desktops a group folds after five rows unless searching, opened, short, or holding the open tool
  // (a Recent chip can open a tool whose row sits under Show more).
  // Phone and tablet show every row (Josh, 6 Nov 2026): tools open as pages, so the list stays calm.
  const groupShowsAll = (group: (typeof groups)[number]) =>
    !twoPane ||
    Boolean(words) ||
    expanded.has(group.id) ||
    group.entries.length <= GROUP_SHOWN + 1 ||
    group.entries.findIndex((entry) => entry.key === open) >= GROUP_SHOWN;
  const groupOf = (key: EntryKey): GroupId => GROUPS.find((group) => order[group.id].includes(key))?.id ?? "look";
  const matches = groups.reduce((total, group) => total + group.entries.length, 0);
  // UX review (D-270): with no search, one list of the ten a desk uses most (its order's first
  // four to do, four to look up and two to share); the rest are behind search or Show all tools.
  const [showAllTools, setShowAllTools] = useState(false);
  const mostUsedTake: Record<GroupId, number> = { do: 4, look: 4, share: 2 };
  // Audit three #46 (Josh, 28 Nov 2026): when Due back sits in Needs you (below), it leaves Most used
  // and the next tool in the desk's set order takes its slot, so the list stays ten long.
  const dueBackInNeedsYou = !words && !executive && role === "coordinator" && (counts.leave ?? 0) > 0;
  const mostUsed = groups.flatMap((group) =>
    group.entries
      .filter((entry) => !(dueBackInNeedsYou && entry.key === "leave-due"))
      .slice(0, mostUsedTake[group.id])
      .map((entry) => ({ entry, group: group.id })),
  );
  // D-276: a desk with ten tools or fewer has nothing to hide, so it shows its full list.
  const showMostUsed = !words && !showAllTools && matches > mostUsed.length;

  // Q309: recent tools first; until there are any, the desk's likely three.
  // Only tools this desk lists, so a chip remembered from another desk never opens here.
  const listed = (id: ToolsSheetToolId) => GROUPS.some((group) => order[group.id].includes(id));
  const toolIds = (ids: readonly ToolsSheetToolId[]) =>
    ids.filter((id) => listed(id) && usable(id)?.body !== undefined);
  const recentIds = toolIds(recent);
  const quickIds = recentIds.length > 0 ? recentIds : toolIds(ROLE_SUGGESTED[role] ?? []);
  const quickTitle = recentIds.length > 0 ? "Recent" : "Suggested";

  // Q311: two panes always show a tool, never an empty pane; the first quick pick opens with the sheet.
  // The demo controls open like any tool: in the pane here, as their own page below two panes.
  const shown: ToolsSheetToolId | null = twoPane ? (open ?? quickIds[0] ?? null) : open;
  // A search with no match empties the pane too, so an old tool never sits beside "No tool matches".

  const demoEntry: Entry = {
    key: "demo",
    icon: FlaskConical,
    name: "Demo",
    detail: "Synthetic data only",
    body: (
      <div className={styles.toolBody}>
        <WardDemoPanel oneList={!isPhone} grow />
        {/* Q320: the feed's demo button moves here from Do now. */}
        {/* The executive desk has no live World, so the feed's demo button is not offered there. */}
        {executive ? null : <ReceiveNextFeedMessage />}
      </div>
    ),
  };

  const paneEntry = shown && matches > 0 ? (shown === "demo" ? demoEntry : usable(shown)) : null;

  const suggestions: Suggestion[] = executive
    ? []
    : [
        {
          key: "forms",
          title: "Forms to act on",
          detail: "Form end time has passed or is near",
          n: counts.formsActNow ?? 0,
          tone: "danger" as const,
          href: `${root}/legal-forms`,
        },
        {
          key: "leave",
          title: "Due back from leave",
          detail: "Today, by ward",
          n: counts.leave ?? 0,
          tone: "info" as const,
          tool: "leave-due" as const,
        },
      ].filter((item) => item.n > 0);

  const renderRow = (entry: Entry, group: GroupId) => {
    if (entry.href) {
      return (
        <Link
          key={entry.key}
          href={entry.href}
          className={styles.row}
          onClick={onNavigate}
          aria-label={rowName(entry, ", opens its page")}
        >
          <RowText entry={entry} group={group} />
          <ArrowUpRight className={styles.rowEnd} aria-hidden="true" strokeWidth={1.75} />
          <span className="sr-only">, opens its page</span>
        </Link>
      );
    }
    if (entry.onClick) {
      return (
        <button
          key={entry.key}
          type="button"
          className={styles.row}
          onClick={entry.onClick}
          aria-label={rowName(entry, ", opens the form")}
        >
          <RowText entry={entry} group={group} />
          <ArrowUpRight className={styles.rowEnd} aria-hidden="true" strokeWidth={1.75} />
          <span className="sr-only">, opens the form</span>
        </button>
      );
    }
    const id = entry.key as ToolsSheetToolId;
    const isOpen = shown === id;
    return (
      <div key={entry.key} className={styles.tool} data-open={(twoPane && isOpen) || undefined} data-tool-row={id}>
        <button
          type="button"
          className={styles.row}
          aria-current={twoPane && isOpen ? "true" : undefined}
          data-testid={`ward-tools-toggle-${id}`}
          aria-label={rowName(entry, "")}
          onClick={() => openTool(id)}
        >
          <RowText entry={entry} group={group} />
          <ChevronRight className={styles.rowEnd} aria-hidden="true" strokeWidth={1.75} />
        </button>
      </div>
    );
  };

  // The open tool's page on phone and tablet: Back to Tools, the tool's name, then the tool.
  const pageEntry = !twoPane && open ? (open === "demo" ? demoEntry : usable(open)) : null;
  const toolPage = pageEntry ? (
    <section
      id={`ward-tools-page-${pageEntry.key}`}
      className={styles.page}
      aria-label={pageEntry.key === "demo" ? "Demo controls" : pageEntry.name}
      tabIndex={-1}
      data-testid="ward-tools-page"
    >
      <header className={styles.pageHead}>
        <button type="button" className={styles.back} onClick={closeTool} data-testid="ward-tools-back">
          <ChevronLeft aria-hidden="true" strokeWidth={2} />
          All tools
        </button>
        <span className={styles.pageTitle}>
          {(() => {
            const Icon = pageEntry.icon;
            return (
              <span
                className={styles.rowIcon}
                data-group={pageEntry.key === "demo" ? "share" : groupOf(pageEntry.key)}
                aria-hidden="true"
              >
                <Icon aria-hidden="true" strokeWidth={1.75} />
              </span>
            );
          })()}
          <span className={styles.rowText}>
            <strong>{pageEntry.name}</strong>
            <em>{pageEntry.detail}</em>
          </span>
        </span>
      </header>
      <div className={styles.pageBody} id={`ward-tools-${pageEntry.key}`}>
        {pageEntry.body}
      </div>
    </section>
  ) : null;

  // One door to Go to a desk (A27, 26 Nov 2026): the person button and the phone Menu hold it, so the
  // Demo row no longer repeats it. V5-30 (D-436): Demo leads on desktop but closes the phone list.
  const demoBlock =
    demoShown && !words && (isPhone || !executive) ? (
      <section className={styles.group} aria-label="Demo">
        <h3 className={styles.groupHeading}>Demo</h3>
        <div className={styles.card}>
          {/* The executive desktop keeps its own scenario controls, so the demo row shows there on phone only. */}
          {renderRow(demoEntry, "share")}
        </div>
      </section>
    ) : null;

  return (
    <WardDemoConfirmHold value={demoConfirm}>
      <div className={styles.sheet} data-two-pane={twoPane || undefined} data-testid="ward-tools-sheet-v3">
        {toolPage}
        <div className={styles.list} hidden={Boolean(toolPage)}>
          <SearchField
            className={styles.search}
            label="Search tools"
            placeholder="Search tools"
            value={query}
            onValueChange={(value) => {
              setQuery(value);
              setNoSearch(false);
            }}
            inputRef={searchRef}
            shortcut={!isPhone}
            onKeyDown={(event) => {
              // Escape with words typed clears the box; only an empty box lets Escape close the sheet.
              if (event.key === "Escape" && query) {
                // The shared Sheet leaves an Escape a field has already handled (defaultPrevented).
                event.preventDefault();
                setQuery("");
                setNoSearch(false);
              }
            }}
          />

          {/* V5-30 (D-436): on a phone, Needs you and Most used lead; Help and Demo close the list. */}
          {isPhone ? null : demoBlock}

          {/* Needs you (Josh, 8 Nov 2026; shared design parts item 11): the coordinator's few things that
            need them, each one tap from its tool. With nothing due, the section is gone. */}
          {!words && role === "coordinator" && suggestions.length > 0 ? (
            <section className={styles.quick} aria-label="Needs you">
              <h3 className={styles.groupHeading}>Needs you</h3>
              <div className={styles.card}>
                {suggestions.map((item) => {
                  const face = (
                    <>
                      <span className={styles.suggestDot} data-tone={item.tone} aria-hidden="true" />
                      <span className={styles.suggestText}>
                        <strong>{item.title}</strong>
                        <em>{item.detail}</em>
                      </span>
                      <span className={styles.suggestValue} data-tone={item.tone}>
                        {item.n}
                      </span>
                      {item.href ? <SrOnly>, opens its page</SrOnly> : null}
                      {item.href ? (
                        <ArrowUpRight className={styles.rowEnd} aria-hidden="true" strokeWidth={1.75} />
                      ) : (
                        <ChevronRight className={styles.rowEnd} aria-hidden="true" strokeWidth={1.75} />
                      )}
                    </>
                  );
                  return item.href ? (
                    <Link key={item.key} href={item.href} className={styles.row} onClick={onNavigate}>
                      {face}
                    </Link>
                  ) : (
                    <button
                      key={item.key}
                      type="button"
                      className={styles.row}
                      onClick={() => openTool(item.tool!)}
                      data-testid={`ward-tools-suggest-${item.key}`}
                    >
                      {face}
                    </button>
                  );
                })}
              </div>
            </section>
          ) : null}

          {/* Polish (3 Nov): chips show only tools this person has used; the desk order already leads with the likely ones. */}
          {!words && role === "coordinator" && recentIds.length > 0 ? (
            <section className={styles.quick} aria-label={quickTitle}>
              <h3 className={styles.groupHeading}>{quickTitle}</h3>
              <div className={styles.chips}>
                {quickIds.map((id) => {
                  const entry = usable(id);
                  if (!entry) return null;
                  const Icon = entry.icon;
                  return (
                    <button
                      key={id}
                      type="button"
                      className={styles.chip}
                      aria-pressed={shown === id}
                      onClick={() => openTool(id)}
                    >
                      <Icon aria-hidden="true" strokeWidth={1.75} />
                      {entry.name}
                    </button>
                  );
                })}
              </div>
            </section>
          ) : null}

          {matches === 0 ? (
            <div className={styles.none} role="status">
              <p>No tool matches “{query.trim()}”.</p>
              {noSearch ? <p>Search is not on this page. Open Patients to search.</p> : null}
              <div className={styles.noneActions}>
                <button
                  type="button"
                  className={buttonClass({ variant: "pri", size: "sm" })}
                  onClick={() => setNoSearch(!searchWardFlow(query.trim(), onNavigate))}
                >
                  Search BedChart
                </button>
                <button
                  type="button"
                  className={buttonClass({ variant: "sec", size: "sm" })}
                  onClick={() => setQuery("")}
                >
                  Clear
                </button>
              </div>
            </div>
          ) : showMostUsed ? (
            <section className={styles.group} aria-label="Most used">
              <h3 className={styles.groupHeading}>
                Most used
                <span className={styles.groupCount}>{mostUsed.length}</span>
              </h3>
              <div className={styles.card} data-tool-group="most-used">
                {mostUsed.map(({ entry, group }) => renderRow(entry, group))}
                <button
                  type="button"
                  className={styles.showMore}
                  onClick={() => {
                    // D-276: the button goes once pressed, so focus moves to the first tool of the full list.
                    setShowAllTools(true);
                    window.requestAnimationFrame(() =>
                      document
                        .querySelector<HTMLElement>("[data-tool-group] button, [data-tool-group] a")
                        ?.focus({ preventScroll: true }),
                    );
                  }}
                >
                  Show all {matches} tools
                  <ChevronDown aria-hidden="true" strokeWidth={1.75} />
                </button>
              </div>
              <p className={styles.searchHint}>Or type in Search tools to find any of them.</p>
            </section>
          ) : (
            groups.map((group) => (
              <section key={group.id} className={styles.group} aria-label={group.title}>
                <h3 className={styles.groupHeading}>
                  {group.title}
                  <span className={styles.groupCount}>{group.entries.length}</span>
                </h3>
                <div className={styles.card} data-tool-group={group.id}>
                  {(groupShowsAll(group) ? group.entries : group.entries.slice(0, GROUP_SHOWN)).map((entry) =>
                    renderRow(entry, group.id),
                  )}
                  {!groupShowsAll(group) ? (
                    <button
                      type="button"
                      className={styles.showMore}
                      onClick={() => {
                        setExpanded((current) => new Set(current).add(group.id));
                        // The button leaves with the fold, so focus moves to the first row it revealed.
                        window.requestAnimationFrame(() => {
                          const row = document.querySelector(`[data-tool-group="${group.id}"]`)?.children[GROUP_SHOWN];
                          const target = row?.matches("a, button") ? row : row?.querySelector("a, button");
                          if (target instanceof HTMLElement) target.focus();
                        });
                      }}
                    >
                      Show {group.entries.length - GROUP_SHOWN} more
                      <ChevronDown aria-hidden="true" strokeWidth={1.75} />
                    </button>
                  ) : null}
                </div>
              </section>
            ))
          )}
          {isPhone ? (
            <>
              {demoBlock}
              {/* Shared design parts item 8 (13 Nov 2026): on a phone, Help is a row here too, so a page with
            Back (no header Menu) still reaches it. It opens the header Menu's Help, this screen first. */}
              {!words ? (
                <section className={styles.quick} aria-label="Help">
                  <div className={styles.card}>
                    <button
                      type="button"
                      className={styles.row}
                      data-testid="ward-tools-help"
                      onClick={() => {
                        onNavigate();
                        openWardHelp("tasks");
                      }}
                    >
                      <span className={styles.rowIcon} data-group="look" aria-hidden="true">
                        <CircleHelp aria-hidden="true" strokeWidth={1.75} />
                      </span>
                      <span className={styles.rowText}>
                        <strong>How this screen works</strong> <em>Help for this page</em>
                      </span>{" "}
                      <ChevronRight className={styles.rowEnd} aria-hidden="true" strokeWidth={1.75} />
                    </button>
                  </div>
                </section>
              ) : null}
            </>
          ) : null}
        </div>

        {twoPane ? (
          <section
            className={styles.pane}
            aria-label={(paneEntry?.key === "demo" ? "Demo controls" : paneEntry?.name) ?? "Tool"}
            id={shown ? `ward-tools-${shown}` : undefined}
          >
            {paneEntry ? (
              <>
                <header className={styles.paneHead}>
                  {(() => {
                    const entry = paneEntry;
                    const Icon = entry.icon;
                    return (
                      <>
                        <span className={styles.rowIcon} data-group={groupOf(entry.key)} aria-hidden="true">
                          <Icon aria-hidden="true" strokeWidth={1.75} />
                        </span>
                        <span className={styles.rowText}>
                          <strong>{entry.name}</strong>
                          <em>{entry.detail}</em>
                        </span>
                      </>
                    );
                  })()}
                </header>
                <div className={styles.paneBody}>{paneEntry.body}</div>
              </>
            ) : (
              <p className={styles.quiet}>Choose a tool.</p>
            )}
          </section>
        ) : null}
      </div>
    </WardDemoConfirmHold>
  );
}
