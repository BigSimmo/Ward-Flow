"use client";

// shell-next (Josh, 30 Oct 2026): the sidebar and header redesign, forked from shell/. Fork of src/components/ward-management/shell/ward-bar.tsx: the mock-ups' app bar, with Josh's 30 Oct 2026 fixes.

import { acceptedReferralsAwaitingPull } from "@/components/ward-management/ward-accepted-awaiting-pull";
import { nextRouteTitle } from "@/components/ward-management/shell-next/next-route-title";
import dynamic from "next/dynamic";
import { WardBarFrame } from "@/components/ward-management/shell/ward-chrome-frame";
import { ChevronDown, Wrench } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import {
  startTransition,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from "react";

import { Sheet, swallowClickAfterPress } from "@/components/wf/sheet";
import { canRestoreFocusTo, hasOpenSheet, isTopmostSheet, popSheet, pushSheet } from "@/components/wf/sheet-focus";
import { publishLiveClock, useIsPhone, useWfBandActive, cycleTabWithin, focusIsLost } from "@/components/wf";
import { formatInstant } from "@/components/ward-management/ward-clock";
import {
  approveDrawerCloseTraversal,
  WARD_HISTORY_TRAVERSAL_CANCELLED,
  withdrawDrawerCloseTraversal,
} from "@/components/ward-management/use-dirty-state-guard";
import { waitingInEds } from "@/components/ward-management/ward-shared-figures";
import { useWardFlowClock, useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { WardGlobalSearch } from "@/components/ward-management/ward-global-search-lazy";
import type { HealthService, Unit } from "@/components/ward-management/ward-model";
import { WARD_ALERTS_HREF, WARD_REFERRAL_INTAKE_HREF } from "@/components/ward-management/ward-nav";
import { wardPlaceFor } from "@/components/ward-management/ward-place";
import { WardDemoClockPopover } from "@/components/ward-management/ward-demo-controls";
import {
  ActivityPanel,
  WardReferralDrawer,
  WardTasksDrawer,
} from "@/components/ward-management/shell/ward-bar-lazy-panels";
import {
  publishActivityPanelOpen,
  subscribeActivityPanelRequest,
  type ActivityPanelRequest,
} from "@/components/ward-management/shell/ward-activity-panel-store";
import { withLoadRetry } from "@/components/ward-management/load-retry";
import { preloadWhenIdle } from "@/components/ward-management/preload-when-idle";
import {
  referralSheetRequestFromHref,
  referralSheetRequestFromSearch,
  type ReferralSheetRequest,
} from "@/components/ward-management/referrals/referral-sheet-link";
import { useWardNavCounts } from "@/components/ward-management/use-ward-nav-counts";
import { wardTasksAreActionableForRole } from "@/components/ward-management/ward-chrome-role";
// The Tools sheet (Tools review, 15 Oct 2026): one scrolling sheet in groups, Demo at the foot.
// Its code is fetched once the browser is idle, and a failed fetch shows Try again instead of
// crashing the page (offline Tools crash, 22 Oct 2026).
const loadToolsSheet = () =>
  import("@/components/ward-management/tools/ward-tools-sheet").then((m) => m.WardToolsSheet);
// No `loading` option: a local Suspense boundary holds the first reveal on a timer, which a paused
// test clock never fires (ui-ward-roles.spec.ts demo clock journey).
const WardToolsSheet = dynamic(withLoadRetry(loadToolsSheet, "Tools did not load"));
preloadWhenIdle(loadToolsSheet);
import { subscribeToolsTool } from "@/components/ward-management/tools/ward-tools-open";
import { useToolsTwoPane } from "@/components/ward-management/tools/ward-tools-two-pane";
import { useDemoMenuFromSheet } from "@/components/ward-management/tools/ward-demo-menu-open";
import type { ToolsSheetToolId } from "@/components/ward-management/tools/ward-tools-sheet";

import { announceToWardShell } from "@/components/ward-management/shell/ward-live-region";
import { WARD_BAR_PAGE_TOOLS_ID, useWardBarPageTitleFor } from "@/components/ward-management/shell/ward-bar-page-tools";
import { WardHelpHost } from "@/components/ward-management/help/ward-help-host";
import { WardBarHelpButton } from "@/components/ward-management/shell-next/next-bar-help";
import { PLACES_CATCHMENTS_HREF } from "@/components/ward-management/hub/places-hrefs";
import { subscribeWardDrawer, subscribeWardDrawerClose } from "@/components/ward-management/shell/ward-drawer-bus";
import { dischargeHref, movementHref, patientSearchHref } from "@/components/ward-management/shell/ward-facade";
import type { WardPrimaryAction } from "@/components/ward-management/shell/ward-shell-types";
import { useWardChecks } from "@/components/ward-management/shell/ward-checks";
import { useDeskRoleLabel } from "@/components/ward-management/shell/ward-access-store";
import { setServiceScope, useServiceScope } from "@/components/ward-management/shell/ward-service-store";
import { replayEarlyHeaderTap } from "@/components/ward-management/shell/ward-early-tap";
import { useAccessNavFilter, useCanOpenHref, useDeskHomeHref } from "@/components/ward-management/shell/ward-access";
import { useWardBarPlaceSwitch } from "@/components/ward-management/shell/ward-bar-place-switch";
import {
  useNavigationPendingRef,
  useWardBarNotices,
  useWardBarTasks,
} from "@/components/ward-management/shell/ward-bar-state";
import { useEffectiveWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { noteWardRoute, wardBackParent } from "@/components/ward-management/shell/ward-back";
import {
  ALERTS_ACCESS_ENTRY,
  REFERRAL_BOARD_HREF,
  SERVICE_SWATCH_KEY,
  CLOSING_BACK_TIMEOUT_MS,
  drawerCloseHistoryStep,
  fixedServiceFor,
  focusAlertsQueue,
  isDrawerPanel,
  isReferralSheetPath,
  phoneBarAction,
  roleReferralCategory,
  routeBarAction,
  wardBarRouteTitle,
  withRoleCategory,
  type ReferralOpenRequest,
  type WardBarPopoverId,
} from "@/components/ward-management/shell/ward-bar-model";
import { useBandScrolled, useBarScrolled } from "@/components/ward-management/shell/ward-bar-scroll";
import {
  NextPhoneMenuEntry,
  confirmLeavingShell,
  WardBarBack,
  WardBarDrawerTriggers,
  WardBarPrimaryAction,
  WardBarServiceSelector,
} from "@/components/ward-management/shell-next/next-bar-controls";
import { usePhoneActivitySheet } from "@/components/ward-management/shell-next/next-phone-menu";
import styles from "@/components/ward-management/shell/ward-bar.module.css";
import { accessPlaceLabel } from "@/components/ward-management/shell/ward-access-labels";
import { edById, edShortName } from "@/components/ward-management/ward-sites";
import { accessIsWholeNetwork, type WardAccess } from "@/components/ward-management/ward-role-access";
import polish from "@/components/ward-management/shell-next/next-bar.module.css";
import { useOpenFindTab } from "@/components/ward-management/hub/find-active-tab";
// The shell's one close-menus event, from its own small module so the bar does not carry the rail's parts.
import { CLOSE_MENUS_EVENT } from "@/components/ward-management/shell/ward-menu-events";
/**
 * ROLE BRANCH (every desk but the coordinator), Josh, 30 Oct 2026: the bar's place chip names the
 * desk's own place, not the service or "Statewide". The words are the app's own (`accessPlaceLabel`),
 * shortened where the chip would otherwise wrap: an ED by its short name ("Peel ED", as All EDs
 * prints it), a team as "Midland team" and the transport desk as itself. Undefined where the bar
 * keeps its service picker.
 */
function deskPlaceLabel(access: WardAccess, units: readonly Unit[]): string | undefined {
  const scope = access.scope;
  // The coordinator keeps the service picker; a statewide desk (executive, access admin) keeps it too,
  // since its place is the whole state and "Statewide" already says so.
  if (access.role === "coordinator" || scope.kind === "statewide") return undefined;
  switch (scope.kind) {
    case "ed":
      return edShortName(edById(scope.edId) ?? { id: scope.edId }) || accessPlaceLabel(access, units);
    case "team":
      return `${scope.teamName} team`;
    case "jobs":
      return scope.service === undefined ? "Transport desk" : `${scope.service} transport`;
    default:
      return accessPlaceLabel(access, units);
  }
}

/**
 * Ward Flow's third-edition bar (`docs/ward-flow/plans/2026-09-10-third-edition-build-master-
 * plan.md` §1.3, item 1.1). Ported from `design/third-edition-mockups/command-third-edition.html`'s
 * `header.hdr1` and shell script — place, the Service selector, search, three drawers (Activity,
 * Tasks and Tools), per the phase-1.1 brief. **NOT MOUNTED ANYWHERE YET**
 * — see `ward-rail.tsx`'s own header for what that means and why.
 *
 * ──────────────────────────────────────────────────────────────────────────────────────────────
 * WHAT IS REUSED RATHER THAN REBUILT, and why each one is safe to reuse here:
 *
 * - **Search** is `WardGlobalSearch` (`../ward-global-search.tsx`) unchanged — already the
 *   codebase's one universal-search implementation (patients + open movements, the "/" and
 *   Ctrl/Cmd+K shortcuts, its own Escape/ArrowDown/Enter keyboard contract). Building a second
 *   search engine here would be the exact "second definition of matches" that file's own header
 *   comment already warns against for ITS OWN callers.
 * - **The three drawers' modal chrome** is `<Sheet placement="right">` (`@/components/wf/sheet`)
 *   — this codebase's established accessible dialog: focus trap via `inert` on the rest of the
 *   page (not a hand-rolled Tab-cycle), Escape-closes, backdrop-click-closes, and focus returned
 *   to the trigger on close. It is already used across the app for exactly this shape of overlay.
 *   A hand-rolled trap here would duplicate `sheet-focus.ts`'s tested stacking/inert logic with
 *   worse odds of getting it right.
 * - **Tasks drawer content** is `WardTasksDrawer` (`../ward-tasks-drawer.tsx`) unchanged, fed by
 *   `buildActionInbox` — the same acknowledge/complete/reopen list the second-edition chrome
 *   already showed. It draws its own header (`<h2>Tasks</h2>`, a count, a close button), so the
 *   `<Sheet>` wrapping it renders with `headerHidden` to avoid a second header.
 * - **Tools** is the one sheet in `../tools/ward-tools-sheet.tsx` (Tools review, 15 Oct 2026). It
 *   reuses the shared figures, catchment and contact mappings, with the demo controls in one panel.
 * - **"Place"** reuses `wardPlaceFor(pathname, units)` (`../ward-place.ts`), the one function a
 *   pathname resolves to a place name through — same call `WardShellHeader` (the component this
 *   bar supersedes) already makes, rendering nothing when the route names no place.
 *
 * ──────────────────────────────────────────────────────────────────────────────────────────────
 * WHAT IS DELIBERATELY LEFT AS A SEAM RATHER THAN BUILT HERE:
 *
 * - **`activity` (the Activity drawer's page tally).** Screens may supply their existing tally.
 *   Command instead projects timestamped reducer records and shared navigation counts into a
 *   synthetic event feed and tally. Authored notices are read from reducer state and filtered to
 *   the current route-derived role and place; no notice text is reconstructed here.
 * - 🔴 **`primaryAction` (`WARD_PRIMARY_ACTIONS`) IS NOW WIRED — archived D-16.** This component still takes
 *   one resolved `WardPrimaryAction | undefined` and never performs its own lookup — the
 *   resolution from a pathname lives in `WardBarMount` at the bottom of this file, not here, for
 *   the reason given at that export's own doc comment (this bar is a Server Component's worth of
 *   layers away from `usePathname()`). What changed is what this component DOES with the resolved
 *   value: `ward-shell-types.ts`'s own `WardPrimaryAction` is now `ward-nav.ts`'s five-kind union
 *   itself (re-exported, not translated), so all five kinds render here directly. `"new-referral"`
 *   opens a popover listing its `menu`'s three real hrefs (never invented, never retyped).
 *   `"record-decision"`, `"contact-team"` and `"export-figures"` render as plain `<button>`
 *   elements — never an `<a>`, so no `href` attribute exists for them anywhere in this markup —
 *   that announce "`<label>` is not wired in this prototype." on click, the exact sentence standard
 *   §8.6 already uses for "Export the queue" (`design/third-edition-mockups/command-third-edition.html`'s
 *   own `announce("Export the queue is not wired in this prototype.")`), reused here in each
 *   action's own words rather than invented fresh. `"none"` and an absent `primaryAction` both
 *   render nothing, which is why `resolveWardPrimaryAction` (`ward-nav.ts`) does not need to tell
 *   the two apart.
 * - **Ward/ED contact tables** now show the current ward and department directory in Tools.
 *   The full-estate brief commissions these drawing sections. Contact values are not held by
 *   the engine, so every row says so instead of copying the drawing's placeholder addresses.
 * - 🔴 **§8.6's four fixed search sentences** — named here by subject and location only, never
 *   quoted, per round-2 review Minor 4: the risk/acuity/best-match refusal (§8.6, first bullet),
 *   the closed/arrived/discharged refusal (§8.6, second bullet), the no-results sentence (§8.6,
 *   the "Nothing found" bullet), and the results footer's fixed disclaimer (§8.6, the "footer of
 *   the results" bullet) — are NOT in `WardGlobalSearch` and this pass does not add them —
 *   round-1 review, Important 4, an unflagged trim in the prior pass, recorded here rather than
 *   repeating that. (Round-2 review, Minor 4: the previous wording here quoted two of those four
 *   sentences' actual text verbatim, so a grep asking "is this sentence present in `src/`"
 *   answered yes from this very comment recording that it is ABSENT — the reviewer's own grep did
 *   exactly that. A locator can never make that mistake, because it never reproduces the words
 *   being located.) `WardGlobalSearch` already refuses closed/arrived movements at the DATA
 *   level (that component's own header comment: "a movement that has closed or arrived can never
 *   appear here"), but surfaces none of the four sentences as text: no refusal shown in its
 *   popover or the filter bar, no distinct no-results wording of its own, no fixed footer. Adding
 *   them means changing `WardGlobalSearch`
 *   itself — a shared component this
 *   bar reuses unchanged, used wherever search appears, not owned by this phase-1.1 shell task —
 *   and the phase-1.1 brief's own enumerated list names "search" as a component to REUSE, not one
 *   to rewrite. Building the sentences into that file without that task's own review and catcher
 *   risks exactly the kind of untested surface area the contact-tables trim above was flagged for
 *   avoiding. Flagged rather than silently left out a second time.
 *
 * ──────────────────────────────────────────────────────────────────────────────────────────────
 * THE ESCAPE ORDER (standard §7.3, §7.6). `checkDrawerOrSearchOwnsEscape` below is the guard that
 * keeps one Escape press from clearing two things:
 *
 *   1. An open drawer/popover (Activity, Tasks, Tools, the Service selector) — closes it, returns
 *      focus, announces "Closed." `<Sheet>` already does this itself for the three drawers, so
 *      this file's own document-level handler simply returns without acting whenever one of them
 *      is open, checked from this component's OWN `openPanel` state rather than from event
 *      timing — reading React state is not sensitive to which of two `document.addEventListener`
 *      calls happened to register first, which the event-propagation route is.
 *   2. Search results / search text — owned entirely by `WardGlobalSearch`'s own `onKeyDown`,
 *      which always calls `preventDefault()` when it handles Escape. Because React dispatches
 *      that handler from the root container (an ANCESTOR of `document` in the bubble path is
 *      wrong — the root container is a DESCENDANT of `document`, so React's dispatch always runs
 *      before a plain `document.addEventListener` listener sees the same bubbling event), this
 *      file's handler can reliably bail out on `event.defaultPrevented` alone.
 *   3. 🔴 The service — NEVER cleared. Standard §7.3: "The service is never cleared by Escape: a
 *      further press says Nothing more to clear and names the service." A further press announces
 *      that sentence and changes nothing. This is the one behaviour `tests/ward-shell-third-
 *      edition.dom.test.tsx` names by number (assertion 2) and the one already-final drawing
 *      confirms verbatim in its own `escape()` (`design/third-edition-mockups/command-third-edition.html`,
 *      not the earlier `third-edition-kit/shell/shell-script.js` draft, which still cleared it —
 *      see that file's own SHELL-NOTES.md for the same discrepancy, resolved by the newer file).
 *
 * Page-specific Escape steps the drawing's own order also walks (a ward selection, a referral
 * subject, a department filter) belong to each host page's own domain state, which this shared
 * bar has no access to — there is deliberately no extensibility seam for them here, because
 * nothing in this phase names what one would look like, and guessing at its shape is exactly the
 * kind of decision "stop and hand it back" exists for.
 */

type WardBarProps = {
  /**
   * `resolveWardPrimaryAction(pathname)` (`ward-nav.ts`), resolved by the caller — this component
   * never performs its own lookup (`WardBarMount`, at the bottom of this file, is the one caller
   * that resolves it from the route today). Absent, or `{ kind: "none" }`, both render no button;
   * every other kind renders — see this file's own header comment ("primaryAction... IS NOW
   * WIRED — archived D-16") for what each kind draws.
   */
  primaryAction?: WardPrimaryAction;
  /** Fires whenever the Service selector changes, so a future host page can scope its own data. */
  onServiceChange?: (service: HealthService | null) => void;
};

export function NextBar({ primaryAction: pagePrimaryAction, onServiceChange }: WardBarProps) {
  const pathname = usePathname() ?? "";
  const router = useRouter();
  // A1-17: the shared phone query, so the server's phone guess draws the phone bar first.
  const isPhone = useIsPhone();
  // Q311 (Josh, 2 Nov 2026): from 1280 wide, Tools shows the list and the open tool side by side.
  const toolsTwoPane = useToolsTwoPane(isPhone);
  const primaryAction = phoneBarAction(pagePrimaryAction, isPhone);
  const {
    movements,
    patients,
    units,
    admissions,
    referrals,
    leaveBeds,
    notices,
    dispatch,
    inboxAcknowledgements,
    inboxCompletions,
    plannedAdmissions,
    broadcastAlerts,
    inboxOwnership,
    inboxSnoozes,
    configuration,
    supportNotifications,
  } = useWardFlowSelect(
    "movements",
    "patients",
    "units",
    "admissions",
    "referrals",
    "leaveBeds",
    "notices",
    "dispatch",
    "inboxAcknowledgements",
    "inboxCompletions",
    "plannedAdmissions",
    "broadcastAlerts",
    "inboxOwnership",
    "inboxSnoozes",
    "configuration",
    "supportNotifications",
  );
  // Live ticking clock for waits, freshness lines, notice scoping, and recorded actions — not the
  // stale `now` on the main context value, which only updates when something else dispatches.
  const now = useWardFlowClock();
  // Phone Live chips read "Live HH:MM" from this one clock (v10 phone hero, `publishLiveClock`).
  const liveClockFace = formatInstant(now);
  useEffect(() => {
    publishLiveClock(liveClockFace);
  }, [liveClockFace]);
  useEffect(() => () => publishLiveClock(undefined), []);
  // The header is ready: press the panel button a reader tapped while it was still loading.
  useEffect(() => replayEarlyHeaderTap(), []);

  const { role, shellRole, placeId } = useWardNavCounts();
  const deskAccess = useEffectiveWardAccess();
  const deskRoleLabel = useDeskRoleLabel(role);
  // Walk C item 5 (F-54/F-65, 13 Nov 2026): the Tools header names the signed-in desk (as the rail
  // does), not the page's route role, with the desk's real scope: "whole network" only for the
  // statewide coordinator, otherwise its ward, ED, site, team or service (`accessPlaceLabel`).
  const toolsDeskLabel = useDeskRoleLabel(shellRole);
  const toolsDeskScope = accessIsWholeNetwork(deskAccess) ? "whole network" : accessPlaceLabel(deskAccess, units);
  // One Alerts queue (Josh, 16 Oct 2026): the Tasks button is the Alerts button. On the Alerts
  // screen it does not open a second copy of the list; it takes the person to the queue.
  // Only for the desk whose list it is (the bed coordinator, as the task gate below) and whose role
  // may open the Alerts screen. Other desks keep Tasks and its "Bed coordinator's list" empty state.
  const accessNav = useAccessNavFilter();
  const alertsScreenOpen = accessNav(ALERTS_ACCESS_ENTRY).length > 0;
  const alertsQueueForDesk = wardTasksAreActionableForRole(shellRole);
  const oneAlertsQueue = alertsScreenOpen && alertsQueueForDesk;
  const path = pathname.replace(/\/+$/u, "");
  const onAlertsScreen = oneAlertsQueue && path === WARD_ALERTS_HREF;
  // Find (mock-up, 26 Nov 2026): Find's People tab is the Patients page, so its own search box stands alone too.
  const openFindTab = useOpenFindTab();
  // Audit three #51 (Josh, 28 Nov 2026): Find's Teams and Suburbs tabs have their own search too, so
  // the header search steps aside there as well (D-92: one search box per page). Help keeps its
  // place (D-244). Every other page keeps the header search, which finds a person from anywhere.
  const onPatientsPage =
    path === patientSearchHref() ||
    path === PLACES_CATCHMENTS_HREF ||
    openFindTab === "people" ||
    openFindTab === "teams" ||
    openFindTab === "suburbs";
  const roleCategory = roleReferralCategory(role);
  const checksPublication = useWardChecks();
  // Access audit (31 Oct 2026): the referral slide-out is referral intake, so a desk that may not
  // open the intake (a bed manager, officer, executive or admin) never gets it, by any of the three
  // ways in below (Shift+R and other drawer requests, a link click, arriving on its route).
  const canOpenReferral = useCanOpenHref()(WARD_REFERRAL_INTAKE_HREF);

  const [openPanel, setOpenPanel] = useState<WardBarPopoverId | null>(null);
  // The latest open panel for event callbacks that must announce a close once, outside a state updater.
  const openPanelRef = useRef<WardBarPopoverId | null>(null);
  useEffect(() => {
    openPanelRef.current = openPanel;
  }, [openPanel]);
  // A history Back is asynchronous. Keep the drawer identity here so repeated closes are
  // ignored and a delayed popstate cannot close a drawer opened in the meantime.
  const closingViaHistoryRef = useRef<{ id: WardBarPopoverId; announce: boolean } | null>(null);
  // An open tapped while that Back is still landing waits here and runs once it lands, rather than being
  // dropped (Josh, 16 Nov 2026: a closed drawer must answer the next tap).
  const queuedOpenRef = useRef<WardBarPopoverId | null>(null);
  const [referralRequest, setReferralRequest] = useState<ReferralOpenRequest>({ id: 0, category: "ward" });
  // The slide-out fills this with its guarded close, which asks before discarding a draft.
  const referralCloseRef = useRef<(() => void) | null>(null);
  // The drawer's guard takes the step to repeat after a styled Discard (kit confirm).
  const tasksDismissalGuardRef = useRef<((retry?: () => void) => boolean) | null>(null);
  // The latest close and open, for that repeated step (set after each render, below).
  const popoverStepsRef = useRef<{
    close: (id: WardBarPopoverId, announce?: boolean) => void;
    open: (id: WardBarPopoverId) => void;
  } | null>(null);
  // `ward-service-store.ts` — a `sessionStorage`-backed module store, not component-local state, so
  // the choice survives a remount (a route change unmounts and remounts this bar) and stays in sync
  // with any other reader (`WardRail`, a future scoped screen) in the same tab. See that file's own
  // header for why `sessionStorage` rather than `localStorage`, and why a storage throw still works.
  const service = useServiceScope();
  const [toolsOpenRequest, setToolsOpenRequest] = useState<{ tool: ToolsSheetToolId; seq: number } | undefined>();
  const toolsReturnFocusRef = useRef<HTMLElement | null>(null);
  const clearToolsOpenRequest = useCallback(() => setToolsOpenRequest(undefined), []);
  useEffect(
    () =>
      subscribeToolsTool((tool, returnFocus) => {
        // A Board time pill opens Tools at Demo; closing Tools goes back to that pill.
        toolsReturnFocusRef.current = returnFocus ?? null;
        setToolsOpenRequest((current) => ({ tool, seq: (current?.seq ?? 0) + 1 }));
      }),
    [],
  );

  const serviceTriggerRef = useRef<HTMLButtonElement>(null);
  const primaryTriggerRef = useRef<HTMLButtonElement>(null);
  const activityTriggerRef = useRef<HTMLButtonElement>(null);
  const tasksTriggerRef = useRef<HTMLButtonElement>(null);
  const toolsTriggerRef = useRef<HTMLButtonElement>(null);
  // Phone: the menu's sheets return focus to Menu, or to Back where a drill-down shows it instead.
  const phoneMenuRef = useRef<HTMLButtonElement>(null);
  const phoneBackRef = useRef<HTMLButtonElement>(null);
  const phoneReturnTarget = useMemo<RefObject<HTMLButtonElement | null>>(
    () => ({
      get current() {
        const back = phoneBackRef.current;
        return isPhone && back?.isConnected ? back : phoneMenuRef.current;
      },
    }),
    [isPhone],
  );
  // Read when Tools closes: the Board time pill that opened it, else the button that opens Tools.
  const toolsReturnTarget = useMemo<RefObject<HTMLElement | null>>(
    () => ({
      get current() {
        // A pill that has left the page cannot take focus, so fall back to the Tools button.
        const pill = toolsReturnFocusRef.current;
        if (pill?.isConnected) return pill;
        return isPhone ? phoneReturnTarget.current : toolsTriggerRef.current;
      },
    }),
    [isPhone, phoneReturnTarget],
  );
  const referralReturnFocusRef = useRef<HTMLElement>(null);
  const servicePanelRef = useRef<HTMLDivElement>(null);
  const primaryPanelRef = useRef<HTMLDivElement>(null);

  // `WardTasksDrawer` draws its own header and its own close button — the Tasks `<Sheet>` below
  // is `headerHidden` with no `title`, so Sheet's own header (and the `closeRef` button it would
  // otherwise fall back to for initial focus) never renders. Without an explicit target, Sheet's
  // open-focus controller stays armed forever, waiting on a resolver that never returns an
  // element, and focus never enters the drawer at all. This ref-callback finds the drawer's own
  // close button (`aria-label="Close tasks panel"`) the moment its wrapper mounts, which happens
  // in the same commit as the drawer's own content.
  const tasksInitialFocusRef = useRef<HTMLElement | null>(null);
  const setTasksBodyRef = useCallback((node: HTMLDivElement | null) => {
    tasksInitialFocusRef.current = node?.querySelector<HTMLElement>('[aria-label="Close tasks panel"]') ?? null;
  }, []);

  const place = wardPlaceFor(pathname, units);
  // A page may name the bar for its open view (Legal forms' Seclusion tab reads "Seclusion").
  const pageTitle = useWardBarPageTitleFor(pathname);
  const appRouteTitle = pageTitle ?? wardBarRouteTitle(pathname, place, isPhone);
  // Back (Josh, 20 Oct 2026): drill-down screens lead with Back; rail and dock pages keep Menu.
  const deskHomeHref = useDeskHomeHref();
  const backHref = wardBackParent(pathname, deskHomeHref);
  useEffect(() => noteWardRoute(pathname), [pathname]);

  // Tasks: the one task list, gated to the signed-in desk (`ward-bar-state.ts`).
  const { tasksItems, tasksActiveItems, tasksActiveCount } = useWardBarTasks({
    shellRole,
    now,
    movements,
    units,
    configuration,
    inboxSnoozes,
    admissions,
    patients,
    referrals,
    supportNotifications,
    plannedAdmissions,
    broadcastAlerts,
    leaveBeds,
  });
  /*
   * Josh (13 Oct 2026, iPhone): the phone New referral sheet starts under the bar, so the bar stays
   * on screen, but the sheet inerted the whole page and Menu and Search could not be tapped. While
   * that sheet is open on a phone, Menu and Search opt out of the sheet's background inert; Menu
   * opens its own sheet on top and the referral, with everything typed, stays open beneath.
   */
  const headerLiveOverSheet = isPhone && openPanel === "referral";
  /**
   * The Service selector's own "{n} waiting" counts. L1 (site review, 12 Oct 2026): this used to
   * count every open movement that touched a service (origin ED or any ward asked), so a person
   * referred across services counted twice: "All services 70 open" over services adding to 97,
   * and East Metro 43 here against 35 on Network. It now reads `waitingInEds`
   * (`ward-shared-figures.ts`), the figure Home's hero and Network print: people waiting in each
   * service's emergency departments. A person waits in one department, so the services add up to
   * All services.
   */
  const waiting = useMemo(
    () => waitingInEds(movements, now, acceptedReferralsAwaitingPull(referrals, units, movements)),
    [movements, now, referrals, units],
  );
  const { scopedNotices, unreadNoticeCount } = useWardBarNotices({ role, placeId, now, notices });

  const navigationPendingRef = useNavigationPendingRef(pathname);

  const closePopover = useCallback(
    (id: WardBarPopoverId, announce = true) => {
      // Do not issue another Back while the first one is still waiting for popstate.
      if (closingViaHistoryRef.current !== null) return;
      if (
        id === "tasks" &&
        tasksDismissalGuardRef.current?.(() => popoverStepsRef.current?.close(id, announce)) === false
      )
        return;
      if (typeof window === "undefined" || !window.history) {
        setOpenPanel((current) => (current === id ? null : current));
        if (announce) announceToWardShell("Closed.");
        return;
      }
      const step = drawerCloseHistoryStep({
        drawerEntryIsCurrent: Boolean(window.history.state?.wardDrawer),
        navigationPending: navigationPendingRef.current,
        canGoBack: typeof window.history.back === "function",
      });
      if (step === "back") {
        // Close at once, then step Back over the drawer's own history entry behind it (Josh, 16 Nov
        // 2026: on a phone that Back took about half a second, and the X looked dead until it
        // landed). The pending marker swallows its popstate, so it cannot close anything else.
        const closing = { id, announce: false };
        closingViaHistoryRef.current = closing;
        setOpenPanel((current) => (current === id ? null : current));
        if (announce) announceToWardShell("Closed.");
        // The Back stays on the page under the drawer, so a dirty form there must not undo it.
        approveDrawerCloseTraversal();
        window.history.back();
        // A Back that never lands (the browser dropped it) must not leave the bar refusing taps.
        window.setTimeout(() => {
          if (closingViaHistoryRef.current !== closing) return;
          closingViaHistoryRef.current = null;
          withdrawDrawerCloseTraversal();
          const queued = queuedOpenRef.current;
          queuedOpenRef.current = null;
          if (queued) popoverStepsRef.current?.open(queued);
        }, CLOSING_BACK_TIMEOUT_MS);
      } else {
        setOpenPanel((current) => (current === id ? null : current));
        if (announce) announceToWardShell("Closed.");
        if (step === "clear") {
          const nextState = { ...window.history.state };
          delete nextState.wardDrawer;
          window.history.replaceState(nextState, "");
        }
      }
      // Used once: a link whose own handler stopped the page change (a menu that opens a drawer
      // instead) must not keep later closes from stepping back.
      navigationPendingRef.current = false;
    },
    [navigationPendingRef, setOpenPanel],
  );

  // A sheet footer's Board time pill (D-77) closes its sheet before the Demo menu opens.
  const openDemoMenuFromSheet = useDemoMenuFromSheet(openPanel, (id) => closePopover(id, false), isPhone);

  const openPopover = useCallback(
    (id: WardBarPopoverId) => {
      // An ordinary open returns focus to the Tools button; a Board time pill sets its own after this.
      if (id === "tools") toolsReturnFocusRef.current = null;
      // One Alerts queue: on the Alerts screen itself the bell moves focus to its own queue. Anywhere
      // else every size opens the Alerts drawer (Josh, 4 Nov 2026: phones too, not the screen).
      if (id === "tasks" && oneAlertsQueue && onAlertsScreen) {
        focusAlertsQueue(tasksActiveCount);
        return;
      }
      // A replacement open must wait for the pending Back; otherwise its popstate would
      // be indistinguishable from the drawer that initiated the close. It runs when Back lands.
      if (closingViaHistoryRef.current !== null) {
        queuedOpenRef.current = id;
        return;
      }
      if (
        openPanel === "tasks" &&
        id !== "tasks" &&
        tasksDismissalGuardRef.current?.(() => popoverStepsRef.current?.open(id)) === false
      )
        return;
      setOpenPanel(id);
      if (typeof window !== "undefined" && window.history && isDrawerPanel(id)) {
        if (window.history.state?.wardDrawer) {
          window.history.replaceState({ ...window.history.state, wardDrawer: id }, "");
        } else {
          window.history.pushState({ ...window.history.state, wardDrawer: id }, "");
        }
      }
      if (id === "activity") {
        announceToWardShell(
          `Activity opened. Synthetic data: changes, recent activity and ${scopedNotices.length} notices.`,
        );
      } else if (id === "tasks") {
        announceToWardShell(`Alerts opened. ${tasksActiveCount} invented alerts outstanding.`);
      } else if (id === "tools") {
        announceToWardShell("Tools opened. Quick actions, look ups, print and share, and demo controls are here.");
      } else if (id === "referral") {
        // BA-12 (front-end audit, 5 Nov 2026): the sheet's own name, with no engine jargon.
        announceToWardShell("New referral opened.");
      }
      // No opening announcement for the Service selector — the standard's §7.4 list of the shell's
      // fixed sentences names an announcement for CHOOSING or CLEARING a service, never for opening
      // the selector itself.
    },
    [onAlertsScreen, oneAlertsQueue, openPanel, scopedNotices.length, setOpenPanel, tasksActiveCount],
  );
  useEffect(() => {
    popoverStepsRef.current = { close: closePopover, open: openPopover };
  }, [closePopover, openPopover]);
  /*
   * Activity (Josh, Q99, 1 Nov 2026): one panel, Home's, on every page. The bar's button, the phone
   * dock and drawer requests open it plainly; Home's changes button asks for a tab, its paused clock
   * and its own focus return (`openActivityPanel`).
   */
  const [activityRequest, setActivityRequest] = useState<ActivityPanelRequest>({});
  const activityOpenerRef = useRef<HTMLElement | null>(null);
  const openBarPopover = useCallback(
    (id: WardBarPopoverId) => {
      if (id === "activity") {
        activityOpenerRef.current = null;
        setActivityRequest({});
      }
      openPopover(id);
    },
    [openPopover],
  );
  useEffect(
    () =>
      subscribeActivityPanelRequest((request) => {
        const focused = typeof document === "undefined" ? null : document.activeElement;
        activityOpenerRef.current = request.opener ?? (focused instanceof HTMLElement ? focused : null);
        setActivityRequest(request);
        openPopover("activity");
      }),
    [openPopover],
  );
  const activityOpen = openPanel === "activity";
  useEffect(() => publishActivityPanelOpen(activityOpen), [activityOpen]);
  useEffect(() => () => publishActivityPanelOpen(false), []);
  // The panel's code loads on first open and then stays mounted, so closing it can animate.
  const [activityMounted, setActivityMounted] = useState(false);
  if (activityOpen && !activityMounted) setActivityMounted(true);
  const activitySheet = usePhoneActivitySheet(isPhone, phoneReturnTarget, activityTriggerRef, openBarPopover);
  const activityBarReturn = activitySheet.sheetProps.returnFocusRef;
  // Josh, 8 Nov 2026: Tools sits in the coordinator's dock, so closing it returns focus to that button.
  const { openFromPhone: openActivityFromPhone } = activitySheet;
  const openFromPhoneDock = useCallback(
    (id: "tasks" | "activity" | "tools", opener?: HTMLElement) => {
      openActivityFromPhone(id, opener);
      if (id === "tools" && opener) toolsReturnFocusRef.current = opener;
    },
    [openActivityFromPhone],
  );
  const activityReturnTarget = useMemo<RefObject<HTMLElement | null>>(
    () => ({
      get current() {
        const opener = activityOpenerRef.current;
        return opener?.isConnected && opener !== document.body ? opener : activityBarReturn.current;
      },
    }),
    [activityBarReturn],
  );
  /**
   * Opens the referral slide-out with `request`. Every open gets a new id, so the slide-out mounts
   * fresh with what this open asked for. `returnFocus` is where focus goes when it closes.
   */
  const openReferral = useCallback(
    (request: ReferralSheetRequest, returnFocus: HTMLElement | null) => {
      setReferralRequest((current) => ({ ...request, id: current.id + 1 }));
      referralReturnFocusRef.current = returnFocus;
      openPopover("referral");
    },
    [openPopover],
  );

  /** Closing on the slide-out route settles the URL on the Referrals board it sits over. */
  const closeReferral = useCallback(() => {
    // Opened by an in-app link (P150): its own history entry carries the route, so Back restores the page.
    if (!isReferralSheetPath(pathname) || window.history.state?.wardDrawer === "referral") {
      closePopover("referral");
      return;
    }
    // The page changes next, so closing must not step back through history first.
    navigationPendingRef.current = true;
    closePopover("referral");
    startTransition(() => {
      router.replace(REFERRAL_BOARD_HREF);
    });
  }, [closePopover, navigationPendingRef, pathname, router]);

  // Arriving on the slide-out route (a typed URL, a new tab, a router push) opens the slide-out once,
  // over the Referrals board, with what the query asks for. No history entry: Back leaves the page.
  const routeReferralOpenedRef = useRef(false);
  useEffect(() => {
    if (!isReferralSheetPath(pathname)) {
      routeReferralOpenedRef.current = false;
      return undefined;
    }
    // The page's own access gate answers a desk that may not open the intake; no slide-out over it.
    if (!canOpenReferral || routeReferralOpenedRef.current) return undefined;
    routeReferralOpenedRef.current = true;
    const search = new URLSearchParams(window.location.search);
    const request = withRoleCategory(referralSheetRequestFromSearch(search), search, roleCategory);
    let opened = false;
    const frame = window.requestAnimationFrame(() => {
      opened = true;
      setReferralRequest((current) => ({ ...request, id: current.id + 1 }));
      referralReturnFocusRef.current = null;
      setOpenPanel("referral");
      announceToWardShell("New referral opened.");
    });
    return () => {
      window.cancelAnimationFrame(frame);
      // Not yet opened (a Strict Mode re-run, say): let the next run open it. Once open, never again.
      if (!opened) routeReferralOpenedRef.current = false;
    };
  }, [canOpenReferral, pathname, roleCategory]);

  // Once the slide-out has closed, arriving on its route again (browser Forward) must open it again.
  const referralWasOpenRef = useRef(false);
  useEffect(() => {
    const open = openPanel === "referral";
    if (referralWasOpenRef.current && !open) routeReferralOpenedRef.current = false;
    referralWasOpenRef.current = open;
  }, [openPanel]);

  // Every link to the slide-out route — the patient page's Refer, the board's New referral, a search
  // preview, the rail — opens the slide-out in place instead of leaving the page. Capture phase on
  // window, so it runs before the link's own handler; `Link` does not navigate a prevented click.
  // Modified clicks (new tab or window) and the bar's own menu keep their ordinary behaviour.
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!(anchor instanceof HTMLAnchorElement)) return;
      if (anchor.target === "_blank" || anchor.hasAttribute("download")) return;
      if (primaryPanelRef.current?.contains(anchor)) return;
      // A desk that may not open the intake keeps the link's ordinary behaviour; no slide-out.
      if (!canOpenReferral) return;
      const request = referralSheetRequestFromHref(anchor.href, window.location.origin);
      if (!request) return;
      event.preventDefault();
      event.stopPropagation();
      const search = new URL(anchor.href, window.location.origin).searchParams;
      openReferral(withRoleCategory(request, search, roleCategory), anchor);
      // shell-next: this capture stops the click before the rail's More or Menu sheet sees it, so
      // tell those sheets to close, or the referral opens over a menu that stays open underneath.
      window.dispatchEvent(new Event(CLOSE_MENUS_EVENT));
      // Show the route in the address bar (P150) on the drawer's own history entry, so Back and close
      // step off it together. Marked opened first so arriving on the route does not open it again.
      if (window.history.state?.wardDrawer === "referral") {
        routeReferralOpenedRef.current = true;
        const url = new URL(anchor.href, window.location.origin);
        window.history.replaceState(window.history.state, "", url.pathname + url.search);
      }
    };
    window.addEventListener("click", onClick, true);
    return () => window.removeEventListener("click", onClick, true);
  }, [canOpenReferral, openReferral, roleCategory]);

  useEffect(() => {
    function onHistoryTraversalCancelled() {
      // Another unsaved form kept the page and restored this drawer's entry. The pending Back is
      // finished, so a later close may try again without approving any other dirty form. The drawer
      // closed when Back was asked for, so show it again: the screen and history agree.
      const closing = closingViaHistoryRef.current;
      closingViaHistoryRef.current = null;
      queuedOpenRef.current = null;
      if (closing !== null) withdrawDrawerCloseTraversal();
      if (closing !== null) setOpenPanel(closing.id);
    }
    function onPopState(event: PopStateEvent) {
      const closing = closingViaHistoryRef.current;
      if (closing !== null) {
        // The drawer already closed when Back was asked for; this is that Back landing. An open
        // tapped meanwhile runs now, on the entry this Back returned to.
        closingViaHistoryRef.current = null;
        const queued = queuedOpenRef.current;
        queuedOpenRef.current = null;
        if (queued) {
          popoverStepsRef.current?.open(queued);
          return;
        }
        if (openPanel !== closing.id) return;
        setOpenPanel(null);
        if (closing.announce) announceToWardShell("Closed.");
        return;
      }
      if (openPanel === null) return;
      // NAV-1: Back closed a sheet opened over this drawer and landed on the drawer's own entry.
      if ((event.state as { wardDrawer?: unknown } | null)?.wardDrawer === openPanel) return;
      setOpenPanel(null);
      // Announce in the event, outside React's state updater/render phase.
      announceToWardShell("Closed.");
    }
    window.addEventListener(WARD_HISTORY_TRAVERSAL_CANCELLED, onHistoryTraversalCancelled);
    window.addEventListener("popstate", onPopState);
    return () => {
      window.removeEventListener(WARD_HISTORY_TRAVERSAL_CANCELLED, onHistoryTraversalCancelled);
      window.removeEventListener("popstate", onPopState);
    };
  }, [openPanel]);

  useEffect(() => {
    const unsubOpen = subscribeWardDrawer((drawerId, href) => {
      if (drawerId === "referral") {
        // Shift+R and every Refer button reach here: nothing opens for a desk without the intake.
        if (!canOpenReferral) return;
        const opener = document.activeElement;
        // A button that raises a referral from where it sits (ED, community team, Home) passes the
        // same link a Refer link would, so the slide-out opens prefilled from that place.
        const request = href ? referralSheetRequestFromHref(href, window.location.origin) : null;
        const search = href ? new URL(href, window.location.origin).searchParams : null;
        openReferral(
          request && search ? withRoleCategory(request, search, roleCategory) : { category: roleCategory },
          opener instanceof HTMLElement ? opener : null,
        );
        return;
      }
      openBarPopover(drawerId);
    });
    const unsubClose = subscribeWardDrawerClose(() => {
      // The rail's Escape reaches here before the Sheet's own Escape handler. Any open Sheet
      // drawer ("activity", "tasks", "tools", "referral") leaves Escape to that handler so
      // history.back() and closingViaHistoryRef stay in sync (and an unsent referral draft asks).
      if (referralCloseRef.current || hasOpenSheet()) return;
      // Announced once, from the event: a state updater may run more than once.
      const wasOpen = openPanelRef.current !== null;
      setOpenPanel(null);
      if (wasOpen) announceToWardShell("Closed.");
    });
    return () => {
      unsubOpen();
      unsubClose();
    };
  }, [canOpenReferral, openBarPopover, openReferral, roleCategory]);

  const selectService = useCallback(
    (next: HealthService | null) => {
      closePopover("service", false);
      serviceTriggerRef.current?.focus();
      // DA-14 (design audit): a new service redraws the whole page, about 260 ms on a slow phone,
      // and the store is read through useSyncExternalStore, so a transition cannot defer it. The
      // write waits for the next frame and then one more task, so the browser paints the tap and
      // the closing panel before the redraw starts (a bare zero timer can run before any paint).
      window.requestAnimationFrame(() => {
        window.setTimeout(() => {
          setServiceScope(next);
          onServiceChange?.(next);
        }, 0);
      });
      // Round-1 review, Important 9: §7.4's own example is "Service set to South Metropolitan.
      // Showing 7 of 23." — the second clause is deliberately left off here, not merely
      // shortened. It names a queue count nothing in this shared bar computes (see Important 5,
      // just above: the choice is not wired to the queue, the strip, the drawers or the rail
      // yet), and announcing a figure this component cannot derive would be exactly the invented
      // count standard §8.3 forbids. The popover's own note already says the scope is not wired;
      // once a future task wires `onServiceChange` to something that actually filters, the count
      // belongs here too.
      announceToWardShell(next ? `Service set to ${next}.` : "Service set to all.");
    },
    [closePopover, onServiceChange],
  );

  const openMovement = useCallback(
    (movementId: string, action?: "refer" | "contact", href?: string) => {
      // With the styled confirm, Leave without saving runs `go` afterwards; the browser's confirm runs it now.
      const go = () => {
        // A task row is an in-drawer navigation affordance. Close the Sheet in the same event before
        // routing so its portal cannot remain over the destination while the new page mounts.
        setOpenPanel(null);
        if (typeof window !== "undefined" && window.history && window.history.state?.wardDrawer) {
          const nextState = { ...window.history.state };
          delete nextState.wardDrawer;
          window.history.replaceState(nextState, "");
        }
        startTransition(() => {
          router.push(
            href ??
              `${movementHref(movementId)}${action ? `${action === "refer" ? "" : `?taskAction=${action}`}#${action === "refer" ? "patient-operations" : "pnTabs"}` : ""}`,
          );
        });
      };
      if (confirmLeavingShell(go)) go();
    },
    [router, setOpenPanel],
  );

  // A discharge notification task opens the stay's checklist on the discharges board.
  const openDischarge = useCallback(
    (admissionId: string) => {
      const go = () => {
        setOpenPanel(null);
        if (typeof window !== "undefined" && window.history && window.history.state?.wardDrawer) {
          const nextState = { ...window.history.state };
          delete nextState.wardDrawer;
          window.history.replaceState(nextState, "");
        }
        startTransition(() => {
          router.push(dischargeHref(admissionId));
        });
      };
      if (confirmLeavingShell(go)) go();
    },
    [router, setOpenPanel],
  );

  // Close the Service selector, or the "New referral" popover, on an outside click — the three
  // drawers get the same behaviour from `<Sheet>`'s own backdrop; these are the only two pop-outs
  // that manage their own chrome. The mockup's own `newMenu` is the same shape of control as the
  // Service selector (`command-third-edition.html`'s "menus and drawers: one open at a time, close
  // outside, Escape returns focus"), so this reuses that exact effect rather than adding a second,
  // near-identical one.
  //
  // 🔴 **THE TRIGGER ITSELF MUST COUNT AS "INSIDE", NOT ONLY THE PANEL — S2 FIX, A REAL RACE, NOT A
  // HYPOTHETICAL ONE.** The trigger's own `onClick` toggles `openPanel` (open -> close, close ->
  // open), but a click is `mousedown` THEN `mouseup`/`click`, and this effect's own `mousedown`
  // listener fires first. With only `panelRef` checked, a second click on the TRIGGER (which is a
  // sibling of the panel, never inside it) read as "outside": `mousedown` closed the popover, React
  // committed that before `click` fired, and the trigger's own `onClick` then read the now-closed
  // `openPanel` and reopened it — one click that visibly did nothing, because close and reopen
  // happened inside it. A second, genuinely separate click was needed to close it for good. Treating
  // the OWNING trigger as inside too (both branches check both refs, unconditionally on which popover
  // is open, rather than assuming `openPanel` still names the same one two lines down — see the next
  // comment) leaves `onPointerDown` a no-op on that click, so the trigger's own `onClick` alone
  // decides the outcome: open -> closed, closed -> open, same as every other toggle button in this
  // file.
  useEffect(() => {
    if (openPanel !== "service" && openPanel !== "primary") return;
    const activePanel = openPanel;
    const panelRef = activePanel === "service" ? servicePanelRef : primaryPanelRef;
    const triggerRef = activePanel === "service" ? serviceTriggerRef : primaryTriggerRef;
    function onPointerDown(event: MouseEvent) {
      const target = event.target as Node;
      if (panelRef.current?.contains(target)) return;
      if (triggerRef.current?.contains(target)) return;
      // The phone service sheet's scrim closes it on its own click, so the tap never reaches the page.
      if (target instanceof Element && target.closest("[data-ward-service-scrim]")) return;
      closePopover(activePanel, false);
      swallowClickAfterPress(event);
    }
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [closePopover, openPanel]);

  // shell-23 (13 Oct 2026): on a phone the service sheet is a real popup like Menu and Create. It
  // joins the shared sheet stack, so the page behind is inert, and focus moves to the chosen service.
  // Its scrim opts out of that inert so a tap on it still closes the sheet.
  // A3 and A5 (accessibility check, 2 Nov 2026): desktop and tablet use the same dialog pattern
  // without the inert page: focus moves to the chosen service, the panel closes when focus leaves it,
  // and focus comes back to the Service button however it closed.
  useEffect(() => {
    if (openPanel !== "service") return;
    const sheetId = "ward-bar-service-sheet";
    const panel = servicePanelRef.current;
    const trigger = serviceTriggerRef.current;
    if (isPhone) pushSheet(sheetId, panel);
    panel?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus();
    // Phone: Tab and Shift+Tab stay inside the sheet, as Sheet's own trap does.
    function onKeyDown(event: KeyboardEvent) {
      if (!isPhone || !isTopmostSheet(sheetId)) return;
      cycleTabWithin(event, panel);
    }
    // Desktop: Tab out of the panel closes it, leaving focus where Tab put it.
    function onFocusOut(event: FocusEvent) {
      const next = event.relatedTarget;
      if (!(next instanceof Node) || panel?.contains(next) || trigger?.contains(next)) return;
      closePopover("service", false);
    }
    document.addEventListener("keydown", onKeyDown);
    if (!isPhone) panel?.addEventListener("focusout", onFocusOut);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      panel?.removeEventListener("focusout", onFocusOut);
      if (isPhone) popSheet(sheetId);
      // Back to the Service button once the panel is gone (and a phone page is no longer inert),
      // however it closed (scrim, Escape or a choice), unless focus has already moved somewhere real.
      window.requestAnimationFrame(() => {
        if (focusIsLost(panel) && trigger?.isConnected && canRestoreFocusTo(trigger)) trigger.focus();
      });
    };
  }, [closePopover, isPhone, openPanel]);

  // The one Escape order — see the file header for the full reasoning behind each branch. The
  // "New referral" popover joins the Service selector's branch rather than getting its own: both
  // are the drawing's own "menu" shape (`command-third-edition.html`'s `escape()`: any open menu
  // closes first, focus returns to its own trigger, "Closed." is announced), and only the SERVICE
  // VALUE itself — never a menu being open — gets the "Nothing more to clear" refusal below.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      if (event.defaultPrevented) return; // WardGlobalSearch (or another field) already handled it.
      if (openPanel === "activity" || openPanel === "tasks" || openPanel === "tools" || openPanel === "referral")
        return; // Sheet's own handler closes these.
      if (openPanel === "service" || openPanel === "primary") {
        event.preventDefault();
        const triggerRef = openPanel === "service" ? serviceTriggerRef : primaryTriggerRef;
        closePopover(openPanel);
        triggerRef.current?.focus();
        return;
      }
      if (hasOpenSheet()) return;
      if (service !== null) {
        // Exact wording, build plan §3 "Escape": now that S2 wires the choice to a real store, the
        // old "not wired" clause is false — the fixed alternative is telling the owner what widening
        // the lists actually takes (choose Statewide), not that the feature does not exist yet.
        announceToWardShell(
          `Nothing more to clear. The service stays ${service}. Choose Statewide in the selector to widen the lists.`,
        );
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [closePopover, openPanel, service]);

  const publishedChecks = checksPublication.published ? checksPublication.checks : [];

  // The route's place, else the desk's own place (#838): a ward desk never reads "Statewide".
  const { scope } = deskAccess;
  const deskPlace = useMemo(() => deskPlaceLabel(deskAccess, units), [deskAccess, units]);
  // A placed desk's own home page is named for the page, then the place ("My ward / Dabakarn").
  const routeTitle = nextRouteTitle(appRouteTitle, pathname, deskHomeHref, deskAccess, deskPlace);
  const fixedService = useMemo(() => fixedServiceFor(pathname, place, units, scope), [pathname, place, units, scope]);

  const isFixedJurisdiction = fixedService !== undefined || deskPlace !== undefined;
  // A placed desk with no service of its own (a team, the transport desk) now has no picker, so a
  // service chosen earlier in this tab (the coordinator's mock-ups) would narrow its lists with no
  // way back. It reads the whole of its own place instead.
  useEffect(() => {
    if (deskPlace !== undefined && fixedService === undefined && service !== null) setServiceScope(null);
  }, [deskPlace, fixedService, service]);
  const activeService = isFixedJurisdiction ? fixedService : service;
  const activeSwatchKey = activeService ? (SERVICE_SWATCH_KEY[activeService] ?? "statewide") : "statewide";
  const activeServiceBadgeLabel = activeService ?? "Statewide";
  const activityHasUnread = unreadNoticeCount > 0;

  // A page that opens on the shared Hero bands the header (v10 7.1). On phone the lean bar sits in
  // hero ink at rest and hands over to its own solid scrolled face (v10 Home mockup, 11 Oct 2026).
  const barRef = useRef<HTMLElement>(null);
  const barScrolled = useBarScrolled(barRef, isPhone);
  usePhoneChipFit(barRef, isPhone, routeTitle, activeServiceBadgeLabel);
  const bandHero = useWfBandActive();
  const bandScrolled = useBandScrolled(barRef, bandHero && !isPhone);
  // Sticky header redesign (Josh, 9 Nov 2026): a phone bar over a band page stays slate when it
  // scrolls, so it keeps the band's ink; `data-scrolled` then only deepens it to the band's foot.
  const bandState = !bandHero ? undefined : isPhone ? "ink" : bandScrolled ? "light" : "ink";
  // Phone only: the condensed bar's live line, the open movements in the current scope.
  const allWaitingCount = waiting.total;
  const scopeWaitingCount = activeService
    ? (waiting.byService.get(activeService as HealthService) ?? 0)
    : allWaitingCount;

  const serviceSelector = (
    <WardBarServiceSelector
      serviceTriggerRef={serviceTriggerRef}
      servicePanelRef={servicePanelRef}
      activeSwatchKey={activeSwatchKey}
      isPhone={isPhone}
      bandState={bandState}
      isFixedJurisdiction={isFixedJurisdiction}
      openPanel={openPanel}
      activeService={activeService}
      activeServiceBadgeLabel={activeServiceBadgeLabel}
      routeTitle={routeTitle}
      closePopover={closePopover}
      openPopover={openPopover}
      scopeWaitingCount={scopeWaitingCount}
      service={service}
      selectService={selectService}
      allWaitingCount={allWaitingCount}
      waiting={waiting}
      deskPlace={deskPlace}
    />
  );
  // Q158 (Josh, 1 Nov 2026): on a phone, a page with its own place switch (a community team's
  // Switch team) names its place under the title and opens its switcher, in place of the service line.
  const placeSwitch = useWardBarPlaceSwitch();
  const phonePlaceSwitch =
    isPhone && placeSwitch ? (
      <div className={styles.scopeBadgeContainer}>
        <button
          type="button"
          ref={serviceTriggerRef}
          className={styles.scopeBadgeBtn}
          data-testid="ward-bar-place-switch"
          data-service="statewide"
          data-band={bandState}
          aria-haspopup="dialog"
          aria-label={`${placeSwitch.actionLabel}: ${placeSwitch.label}`}
          onClick={placeSwitch.onPress}
        >
          <span className={styles.scopeBadgeLabel}>{placeSwitch.label}</span>
          <ChevronDown className={styles.scopeCaret} aria-hidden="true" strokeWidth={1.75} />
        </button>
      </div>
    ) : null;
  // The place is never said twice: where the page's own title is the place, the chip steps aside.
  const placeIsTitle = deskPlace !== undefined && routeTitle.trim() === deskPlace.trim();
  return (
    <WardBarFrame
      ref={barRef}
      className={`${styles.bar} ${polish.barEven}`}
      aria-label="Header"
      data-testid="ward-bar"
      data-wf-bar=""
      data-band={bandState}
      data-scrolled={barScrolled || undefined}
    >
      {/* Phone (Josh, 10 Oct 2026, locked lean bar): Menu, title over the service line, Search, Tasks. */}
      <NextPhoneMenuEntry
        backHref={backHref}
        menuRef={phoneMenuRef}
        backRef={phoneBackRef}
        returnFocusRef={phoneReturnTarget}
        tasksCount={tasksActiveCount}
        activityUnread={unreadNoticeCount}
        roleCategory={roleCategory}
        onOpenDrawer={openFromPhoneDock}
        onOpenReferral={openReferral}
        liveOverSheet={headerLiveOverSheet}
      />
      {/* Device audit (11 Oct 2026): on the phone the whole title block is the service control's tap
          target, not the 91 x 18 line alone. A title tap forwards to the service button, the one keyboard
          and screen-reader control; taps in its own container (button, sheet, scrim) are left to it. */}
      {backHref ? <WardBarBack parentHref={backHref} phone={false} /> : null}
      {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- the row click is a pointer shortcut, and its own button is the keyboard route */}
      <div
        className={styles.title}
        // NAV-3: where a closed sheet hands focus when its opener has gone (the desktop has no phone Menu button).
        tabIndex={-1}
        data-wf-focus-fallback=""
        onClick={
          isPhone
            ? (event) => {
                if ((event.target as Element).closest(`.${styles.scopeBadgeContainer}`)) return;
                serviceTriggerRef.current?.click();
              }
            : undefined
        }
      >
        {/* Josh, 31 Oct 2026 (after seeing the new frame): today's order is back, the page name first
            and then the place's dropdown, with no "›" and no "?" beside the title (Help sits beside
            the search, D-244). A desk's own home page reads "My ward", "My ED", "My team" or "My jobs", then its
            place (`next-route-title.ts`), so the place is never said twice. */}
        <div className={styles.titleGroup}>
          <span
            className={styles.place}
            data-testid={place ? "ward-bar-place" : "ward-bar-route-title"}
            title={routeTitle}
          >
            {routeTitle}
          </span>
        </div>

        {phonePlaceSwitch ?? (placeIsTitle && !isPhone ? null : serviceSelector)}

        {/* A page's own header tools land here (`ward-bar-page-tools.tsx`). Empty on most pages. */}
        <div id={WARD_BAR_PAGE_TOOLS_ID} className={styles.pageTools} data-testid="ward-bar-page-tools" />

        {/* Josh, 30 Oct 2026: no "Synthetic prototype" pill or mark in the header. The page footer's
            synthetic-data notice stays on every page.
            Josh, 16 Nov 2026: no Board time pill in the header on any screen either; the room goes to
            the search. The rail's shift card and the Menu sheet show the time, phone page Live chips
            read it (`publishLiveClock` above), and Tools opens the Demo menu. */}

        {/* The shell's synthetic-data marker for screen readers (visually hidden, so no pill shows). */}
        <span
          className={styles.mark}
          title="Patient and flow data are synthetic; service names depend on the selected demonstration scenario. Not approved for clinical use."
        >
          <span className={styles.markLong}>Synthetic </span>prototype
        </span>
      </div>

      <div
        className={`${styles.centerGroup} ${polish.searchPair}`}
        // Audit four #23 (r10): with the search stepped aside, Help stays beside the scope chip.
        data-no-search={onPatientsPage ? "" : undefined}
      >
        {/* Help on the left of the search (Josh, 15 Nov 2026, D-248). */}
        <WardBarHelpButton />
        {/* The Patients page has its own search box, which filters its list in place, so the header
            search steps aside there and the screen keeps one search (simpler screens review, A5). */}
        {onPatientsPage ? null : (
          <div
            className={styles.searchWrap}
            data-sheet-inert-skip={headerLiveOverSheet ? "" : undefined}
            onFocusCapture={() =>
              setOpenPanel((current) => (current === "service" || current === "primary" ? null : current))
            }
          >
            <WardGlobalSearch
              movements={movements}
              patients={patients}
              referrals={referrals}
              units={units}
              // shell-4: the same active list the Tasks badge counts, so "3 of N" agrees with it.
              tasks={tasksActiveItems}
              aboveSheets={headerLiveOverSheet}
              onSeeAllTasks={() => openPopover("tasks")}
              tasksAreAlerts={oneAlertsQueue}
              plannedAdmissions={plannedAdmissions}
              now={now}
              // Josh, 31 Oct 2026: search also finds Help, contacts and suburbs (#1123), so it names the app.
              placeholder="Search BedChart"
            />
          </div>
        )}
      </div>

      <WardBarDrawerTriggers
        activityTriggerRef={activityTriggerRef}
        tasksTriggerRef={tasksTriggerRef}
        toolsTriggerRef={toolsTriggerRef}
        openPanel={openPanel}
        closePopover={closePopover}
        openPopover={openBarPopover}
        activityHasUnread={activityHasUnread}
        unreadNoticeCount={unreadNoticeCount}
        oneAlertsQueue={oneAlertsQueue}
        isPhone={isPhone}
        onAlertsScreen={onAlertsScreen}
        tasksActiveCount={tasksActiveCount}
      />

      {/*
       * ⚠️ **THE PRIMARY ACTION IS A SIBLING OF `.drawerTriggers`, NEVER A MEMBER OF IT, AND THAT
       * WAS MEASURED.** `.drawerTriggers` cannot shrink, so a primary inside it pushed the whole page
       * sideways at 375px (`ui-ward-statistics-journey.spec.ts`). As a direct child of `.bar` it
       * keeps its own place in the row and its labels collapse by the bar's container width.
       *
       * Archived D-16, item 43: five kinds, three shapes. "none" and an absent `primaryAction` render nothing.
       * "new-referral" opens a menu of its three real destinations. The other three kinds open a
       * popover headed by their own label whose body reads exactly "Not wired in this prototype.",
       * and announce "<label> is not wired in this prototype." on first open. Never an `<a>`.
       *
       * v6 (7 Oct 2026): one primary split button. The caret sits in its own segment behind a fine
       * divider; the whole control still opens the same menu, so no action changed.
       */}
      <WardBarPrimaryAction
        primaryAction={primaryAction}
        primaryTriggerRef={primaryTriggerRef}
        primaryPanelRef={primaryPanelRef}
        openPanel={openPanel}
        closePopover={closePopover}
        openPopover={openPopover}
        openReferral={openReferral}
        roleCategory={roleCategory}
      />

      {activityMounted ? (
        <ActivityPanel
          id="ward-bar-activity-drawer"
          testId="ward-bar-activity-sheet"
          open={activityOpen}
          onClose={() => closePopover("activity")}
          initialTab={activityRequest.tab}
          initialCommandId={activityRequest.commandId}
          now={activityRequest.now}
          figureChecks={publishedChecks}
          returnFocusRef={activityReturnTarget}
          bodyTabIndex={isPhone ? 0 : undefined}
          bodyLabel={isPhone ? "Activity list" : undefined}
          onNavigate={() => closePopover("activity", false)}
        />
      ) : null}

      <Sheet
        id="ward-bar-tasks-drawer"
        open={openPanel === "tasks"}
        onClose={() => closePopover("tasks")}
        ariaLabel="Alerts"
        headerHidden
        placement="right"
        testId="ward-bar-tasks-sheet"
        initialFocusRef={tasksInitialFocusRef}
        returnFocusRef={tasksTriggerRef}
        desktopBackdropClassName={styles.drawerBackdrop}
        contentClassName={`${styles.drawerSheet} ${styles.drawerSheetTasks}`}
        bodyClassName={styles.tasksCarrierBody}
      >
        {openPanel === "tasks" ? (
          <>
            <div ref={setTasksBodyRef} className={styles.tasksBody}>
              <WardTasksDrawer
                items={tasksItems}
                acknowledgements={inboxAcknowledgements}
                completions={inboxCompletions}
                ownership={inboxOwnership}
                snoozes={inboxSnoozes}
                configuration={configuration}
                role={shellRole}
                now={now}
                dispatch={dispatch}
                onClose={() => closePopover("tasks")}
                dismissalGuardRef={tasksDismissalGuardRef}
                onSelectMovement={openMovement}
                onSelectDischarge={openDischarge}
                records={{ movements, admissions, patients, referrals, units }}
                alertsScreenOpen={alertsScreenOpen}
                alertsQueueForDesk={alertsQueueForDesk}
              />
            </div>
          </>
        ) : null}
      </Sheet>

      <Sheet
        id="ward-bar-tools-drawer"
        open={openPanel === "tools"}
        onClose={() => closePopover("tools")}
        title="Tools"
        headerLeading={
          <span className={`${styles.drawerTile} ${polish.toolsTile}`} aria-hidden="true">
            <Wrench aria-hidden="true" className={styles.drawerHeadingIcon} strokeWidth={1.75} />
          </span>
        }
        headerActions={
          <kbd className={styles.escKbd} aria-hidden="true">
            Esc
          </kbd>
        }
        // Tools header polish (Josh, 6 Nov 2026): the desk as a quiet pill under a larger title.
        descriptionContent={
          <p className={polish.toolsDesk}>
            <strong>{toolsDeskLabel}</strong> · {toolsDeskScope}
          </p>
        }
        placement="right"
        testId="ward-bar-tools-sheet"
        returnFocusRef={toolsReturnTarget}
        desktopBackdropClassName={styles.drawerBackdrop}
        contentClassName={`${styles.drawerSheet} ${styles.drawerSheetWide} ${polish.toolsSheet} ${toolsTwoPane ? styles.drawerSheetToolsTwoPane : ""}`}
        headerClassName={`${styles.drawerHeader} ${polish.toolsHeader}`}
        titleClassName={`${styles.drawerTitle} ${polish.toolsTitle}`}
        closeButtonClassName={styles.drawerClose}
        bodyClassName={styles.drawerBody}
        footer={
          <div className={styles.drawerFoot}>
            {/* Audit four #53: the second "/" hint is gone; the search field carries its own. */}
            <span>Synthetic prototype</span>
            <WardDemoClockPopover onOpen={(from) => openDemoMenuFromSheet("tools", from)}>
              <span className={styles.footClock}>
                Board time <b>{formatInstant(now)}</b>
              </span>
            </WardDemoClockPopover>
          </div>
        }
        footerClassName={styles.drawerFooter}
      >
        <WardToolsSheet
          isPhone={isPhone}
          twoPane={toolsTwoPane}
          roleLabel={deskRoleLabel}
          onNavigate={() => closePopover("tools", false)}
          onNewReferral={(destination = "ward") =>
            openReferral(
              { category: roleCategory, destination },
              isPhone ? phoneReturnTarget.current : toolsTriggerRef.current,
            )
          }
          openRequest={toolsOpenRequest}
          onRequestHandled={clearToolsOpenRequest}
        />
      </Sheet>

      <Sheet
        id="ward-bar-referral-drawer"
        open={openPanel === "referral"}
        onClose={() => (referralCloseRef.current ? referralCloseRef.current() : closeReferral())}
        ariaLabel="New referral"
        headerHidden
        placement="right"
        testId="ward-bar-referral-sheet"
        returnFocusRef={referralReturnFocusRef}
        desktopBackdropClassName={styles.drawerBackdrop}
        contentClassName={`${styles.drawerSheet} ${styles.drawerSheetReferral}`}
        bodyClassName={styles.referralCarrierBody}
      >
        {openPanel === "referral" ? (
          <WardReferralDrawer
            key={referralRequest.id}
            initialCategory={referralRequest.category}
            initialDestination={referralRequest.destination}
            initialPatientId={referralRequest.personId}
            initialOriginSiteCode={referralRequest.originSiteCode}
            initialSendingTeam={referralRequest.sendingTeam}
            initialUnitIds={referralRequest.unitIds}
            closeRequestRef={referralCloseRef}
            onClose={closeReferral}
          />
        ) : null}
      </Sheet>

      {/* Help (fix plan item 12): its sheet loads only when the rail, the phone menu or Settings opens it. */}
      <WardHelpHost />
    </WardBarFrame>
  );
}

