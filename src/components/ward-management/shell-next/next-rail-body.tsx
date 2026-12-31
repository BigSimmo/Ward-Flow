"use client";

// Fork of the retired ward-rail (removed by SA-20, D-606): the mock-ups' rail, with Josh's 30 Oct 2026 fixes.

import { BrandMark } from "@/components/ward-management/brand-mark";
import { WardRailFrame } from "@/components/ward-management/shell/ward-chrome-frame";
import { useTrainingMode } from "@/components/ward-management/demo-reset/ward-training-mode";
import { areCharacterShortcutsEnabled } from "@/components/ward-management/shell/ward-character-shortcuts";
import { goToPageForShortcut, resetGoToShortcut } from "@/components/ward-management/shell/ward-goto-shortcuts";
import { navigateWithDirtyGuard } from "@/components/ward-management/use-dirty-state-guard";
import { ChevronLeft, ChevronRight, ClipboardList, LayoutGrid, Menu, PanelLeftOpen } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

import { useIsActiveRailEntry } from "@/components/ward-management/hub/find-active-tab";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Sheet } from "@/components/wf/sheet";
import { Tooltip } from "@/components/wf/tooltip";
import { OperatorSwitcherModal } from "@/components/ward-management/settings/operator-switcher-modal-lazy";
import { useShellPersonaRole } from "@/components/ward-management/settings/persona-sync";
import { useSettingsDeskProfile } from "@/components/ward-management/settings/settings-desk-profile";
import { useNextNavCounts } from "@/components/ward-management/shell-next/next-nav-counts";
import { formatInstant, minuteOfDay } from "@/components/ward-management/ward-clock";
import { requestToolsTool } from "@/components/ward-management/tools/ward-tools-open";
import {
  ACCESS_ADMIN_PERSONA,
  DESK_PERSONAS,
  personaRoleLine,
  useDeskPersona,
} from "@/components/ward-management/shell/ward-desk-personas";
import { useDeskRoleLabel, useEffectiveWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { useWardFlowClock, useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import type { HealthService } from "@/components/ward-management/ward-model";
import { WARD_CAPACITY_HREF, WARD_REFERRAL_INTAKE_HREF } from "@/components/ward-management/ward-nav";
import { wardNavCountLabel } from "@/components/ward-management/ward-nav-counts";
import { OPERATIONAL_DEFAULT_LABEL } from "@/components/ward-management/ward-operational-defaults";
import {
  computeShiftProgress,
  sentenceStart,
  viewingDeskLine,
} from "@/components/ward-management/shell/ward-rail-helpers";
import { Dot, durMinutes, useIsPhone } from "@/components/wf";
import {
  closeWardDrawer,
  isPhoneViewport,
  subscribeWardMenu,
} from "@/components/ward-management/shell/ward-drawer-bus";
import { handoverHref } from "@/components/ward-management/shell/ward-facade";
import { announceToWardShell } from "@/components/ward-management/shell/ward-live-region";
import { WardMyWards } from "@/components/ward-management/shell/ward-my-wards";
import styles from "@/components/ward-management/shell/ward-rail.module.css";
import { readWardRailEarlyShape } from "@/components/ward-management/shell/ward-rail-early";
import {
  isTypingTarget,
  openDrawerForShortcut,
  setRailOpenPreference,
  useWardDocumentPreferences,
} from "@/components/ward-management/shell/ward-rail-preferences";
import {
  isRoleMenuAction,
  type RailEntry,
  railEntries,
  type RoleMenuAction,
} from "@/components/ward-management/shell/ward-rail-entries";
import { nextRoleMenu } from "@/components/ward-management/shell-next/next-role-menu";
import {
  PinButton,
  RailAccountMenu,
  countScopeNote,
  countTitle,
  CLOSE_MENUS_EVENT,
  RailLiveClock,
  railCountNote,
  usePinnedPages,
} from "@/components/ward-management/shell-next/next-rail-parts";
import railParts from "@/components/ward-management/shell-next/next-rail.module.css";
import { useAccessNavFilter, useCanOpenHref, useDeskHomeHref } from "@/components/ward-management/shell/ward-access";
import { useWardFeatureFlagCheck } from "@/components/ward-management/shell/ward-feature-flag-store";
import { useServiceScope } from "@/components/ward-management/shell/ward-service-store";

/**
 * Ward Flow's rail, restyled to the v6 shell (boards 02, 03 and 03b of the header and sidebar
 * mockups, 7 October 2026). The layout and element placement are the third edition's; only the
 * skin changed. Josh's decisions for this pass:
 *
 * - "Beds nearly full" is not in the menu (Josh, 26 Dec 2026): Capacity shows occupancy by service.
 * - The "Reconciliation not published" line is removed from the rail. `ward-reconciliation-line.tsx`
 *   stays (the Search hub still imports its sentence composer) but is no longer mounted here.
 * - The rail carries no New referral (v10, Josh 10 Oct 2026): the header holds the one primary,
 *   and Shift+R still opens the referral slide-out from anywhere.
 * - Selection is a slate tint with a fine edge. No bar or stripe on any edge (owner ruling Q-11).
 *
 * The chosen service shows as a WORD, never a bar (owner answer 52) and, since F-78, never a
 * brand-colour dot: open, it reads "Service: South Metro"; closed, the short form ("South"). Under All services
 * it renders nothing at all, because there is no state to echo.
 */

// The closed rail's short form. Metro is the only word ever dropped.
const SERVICE_SHORT_LABEL: Record<HealthService, string> = {
  "North Metro": "North",
  "South Metro": "South",
  "East Metro": "East",
  WACHS: "WACHS",
  CAHS: "CAHS",
  Private: "Private",
};

/** At 1000px and below only the first few of the role's own menu stay in the row (plus the page you are on). */
const NARROW_CORE_ENTRY_COUNT = 3;
/** The role menu id of the handover board, which the countdown card also opens (A5). */
const HANDOVER_MENU_ID = "handover";

const CLOSED_RAIL_CARD_MEDIA_QUERY = "(min-width: 62.5625rem)";
/**
 * Tablet landscape (v10 shell, "Landscape 1180"): the 64px icon rail whatever is stored, with the
 * role's own menu, then More, which opens the rest over the page (B1, 19 Oct 2026: every shape
 * shows the same short menu). Above 1200px the stored open or closed preference applies as before;
 * at 1000px and below the tablet portrait and phone shapes take over.
 */
export const TABLET_LANDSCAPE_RAIL_QUERY = "(min-width: 62.5625rem) and (max-width: 75rem)";

// Visual abbreviations for the tablet row. Full registry names and live counts remain on the
// accessible link and its hover card; these never define destinations.
const COMPACT_LABELS: Record<string, string> = {
  hub: "Find",
  ed: "ED",
  wards: "Wards",
  community: "Community",
  officer: "Transport",
  "referral-intake": "Refer",
  referrals: "Referrals",
  "out-of-area": "Out of area",
};

const subscribeNever = () => () => {};
const hydratedSnapshot = () => true;
const notHydratedSnapshot = () => false;

function subscribeToClosedRailCards(callback: () => void) {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return () => {};
  const media = window.matchMedia(CLOSED_RAIL_CARD_MEDIA_QUERY);
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}

function getClosedRailCardsSnapshot() {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia(CLOSED_RAIL_CARD_MEDIA_QUERY).matches
  );
}

function subscribeToTabletLandscape(callback: () => void) {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return () => {};
  const media = window.matchMedia(TABLET_LANDSCAPE_RAIL_QUERY);
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}

function getTabletLandscapeSnapshot() {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia(TABLET_LANDSCAPE_RAIL_QUERY).matches
  );
}

