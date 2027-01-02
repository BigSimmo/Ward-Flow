import { useWardRecordActors } from "@/components/ward-management/shell/ward-access";
import { useAddressFilter, useAddressSeed, useAddressTab } from "@/components/ward-management/ward-url-state";
import { wardScrollBehavior } from "@/components/ward-management/ward-scroll";
import { useEffect, useRef, useState } from "react";
import { hasOpenSheet } from "@/components/wf/sheet-focus";
import { formatSheetMoment } from "@/components/ward-management/ward-clock";
import { MINUTES_PER_DAY } from "@/components/ward-management/ward-clock";
import {
  LEAVING_DESTINATIONS,
  endedInWardTransfer,
  type LeavingDestination,
} from "@/components/ward-management/ward-admissions";
import { announceToWardShell } from "@/components/ward-management/shell/ward-live-region";
import type { DischargeRecord, DischargeOpenHandle } from "@/components/ward-management/ward-discharge-records";
import { useWardFlowClock, useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { useUndoableStep } from "@/components/ward-management/use-undoable-step";
import { sortDueFirst, type DueSortMode } from "@/components/ward-management/ward-due-sort";
import type { BedRelease } from "@/components/ward-management/ward-model";
import { activeCommunityTreatmentOrder } from "@/components/ward-management/ward-patients";
import { useIsPhone, useOptionalToast, type WfTone } from "@/components/wf";
import pageStyles from "./discharges-third-edition.module.css";
import {
  type GroupKey,
  GROUP_ORDER,
  groupDischarges,
  heldUpStaysWithoutRelease,
  unitLabel,
  healthServiceLabel,
  type Population,
  type WorkStatus,
  WORK_STATUS_LABELS,
  WORK_ORDER,
  recordStage,
  recordStatus,
  recordName,
  recordedMoment,
  BLOCKER_CATEGORIES,
  barrierCategory,
  barrierLabel,
  type Highlight,
  type TableView,
  matchesHighlight,
  stageTone,
} from "./discharge-board-model";
import { recordHoldUps, releaseHoldUps } from "./discharge-hold-ups";
import { copyTextToClipboard } from "@/components/ward-management/ward-clipboard";
import { rememberReturnRow, rowWithAttribute, useReturnedView, useReturnToPlace } from "../use-return-to-place";
import type { OnBehalfReasonId } from "../ward-on-behalf-reason";

const DISCHARGES_ROUTE = "/bedchart/discharges";
/**
 * What Back brings back (`use-return-to-place.ts`): the board's own fixed choices. Nothing typed is
 * kept, and neither is the open drawer — a return shows the list, not the record it was left from.
 */
type DischargesPlace = {
  population: Population;
  status: WorkStatus | "all";
  service: string;
  ward: string;
  identity: string;
  destination: string;
  blockerCategory: string;
  sortMode: DueSortMode;
  view: TableView;
  highlight: Highlight | null;
  phoneGroupsOpen: Partial<Record<GroupKey, boolean>>;
  phoneGroupsFolded: Partial<Record<GroupKey, boolean>>;
};
/** Either list's row: an admission record carries `data-record-key`, a bed release `data-release-id`. */
const boardRow = (id: string) =>
  rowWithAttribute("data-record-key", id, "tr") ?? rowWithAttribute("data-release-id", id, "tr");

/**
 * The discharge workspace's state, effects, derived lists and handlers, moved unchanged and in
 * their original order from `discharge-board.tsx`. The sections read the result as `s`.
 */
export function useDischargeWorkspaceState({ initialAdmissionId }: { initialAdmissionId?: string }) {
  const {
    bedReleases,
    units,
    patients,
    dayZero,
    readDischargeRecords,
    openDischargeRecord,
    readDischargeRecord,
    dispatch,
    recordWardDeparture,
    rejections,
    sessionAdopted,
  } = useWardFlowSelect(
    "bedReleases",
    "units",
    "patients",
    "dayZero",
    "readDischargeRecords",
    "openDischargeRecord",
    "readDischargeRecord",
    "dispatch",
    "recordWardDeparture",
    "rejections",
    "sessionAdopted",
  );
  const recordActors = useWardRecordActors();
  const recordActorFor = (unitId?: string) =>
    recordActors.find((actor) => actor.role === "ward" && actor.actingUnitId === unitId) ?? recordActors[0]!;
  const recordActor = recordActors[0]!;
  const toast = useOptionalToast();
  const now = useWardFlowClock();
  // Return to your place (usability item 3, 24 Oct 2026): null unless Back brought us here.
  const returned = useReturnedView<DischargesPlace>(DISCHARGES_ROUTE);
  const kept = (value: string | undefined, plain: string) => (value === plain ? undefined : value);
  useAddressSeed({
    pane: kept(returned?.population, "releases"),
    status: kept(returned?.status, "all"),
    service: kept(returned?.service, "all"),
    ward: kept(returned?.ward, "all"),
    to: kept(returned?.destination, "all"),
    order: kept(returned?.sortMode, "due-first"),
  });
  const [population, setPopulation] = useAddressTab<Population>("pane", ["releases", "records"], "releases");
  const [status, setStatus] = useAddressFilter<WorkStatus | "all">("status", ["all", ...WORK_ORDER], "all");
  const [service, setService] = useAddressFilter<string>("service", ["all", ...units.map(healthServiceLabel)], "all");
  const [ward, setWard] = useAddressFilter<string>("ward", ["all", ...units.map((unit) => unit.id)], "all");
  const [identity, setIdentity] = useState(returned?.identity ?? "all");
  const [destination, setDestination] = useAddressFilter<string>(
    "to",
    ["all", ...LEAVING_DESTINATIONS.map((entry) => entry.id)],
    "all",
  );
  // R5 review fix (5 Dec 2026): no control sets a barrier filter now, so one saved by an earlier build
  // is not restored (it would narrow the list with no way to see or lift it but Clear all).
  const [blockerCategory, setBlockerCategory] = useState<string>("all");
  // Card 28 (26 Dec 2026): Discharges go by date, so the most overdue lead until another order is chosen.
  const [sortMode, setSortMode] = useAddressFilter<DueSortMode>("order", ["default", "due-first"], "due-first");
  // D-80 item 17: a null handle is a coordinator's choice still waiting for its "on behalf of the
  // ward" reason; nothing is opened or logged until the reason is given (`openOnBehalf`).
  const [selected, setSelected] = useState<{ admissionId: string; handle: DischargeOpenHandle | null } | null>(null);
  const [releaseId, setReleaseId] = useState<string | null>(null);
  const [showUpdateDate, setShowUpdateDate] = useState(false);
  const [newTimeDraft, setNewTimeDraft] = useState<string>("");
  const [openError, setOpenError] = useState(false);
  const isPhone = useIsPhone();
  const [phoneChart, setPhoneChart] = useState<"days" | "barriers" | null>(null);
  // v10 phone: the filters sit one tap away behind the filter button beside Now and History.
  const [phoneFiltersOpen, setPhoneFiltersOpen] = useState(false);
  // v10 phone: a long group shows its first rows and a "Show N more" row, not every row.
  // v10 phone: the release sheet scrolls as one; transport and dossier open under it on request.
  const [phoneGroupsOpen, setPhoneGroupsOpen] = useState<Partial<Record<GroupKey, boolean>>>(
    returned?.phoneGroupsOpen ?? {},
  );
  // v10 phone: each group header folds its rows; "Discharged · 24h" starts folded.
  const [phoneGroupsFolded, setPhoneGroupsFolded] = useState<Partial<Record<GroupKey, boolean>>>(
    returned?.phoneGroupsFolded ?? { "discharged-today": true },
  );
  const [drawerTab, setDrawerTab] = useState<"milestones" | "barriers" | "dossier">("milestones");
  const [view, setView] = useState<TableView>(returned?.view ?? "list");
  const [highlight, setHighlight] = useState<Highlight | null>(returned?.highlight ?? null);
  const [copyNote, setCopyNote] = useState("");
  useReturnToPlace<DischargesPlace>(
    DISCHARGES_ROUTE,
    {
      population,
      status,
      service,
      ward,
      identity,
      destination,
      blockerCategory,
      sortMode,
      view,
      highlight,
      phoneGroupsOpen,
      phoneGroupsFolded,
    },
    boardRow,
  );
  const detailRef = useRef<HTMLElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const restoreFocusRef = useRef(false);
  // A4-21 (audit 13 Oct 2026): a confirmed release records the departure from this sheet, with the
  // destination, through the same shared action the ward's bed drawer uses. The destination starts
  // empty for each release, so one person's choice is never recorded against the next, and F-45
  // (Josh, 13 Nov 2026: no clinical choice starts selected) holds here as on the ward's drawer.
  const [departure, setDeparture] = useState<{ releaseId: string | null; destination: LeavingDestination | "" }>({
    releaseId: null,
    destination: "",
  });
  // Audit A1-12: a recorded departure offers Undo (`UNDO_DEPARTURE`), like the ward's bed drawer,
  // through the shared `useUndoableStep`; with no toast region the outcome is announced instead.
  const { offer: offerDeparture } = useUndoableStep({
    dispatch,
    rejections,
    now,
    routeRole: recordActor.role,
    toast,
    onMessage: announceToWardShell,
  });
  const reads = recordActors.map((actor) => readDischargeRecords(actor));
  const records = reads.flatMap((read) => (read.status === "allowed" ? [...read.value] : []));
  const guarded = reads.some((read) => read.status === "allowed")
    ? { status: "allowed" as const, value: records }
    : { status: "denied" as const };
  // Opens the linked stay once, on arrival; after that the coordinator's own choices stand.
  const openedFromLinkRef = useRef(false);
  const linkedRecordExists =
    initialAdmissionId !== undefined && records.some((record) => record.admissionId === initialAdmissionId);
  useEffect(() => {
    if (openedFromLinkRef.current || initialAdmissionId === undefined || !linkedRecordExists) return;
    openedFromLinkRef.current = true;
    // Opening is a guarded, audited receipt (an external write), so it cannot run during render;
    // the selection shows its outcome, once.
    const actor =
      recordActors.find(
        (candidate) =>
          candidate.role === "ward" &&
          candidate.actingUnitId === records.find((record) => record.admissionId === initialAdmissionId)?.unitId,
      ) ?? recordActors[0]!;
    let handle: DischargeOpenHandle | null;
    try {
      handle = actor.role === "coordinator" ? null : openDischargeRecord(actor, initialAdmissionId);
    } catch {
      handle = { generation: -1, requestId: -1 };
    }
    setPopulation("records");
    setSelected({ admissionId: initialAdmissionId, handle });
  }, [initialAdmissionId, linkedRecordExists, openDischargeRecord, recordActors, records, setPopulation]);
  // PJ-11 (D-764): every kind of recorded hold-up reason, the stay's own from its guarded record.
  const recordByAdmission = new Map(records.map((record) => [record.admissionId, record]));
  const holdUpsOf = (release: BedRelease) => releaseHoldUps(release, recordByAdmission.get(release.admissionId));
  const isHeldUp = (release: BedRelease) => holdUpsOf(release).length > 0;
  const inBlockerCategory = (holdUps: readonly string[]) =>
    blockerCategory === "all" || holdUps.some((word) => word.toLowerCase().includes(blockerCategory.toLowerCase()));
  const services = [...new Set(units.map(healthServiceLabel))].sort();
  const scopedUnits = units.filter((unit) => service === "all" || healthServiceLabel(unit) === service);
  const inScope = (unitId: string) => {
    const unit = units.find((candidate) => candidate.id === unitId);
    return (ward === "all" || ward === unitId) && (service === "all" || healthServiceLabel(unit) === service);
  };
  // D-550: a move to another psychiatric ward is not a discharge, so no "Discharged" row or count holds it.
  const movedWard = new Set(records.filter(endedInWardTransfer).map((record) => record.admissionId));
  const scopedReleases = bedReleases.filter(
    (release) =>
      inScope(release.unitId) &&
      inBlockerCategory(holdUpsOf(release)) &&
      !(release.state === "discharged" && movedWard.has(release.admissionId ?? "")),
  );
  // WT-17: held up counts every held-up release on this board, whatever its date.
  const groupedReleases = groupDischarges(scopedReleases, now, { heldUpAnyDate: true, isHeldUp });
  // N-07: held-up stays with no release (no expected discharge date) are listed and counted too.
  const heldStays = heldUpStaysWithoutRelease(
    records.filter((record) => inScope(record.unitId) && inBlockerCategory(recordHoldUps(record))),
    bedReleases,
  );
  // Stream A, 9 Oct 2026: "Due first" orders each release group by its expected time, earliest
  // first; the groups themselves keep their order. "Time band" keeps the band order.
  const releaseDue = (release: BedRelease) => release.expectedAt;
  const releaseGroups =
    sortMode === "due-first"
      ? {
          ...groupedReleases,
          blocked: sortDueFirst(groupedReleases.blocked, releaseDue),
          confirmed: sortDueFirst(groupedReleases.confirmed, releaseDue),
          expected: sortDueFirst(groupedReleases.expected, releaseDue),
        }
      : groupedReleases;
  const scopedRecords = records.filter(
    (record) =>
      inScope(record.unitId) &&
      (identity === "all" ||
        (identity === "linked" ? record.identity.kind === "linked" : record.identity.kind !== "linked")) &&
      (destination === "all" || record.leavingDestination === destination) &&
      inBlockerCategory(recordHoldUps(record)),
  );
  const counts: Record<WorkStatus, number> =
    population === "releases"
      ? {
          blocked: releaseGroups.blocked.length + heldStays.length,
          confirmed: releaseGroups.confirmed.length,
          expected: releaseGroups.expected.length,
          departed: releaseGroups["discharged-today"].length,
        }
      : (Object.fromEntries(
          WORK_ORDER.map((key) => [
            key,
            scopedRecords.filter(
              (record) => recordStatus(record) === key && !(key === "departed" && movedWard.has(record.admissionId)),
            ).length,
          ]),
        ) as Record<WorkStatus, number>);
  const releaseStatus = new Map<string, WorkStatus>(
    GROUP_ORDER.flatMap((key) =>
      releaseGroups[key].map((release) => [release.id, key === "discharged-today" ? "departed" : key] as const),
    ),
  );
  const recordLit = (record: DischargeRecord) =>
    highlight?.kind === "status"
      ? recordStatus(record) === highlight.status
      : recordStage(record) !== "departed" &&
        matchesHighlight(highlight, record.expectedDischargeAt, recordHoldUps(record)[0] ?? null, now);
  const releaseLit = (release: BedRelease) =>
    highlight?.kind === "status"
      ? releaseStatus.get(release.id) === highlight.status
      : release.state !== "discharged" &&
        matchesHighlight(highlight, release.expectedAt, holdUpsOf(release)[0] ?? null, now);
  // Highlights dim the rest; every row stays.
  const dimmed = (lit: boolean) => (highlight !== null && !lit ? "true" : undefined);
  const statusHighlight = highlight?.kind === "status" ? highlight.status : null;
  const litFirst = <T,>(list: T[], lit: (item: T) => boolean) =>
    highlight === null ? list : [...list.filter(lit), ...list.filter((item) => !lit(item))];
  const workOrderedRecords = scopedRecords
    .filter(
      (record) =>
        status === "all" ||
        (recordStatus(record) === status && !(status === "departed" && movedWard.has(record.admissionId))),
    )
    .sort(
      (a, b) =>
        WORK_ORDER.indexOf(recordStatus(a)) - WORK_ORDER.indexOf(recordStatus(b)) ||
        (a.expectedDischargeAt ?? Infinity) - (b.expectedDischargeAt ?? Infinity),
    );
  // "Due first" is one list by expected discharge, earliest first. A record that has left, or has
  // no expected date, is not due and goes last in its work order.
  // Highlighted people (day chart or barrier bars) go first, then the chosen order.
  const visibleRecords = litFirst(
    sortMode === "due-first"
      ? sortDueFirst(workOrderedRecords, (record) =>
          recordStatus(record) === "departed" ? null : record.expectedDischargeAt,
        )
      : workOrderedRecords,
    recordLit,
  );
  const visibleReleaseGroups = GROUP_ORDER.filter(
    (key) => status === "all" || (key === "discharged-today" ? "departed" : key) === status,
  );
  const groupedReleaseIds = visibleReleaseGroups.flatMap((key) => releaseGroups[key].map((release) => release.id));
  // DC5 (3 Nov 2026): a day bar adds that day's people beyond today to Expected on the board, so they
  // must be selectable too, or their row opens the resting panel (Codex review, #1374).
  const visibleReleaseIds =
    highlight?.kind === "day"
      ? [
          ...groupedReleaseIds,
          ...scopedReleases
            .filter(
              (release) =>
                release.state !== "discharged" &&
                !groupedReleaseIds.includes(release.id) &&
                matchesHighlight(highlight, release.expectedAt, null, now),
            )
            .map((release) => release.id),
        ]
      : groupedReleaseIds;
  // Walk C item 6 (F-107, 13 Nov 2026): a record opened from the slipped-dates list opens over Now
  // without moving the page to Recorded. Changing tab clears the selection, so none carries across.
  const opened =
    selected && [...visibleRecords, ...heldStays].some((record) => record.admissionId === selected.admissionId)
      ? readDischargeRecord(
          recordActorFor(records.find((record) => record.admissionId === selected.admissionId)?.unitId),
          selected.admissionId,
          selected.handle,
        )
      : null;
  // Never retain the selected DTO: each render obtains a newly guarded current read.
  const detailRecord = opened?.status === "allowed" ? opened.value : null;
  const activeRecord = detailRecord;
  const detailRelease =
    population === "releases" && releaseId && visibleReleaseIds.includes(releaseId)
      ? scopedReleases.find((release) => release.id === releaseId)
      : undefined;
  const linkedReleaseRecord = detailRelease
    ? (records.find((record) => record.admissionId === detailRelease.admissionId) ?? null)
    : null;
  const releasePatientId =
    linkedReleaseRecord?.identity.kind === "linked" ? linkedReleaseRecord.identity.patient.id : null;
  // S-29 (Josh, audit round 2): a person on a CTO gets the community team or GP handover line.
  const releaseOnCto =
    releasePatientId !== null &&
    activeCommunityTreatmentOrder(patients.find((patient) => patient.id === releasePatientId)) !== undefined;
  // S-29 moved (Josh, 27 Nov 2026): Ready to leave is gone, so the hero counts open releases whose
  // person is on a CTO; each needs the community team or GP told. It warns and never blocks.
  const openOnCto = scopedReleases.filter((release) => {
    if (release.state === "discharged") return false;
    const record = records.find((r) => r.admissionId === release.admissionId);
    if (record?.identity.kind !== "linked") return false;
    const patientId = record.identity.patient.id;
    return activeCommunityTreatmentOrder(patients.find((patient) => patient.id === patientId)) !== undefined;
  }).length;
  const selectedUnitId = activeRecord?.unitId ?? detailRelease?.unitId;
  const releaseActor = recordActorFor(detailRelease?.unitId);
  // D-80: the site bed manager clears a release blocker in its own name. The departure stays with
  // the ward (and the coordinator), so it is offered no Record departure.
  const canChangeRelease =
    releaseActor.role === "ward" || releaseActor.role === "coordinator" || releaseActor.role === "bed_manager";
  const canRecordDeparture =
    (releaseActor.role === "ward" || releaseActor.role === "coordinator") && detailRelease?.state === "confirmed";
  const departureDestination: LeavingDestination | "" =
    departure.releaseId === detailRelease?.id ? departure.destination : "";
  // One primary per area: on a phone a blocked release keeps Clear blocker as the primary.
  const phoneClearBlocker =
    canChangeRelease && isPhone && !!detailRelease?.blocker && detailRelease.state !== "discharged";
  const selectedUnit = units.find((unit) => unit.id === selectedUnitId);
  const shownHeldStays = visibleReleaseGroups.includes("blocked") ? heldStays : [];
  const shown = population === "records" ? visibleRecords.length : visibleReleaseIds.length + shownHeldStays.length;
  const total = Object.values(counts).reduce((sum, count) => sum + count, 0);
  const closeDrawer = () => {
    setSelected(null);
    setReleaseId(null);
    setOpenError(false);
    setShowUpdateDate(false);
    restoreFocusRef.current = true;
  };
  useEffect(() => {
    if (!restoreFocusRef.current || selected !== null || releaseId !== null) return;
    restoreFocusRef.current = false;
    const trigger = triggerRef.current;
    (trigger?.isConnected ? trigger : listRef.current)?.focus();
  }, [selected, releaseId]);
  const clearSelection = () => {
    setSelected(null);
    setReleaseId(null);
    setOpenError(false);
    setShowUpdateDate(false);
  };
  const clearAllFilters = () => {
    setService("all");
    setWard("all");
    setStatus("all");
    setIdentity("all");
    setDestination("all");
    setBlockerCategory("all");
    clearSelection();
  };
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      // USC-04: Escape that closed a sheet on top must not also close the drawer and drop its draft.
      if (event.defaultPrevented || hasOpenSheet()) return;
      if (event.key === "Escape" && (selected !== null || releaseId !== null)) {
        closeDrawer();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selected, releaseId]);
  const focusDetail = () => {
    queueMicrotask(() => {
      const first = detailRef.current?.querySelector<HTMLElement>(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
      );
      (first ?? detailRef.current)?.focus();
    });
  };
  const openRecord = (record: DischargeRecord, opener?: HTMLElement | null) => {
    if (opener) triggerRef.current = opener;
    rememberReturnRow(DISCHARGES_ROUTE, record.id);
    setReleaseId(null);
    setOpenError(false);
    setShowUpdateDate(false);
    const actor = recordActorFor(record.unitId);
    try {
      setSelected({
        admissionId: record.admissionId,
        handle: actor.role === "coordinator" ? null : openDischargeRecord(actor, record.admissionId),
      });
    } catch {
      setSelected({ admissionId: record.admissionId, handle: { generation: -1, requestId: -1 } });
      setOpenError(false);
    }
    focusDetail();
  };
  /** D-80 item 17: the coordinator gave its reason, so the chosen record opens and is logged with it. */
  const openOnBehalf = (reason: OnBehalfReasonId) => {
    if (!selected || selected.handle !== null) return;
    const actor = recordActorFor(records.find((record) => record.admissionId === selected.admissionId)?.unitId);
    try {
      setSelected({
        admissionId: selected.admissionId,
        handle: openDischargeRecord(actor, selected.admissionId, reason),
      });
    } catch {
      setSelected({ admissionId: selected.admissionId, handle: { generation: -1, requestId: -1 } });
    }
    focusDetail();
  };
  const selectRelease = (id: string, opener: HTMLElement) => {
    triggerRef.current = opener;
    rememberReturnRow(DISCHARGES_ROUTE, id);
    setSelected(null);
    setReleaseId(id);
    focusDetail();
  };
  const filtersActive =
    service !== "all" ||
    ward !== "all" ||
    status !== "all" ||
    identity !== "all" ||
    destination !== "all" ||
    blockerCategory !== "all";
  const openCount = counts.blocked + counts.confirmed + counts.expected;
  /* The charts under the table count PEOPLE: the admission records in scope that have not left,
     so a click can highlight the same rows the Admission records list shows. */
  const openScopedRecords = scopedRecords.filter((record) => recordStage(record) !== "departed");
  const barrierCounts = [...BLOCKER_CATEGORIES.map((category) => category.id), "other"]
    .map((id) => ({
      id,
      label: barrierLabel(id),
      count: openScopedRecords.filter(
        (record) => recordHoldUps(record).length > 0 && barrierCategory(recordHoldUps(record)[0]!) === id,
      ).length,
    }))
    .sort((a, b) => b.count - a.count);
  const highlightOn = (next: Highlight) => {
    setHighlight(next);
    // The charts count every open record in scope, so clear the list filters that could hide them.
    setStatus("all");
    setDestination("all");
    setBlockerCategory("all");
    if (population !== "records") {
      setPopulation("records");
      clearSelection();
    }
    // Highlighted people go to the top, so bring the top of the list into view.
    const list = listRef.current;
    if (list) {
      list.scrollTop = 0;
      if (typeof window !== "undefined" && window.matchMedia?.("(max-width: 46.4375rem)").matches) {
        list.scrollIntoView?.({ block: "start", behavior: wardScrollBehavior() });
      }
    }
  };
  const highlightedCount =
    population === "records"
      ? visibleRecords.filter(recordLit).length
      : visibleReleaseGroups.reduce((sum, key) => sum + releaseGroups[key].filter(releaseLit).length, 0) +
        shownHeldStays.filter(recordLit).length;
  const datePassed =
    population === "records"
      ? openScopedRecords
          .filter((record) => record.expectedDischargeAt !== null && record.expectedDischargeAt < now)
          .map((record) => record.expectedDischargeAt as number)
      : scopedReleases
          .filter((release) => release.state !== "discharged" && release.expectedAt < now)
          .map((release) => release.expectedAt);
  const bedDaysPast = Math.round(datePassed.reduce((sum, at) => sum + (now - at), 0) / MINUTES_PER_DAY);
  const copySummary = () => {
    const text =
      `Discharges, ${population === "records" ? "admission records" : "by bed"}, as of ${formatSheetMoment(now, dayZero)}. ` +
      `${openCount} open: ${counts.blocked} held up, ${counts.confirmed} confirmed, ${counts.expected} expected. ` +
      `${datePassed.length} past the ward's date, ${bedDaysPast} bed days. ${counts.departed} departed.`;
    copyTextToClipboard(text).then(
      () => setCopyNote("Summary copied."),
      () => setCopyNote("Copying is not available in this browser."),
    );
  };
  const detailTone: WfTone | null = activeRecord
    ? stageTone(recordStatus(activeRecord))
    : detailRelease
      ? isHeldUp(detailRelease)
        ? "warning"
        : detailRelease.state === "expected"
          ? "neutral"
          : "success"
      : null;
  const detailBadgeLabel = activeRecord
    ? recordStage(activeRecord) === "departed" && movedWard.has(activeRecord.admissionId)
      ? "Moved to another ward"
      : recordStatus(activeRecord) === "blocked"
        ? "Held up"
        : WORK_STATUS_LABELS[recordStage(activeRecord)]
    : detailRelease
      ? isHeldUp(detailRelease)
        ? "Held up"
        : detailRelease.state === "discharged"
          ? "Discharged"
          : WORK_STATUS_LABELS[detailRelease.state]
      : "";
  /* v10 phone: no tabs in the release sheet — milestones and the barrier always show. Desktop and tablet keep the tabs. */
  const releasePaneClass = (tab: "milestones" | "barriers") =>
    isPhone || drawerTab === tab ? pageStyles.tabPane : pageStyles.tabPaneHidden;

  type BarrierRow = {
    id: string;
    blocker: string;
    lit: boolean;
    selected: boolean;
    title: string;
    mono: string | null;
    sub: string;
    when: string;
    open: (opener: HTMLElement) => void;
  };
  const barrierRows: BarrierRow[] =
    population === "records"
      ? visibleRecords
          .filter((record) => recordStatus(record) === "blocked")
          .map((record) => {
            const unit = units.find((candidate) => candidate.id === record.unitId);
            return {
              id: record.id,
              blocker: recordHoldUps(record)[0]!,
              lit: recordLit(record),
              selected: selected?.admissionId === record.admissionId,
              title: recordName(record),
              mono: record.identity.kind === "linked" ? record.identity.patient.umrn : null,
              sub: `${unitLabel(unit, record.unitId)} · ${healthServiceLabel(unit)}`,
              when: recordedMoment(record.expectedDischargeAt, dayZero),
              open: (opener: HTMLElement) => openRecord(record, opener),
            };
          })
      : (visibleReleaseGroups.includes("blocked") ? releaseGroups.blocked : []).map((release) => {
          const unit = units.find((candidate) => candidate.id === release.unitId);
          const linked = records.find((candidate) => candidate.admissionId === release.admissionId);
          return {
            id: release.id,
            blocker: holdUpsOf(release)[0]!,
            lit: releaseLit(release),
            selected: releaseId === release.id,
            title: unitLabel(unit, release.unitId),
            mono: null,
            sub: linked ? `${healthServiceLabel(unit)} · ${recordName(linked)}` : healthServiceLabel(unit),
            when: recordedMoment(release.expectedAt, dayZero),
            open: (opener: HTMLElement) => selectRelease(release.id, opener),
          };
        });
  const unblockedCount =
    population === "records"
      ? visibleRecords.filter((record) => recordStage(record) !== "departed" && recordHoldUps(record).length === 0)
          .length
      : (["confirmed", "expected"] as const)
          .filter((key) => visibleReleaseGroups.includes(key))
          .reduce((sum, key) => sum + releaseGroups[key].length, 0);
  const barrierGroups = [...BLOCKER_CATEGORIES.map((category) => category.id), "other"]
    .map((id) => ({ id, rows: barrierRows.filter((row) => barrierCategory(row.blocker) === id) }))
    .filter((group) => group.rows.length > 0)
    .sort((a, b) => b.rows.length - a.rows.length);
  const barrierMax = Math.max(1, ...barrierGroups.map((group) => group.rows.length));

  return {
    initialAdmissionId,
    sessionAdopted,
    recordActorFor,
    releaseActor,
    bedReleases,
    units,
    patients,
    dayZero,
    readDischargeRecords,
    openDischargeRecord,
    readDischargeRecord,
    dispatch,
    recordWardDeparture,
    rejections,
    toast,
    now,
    population,
    setPopulation,
    status,
    setStatus,
    service,
    setService,
    ward,
    setWard,
    identity,
    setIdentity,
    destination,
    setDestination,
    blockerCategory,
    setBlockerCategory,
    sortMode,
    setSortMode,
    selected,
    setSelected,
    openOnBehalf,
    releaseId,
    setReleaseId,
    showUpdateDate,
    setShowUpdateDate,
    newTimeDraft,
    setNewTimeDraft,
    openError,
    setOpenError,
    isPhone,
    phoneChart,
    setPhoneChart,
    phoneFiltersOpen,
    setPhoneFiltersOpen,
    phoneGroupsOpen,
    setPhoneGroupsOpen,
    phoneGroupsFolded,
    setPhoneGroupsFolded,
    drawerTab,
    setDrawerTab,
    view,
    setView,
    highlight,
    setHighlight,
    copyNote,
    setCopyNote,
    detailRef,
    listRef,
    triggerRef,
    restoreFocusRef,
    departure,
    setDeparture,
    offerDeparture,
    guarded,
    records,
    openedFromLinkRef,
    linkedRecordExists,
    services,
    scopedUnits,
    inScope,
    holdUpsOf,
    isHeldUp,
    scopedReleases,
    groupedReleases,
    releaseDue,
    releaseGroups,
    heldStays,
    scopedRecords,
    counts,
    releaseStatus,
    recordLit,
    releaseLit,
    dimmed,
    statusHighlight,
    litFirst,
    workOrderedRecords,
    visibleRecords,
    visibleReleaseGroups,
    visibleReleaseIds,
    opened,
    detailRecord,
    activeRecord,
    detailRelease,
    linkedReleaseRecord,
    releasePatientId,
    releaseOnCto,
    openOnCto,
    selectedUnitId,
    canRecordDeparture,
    departureDestination,
    phoneClearBlocker,
    selectedUnit,
    shown,
    total,
    closeDrawer,
    clearSelection,
    clearAllFilters,
    focusDetail,
    openRecord,
    selectRelease,
    filtersActive,
    openCount,
    openScopedRecords,
    barrierCounts,
    highlightOn,
    highlightedCount,
    datePassed,
    bedDaysPast,
    copySummary,
    detailTone,
    detailBadgeLabel,
    releasePaneClass,
    barrierRows,
    unblockedCount,
    barrierGroups,
    barrierMax,
  } as const;
}

/** Everything the discharge workspace's sections read, from one call per render. */
export type DischargeWorkspaceState = ReturnType<typeof useDischargeWorkspaceState>;