/**
 * `layout.tsx`'s (`src/app/bedchart/layout.tsx`) own mount of the bar, wired to
 * `resolveWardPrimaryAction` — the "layout.tsx resolves the current route's action from
 * `WARD_PRIMARY_ACTIONS` and passes it" step archived D-16 calls for.
 *
 * ⚠️ **WHY THIS IS A SEPARATE COMPONENT, NOT A FEW LINES INSIDE `layout.tsx` ITSELF.** Resolving a
 * pathname needs `usePathname()`, a Client Component hook — but `layout.tsx` cannot become one:
 * it is itself an `async` Server Component that reads `next/headers` (`await headers()`), and a
 * Client Component can never import a module that uses a server-only API (the import would be
 * bundled for the browser, where `next/headers` does not exist). The since-retired
 * `DeveloperAreaGate` used to be the server-only part here. `WardBar` itself stays exactly
 * the pure, resolved-prop consumer its own doc comment describes — this wrapper is the one place
 * between the route and it that is allowed to call a hook, mirroring `WardShellHeader`
 * (`ward-shell.tsx`), the shell's other per-route resolver already mounted the identical way from
 * the same Server Component layout.
 */
/** Drop-in for the real `WardBarMount` (same props). */
export function NextBarMount(props: Omit<WardBarProps, "primaryAction">) {
  const pathname = usePathname() ?? "";
  return <NextBar {...props} primaryAction={routeBarAction(pathname)} />;
}

