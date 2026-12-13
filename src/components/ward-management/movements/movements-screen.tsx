"use client";

import Link from "next/link";
import { useCanOpenHref } from "@/components/ward-management/shell/ward-access";
import { WARD_HOME_HREF } from "@/components/ward-management/ward-nav";
import { fieldsMatchEveryWord } from "@/components/ward-management/search/search-text";

import { workingDayOf } from "@/components/ward-management/ward-clock";
import {
  acceptedNotPulled,
  acceptedNotPulledNote,
  acceptedReferralsAwaitingPull,
} from "@/components/ward-management/ward-accepted-awaiting-pull";
import { isOpen } from "@/components/ward-management/ward-derivations";
import { SEVERE_CAUSES, delayGroups, type DelayCause } from "@/components/ward-management/delays/delays-derivations";
import {
  useDueSoonThresholds,
  useWardFlowClock,
  useWardFlowSelect,
} from "@/components/ward-management/ward-flow-provider";
import { WardGroupHeading, WardRecordList } from "@/components/ward-management/ward-record-row";
import {
  startTransition,
  useCallback,
  useDeferredValue,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { useAddressTab } from "@/components/ward-management/ward-url-state";
import type { Movement } from "@/components/ward-management/ward-model";
import { isUndonePullJourney } from "@/components/ward-management/ward-undone-pull";
import {
  byLongestWait,
  corridorCounts,
  deriveMovementHorizonLanes,
  journeyStages,
  refusedCorridorCounts,
  transportCounts,
  transportLegs,
} from "./movements-derivations";
import { useWardChecksPublisher } from "@/components/ward-management/shell/ward-checks";
import { useServiceScope } from "@/components/ward-management/shell/ward-service-store";
import { WardServiceScopeBar } from "@/components/ward-management/shell/ward-service-scope-bar";
import { announceToWardShell } from "@/components/ward-management/shell/ward-live-region";
import {
  movementBelongsToService,
  referralBelongsToService,
  noRecordedServiceMovementCount,
  urgentMovementsOutsideService,
} from "@/components/ward-management/ward-service-scope";
import { ArrowDownWideNarrow, ArrowRightLeft, ChartColumn, Search, SearchCheck, Ambulance, X } from "lucide-react";
import {
  AppliedFilter,
  Button,
  Card,
  CardHead,
  FolderTabs,
  Hero,
  HeroAct,
  HeroBand,
  HeroFigures,
  HeroQuickChips,
  HeroTop,
  InfoTip,
  LiveChip,
  Menu,
  PhoneFilterFold,
  RadioGroup,
  Segmented,
  ShowMoreRow,
  TextInput,
  buttonClass,
  cx,
  durMinutes,
  folderTabClasses,
  foldLimit,
  useIsPhone,
} from "@/components/wf";
import { requestToolsTool } from "@/components/ward-management/tools/ward-tools-open";
import { ED_SEVERE_PRESSURE_WAIT_MINUTES } from "@/components/ward-management/ward-operational-defaults";
import pageTop from "../page-top-hero.module.css";
import { useEffectiveWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { MovementDrawer } from "./movement-drawer";
import { MovementHorizonGantt } from "./movement-horizon-gantt-lazy";
import { MovementsTimelineSwitch, setTrafficView, useTrafficView } from "./movements-timeline-switch";
import { rankCorridorPairs } from "./movement-corridor-pairs";
import { coordinatorQueueWords, isCoordinatorStep, movementNextStep } from "./movement-next-step";
import { useSenderPresentation } from "../ward-sender-presentation";
import { movementPresentation } from "../ward-partial-view-presenters";
import flow from "./movement-flow.module.css";
import styles from "./movements.module.css";
import { WardPrototypeFooter } from "@/components/ward-management/shell/ward-prototype-footer";
import { MovementsPhoneNav } from "./movements-phone-nav";
import { MovementsListMenu } from "./movements-list-tools";
import { rememberReturnRow, rowWithAttribute, useReturnedView, useReturnToPlace } from "../use-return-to-place";
import { ShapeOfTheDay } from "./movements-shape-of-day";
import { MovementPeopleSheet, corridorPeople, type MovementPeopleList } from "./movement-people-sheet";
import { TransportFeed, TransportTiles } from "./movements-transport-now";
import { stageGroupLabel } from "@/components/ward-management/ward-stage-copy";
import { ED_ARRIVAL_NOT_RECORDED, longestInEd } from "@/components/ward-management/ward-shared-figures";
import { PhoneGroupHeading, StageRow } from "./movements-stage-row";
import { CommunityNoJourneys, MovementCheckInDrawer, StagePipeline } from "./movements-lazy-parts";
import {
  CAUSES,
  GROUP_CAP,
  LIST_CAP,
  STAGE_SHORT,
  bedReadyNote,
  causeOf,
  heroHighlights,
  inServiceSuffix,
  moreNote,
  movementSearchText,
} from "./movements-screen-helpers";
export { causeOf, inServiceSuffix } from "./movements-screen-helpers";

const MOVEMENT_BOARD_TABS = ["every", "resolved"] as const;
/** Rows an open phone group shows before its "Show N more" row (the about-eight list rule). */
const PHONE_GROUP_CAP = 8;
/** The hero chips' icons (page tops, 9 Nov 2026). */
const CHIP_ICON = { size: 16, strokeWidth: 1.75, "aria-hidden": true } as const;
const focusedElement = () => (document.activeElement instanceof HTMLElement ? document.activeElement : undefined);
const MOVEMENTS_ROUTE = "/bedchart/movements";
/** What Back brings back (`use-return-to-place.ts`). The tab lives in the address, and the search is typed text, so neither is kept here. */
type MovementsPlace = {
  order: "stands" | "cause" | "transport" | "wait";
  shapeTab: "stage" | "transport" | "waiting" | "resolved";
  sideView: "transport" | "shape";
  /** Null until the reader opens or closes a group: then the first group with people is open (Q227). */
  phoneOpenGroups: ReadonlySet<string> | null;
  /** Phone groups opened past their first rows with "Show N more". */
  phoneFullGroups: ReadonlySet<string>;
  showAll: boolean;
  highlight: string | null;
  /** The stage the rail filters the worklist to (simplification mock-up, 26 Nov 2026). */
  stageFilter: Movement["stage"] | null;
};
const worklistRow = (id: string) => rowWithAttribute("data-record-key", id, "li");

/**
 * MERGE 03 — the patient movement board (`MovementsView`, a stage strip) and the coordinator's live
 * transport tracker (`LiveTracker`) fold into one screen. **They are the same patients at two points
 * of one journey**, and together this screen answers: where is each patient in their move, and what
 * is carrying them?
 *
 * ⚠️ **THE SCREEN COMPUTES NOTHING BEYOND PRESENTATION.** Every group, every leg and every count
 * comes from `journeyStages`, `transportLegs` or `transportCounts` (`movements-derivations.ts`) —
 * this file only reads real fields off the `Movement` each of those hands back (cohort, sex, legal
 * status, owner, origin department) to fill in a row, the same discipline `delays-screen.tsx`
 * follows for its own rows.
 *
 * ⚠️ **`LiveTracker` WAS THE ONLY SURFACE IN THE APP THAT EVER RENDERED THE TRANSPORT FACTS BELOW**
 * (provider, origin department, destination unit, time since the last stamp, the honest count of
 * open movements with no transport leg booked, and the "Review patient" link). All of them are
 * carried onto the transport panel here rather than silently dropped — the design lock names the
 * Delays merge's own 30-of-42 audit as exactly the failure mode this guards against.
 */
export function MovementsScreen() {
  const returned = useReturnedView<MovementsPlace>(MOVEMENTS_ROUTE);
  const thresholds = useDueSoonThresholds();
  const { movements, units, referrals, patients, dispatch, configuration, setFocusMovementId, dayZero } =
    useWardFlowSelect(
      "movements",
      "units",
      "referrals",
      "patients",
      "dispatch",
      "configuration",
      "setFocusMovementId",
      "dayZero",
    );
  const now = useWardFlowClock();
  // Task 6 of the audit-wiring plan, 2026-09-16: StageRow's wait-meter bar and its "of N hours"
  // caption are read against the coordinator-configured ED access target, not a bare 24h literal.
  const accessTarget = configuration.edAccessTargetMinutes;
  // Build plan `docs/history/plans-2026-09/2026-09-17-build-plan-screens.md` §2 "Movements", task D2: the
  // chosen health service, read from the shared store S2 built. `null` means All services.
  const service = useServiceScope();
  // Community clinician desk (D-76): the team's own journeys only (the desk's scope already narrows
  // them). The officers' Transport board and the coordinator's queue are not this desk's.
  const access = useEffectiveWardAccess();
  const community = access.role === "community";
  // The full-access demo desk is the coordinator's (role "coordinator", any scope).
  const coordinatorDesk = access.role === "coordinator";
  // WF-10: only desks that may open the Transport desk see its link, as on the phone sheet.
  const canOpenHref = useCanOpenHref();
  const teamName = access.scope.kind === "team" ? access.scope.teamName : undefined;

  /**
   * **M2, shape ③ (Ward Lead, 2026-09-11). The open/closed split is a MARKING and a SORT, never a
   * population this region is defined by.**
   *
   * 🔴 **The drawing splits this region into five open-only tabs and pushes closed movements into
   * two summed figures below a divider.** Its stated reason: *"A closed movement carries no cause,
   * no stage, no wait and no transport leg."* ⚠️ **Measured against this seed, all four clauses are
   * false — 7 of 7 carry a blocker, a stage and an openedAt, and 6 of 7 carry a transport leg.**
   * Building it as drawn would have reversed the owner's 2026-09-05 ruling (below) on a premise
   * that does not hold, with every gate green.
   */
  const [detailId, setDetailId] = useState<string | null>(null);
  // Josh's Note 7 (8 Nov 2026): Check in on a transport leg opens its drawer here, not Transport.
  const [checkInId, setCheckInId] = useState<string | null>(null);

  const openDetail = useCallback((id: string) => {
    setDetailId(id);
    rememberReturnRow(MOVEMENTS_ROUTE, id);
    if (typeof window !== "undefined") {
      const priorState =
        typeof window.history.state === "object" && window.history.state !== null ? window.history.state : {};
      window.history.pushState({ ...priorState, wardMovementDetail: id }, "");
    }
  }, []);

  const closeDetail = useCallback(() => {
    if (typeof window !== "undefined" && window.history.state?.wardMovementDetail) {
      window.history.back();
    }
    setDetailId(null);
  }, []);

  // Reads the latest movements when Back fires, so the listener is added once rather than again on
  // every movements change (performance audit WF-27, 11 November 2026).
  const movementExists = useEffectEvent((id: string) => movements.some((movement) => movement.id === id));
  useEffect(() => {
    function handlePopState(event: PopStateEvent) {
      const state = event.state;
      const id = state && Object.hasOwn(state, "wardMovementDetail") ? state.wardMovementDetail : null;
      setDetailId(typeof id === "string" && movementExists(id) ? id : null);
    }
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  // Usability review, 24 Oct 2026: the tab lives in the address, so Back from a record returns to it.
  const [boardTab, setBoardTab] = useAddressTab("tab", MOVEMENT_BOARD_TABS, "every");
  // A ref, not state: it only records which tab a key press asked to focus, so the layout effect
  // below can move focus once the new selection has committed. Nothing renders from it.
  const keyboardTabFocus = useRef<"every" | "resolved" | null>(null);
  useLayoutEffect(() => {
    if (keyboardTabFocus.current !== boardTab) return;
    document.getElementById(`movements-tab-${boardTab}`)?.focus();
    keyboardTabFocus.current = null;
  }, [boardTab]);
  const [order, setOrder] = useState<MovementsPlace["order"]>(returned?.order ?? "stands");
  const [shapeTab, setShapeTab] = useState<MovementsPlace["shapeTab"]>(returned?.shapeTab ?? "stage");
  const [sideView, setSideView] = useState<"transport" | "shape">(returned?.sideView ?? "transport");
  // Phone (v10): the timeline, corridors and transport panels open as sheets from nav cards.
  const isPhone = useIsPhone();
  const trafficView = useTrafficView();
  const [phoneSheet, setPhoneSheet] = useState<"arrivals" | "corridors" | "transport" | "shape" | null>(null);
  // v10 phone: Arrivals ahead reads as a list; the timeline opens under it on request.
  const [phoneArrivalsTimeline, setPhoneArrivalsTimeline] = useState(false);
  // v10 phone: each worklist group opens on its own "Show N more" row.
  const [phoneOpenGroups, setPhoneOpenGroups] = useState<ReadonlySet<string> | null>(
    () => returned?.phoneOpenGroups ?? null,
  );
  // Design audit A12 (5 Nov 2026): an open phone group shows about eight rows, then "Show N more".
  const [phoneFullGroups, setPhoneFullGroups] = useState<ReadonlySet<string>>(
    () => returned?.phoneFullGroups ?? new Set(),
  );
  // v6 worklist: a search over name, UMRN or ED, and a short list per group until Show all.
  const [search, setSearch] = useState("");
  const [showAll, setShowAll] = useState(returned?.showAll ?? false);
  // Hero highlight: one of `heroHighlights` by id.
  const [highlight, setHighlight] = useState<string | null>(returned?.highlight ?? null);
  // Simplification mock-up (26 Nov 2026): the stage rail filters the worklist to one stage. A filter
  // hides rows, so the list head always names it with a remove, and the cell is marked as pressed.
  const [stageFilter, setStageFilter] = useState<Movement["stage"] | null>(returned?.stageFilter ?? null);
  const toggleStage = (stageId: Movement["stage"]) =>
    startTransition(() => {
      setStageFilter((current) => (current === stageId ? null : stageId));
      setBoardTab("every");
    });
  // M1 to M4 (Josh, 3 Nov 2026): a figure opens the patients behind it in a pop-up list.
  const [peopleList, setPeopleList] = useState<MovementPeopleList | null>(null);
  const place: MovementsPlace = {
    order,
    shapeTab,
    sideView,
    phoneOpenGroups,
    phoneFullGroups,
    showAll,
    highlight,
    stageFilter,
  };
  useReturnToPlace(MOVEMENTS_ROUTE, place, worklistRow);
  const [reveal, setReveal] = useState<{ id: string; request: number } | null>(null);
  const consumedReveal = useRef(0);
  const consumeReveal = useCallback((request: number) => {
    if (request <= consumedReveal.current) return false;
    consumedReveal.current = request;
    return true;
  }, []);

  function revealMovement(id: string, byStage = false) {
    setBoardTab("every");
    // A jump must land on a rendered row: clear a search that would hide it, and a stage filter. A
    // row past its group's short list is kept on screen by `pinnedRowIds` below.
    setSearch("");
    setStageFilter(null);
    if (byStage) setOrder("stands");
    // A request number makes a second click on the same record scroll and focus again.
    setReveal((previous) => ({ id, request: (previous?.request ?? 0) + 1 }));
  }

  const sender = useSenderPresentation();
  const stages = useMemo(() => journeyStages(movements, now, thresholds), [movements, now, thresholds]);
  const closedMovements = useMemo(() => movements.filter((movement) => !isOpen(movement)), [movements]);
  const closedToday = useMemo(
    () =>
      closedMovements.filter(
        (movement) =>
          movement.closure !== undefined &&
          !isUndonePullJourney(movement) &&
          workingDayOf(movement.closure.at) === workingDayOf(now),
      ),
    [closedMovements, now],
  );
  /*
   * ⚠️ Ordered by `byLongestWait`, not left in fixture order. The footer states ONE order over all
   * three groups, longest wait first (D-71), and a group rendered in whatever order the array
   * happened to arrive in would make that sentence false under this option.
   */
  // Active corridors are open movements with an accepting ward. Same-day declines are derived
  // separately because a decline has no journey stage of its own. The records do not support an
  // honest "unused corridor" count, so the drawing's illustrative third category is omitted.
  const corridors = useMemo(
    () =>
      [...corridorCounts(movements)].sort(
        (a, b) => b.count - a.count || (a.originEdId < b.originEdId ? -1 : a.originEdId > b.originEdId ? 1 : 0),
      ),
    [movements],
  );
  const refusedCorridors = useMemo(() => refusedCorridorCounts(movements, now), [movements, now]);

  const withLeg = useMemo(
    () =>
      byLongestWait(
        movements.filter((movement) => movement.transport?.acceptedAt !== undefined),
        now,
        thresholds,
      ),
    [movements, now, thresholds],
  );
  const withoutLeg = useMemo(
    () =>
      byLongestWait(
        movements.filter((movement) => movement.transport === undefined),
        now,
        thresholds,
      ),
    [movements, now, thresholds],
  );
  const requestedLeg = useMemo(
    () =>
      byLongestWait(
        movements.filter((movement) => movement.transport !== undefined && movement.transport.acceptedAt === undefined),
        now,
        thresholds,
      ),
    [movements, now, thresholds],
  );

  // `transportLegs` takes whichever list the caller passes (the derivation's own comment says so
  // explicitly) — `LiveTracker`, the screen this replaces, scoped itself to OPEN movements only, so
  // this screen keeps that same scope rather than silently widening it to every movement ever
  // booked a vehicle.
  /**
   * 🔴 **THE FIRST SCREEN IN THE APPLICATION TO PUBLISH A RECONCILIATION CHECK — O-9, 2026-09-12.**
   *
   * **Until this line, `layout.tsx` passed `checks={[]}` on every ward route and nothing under
   * `src/` built a check at all**, so every screen said *"No reconciliation is available for this
   * page yet."* — truthfully, and forever. ⚠️ **A mechanism with no producer is the shape this
   * repository already has two P1 examples of: built, correct, tested and unreachable.** **So O-9
   * ships with a real publisher on a real route rather than waiting for its intended consumer.**
   *
   * ✅ **The check is one this screen ALREADY has to be right about**, not one invented to have
   * something to publish: the seven stage groups partition every movement, so their lengths must
   * sum to the total the panel heading states. **If they ever do not, this board is showing a
   * patient twice or not at all** — and the rail and the bar now say so on every ward route.
   *
   * ⚠️ **`useMemo` IS LOAD-BEARING, NOT TIDINESS.** The publisher compares by identity; a fresh
   * array literal every render would republish on every render, and the shell would resubscribe in
   * a loop.
   *
   * 🔴 **THE SUM IS COMPUTED INSIDE THE MEMO, AND THE FIRST VERSION COMPUTED IT OUTSIDE.** The
   * React Compiler's `preserve-manual-memoization` rule rejected that outright — *"This dependency
   * may be modified later"* — so `npm run lint` was RED on the exact line whose comment called it
   * load-bearing. ⚠️ **Neither `vitest` nor `tsc` sees a lint rule**, and the commit that shipped it
   * reported a green typecheck and a hand-picked test list, so nothing contradicted it.
   *
   * 🔴 **AND THE CHECK ITSELF IS WEAKER THAN ITS OWN SENTENCE — measured, not assumed.**
   * `journeyStages` maps over `MOVEMENT_STAGES` and buckets by `movement.stage`, which is typed
   * `MovementStage`, so the partition holds BY CONSTRUCTION and `ok` cannot currently be false.
   * **It is a real check of a real property, and today the type system already guarantees it** —
   * so it proves the publication path works and does not yet exercise the failing branch. **Said
   * here rather than left for a reader to discover, because the sentence beside it reads as though
   * a coordinator might one day see it fire.**
   */
  const checks = useMemo(
    () => [
      {
        label: "Every movement appears exactly once across the seven stages",
        ok: stages.reduce((sum, stage) => sum + stage.movements.length, 0) === movements.length,
      },
    ],
    [stages, movements],
  );
  useWardChecksPublisher(checks);

  const openMovements = useMemo(() => movements.filter(isOpen), [movements]);
  const openStages = useMemo(() => journeyStages(openMovements, now, thresholds), [openMovements, now, thresholds]);
  const waitingMovements = useMemo(
    () => byLongestWait(openMovements, now, thresholds),
    [openMovements, now, thresholds],
  );
  const unacceptedTransport = useMemo(
    () =>
      byLongestWait(
        openMovements.filter(
          (movement) => movement.transport !== undefined && movement.transport.acceptedAt === undefined,
        ),
        now,
        thresholds,
      ),
    [openMovements, now, thresholds],
  );
  const noTransportRecord = useMemo(
    () =>
      byLongestWait(
        openMovements.filter((movement) => movement.transport === undefined),
        now,
        thresholds,
      ),
    [openMovements, now, thresholds],
  );
  const legs = useMemo(() => transportLegs(openMovements, now, thresholds), [openMovements, now, thresholds]);
  const counts = useMemo(() => transportCounts(legs), [legs]);
  // Audit round 2, A4-18: only a pulled bed or later needs transport, so a referred-stage movement
  // is not "without" a leg.
  const legMovementIds = useMemo(() => new Set(legs.map((leg) => leg.movement.id)), [legs]);
  const withoutTransportList = useMemo(
    () =>
      openMovements.filter(
        (m) =>
          (m.stage === "pulled" || m.stage === "handover_ready" || m.stage === "moving") && !legMovementIds.has(m.id),
      ),
    [openMovements, legMovementIds],
  );
  const withoutTransport = withoutTransportList.length;
  const activeCorridorCount = useMemo(
    () => new Set(corridors.map((corridor) => JSON.stringify([corridor.originEdId, corridor.acceptedUnitId]))).size,
    [corridors],
  );
  const horizonLanes = useMemo(
    () =>
      deriveMovementHorizonLanes(movements, units, now, {
        includeProjections: false,
        people: { patients, referrals, movements },
      }),
    [movements, units, now, patients, referrals],
  );

  // R2 item 2: the one source of truth for "which movements are legal_breached, legal_expiring or
  // no_eligible_bed today" — Delays' own `delayGroups`, built once here and read by `causeOf` below
  // rather than this screen re-deriving its own (and disagreeing) opinion of the same three causes.
  // `openMovements` (above) is a plain `const`, recomputed fresh every render from `movements` —
  // the React Compiler's `preserve-manual-memoization` rule will not accept it as a dependency
  // here (same shape already documented on the `checks` memo above: "This dependency may be
  // modified later"), so each memo below recomputes the open-movements filter itself from the
  // stable `movements`/`isOpen` it is actually derived from.
  const severeCauseById = useMemo(() => {
    const map = new Map<string, DelayCause>();
    for (const group of delayGroups(movements.filter(isOpen), units, now, thresholds)) {
      if (!SEVERE_CAUSES.includes(group.cause)) continue;
      for (const movement of group.movements) map.set(movement.id, group.cause);
    }
    return map;
  }, [movements, units, now, thresholds]);

  const causeGroups = useMemo(() => {
    return CAUSES.map((c) => {
      const items = byLongestWait(
        movements
          .filter(isOpen)
          .filter((m) => causeOf(m, now, severeCauseById, movementPresentation(m, sender.movementFor(m))) === c.key),
        now,
        thresholds,
      );
      return {
        key: c.key,
        title: c.title,
        note: c.key === "awaiting_bed_ready" ? bedReadyNote(items) : c.note,
        sev: c.sev,
        mark: c.mark,
        movements: items,
      };
    }).filter((g) => g.movements.length > 0);
  }, [movements, now, severeCauseById, thresholds, sender]);

  /**
   * SERVICE SCOPING — build plan `docs/history/plans-2026-09/2026-09-17-build-plan-screens.md` §2
   * "Movements": *"the list is scoped. Figures and the 48-hour chart are not, and a sentence says
   * so."* Every `worklist*` value below is read ONLY by the Movement worklist panel further down
   * this file. Nothing else in this component reads them — the Day panel's headline metrics, the
   * traffic panel's `horizonLanes`/`corridors`/`refusedCorridors`, the Transport-right-now bar and
   * the Shape-of-the-day panel all keep reading the original `movements`/`openMovements`/
   * `closedToday`/`legs`/`counts` exactly as this screen already did before this task — so "the
   * headline figures and the horizon chart lanes are identical with and without a service" holds
   * by construction: this task never touches the variables those panels render from, and never
   * touches `movement-horizon-gantt.tsx` at all.
   *
   * Falling back to the ORIGINAL array (`stages`, `closedToday`, `causeGroups`, `withLeg`, ...)
   * rather than recomputing an equivalent one when no service is chosen is what makes "with All
   * services, it is unchanged" true by construction too — the unscoped branch below is the exact
   * same reference this screen already rendered before this task existed.
   */
  const isInServiceScope = useMemo(() => {
    if (service === null) return null;
    const chosenService = service;
    return (movement: Movement) => movementBelongsToService(movement, chosenService, units);
  }, [service, units]);

  // The first tab is "Open" at every width (audit two #3): its rows and count are the open movements
  // only; closed ones are on "Resolved today".
  const worklistMovements = useMemo(() => {
    const scoped = isInServiceScope ? movements.filter(isInServiceScope) : movements;
    return scoped.filter(isOpen);
  }, [movements, isInServiceScope]);
  const worklistStages = useMemo(
    () => journeyStages(worklistMovements, now, thresholds),
    [worklistMovements, now, thresholds],
  );
  const worklistClosedToday = useMemo(
    // Movements redesign (1 Nov 2026): the most recently closed first, so the list reads as a log.
    () =>
      (isInServiceScope ? closedToday.filter(isInServiceScope) : closedToday)
        .slice()
        .sort((a, b) => (b.closure?.at ?? 0) - (a.closure?.at ?? 0)),
    [closedToday, isInServiceScope],
  );
  const worklistCauseGroups = useMemo(() => {
    if (!isInServiceScope) return causeGroups;
    return causeGroups
      .map((group) => ({ ...group, movements: group.movements.filter(isInServiceScope) }))
      .filter((group) => group.movements.length > 0);
  }, [causeGroups, isInServiceScope]);
  const worklistWithLeg = useMemo(
    () => (isInServiceScope ? withLeg.filter(isInServiceScope) : withLeg),
    [withLeg, isInServiceScope],
  );
  const worklistRequestedLeg = useMemo(
    () => (isInServiceScope ? requestedLeg.filter(isInServiceScope) : requestedLeg),
    [requestedLeg, isInServiceScope],
  );
  const worklistWithoutLeg = useMemo(
    () => (isInServiceScope ? withoutLeg.filter(isInServiceScope) : withoutLeg),
    [withoutLeg, isInServiceScope],
  );
  const worklistTransportGroups = useMemo(
    () => [
      { id: "with", title: "Transport booked", rows: worklistWithLeg },
      { id: "requested", title: "Transport not accepted", rows: worklistRequestedLeg },
      { id: "without", title: "No transport yet", rows: worklistWithoutLeg },
    ],
    [worklistWithLeg, worklistRequestedLeg, worklistWithoutLeg],
  );

  // §2 "Never hidden", S2: how many of the whole population resolve to no service at all (always
  // shown regardless of the choice — `ward-service-scope.ts`'s own doc comment) and, only while a
  // service is chosen, how many URGENT movements sit outside it. Both feed `WardServiceScopeBar`.
  // Finding 1 (2026-09-17 review): the no-recorded-service count reads `noRecordedServiceMovementCount`
  // — open, network-wide — the SAME shared definition Delays and Command now use, so the figure
  // can never disagree across screens. `movements` here is already the whole unscoped population.
  const noRecordedServiceCount = useMemo(() => noRecordedServiceMovementCount(movements, units), [movements, units]);
  const urgentOutsideServiceCount = useMemo(() => {
    if (service === null) return 0;
    const chosenService = service;
    return urgentMovementsOutsideService(movements.filter(isOpen), chosenService, units, now, configuration).length;
  }, [service, movements, units, now, configuration]);

  // Movements overhaul (9 Oct 2026): search and the hero highlights MARK rows, they never hide one
  // ("filters highlight, never hide"). A marked row stays on screen past its group's short list.
  // Search audit (8 Nov 2026): each row's text is built once per data change, and marking reads a
  // deferred copy of the words. Every word, folded, in any order ("OQuinn", "UM 100001").
  const searchTerm = useDeferredValue(search).trim().toLowerCase();
  const searchTextById = useMemo(
    () => new Map(movements.map((movement) => [movement.id, movementSearchText(movement, patients, referrals)])),
    [movements, patients, referrals],
  );
  const matchesSearch = useMemo(() => {
    if (searchTerm === "") return null;
    const textOf = (m: Movement) => searchTextById.get(m.id) ?? movementSearchText(m, patients, referrals);
    return (movement: Movement) => fieldsMatchEveryWord(searchTerm, [textOf(movement)]);
  }, [searchTerm, searchTextById, patients, referrals]);
  const highlightOptions = heroHighlights(now, accessTarget);
  const showFigure = (option: (typeof highlightOptions)[number]) =>
    setPeopleList({
      title: option.id === "tier1" ? "Urgency tier 1" : option.label,
      caption:
        option.id === "tier1"
          ? "The most urgent referrals still open."
          : `Still in an ED, waiting ${option.label.toLowerCase()}.`,
      tone: option.tone,
      movements: openMovements.filter(option.test),
      highlightKey: option.id,
    });
  const highlightTest: ((movement: Movement) => boolean) | null =
    highlight === null ? null : (highlightOptions.find((option) => option.id === highlight)?.test ?? null);
  const isMarked = (movement: Movement) =>
    matchesSearch !== null ? matchesSearch(movement) : highlightTest !== null && highlightTest(movement);
  // The stage filter: the open movements at that stage, as the rail cell counts them. Grouping by
  // stage would then be one group, so the list reads longest wait first; Transport still groups.
  const inStage = (movement: Movement) => stageFilter === null || (isOpen(movement) && movement.stage === stageFilter);
  // S3 (friction challenge, D-375): a typed search now FILTERS, as on Waiting and Find, with one
  // line and Clear search when nothing matches. The hero highlight still only marks.
  const stageMovements = useMemo(() => {
    const staged =
      stageFilter === null
        ? worklistMovements
        : worklistMovements.filter((movement) => isOpen(movement) && movement.stage === stageFilter);
    return matchesSearch ? staged.filter(matchesSearch) : staged;
  }, [worklistMovements, stageFilter, matchesSearch]);
  const listOrder: MovementsPlace["order"] = stageFilter !== null && order === "stands" ? "wait" : order;
  // Arrived is not open, so the Open list has no Arrived group; those rows are on Resolved today.
  const searchOnly = (movement: Movement) => matchesSearch === null || matchesSearch(movement);
  const shownStages = worklistStages
    .filter((stage) => stage.id !== "arrived")
    .map((stage) => (matchesSearch ? { ...stage, movements: stage.movements.filter(matchesSearch) } : stage));
  const shownCauseGroups =
    stageFilter === null && matchesSearch === null
      ? worklistCauseGroups
      : worklistCauseGroups
          .map((group) => ({ ...group, movements: group.movements.filter(inStage).filter(searchOnly) }))
          .filter((group) => group.movements.length > 0);
  const shownTransportGroups =
    stageFilter === null && matchesSearch === null
      ? worklistTransportGroups
      : worklistTransportGroups.map((group) => ({ ...group, rows: group.rows.filter(inStage).filter(searchOnly) }));
  const shownByWait = useMemo(() => byLongestWait(stageMovements, now, thresholds), [stageMovements, now, thresholds]);
  const stageFilterLabel =
    stageFilter === null
      ? null
      : (openStages.find((stage) => stage.id === stageFilter)?.label ?? STAGE_SHORT[stageFilter]);
  const shownClosedToday = useMemo(
    () => (matchesSearch ? worklistClosedToday.filter(matchesSearch) : worklistClosedToday),
    [worklistClosedToday, matchesSearch],
  );
  const searchedTotal = matchesSearch ? stageMovements.length : null;
  const markedTotal =
    matchesSearch !== null || highlightTest !== null
      ? (boardTab === "resolved" ? worklistClosedToday : stageMovements).filter(isMarked).length
      : null;
  const highlightLabel =
    highlight === null ? null : (highlightOptions.find((option) => option.id === highlight)?.label ?? null);

  // Each group shows its first rows until Show all. A row the reader jumped to, opened or marked
  // stays on screen even past that point, so a jump or a highlight always lands on a visible row.
  const pinnedRowIds = new Set<string>([reveal?.id, detailId].filter((id): id is string => typeof id === "string"));
  const capping = !showAll;
  const capRows = (rows: Movement[], cap: number) =>
    capping
      ? rows.filter((movement, index) => index < cap || pinnedRowIds.has(movement.id) || isMarked(movement))
      : rows;
  /* Device audit, 11 Oct 2026: on phone a group opens as its header and count; one tap shows its rows.
   * Q227 (2 Nov 2026): until the reader toggles one, the first group with people starts open. */
  const firstPhoneGroup = (
    listOrder === "transport"
      ? shownTransportGroups.map((g) => ({ id: g.id, n: g.rows.length }))
      : shownStages.map((g) => ({ id: g.id, n: g.movements.length }))
  ).find((g) => g.n > 0);
  // Audit four item 11: the Moving group also starts open when it holds anyone, so a phone
  // coordinator reaches Check in on an arrival without first opening the group.
  const movingStage =
    listOrder === "transport" ? undefined : shownStages.find((g) => g.id === "moving" && g.movements.length > 0);
  const openPhoneGroups: ReadonlySet<string> =
    phoneOpenGroups ??
    new Set([...(firstPhoneGroup ? [firstPhoneGroup.id] : []), ...(movingStage ? [movingStage.id] : [])]);
  const groupRows = (id: string, rows: Movement[]) =>
    isPhone
      ? openPhoneGroups.has(id)
        ? phoneFullGroups.has(id)
          ? rows
          : capRows(rows, foldLimit(rows.length, PHONE_GROUP_CAP))
        : rows.filter((movement) => pinnedRowIds.has(movement.id) || isMarked(movement))
      : capRows(rows, GROUP_CAP);
  // The phone group's own foot row: shown only while it is open and folding hides rows.
  const phoneMoreRow = (id: string, total: number, shown: number) =>
    isPhone && openPhoneGroups.has(id) && total > shown ? (
      <ShowMoreRow onClick={() => setPhoneFullGroups((full) => new Set(full).add(id))} expanded={false}>
        {`Show ${total - shown} more`}
      </ShowMoreRow>
    ) : null;
  const togglePhoneGroup = (id: string) =>
    setPhoneOpenGroups((open) => {
      const next = new Set(open ?? openPhoneGroups);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const hiddenIn = (groups: Movement[][], cap: number) =>
    groups.reduce((sum, rows) => sum + rows.length - capRows(rows, cap).length, 0);
  const hiddenRowCount =
    boardTab === "resolved"
      ? hiddenIn([shownClosedToday], LIST_CAP)
      : listOrder === "stands"
        ? hiddenIn(
            shownStages.map((stage) => stage.movements),
            GROUP_CAP,
          )
        : listOrder === "transport"
          ? hiddenIn(
              shownTransportGroups.map((group) => group.rows),
              GROUP_CAP,
            )
          : listOrder === "cause"
            ? hiddenIn(
                shownCauseGroups.map((group) => group.movements),
                GROUP_CAP,
              )
            : hiddenIn([shownByWait], LIST_CAP);
  // Audit four #31: the drawer's kit pager steps through the worklist in the order it shows, folded
  // rows included. A step replaces the open movement in history, so Back still closes the drawer.
  const pagerMovements: Movement[] =
    boardTab === "resolved"
      ? shownClosedToday
      : listOrder === "stands"
        ? shownStages.flatMap((stage) => stage.movements)
        : listOrder === "transport"
          ? shownTransportGroups.flatMap((group) => group.rows)
          : listOrder === "cause"
            ? shownCauseGroups.flatMap((group) => group.movements)
            : shownByWait;
  const pagerIndex = detailId === null ? -1 : pagerMovements.findIndex((movement) => movement.id === detailId);
  const detailPager =
    pagerIndex < 0 || pagerMovements.length < 2
      ? undefined
      : {
          index: pagerIndex,
          total: pagerMovements.length,
          noun: "movement",
          onStep: (delta: -1 | 1) => {
            const next = pagerMovements[(pagerIndex + delta + pagerMovements.length) % pagerMovements.length];
            if (!next) return;
            setDetailId(next.id);
            rememberReturnRow(MOVEMENTS_ROUTE, next.id);
            if (typeof window !== "undefined" && window.history.state?.wardMovementDetail) {
              window.history.replaceState({ ...window.history.state, wardMovementDetail: next.id }, "");
            }
          },
        };
  const worklistListTotal = boardTab === "resolved" ? shownClosedToday.length : stageMovements.length;
  // Review fix (5 Dec 2026): a search nothing matches says so once, in the list ("No movement matches ...
  // Clear search"); the column heads and the "0 match" foot are not drawn over an empty list.
  const searchNoMatch = matchesSearch !== null && worklistListTotal === 0;
  const worklistFootText = matchesSearch
    ? `${worklistListTotal} match “${search.trim()}”`
    : boardTab === "resolved"
      ? "Resolved today, most recent first"
      : listOrder === "stands"
        ? "Grouped by stage, tier then wait"
        : listOrder === "transport"
          ? "Grouped by transport, longest wait first"
          : listOrder === "cause"
            ? "Grouped by cause, longest wait first"
            : "Longest wait first";
  // The worklist head's meta: what the list holds now. The All tab also lists closed movements, so it
  // gives both figures (audit, 17 Nov 2026); a stage filter names its open movements only.
  // FLOW-1: a ward's accepted referral with no bed pulled yet has no movement, but Home lists it, so
  // the open counts include it, in the same service scope as the rows above.
  const acceptedNotPulledItems = acceptedNotPulled(acceptedReferralsAwaitingPull(referrals, units, movements));
  const acceptedNotPulledAll = acceptedNotPulledItems.length;
  const acceptedNotPulledCount = acceptedNotPulledItems.filter(
    (item) => service === null || referralBelongsToService(item.referral, service, units),
  ).length;
  const worklistOpenCount = worklistMovements.filter(isOpen).length + acceptedNotPulledCount;
  const worklistHeadMeta =
    boardTab === "resolved" ? (
      `${worklistClosedToday.length} resolved today`
    ) : stageFilter !== null ? (
      `${stageMovements.length} open at this stage`
    ) : acceptedNotPulledCount > 0 ? (
      // V2-46 (13 Dec 2026 audit): the sentence moved off the toolbar into an ⓘ beside the title.
      <>
        <InfoTip about="accepted referrals in the count">{acceptedNotPulledNote(acceptedNotPulledCount)}</InfoTip>
        {/* Review note (13 Dec 2026): the Home link sits beside the tip, not inside its portal, so it
            stays in the page's tab order. */}
        {canOpenHref(WARD_HOME_HREF) ? (
          <>
            {" "}
            <Link href={WARD_HOME_HREF}>Pull the bed from Home</Link>
          </>
        ) : null}
      </>
    ) : undefined;
  const renderRow = (movement: Movement) => (
    <StageRow
      key={movement.id}
      movement={movement}
      now={now}
      units={units}
      referrals={referrals}
      patients={patients}
      accessTargetMinutes={accessTarget}
      reveal={reveal}
      consumeReveal={consumeReveal}
      onOpenDetail={openDetail}
      onFocusMovement={setFocusMovementId}
      marked={isMarked(movement)}
      selected={detailId === movement.id}
    />
  );

  /**
   * D-d (Ward Lead's decisions, 2026-09-17, amending build plan §2 after an Opus adversarial
   * review, R1): a jump link that targets a movement OUTSIDE the scoped worklist must never
   * silently do nothing. `revealMovement` below only scrolls to a row inside `worklistStages`, and
   * a movement the chosen service excludes has no row there — so a click on "Find WF-xxx in
   * worklist" or a stage-summary link for such a movement would read as broken, the exact shape of
   * defect this repository's own `dead-code-deletion`/wiring rules exist to catch for a BUTTON;
   * this is the same failure one layer up, where the button works but its target is scoped away.
   *
   * This opens that movement's own drawer instead — the one surface on this screen that already
   * shows a movement regardless of scope — and announces exactly why the worklist itself did not
   * move, per the exact §D-d sentence. `movements` here is the whole, unscoped population (from
   * `useWardFlow()`), so the lookup always finds a real movement whether or not it is in scope.
   */
  function jumpToMovement(movementId: string, byStage = false) {
    if (service !== null && isInServiceScope !== null) {
      const target = movements.find((candidate) => candidate.id === movementId);
      if (target !== undefined && !isInServiceScope(target)) {
        openDetail(movementId);
        announceToWardShell(`This patient is outside ${service}. Show all services to see it in the list.`);
        return;
      }
    }
    revealMovement(movementId, byStage);
  }

  const arrivedMovements = closedToday.filter((m) => m.closure?.outcome === "arrived");
  const didNotProceedMovements = closedToday.filter((m) => m.closure?.outcome === "did_not_proceed");

  // The coordinator's own queue of next steps (the hero's act row; page tops, 9 Nov 2026).
  const myQueue = byLongestWait(
    openMovements.filter(
      (movement) =>
        movementPresentation(movement, sender.movementFor(movement)).kind === "record" &&
        isCoordinatorStep(movementNextStep(movement)),
    ),
    now,
    thresholds,
  ); // Wait order only (Audit 1, Josh 20 Oct 2026, D-71): flags and tier never move a row.
  const queueWords = coordinatorQueueWords(myQueue.length, coordinatorDesk);
  // Phone nav cards: who is inbound to a ward, and the ranked ED to ward corridors.
  const phoneInbound = openMovements.filter((movement) => movement.acceptedUnitId);
  const phoneInboundWards = new Set(phoneInbound.map((movement) => movement.acceptedUnitId)).size;
  const phoneCorridors = rankCorridorPairs(corridors);
  // The live transport legs: the side card's feed on the larger screen, a sheet on phone.
  // Movements redesign (1 Nov 2026): the legs grouped by where they stand, on the road first, so
  // each row needs no status chip of its own. The route is short ("SCGH ED → BTY Adult Secure");
  // the provider is in the row's title and the record.
  // Simplification mock-up (26 Nov 2026): one compact Sort control on the list head (a kit menu) in
  // place of the Arrange row. While a stage is chosen, Stage is not offered: the list is one stage.
  const sortOptions = (
    [
      { id: "stands", label: "Stage", description: "By where it stands" },
      { id: "transport", label: "Transport", description: "By transport leg, and what has none" },
      { id: "wait", label: "Longest wait", description: "By how long it has waited" },
    ] as const
  ).filter((option) => stageFilter === null || option.id !== "stands");
  const sortLabel = { stands: "Stage", transport: "Transport", wait: "Longest wait", cause: "Hold-up" }[listOrder];
  const sortMenu = (
    <Menu
      label="Sort the list"
      align="end"
      items={sortOptions.map((option) => ({
        id: option.id,
        label: option.label,
        meta: option.description,
        checkable: "radio" as const,
        checked: listOrder === option.id,
        onSelect: () => startTransition(() => setOrder(option.id)),
      }))}
      trigger={(props) => (
        <Button {...props} variant="sec" icon={ArrowDownWideNarrow} data-testid="ward-movements-sort">
          {`Sort: ${sortLabel}`}
        </Button>
      )}
    />
  );
  // Phone: the same choice inside the Filter sheet, as a radio row.
  const arrangeGroup = (
    <RadioGroup className={styles.orderBar} aria-label="Sort">
      <span className={styles.orderLegend} aria-hidden="true">
        Sort
      </span>
      {sortOptions.map((option) => (
        <button
          key={option.id}
          type="button"
          role="radio"
          aria-checked={listOrder === option.id}
          title={option.description}
          className={styles.orderBtn}
          onClick={() => startTransition(() => setOrder(option.id))}
        >
          <span>{option.label}</span>
        </button>
      ))}
    </RadioGroup>
  );
  const transportFeed = (onPicked?: () => void) => (
    <TransportFeed
      legs={legs}
      now={now}
      units={units}
      patients={patients}
      referrals={referrals}
      detailId={detailId}
      onPicked={onPicked}
      // Josh's Note 7 (8 Nov 2026): opening a patient's drawer keeps the page where it is. It no
      // longer scrolls the worklist row into view, which threw the reader back to the top.
      onOpen={openDetail}
      onCheckIn={setCheckInId}
    />
  );
  // Stress test (3 Nov 2026): one Shape of the day, in the desk aside and in a phone sheet.
  const shapeOfDay = (
    <ShapeOfTheDay
      arrivedMovements={arrivedMovements}
      closedMovements={closedMovements}
      closedToday={closedToday}
      didNotProceedMovements={didNotProceedMovements}
      isInServiceScope={isInServiceScope}
      jumpToMovement={jumpToMovement}
      legs={legs}
      noTransportRecord={noTransportRecord}
      now={now}
      openDetail={openDetail}
      openMovements={openMovements}
      openStages={openStages}
      patients={patients}
      referrals={referrals}
      setShapeTab={setShapeTab}
      onShowPeople={setPeopleList}
      shapeTab={shapeTab}
      unacceptedTransport={unacceptedTransport}
      units={units}
      waitingMovements={waitingMovements}
    />
  );
  // The one search field. S3 (D-375): it filters; the hero highlights still only mark (9 Oct 2026 rule).
  const searchInput = (
    <TextInput
      type="search"
      icon={Search}
      value={search}
      onChange={(event) => {
        setSearch(event.target.value);
        setHighlight(null);
      }}
      onClear={() => setSearch("")}
      placeholder="Name, UMRN or ED"
      aria-label="Find movements by name, UMRN or ED"
      boxClassName={flow.search}
    />
  );
  function openFromHero(id: string) {
    const target = movements.find((candidate) => candidate.id === id);
    if (target !== undefined && isInServiceScope !== null && !isInServiceScope(target)) {
      jumpToMovement(id);
      return;
    }
    // Note 7: the drawer opens in place; the page does not jump to the worklist row.
    openDetail(id);
  }

  // Community clinician desk: with no journey at all, one honest panel instead of empty boards.
  if (community && teamName && movements.length === 0) return <CommunityNoJourneys teamName={teamName} />;

  return (
    <div
      className={styles.screen}
      data-testid="ward-movements-page"
      data-ward-design="third-edition"
      data-ward-rebuilt-screen="movements"
    >
      <main id="main-content" className={styles.main}>
        {/* v6 Movements (7 Oct 2026): the hero band carries the page's figures; the h1 stays for
            assistive technology and the tests that pin it. */}
        <h1 className="sr-only">Movements</h1>

        {/*
          D-f (Ward Lead's decisions, 2026-09-17, amending build plan §2 after an Opus adversarial
          review, R1): the scope bar moves to the TOP of the page, and the "not these figures"
          sentence moves to sit ABOVE the whole-network panels it is disclaiming (The day, Today's
          traffic, ...) — never on the narrowed worklist panel further down, where a reader who has
          already scrolled past the figures would read the caveat too late to matter. Kept as a
          standalone note rather than folded into "The day" panel's own `blurb`, so that panel's
          rendered content stays byte-identical whether or not a service is chosen — the property
          `tests/ward-movements-service-scope.dom.test.tsx` proves for every whole-network panel.
        */}
        {service ? (
          <>
            <WardServiceScopeBar
              service={service}
              shown={worklistMovements.length}
              total={movements.length}
              noun="movements"
              noRecordedServiceCount={noRecordedServiceCount}
              urgentOutside={{ count: urgentOutsideServiceCount }}
            />
            <p className={styles.worklistSubhead} data-testid="ward-movements-not-these-figures">
              {`The Service selector scopes the list below to ${service}, not these figures.`}
            </p>
          </>
        ) : null}

        <section className={styles.daySection} aria-label="The day" data-ward-primitive="panel">
          <Hero
            className={cx(styles.dayHero, pageTop.hero, folderTabClasses.hero)}
            // Page tops (Josh, 9 Nov 2026): one plain title, no eyebrow; the community desk names its
            // team in the title.
            title={
              <>
                {community && teamName ? `${teamName} movements` : "Movements"}{" "}
                <span className={pageTop.titleSoft}>in progress</span>
              </>
            }
            aside={<LiveChip state="live" onHero />}
          >
            <HeroTop
              testId="movements-top"
              // A figure highlights its rows in the worklist; nothing is hidden. The open count is
              // the old title's figure; "on the road or booked" stays a desktop figure.
              figures={
                <HeroFigures
                  label="Highlight movements"
                  items={[
                    {
                      id: "open",
                      value: openMovements.length + acceptedNotPulledAll,
                      label: "Open, any origin",
                      testId: "movements-day-metric",
                    },
                    ...highlightOptions
                      .filter((option) => option.id !== "over")
                      .map((option) => ({
                        id: option.id,
                        value: openMovements.filter(option.test).length,
                        label: option.id === "tier1" ? option.label : option.label.toLowerCase(),
                        onClick: () => showFigure(option),
                        testId: "movements-day-metric",
                      })),
                    ...(isPhone
                      ? []
                      : [
                          {
                            id: "road",
                            // Booked or moving only: arrived and cancelled legs are not on the road or booked.
                            value: counts.Accepted + counts["En route"] + counts.Collected,
                            label: "on the road or booked",
                            testId: "movements-day-metric",
                          },
                        ]),
                  ]}
                />
              }
              act={
                myQueue[0] && !community ? (
                  <HeroAct
                    tone="warning"
                    testId="movements-queue"
                    // U4 (friction review, 30 Nov 2026): only the coordinator's desk calls it "your queue".
                    title={queueWords.title}
                    // Live walk 16 Nov 2026: one line on why this differs from the open count.
                    sub={queueWords.sub}
                    action={{
                      label: queueWords.action,
                      phoneLabel: "Next",
                      onClick: () => openFromHero(myQueue[0].id),
                      testId: "movements-next-in-queue",
                    }}
                  />
                ) : undefined
              }
              chips={
                <HeroQuickChips
                  label="Movement tools"
                  items={[
                    ...(community || !canOpenHref("/bedchart/transport/officer")
                      ? []
                      : [
                          isPhone
                            ? {
                                id: "transport",
                                label: "Transport",
                                icon: <Ambulance {...CHIP_ICON} />,
                                onClick: () => startTransition(() => setPhoneSheet("transport")),
                              }
                            : {
                                id: "transport",
                                label: "Transport",
                                icon: <Ambulance {...CHIP_ICON} />,
                                href: "/bedchart/transport/officer",
                              },
                        ]),
                    {
                      id: "find",
                      label: "Find a bed",
                      icon: <SearchCheck {...CHIP_ICON} />,
                      onClick: () => requestToolsTool("bed-finder", focusedElement()),
                    },
                    // Final look (26 Nov 2026): no Corridors chip at any size. A laptop has the traffic
                    // panel under the hero; a phone opens corridors from the list's own nav row.
                  ]}
                />
              }
              // Page tops (v6 mock-up, QA 10 Nov 2026): each stage's count and longest wait, the same
              // figures and wait colours as the Stages strip below (StagePipeline).
              // D-265 (18 Nov 2026): on a tablet or laptop the stage cards under the tabs carry these
              // counts, so the band shows on a phone only, where the cards are not drawn.
              band={
                isPhone ? (
                  <HeroBand
                    title="Stages"
                    aside="longest wait"
                    testId="movements-stage-band"
                    // V2-49 (D-436): the six stages as a 3 x 2 grid, so the whole pipeline shows.
                    fitPhone
                    phoneColumns={3}
                    cells={openStages
                      .filter((stage) => stage.id !== "arrived")
                      .map((stage) => {
                        // Item 2c (D-296): the longest leaves out anyone with no ED arrival recorded.
                        const wait = longestInEd(stage.movements, now);
                        return {
                          id: stage.id,
                          label: STAGE_SHORT[stage.id],
                          value: stage.movements.length,
                          // The visible words name the cell (axe label-content-name-mismatch): short stage
                          // name, count and longest wait; aria-pressed says the filter is on.
                          // Simplification mock-up: as on the laptop's stage rail, a cell filters the list.
                          pressed: stageFilter === stage.id,
                          onClick: () => toggleStage(stage.id),
                          sub:
                            wait !== undefined
                              ? durMinutes(wait)
                              : stage.movements.length === 0
                                ? "none waiting"
                                : ED_ARRIVAL_NOT_RECORDED,
                          subTone:
                            wait === undefined
                              ? undefined
                              : wait >= accessTarget
                                ? ("danger" as const)
                                : wait >= ED_SEVERE_PRESSURE_WAIT_MINUTES
                                  ? ("warning" as const)
                                  : undefined,
                        };
                      })}
                  />
                ) : undefined
              }
            />
          </Hero>

          {/* Page tops (Josh, 9 Nov 2026): the worklist's Open and Resolved today tabs sit under the
              hero as the page's folder tabs (phone and tablet) or underline tabs (desktop). */}
          <FolderTabs label="Movement worklist views" value={boardTab} testId="movements-tabs">
            <div className={cx(styles.folderSwitch, folderTabClasses.switch)} role="tablist" aria-label="Movements">
              {(
                [
                  { id: "every", label: "Open", count: worklistOpenCount },
                  { id: "resolved", label: "Resolved today", count: worklistClosedToday.length },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  id={`movements-tab-${tab.id}`}
                  aria-controls={boardTab === tab.id ? `movements-pane-${tab.id}` : undefined}
                  aria-selected={boardTab === tab.id}
                  tabIndex={boardTab === tab.id ? 0 : -1}
                  onClick={() => {
                    keyboardTabFocus.current = null;
                    startTransition(() => setBoardTab(tab.id));
                  }}
                  onKeyDown={(event) => {
                    let next: "every" | "resolved";
                    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
                      next = tab.id === "every" ? "resolved" : "every";
                    } else if (event.key === "Home") next = "every";
                    else if (event.key === "End") next = "resolved";
                    else return;
                    event.preventDefault();
                    // Selection is unchanged (Home on the first tab, End on the last): the tab is
                    // already focused and no commit follows, so there is nothing to wait for.
                    keyboardTabFocus.current = next === boardTab ? null : next;
                    startTransition(() => setBoardTab(next));
                  }}
                >
                  {/* Absence and zero (rule 2): "none", never a bare "0" — the same wording every
                      other count on these screens uses, and a ruling rather than a default. */}
                  <span>{tab.label}</span> <span>{tab.count === 0 ? "none" : tab.count}</span>
                </button>
              ))}
            </div>
          </FolderTabs>

          {/* Redesign (31 Oct 2026): one stage pipeline under the hero on a tablet or laptop, each
              stage with its count and longest wait. Phone (v10): the stage chips sit on the canvas
              under the band, number first. */}
          {isPhone ? null : (
            <StagePipeline
              stages={openStages.filter((stage) => stage.id !== "arrived")}
              now={now}
              accessTarget={accessTarget}
              selected={stageFilter}
              onToggle={toggleStage}
            />
          )}
        </section>

        {/* Simplification mock-up (26 Nov 2026): the 48-hour graph shows here only when ticked in the
            worklist's tools menu; otherwise no heading row sits between the stages and the list. */}
        {isPhone || trafficView !== "graph" ? null : (
          <section
            id="movements-traffic"
            className={cx(styles.trafficPanel, styles.trafficFullNames)}
            aria-label="Today’s traffic"
            data-ward-primitive="panel"
          >
            <MovementsTimelineSwitch
              summary={`${activeCorridorCount} active ${activeCorridorCount === 1 ? "corridor" : "corridors"}`}
            >
              <MovementHorizonGantt
                lanes={horizonLanes}
                corridors={corridors}
                refusedCorridors={refusedCorridors}
                units={units}
                now={now}
                selectedMovementId={detailId}
                onSelectMovement={openDetail /* Note 7: opens in place, no scroll */}
                onShowCorridor={(corridor) => setPeopleList(corridorPeople(corridor, movements, units, now))}
              />
            </MovementsTimelineSwitch>
          </section>
        )}

        {/* D-265 (18 Nov 2026): the worklist comes before Transport now on a tablet or laptop. */}
        <div className={cx(styles.columns, flow.layout, !isPhone && styles.tableFirst)}>
          <aside className={styles.secondary} aria-label="Movement details">
            {/* Movements redesign (1 Nov 2026, Q102): no separate Tier 1 card. The hero's Tier 1
                count highlights those rows in the worklist, so the side column has one job. */}
            {/* Transport and Shape of the day share one panel. The corner toggle swaps the view;
                the region name follows whichever view is showing. The transport count stays off
                the header: the bar caption already says how many legs are booked or moving. */}
            {/* The region keeps its longer name, "Transport right now", which tests and earlier
                readers know it by; the visible title is the mockup's shorter "Transport now". */}
            <Card
              aria-label={sideView === "transport" ? "Transport right now" : "Shape of the day"}
              data-ward-primitive="panel"
              className={styles.sideCard}
            >
              <CardHead
                icon={sideView === "transport" ? Ambulance : ChartColumn}
                title={sideView === "transport" ? "Transport now" : "Shape of the day"}
                meta={
                  sideView === "shape"
                    ? shapeTab === "resolved"
                      ? `${closedToday.length} resolved today`
                      : `${openMovements.length} open`
                    : undefined
                }
                action={
                  <div className={styles.sideViewToggle} role="group" aria-label="Movement side view">
                    <button
                      type="button"
                      aria-pressed={sideView === "transport"}
                      onClick={() => startTransition(() => setSideView("transport"))}
                      aria-label="Transport now"
                      title="Transport now"
                    >
                      <Ambulance size={14} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      aria-pressed={sideView === "shape"}
                      onClick={() => startTransition(() => setSideView("shape"))}
                      aria-label="Shape of the day"
                      title="Shape of the day"
                    >
                      <ChartColumn size={14} aria-hidden="true" />
                    </button>
                  </div>
                }
              />
              {sideView === "transport" ? (
                <>
                  {/* Movements redesign (1 Nov 2026): four plain tiles in place of the stretched bar,
                      each a count over its words, so the card reads at a glance. */}
                  <TransportTiles legs={legs} withoutTransport={withoutTransportList} onShow={setPeopleList} />
                  {legs.length === 0 ? (
                    <p className={styles.absent}>No transport leg is booked or moving right now.</p>
                  ) : (
                    <div className={styles.transportWidget}>{transportFeed()}</div>
                  )}
                </>
              ) : (
                shapeOfDay
              )}
            </Card>
          </aside>

          <div className={styles.primary}>
            {/* D-f: the scope bar and its "not these figures" sentence moved to the top of the
                page (see the comment beside the header above) — never here, on the panel they were
                disclaiming. */}
            <Card
              id="movement-worklist"
              aria-label="Movement worklist"
              data-ward-primitive="panel"
              className={cx(styles.wlCard, styles.wlWrapRows)}
            >
              {/* Simplification mock-up (26 Nov 2026): on a tablet or laptop one head carries the list's
                  name and size, the stage it is filtered to, Sort, search and one tools menu (traffic
                  graph, Print, Export). The phone drops this head and keeps its own toolbar. */}
              {isPhone ? null : (
                <CardHead
                  icon={ArrowRightLeft}
                  title="Movement worklist"
                  meta={worklistHeadMeta}
                  className={flow.wlHead}
                  action={
                    <>
                      {stageFilterLabel !== null && boardTab === "every" ? (
                        <AppliedFilter
                          onRemove={() => startTransition(() => setStageFilter(null))}
                          removeLabel={`Show every stage, not only ${stageFilterLabel}`}
                        >
                          {stageFilterLabel}
                        </AppliedFilter>
                      ) : null}
                      {highlightLabel !== null && matchesSearch === null ? (
                        <button
                          type="button"
                          className={flow.highlightNote}
                          aria-pressed="true"
                          onClick={() => setHighlight(null)}
                          title="Clear the highlight. Highlights never hide a row."
                        >
                          {highlightLabel} · {markedTotal ?? 0} highlighted
                          <span className="sr-only">, clear</span>
                          <X size={14} aria-hidden="true" />
                        </button>
                      ) : null}
                      {/* D-265: the Graph or Table switch stays one tap away on the list head, remembered
                          on this device, opening on Table. */}
                      <Segmented
                        label="Show today’s traffic as"
                        items={[
                          { id: "graph", label: "Graph" },
                          { id: "table", label: "Table" },
                        ]}
                        value={trafficView}
                        onChange={setTrafficView}
                      />
                      {boardTab === "every" ? sortMenu : null}
                      {searchInput}
                      <MovementsListMenu
                        {...{ patients, referrals, units, now, dayZero, resolved: boardTab === "resolved" }}
                        movements={boardTab === "resolved" ? worklistClosedToday : stageMovements}
                        disabled={(boardTab === "resolved" ? worklistClosedToday : stageMovements).length === 0}
                        share
                        named
                      />
                    </>
                  }
                />
              )}
              {isPhone ? (
                <div className={flow.toolbar}>
                  {/* Phone audit (1 Nov 2026): Sort folds into one Filter button, as on ED, so the first
                      movement sits higher. Sorting only reorders; no row is hidden. */}
                  {boardTab === "every" ? (
                    <PhoneFilterFold
                      count={listOrder === "stands" ? 0 : 1}
                      title="Sort the list"
                      description="Every movement stays on the list."
                      data-testid="ward-movements-arrange-fold"
                    >
                      {arrangeGroup}
                    </PhoneFilterFold>
                  ) : null}
                  <span className={flow.toolbarSpacer} />
                  {stageFilterLabel !== null && boardTab === "every" ? (
                    <AppliedFilter
                      className={flow.highlightNote}
                      onRemove={() => startTransition(() => setStageFilter(null))}
                      removeLabel={`Show every stage, not only ${stageFilterLabel}`}
                    >
                      {stageFilterLabel}
                    </AppliedFilter>
                  ) : highlightLabel !== null && matchesSearch === null ? (
                    <button
                      type="button"
                      className={flow.highlightNote}
                      aria-pressed="true"
                      onClick={() => setHighlight(null)}
                      title="Clear the highlight. Highlights never hide a row."
                    >
                      {highlightLabel} · {markedTotal ?? 0} highlighted
                      <span className="sr-only">, clear</span>
                      <X size={14} aria-hidden="true" />
                    </button>
                  ) : null}
                  {searchInput}
                  <MovementsListMenu
                    share
                    {...{ patients, referrals, units, now, dayZero, resolved: boardTab === "resolved" }}
                    movements={boardTab === "resolved" ? worklistClosedToday : stageMovements}
                    disabled={(boardTab === "resolved" ? worklistClosedToday : stageMovements).length === 0}
                  />
                </div>
              ) : null}

              {/* Column heads for the rows below. The rows are list items, so these are a visual
                  guide only; each row names its own cells for assistive technology. Simplification
                  mock-up: five columns. The tier badge sits beside the patient, and "What happens next"
                  leads with the next step and carries the hold-up as its quiet line. */}
              {searchNoMatch ? null : (
                <div className={cx(flow.grid, flow.columns)} aria-hidden="true">
                  <span>Tier</span>
                  <span>Patient</span>
                  <span>Route</span>
                  <span>{boardTab === "resolved" ? "Outcome" : "Why waiting"}</span>
                  <span>Legal</span>
                  <span className={flow.columnEnd}>{boardTab === "resolved" ? "Took" : "Waited"}</span>
                  <span className={flow.columnEnd}>{boardTab === "resolved" ? "Closed" : "Next step"}</span>
                  <span />
                </div>
              )}

              {boardTab === "every" ? (
                <div role="tabpanel" id="movements-pane-every" aria-labelledby="movements-tab-every">
                  <div className={styles.movementListBody} tabIndex={0} role="region" aria-label="Movement records">
                    {searchedTotal === 0 ? (
                      <p className={styles.absent}>
                        No movement matches “{search.trim()}”.{" "}
                        <button type="button" className={styles.clearSearch} onClick={() => setSearch("")}>
                          Clear search
                        </button>
                      </p>
                    ) : null}
                    {listOrder === "cause"
                      ? shownCauseGroups.map((group) => (
                          <div key={group.key} className={styles.stageBlock}>
                            <div className={styles.causeGroupHeading} data-sev={group.sev}>
                              <h3 className={styles.causeGroupTitle}>{group.title}</h3>
                              {group.mark ? <span className={styles.causeGroupMark}>{group.mark}</span> : null}
                              {group.note ? <p className={styles.causeGroupNote}>{group.note}</p> : null}
                              <span className={styles.causeGroupCount}>{group.movements.length}</span>
                            </div>
                            <WardRecordList>{capRows(group.movements, GROUP_CAP).map(renderRow)}</WardRecordList>
                          </div>
                        ))
                      : null}
                    {listOrder === "stands"
                      ? shownStages.map((stage) => {
                          if (stage.movements.length === 0) {
                            if (matchesSearch !== null || isPhone) return null;
                            return (
                              <div key={stage.id} className={styles.stageBlock}>
                                <div className={styles.emptyStage}>
                                  <h3 className={styles.emptyStageTitle}>{stageGroupLabel(stage.id)}</h3>
                                  <p className={styles.absent}>No movements at this stage{inServiceSuffix(service)}.</p>
                                </div>
                              </div>
                            );
                          }
                          const rows = groupRows(stage.id, stage.movements);
                          return (
                            <div key={stage.id} className={styles.stageBlock}>
                              {isPhone ? (
                                <PhoneGroupHeading
                                  id={stage.id}
                                  title={stageGroupLabel(stage.id)}
                                  people={stage.movements.length}
                                  longestMinutes={longestInEd(stage.movements, now)}
                                  open={openPhoneGroups.has(stage.id)}
                                  onToggle={() => togglePhoneGroup(stage.id)}
                                />
                              ) : (
                                <WardGroupHeading
                                  title={stageGroupLabel(stage.id)}
                                  people={stage.movements.length}
                                  note={moreNote(stage.movements.length - rows.length)}
                                />
                              )}
                              {rows.length > 0 ? <WardRecordList>{rows.map(renderRow)}</WardRecordList> : null}
                              {phoneMoreRow(stage.id, stage.movements.length, rows.length)}
                            </div>
                          );
                        })
                      : null}

                    {listOrder === "transport"
                      ? shownTransportGroups.map((group) => {
                          if (group.rows.length === 0) {
                            if (matchesSearch !== null || isPhone) return null;
                            return (
                              <div key={group.id} className={styles.stageBlock}>
                                <div className={styles.emptyStage}>
                                  <h3 className={styles.emptyStageTitle}>{group.title}</h3>
                                  <p className={styles.absent}>
                                    No movement is in this group right now{inServiceSuffix(service)}.
                                  </p>
                                </div>
                              </div>
                            );
                          }
                          const rows = groupRows(group.id, group.rows);
                          return (
                            <div key={group.id} className={styles.stageBlock}>
                              {isPhone ? (
                                <PhoneGroupHeading
                                  id={group.id}
                                  title={group.title}
                                  people={group.rows.length}
                                  open={openPhoneGroups.has(group.id)}
                                  onToggle={() => togglePhoneGroup(group.id)}
                                />
                              ) : (
                                <WardGroupHeading
                                  title={group.title}
                                  people={group.rows.length}
                                  note={moreNote(group.rows.length - rows.length)}
                                />
                              )}
                              {rows.length > 0 ? <WardRecordList>{rows.map(renderRow)}</WardRecordList> : null}
                              {phoneMoreRow(group.id, group.rows.length, rows.length)}
                            </div>
                          );
                        })
                      : null}

                    {listOrder === "wait" &&
                    shownByWait.length === 0 &&
                    stageFilterLabel !== null &&
                    matchesSearch === null ? (
                      <p className={styles.absent}>
                        No open movement is at {stageFilterLabel} right now{inServiceSuffix(service)}.
                      </p>
                    ) : null}
                    {listOrder === "wait" && shownByWait.length > 0 ? (
                      <div className={styles.stageBlock}>
                        {/* `byLongestWait` measures a closed movement to its CLOSURE, not to now — the
                          row beside it renders a frozen clock, and an order computed from a running
                          one would contradict the number the reader can see. */}
                        <WardGroupHeading
                          title={
                            stageFilterLabel === null ? "Longest wait first" : `${stageFilterLabel}, longest wait first`
                          }
                          people={shownByWait.length}
                          note={moreNote(shownByWait.length - capRows(shownByWait, LIST_CAP).length)}
                        />
                        <WardRecordList>{capRows(shownByWait, LIST_CAP).map(renderRow)}</WardRecordList>
                      </div>
                    ) : null}
                  </div>
                </div>
              ) : (
                <div role="tabpanel" id="movements-pane-resolved" aria-labelledby="movements-tab-resolved">
                  <div
                    className={styles.movementListBody}
                    tabIndex={0}
                    role="region"
                    aria-label="Resolved movement records"
                  >
                    {worklistClosedToday.length === 0 ? (
                      <p className={styles.absent}>No movement has resolved today{inServiceSuffix(service)}.</p>
                    ) : (
                      <>
                        {matchesSearch !== null && shownClosedToday.length === 0 ? (
                          <p className={styles.absent}>
                            No resolved movement matches “{search.trim()}”.{" "}
                            <button type="button" className={styles.clearSearch} onClick={() => setSearch("")}>
                              Clear search
                            </button>
                          </p>
                        ) : null}
                        <WardRecordList>{capRows(shownClosedToday, LIST_CAP).map(renderRow)}</WardRecordList>
                      </>
                    )}
                  </div>
                </div>
              )}

              <div className={styles.wlFoot} hidden={searchNoMatch}>
                <span className={styles.wlFootText}>{worklistFootText}</span>
                {matchesSearch === null && (hiddenRowCount > 0 || showAll) ? (
                  <button
                    type="button"
                    className={buttonClass({ variant: "ghost", size: "sm" })}
                    aria-expanded={showAll}
                    aria-controls={boardTab === "every" ? "movements-pane-every" : "movements-pane-resolved"}
                    onClick={() => {
                      // Show fewer folds every list back, phone groups opened with "Show N more" too.
                      if (showAll) setPhoneFullGroups(new Set());
                      setShowAll(!showAll);
                    }}
                  >
                    {showAll ? "Show fewer" : `Show all ${worklistListTotal}`}
                  </button>
                ) : null}
              </div>
            </Card>
          </div>
        </div>

        {/* Phone audit (1 Nov 2026): the three link cards sit after the list, so the first movement
            is near the top. */}
        {isPhone ? (
          <MovementsPhoneNav
            activeCorridorCount={activeCorridorCount}
            corridors={corridors}
            detailId={detailId}
            horizonLanes={horizonLanes}
            legs={legs}
            now={now}
            openDetail={openDetail}
            phoneArrivalsTimeline={phoneArrivalsTimeline}
            phoneCorridors={phoneCorridors}
            phoneInbound={phoneInbound}
            phoneInboundWards={phoneInboundWards}
            phoneSheet={phoneSheet}
            refusedCorridors={refusedCorridors}
            revealMovement={revealMovement}
            setPhoneArrivalsTimeline={setPhoneArrivalsTimeline}
            setPhoneSheet={setPhoneSheet}
            transportFeed={transportFeed}
            shapeOfDay={shapeOfDay}
            closedTodayCount={closedToday.length}
            units={units}
            withoutTransport={withoutTransport}
          />
        ) : null}

        <WardPrototypeFooter
          testId="ward-movements-governance"
          note="Patient movements, transport legs and departments are invented · Not approved for clinical use"
        />
        <MovementPeopleSheet
          list={peopleList}
          now={now}
          units={units}
          patients={patients}
          referrals={referrals}
          onClose={() => setPeopleList(null)}
          onOpenMovement={(id) => {
            setPeopleList(null);
            // D-d holds here too: a patient outside the chosen service opens, and the reason is said.
            const target = movements.find((candidate) => candidate.id === id);
            if (service !== null && isInServiceScope !== null && target && !isInServiceScope(target)) {
              announceToWardShell(`This patient is outside ${service}. Show all services to see it in the list.`);
            }
            openDetail(id);
          }}
        />
        <MovementDrawer
          // P2 item 4 (2026-09-17 review): remounts on every patient change, so a reason chosen
          // for one patient's urgent-flag picker cannot survive into another's — see
          // MovementDrawer's own `urgentFlagReason` local state.
          key={detailId ?? "none"}
          movement={movements.find((candidate) => candidate.id === detailId)}
          now={now}
          units={units}
          referrals={referrals}
          patients={patients}
          edAccessTargetMinutes={configuration.edAccessTargetMinutes}
          dispatch={dispatch}
          onClose={closeDetail}
          pager={detailPager}
          onFocusMovement={setFocusMovementId}
          // Audit four item 11: the phone sheet's Check in opens the same Check in drawer as the row.
          onCheckIn={(id) => {
            closeDetail();
            setCheckInId(id);
          }}
        />
        {checkInId ? (
          <MovementCheckInDrawer key={checkInId} movementId={checkInId} now={now} onClose={() => setCheckInId(null)} />
        ) : null}
      </main>
    </div>
  );
}
