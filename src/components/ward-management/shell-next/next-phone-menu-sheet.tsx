"use client";

// Fork of the retired ward-phone-menu-sheet (removed by SA-20, D-606) (shell-next, Josh, 31 Oct 2026):
// the phone Menu gains a top block (the desk's capacity card and Activity) passed in as `top`.

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment, useContext, useEffect, useState, type ReactNode, type RefObject } from "react";
import {
  Activity,
  BedSingle,
  Check,
  ClipboardList,
  ClipboardPen,
  Inbox,
  Clock3,
  Lock,
  LogOut,
  Plus,
  Repeat,
  RotateCcw,
  Settings,
  UserPlus,
  Wrench,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { Sheet } from "@/components/wf/sheet";
import { Dot } from "@/components/wf";
import type { WardChromeRole } from "@/components/ward-management/ward-chrome-role";
import { WARD_ADD_PERSON_HREF, WARD_TRIAGE_NEW_HREF } from "@/components/ward-management/ward-nav";
import { wardNavCountLabel, type WardNavCount } from "@/components/ward-management/ward-nav-counts";
import { OperatorSwitcherModal } from "@/components/ward-management/settings/operator-switcher-modal-lazy";

import { useWardDataMode } from "@/components/ward-management/ward-shared-access";
import { useCanLeaveDemo, useLeaveDemo } from "@/components/ward-management/shell/leave-demo";
import { useResetDemo } from "@/components/ward-management/demo-reset/ward-reset-demo";
import { SharedSessionContext } from "@/components/ward-management/shell/ward-shared-session-context";
import { settingsHref, unitHref } from "@/components/ward-management/shell/ward-facade";
import { lockNow } from "@/components/ward-management/shell/ward-menu-events";
import { announceToWardShell } from "@/components/ward-management/shell/ward-live-region";
import {
  isActiveRailEntry,
  isRoleMenuAction,
  type RailEntry,
  type RoleMenuAction,
} from "@/components/ward-management/shell/ward-rail-entries";
import { requestToolsTool } from "@/components/ward-management/tools/ward-tools-open";
import {
  usePhoneCreateOptions,
  type PhoneCreateId,
} from "@/components/ward-management/shell/ward-phone-create-options";
import {
  Chevron,
  chipText,
  CountChip,
  countIn,
  type PageRowRender,
  Section,
} from "@/components/ward-management/shell/ward-phone-menu-parts";
import { WardMyWards } from "@/components/ward-management/shell/ward-my-wards";
import { useAwaitingTriageCount } from "@/components/ward-management/triage/use-triage-people";
import { useEffectiveWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { useCanOpenHref } from "@/components/ward-management/shell/ward-access";
import {
  ACCESS_ADMIN_PERSONA,
  DESK_PERSONAS,
  useDeskPersona,
} from "@/components/ward-management/shell/ward-desk-personas";
import { useShellPersonaRole } from "@/components/ward-management/settings/persona-sync";
import type { CountMap, DrawerId, PhoneMenuModel } from "./next-phone-menu";
import type { DockOption } from "@/components/ward-management/shell-next/next-phone-menu";
import { updateBedHref } from "@/components/ward-management/shell-next/update-bed-href";
import { NEW_CHOICES, NEW_SHEET_DESCRIPTION } from "@/components/ward-management/shell-next/next-new-choices";
import styles from "@/components/ward-management/shell/ward-phone-menu.module.css";
import { PhoneAppearanceRow } from "@/components/ward-management/shell-next/next-phone-appearance-row";
import editStyles from "@/components/ward-management/shell-next/next-create-edit.module.css";
import dockStyles from "@/components/ward-management/shell-next/next-phone-dock.module.css";

/**
 * What the + starts. New referral is real; the rest open the page where that work is done.
 * Book transport is left out (audit round 2, A4-10) until a phone booking entry is wired: it opened
 * the officer's job list, which cannot start a booking.
 */
/*
 * shell-5 (13 Oct 2026): the Create items match the + button's name. Add patient joins (transport stays
 * out until a phone booking entry exists, per A4-10);
 * a delay is logged on its patient, so the row says it starts by choosing them. `href` names a page
 * that is not a Menu entry. UX audit (21 Oct 2026): "Transport jobs" left, as it is a page to look at,
 * not something to start, and the menu already lists Transport.
 */
const CREATE_LINKS: readonly {
  id: PhoneCreateId;
  label: string;
  meta: string;
  icon: LucideIcon;
  href?: string;
}[] = [
  {
    id: "add-patient",
    label: "Add patient",
    meta: "New record",
    icon: UserPlus,
    href: WARD_ADD_PERSON_HREF,
  },
  {
    id: "delays",
    label: "Go to Waiting",
    meta: "To record a delay: choose the patient, then the reason",
    icon: Clock3,
  },
  { id: "wards", label: "Update a bed", meta: "Choose the ward, then open or close the bed", icon: BedSingle },
];

/** Marks the first row that goes to a page, after the rows that make something new. */
const startsPages = (key: string, previous: string | undefined) =>
  previous !== undefined && isPageStart(key) && !isPageStart(previous) ? "" : undefined;
const isPageStart = (key: string) => key === "delays" || key === "wards";

function RowBody({ icon: Icon, label, meta }: { icon: typeof Plus; label: string; meta?: ReactNode }) {
  return (
    <>
      <Icon aria-hidden="true" className={styles.rowIcon} strokeWidth={1.75} />
      {/* axe 4.14 joins visible words with no gap; these spaces take no room in the flex and grid row. */}
      <span className={styles.rowText}>
        <span className={styles.rowLabel}>{label}</span> {meta ? <span className={styles.rowMeta}>{meta}</span> : null}
      </span>{" "}
    </>
  );
}

function PageRow({
  entry,
  count,
  withMeta,
  pathname,
  onGo,
  onNewReferral,
}: {
  entry: RailEntry;
  count?: WardNavCount;
  withMeta?: boolean;
  pathname: string;
  onGo: (entry: RailEntry) => void;
  onNewReferral?: () => void;
}) {
  const meta =
    withMeta && count ? (
      <>
        <Dot tone={count.urgent ? "warning" : "neutral"} />
        <span>{count.noun}</span>
      </>
    ) : undefined;
  // axe 4.14: a row that shows its count's words reads them in the order shown, then the chip.
  const name =
    meta && count ? `${entry.label}, ${count.noun}: ${chipText(count.value)}` : wardNavCountLabel(entry.label, count);
  const face = (
    <>
      <RowBody icon={entry.icon} label={entry.label} meta={meta} />
      <CountChip value={count?.value} className={styles.count} />
      <Chevron />
    </>
  );
  // New referral (found by the filter) opens the slide-out in place, as the + does.
  if (entry.id === "referral-intake" && onNewReferral) {
    return (
      <li>
        <button
          type="button"
          className={styles.row}
          aria-label={name}
          data-testid="ward-phone-new-referral"
          onClick={onNewReferral}
        >
          {face}
        </button>
      </li>
    );
  }
  return (
    <li>
      <Link
        href={entry.href}
        prefetch={true}
        className={styles.row}
        aria-current={isActiveRailEntry(pathname, entry) ? "page" : undefined}
        aria-label={name}
        data-testid="ward-rail-link"
        onClick={() => onGo(entry)}
      >
        {face}
      </Link>
    </li>
  );
}

/** B1: a role menu item that opens a tool (the ED's Find a bed opens the Tools bed finder). */
function ActionRow({ action, onClose }: { action: RoleMenuAction; onClose: () => void }) {
  return (
    <li>
      <button
        type="button"
        className={styles.row}
        aria-haspopup="dialog"
        data-testid="ward-phone-menu-bed-finder"
        onClick={(event) => {
          onClose();
          requestToolsTool("bed-finder", event.currentTarget);
          announceToWardShell(`${action.label}.`);
        }}
      >
        <RowBody icon={action.icon} label={action.label} />
        <Chevron />
      </button>
    </li>
  );
}

function MoreSection({
  onDrawer,
  onClose,
  onSwitch,
  activityRow = false,
}: {
  onDrawer: (id: DrawerId) => void;
  onClose: () => void;
  onSwitch: () => void;
  /** Josh, 8 Nov 2026: Activity gets a row here when the desk's dock does not carry it. */
  activityRow?: boolean;
}) {
  return (
    <section aria-label="More" className={styles.section}>
      <p className={styles.heading}>More</p>
      <ul className={styles.list}>
        <li>
          <button
            type="button"
            className={styles.row}
            data-testid="ward-phone-menu-tools"
            onClick={() => onDrawer("tools")}
          >
            <RowBody icon={Wrench} label="Tools" />
            <Chevron />
          </button>
        </li>
        {activityRow ? (
          <li>
            <button
              type="button"
              className={styles.row}
              data-testid="ward-phone-menu-activity-row"
              onClick={() => onDrawer("activity")}
            >
              <RowBody icon={Activity} label="Activity" />
              <Chevron />
            </button>
          </li>
        ) : null}
        {/* R3 navigation tidy (5 Dec 2026): Edit bottom bar moved to Settings, Display. */}
        <li>
          <Link href={settingsHref()} className={styles.row} onClick={onClose}>
            <RowBody icon={Settings} label="Settings" />
            <Chevron />
          </Link>
        </li>
        <li>
          <button
            type="button"
            className={styles.row}
            data-testid="ward-phone-menu-lock-now"
            onClick={() => {
              onClose();
              lockNow();
            }}
          >
            <RowBody icon={Lock} label="Lock now" />
          </button>
        </li>
        <PhoneAppearanceRow />
        <DeskRow onSwitch={onSwitch} onClose={onClose} />
        <ResetDemoRow onClose={onClose} />
        <SignOutRow />
        <DataModeRow />
      </ul>
      <p className={styles.note}>
        <Dot tone="neutral" />
        Synthetic prototype, not approved for clinical use
      </p>
    </section>
  );
}

/**
 * The data mode, still reachable on a phone now the header's Prototype pill is desktop only: a
 * quiet row saying which data this is. Nothing when
 * the page sits outside `WardSharedAccess`.
 */
function DataModeRow() {
  const dataMode = useWardDataMode();
  if (!dataMode) return null;
  return (
    <li className={styles.dataMode} data-testid="ward-phone-menu-data-mode">
      <span className={styles.rowText}>
        <span className={styles.rowLabel}>Data mode: Prototype</span>
        <span className={styles.dataModeDetail}>{dataMode.detail}</span>
      </span>
    </li>
  );
}

/** D-693: Reset demo beside Leave the demo, in demo workspaces only. It asks first, over the Menu. */
function ResetDemoRow({ onClose }: { onClose: () => void }) {
  const resetDemo = useResetDemo(onClose);
  if (!resetDemo.offered) return null;
  return (
    <li>
      <button
        type="button"
        className={styles.row}
        aria-haspopup="dialog"
        data-testid="ward-phone-menu-reset-demo"
        onClick={resetDemo.ask}
      >
        <RowBody icon={RotateCcw} label="Reset demo" />
      </button>
      {resetDemo.confirm}
    </li>
  );
}

/**
 * Sign out of the shared board, with the account it signs out of. In the local demo on a front-door
 * site, Leave the demo instead (live audit item 22); nothing on the open local demo.
 */
function SignOutRow() {
  const session = useContext(SharedSessionContext);
  const canLeaveDemo = useCanLeaveDemo();
  const leave = useLeaveDemo();
  if (!session) {
    return canLeaveDemo ? (
      <li>
        <button type="button" className={styles.row} data-testid="ward-phone-menu-leave-demo" onClick={leave}>
          <RowBody icon={LogOut} label="Leave the demo" />
        </button>
      </li>
    ) : null;
  }
  return (
    <li>
      <button
        type="button"
        className={styles.row}
        data-testid="ward-phone-menu-sign-out"
        onClick={() => session.signOut()}
      >
        <RowBody icon={LogOut} label="Sign out" meta={session.accountEmail} />
      </button>
    </li>
  );
}

/**
 * DK1 (Josh, 3 Nov 2026): Switch desk for an account with more than one membership; in the local
 * demo, "Try another desk (demo)" opens the desk drawer the who row used to open. Nothing for a
 * signed-in account with one membership.
 */
function DeskRow({ onSwitch, onClose }: { onSwitch: () => void; onClose: () => void }) {
  const session = useContext(SharedSessionContext);
  const switchRole = session?.switchRole;
  if (session && !switchRole) return null;
  return (
    <li>
      <button
        type="button"
        className={styles.row}
        aria-haspopup={switchRole ? undefined : "dialog"}
        data-testid="ward-phone-menu-switch-workstation"
        onClick={() => {
          if (!switchRole) return onSwitch();
          // Close the sheet first, as the executive phone menu does, before the desk changes.
          onClose();
          switchRole();
        }}
      >
        <RowBody icon={Repeat} label={switchRole ? "Switch desk" : "Try another desk (demo)"} />
        <Chevron />
      </button>
    </li>
  );
}

/**
 * Who the menu is for: the desk's person and role, as the rail's person card names them. DK1 (Josh,
 * 3 Nov 2026): it no longer opens "Go to a desk"; the account rows sit under Tools and settings.
 */
function WhoLink() {
  const personaRole = useShellPersonaRole();
  const access = useEffectiveWardAccess();
  const persona = useDeskPersona(access.role === "admin" ? ACCESS_ADMIN_PERSONA : DESK_PERSONAS[personaRole]);
  return (
    <div className={styles.who} data-testid="ward-phone-menu-who">
      <span className={`${styles.avatar} ${styles.avatarInitials}`} aria-hidden="true">
        {persona.initials}
      </span>
      <span className={styles.whoText}>
        <span className={styles.whoName}>{persona.name}</span>
        {persona.role !== persona.name ? <span className={styles.whoMeta}>{persona.role}</span> : null}
      </span>
    </div>
  );
}

/** One start on the coordinator's + sheet: a page to open (`href`) or the referral form (`referral`). */
type CreateItem = {
  key: "referral" | "triage" | PhoneCreateId;
  icon: LucideIcon;
  label: string;
  meta: string;
  href?: string;
  /** New referral: opens the referral form in place. */
  referral?: true;
};

/**
 * The coordinator's + sheet : the first start (Triage, else Referral) large on top, then the rest as
 * full rows, in the desktop New menu's order (Josh, 26 Dec 2026: one order on phone and computer). R3 review fix (5 Dec 2026): the
 * layout is fixed; the Edit, Customise and Reset controls are gone, so a layout saved on this device
 * by an earlier build is ignored and its old storage key is cleared once.
 */
const LEGACY_CREATE_SHEET_KEY = "ward-flow-create-sheet";

function CoordinatorCreateSheet({
  open,
  onClose,
  returnFocusRef,
  onNewReferral,
  items,
}: {
  open: boolean;
  onClose: () => void;
  returnFocusRef: RefObject<HTMLButtonElement | null>;
  onNewReferral: () => void;
  items: readonly CreateItem[];
}) {
  useEffect(() => {
    try {
      window.localStorage.removeItem(LEGACY_CREATE_SHEET_KEY);
    } catch {
      // Nothing to clear when storage is unreachable.
    }
  }, []);
  const main = items.find((item) => item.key === "triage") ?? items.find((item) => item.key === "referral");
  const pinned = items.filter((item) => item !== main);
  const runItem = (item: CreateItem) => {
    onClose();
    if (item.referral) onNewReferral();
  };
  /** A start as a button (the referral form) or a link (a page), with the caller's look. */
  const startControl = (item: CreateItem, className: string | undefined, testId: string, body: ReactNode) =>
    item.href === undefined ? (
      <button type="button" className={className} data-testid={testId} onClick={() => runItem(item)}>
        {body}
      </button>
    ) : (
      <Link href={item.href} className={className} onClick={onClose} data-testid={testId}>
        {body}
      </Link>
    );
  const MainIcon = main?.icon;
  return (
    <Sheet
      id="ward-phone-create"
      testId="ward-phone-create-sheet"
      open={open}
      onClose={onClose}
      // R3 navigation tidy (5 Dec 2026): one New menu, so the phone sheet takes the desktop button's name.
      title="New"
      description={NEW_SHEET_DESCRIPTION}
      mobileBreakpoint="phone"
      returnFocusRef={returnFocusRef}
      contentClassName={styles.sheet}
      headerClassName={styles.createHead}
      closeButtonClassName={styles.close}
      bodyClassName={`${styles.body} ${styles.createBody}`}
    >
      {
        <>
          {main && MainIcon ? (
            <div className={styles.createSingle}>
              {startControl(
                main,
                `${styles.createPrimary} ${styles.createHero}`,
                `ward-phone-create-${main.key}`,
                // 5 Dec 2026 fix (Josh: the sheet looked reduced): the main start says what it does, in
                // the rows' shape (tile, title over one line, chevron), filled so it stays the one lead.
                <>
                  <span className={styles.createHeroTile} aria-hidden="true">
                    <MainIcon aria-hidden="true" strokeWidth={1.75} />
                  </span>
                  <span className={styles.createHeroText}>
                    <span className={styles.createHeroTitle}>{main.label}</span>{" "}
                    <span className={styles.createHeroLine}>{main.meta}</span>
                  </span>
                  <Chevron />
                </>,
              )}
            </div>
          ) : null}
          {pinned.length > 0 ? (
            <ul className={`${styles.list} ${styles.rich} ${styles.tiles}`} data-testid="ward-phone-create-coordinator">
              {pinned.map((item, index) => (
                <li key={item.key} data-pages-start={startsPages(item.key, pinned[index - 1]?.key)}>
                  {startControl(
                    item,
                    styles.row,
                    `ward-phone-create-${item.key}`,
                    <>
                      <RowBody icon={item.icon} label={item.label} meta={<span>{item.meta}</span>} />
                      <Chevron />
                    </>,
                  )}
                </li>
              ))}
            </ul>
          ) : null}
        </>
      }
    </Sheet>
  );
}

function CreateSheet({
  open,
  onClose,
  returnFocusRef,
  byId,
  onNewReferral,
  coordinator = false,
}: {
  open: boolean;
  onClose: () => void;
  returnFocusRef: RefObject<HTMLButtonElement | null>;
  byId: ReadonlyMap<string, RailEntry>;
  onNewReferral: () => void;
  /** The coordinator's + leads with the phone work of the day (Josh, 8 Nov 2026). */
  coordinator?: boolean;
}) {
  const { canRefer, canTriage, ids } = usePhoneCreateOptions(byId);
  const canOpen = useCanOpenHref();
  // shell-2: on a ward's own page, Update a bed opens that ward's beds, not the statewide list.
  const currentUnitId = /^\/bedchart\/(?:ward|board)\/([^/?#]+)/u.exec(usePathname() ?? "")?.[1];
  const shownIds = CREATE_LINKS.map((item) => item.id).filter((id) => ids.includes(id));
  const rows = CREATE_LINKS.flatMap((item) => {
    if (!ids.includes(item.id)) return [];
    const previous = shownIds[shownIds.indexOf(item.id) - 1];
    const listed = item.href !== undefined ? { href: item.href } : byId.get(item.id);
    const entry = listed && item.id === "wards" ? { href: updateBedHref(canOpen, listed.href) } : listed;
    return entry
      ? [
          <li key={item.id} data-pages-start={startsPages(item.id, previous)}>
            <Link
              href={
                item.id === "wards" && currentUnitId !== undefined
                  ? unitHref(decodeURIComponent(currentUnitId))
                  : entry.href
              }
              className={styles.row}
              onClick={onClose}
            >
              <RowBody icon={item.icon} label={item.label} meta={<span>{item.meta}</span>} />
              <Chevron />
            </Link>
          </li>,
        ]
      : [];
  });
  // Triage (Josh, 15 Nov 2026, D-247) shows how many referrals await it.
  const awaitingTriage = useAwaitingTriageCount();
  // R3 review fix (5 Dec 2026): the coordinator's sheet lists exactly what the desktop New menu lists
  // (Triage, Referral, Add patient, Record a delay, Update a bed), from the one shared list, with the
  // same gates. The extra Tools starts that used to sit here are reached from Tools.
  const hrefForCreateId = (id: PhoneCreateId): string | undefined => {
    const href = CREATE_LINKS.find((item) => item.id === id)?.href ?? byId.get(id)?.href;
    if (id !== "wards" || href === undefined) return href;
    return currentUnitId === undefined ? updateBedHref(canOpen, href) : unitHref(decodeURIComponent(currentUnitId));
  };
  const coordItems: CreateItem[] = coordinator
    ? NEW_CHOICES.flatMap((choice): CreateItem[] => {
        const base = { icon: choice.icon, label: choice.title, meta: choice.line };
        if (choice.kind === "referral") return canRefer ? [{ ...base, key: "referral", referral: true }] : [];
        if (choice.kind === "triage")
          return canTriage
            ? [
                {
                  ...base,
                  key: "triage",
                  meta: awaitingTriage > 0 ? `${awaitingTriage} awaiting triage` : choice.line,
                  href: WARD_TRIAGE_NEW_HREF,
                },
              ]
            : [];
        const id: PhoneCreateId = choice.kind === "delay" ? "delays" : choice.kind === "bed" ? "wards" : "add-patient";
        const href = hrefForCreateId(id);
        return ids.includes(id) && href !== undefined && canOpen(href) ? [{ ...base, key: id, href }] : [];
      })
    : [];
  if (coordinator) {
    return (
      <CoordinatorCreateSheet
        open={open}
        onClose={onClose}
        returnFocusRef={returnFocusRef}
        onNewReferral={onNewReferral}
        items={coordItems}
      />
    );
  }
  return (
    <Sheet
      id="ward-phone-create"
      testId="ward-phone-create-sheet"
      open={open}
      onClose={onClose}
      title="New"
      description={NEW_SHEET_DESCRIPTION}
      mobileBreakpoint="phone"
      returnFocusRef={returnFocusRef}
      contentClassName={styles.sheet}
      headerClassName={styles.createHead}
      closeButtonClassName={styles.close}
      bodyClassName={`${styles.body} ${styles.createBody}`}
    >
      {/* New triage, then New referral: the same order as the computer's New menu. */}
      <div className={canRefer && canTriage ? styles.createPair : styles.createSingle}>
        {canTriage ? (
          <Link
            href={WARD_TRIAGE_NEW_HREF}
            className={styles.createPrimary}
            data-testid="ward-phone-create-triage"
            onClick={onClose}
          >
            <ClipboardList aria-hidden="true" strokeWidth={1.75} />
            New triage
          </Link>
        ) : null}
        {canRefer ? (
          <button
            type="button"
            // Josh (7 Nov 2026): one filled button per sheet: the first. The second is outlined.
            className={canTriage ? `${styles.createPrimary} ${styles.createOutline}` : styles.createPrimary}
            data-testid="ward-phone-create-referral"
            onClick={() => {
              onClose();
              onNewReferral();
            }}
          >
            <Inbox aria-hidden="true" strokeWidth={1.75} />
            New referral
          </button>
        ) : null}
      </div>
      {rows.length > 0 ? (
        <ul className={`${styles.list} ${styles.rich}`}>{rows}</ul>
      ) : canRefer || canTriage ? null : (
        // An officer or executive desk has nothing to start, so the sheet says so rather than open empty.
        <p className={styles.empty}>Nothing to start from this desk.</p>
      )}
    </Sheet>
  );
}

/** Every page by group, then More. */
function MenuPages({
  groups,
  pageRow,
  onDrawer,
  onClose,
  onSwitch,
  activityRow,
  triageRow,
}: {
  onSwitch: () => void;
  activityRow?: boolean;
  /**
   * Start a triage for a desk that may triage (Josh, 15 Nov 2026, D-247): straight after Referrals,
   * or at the end of the desk's own section where Referrals sits in the dock.
   */
  triageRow?: ReactNode;
  groups: PhoneMenuModel["groups"];
  pageRow: PageRowRender;
  onDrawer: (id: DrawerId) => void;
  onClose: () => void;
}) {
  const hasReferralsRow = groups.some((group) => group.entries.some((entry) => entry.id === "referrals"));
  return (
    <>
      {groups.map((group, groupIndex) => (
        <Section key={group.label} label={group.label}>
          {group.entries.map((entry) =>
            isRoleMenuAction(entry) ? (
              <ActionRow key={entry.id} action={entry} onClose={onClose} />
            ) : entry.id === "referrals" && triageRow ? (
              <Fragment key={entry.id}>
                {pageRow(entry)}
                {triageRow}
              </Fragment>
            ) : (
              pageRow(entry)
            ),
          )}
          {/* A desk whose dock carries Referrals (ward, ED, community) has no Referrals row here, so
              Start a triage ends the desk's own section instead. */}
          {groupIndex === 0 && !hasReferralsRow ? triageRow : null}
        </Section>
      ))}
      <WardMyWards variant="sheet" onNavigate={onClose} />
      <MoreSection onDrawer={onDrawer} onClose={onClose} onSwitch={onSwitch} activityRow={activityRow} />
    </>
  );
}

/**
 * The phone Menu sheet, the Create sheet and the operator switcher. Its own chunk, loaded by
 * `ward-phone-menu.tsx` once the browser is idle; the menu's state and model stay in that file.
 */
export function PhoneMenuSheets({
  open,
  onClose,
  returnFocusRef,
  pathname,
  shellRole,
  counts,
  byId,
  groups,
  onGo,
  onRefer,
  onDrawer,
  switcherOpen,
  onSwitch,
  onCloseSwitcher,
  createOpen,
  onCloseCreate,
  onNewReferral,
  top,
  activityRow,
  bar,
}: {
  /** Edit bar (Josh, 16 Nov 2026): the bottom bar's spots, their choices, and saving them. */
  bar: EditBarProps;
  /** shell-next: drawn at the top of the Menu, under the who row. */
  top?: ReactNode;
  /** Activity gets a Menu row when the dock does not carry it (Josh, 8 Nov 2026). */
  activityRow?: boolean;
  open: boolean;
  onClose: () => void;
  returnFocusRef: RefObject<HTMLButtonElement | null>;
  /** The shell's role. The who row now names the desk's person instead (DK1). */
  shellRole: WardChromeRole;
  pathname: string;
  counts: CountMap;
  byId: PhoneMenuModel["byId"];
  groups: PhoneMenuModel["groups"];
  onGo: (entry: RailEntry) => void;
  onRefer: () => void;
  onDrawer: (id: DrawerId) => void;
  switcherOpen: boolean;
  onSwitch: () => void;
  onCloseSwitcher: () => void;
  createOpen: boolean;
  onCloseCreate: () => void;
  onNewReferral: () => void;
}) {
  const pageRow: PageRowRender = (entry, count = countIn(counts, entry.id), withMeta = false) => (
    <PageRow
      key={entry.id}
      entry={entry}
      count={count}
      withMeta={withMeta}
      pathname={pathname}
      onGo={onGo}
      onNewReferral={onRefer}
    />
  );
  // Triage on the phone (Josh, 15 Nov 2026, D-247): Start a triage gets a Menu row, with how many
  // referrals await it, for every desk that may sign one (the + sheet's own test). A pen on the
  // clipboard, as Handover's clipboard list sits just below it in the Menu.
  const { canTriage } = usePhoneCreateOptions(byId);
  const awaitingTriage = useAwaitingTriageCount();
  const triageRow = canTriage
    ? pageRow(
        { id: "triage-new", href: WARD_TRIAGE_NEW_HREF, label: "Start a triage", icon: ClipboardPen },
        awaitingTriage > 0 ? { value: awaitingTriage, noun: "awaiting triage", urgent: false } : undefined,
      )
    : undefined;
  return (
    <>
      <Sheet
        id="ward-phone-menu"
        testId="ward-phone-menu"
        open={open}
        onClose={onClose}
        title="Menu"
        mobileSize="viewport"
        mobileBreakpoint="phone"
        // Item 182 (Josh, 19 Dec 2026): on a phone the Menu is a full-screen page like every other
        // full-height sheet: no grip, no sliver of the page behind. Its own X closes it.
        mobilePage
        returnFocusRef={returnFocusRef}
        headerLeading={<WhoLink />}
        contentClassName={styles.sheet}
        headerClassName={styles.head}
        titleClassName="sr-only"
        closeButtonClassName={styles.close}
        bodyClassName={styles.body}
      >
        {top}
        <MenuPages
          groups={groups}
          pageRow={pageRow}
          triageRow={triageRow}
          onDrawer={onDrawer}
          activityRow={activityRow}
          onClose={onClose}
          onSwitch={onSwitch}
        />
      </Sheet>

      {switcherOpen ? <OperatorSwitcherModal isOpen onClose={onCloseSwitcher} /> : null}

      <CreateSheet
        open={createOpen}
        onClose={onCloseCreate}
        returnFocusRef={returnFocusRef}
        byId={byId}
        onNewReferral={onNewReferral}
        coordinator={shellRole === "coordinator"}
      />

      <EditBarSheet {...bar} returnFocusRef={returnFocusRef} />
    </>
  );
}

/** What `next-phone-menu.tsx` hands the Edit bar sheet. */
export type EditBarProps = {
  open: boolean;
  onClose: () => void;
  /** Every choice this desk has for a spot, under the Menu's own groups. */
  options: readonly DockOption[];
  /** Each spot's key now, or null where the desk cannot open that spot (it is not drawn). */
  current: readonly (string | null)[];
  /** Each spot's standard key, for a spot this desk cannot open and for Reset. */
  standard: readonly string[];
  /** How many spots sit left of the +. */
  leftCount: number;
  /** Whether this desk's bar differs from the standard one on this device. */
  chosen: boolean;
  /** Saves every spot in order; `null` goes back to the standard bar. */
  onSave: (slots: readonly string[] | null) => void;
};

/** A spot's name, from where it sits beside the +. */
function spotName(index: number, leftCount: number, total: number): string {
  if (index < leftCount) return leftCount > 1 && index === 0 ? "Far left" : "Left of +";
  return total - leftCount > 1 && index === total - 1 ? "Far right" : "Right of +";
}

/**
 * Edit bar (Josh, 16 Nov 2026: "allow for change of option for the main action bar also", then
 * "polish the ability to edit it"). The bar is drawn as it looks; tap a spot, then a tile below to
 * choose what that spot opens. The + stays in the middle. A tile already in another spot swaps the
 * two, so nothing is ever in the bar twice. Saved on this phone, for this desk only.
 */
function EditBarSheet({
  open,
  onClose,
  options,
  current,
  standard,
  leftCount,
  chosen,
  onSave,
  returnFocusRef,
}: EditBarProps & { returnFocusRef: RefObject<HTMLButtonElement | null> }) {
  const byKey = new Map(options.map((option) => [option.key, option]));
  const groups = [...new Set(options.map((option) => option.group))];
  const firstSpot = Math.max(
    0,
    current.findIndex((key) => key !== null),
  );
  const [spot, setSpot] = useState(firstSpot);
  const selected = current[spot] === null ? firstSpot : spot;
  const name = (index: number) => spotName(index, leftCount, current.length);
  const choose = (key: string) => {
    const next = current.map((slot, at) => slot ?? standard[at]);
    const from = next.indexOf(key);
    if (from === selected) return;
    // A choice already in another spot swaps places with this spot's.
    if (from >= 0) next[from] = next[selected];
    next[selected] = key;
    onSave(next);
    const label = byKey.get(key)?.label ?? "That";
    announceToWardShell(
      from >= 0
        ? `${label} swapped with ${byKey.get(next[from])?.label ?? "the other spot"}.`
        : `${name(selected)} now opens ${label}.`,
    );
  };
  return (
    <Sheet
      id="ward-phone-edit-bar"
      testId="ward-phone-edit-bar"
      open={open}
      onClose={onClose}
      title="Edit bottom bar"
      description="Tap a spot, then choose what it opens. Saved on this phone."
      mobileBreakpoint="phone"
      returnFocusRef={returnFocusRef}
      contentClassName={styles.sheet}
      headerClassName={styles.createHead}
      closeButtonClassName={styles.close}
      bodyClassName={`${styles.body} ${styles.createBody}`}
    >
      {/* The bar as it will look. Each spot is a button that picks it for the tiles below. */}
      <div
        className={`${styles.dock} ${dockStyles.dock} ${editStyles.barPreview}`}
        role="group"
        aria-label="Bottom bar spots"
        data-testid="ward-phone-edit-bar-preview"
        data-leave-free=""
      >
        {current.map((key, index) => {
          const option = key === null ? undefined : byKey.get(key);
          const Icon = option?.icon;
          return (
            <Fragment key={index}>
              {index === leftCount ? (
                <span className={styles.riseSlot} aria-hidden="true">
                  <span className={`${styles.rise} ${editStyles.barRise}`}>
                    <Plus aria-hidden="true" strokeWidth={2} />
                  </span>
                </span>
              ) : null}
              {key === null ? (
                <span aria-hidden="true" />
              ) : (
                <button
                  type="button"
                  className={`${styles.dockItem} ${dockStyles.item} ${editStyles.barSpot}`}
                  aria-pressed={index === selected}
                  aria-label={`${name(index)}: ${option?.label ?? ""}`}
                  data-testid={`ward-phone-edit-bar-spot-${index}`}
                  onClick={() => setSpot(index)}
                >
                  <span className={styles.dockIcon} aria-hidden="true">
                    {Icon ? <Icon aria-hidden="true" strokeWidth={1.75} /> : null}
                  </span>
                  <span className={`${styles.dockLabel} ${dockStyles.label}`}>{option?.label ?? ""}</span>
                </button>
              )}
            </Fragment>
          );
        })}
      </div>
      <h3 className={styles.createHeading} id="ward-edit-bar-choices">
        {name(selected)} opens
      </h3>
      <div className={editStyles.barGroups} data-leave-free="" aria-labelledby="ward-edit-bar-choices">
        {groups.map((group) => (
          <section key={group} className={editStyles.barGroup} aria-label={group}>
            <p className={editStyles.barGroupName}>{group}</p>
            <ul className={editStyles.barTiles}>
              {options
                .filter((option) => option.group === group)
                .map((option) => {
                  const at = current.indexOf(option.key);
                  const here = at === selected;
                  return (
                    <li key={option.key}>
                      <button
                        type="button"
                        className={editStyles.barTile}
                        aria-pressed={here}
                        data-testid={`ward-phone-edit-bar-option-${option.key}`}
                        onClick={() => choose(option.key)}
                      >
                        <option.icon aria-hidden="true" strokeWidth={1.75} />
                        <span className={editStyles.barTileLabel}>{option.label}</span>
                        {here ? (
                          <Check aria-hidden="true" className={editStyles.barTileCheck} strokeWidth={2.25} />
                        ) : at >= 0 ? (
                          <span className={editStyles.barTileNote}>In bar</span>
                        ) : null}
                      </button>
                    </li>
                  );
                })}
            </ul>
          </section>
        ))}
      </div>
      {chosen ? (
        <p className={styles.createMore}>
          <button
            type="button"
            data-testid="ward-phone-edit-bar-reset"
            onClick={() => {
              onSave(null);
              announceToWardShell("Back to the standard bar.");
            }}
          >
            Reset to the standard bar
          </button>
        </p>
      ) : null}
    </Sheet>
  );
}