/**
 * Gate r10 F3 (audit four #7): on a phone the page name never truncates before the scope chip
 * gives way. Decided by fit, not by character count: full chip first; if the title or the chip's
 * label would clip, the chip shows its dot and short code ("NMHS"); if the title still clips,
 * the dot alone. Measured before paint, so no frame shows the clipped title.
 */
function usePhoneChipFit(barRef: RefObject<HTMLElement | null>, isPhone: boolean, title: string, label: string) {
  const measure = useCallback(() => {
    const bar = barRef.current;
    if (!bar) return;
    bar.removeAttribute("data-long-title");
    bar.removeAttribute("data-title-wrap");
    if (!isPhone) return;
    // fix-5: scrollWidth and clientWidth are whole pixels, so a title clipped by a fraction of a
    // pixel ("Mental Health U…") read as fitting; the laid-out text is measured against the box too.
    const clips = (selector: string) => {
      const node = bar.querySelector<HTMLElement>(selector);
      if (node === null || node.offsetParent === null) return false;
      if (node.scrollWidth > node.clientWidth + 1) return true;
      const range = document.createRange();
      range.selectNodeContents(node);
      const style = getComputedStyle(node);
      const room = node.getBoundingClientRect().width - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      return range.getBoundingClientRect().width > room + 0.01;
    };
    const titleSelector = `.${styles.place}`;
    if (!clips(titleSelector) && !clips(`.${styles.scopeBadgeLabel}`)) return;
    // Final r10 F1: a chip with no short code (Statewide) goes straight from full to the dot.
    if (!bar.querySelector(`.${styles.scopeBadgeShort}`)) {
      bar.setAttribute("data-long-title", "dot");
      return;
    }
    bar.setAttribute("data-long-title", "short");
    // The title wins (item 7): the code gives way to the dot when the title still clips or the code
    // spills past its squeezed chip (the button's own scrollWidth always reads wider, so edges are compared).
    const shortNode = bar.querySelector<HTMLElement>(`.${styles.scopeBadgeShort}`);
    const chipNode = shortNode?.closest<HTMLElement>(`.${styles.scopeBadgeBtn}`) ?? null;
    // Look check F3: a title that still clips beside the short code takes a second line (up to two,
    // in the same bar height) and keeps the code; the dot comes only if two lines still clip. A name
    // that fits on one line beside the dot alone (Mental Health Unit) keeps that r10 look instead.
    let titleClips = clips(titleSelector);
    if (titleClips) {
      bar.setAttribute("data-long-title", "dot");
      if (!clips(titleSelector)) return;
      bar.setAttribute("data-long-title", "wrap");
      bar.setAttribute("data-title-wrap", "");
      const titleNode = bar.querySelector<HTMLElement>(titleSelector);
      titleClips = clips(titleSelector) || (titleNode !== null && titleNode.scrollHeight > titleNode.clientHeight + 1);
    }
    const codeSpills =
      shortNode !== null &&
      chipNode !== null &&
      shortNode.getBoundingClientRect().right > chipNode.getBoundingClientRect().right + 0.5;
    if (titleClips || clips(`.${styles.scopeBadgeShort}`) || codeSpills) {
      bar.setAttribute("data-long-title", "dot");
    }
  }, [barRef, isPhone]);
  useLayoutEffect(() => {
    measure();
  }, [measure, title, label]);
  useEffect(() => {
    if (!isPhone) return;
    // Re-measure once web fonts land (the title widens) and whenever the bar or title resizes.
    let live = true;
    void document.fonts?.ready.then(() => {
      if (live) measure();
    });
    const bar = barRef.current;
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => measure());
    if (bar && observer) {
      observer.observe(bar);
      const titleNode = bar.querySelector<HTMLElement>(`.${styles.place}`);
      if (titleNode) observer.observe(titleNode);
    }
    window.addEventListener("resize", measure);
    return () => {
      live = false;
      observer?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [barRef, isPhone, measure]);
}
