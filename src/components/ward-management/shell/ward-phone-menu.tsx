"use client";

import dynamic from "next/dynamic";
import { withLoadRetry } from "@/components/ward-management/load-retry";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type ComponentType,
  type RefObject,
} from "react";
import { Activity, BedSingle, House, Bell, Clock3, Plus, Wrench } from "lucide-react";

import { useMobileKeyboard } from "@/components/ward-management/shell/use-mobile-keyboard";
import { SrOnly } from "@/components/wf";
import { useWardNavCounts } from "@/components/ward-management/use-ward-nav-counts";
import {
  CHROME_ROLE_LABELS,
  wardTasksAreActionableForRole,
  type WardChromeRole,
} from "@/components/ward-management/ward-chrome-role";
import { WARD_ALERTS_HREF } from "@/components/ward-management/ward-nav";
import { wardNavCountLabel } from "@/components/ward-management/ward-nav-counts";
import { activeTaskItems } from "@/components/ward-management/ward-act-now-items";
import { alertsNowFigures } from "@/components/ward-management/ward-alerts-figures";
import { acceptedReferralsAwaitingPull } from "@/components/ward-management/referrals/accepted-awaiting-pull";
import { useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { preloadWhenIdle } from "../preload-when-idle";

import { isPhoneViewport, subscribeWardMenu } from "./ward-drawer-bus";
import { announceToWardShell } from "./ward-live-region";
import {
  BED_FINDER_MENU_ID as BED_FINDER_ID,
  findHolds,
  foldLoneWhere,
  isActiveRailEntry,
  railEntries,
  roleMenu,
  type RailEntry,
} from "./ward-rail-entries";
import { requestToolsTool } from "../tools/ward-tools-open";
import { useAccessNavFilter } from "./ward-access";
import { useWardFeatureFlagCheck } from "./ward-feature-flag-store";
import { isPhoneDesktopOnlyPath } from "./ward-phone-desktop-only";
import { useDeskRoleLabel, useEffectiveWardAccess } from "./ward-access-store";
import { CountChip, countIn } from "./ward-phone-menu-parts";
import { phoneCreateLabel, usePhoneCreateOptions } from "./ward-phone-create-options";
import styles from "./ward-phone-menu.module.css";
import pageDock from "./ward-phone-page-dock.module.css";

/**
 * Phone menu (Josh, 10 Oct 2026, locked from the phone header and navigation mockups, set 9 with
 * the set 10 "Rise" plus). PHONE ONLY: the bar mounts it, and the rail's own sheet stays the menu
 * above 48rem, so desktop is unchanged.
 *
 * A tall bottom sheet: who you are working as, a page filter, what needs you, your other places,
 * then every page in the rail's own groups, and More. Nothing is listed twice. Every figure is the
 * rail's own `wardNavCounts` or the shared act-now list, never typed here.
 *
 * Device audit option A (Josh, 11 Oct 2026): the dock (two places for the role, a raised + that
 * rises out of the dock's curved edge, Tasks and Activity) sits on every phone page, not in the
 * Menu's foot. Needs you holds only what is act-now or overdue.
 */

/** A page in the dock: a rail entry id and what the role calls it there. */
type DockPage = { readonly kind: "page"; readonly id: string; readonly label: string };

/**
 * A dock slot right of the +. `queue` is the coordinator's one Alerts queue or, where that is not
 * this desk's, the Tasks drawer (today's behaviour). `alerts` is the Alerts screen, `activity` the
 * Activity drawer and `bed-finder` the Tools bed finder.
 */
type DockSlot =
  | DockPage
  | { readonly kind: "queue" }
  | { readonly kind: "alerts" }
  | { readonly kind: "activity" }
  | { readonly kind: "bed-finder"; readonly label: string }
  | { readonly kind: "tools" };

const page = (id: string, label: string): DockPage => ({ kind: "page", id, label });

type ResolvedDockSlot =
  Exclude<DockSlot, DockPage> | { readonly kind: "page"; readonly entry: RailEntry; readonly label: string };

/**
 * C2 (Josh, 19 Oct 2026): a bottom bar per role. Two places left of the +, two slots right of it.
 * A ward gets My ward, Referrals, +, Alerts, Handover; the other roles in the B1 table get the same
 * idea from their own menu. A slot the desk cannot open is left out.
 *
 * A phone dock per desk (Josh, 31 Oct 2026: "decide what is the most useful, specific to the
 * role"): the bed coordinator's dock is kept as designed; every other desk gets the pages it uses
 * most, with Alerts straight after the + on every desk that has one. A page that leaves the dock
 * stays in the phone Menu. Handover stays off the dock for the nurse in charge and the bed manager;
 * it remains on My ward and in the Menu.
 */
const DOCK: Record<WardChromeRole, { readonly left: readonly DockPage[]; readonly right: readonly DockSlot[] }> = {
  coordinator: {
    // Josh, 8 Nov 2026: Home already lists the people to move (Flow, To decide), so the slot beside
    // it shows the beds (Capacity). Tools, the coordinator's controls, replaces Activity, which
    // Home's changes chip and the Menu's Activity row still open. Referrals stays in the Menu.
    left: [page("command", "Home"), page("capacity", "Capacity")],
    right: [{ kind: "queue" }, { kind: "tools" }],
  },
  // Nurse in charge: who is arriving and leaving all shift beats Handover.
  ward: {
    left: [page("wards", "My ward"), page("referrals", "Referrals")],
    right: [{ kind: "alerts" }, page("movements", "Movements")],
  },
  ed: {
    left: [page("ed", "My ED"), page("referrals", "Referrals")],
    right: [{ kind: "alerts" }, { kind: "bed-finder", label: "Find a bed" }],
  },
  officer: {
    left: [page("officer", "My jobs"), page("alerts", "Alerts")],
    right: [page("on-call", "On-call"), { kind: "activity" }],
  },
  // Community clinician: where the team's patients are in the bed journey beats the event log.
  community: {
    left: [page("community", "My team"), page("referrals", "Referrals")],
    right: [{ kind: "alerts" }, page("movements", "Movements")],
  },
  // Site bed manager: the site's people waiting in ED for a bed beat Handover.
  bed_manager: {
    left: [page("capacity", "Capacity"), page("hub", "Find")],
    right: [{ kind: "alerts" }, page("delays", "Waiting")],
  },
  // Executive: the overview. Its Alerts list is the bed coordinator's and is empty here, so the slot
  // goes to Capacity. Home is not open to this desk, so the dock reads Statistics, Capacity, Activity.
  executive: {
    left: [page("command", "Home"), page("statistics", "Statistics")],
    right: [page("capacity", "Capacity"), { kind: "activity" }],
  },
};

/** The access admin borrows the executive's chrome but works in Governance. */
const ADMIN_DOCK: { readonly left: readonly DockPage[]; readonly right: readonly DockSlot[] } = {
  left: [page("governance", "Governance")],
  right: [{ kind: "activity" }],
};

/** Counted pages that are work waiting on someone. Capacity counts free beds, so it is not here. */
/** Pages whose count joins Needs you, only while it is urgent (overdue). */
const OVERDUE_NEED_IDS = ["delays", "discharges"] as const;

export type WardPhoneMenuProps = {
  /** The bar's Menu button, where focus returns when the menu closes. */
  returnFocusRef: RefObject<HTMLButtonElement | null>;
  tasksCount: number;
  activityUnread: number;
  /** Opens one of the bar's own drawers once the menu has closed. */
  /** `opener` is the dock button that opened the drawer, where its close returns focus (DR-08). */
  onOpenDrawer: (id: "tasks" | "activity" | "tools", opener?: HTMLElement) => void;
  onNewReferral: () => void;
};

export type CountMap = ReturnType<typeof useWardNavCounts>["counts"];
export type DrawerId = "tasks" | "activity" | "tools";

/** What the menu lists, for this role and these counts. Pure, so the sheet only renders it. */
function phoneMenuModel(
  role: WardChromeRole,
  counts: CountMap,
  dockRole: WardChromeRole = role,
  flagOn?: Parameters<typeof railEntries>[0],
  accessNav: (entries: readonly RailEntry[]) => RailEntry[] = (entries) => [...entries],
  roleLabel: string = CHROME_ROLE_LABELS[role],
  accessAdmin = false,
) {
  // A page that needs a larger screen (the bed meeting TV view) is not offered on a phone at all.
  // Role access plan: only the screens the desk's role may open.
  const entries = accessNav(railEntries(flagOn)).filter((entry) => !isPhoneDesktopOnlyPath(entry.href));
  const byId = new Map(entries.map((entry) => [entry.id, entry]));
  const resolve = (slot: DockSlot): ResolvedDockSlot[] => {
    // The Alerts tab only for a desk that may open the Alerts screen (role access plan).
    if (slot.kind === "alerts") return byId.has("alerts") ? [slot] : [];
    if (slot.kind !== "page") return [slot];
    const entry = byId.get(slot.id);
    return entry ? [{ kind: "page", entry, label: slot.label }] : [];
  };
  const dockSlots = accessAdmin ? ADMIN_DOCK : DOCK[dockRole];
  const dock = dockSlots.left.flatMap(resolve);
  const dockRight = dockSlots.right.flatMap(resolve);
  const needs = strictNeeds(byId, counts);
  // Nothing twice: a page in the dock or under Needs you leaves its group, and New referral is the +.
  const shown = new Set([
    "referral-intake",
    ...[...dock, ...dockRight].flatMap((slot) => (slot.kind === "page" ? [slot.entry.id] : [])),
    ...(dockRight.some((slot) => slot.kind === "alerts") ? ["alerts"] : []),
    ...(dockRight.some((slot) => slot.kind === "bed-finder") ? [BED_FINDER_ID] : []),
    ...needs.flatMap((need) => (need.entryId ? [need.entryId] : [])),
  ]);
  // B1 (Josh, 19 Oct 2026): the role's own menu first, then everything else in the rail's groups.
  // The access admin's own menu leads with Governance, as on the rail.
  const menu = roleMenu(entries, role, accessAdmin);
  // Q268 (Josh, 2 Nov 2026): the dock's queue slot reads Alerts and opens the Alerts screen, so the
  // Menu does not list Alerts a second time (Q177's extra row went with its "Tasks" name).
  const main = menu.main.filter((item) => !shown.has(item.id));
  const groups = foldLoneWhere(
    [
      // V5-31 (D-436): "Your desk", not the role again (the name card above already says it).
      { label: "Your desk", entries: main },
      ...menu.more.map((group) => ({
        ...group,
        entries: group.entries.filter((entry) => !shown.has(entry.id) && !findHolds(role, entry.id)),
      })),
    ].filter((group) => group.entries.length > 0),
  );
  return { entries, byId, dock, dockRight, needs, groups };
}

/**
 * Needs you (device audit option A, 11 Oct 2026) holds only what is act-now or overdue. The first
 * row is the act-now tasks: the same red rows Tasks leads with (`activeActNowItems`), which the
 * notifier and phone push also read. Home's "Overdue" counts queue referrals past their wait, a
 * different thing, so this row keeps its own noun. Then Waiting's severe causes (its count's `need`,
 * so Waiting also keeps its own row and badge) and Discharges while its count is urgent. Movements'
 * "still open" and Referrals' "awaiting a decision" stay in their groups.
 */
export type NeedRow = {
  id: string;
  /** The rail entry this row stands for, so it leaves its group. */
  entryId?: string;
  label: string;
  meta: string;
  count: number;
  /** A page to open, or the Tasks drawer when absent. */
  href?: string;
  icon: typeof Plus;
  actNow: boolean;
};

function strictNeeds(byId: ReadonlyMap<string, RailEntry>, counts: CountMap): NeedRow[] {
  const rows: NeedRow[] = [];
  for (const id of OVERDUE_NEED_IDS) {
    const entry = byId.get(id);
    const count = countIn(counts, id);
    // A badge that leads with its screen's own figure carries the act-on figure as `need`
    // (Waiting: the severe causes); otherwise the badge itself is the figure while it is urgent.
    const need = count?.need ?? (count?.urgent ? count : undefined);
    if (entry && need && need.value > 0) {
      rows.push({
        id,
        // A `need` is a different figure from the badge, so the page keeps its own row and badge.
        entryId: count?.need ? undefined : id,
        // Audit 6 (Josh, 20 Oct 2026): Waiting's severe causes are "At a time limit", so the menu
        // no longer shows two rows called Waiting with different numbers.
        label: id === "delays" && count?.need ? "At a time limit" : entry.label,
        // Phone Menu redesign (approved 31 Oct 2026): the line names what the row counts, and a time
        // limit takes the clock.
        meta: id === "delays" && count?.need ? "people in Waiting" : need.noun,
        count: need.value,
        // shell-9: Delays opens filtered to the severe causes this row counts.
        href: id === "delays" ? `${entry.href}?show=severe` : entry.href,
        icon: id === "delays" && count?.need ? Clock3 : entry.icon,
        actNow: false,
      });
    }
  }
  return rows;
}

function actNowNeed(actNow: number, oneAlertsQueue: boolean): NeedRow[] {
  if (actNow <= 0) return [];
  // One Alerts queue: the row names Alerts and opens the Alerts screen, as the dock tab does.
  return oneAlertsQueue
    ? [
        {
          id: "act-now",
          label: "Act-now alerts",
          meta: "to act on in Alerts",
          count: actNow,
          href: WARD_ALERTS_HREF,
          icon: Bell,
          actNow: true,
        },
      ]
    : [
        {
          id: "act-now",
          label: "Act-now alerts",
          meta: "to act on in Alerts",
          count: actNow,
          icon: Bell,
          actNow: true,
        },
      ];
}

function announceGo(pathname: string, entry: RailEntry) {
  const active = isActiveRailEntry(pathname, entry);
  announceToWardShell(active ? `${entry.label}. This is the screen you are on.` : `${entry.label}.`);
}

/**
 * F-19 (WCAG 2.5.3): the name comes from the visible label plus a screen-reader-only tail, so it
 * starts with the word on screen ("Referrals, 7 awaiting a decision") and voice control can say it.
 * No aria-label: the visible count chip is hidden from the name and repeated in the tail.
 */
function dockTail(label: string, value: number | undefined, detail: string, plain: string): string {
  if (value) return `, ${value > 99 ? "99+" : value} ${detail}`;
  return plain.startsWith(label) ? plain.slice(label.length) : "";
}

/**
 * Final round (Josh, 31 Oct 2026): a label longer than this ("Coming and going") takes two lines,
 * and its dock gives every tab the same two-line label area under a top-aligned icon.
 */
const DOCK_ONE_LINE_CHARS = 12;

function DockFace({
  icon: Icon,
  label,
  count,
  tail,
  actNow = false,
}: {
  icon: typeof Plus;
  label: string;
  count: number | undefined;
  tail: string;
  /** P20 (D-375): a small red mark, only while something needs acting on now. */
  actNow?: boolean;
}) {
  return (
    <>
      <span className={styles.dockIcon} aria-hidden="true">
        <Icon aria-hidden="true" strokeWidth={1.75} />
        <CountChip value={count} className={styles.dockCount} />
        {actNow ? <span className={styles.dockActMark} data-testid="ward-phone-dock-act-mark" /> : null}
      </span>
      <span className={styles.dockLabel}>{label}</span>
      {tail ? <SrOnly>{tail}</SrOnly> : null}
    </>
  );
}

function PhoneDock({
  places,
  right,
  counts,
  pathname,
  tasksCount,
  actNowCount,
  activityUnread,
  oneAlertsQueue,
  onGo,
  onCreate,
  canCreate,
  createLabel,
  onDrawer,
}: {
  places: ResolvedDockSlot[];
  /** C2: the two slots right of the +, per role. */
  right: ResolvedDockSlot[];
  counts: CountMap;
  pathname: string;
  tasksCount: number;
  /** Act now figure; the Alerts tab shows its red mark only while this is above 0. */
  actNowCount: number;
  /** One Alerts queue: the Alerts tab opens the coordinator's queue on the Alerts screen. */
  oneAlertsQueue: boolean;
  activityUnread: number;
  onGo: (entry: RailEntry) => void;
  onCreate: (opener: HTMLElement) => void;
  /** False on a desk with nothing to start (executive, access admin): no + is drawn. */
  canCreate: boolean;
  /** C4: the +'s spoken name, built from the same gated list as its sheet. */
  createLabel: string;
  onDrawer: (id: DrawerId, opener?: HTMLElement) => void;
}) {
  const alertsLink = (count: number | undefined) => (
    <Link
      key="alerts"
      href={WARD_ALERTS_HREF}
      prefetch={true}
      className={styles.dockItem}
      aria-current={pathname.replace(/\/+$/u, "") === WARD_ALERTS_HREF ? "page" : undefined}
      data-testid="ward-phone-menu-alerts"
      onClick={() => announceToWardShell("Alerts.")}
    >
      <DockFace
        icon={Bell}
        label="Alerts"
        count={count}
        tail={count === undefined ? "" : dockTail("Alerts", count, "outstanding", `Alerts, ${count} outstanding`)}
        actNow={actNowCount > 0}
      />
    </Link>
  );
  const slot = (item: ResolvedDockSlot) => {
    switch (item.kind) {
      case "page": {
        const { entry, label } = item;
        const count = countIn(counts, entry.id);
        return (
          <Link
            key={entry.id}
            href={entry.href}
            prefetch={true}
            className={styles.dockItem}
            aria-current={isActiveRailEntry(pathname, entry) ? "page" : undefined}
            data-testid="ward-phone-dock-link"
            onClick={() => onGo(entry)}
          >
            {/* Home is the house in the dock (v10 phone mockup); the rail keeps its own icon. */}
            <DockFace
              icon={entry.id === "command" ? House : entry.icon}
              label={label}
              count={count?.value}
              tail={dockTail(label, count?.value, count?.noun ?? "", wardNavCountLabel(label, count))}
            />
          </Link>
        );
      }
      case "queue":
        // Q268 (Josh, 2 Nov 2026): the coordinator's dock says Alerts, with the bell, as the header and
        // Menu do (one name and one icon on every desk, 31 Oct). It replaces Q177's "Tasks".
        // Josh, 4 Nov 2026: Alerts opens the same drawer as the desktop bell on a phone too. The
        // drawer's foot still opens the full Alerts screen.
        return (
          <button
            key="tasks"
            type="button"
            className={styles.dockItem}
            aria-haspopup="dialog"
            aria-current={oneAlertsQueue && pathname.replace(/\/+$/u, "") === WARD_ALERTS_HREF ? "page" : undefined}
            data-testid="ward-phone-menu-tasks"
            onClick={() => onDrawer("tasks")}
          >
            <DockFace
              icon={Bell}
              label="Alerts"
              count={tasksCount}
              tail={dockTail("Alerts", tasksCount, "outstanding", `Alerts, ${tasksCount} outstanding`)}
              actNow={actNowCount > 0}
            />
          </button>
        );
      case "alerts":
        // The desk's own Alerts screen. The count is the coordinator's queue, so it is not shown here.
        return alertsLink(undefined);
      case "activity":
        return (
          <button
            key="activity"
            type="button"
            className={styles.dockItem}
            aria-haspopup="dialog"
            data-testid="ward-phone-menu-activity"
            onClick={(event) => onDrawer("activity", event.currentTarget)}
          >
            <DockFace
              icon={Activity}
              label="Activity"
              count={activityUnread}
              tail={dockTail("Activity", activityUnread, "unread", "Activity")}
            />
          </button>
        );
      case "tools":
        // Josh, 8 Nov 2026: the coordinator's Tools sheet, one tap from every phone page.
        return (
          <button
            key="tools"
            type="button"
            className={styles.dockItem}
            aria-haspopup="dialog"
            data-testid="ward-phone-dock-tools"
            onClick={(event) => onDrawer("tools", event.currentTarget)}
          >
            <DockFace icon={Wrench} label="Tools" count={undefined} tail="" />
          </button>
        );
      case "bed-finder":
        return (
          <button
            key="bed-finder"
            type="button"
            className={styles.dockItem}
            aria-haspopup="dialog"
            data-testid="ward-phone-dock-bed-finder"
            onClick={(event) => {
              requestToolsTool("bed-finder", event.currentTarget);
              announceToWardShell(`${item.label}.`);
            }}
          >
            <DockFace icon={BedSingle} label={item.label} count={undefined} tail="" />
          </button>
        );
    }
  };
  // B6-05 (device sweep, 24 Oct 2026): a desk with fewer than two slots a side keeps the + in the
  // middle column, under the dock's centred hump, with empty cells beside it. A desk with nothing to
  // start (transport officer, executive, access admin) has no + and no hump, so its tabs share the
  // dock's width evenly instead of leaving blank slots (Josh, 30 Oct 2026).
  const gap = (count: number, side: string) =>
    canCreate
      ? Array.from({ length: Math.max(0, 2 - count) }, (_, index) => (
          <span key={`${side}-gap-${index}`} aria-hidden="true" />
        ))
      : null;
  const tabCount = places.length + right.length;
  const twoLine = [...places, ...right].some((item) => "label" in item && item.label.length > DOCK_ONE_LINE_CHARS);
  return (
    <nav
      className={twoLine ? `${styles.dock} ${styles.twoLine}` : styles.dock}
      aria-label="Quick open"
      data-testid="ward-phone-dock"
      style={canCreate || tabCount === 0 ? undefined : { gridTemplateColumns: `repeat(${tabCount}, minmax(0, 1fr))` }}
    >
      {gap(places.length, "left")}
      {places.map(slot)}
      {canCreate ? (
        <span className={styles.riseSlot}>
          <button
            type="button"
            className={styles.rise}
            aria-label={createLabel}
            aria-haspopup="dialog"
            data-testid="ward-phone-create"
            onClick={(event) => onCreate(event.currentTarget)}
          >
            <Plus aria-hidden="true" strokeWidth={2} />
          </button>
        </span>
      ) : null}
      {right.map(slot)}
      {gap(right.length, "right")}
    </nav>
  );
}

export type PhoneMenuModel = ReturnType<typeof phoneMenuModel>;

/**
 * The bar's Activity sheet on a phone. DR-08: closing returns focus to the dock button that opened
 * it; an open from the Menu sheet passes no opener and falls back to Menu or Back. DR-12: its list
 * scrolls, so the body takes a tab stop and a name. Above the phone it returns to the bar's trigger.
 */
export function usePhoneActivitySheet(
  isPhone: boolean,
  phoneReturnTarget: RefObject<HTMLElement | null>,
  desktopTrigger: RefObject<HTMLElement | null>,
  openPopover: (id: DrawerId) => void,
) {
  const openerRef = useRef<HTMLElement | null>(null);
  const returnFocusRef = useMemo<RefObject<HTMLElement | null>>(
    () => ({
      get current() {
        const opener = openerRef.current;
        return opener?.isConnected ? opener : phoneReturnTarget.current;
      },
    }),
    [phoneReturnTarget],
  );
  const openFromPhone = useCallback(
    (id: DrawerId, opener?: HTMLElement) => {
      if (id === "activity") openerRef.current = opener ?? null;
      openPopover(id);
    },
    [openPopover],
  );
  return {
    openFromPhone,
    sheetProps: isPhone
      ? { returnFocusRef, bodyTabIndex: 0, bodyLabel: "Activity list" }
      : { returnFocusRef: desktopTrigger },
  };
}

/**
 * The Menu and Create sheets (their rows, search and More) are their own chunk, so a phone's first
 * load carries only the dock. They load once the browser is idle, so a tap normally finds them
 * already there. A failed load (offline before the code arrived) retries each time the menu opens.
 */
const loadMenuSheets = () => import("./ward-phone-menu-sheet");
type PhoneMenuSheetsProps = ComponentProps<(typeof import("./ward-phone-menu-sheet"))["PhoneMenuSheets"]>;
const PhoneMenuSheets = dynamic(
  withLoadRetry(() =>
    loadMenuSheets().then(
      (m) => m.PhoneMenuSheets,
      () => PhoneMenuSheetsRetry,
    ),
  ),
  { ssr: false },
);
preloadWhenIdle(loadMenuSheets);

function PhoneMenuSheetsRetry(props: PhoneMenuSheetsProps) {
  const [Sheets, setSheets] = useState<ComponentType<PhoneMenuSheetsProps> | null>(null);
  const opened = props.open || props.createOpen || props.switcherOpen;
  const latest = useRef(props);
  useEffect(() => {
    latest.current = props;
  });
  useEffect(() => {
    if (Sheets || !opened) return;
    let live = true;
    loadMenuSheets().then(
      (m) => {
        if (live) setSheets(() => m.PhoneMenuSheets);
      },
      () => {
        if (!live) return;
        // Close what was opened, so the next tap is a fresh open that retries the load.
        latest.current.onClose();
        latest.current.onCloseCreate();
        latest.current.onCloseSwitcher();
        announceToWardShell("Menu could not load. Check the connection, then try again.");
      },
    );
    return () => {
      live = false;
    };
  }, [Sheets, opened]);
  return Sheets ? <Sheets {...props} /> : null;
}

export function WardPhoneMenu({
  returnFocusRef,
  tasksCount,
  activityUnread,
  onOpenDrawer,
  onNewReferral,
}: WardPhoneMenuProps) {
  const pathname = usePathname() ?? "";
  const { counts, shellRole } = useWardNavCounts();
  const accessAdmin = useEffectiveWardAccess().role === "admin";
  const deskRoleLabel = useDeskRoleLabel(shellRole);
  const [open, setOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  // The sheets mount on the first open, not on page load: mounting the dynamic component would fetch
  // its chunk straight away instead of when the browser is idle.
  const [sheetsMounted, setSheetsMounted] = useState(false);
  if (!sheetsMounted && (open || createOpen || switcherOpen)) setSheetsMounted(true);
  const [query, setQuery] = useState("");
  // DR-08: Create returns focus to the dock's + that opened it, not to Menu. Cleared when Menu opens,
  // so the Menu sheet still returns to Menu.
  const createOpenerRef = useRef<HTMLElement | null>(null);
  // F-07: marks <html data-wf-keyboard> so the dock hides and pinned footers lift over the keyboard.
  useMobileKeyboard({ trackState: false });

  useEffect(
    () =>
      subscribeWardMenu(() => {
        // The rail's own sheet answers above 48rem.
        if (!isPhoneViewport()) return;
        setQuery("");
        createOpenerRef.current = null;
        setOpen(true);
        announceToWardShell("Menu opened.");
      }),
    [],
  );

  // One order for the signed-in person (device audit, 11 Oct 2026), as the desktop rail.
  // Q162 (Josh, 1 Nov 2026): each person keeps their own dock on every page, Transport included.
  // A signed-in transport officer still gets the officer's dock (A4-15), from their own role.
  const dockRole = shellRole;
  const flagOn = useWardFeatureFlagCheck();
  const accessNav = useAccessNavFilter();
  const {
    entries,
    byId,
    dock,
    dockRight,
    needs: overdueNeeds,
    groups,
  } = phoneMenuModel(shellRole, counts, dockRole, flagOn, accessNav, deskRoleLabel, accessAdmin);
  // Act-now tasks are the signed-in person's, gated as the bar's Tasks list is (`shellRole`).
  const {
    movements,
    units,
    configuration,
    inboxSnoozes,
    leaveBeds,
    admissions,
    patients,
    referrals,
    supportNotifications,
    plannedAdmissions,
    broadcastAlerts,
    now: flowNow,
  } = useWardFlowSelect(
    "movements",
    "units",
    "configuration",
    "inboxSnoozes",
    "leaveBeds",
    "admissions",
    "patients",
    "referrals",
    "supportNotifications",
    "plannedAdmissions",
    "broadcastAlerts",
    "now",
  );
  // `useWardFlowSelect` returns a new object each render, so the memo lists the fields it reads, not
  // that object: typing in the menu search must not recount the act-now tasks.
  const actNowCount = useMemo(
    () =>
      wardTasksAreActionableForRole(shellRole)
        ? // Q260: Act now as Home and Alerts count it, accepted referrals awaiting a bed pull included.
          alertsNowFigures(
            activeTaskItems(
              {
                movements,
                units,
                configuration,
                inboxSnoozes,
                leaveBeds,
                admissions,
                patients,
                referrals,
                supportNotifications,
                plannedAdmissions,
                broadcastAlerts,
                // The bar's shape exactly, so this reuses the bar's task list instead of building its own
                // on every page load (F-11). The wording setting changes no act-now row.
                stuckHandoverMinutes: configuration.transportBookedTargetMinutes,
              },
              flowNow,
            ),
            acceptedReferralsAwaitingPull(referrals, units, movements).length,
          ).actNow
        : 0,
    [
      shellRole,
      movements,
      units,
      configuration,
      inboxSnoozes,
      leaveBeds,
      admissions,
      patients,
      referrals,
      supportNotifications,
      plannedAdmissions,
      broadcastAlerts,
      flowNow,
    ],
  );
  // One Alerts queue only for the bed coordinator's desk (whose list it is, as the act-now count
  // above) when its role may open the Alerts screen. Others keep the Tasks drawer.
  const oneAlertsQueue =
    wardTasksAreActionableForRole(shellRole) &&
    accessNav([{ id: "alerts", href: WARD_ALERTS_HREF, label: "Alerts" }]).length > 0;
  const needs = [...actNowNeed(actNowCount, oneAlertsQueue), ...overdueNeeds];
  // Q268 (Josh, 2 Nov 2026): the dock's queue slot reads Alerts; the Menu lists it once, in the dock.
  const menuGroups = groups;

  const sheetReturnRef = useMemo<RefObject<HTMLButtonElement | null>>(
    () => ({
      get current() {
        const opener = createOpenerRef.current;
        return opener instanceof HTMLButtonElement && opener.isConnected ? opener : returnFocusRef.current;
      },
    }),
    [returnFocusRef],
  );
  const createOptions = usePhoneCreateOptions(byId);
  const close = () => setOpen(false);
  const closeCreate = () => setCreateOpen(false);
  const go = (entry: RailEntry) => {
    announceGo(pathname, entry);
    close();
  };
  const drawer = (id: DrawerId, opener?: HTMLElement) => {
    close();
    onOpenDrawer(id, opener);
  };
  const create = (opener?: HTMLElement) => {
    createOpenerRef.current = opener ?? null;
    close();
    setCreateOpen(true);
    announceToWardShell("Create opened.");
  };
  const refer = () => {
    close();
    onNewReferral();
  };
  return (
    <>
      {sheetsMounted ? (
        <PhoneMenuSheets
          open={open}
          onClose={close}
          query={query}
          onQuery={setQuery}
          returnFocusRef={sheetReturnRef}
          shellRole={shellRole}
          pathname={pathname}
          counts={counts}
          entries={entries}
          byId={byId}
          needs={needs}
          groups={menuGroups}
          onGo={go}
          onRefer={refer}
          onDrawer={drawer}
          switcherOpen={switcherOpen}
          onSwitch={() => {
            close();
            setSwitcherOpen(true);
          }}
          onCloseSwitcher={() => setSwitcherOpen(false)}
          createOpen={createOpen}
          onCloseCreate={closeCreate}
          onNewReferral={onNewReferral}
        />
      ) : null}

      {/* The dock on every phone page (device audit option A). Hidden above 48rem by its CSS. */}
      <div
        className={`${pageDock.pageDock} ${pageDock.rise}`}
        data-wf-page-dock="rise"
        data-wf-create={createOptions.any ? undefined : "none"}
      >
        <PhoneDock
          places={dock}
          right={dockRight}
          counts={counts}
          pathname={pathname}
          tasksCount={tasksCount}
          actNowCount={actNowCount}
          activityUnread={activityUnread}
          oneAlertsQueue={oneAlertsQueue}
          onGo={(entry) => announceGo(pathname, entry)}
          onCreate={create}
          canCreate={createOptions.any}
          // This older sheet has no triage row, so its + never names one.
          createLabel={phoneCreateLabel({ ...createOptions, canTriage: false })}
          onDrawer={drawer}
        />
      </div>
    </>
  );
}