/**
 * Retained for the layout's existing call shape. The reconciliation line this used to feed is no
 * longer mounted in the rail (Josh, 7 October 2026), so the rail takes no props today.
 */
type WardRailProps = {
  onOpenOperatorModal?: () => void;
};

/** The BedChart mark (D-261), the shared Folded B. 22px beside the name, 26px alone on the closed strip. */
function WardFlowMark({ className, size = 22 }: { className?: string; size?: number }) {
  return <BrandMark size={size} className={className} />;
}

export function NextRailBody({ onOpenOperatorModal }: WardRailProps = {}) {
  const pathname = usePathname() ?? "";
  // Find's EDs and Wards tabs light All EDs and All wards, as their old pages did.
  const isActiveRailEntry = useIsActiveRailEntry();
  const units = useWardFlowSelect("units").units;
  const now = useWardFlowClock();
  const phone = useIsPhone();
  // Nav order follows the signed-in person, not the route (device audit item 6).
  // ROLE BRANCH (bed_manager): Capacity counts the desk's own site's ready beds (`preview-nav-counts.ts`).
  const { counts, shellRole: role } = useNextNavCounts();
  const { open } = useWardDocumentPreferences();
  const service = useServiceScope();
  const toggleRef = useRef<HTMLButtonElement>(null);
  const moreTriggerRef = useRef<HTMLButtonElement | null>(null);
  const firstMoreLinkRef = useRef<HTMLAnchorElement & HTMLButtonElement>(null);
  const [moreOpenPath, setMoreOpenPath] = useState<string | null>(null);
  const moreOpen = moreOpenPath === pathname;
  const setMoreOpen = useCallback((o: boolean) => setMoreOpenPath(o ? pathname : null), [pathname]);
  const [moreEpoch, setMoreEpoch] = useState(pathname);
  if (moreEpoch !== pathname) {
    setMoreEpoch(pathname);
    if (moreOpenPath !== null) setMoreOpenPath(null);
  }
  // B1: the rail's More shows only the rest; the bar's Menu (tablet portrait, no rail) shows it all.
  const [sheetShowsMain, setSheetShowsMain] = useState(false);
  const [deskModalOpen, setDeskModalOpen] = useState(false);
  /** Where focus goes when Go to a desk closes: the rail's person or, on iPad, the Menu button. */
  const deskReturnRef = useRef<HTMLElement | null>(null);
  // The person using the shell: the desk a switch announced (persona sync), or with role access on,
  // the desk's own role. Shared with the desk picker so both name the same person.
  const personaRole = useShellPersonaRole();
  const personaTriggerRef = useRef<HTMLButtonElement>(null);
  const isClosedRailCardViewport = useSyncExternalStore(
    subscribeToClosedRailCards,
    getClosedRailCardsSnapshot,
    () => false,
  );
  const isTabletLandscape = useSyncExternalStore(subscribeToTabletLandscape, getTabletLandscapeSnapshot, () => false);
  // The shape drawn: the stored preference, except tablet landscape always draws the icon rail.
  const shownOpen = open && !isTabletLandscape;
  // Hydration only: the layout's early script may already have drawn the closed or tablet rail
  // (ward-rail-early.ts). Hydrating with its attributes keeps the page as painted; the render
  // after hydration uses the live values above, which agree with it.
  const hydrated = useSyncExternalStore(subscribeNever, hydratedSnapshot, notHydratedSnapshot);
  const earlyShape = hydrated ? null : readWardRailEarlyShape();
  const flagOn = useWardFeatureFlagCheck();
  // Role access plan: only the screens the desk's role may open, own place first.
  const accessNav = useAccessNavFilter();
  const entries = accessNav(railEntries(flagOn));
  // DA-09: chrome links outside the menu use the same role filter, and the brand opens this desk's home.
  const canOpen = useCanOpenHref();
  const canRefer = canOpen(WARD_REFERRAL_INTAKE_HREF);
  const deskHome = useDeskHomeHref();
  const router = useRouter();
  // B6: the person follows the desk. A non-coordinator desk (role access on) is its own role.
  // #790: an access admin's chrome reads as the executive, but the rail names the admin it is.
  const deskAccess = useEffectiveWardAccess();
  // Signed in to the shared site, a desk with no drawn persona says "Signed in", not "Demo desk".
  const currentPersona = useDeskPersona(
    deskAccess.role === "admin" ? ACCESS_ADMIN_PERSONA : DESK_PERSONAS[personaRole],
  );
  // Q226 (2 Nov 2026): one spelling of the signed-in name, the master's ("Dr S. Chen").
  const personaName = currentPersona.name;
  // DK1: the account menu names the desk's place when the desk is this person's own.
  const deskProfile = useSettingsDeskProfile();
  const deskPlace = deskProfile.name === personaName ? deskProfile.location : null;
  // The access admin is named for itself, not the executive chrome it borrows (as the phone menu does).
  const deskRoleLabel = useDeskRoleLabel(role);
  // Overall review (20 Oct 2026): a desk page opened by its link keeps the person, their menu and
  // their Home, so the card says plainly whose desk is on screen and as whom it is being viewed.
  // WF-13 (live test, 4 Nov 2026): a page the desk may not open names no place in the rail.
  const viewing = canOpen(pathname)
    ? viewingDeskLine(
        pathname,
        personaRole,
        units,
        // U56: a desk with no drawn persona is viewed as its role ("as Site bed manager"), never "as Demo desk".
        personaRoleLine(currentPersona) === null ? personaName : currentPersona.role,
      )
    : null;
  // shell-next: whose figures these are, and pins.
  const countNote = countScopeNote(deskAccess, service);
  const pinnedIds = usePinnedPages();
  const showHandover = role !== "executive" && deskAccess.role !== "admin"; // no shift on those desks
  const boardMinute = minuteOfDay(now);
  const boardClock = formatInstant(now);
  // D-194: in training the scripted clock is named "Training clock", never passed off as Board time.
  // The rail and Menu carry its name now the header pill is gone (Josh, 16 Nov 2026).
  const clockName = useTrainingMode() ? "Training clock" : "Board time";
  const shiftProgress = computeShiftProgress(boardMinute);
  // Item 74 (18 Dec 2026): the coordinator's rail says the network ready count on the Capacity badge.
  const readyOnBadge =
    role === "coordinator" &&
    !["site", "service", "ward"].includes(deskAccess.scope.kind) &&
    canOpen(WARD_CAPACITY_HREF);
  const handoverText = shiftProgress.handoverDue ? null : durMinutes(shiftProgress.remainingMinutes);
  // Feature 15 (9 Nov 2026): within 30 minutes of handover the open rail's card offers the Shift digest.
  const digestSoon = !shiftProgress.handoverDue && shiftProgress.remainingMinutes <= 30;

  const setOpen = useCallback((next: boolean) => {
    setRailOpenPreference(next);
    document.documentElement.setAttribute("data-rail", next ? "open" : "closed");
    announceToWardShell(next ? "Menu open." : "Menu closed.");
    // Standard §7.7: "moves focus to the new control", which is drawn in a new place (DA-016).
    window.requestAnimationFrame(() => toggleRef.current?.focus());
  }, []);

  // shell-next: a header action that opens its own sheet (New referral from this menu) closes it.
  useEffect(() => {
    const close = () => setMoreOpen(false);
    window.addEventListener(CLOSE_MENUS_EVENT, close);
    return () => window.removeEventListener(CLOSE_MENUS_EVENT, close);
  }, [setMoreOpen]);

  // Phone bar (8 Oct 2026): the rail row is hidden under 48rem and the bar's own Menu button opens
  // this same sheet, so the navigation has one home.
  useEffect(
    () =>
      subscribeWardMenu((trigger) => {
        // Phone (Josh, 10 Oct 2026): the bar's own phone menu answers instead (`ward-phone-menu.tsx`).
        if (isPhoneViewport()) return;
        moreTriggerRef.current = trigger;
        setSheetShowsMain(true);
        setMoreOpen(true);
      }),
    [setMoreOpen],
  );

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        resetGoToShortcut();
        closeWardDrawer();
        return;
      }
      // Another control used this key, so a G pressed before it no longer starts a go-to.
      if (isTypingTarget(event.target) || openDrawerForShortcut(event, canRefer)) {
        resetGoToShortcut();
        return;
      }
      if (goToPageForShortcut(event, canOpen, (href) => navigateWithDirtyGuard(() => router.push(href)), deskHome))
        return;

      if (event.key !== "[" || !areCharacterShortcutsEnabled()) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (isTabletLandscape) {
        moreTriggerRef.current = null;
        setSheetShowsMain(false);
        setMoreOpen(true);
        return;
      }
      setOpen(!open);
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, setOpen, setMoreOpen, isTabletLandscape, canRefer, canOpen, router, deskHome]);

  if (entries.length === 0) {
    // Never render an empty landmark: a rail with nothing in it is a defect, not a smaller rail.
    return null;
  }

  // A phone never shows the rail (it is hidden under 48rem and the bar's Menu holds the navigation),
  // so it skips drawing it. The effects above still keep the theme and rail attributes in sync.
  // Drawing every link and tooltip only to hide them was a visible part of a phone's first load
  // (fix list 7.6, October 2026).
  if (phone) return null;

  // B1 (Josh, 19 Oct 2026): the role's own short menu on the rail, everything else under More, in
  // the one per-role order `ward-rail-entries.ts` defines (H-0281).
  // ROLE BRANCH (admin): the access admin borrows the executive's chrome, whose menu (Statistics,
  // Capacity) it may not open, so its rail was an empty "EXECUTIVE" list with Governance under More.
  // Josh, 30 Oct 2026: it is named "Access admin" and its own menu holds Governance, which it may open.
  const menu = nextRoleMenu(entries, role, deskAccess.role === "admin");
  const menuLabel = deskRoleLabel;
  const activeEntry = entries.find((entry) => isActiveRailEntry(pathname, entry));
  // A5 (overall review, 20 Oct 2026): Handover shows once. Where the countdown card above the menu
  // opens the handover board, the menu does not repeat it. On the rail that is CSS (the open rail
  // over 1200px, where the card shows), so the server's page and the early script's closed rail
  // agree; the icon rail hides the card and keeps its Handover icon. The Menu sheet leads with the
  // same countdown, so its copy of the menu leaves Handover out.
  const handoverCardLinks = canOpen(handoverHref());
  const withoutHandover = (items: (RailEntry | RoleMenuAction)[]) =>
    handoverCardLinks ? items.filter((item) => item.id !== HANDOVER_MENU_ID) : items;
  // Narrow navigation keeps the first few of the role's menu plus the current route; the same Sheet
  // holds the rest. Only the narrow CSS (1000px and below) hides the extras. This is the same at
  // every width, so the server render matches the browser's and the desktop rail does not grow on
  // load (13 Oct 2026: it used to depend on a width the server cannot know).
  const compactPrimaryIds = new Set(menu.main.slice(0, NARROW_CORE_ENTRY_COUNT).map((item) => item.id));
  if (activeEntry) compactPrimaryIds.add(activeEntry.id);
  // The rail's More holds the rest; the sheet also leads with the role's menu when the rail is hidden.
  // Every group in the sheet leaves Handover out under the sheet's countdown, More's groups too
  // (an ED desk keeps Handover under More).
  // Pinned pages (shell-next): any page in More the person pinned, under the role's own menu.
  const mainIds = new Set(menu.main.map((item) => item.id));
  const pinnedEntries = pinnedIds
    .map((id) => entries.find((entry) => entry.id === id))
    .filter((entry): entry is RailEntry => entry !== undefined && !mainIds.has(entry.id));
  // More is lit when the open page sits inside it (DA-133). A lit row in the role's own menu wins:
  // a person's page lights both Find entries (F17), and More must not light beside the menu's Find.
  const inMore =
    activeEntry !== undefined &&
    !menu.main.some((item) => "href" in item && isActiveRailEntry(pathname, item)) &&
    !pinnedIds.includes(activeEntry.id) &&
    menu.more.some((group) => group.entries.some((item) => item.id === activeEntry.id));
  // The Menu sheet (no rail on screen) lists the pinned pages after the role's menu, as the rail does.
  const pinnedGroup = sheetShowsMain && pinnedEntries.length > 0 ? [{ label: "Pinned", entries: pinnedEntries }] : [];
  const sheetGroups = (
    sheetShowsMain ? [{ label: menuLabel, entries: menu.main }, ...pinnedGroup, ...menu.more] : menu.more
  ).map((group: { label: string; entries: readonly (RailEntry | RoleMenuAction)[] }) => ({
    label: group.label,
    entries: withoutHandover([...group.entries]),
  }));
  const firstSheetId = sheetGroups[0]?.entries[0]?.id;
  const handoverCountdown = (
    <>
      <ClipboardList aria-hidden="true" className={styles.shiftClockIcon} strokeWidth={1.75} />
      <span className={styles.shiftTimerLabel}>
        {digestSoon && handoverCardLinks ? "Read digest" : "Handover"}
      </span>{" "}
      <span className={styles.shiftTimeBadge}>
        {handoverText === null ? (
          "due now"
        ) : (
          <>
            <span className={styles.shiftTimeUnit}>in</span> {handoverText}
          </>
        )}
      </span>
    </>
  );

  function openMore(trigger: HTMLButtonElement, withMain = false) {
    moreTriggerRef.current = trigger;
    setSheetShowsMain(withMain);
    setMoreOpen(true);
  }

  /** B1: the ED's Find a bed opens the Tools bed finder, which is not a page. */
  function renderAction(
    action: RoleMenuAction,
    options: { compactExtra?: boolean; sheet?: boolean; firstInSheet?: boolean } = {},
  ) {
    const Icon = action.icon;
    const showClosedRailCard = !options.sheet && !shownOpen && isClosedRailCardViewport;
    return (
      <li key={action.id} className={options.compactExtra ? styles.compactExtra : undefined}>
        <Tooltip
          content={action.label}
          placement="right"
          presentationOnly
          disabled={!showClosedRailCard}
          wrapperClassName={styles.railTooltipTrigger}
          className={styles.railFlyCard}
        >
          <button
            ref={options.firstInSheet ? firstMoreLinkRef : undefined}
            type="button"
            className={`${styles.railLink} ${styles.railButton}`}
            aria-haspopup="dialog"
            aria-label={action.label}
            title={showClosedRailCard ? undefined : action.label}
            data-testid="ward-rail-bed-finder"
            onClick={(event) => {
              if (options.sheet) setMoreOpen(false);
              requestToolsTool("bed-finder", event.currentTarget);
              announceToWardShell(`${action.label}.`);
            }}
          >
            <Icon aria-hidden="true" className={styles.railGlyph} strokeWidth={1.75} />
            <span className={styles.railText}>
              <span className={styles.railLine}>
                <span className={styles.railLabel}>{action.label}</span>
              </span>
            </span>
            {options.sheet ? <ChevronRight aria-hidden="true" className={styles.sheetChevron} /> : null}
          </button>
        </Tooltip>
      </li>
    );
  }

  function renderItem(
    item: RailEntry | RoleMenuAction,
    options: { compactExtra?: boolean; countdownTwin?: boolean; sheet?: boolean; firstInSheet?: boolean } = {},
  ) {
    return isRoleMenuAction(item) ? renderAction(item, options) : renderEntry(item, options);
  }

  function renderEntry(
    entry: RailEntry,
    options: {
      compactExtra?: boolean;
      /** A5: the Handover item the open rail's countdown card stands in for. */
      countdownTwin?: boolean;
      sheet?: boolean;
      firstInSheet?: boolean;
    } = {},
  ) {
    const Icon = entry.icon;
    const active = isActiveRailEntry(pathname, entry);
    const count = counts[entry.id as keyof typeof counts];
    // Item 74: where the Capacity badge reads "23 ready", the name keeps those words together so the
    // visible text stays inside it (axe label-content-name-mismatch).
    const entryNote = railCountNote(entry.id, deskAccess, service);
    const readyBadge = readyOnBadge && entry.id === "capacity" && count !== undefined && count.unknown !== true;
    const label = count
      ? readyBadge
        ? `${entry.label}, ${count.value} ready beds now, ${entryNote}`
        : `${wardNavCountLabel(entry.label, count)}, ${entryNote}`
      : entry.label;
    // Capacity on the coordinator's rail already says "ready" on its badge.
    const noun = count && !(readyOnBadge && entry.id === "capacity") ? count.noun : null;
    const compactLabel = COMPACT_LABELS[entry.id] ?? entry.label;
    const abbreviated = compactLabel !== entry.label;
    const showClosedRailCard = !options.sheet && !shownOpen && isClosedRailCardViewport;
    const hoverCard = count
      ? `${entry.label} · ${count.value}\n${sentenceStart(count.noun)}, ${entryNote}`
      : entry.label;
    const link = (
      <Link
        ref={options.firstInSheet ? firstMoreLinkRef : undefined}
        href={entry.href}
        className={styles.railLink}
        data-active={active ? "true" : undefined}
        aria-current={active ? "page" : undefined}
        aria-label={label}
        title={showClosedRailCard ? undefined : count ? countTitle(entry.label, count, entryNote) : entry.label}
        data-testid="ward-rail-link"
        onClick={() => {
          announceToWardShell(active ? `${entry.label}. This is the screen you are on.` : `${entry.label}.`);
          if (options.sheet) setMoreOpen(false);
        }}
      >
        <Icon aria-hidden="true" className={styles.railGlyph} strokeWidth={1.75} />
        <span className={styles.railText}>
          <span className={styles.railLine}>
            <span className={styles.railLabel}>
              <span className={abbreviated ? styles.expandedLabel : undefined}>{entry.label}</span>
              {abbreviated ? (
                <span className={styles.compactLabel} aria-hidden="true">
                  {compactLabel}
                </span>
              ) : null}
            </span>
            {/* CB-3: a space between the flex items (not drawn), so the visible words stay apart for
                axe's label-in-name check ("Capacity 26", not "Capacity26"). */}{" "}
            {count ? (
              <span className={styles.tag} data-tone={count.urgent ? "warning" : undefined}>
                {count.urgent ? <Dot tone="warning" className={styles.tagDot} /> : null}
                {count.value}
                {/* Item 74: the one "ready" word the coordinator's rail keeps, where the card's copy was. */}
                {readyBadge ? (
                  <>
                    {" "}
                    <span className={railParts.tagWord}>ready</span>
                  </>
                ) : null}
              </span>
            ) : null}
            {/* Item 106: on the rail the noun stays on the count's own line, so rows keep one height. In a
                sheet it goes under the name, so the name is never cut (DA-014). */}
            {noun && !options.sheet ? (
              <>
                {" "}
                <small className={`${styles.railState} ${railParts.railNoun}`}>{noun}</small>
              </>
            ) : null}
          </span>
          {noun && options.sheet ? <small className={styles.railState}>{noun}</small> : null}
        </span>
        {options.sheet ? <ChevronRight aria-hidden="true" className={styles.sheetChevron} /> : null}
      </Link>
    );
    const itemClass = [
      options.compactExtra ? styles.compactExtra : "",
      options.countdownTwin ? styles.countdownTwin : "",
    ]
      .filter(Boolean)
      .join(" ");
    return (
      <li
        key={entry.id}
        className={itemClass || undefined}
        data-countdown-twin={options.countdownTwin ? "true" : undefined}
      >
        {options.sheet ? (
          <div className={railParts.pinRow}>
            {link}
            {/* A page already in the role's own menu has nothing to pin. */}
            {mainIds.has(entry.id) ? null : (
              <PinButton id={entry.id} label={entry.label} pinned={pinnedIds.includes(entry.id)} />
            )}
          </div>
        ) : (
          <Tooltip
            content={hoverCard}
            placement="right"
            presentationOnly
            disabled={!showClosedRailCard}
            wrapperClassName={styles.railTooltipTrigger}
            className={styles.railFlyCard}
          >
            {link}
          </Tooltip>
        )}
      </li>
    );
  }

  // Note 3 (Josh, 8 Nov 2026): the collapsed strip has the toggle in its foot, so it ends on the person;
  // the open rail draws it in the brand row's corner. It is written where it is drawn, so Tab follows
  // the screen (DA-016).
  const railToggle = (
    <button
      type="button"
      ref={toggleRef}
      className={styles.railToggle}
      // UX audit (21 Oct 2026): "Close" alone named no object for a screen reader.
      aria-label="Sidebar menu"
      aria-expanded={open}
      data-testid="ward-rail-toggle"
      onClick={() => setOpen(!open)}
      title={
        open
          ? "Collapse the menu to icons. The bracket key [ does the same."
          : "Expand the menu. The bracket key [ does the same."
      }
    >
      {open ? (
        <ChevronLeft aria-hidden="true" className={styles.toggleIcon} strokeWidth={1.75} />
      ) : (
        <PanelLeftOpen aria-hidden="true" className={styles.toggleIcon} strokeWidth={1.75} />
      )}
      <span className={styles.toggleText}>
        {open ? "Collapse" : "Expand"}
        <span aria-hidden="true"> menu</span>
      </span>
      <kbd aria-hidden="true" className={styles.toggleKey}>
        [
      </kbd>
    </button>
  );

  return (
    <WardRailFrame
      className={styles.rail}
      data-rail={earlyShape ? earlyShape.rail : shownOpen ? "open" : "closed"}
      data-tablet={earlyShape ? (earlyShape.tablet ?? undefined) : isTabletLandscape ? "landscape" : undefined}
      aria-label="BedChart sections"
      data-testid="ward-rail"
    >
      {/* A11Y-3 (D-436): the root layout's "Skip to main content" already goes to #main-content, so a
          second, parked-off-screen "Skip to the page" is gone. */}
      <div className={styles.brand}>
        {/* Closed desktop strip (Josh, 8 October 2026): the mark opens the full rail. Everywhere
            else it stays the home link. */}
        {!shownOpen && isClosedRailCardViewport ? (
          <button
            type="button"
            className={styles.brandLink}
            aria-label="BedChart, open the menu"
            title="Open the menu"
            data-testid="ward-rail-brand-open"
            onClick={(event) => (isTabletLandscape ? openMore(event.currentTarget) : setOpen(true))}
          >
            <span className={styles.brandEmblem} aria-hidden="true">
              <WardFlowMark className={styles.emblemGlyph} size={26} />
            </span>
          </button>
        ) : (
          <Link
            href={deskHome}
            className={styles.brandLink}
            aria-label="BedChart WA, home"
            title="BedChart Western Australia"
          >
            <span className={styles.brandEmblem} aria-hidden="true">
              <WardFlowMark className={styles.emblemGlyph} />
            </span>
            <span className={styles.brandTitle}>BedChart</span> <span className={styles.brandStateText}>WA</span>
          </Link>
        )}
        <button
          type="button"
          className={`${styles.moreTrigger} ${styles.mobileMenu}`}
          aria-haspopup="dialog"
          aria-expanded={moreOpen}
          aria-controls={moreOpen ? "preview-rail-more-pages" : undefined}
          // B1: the narrow strip shows only the first few menu items, so its Menu opens the whole
          // role menu with More below it.
          onClick={(event) => openMore(event.currentTarget, true)}
        >
          <Menu aria-hidden="true" size={18} strokeWidth={1.75} />
          Menu
        </button>
      </div>
      {shownOpen ? railToggle : null}

      {service ? (
        <p className={styles.serviceLine} data-testid="ward-rail-service">
          {shownOpen ? `Service: ${service}` : SERVICE_SHORT_LABEL[service]}
        </p>
      ) : null}

      {/* Josh, 31 Oct 2026: the executive and access admin desks hold no shift, so no shift card. */}
      {showHandover ? (
        <div className={styles.shiftCockpit}>
          <div
            className={styles.shiftCockpitTop}
            title={`${clockName} ${boardClock}. Shift ${shiftProgress.percent}% through. Shift times are ${OPERATIONAL_DEFAULT_LABEL}`}
          >
            {/* Josh, 31 Oct 2026: the person's name stays on the shift card, as today. */}
            <span className={styles.shiftAvatar} aria-hidden="true">
              {currentPersona.initials}
            </span>
            <span className={styles.shiftMeta}>
              <RailLiveClock clock={boardClock} shift={shiftProgress.shiftName} classes={styles} />
              <span className={`${styles.shiftSub} ${railParts.shiftSubWrap}`}>
                {/* U56: a desk with no drawn persona shows its role as its name alone, never "· Demo desk". */}
                {personaRoleLine(currentPersona) === null ? personaName : `${personaName} · ${currentPersona.role}`}
              </span>
              {viewing ? (
                <span className={styles.shiftViewing} data-testid="ward-rail-viewing-desk">
                  {viewing}
                </span>
              ) : (
                // P32: one fixed slot, so the rail rows below never move between pages.
                <span className={styles.shiftSlot} data-testid="ward-rail-shift-progress">
                  {shiftProgress.percent}% through the shift
                  <span className={styles.shiftTrack} aria-hidden="true">
                    <span className={styles.shiftTrackFill} style={{ width: `${shiftProgress.percent}%` }} />
                  </span>
                </span>
              )}
            </span>
          </div>
          {!showHandover ? null : handoverCardLinks ? (
            <Link
              href={digestSoon ? `${handoverHref()}?digest=1` : handoverHref()}
              className={styles.shiftTimerLink}
              title={digestSoon ? "Read the shift digest" : "Open shift handover board"}
              aria-label={
                handoverText === null
                  ? `Handover due now. Handover countdown: ${shiftProgress.countdownStr}. Open shift handover board.`
                  : digestSoon
                    ? `Read digest in ${handoverText}. Handover countdown: ${shiftProgress.countdownStr}. Open the shift digest.`
                    : `Handover in ${handoverText}. Handover countdown: ${shiftProgress.countdownStr}. Open shift handover board.`
              }
            >
              {handoverCountdown}
            </Link>
          ) : (
            // DA-09: a desk without the handover board still sees the countdown, as plain text.
            <span className={styles.shiftTimerLink} data-static="true" data-testid="ward-rail-handover-countdown">
              {handoverCountdown}
            </span>
          )}
        </div>
      ) : (
        // Josh, 16 Nov 2026: the header has no clock now, so a desk with no shift card (Executive,
        // access admin) keeps the time here, on the shift card's face.
        <div className={styles.shiftCockpit} data-testid="ward-rail-board-time">
          <div className={styles.shiftCockpitTop} title={`${clockName} ${boardClock}`}>
            <span className={styles.shiftMeta}>
              <RailLiveClock clock={boardClock} shift={clockName} classes={styles} />
            </span>
          </div>
        </div>
      )}

      <div className={styles.railScroll}>
        <nav aria-label="BedChart views" className={styles.railNav}>
          <section aria-label={`${menuLabel} menu`} className={styles.railGroup} data-testid="ward-rail-role-menu">
            <div className={styles.groupHead}>
              <p className={styles.eyebrow}>{menuLabel}</p>
            </div>
            <ul className={styles.railList}>
              {menu.main.map((item) =>
                renderItem(item, {
                  compactExtra: !compactPrimaryIds.has(item.id),
                  // On the handover board itself the menu keeps Handover, so the active page shows.
                  countdownTwin:
                    handoverCardLinks && item.id === HANDOVER_MENU_ID && activeEntry?.id !== HANDOVER_MENU_ID,
                }),
              )}
            </ul>
          </section>
          {pinnedEntries.length > 0 ? (
            <section aria-label="Pinned pages" className={styles.railGroup} data-testid="next-rail-pinned">
              <div className={`${styles.groupHead} ${railParts.pinnedHead}`}>
                <p className={styles.eyebrow}>Pinned</p>
              </div>
              <ul className={styles.railList}>{pinnedEntries.map((entry) => renderItem(entry))}</ul>
            </section>
          ) : null}
          {shownOpen ? <WardMyWards variant="rail" /> : null}
          {menu.more.length > 0 ? (
            // B1: everything else is one tap away. One More in every desktop shape (open, strip, tablet).
            <button
              type="button"
              className={`${styles.railLink} ${styles.railButton} ${styles.railMore}`}
              aria-haspopup="dialog"
              aria-expanded={moreOpen}
              aria-controls={moreOpen ? "preview-rail-more-pages" : undefined}
              aria-label="More pages"
              data-active={inMore ? "true" : undefined}
              aria-current={inMore ? "true" : undefined}
              title={!shownOpen && isClosedRailCardViewport ? "More pages" : undefined}
              data-testid={isTabletLandscape ? "ward-rail-tablet-more" : "ward-rail-more"}
              onClick={(event) => openMore(event.currentTarget)}
            >
              <LayoutGrid aria-hidden="true" className={styles.railGlyph} strokeWidth={1.75} />
              <span className={styles.railText}>
                <span className={styles.railLine}>
                  <span className={styles.railLabel}>More pages</span>
                </span>
              </span>
            </button>
          ) : null}
        </nav>
      </div>

      <div className={styles.railFoot}>
        {shownOpen ? null : railToggle}
        <div className={styles.userCardWrap}>
          {/* DK1 (Josh, 3 Nov 2026): the person opens the account menu. Sign out and Switch desk
              moved into it from their own rows; the demo's desk drawer is "Try another desk (demo)". */}
          <RailAccountMenu
            variant="rail"
            persona={{ ...currentPersona, name: personaName }}
            place={deskPlace}
            viewing={viewing}
            triggerRef={personaTriggerRef}
            onTryAnotherDesk={() => {
              if (onOpenOperatorModal) {
                onOpenOperatorModal();
                return;
              }
              deskReturnRef.current = personaTriggerRef.current;
              setDeskModalOpen(true);
            }}
          />
          {deskModalOpen ? (
            <OperatorSwitcherModal
              isOpen
              onClose={() => {
                setDeskModalOpen(false);
                deskReturnRef.current?.focus();
              }}
            />
          ) : null}
        </div>
      </div>
      <Sheet
        id="preview-rail-more-pages"
        testId="ward-rail-more-pages"
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        title={sheetShowsMain ? "Menu" : "More pages"}
        placement="left"
        contentStyle={{ maxWidth: "min(17.5rem, calc(100vw - 1rem))" }}
        initialFocusRef={firstMoreLinkRef}
        returnFocusRef={moreTriggerRef}
        headerLeading={
          <span className={styles.sheetMark} aria-hidden="true">
            <LayoutGrid strokeWidth={1.75} aria-hidden="true" />
          </span>
        }
        headerClassName={styles.moreSheetHeader}
        contentClassName={styles.moreSheet}
        bodyClassName={styles.moreSheetBody}
        footerClassName={styles.moreSheetFoot}
        footer={
          // Device audit (11 Oct 2026): the list scrolls above a pinned foot that keeps the person,
          // Settings and Appearance in reach on iPad, where the sheet used to cut off at Governance.
          <>
            {/* WT-39: on iPad portrait there is no rail, so the menu's person opens the account
                menu (DK1), as the rail's person does. */}
            <RailAccountMenu
              variant="sheet"
              persona={{ ...currentPersona, name: personaName }}
              place={deskPlace}
              onLeave={() => setMoreOpen(false)}
              onTryAnotherDesk={() => {
                if (onOpenOperatorModal) {
                  onOpenOperatorModal();
                  return;
                }
                deskReturnRef.current = moreTriggerRef.current;
                setDeskModalOpen(true);
              }}
            />
            <div className={styles.moreFootLine}>
              {/* A7 (overall review, 20 Oct 2026): the policy version moved to Settings, Data and about. */}
              <span>Synthetic prototype</span>
            </div>
          </>
        }
      >
        <div className={styles.menuContext}>
          <p className={styles.menuContextCell}>
            <span className={styles.menuContextLabel}>{clockName}</span>
            <span className={styles.menuContextValue}>
              <strong>{boardClock}</strong>
            </span>
          </p>
          {!showHandover ? null : handoverCardLinks ? (
            <Link
              href={handoverHref()}
              className={`${styles.menuContextCell} ${styles.menuContextLink}`}
              onClick={() => setMoreOpen(false)}
            >
              <span className={styles.menuContextLabel}>Handover</span>
              <span className={styles.menuContextValue}>
                {handoverText === null ? (
                  <strong>due now</strong>
                ) : (
                  <>
                    in <strong>{handoverText}</strong>
                  </>
                )}
              </span>
              <ChevronRight aria-hidden="true" className={styles.sheetChevron} />
            </Link>
          ) : (
            <p className={styles.menuContextCell}>
              <span className={styles.menuContextLabel}>Handover</span>
              <span className={styles.menuContextValue}>
                {handoverText === null ? (
                  <strong>due now</strong>
                ) : (
                  <>
                    in <strong>{handoverText}</strong>
                  </>
                )}
              </span>
            </p>
          )}
        </div>
        {sheetGroups.map((group) =>
          group.entries.length ? (
            <section key={group.label} aria-label={group.label}>
              <p className={styles.eyebrow}>{group.label}</p>
              {/* Touch screens have no hover, so the menu says once whose figures these are. */}
              {sheetShowsMain && group.label === menuLabel ? (
                <p className={railParts.countNote}>Counts {countNote}</p>
              ) : null}
              <ul className={styles.moreList}>
                {group.entries.map((item) =>
                  renderItem(item, {
                    sheet: true,
                    firstInSheet: item.id === firstSheetId,
                  }),
                )}
              </ul>
            </section>
          ) : null,
        )}
      </Sheet>
    </WardRailFrame>
  );
}
