"use client";

import { byRecordOrder } from "@/components/ward-management/ward-record-order";
import { useSharedReadyLookup } from "@/components/ward-management/use-shared-ready";
import { PatientPeekLink } from "@/components/ward-management/patients/patient-peek-link";
import { useLocationSearch } from "@/components/ward-management/ward-url-state";
import { ORIGIN_NOT_RECORDED } from "@/components/ward-management/ward-model";

import { areCharacterShortcutsEnabled } from "@/components/ward-management/shell/ward-character-shortcuts";
import { BEDS_READY_SCOPED_TITLE } from "@/components/ward-management/ward-shared-figures";
import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { withLoadRetry } from "@/components/ward-management/load-retry";
import { preloadWhenIdle } from "@/components/ward-management/preload-when-idle";
import Link from "next/link";
import { useSenderPresentation } from "@/components/ward-management/ward-sender-presentation";
import {
  referralPresentation,
  referralPresentationLists,
} from "@/components/ward-management/ward-partial-view-presenters";
import { presentationDecidedAt, outcomeLabel, referralAllWardsDeclined } from "./referral-board-model";
import {
  acceptedPullDesk,
  acceptedReferralsAwaitingPull,
  acceptedWardOf,
  type AcceptedAwaitingPull,
} from "./accepted-ward-referral";
import { CopyNotesButton } from "./copy-notes-button";
import { referralAcceptanceNotesText } from "@/components/ward-management/referral-notes-text";
import { FileText, TriangleAlert, UserRound } from "lucide-react";

import { formatInstantWithDay, formatSheetMoment } from "@/components/ward-management/ward-clock";
import { WARD_FLOW_ROLE_LABELS } from "@/components/ward-management/ward-flow-roles";
import { overlayOpener } from "@/components/wf/sheet-focus";
import { useWardFlowClock, useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { type Referral } from "@/components/ward-management/ward-model";
import type { WardCommandDispatch } from "@/components/ward-management/ward-shared-client";
import { createReadmissionIndex, referralReadmissionFlag } from "@/components/ward-management/ward-readmission";
import { ReadmissionFlag, useReadmissionFlagVisible } from "@/components/ward-management/ward-readmission-flag";
import { resolveSubjectPatient } from "@/components/ward-management/ward-patient-resolver";
import { queueWaitStartedAt, urgencyTierLabel } from "@/components/ward-management/ward-priority";
import { siteByCode } from "@/components/ward-management/ward-sites";
import { acceptedAddressing, referralClocks } from "@/components/ward-management/ward-referrals";
import {
  Button,
  Card,
  HeroAct,
  JourneyStrip,
  Kbd,
  Sheet,
  TabPanel,
  Tabs,
  TierTile,
  buttonClass,
  cx,
  durMinutes,
  type HeroChipItem,
  type HeroFigureItem,
} from "@/components/wf";

import { ReferralHistoryAndCorrections } from "./referral-history-corrections-lazy";
import { ReferralMatchView } from "./referral-match-lazy";
import { HistoryFoldProvider } from "./folded-history-context";
import { HistoryCutShortNote } from "./history-cut-short-note";
import { allClinicalValuesSigned } from "@/components/ward-management/ward-clinical-values";
import { useReferralDecisionUndo } from "./use-referral-decision-undo";
import { ACCEPT_SECOND_TAP_GUARD_MS } from "./referral-tap-guard";
import { WardOffersTable } from "./ward-offers-table";
import redesign from "./referral-page.module.css";
import { getReferralPriority, referralPriorityLabel } from "./referral-priority";
import {
  BedsReady,
  REFERRAL_SOURCE_WORDS,
  askingForShort,
  bedsReadySummary,
  isOverdue,
  needWords,
  openArms,
  readyUnitCount,
  referralTimeline,
  waitWords,
  wardArm,
} from "./referral-board-parts";
import { referralWaitLine } from "./referral-wait";
import {
  REFERRAL_ACCEPT_CONTROL,
  REFERRAL_DECLINE_CONTROL,
  REFERRAL_DRAWER_TEST_ID,
  isTyping,
  isbarRecorded,
  otherOverlayOpen,
} from "./referral-board-helpers";
import styles from "./referrals.module.css";
import { demographicLabel, journeyDuration, referralJourneyStages } from "./referral-board-model";
import { QueuedSection } from "./referral-board-queue-section";
import { WaitRunway } from "./wait-runway";
import { ReferralAlerts } from "./referral-alerts";
import { LiveDecisionClock, personLine } from "./referral-panel-parts";
import { useEffectiveWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { WardDeskEmptyQueue, useWardDeskPlace, wardDeskTitle } from "./referral-ward-desk";
import { referralDeskCount, wardOffersOutsideQueue } from "./home-ward-offers";
import { movementOfferNoReplyWaits } from "./referral-no-reply";
import desk from "./referral-desk.module.css";
import panel from "./referral-panel.module.css";
import { PatientTab, TimelineTab } from "./referral-panel-tabs";
import { communityQueueTitle, communityTeamAct, communityTeamChip, useCommunityDesk } from "./referral-community-desk";
import { decisionStats, deskHeroWords } from "./referral-board-hero";
import {
  ReferralBedsBand,
  ReferralCoordinatorTop,
  ReferralDeskTop,
  ReferralRunwayBand,
  siteDeskTitle,
} from "./referral-board-top";
import { HIGHLIGHT_KEYS, HIGHLIGHT_LABELS, highlightTest, type HighlightKey } from "./referral-highlights";

// Phone script budget (28 Nov 2026): the detail drawer opens only once a referral is chosen, and the
// Decisions by hour chart sits in the History tab, so their kit code loads on its own and is fetched
// when the browser is idle. The server still draws either one when it shows.
const loadDrawer = () => import("@/components/wf/drawer");
const loadChart = () => import("@/components/wf/chart");
// Cast back to the generic drawer, which `next/dynamic` loses, so the tab ids keep their own type.
// Item 144 (18 Dec 2026): `loading` gives the drawer its own Suspense boundary. Without one, its first
// open suspended the whole page, which hid it for a moment and threw the list back to the top.
const PanelDrawer = dynamic(
  withLoadRetry(() => loadDrawer().then((m) => m.PanelDrawer)),
  { loading: () => null },
) as unknown as typeof import("@/components/wf/drawer").PanelDrawer;
const DrawerFootRow = dynamic(withLoadRetry(() => loadDrawer().then((m) => m.DrawerFootRow)));
const ColumnChart = dynamic(withLoadRetry(() => loadChart().then((m) => m.ColumnChart)));
preloadWhenIdle(loadDrawer, loadChart);

// The bed meeting, ISBAR and shortcut sheets open only on request, so they load after first render.
const IsbarSheet = dynamic(
  withLoadRetry(() => import("./referral-summary-sheet").then((m) => m.ReferralSummarySheet)),
  {
    ssr: false,
  },
);
const ShortcutsSheet = dynamic(
  withLoadRetry(() => import("./referral-board-sheets").then((m) => m.ShortcutsSheet)),
  { ssr: false },
);
const loadDecidedSection = () => import("./referral-board-sections").then((module) => module.DecidedSection);
const DecidedSection = dynamic(withLoadRetry(loadDecidedSection, "Referral History did not load"));
preloadWhenIdle(loadDecidedSection);

// Q72 (D-685): only a community desk loads its updates list.
const ReferralTeamUpdates = dynamic(
  withLoadRetry(() => import("./referral-team-updates").then((m) => m.ReferralTeamUpdates)),
);

const PullAcceptedReferral = dynamic(
  withLoadRetry(() => import("./pull-accepted-referral").then((m) => m.PullAcceptedReferral)),
  {
    ssr: false,
  },
);
import a from "./referral-board.module.css";
import { ReferredByCountLine } from "./referred-by-counts";
import p from "./referral-board-phone.module.css";
import { edSingleColumn, useEdDeskReferrals } from "./referral-ed-desk";
import { ReferralEdRaisedSection } from "./referral-ed-raised-section";
import {
  focusIsLost,
  rememberOpener,
  returnFocusToOpener,
  useIsPhone,
  useSheetRestore,
  type FocusOpener,
} from "@/components/wf";
import { focusAfterDecision, focusQueueFallback, nextQueuedId } from "./referral-focus-fallback";
import mph from "./referral-match-phone.module.css";
import { WardPrototypeFooter } from "@/components/ward-management/shell/ward-prototype-footer";
import { ListExportButton } from "@/components/ward-management/ward-list-export-button";
import { movementHref, patientHref } from "@/components/ward-management/shell/ward-facade";
import { recordIdFromParam } from "@/components/ward-management/shell/ward-record-address";
import { useRouteRole } from "@/components/ward-management/ward-role-gate";
import { useServiceScope } from "@/components/ward-management/shell/ward-service-store";
import { WardServiceScopeBar } from "@/components/ward-management/shell/ward-service-scope-bar";
import { movementBelongsToService, referralBelongsToService } from "@/components/ward-management/ward-service-scope";
import { useClockZoneLabel } from "@/components/ward-management/use-clock-zone-label";

/** Item 79: at or under this many rows the highlight chip row stays hidden (a pressed chip always shows). */
const SHORT_LIST_ROWS = 8;

/** The tier due times' status, read from the clinical values file so it changes when they are signed. */
const DUE_TIMES_NOTE = allClinicalValuesSigned([
  "tierOneOverdue",
  "tierTwoOverdue",
  "tierThreeOverdue",
  "anyTierOverdue",
])
  ? "Due times are prototype defaults, signed for the prototype."
  : "Due times are prototype defaults, pending clinical sign-off.";

/**
 * Task 5 (Phase 7, "The front door", spec D9/D10): the coordinator's referral board — the screen
 * the whole phase exists to produce. Queued referrals first, longest wait first, with urgency only
 * breaking a tie (`referralQueueOrder`, `ward-referrals.ts`, Decision D-32); recently decided
 * referrals below that, most recent decision first (`recentlyDecidedReferrals`). The referral
 * clock is rendered prominently on every queued row, and each row keeps its urgency tier visible
 * so the clinician can weigh it without the queue silently reordering anybody.
 *
 * ⚠️ **THAT CLOCK IS `referralWaitLine`, NEVER `referralWaitLabel`** (`./referral-wait.ts`, which
 * carries the reasoning). The label form counts from `raisedAt` to `now` and never stops, so it
 * goes on printing a wait for somebody who was triaged into a department hours ago. `P9-D7` stops
 * the referral clock at triage, and a stopped span is worded as one rather than as a live wait.
 *
 * Selecting a queued referral opens the match view (`ReferralMatchView`) below the board, keyed
 * on the referral's own id so switching selection always starts that view's local state fresh.
 * A decided referral is informational only here — its own match decision already happened, so
 * this board renders no selection control for it.
 *
 * LIVE, like `EscalationBoardPage`, `DischargeBoard` and — since owner decision OD-4 — the shift
 * handover as well: reads `useWardFlow()` fresh on every render, so an
 * ACCEPT_REFERRAL/DECLINE_REFERRAL dispatched from the match view immediately moves that referral
 * from "queued" to "recently decided" here. Every screen in this feature now reads live; there is
 * no frozen one left to contrast against, `HandoverPage` having been the last (`123b0c139`, which
 * recomputes it every render and renames `frozenAt` to `takenAt`).
 *
 * That sentence previously named `HandoverPage`'s frozen snapshot as the counter-example, and had
 * been false since the day that page changed — which is the failure mode worth naming here rather
 * than just correcting. A comment that points at a SIBLING as an example decays when the sibling
 * moves, so nothing in this file can ever fail to catch it, and a reader is not merely misinformed:
 * they are shown a pattern to copy that looks safe because it cites a real precedent. State the
 * property this file has; cite a neighbour only with the commit that fixes what it is being cited for.
 */
type InspectorTab = "place" | "patient" | "timeline";
type BoardSheet = "summary" | "keys" | null;

/**
 * Option A (Josh, 9 October 2026): the statewide referral queue as a dense table with a decision
 * panel beside it. The hero carries the page's own tools: highlight pills, the waiting runway,
 * beds ready statewide, Next overdue and the bed meeting list. Filters highlight and never hide a
 * referral; the queue stays longest wait first with the tier only breaking ties (D-32).
 * Redesign (Josh, 31 October 2026): queue rows wrap, the ward offers are a table, the written
 * history folds behind one button and the decision buttons sit in a bar at the panel's foot.
 */
export function ReferralBoard({
  readOnly: readOnlyProp,
  historyOpenOnLoad = false,
  heading = "Referrals",
}: {
  /**
   * Kept for the routes that pass it. Drawer review (6 Nov 2026): the detail is a modal drawer now,
   * so nothing opens until a referral is chosen or linked (`?referral=`).
   */
  defaultSelectFirst?: boolean;
  heading?: string;
  /** Viewing, filters and the detail only: no decision, placement, owner or call control. */
  readOnly?: boolean;
  /** Opens on History rather than the queue (the redesign preview draws it this way). */
  historyOpenOnLoad?: boolean;
} = {}) {
  // H7 (D-210 (Josh, 14 Nov 2026)): the shared Ready for the selected referral's fit count.
  const readyLookup = useSharedReadyLookup();
  const zone = useClockZoneLabel();
  const [historyOpen, setHistoryOpen] = useState(historyOpenOnLoad);
  // D-80: the site bed manager reads its site's referral lines and answers none of them.
  const routeRole = useRouteRole();
  const readOnly = readOnlyProp ?? routeRole === "bed_manager";
  // Desk views (Josh, 31 Oct 2026): one board, with each desk's differences as branches on its role.
  const access = useEffectiveWardAccess();
  const wardDesk = access.role === "ward";
  const edDesk = access.role === "ed";
  const communityDesk = access.role === "community";
  const siteManager = routeRole === "bed_manager";
  // Community desk (Josh, 31 Oct 2026): the team's own referrals. Its branches are marked
  // "Community desk"; the board's permissions for this desk are unchanged.
  const community = useCommunityDesk();
  const {
    referrals,
    units,
    dispatch,
    rejections,
    movements = [],
    patients = [],
    admissions = [],
    bedReleases = [],
    dayZero,
    configuration,
  } = useWardFlowSelect(
    "configuration",
    "referrals",
    "units",
    "dispatch",
    "rejections",
    "movements",
    "patients",
    "admissions",
    "bedReleases",
    "dayZero",
  );
  // ROLE BRANCH (ward): this ward's name, and its own units for beds ready. Every unit on other desks.
  const { ownWardName, bedUnits } = useWardDeskPlace(units);
  const now = useWardFlowClock();
  // ED desk view (Josh, 31 Oct 2026): leads with what this ED raised; the queue is its ED reviews.
  const edDeskView = useEdDeskReferrals(movements, now);
  const sender = useSenderPresentation();
  const presentationLists = referralPresentationLists(referrals, sender.referralFor);
  // R-BEDS-13: on the coordinator's desk a referral every asked ward declined stays in the queue,
  // in wait order, until it is placed, closed or handed back; History no longer lists it.
  const keepDeclined = routeRole === "coordinator";
  const declinedStay = keepDeclined
    ? presentationLists.decided.filter((referral) => referralAllWardsDeclined(referral))
    : [];
  const declinedStayIds = new Set(declinedStay.map((referral) => referral.id));
  const allQueued = declinedStay.length
    ? [...presentationLists.queued, ...declinedStay].sort((a, b) => a.raisedAt - b.raisedAt || byRecordOrder(a, b))
    : presentationLists.queued;
  // D-674: the lists follow the chosen service, and the bar above them says how many that hides. A
  // linked or open referral outside the service still opens (`referrals`, `allQueued`).
  const chosenService = useServiceScope();
  const service = wardDesk || edDesk || communityDesk || siteManager ? null : chosenService;
  const inService = (referral: Referral) => service === null || referralBelongsToService(referral, service, units);
  const queued = service === null ? allQueued : allQueued.filter(inService);
  const listedMovements =
    service === null ? movements : movements.filter((movement) => movementBelongsToService(movement, service, units));
  const decidedAtFor = (referral: Referral) => presentationDecidedAt(referral, sender.referralFor(referral));
  // `undefined` = nobody has chosen yet; `null` = the coordinator closed the detail. Only the first
  // falls back to the page's default, and only where the detail sits beside the queue. Below 64rem
  // the detail is a full-screen slide-over, and opening it unasked covered the whole board (queue,
  // "New referral" and rail) before anyone had chosen anything (f997ac75a1 + 81553692fb).
  const [chosenReferralId, setSelectedReferralId] = useState<string | null | undefined>(undefined);
  // A1-17: the shared phone query, so the server's phone guess draws the phone layout first.
  const phoneLayout = useIsPhone();
  const [phoneSheet, setPhoneSheet] = useState<"axis" | "beds" | null>(null);
  // A2-5: `?referral=<id>` (the ED row's "Referred to" link) opens that referral until someone chooses.
  const locationSearch = useLocationSearch();
  const linkedReferralId = recordIdFromParam(new URLSearchParams(locationSearch).get("referral"));
  const [selectionTarget, setSelectionTarget] = useState(linkedReferralId);
  if (selectionTarget !== linkedReferralId) {
    setSelectionTarget(linkedReferralId);
    setSelectedReferralId(undefined);
  }
  const linkedReferralUnavailable = linkedReferralId !== null && !referrals.some((r) => r.id === linkedReferralId);
  const selectedReferralId =
    chosenReferralId === undefined
      ? linkedReferralId !== null
        ? linkedReferralUnavailable
          ? undefined
          : linkedReferralId
        : undefined
      : (chosenReferralId ?? undefined);
  const [chosenView, setView] = useState<"queue" | "history">();
  const [chosenHighlight, setHighlight] = useState<HighlightKey | null>(null);
  // A collection count cannot classify rows whose recipient details are withheld. Ignore an
  // earlier recipient filter as well, so switching desks never filters those rows out.
  const recipientFiltersAvailable =
    presentationLists.unavailable.length === 0 &&
    queued.every((referral) => sender.referralFor(referral) === undefined);
  const highlight =
    chosenHighlight !== null && !recipientFiltersAvailable && !["overdue", "tier1"].includes(chosenHighlight)
      ? null
      : chosenHighlight;
  // The board's decisions are dispatched as the coordinator (CO-D2), so Undo is too.
  const watchDecision = useReferralDecisionUndo("coordinator");
  const [chosenTab, setInspectorTab] = useState<InspectorTab>("place");
  // A read-only board has no Place tab, so it opens on the patient.
  const inspectorTab: InspectorTab = readOnly && chosenTab === "place" ? "patient" : chosenTab;
  /* v10 phone: the sheet has no tabs; the timeline and the patient details open in place. */
  const isPhone = useIsPhone();
  const [phoneTimelineOpen, setPhoneTimelineOpen] = useState(false);
  const [phonePatientOpen, setPhonePatientOpen] = useState(false);
  const [sheet, setSheet] = useState<BoardSheet>(null);
  // Held whole, not looked up: the referral leaves the awaiting list once its journey starts,
  // before the bed is pulled, and the sheet must stay open for that second step.
  const [pulling, setPulling] = useState<AcceptedAwaitingPull>();
  const triggerRef = useRef<FocusOpener | null>(null);
  const detailRef = useRef<HTMLDivElement | null>(null);
  // Drawer review (6 Nov 2026): the drawer foot, where the decision's Accept and Decline render.
  const [footSlot, setFootSlot] = useState<HTMLDivElement | null>(null);

  // Audit 24-1 B-03: the queued referral on screen, by id and name, so one decided at another desk
  // closes with a notice naming them rather than handing the panel to the next person in the queue.
  const [watchedReferral, setWatchedReferral] = useState<{ id: string; name: string; since: number }>();
  const [decidedHereId, setDecidedHereId] = useState<string>();
  const [leftNotice, setLeftNotice] = useState<string>();

  // STRESS-2: a double tap on "Accept at ..." lands its second tap on the queue row that slides
  // under the closing panel; a pick this soon after a decision is the same double tap, so ignore it.
  const lastDecisionAtRef = useRef(Number.NEGATIVE_INFINITY);
  const handleSelect = useCallback((referralId: string) => {
    // Usability review, 24 Oct 2026: Safari leaves focus on <body> after a tap, so take the shared
    // opener (the last pressed control stands in) rather than the active element alone.
    triggerRef.current = rememberOpener(overlayOpener());
    setLeftNotice(undefined);
    setSelectedReferralId(referralId);
    setInspectorTab("place");
  }, []);
  // Pointer picks (queue rows and the footer Next referral) are held back; keyboard and next-overdue steps still select.
  const handleRowPick = useCallback(
    (referralId: string) => {
      if (Date.now() - lastDecisionAtRef.current < ACCEPT_SECOND_TAP_GUARD_MS) return;
      handleSelect(referralId);
    },
    [handleSelect],
  );
  const closeDetail = useCallback(() => {
    // `null`, not `undefined`: a closed detail stays closed rather than falling back to the default.
    setSelectedReferralId(null);
    // A3 (2 Nov 2026): a phone list is inert while the detail is open, so its row is found again next frame.
    const opener = triggerRef.current;
    if (returnFocusToOpener(opener)) return;
    window.requestAnimationFrame(() => {
      // BA-3: a detail the page opened by itself has no opener, so the queue takes focus instead.
      if (focusIsLost(detailRef.current) && !returnFocusToOpener(opener)) focusQueueFallback();
    });
  }, []);
  // Item 192: a refresh keeps the open referral's drawer. Which referral is kept in this tab's session
  // storage only, never in the address (no record number in a URL).
  useSheetRestore("referral-detail", selectedReferralId ?? null, handleSelect);
  const clearHighlights = useCallback(() => {
    setHighlight(null);
  }, []);

  // One state object, so the resolver's identity-keyed index is built once per render, not per row.
  const resolverState = useMemo(() => ({ patients, referrals, movements }), [patients, referrals, movements]);
  const nameOf = useCallback(
    (referral: Referral) => resolveSubjectPatient(referral, resolverState).formalName,
    [resolverState],
  );

  const anyHighlight = highlight !== null;
  const isHighlighted = (referral: Referral) => highlight !== null && highlightTest(highlight, referral, now);
  const runwayProps = {
    queued,
    now,
    selectedId: selectedReferralId,
    isHighlighted: (referral: Referral) => anyHighlight && isHighlighted(referral),
    nameOf,
    umrnOf: (referral: Referral) => resolveSubjectPatient(referral, resolverState).umrn,
  };
  const highlightedCount = anyHighlight ? queued.filter(isHighlighted).length : 0;
  /*
   * Audit round 2 (A2-14): on the phone a chip FILTERS. Dimming greyed the overdue row's act-now
   * marker and left the match below the fold. Desktop keeps highlight-and-dim (Josh, 13 Oct 2026),
   * but an overdue (act-now) row is never dimmed on either.
   * Clinical hazard H-11 (5 Dec 2026): the phone filter no longer drops an overdue row either. It stays
   * listed, with its own overdue marker, so a person who has waited longest is never filtered out.
   */
  const phoneFiltered = phoneLayout && anyHighlight;
  const listedQueued = phoneFiltered
    ? queued.filter((referral) => isHighlighted(referral) || isOverdue(referral, now))
    : queued;

  // Export (feature 44): the whole queue (highlights only dim on a desktop), never names; the
  // builder loads on the click.
  const exportQueue = async () =>
    (await import("./referral-export")).downloadReferralQueue(
      queued,
      {
        sinceReferralOf: (referral) => referralWaitLine(referral, now),
        umrnOf: (referral) => resolveSubjectPatient(referral, resolverState).umrn,
        // An ASCII separator, so a spreadsheet opened without UTF-8 shows the label cleanly.
        tierOf: (referral) => urgencyTierLabel(referral.urgency).replace(" · ", " - "),
        priorityOf: (referral) => referralPriorityLabel(getReferralPriority(referral, now)),
        fromOf: (referral) =>
          siteByCode(referral.originSiteCode)?.name ?? referral.originSiteCode ?? ORIGIN_NOT_RECORDED,
        needsOf: needWords,
        at: (instant) => formatSheetMoment(instant, dayZero),
      },
      {
        asAt: formatSheetMoment(now, dayZero, { includeYearAndZone: true, zone }),
        scope: `Referral queue; every referral in this desk's queue${service === null ? "" : ` in ${service}`}, regardless of highlights`,
      },
    );

  const historyLists =
    service === null ? presentationLists : referralPresentationLists(referrals.filter(inService), sender.referralFor);
  const decided = historyLists.recentlyDecided.filter((referral) => !declinedStayIds.has(referral.id));
  // The DENOMINATOR, uncapped. `decided` above is already truncated to the display limit, so its
  // length names how many rows are shown and cannot name how many have been decided.
  const allDecided = historyLists.decided.filter((referral) => !declinedStayIds.has(referral.id));
  const decidedTotal = allDecided.length;
  // Community desk: an empty queue opens on History, the team's decided referrals.
  const view = chosenView ?? (communityDesk && queued.length === 0 && decidedTotal > 0 ? "history" : "queue");
  const [historyOpened, setHistoryOpened] = useState(view === "history");
  // Keep History mounted once opened so its list and filters survive a return to Queue.
  if (view === "history" && !historyOpened) setHistoryOpened(true);
  const selectedInQueue = selectedReferralId
    ? allQueued.find((referral) => referral.id === selectedReferralId)
    : undefined;
  if (watchedReferral && !allQueued.some((referral) => referral.id === watchedReferral.id)) {
    // Decided here, the detail stays on them (CS-15); decided elsewhere, nobody is selected. A
    // default selection (nobody chose yet) would otherwise slide to the new first in queue.
    const stillShown = chosenReferralId === undefined || watchedReferral.id === selectedReferralId;
    if (
      stillShown &&
      watchedReferral.id !== decidedHereId &&
      !presentationLists.unavailable.some((referral) => referral.id === watchedReferral.id)
    ) {
      setSelectedReferralId(null);
      // R-BEDS-15: this desk's own decline reads as its own; another desk's names that desk.
      const left = referrals.find((referral) => referral.id === watchedReferral.id);
      // Only a decision made after it was chosen, so an earlier decline is never named as the reason it left.
      const arm = left?.destinations.findLast(
        (addressing) => addressing.decidedAt !== undefined && addressing.decidedAt > watchedReferral.since,
      );
      const clock = arm?.decidedAt !== undefined ? formatInstantWithDay(arm.decidedAt, now) : undefined;
      const armUnit = units.find(
        (unit) =>
          unit.id ===
          (arm?.acceptedUnitId ?? (arm?.destination.kind === "psychiatric_ward" ? arm.destination.unitId : undefined)),
      );
      const own = arm?.state === "declined" && arm.decidedBy === WARD_FLOW_ROLE_LABELS[routeRole];
      // 16 Nov walk: a referrer withdrawal says so, not "decided elsewhere". The referrer is outside
      // this system and never named (`withdrawalRecordedBy` is the desk that wrote it down).
      const withdrawnAt = left?.destinations.find(
        (addressing) => addressing.withdrawnAt !== undefined && addressing.withdrawnAt > watchedReferral.since,
      )?.withdrawnAt;
      setLeftNotice(
        withdrawnAt !== undefined
          ? `${watchedReferral.name}: referral withdrawn by the referrer at ${formatInstantWithDay(withdrawnAt, now)}. Choose the next referral from the queue.`
          : own && clock
            ? `${watchedReferral.name}: you declined this at ${clock}. Choose the next referral from the queue.`
            : armUnit && clock
              ? `${watchedReferral.name}: decided by ${armUnit.name} at ${clock}. Choose the next referral from the queue.`
              : `${watchedReferral.name} was decided elsewhere. Choose the next referral from the queue.`,
      );
    }
    setWatchedReferral(undefined);
  } else if (selectedInQueue) {
    if (watchedReferral?.id !== selectedInQueue.id)
      setWatchedReferral({
        id: selectedInQueue.id,
        name: nameOf(selectedInQueue),
        since: Math.max(
          -Infinity,
          ...selectedInQueue.destinations.map((addressing) => addressing.decidedAt ?? -Infinity),
        ),
      });
  } else if (watchedReferral) {
    setWatchedReferral(undefined);
  }
  // Any later choice (row, keyboard, link) replaces the notice.
  if (leftNotice && selectedReferralId) setLeftNotice(undefined);
  const selectedReferral = selectedReferralId
    ? referrals.find((referral) => referral.id === selectedReferralId)
    : undefined;
  // ROLE BRANCH (ward): with nothing queued and nothing open, the decision pane would be an empty panel.
  const wardEmpty = wardDesk && queued.length === 0;
  // A9-30 (F-27): the ward's one "to answer" count, offers straight to the ward included.
  // Items 24 and 41 (30 Nov 2026 rulings, C2): the title leaves out an offer on the ward's own wait
  // list, as the rail and the ward tab do. The empty line still reads every offer row, so it never
  // shows above wait-listed rows.
  const wardAnswerCount = wardDesk
    ? referralDeskCount(
        { kind: "ward", deskUnitIds: access.scope.kind === "ward" ? access.scope.unitIds : undefined },
        queued.length,
        movements,
        referrals,
      )
    : queued.length;
  const wardRowCount = wardDesk
    ? referralDeskCount({ kind: "site" }, queued.length, movements, referrals)
    : queued.length;
  const emptyWardQueue = wardEmpty && selectedReferral === undefined && !leftNotice;
  // D-285 (Josh, 29 Nov 2026): one set per desk for the rail, the tab, the hero and the rows. On the
  // ward and site desks the beds offered straight to a ward are rows in the Queue tab, so they count.
  const deskOffers = useMemo(
    () => (wardDesk || siteManager ? wardOffersOutsideQueue(movements, referrals) : []),
    [wardDesk, siteManager, movements, referrals],
  );
  const deskOverdueOffers = deskOffers.filter((movement) =>
    movementOfferNoReplyWaits(movement, now, configuration, units).some((wait) => wait.pastLimit),
  ).length;
  // WS-03: an accepted referral with no bed pulled, which the coordinator can pull here in one step.
  const awaitingPull = useMemo(
    () => (readOnly ? [] : acceptedReferralsAwaitingPull(referrals, units, movements)),
    [readOnly, referrals, units, movements],
  );
  // ED desk view: no ED review asked of this desk, so the highlights, runway and empty pane go.
  const edQueueEmpty = edDesk && queued.length === 0;
  const edDetailHidden = edQueueEmpty && selectedReferral === undefined;
  const selectedToPull = awaitingPull.find((entry) => entry.referral.id === selectedReferral?.id);
  const selectedPatientInfo = resolveSubjectPatient(selectedReferral, resolverState);
  const selectedReadyUnits =
    selectedReferral && sender.referralFor(selectedReferral) === undefined
      ? readyUnitCount(selectedReferral, units, now, readyLookup)
      : undefined;
  const readmissionIndex = useMemo(
    () => createReadmissionIndex({ admissions, patients, referrals, movements, units }),
    [admissions, patients, referrals, movements, units],
  );
  // The flag hides itself off the coordinator's routes; asked here too so the alerts group is not
  // drawn around a flag that renders nothing.
  const readmissionVisible = useReadmissionFlagVisible();
  const selectedReadmission =
    selectedReferral && readmissionVisible ? referralReadmissionFlag(selectedReferral, readmissionIndex) : null;

  const overdueQueued = queued.filter((referral) => isOverdue(referral, now));
  const oldestQueued =
    queued.length > 0
      ? queued.reduce((oldest, r) => (r.raisedAt < oldest.raisedAt ? r : oldest), queued[0])
      : undefined;
  const oldestClocks = oldestQueued ? referralClocks(oldestQueued, now) : undefined;
  const { decidedToday, decisionMinutes, medianDecision, decisionsByHour } = decisionStats(
    allDecided,
    decidedAtFor,
    now,
  );
  const bedsSummary = useMemo(
    // D-115: a bed named for an accepted referral is not offered as ready.
    () => bedsReadySummary(bedUnits, admissions, bedReleases, now, [...movements, ...referrals]),
    [bedUnits, admissions, bedReleases, now, movements, referrals],
  );
  const selectedPriority = selectedReferral ? getReferralPriority(selectedReferral, now) : undefined;
  // Audit 1 (CS-15, Josh 20 Oct): the toast names the person decided on, and the detail stays on
  // them. A default "first in queue" detail used to slide to the next person, Accept showing, as
  // soon as the decided one left the queue; the next is opened only when the coordinator picks it.
  const decide = (referral: Referral) => (title: string, completion: ReturnType<WardCommandDispatch>) => {
    lastDecisionAtRef.current = Date.now();
    setSelectedReferralId(referral.id);
    setDecidedHereId(referral.id);
    watchDecision(referral.id, `${title} · ${nameOf(referral)}`, completion);
    // BA-1: the pressed Accept or Decline is gone, so focus moves to the next referral or the outcome.
    focusAfterDecision(
      nextQueuedId(
        queued.map((queuedReferral) => queuedReferral.id),
        referral.id,
      ),
    );
  };

  function selectAt(step: 1 | -1) {
    if (queued.length === 0) return;
    const index = queued.findIndex((referral) => referral.id === selectedReferralId);
    const next = index === -1 ? (step === 1 ? 0 : queued.length - 1) : (index + step + queued.length) % queued.length;
    handleSelect(queued[next]!.id);
  }

  // D-674: nobody is lost silently. What the chosen service hides from the queue, History and the
  // ward offers, naming how many are overdue.
  function hiddenReferralsNote(): string | undefined {
    const hidden = allQueued.filter((referral) => !inService(referral));
    const overdue = hidden.filter((referral) => isOverdue(referral, now)).length;
    const offers =
      wardOffersOutsideQueue(movements, referrals).length - wardOffersOutsideQueue(listedMovements, referrals).length;
    const past =
      presentationLists.decided.filter((referral) => !declinedStayIds.has(referral.id)).length - decidedTotal;
    const parts = [
      hidden.length > 0 ? `${hidden.length} to decide${overdue > 0 ? ` (${overdue} overdue)` : ""}` : undefined,
      offers > 0 ? `${offers} ward ${offers === 1 ? "offer" : "offers"}` : undefined,
      past > 0 ? `${past} in History` : undefined,
    ].filter(Boolean);
    return parts.length > 0 ? `Hidden outside ${service}: ${parts.join(", ")}.` : undefined;
  }

  // The referral Next overdue opens: the next overdue after the chosen one, else the first.
  const hiddenByService = service === null ? undefined : hiddenReferralsNote();
  const nextOverdueReferral = (() => {
    if (overdueQueued.length === 0) return undefined;
    const index = queued.findIndex((referral) => referral.id === selectedReferralId);
    return queued.slice(index + 1).find((referral) => isOverdue(referral, now)) ?? overdueQueued[0]!;
  })();

  function selectNextOverdue() {
    if (nextOverdueReferral === undefined) return;
    setView("queue");
    handleSelect(nextOverdueReferral.id);
  }

  // H-0369: the drawer's body returns to its top only when another referral is chosen; opening or
  // closing a sheet must not move it. The drawer (kit Sheet) moves focus in and back itself.
  useEffect(() => {
    if (!selectedReferralId) return;
    const scroll = detailRef.current?.closest<HTMLElement>("[data-drawer-scroll]");
    if (scroll) scroll.scrollTop = 0;
  }, [selectedReferralId]);

  const onShortcutKey = useEffectEvent((e: KeyboardEvent) => {
    if (
      e.defaultPrevented ||
      e.metaKey ||
      e.ctrlKey ||
      e.altKey ||
      sheet !== null ||
      otherOverlayOpen() ||
      isTyping(e.target)
    ) {
      return;
    }
    if (!areCharacterShortcutsEnabled()) return;
    const key = e.key.toLowerCase();
    if (key === "j" || key === "k") {
      e.preventDefault();
      setView("queue");
      selectAt(key === "j" ? 1 : -1);
    } else if (selectedReferralId && (key === "1" || key === "2" || key === "3")) {
      e.preventDefault();
      setInspectorTab(key === "1" ? "place" : key === "2" ? "patient" : "timeline");
    } else if (key === "o") {
      e.preventDefault();
      selectNextOverdue();
    } else if (selectedReferralId && !e.shiftKey && (key === "a" || key === "d")) {
      // WS-18: A and D use the decision's own on-screen controls, so every gate stays: a read-only
      // desk draws none and nothing happens; Accept waits for a ward; Decline asks for a reason.
      const control = document
        .querySelector(`[data-testid="${REFERRAL_DRAWER_TEST_ID}"]`)
        ?.querySelector<HTMLButtonElement | HTMLSelectElement>(
          key === "a" ? REFERRAL_ACCEPT_CONTROL : REFERRAL_DECLINE_CONTROL,
        );
      if (!control || control.disabled || control.getAttribute("aria-disabled") === "true") return;
      e.preventDefault();
      if (control instanceof HTMLSelectElement) control.focus();
      else control.click();
    } else if (key === "s" && selectedReferralId) {
      e.preventDefault();
      setSheet("summary");
    } else if (e.key === "?") {
      e.preventDefault();
      setSheet("keys");
    }
  });

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => onShortcutKey(e);
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Round 5 (Josh, 31 Oct 2026): an accepted referral's next step (Open movement or Pull the bed)
  // sits with the other actions at the bottom of the panel, not under the name.
  const followUpAction = (selectedReferral: Referral): ReactNode => {
    const accepted = acceptedAddressing(selectedReferral);
    const linkedMovement = movements.find((m) => m.referralId === selectedReferral.id && !m.closure);
    const targetWardUnitId =
      accepted?.acceptedUnitId ?? linkedMovement?.acceptedUnitId ?? acceptedWardOf(selectedReferral, units)?.unitId;
    const targetWard = targetWardUnitId ? units.find((u) => u.id === targetWardUnitId) : undefined;
    if (!targetWardUnitId) return null;
    if (readOnly && !linkedMovement) return null;
    // S-9 (audit 13 Oct 2026): an accepted referral was a dead end. It links on to its movement when one is open,
    // otherwise names the next step, holding the bed on the accepting ward, and links the patient record.
    return (
      <>
        {linkedMovement ? (
          <Link
            href={movementHref(linkedMovement.id)}
            className={buttonClass({ variant: "pri", size: "md" })}
            data-testid="ward-referral-open-movement"
          >
            Open movement
          </Link>
        ) : readOnly ? null : selectedToPull?.startsJourney &&
          !("refusal" in acceptedPullDesk(routeRole, access, selectedToPull.unitId)) ? (
          // WS-03: the bed is pulled here in one step, with the recorded details. D-191 build
          // answers: by the coordinator or the ward desk of the ward that accepted.
          <Button
            size="md"
            variant="pri"
            onClick={() => setPulling(selectedToPull)}
            data-testid="ward-referral-pull-bed"
            data-placement-action
          >
            Pull the bed
          </Button>
        ) : (
          <Link
            href={`/bedchart/ward/${targetWardUnitId}?tab=board`}
            className={buttonClass({ variant: "pri", size: "md" })}
            title={`Open ${targetWard?.name ?? "ward"} bed board`}
            data-testid="ward-referral-hold-bed"
            data-placement-action
          >
            Pull the bed
          </Link>
        )}
        {/* Item 27 (10 Nov 2026): the acceptance as plain recorded facts, for the notes. */}
        {accepted?.destination.kind === "psychiatric_ward" ? (
          <CopyNotesButton
            testId="ward-referral-copy-acceptance-notes"
            text={() =>
              referralAcceptanceNotesText(selectedReferral, { patientName: nameOf(selectedReferral), units, now }) ?? ""
            }
          />
        ) : null}
      </>
    );
  };

  const selectedUmrn = selectedPatientInfo.umrn;
  const umrnCopyable = /^UM\d{6}$/.test(selectedUmrn);

  /* The wait clock and the facts grid lead the drawer's scrolling body at every width (drawer review,
   6 Nov 2026), so the head stays light and the decision list gets the height. */
  const renderDetailFacts = (r: Referral) => (
    <>
      {referralPresentation(r, sender.referralFor(r)).kind !== "unavailable" &&
      outcomeLabel(r, sender.referralFor(r)) === "Queued" ? (
        <LiveDecisionClock referral={r} now={now} />
      ) : null}

      <dl className={cx(a.strip, panel.facts)}>
        <div>
          <dt>From</dt>
          <dd>{siteByCode(r.originSiteCode)?.name ?? r.originSiteCode ?? ORIGIN_NOT_RECORDED}</dd>
          <dd className={a.stripSub}>{REFERRAL_SOURCE_WORDS[r.source]}</dd>
        </div>
        {/* U3: once every request is answered there is nothing being asked for, so the cell goes. */}
        {sender.referralFor(r) === undefined && openArms(r).length > 0 ? (
          <div>
            <dt>Asking for</dt>
            <dd>{askingForShort(r)}</dd>
            {/* Audit three #8: the request is said once. "No bed needs" went (the ED review card says
                it); recorded needs stay, in the Needs column's word "Locked" (F-24), not "Secure". */}
            {needWords(r).length > 0 ? <dd className={a.stripSub}>{needWords(r).join(", ")}</dd> : null}
          </div>
        ) : null}
        {(() => {
          // Round 4: the one place the legal status shows in the panel, amber when it is missing.
          const legal = r.intake?.legalStatus?.trim();
          const missing = !legal || /^not recorded$/i.test(legal);
          return (
            <div data-testid="ward-referral-detail-legal-status" className={missing ? panel.legalMissing : undefined}>
              <dt>Legal status</dt>
              <dd>
                {missing ? <TriangleAlert size={13} aria-hidden="true" /> : null}
                {missing ? "Not recorded" : legal}
              </dd>
            </div>
          );
        })()}
        {/* v10 phone: the facts read as a two by two grid, so the needs get their own cell. */}
        {/* Hidden above the phone by CSS, so screen readers meet it only where it shows. */}
        {/* D15 (friction challenge): "Bed and transport" is drawn only for a referral that asks for a bed;
            another kind (an ED review, a community follow-up) says "Transport" when that is all it needs,
            and draws no cell when it needs nothing. */}
        {(() => {
          const summary = sender.referralFor(r);
          const asksForBed = wardArm(r) !== undefined;
          const words = needWords(r);
          if (summary === undefined && !asksForBed && words.length === 0) return null;
          return (
            <div className={a.stripPhone}>
              <dt>{summary === undefined && !asksForBed ? "Needs" : "Bed and transport"}</dt>
              <dd>
                {summary === null
                  ? "Destination details unavailable"
                  : summary !== undefined
                    ? "Destination details are restricted"
                    : words.join(", ") || "No bed or transport needs recorded"}
              </dd>
            </div>
          );
        })()}
      </dl>
    </>
  );

  // ROLE BRANCH (bed_manager, D-80): the board holds only the lines to the site's own wards, so it is
  // headed with the site and stays read only. With nothing queued, the highlights, the waiting band
  // and the sort notes have nothing to act on, so they are left out until a referral waits.
  const siteScope = siteManager && access.scope.kind === "site" ? access.scope : undefined;
  const siteName = siteScope ? (siteByCode(siteScope.siteCode)?.name ?? siteScope.siteCode) : undefined;
  const siteEmpty = siteManager && queued.length === 0;

  // Page tops (Josh, 9 Nov 2026): the coordinator's top is the shared page top (`referral-board-top`).
  // D-285 (Josh, 29 Nov 2026): the ward, ED, community and site desks take the same structure
  // (`ReferralDeskTop`), worded and counted for the desk; their scope and actions are unchanged.
  const coordinatorTop = !community && !wardDesk && !edDesk && !siteManager;
  const edHero = edDeskView.phoneHero(queued.length);
  // One set per desk: the rail's count, the Queue tab, the title and the rows under the tab.
  const deskCount = edDesk
    ? referralDeskCount(
        { kind: "ed", edId: access.scope.kind === "ed" ? access.scope.edId : undefined },
        queued.length,
        movements,
        referrals,
      )
    : queued.length + deskOffers.length;
  const deskOldestMinutes = Math.max(
    oldestClocks ? oldestClocks.sinceReferral : -1,
    deskOffers[0] ? now - queueWaitStartedAt(deskOffers[0]) : -1,
  );
  const deskOldest = edDesk
    ? edDeskView.oldestWait
    : deskOldestMinutes >= 0
      ? durMinutes(deskOldestMinutes)
      : undefined;
  const deskOverdue = overdueQueued.length + deskOverdueOffers;
  // Highlights dim queue rows; the ward and community desks keep none (Josh, 31 Oct 2026).
  const deskHighlights = (edDesk && !edQueueEmpty) || (siteManager && !siteEmpty);
  const deskTitle = edDesk
    ? edDeskView.heroTitle(queued.length)
    : community
      ? communityQueueTitle(queued.length, community.teamLabel, community.teamToAnswer)
      : wardDesk
        ? (wardDeskTitle(ownWardName, wardAnswerCount) ?? `${wardAnswerCount} to decide`)
        : siteDeskTitle(deskCount, siteName);
  const oldestLine =
    phoneLayout && deskOldest !== undefined ? (
      <>
        {/* Item 9 (D-330): the same words as the wider hero, so "longest" means one thing. */}
        Longest referral wait <b>{deskOldest}</b>
      </>
    ) : null;
  // ROLE BRANCH (bed_manager): read only is said under the title, unless the note under an empty
  // queue says it already (each fact once).
  const readOnlyMeta = siteManager && queued.length > 0;
  const deskTitleMeta =
    readOnlyMeta || oldestLine ? (
      <span className={cx(a.heroMeta, panel.heroMeta)}>
        {readOnlyMeta ? "Read only" : null}
        {readOnlyMeta && oldestLine ? " · " : null}
        {oldestLine}
      </span>
    ) : undefined;
  const overdueFigure = {
    id: "overdue",
    value: deskOverdue,
    label: "Decision overdue",
    tone: deskOverdue > 0 ? ("danger" as const) : undefined,
    onClick:
      deskHighlights && (overdueQueued.length > 0 || highlight === "overdue")
        ? () => setHighlight((current) => (current === "overdue" ? null : "overdue"))
        : undefined,
    pressed: deskHighlights ? highlight === "overdue" : undefined,
    testId: "ward-referral-figure-overdue",
  };
  const longestFigure =
    !phoneLayout && deskOldest !== undefined
      ? [
          {
            id: "oldest",
            value: deskOldest,
            label: edDesk ? "Longest in ED" : "Longest referral wait",
            testId: "ward-referral-figure-oldest",
          },
        ]
      : [];
  const deskFigures: HeroFigureItem[] = edHero
    ? [
        { id: "no-ward", value: edHero.noWardYet, label: "Finding a ward", testId: "ward-referral-phone-ed-no-ward" },
        { id: "accepted", value: edHero.accepted, label: "Accepted", testId: "ward-referral-figure-accepted" },
        {
          id: "asked",
          value: queued.length,
          label: queued.length === 1 ? "ED review asked of you" : "ED reviews asked of you",
          testId: "ward-referral-figure-asked",
        },
        ...longestFigure,
      ]
    : deskCount > 0
      ? [overdueFigure, ...longestFigure]
      : [];
  const nextOverdueAct = nextOverdueReferral ? (
    <HeroAct
      tone="danger"
      testId="ward-referral-next"
      title={
        phoneLayout
          ? `Overdue by ${waitWords(nextOverdueReferral, now).due.replace(/ overdue$/u, "")}`
          : `Overdue by ${waitWords(nextOverdueReferral, now).due.replace(/ overdue$/u, "")} · ${nameOf(nextOverdueReferral)}`
      }
      action={{ label: "Open next", onClick: selectNextOverdue, testId: "ward-referral-next-overdue" }}
    />
  ) : undefined;
  // The one act card, only when something needs doing. ROLE BRANCH (ward): none, as before.
  const deskAct = wardDesk
    ? undefined
    : community
      ? // Item 42 (30 Nov 2026 rulings): with the queue empty the title already says "N to answer on
        // the team page", so the act line that repeated it is dropped; the Team Waiting list chip opens it.
        community.teamToAnswer > 0 && queued.length > 0
        ? communityTeamAct(community)
        : undefined
      : edDesk && edQueueEmpty
        ? undefined
        : nextOverdueAct;
  const highlightChip = (key: HighlightKey): HeroChipItem => ({
    id: key,
    label: key === "refused" ? "Declined once" : HIGHLIGHT_LABELS.find(([k]) => k === key)![1],
    count: queued.filter((r) => highlightTest(key, r, now)).length,
    countTone: "quiet",
    pressed: highlight === key,
    onClick: () => setHighlight((current) => (current === key ? null : key)),
    testId: `ward-referral-highlight-${key}`,
  });
  // ROLE BRANCH (bed_manager): only Tier 1 beside the bed meeting; the type chips sort lines it never holds.
  const deskChipKeys: HighlightKey[] = !deskHighlights
    ? []
    : siteManager || !recipientFiltersAvailable
      ? ["tier1"]
      : ["tier1", "ward", "ed", "both", "community", "refused"];
  const deskChips: HeroChipItem[] = [
    ...(community ? [communityTeamChip(community)] : []),
    ...deskChipKeys.map(highlightChip).filter((chip) => (chip.count ?? 0) > 0 || chip.pressed),
  ];
  const deskRunway =
    queued.length > 0 && deskHighlights ? (
      <ReferralRunwayBand
        isPhone={phoneLayout}
        axisOpen={phoneSheet === "axis"}
        onAxis={() => setPhoneSheet("axis")}
        runway={
          <WaitRunway
            {...runwayProps}
            onSelect={(id) => {
              setView("queue");
              handleSelect(id);
            }}
          />
        }
      />
    ) : null;
  // ROLE BRANCH (bed_manager): no Beds ready (the coordinator's placing figure); its beds are on Capacity.
  const deskBand =
    edDesk || deskRunway ? (
      <>
        {deskRunway}
        {edDesk ? <ReferralBedsBand beds={bedsSummary} /> : null}
      </>
    ) : undefined;

  const viewSwitchWith = (className: string) => (
    <Tabs
      label="Referral views"
      idPrefix="ward-referral-view"
      className={className}
      value={view}
      onChange={setView}
      items={[
        // D-285: the desk's tab counts the rows its Queue tab lists, the same set as its title and rail.
        {
          id: "queue",
          label: edDesk ? "Open" : coordinatorTop ? "To decide" : "Queue",
          // Item 79: the count shows in the title and the rail badge, so the tab no longer says it a third time.
        },
        { id: "history", label: "History", count: decidedTotal },
      ]}
    />
  );
  const toolbarNote = (
    <span className={a.toolbarNote}>
      {anyHighlight && view === "queue" ? (
        <>
          {anyHighlight ? (
            <span data-testid="ward-referral-highlight-note">
              <b>
                {phoneFiltered ? listedQueued.length : highlightedCount} of {queued.length}
              </b>{" "}
              {phoneFiltered ? "shown · overdue rows stay" : "highlighted · all rows stay"}
            </span>
          ) : null}
          <Button variant="ghost" size="sm" onClick={clearHighlights}>
            Clear
          </Button>
        </>
      ) : view === "queue" && !siteEmpty && !emptyWardQueue && !edQueueEmpty ? (
        // Redesign (Josh, 30 Oct 2026): History is newest decision first, so the queue's
        // order note shows on the queue only. ROLE BRANCH (ward): none on an empty ward queue.
        <span
          className={a.orderNote}
          data-testid="ward-referral-board-order-note"
          title="Longest wait first, tier breaks ties"
        >
          Longest wait first
          <span className={a.orderTie}> · tier breaks ties</span>
        </span>
      ) : null}
    </span>
  );
  // Export (feature 44, #1559) sits with the queue it exports, after the toolbar note.
  const exportButton =
    !phoneLayout && view === "queue" && queued.length > 0 ? (
      <ListExportButton load={exportQueue} testId="ward-referral-export" />
    ) : null;
  const phoneSheetNode = (
    <Sheet
      open={phoneSheet !== null}
      onClose={() => setPhoneSheet(null)}
      title={phoneSheet === "beds" ? BEDS_READY_SCOPED_TITLE : "Waiting time against due times"}
      description={DUE_TIMES_NOTE}
    >
      <div className={p.sheetHero}>
        {phoneSheet === "axis" ? (
          <WaitRunway
            compact
            {...runwayProps}
            onSelect={(id) => {
              setPhoneSheet(null);
              setView("queue");
              handleSelect(id);
            }}
          />
        ) : null}
        {/* ROLE BRANCH (ward): no statewide beds panel on a ward desk. */}
        {siteManager || wardDesk ? null : <BedsReady summary={bedsSummary} compact />}
      </div>
    </Sheet>
  );

  return (
    <div
      className={styles.screen}
      data-testid="ward-referral-board-screen"
      data-referral-view="register"
      data-ward-design="v6"
      data-referral-layout="queue-panel"
    >
      <main id="main-content" className={cx(styles.main, redesign.page)}>
        <h1 className="sr-only">{heading}</h1>
        {linkedReferralUnavailable && chosenReferralId === undefined ? (
          <p role="status">
            That referral is not waiting for a decision any more. It may have been answered or withdrawn. Choose another
            from the queue.
          </p>
        ) : null}
        {coordinatorTop ? (
          <ReferralCoordinatorTop
            level={2}
            testId={phoneLayout ? undefined : "ward-referral-kpis"}
            isPhone={phoneLayout}
            className={a.heroA}
            networkWide={service !== null || access.scope.kind === "service"}
            {...(({ title, titleMeta }) => ({ title: service === null ? title : `${title} in ${service}`, titleMeta }))(
              deskHeroWords({
                queuedCount: queued.length,
                oldest: oldestClocks ? durMinutes(oldestClocks.sinceReferral) : undefined,
                medianDecision,
                decidedCount: decisionMinutes.length,
              }),
            )}
            overdueCount={overdueQueued.length}
            overdueHighlighted={highlight === "overdue"}
            onOverdueFigure={() => setHighlight((current) => (current === "overdue" ? null : "overdue"))}
            nextOverdue={
              nextOverdueReferral
                ? {
                    by: waitWords(nextOverdueReferral, now).due.replace(/ overdue$/u, ""),
                    name: nameOf(nextOverdueReferral),
                  }
                : undefined
            }
            onNextOverdue={selectNextOverdue}
            beds={bedsSummary}
            onBeds={() => setPhoneSheet("beds")}
            chips={(["ward", "ed", "both", "community", "refused"] as const)
              .map((key) => ({
                key,
                label: key === "refused" ? "Declined once" : HIGHLIGHT_LABELS.find(([k]) => k === key)![1],
                count: queued.filter((r) => highlightTest(key, r, now)).length,
              }))
              // Review fix 3: an empty highlight hides unless it is the one pressed. Item 79: on a short
              // list the whole row hides too, again unless a chip is the one pressed.
              .filter((chip) => highlight === chip.key || (chip.count > 0 && queued.length > SHORT_LIST_ROWS))}
            highlight={highlight}
            onHighlight={(key) => {
              const chosen = HIGHLIGHT_KEYS.find((k) => k === key);
              if (chosen) setHighlight((current) => (current === chosen ? null : chosen));
            }}
            runway={
              queued.length > 0 ? (
                <WaitRunway
                  {...runwayProps}
                  onSelect={(id) => {
                    setView("queue");
                    handleSelect(id);
                  }}
                />
              ) : null
            }
            axisOpen={phoneSheet === "axis"}
            onAxis={() => setPhoneSheet("axis")}
            viewSwitch={viewSwitchWith}
            view={view}
            tabsAside={
              <>
                {toolbarNote}
                {exportButton}
              </>
            }
          >
            {phoneLayout ? phoneSheetNode : null}
          </ReferralCoordinatorTop>
        ) : (
          <ReferralDeskTop
            isPhone={phoneLayout}
            testId={phoneLayout ? undefined : "ward-referral-kpis"}
            className={a.heroA}
            title={deskTitle}
            titleMeta={deskTitleMeta}
            figures={deskFigures}
            act={deskAct}
            chips={deskChips}
            band={deskBand}
            viewSwitch={viewSwitchWith}
            view={view}
            tabsAside={
              <>
                {toolbarNote}
                {exportButton}
              </>
            }
          >
            {phoneLayout ? phoneSheetNode : null}
          </ReferralDeskTop>
        )}

        {communityDesk ? <ReferralTeamUpdates now={now} onSelect={handleRowPick} /> : null}
        {/* ROLE BRANCH (ward): an empty ward queue has no decision to show, so the queue takes the width. */}
        <div
          className={cx(
            styles.registerLayout,
            a.layout,
            emptyWardQueue && desk.single,
            edDetailHidden && edSingleColumn,
          )}
        >
          <div className={styles.registerQueue} role="region" aria-label="Referral queues" tabIndex={0}>
            <Card className={cx(styles.v6QueueCard, a.queueCard, redesign.wrapRows)}>
              {service === null ? null : (
                <WardServiceScopeBar
                  service={service}
                  shown={queued.length}
                  total={allQueued.length}
                  noun="referrals to decide"
                  hidden={hiddenByService}
                />
              )}
              {/* D-285: every desk's Queue and History are folder tabs under its top, as the coordinator's are. */}
              <TabPanel idPrefix="ward-referral-view" id="queue" hidden={view !== "queue"}>
                {presentationLists.unavailable.length > 0 ? (
                  <div role="status">
                    <p>Referral progress unavailable.</p>
                    {presentationLists.unavailable.map((referral) => (
                      <button
                        type="button"
                        className={a.rowSelect}
                        key={referral.id}
                        onClick={() => handleRowPick(referral.id)}
                      >
                        {resolveSubjectPatient(referral, resolverState).umrn}
                      </button>
                    ))}
                  </div>
                ) : null}
                {/* ED desk view: what this ED raised leads its Open tab, above any ED review asked of it. */}
                {edDesk ? <ReferralEdRaisedSection view={edDeskView} now={now} bare /> : null}
                {/* ROLE BRANCH (ward): an empty ward queue shows one line, below, not two. D-285: an empty
                    ED queue or a site queue with ward offers below says nothing more, so each fact shows once. */}
                {wardEmpty || edQueueEmpty || (siteEmpty && deskOffers.length > 0) ? null : (
                  <QueuedSection
                    dayZero={dayZero}
                    progressUnavailable={presentationLists.unavailable.length > 0}
                    queued={listedQueued}
                    searchMiss={phoneFiltered && listedQueued.length === 0 && queued.length > 0}
                    filterMiss={phoneFiltered}
                    now={now}
                    selectedId={selectedReferralId}
                    onSelect={handleRowPick}
                    units={units}
                    movements={movements}
                    patients={patients}
                    allReferrals={referrals}
                    readmissionIndex={readmissionIndex}
                    isHighlighted={(referral) => anyHighlight && !phoneFiltered && isHighlighted(referral)}
                    isDimmed={(referral) =>
                      anyHighlight && !phoneFiltered && !isHighlighted(referral) && !isOverdue(referral, now)
                    }
                  />
                )}
                {/* Item 116: where the people waiting in ED were referred from, counted without names. */}
                {wardDesk ? null : <ReferredByCountLine movements={listedMovements} />}
                {wardEmpty && wardRowCount === 0 ? (
                  <WardDeskEmptyQueue wardName={ownWardName} movements={movements} />
                ) : null}
                <WardOffersTable
                  movements={listedMovements}
                  referrals={referrals}
                  units={units}
                  patients={patients}
                  now={now}
                />
              </TabPanel>
              <TabPanel idPrefix="ward-referral-view" id="history" className={a.history} hidden={view !== "history"}>
                <HistoryCutShortNote />
                {medianDecision === undefined ? null : (
                  <p className={a.historyMedian} data-testid="ward-referral-history-median">
                    Decided in <b>{durMinutes(medianDecision)}</b> (median)
                  </p>
                )}
                {historyOpened ? (
                  <DecidedSection
                    decided={decided}
                    decidedTotal={decidedTotal}
                    units={units}
                    movements={movements}
                    patients={patients}
                    now={now}
                    selectedId={selectedReferralId}
                    onSelect={handleRowPick}
                    undoRole={readOnly ? undefined : routeRole}
                    onPull={!readOnly && routeRole === "coordinator" ? setPulling : undefined}
                  />
                ) : null}
                {decisionsByHour.length > 0 && decidedToday.length > 0 ? (
                  <div className={styles.v6Chart}>
                    <h3 className={styles.v6Eyebrow}>Decisions by hour</h3>
                    <ColumnChart
                      columns={decisionsByHour}
                      height={72}
                      label="Referral decisions recorded today, by hour"
                    />
                  </div>
                ) : null}
              </TabPanel>
              {/* ROLE BRANCH (ward): no list to move through in an empty ward queue. D-285: the desks show no
                  key hint row, as the demo's desk does not. */}
              {wardEmpty || !coordinatorTop ? null : (
                <div className={a.queueFoot}>
                  <span className={a.keyHint} data-kbd-hint="">
                    <Kbd>J</Kbd>
                    <Kbd>K</Kbd> move
                  </span>
                  <span className={a.keyHint} data-kbd-hint="">
                    <Kbd>Esc</Kbd> close
                  </span>
                  <button type="button" className={a.keyLink} data-kbd-hint="" onClick={() => setSheet("keys")}>
                    <Kbd>?</Kbd> all shortcuts
                  </button>
                  {/* v10 phone: the order note sits under the queue instead of in the toolbar. */}
                  {view === "queue" && !siteEmpty ? (
                    <span className={a.phoneFootNote} aria-hidden="true">
                      Longest wait first · tier breaks ties
                    </span>
                  ) : null}
                </div>
              )}
            </Card>
          </div>

          {/* Drawer review (6 Nov 2026): the queue takes the full width. A note that used to fill the
              empty detail column (a referral decided elsewhere, a read-only site desk) sits under it. */}
          {!selectedReferral && (leftNotice || (siteName && queued.length === 0)) ? (
            <section className={styles.registerNote} aria-labelledby="ward-referral-detail-heading">
              <h2 id="ward-referral-detail-heading" className="sr-only">
                Referral detail
              </h2>
              {siteName && queued.length === 0 ? (
                // ROLE BRANCH (bed_manager): nothing queued at its own wards. The hero says the queue
                // is empty, so this says only who answers.
                <p data-testid="ward-referral-read-only-empty">
                  <b>Read only.</b> The coordinator and the receiving ward answer each referral.
                </p>
              ) : null}
              {leftNotice ? (
                <p role="status" data-testid="ward-referral-decided-elsewhere">
                  {leftNotice}
                </p>
              ) : null}
            </section>
          ) : null}
        </div>

        {/* Drawer review (6 Nov 2026): the chosen referral opens in the kit drawer at every width, as
            Transport, Out of area and Discharges do. Head: the name, UMRN and who, the tier tag and the
            queue pager. Body: the one scroll, led by the wait clock and the From, Asking and Legal
            facts. Foot: one band, Accept first, then Decline beside the other quiet actions. */}
        {selectedReferral
          ? (() => {
              const position = queued.findIndex((referral) => referral.id === selectedReferral.id);
              const followUp = readOnly ? null : followUpAction(selectedReferral);
              const queuedNow = outcomeLabel(selectedReferral, sender.referralFor(selectedReferral)) === "Queued";
              const decisionShown = !readOnly && (isPhone || inspectorTab === "place");
              // P19 (D-373): once decided here, the next waiting referral is one tap from the foot.
              const decidedHere = !readOnly && decidedHereId === selectedReferral.id && !queuedNow;
              const nextWaiting = decidedHere
                ? queued.find(
                    (referral) =>
                      referral.id ===
                      nextQueuedId(
                        queued.map((q) => q.id),
                        selectedReferral.id,
                      ),
                  )
                : undefined;
              const nextButton = nextWaiting ? (
                <Button
                  variant={followUp ? "sec" : "pri"}
                  size="md"
                  // eslint-disable-next-line react-hooks/refs -- runs on a press, never in render
                  onClick={() => handleRowPick(nextWaiting.id)}
                  data-testid="ward-referral-foot-next"
                >
                  Next referral: {nameOf(nextWaiting)}
                  <span className={styles.nextMeta}>
                    {urgencyTierLabel(nextWaiting.urgency)} · {referralWaitLine(nextWaiting, now)}
                  </span>
                </Button>
              ) : decidedHere && !followUp ? (
                <p className={styles.drawerFootNote} data-testid="ward-referral-foot-queue-clear">
                  No more referrals waiting.
                </p>
              ) : null;
              const primary =
                (followUp ? (
                  <>
                    {followUp}
                    {nextButton}
                  </>
                ) : null) ??
                nextButton ??
                (!readOnly && !decisionShown && queuedNow ? (
                  <Button
                    variant="pri"
                    size="md"
                    onClick={() => setInspectorTab("place")}
                    data-testid="ward-referral-foot-decide"
                  >
                    {wardArm(selectedReferral) ? "Accept or decline" : "Decide"}
                  </Button>
                ) : null);
              return (
                <PanelDrawer
                  open
                  onClose={closeDetail}
                  title={
                    <>
                      {/* "Surname, First", as the queue (simplification A8, 19 Oct 2026). */}
                      {selectedPatientInfo.formalName}
                      <span className="sr-only"> {selectedPatientInfo.umrn}</span>
                    </>
                  }
                  titleId="ward-referral-detail-title"
                  subtitle={
                    <span className={styles.drawerSubtitle}>
                      <span className={styles.drawerWho}>
                        {/* Shown, never copied: no UMRN goes on the clipboard (D-71 item 7, 21 Oct 2026). */}
                        <span className={umrnCopyable ? a.mono : undefined}>{selectedUmrn}</span>
                        <span aria-hidden="true"> · </span>
                        <span>{personLine(selectedReferral)}</span>
                      </span>
                    </span>
                  }
                  tag={
                    <span
                      className={a.panelTier}
                      data-priority={selectedPriority}
                      data-testid={`ward-referral-inspector-priority-${selectedReferral.id}`}
                      title={urgencyTierLabel(selectedReferral.urgency)}
                    >
                      <span aria-hidden="true">
                        <TierTile tier={selectedReferral.urgency} />
                      </span>
                      <span className="sr-only">
                        {urgencyTierLabel(selectedReferral.urgency)},{" "}
                        {referralPriorityLabel(selectedPriority ?? "routine")}
                      </span>
                    </span>
                  }
                  // Audit four #31: the kit pager in the head (J and K still step), in place of the
                  // hand-built one that sat in the subtitle.
                  pager={
                    queued.length < 2
                      ? undefined
                      : // eslint-disable-next-line react-hooks/refs -- onStep runs on a press, never in render; selecting only records the opener ref
                        { index: position, total: queued.length, noun: "referral", onStep: selectAt }
                  }
                  closeLabel="Close referral detail (Esc)"
                  tabs={
                    isPhone
                      ? undefined
                      : [
                          ...(readOnly
                            ? []
                            : [
                                {
                                  id: "place" as const,
                                  label: wardArm(selectedReferral) ? "Place" : "Decide",
                                  count: selectedReadyUnits,
                                },
                              ]),
                          { id: "patient" as const, label: "Patient" },
                          {
                            id: "timeline" as const,
                            label: "Timeline",
                            count:
                              sender.referralFor(selectedReferral) === undefined
                                ? referralTimeline(selectedReferral, units).length
                                : undefined,
                          },
                        ]
                  }
                  tab={inspectorTab}
                  onTabChange={setInspectorTab}
                  tabsLabel="Referral detail"
                  bodyLabel="Selected referral detail"
                  testId={REFERRAL_DRAWER_TEST_ID}
                  className={styles.detailDrawer}
                  foot={
                    <>
                      {readOnly && siteManager && !isPhone ? (
                        // ROLE BRANCH (bed_manager, D-80): the read-only note names who answers.
                        <p className={styles.drawerFootNote} data-testid="ward-referral-read-only">
                          Read only. The coordinator and the receiving ward answer this referral.
                        </p>
                      ) : null}
                      {primary ? <div className={styles.drawerPrimary}>{primary}</div> : null}
                      <DrawerFootRow className={styles.drawerFootRow}>
                        {/* The decision's Accept and Decline land here (ReferralMatchView footSlot). */}
                        <div ref={setFootSlot} className={styles.decisionSlot} />
                        <button
                          type="button"
                          className={buttonClass({ variant: "sec", size: "md" })}
                          onClick={() => setSheet("summary")}
                          title="Referral (S)"
                        >
                          <FileText size={14} aria-hidden="true" />
                          Referral
                        </button>
                        {selectedReferral.patientId ? (
                          <PatientPeekLink
                            movementId={
                              movements.find(
                                (movement) => movement.referralId === selectedReferral.id && !movement.closure,
                              )?.id
                            }
                            href={patientHref(selectedReferral.patientId)}
                            className={buttonClass({ variant: "sec", size: "md" })}
                            data-testid="ward-referral-open-patient"
                          >
                            <UserRound size={14} aria-hidden="true" />
                            Patient page
                          </PatientPeekLink>
                        ) : null}
                      </DrawerFootRow>
                    </>
                  }
                >
                  <div ref={detailRef} className={cx(panel.panel, styles.drawerContent)}>
                    {/* ROLE BRANCH (bed_manager): read only is said once; on a wider screen in the foot. */}
                    {readOnly && !(siteManager && !isPhone) ? (
                      <p className={a.panelMeta} data-testid="ward-referral-read-only">
                        Read only. The coordinator and the receiving ward answer this referral.
                      </p>
                    ) : null}
                    <div className={panel.alerts}>
                      <ReferralAlerts
                        hideLegal
                        referral={selectedReferral}
                        readmission={
                          selectedReadmission ? <ReadmissionFlag flag={selectedReadmission} expandable={false} /> : null
                        }
                      />
                    </div>
                    {renderDetailFacts(selectedReferral)}
                    {isPhone ? (
                      <>
                        {(() => {
                          const stages = referralJourneyStages(
                            selectedReferral,
                            now,
                            sender.referralFor(selectedReferral),
                          );
                          return stages ? (
                            <section className={mph.journey} aria-labelledby="ward-referral-phone-journey">
                              <p className={mph.ch} id="ward-referral-phone-journey">
                                Movement
                              </p>
                              <JourneyStrip
                                label="Referral movement"
                                stages={stages}
                                formatDuration={journeyDuration}
                                note={false}
                              />
                              {(() => {
                                // U3 (review 12 Oct 2026): words, not "Now: Bed offered 0s".
                                const current = stages.find((stage) => stage.now);
                                return current ? (
                                  <p className={mph.journeyNote} aria-hidden="true">
                                    {current.label}{" "}
                                    {current.minutes < 1 ? "just now" : `${durMinutes(current.minutes)} ago`}
                                  </p>
                                ) : null;
                              })()}
                            </section>
                          ) : null;
                        })()}
                        {(() => {
                          // Redesign (Josh, 30 Oct 2026): the pane's show-more controls share one chevron row.
                          const phoneExtras = (
                            <>
                              <button
                                type="button"
                                className={redesign.disclosureRow}
                                aria-expanded={phoneTimelineOpen}
                                onClick={() => setPhoneTimelineOpen((open) => !open)}
                              >
                                {phoneTimelineOpen
                                  ? "Hide timeline"
                                  : `Show timeline, ${referralTimeline(selectedReferral, units).length} ${referralTimeline(selectedReferral, units).length === 1 ? "event" : "events"}`}
                              </button>
                              {phoneTimelineOpen ? (
                                <TimelineTab referral={selectedReferral} units={units} now={now}>
                                  <ReferralHistoryAndCorrections
                                    referral={selectedReferral}
                                    now={now}
                                    dispatch={dispatch}
                                    readOnly={readOnly}
                                  />
                                </TimelineTab>
                              ) : null}
                              <button
                                type="button"
                                className={redesign.disclosureRow}
                                aria-expanded={phonePatientOpen}
                                onClick={() => setPhonePatientOpen((open) => !open)}
                              >
                                {phonePatientOpen ? "Hide patient details" : "Show patient details"}
                              </button>
                              {phonePatientOpen ? (
                                <PatientTab
                                  referral={selectedReferral}
                                  now={now}
                                  personName={selectedPatientInfo.formalName}
                                  readOnly={readOnly}
                                />
                              ) : null}
                            </>
                          );
                          // D-80: a read-only board shows the timeline and patient details with no decision list.
                          return readOnly ? (
                            phoneExtras
                          ) : (
                            <ReferralMatchView
                              key={selectedReferral.id}
                              referral={selectedReferral}
                              units={units}
                              now={now}
                              dispatch={dispatch}
                              rejections={rejections}
                              patientInfo={selectedPatientInfo}
                              hideDossierHeader
                              onDecision={decide(selectedReferral)}
                              footSlot={footSlot}
                              phone={phoneExtras}
                            />
                          );
                        })()}
                      </>
                    ) : (
                      <>
                        {inspectorTab === "place" && !readOnly ? (
                          <HistoryFoldProvider
                            value={{ open: historyOpen, onToggle: () => setHistoryOpen((open) => !open) }}
                          >
                            <ReferralMatchView
                              key={selectedReferral.id}
                              referral={selectedReferral}
                              units={units}
                              now={now}
                              dispatch={dispatch}
                              rejections={rejections}
                              patientInfo={selectedPatientInfo}
                              hideDossierHeader
                              onDecision={decide(selectedReferral)}
                              footSlot={footSlot}
                            />
                          </HistoryFoldProvider>
                        ) : null}
                        {inspectorTab === "patient" ? (
                          <PatientTab
                            referral={selectedReferral}
                            now={now}
                            personName={selectedPatientInfo.formalName}
                            readOnly={readOnly}
                          />
                        ) : null}
                        {inspectorTab === "timeline" ? (
                          <TimelineTab referral={selectedReferral} units={units} now={now}>
                            <ReferralHistoryAndCorrections
                              referral={selectedReferral}
                              now={now}
                              dispatch={dispatch}
                              readOnly={readOnly}
                            />
                          </TimelineTab>
                        ) : null}
                      </>
                    )}
                  </div>
                  <IsbarSheet
                    open={sheet === "summary"}
                    onClose={() => setSheet(null)}
                    referral={selectedReferral}
                    name={selectedPatientInfo.formalName}
                    umrn={selectedUmrn}
                    demographics={demographicLabel(selectedReferral)}
                    now={now}
                    recorded={isbarRecorded(selectedReferral, movements, referrals)}
                  />{" "}
                </PanelDrawer>
              );
            })()
          : null}

        <ShortcutsSheet open={sheet === "keys"} onClose={() => setSheet(null)} />
        {pulling ? (
          <Sheet
            open
            onClose={() => setPulling(undefined)}
            title="Pull the bed"
            description="Check the details, then pull the bed."
            testId="ward-referral-pull-sheet"
          >
            <PullAcceptedReferral item={pulling} onDone={() => setPulling(undefined)} />
          </Sheet>
        ) : null}

        <WardPrototypeFooter
          testId="ward-referral-board-governance"
          note="It places nobody; decisions are recorded one at a time · Not approved for clinical use"
        />
      </main>
    </div>
  );
}
