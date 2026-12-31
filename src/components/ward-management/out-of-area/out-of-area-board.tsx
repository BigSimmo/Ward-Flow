"use client";

import { wardRaise } from "../ward-flow-raise";

import { fieldsMatchEveryWord } from "@/components/ward-management/search/search-text";
import { areCharacterShortcutsEnabled } from "@/components/ward-management/shell/ward-character-shortcuts";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { hasOpenSheet, topSheetRoot } from "@/components/wf/sheet-focus";
import Link from "next/link";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardCopy,
  Download,
  Map as MapIcon,
  Search,
  Printer,
  Share2,
} from "lucide-react";

import {
  Button,
  Card,
  EmptyState,
  FolderTabs,
  Hero,
  HeroAct,
  HeroBand,
  HeroFigures,
  HeroQuickChips,
  HeroTop,
  Icon,
  LiveChip,
  Menu,
  PanelDrawer,
  Segmented,
  SrOnly,
  StatusGlyph,
  StatusPill,
  Tabs,
  TextInput,
  cx,
  folderTabClasses,
  heroChipClassName,
  tableClasses,
  type WfTone,
  useIsPhone,
} from "@/components/wf";
import { daysInBed, type Admission } from "@/components/ward-management/ward-admissions";
import {
  formatInstant,
  formatInstantWithDay,
  formatSheetMoment,
  type Instant,
} from "@/components/ward-management/ward-clock";
import { TRAVEL_BAND_LABELS } from "@/components/ward-management/ward-distance";
import { useClockZoneLabel } from "@/components/ward-management/use-clock-zone-label";
import { useWardFlowClock, useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { useRouteRole } from "@/components/ward-management/ward-role-gate";
import { useSharedReadyLookup } from "@/components/ward-management/use-shared-ready";
import { printPage } from "@/components/ward-management/use-printing";
import { useWardFormSave } from "@/components/ward-management/use-ward-form-save";
import type { WardFlowEvent } from "@/components/ward-management/ward-flow-events";
import { useUndoableStep, type UndoableStep } from "@/components/ward-management/use-undoable-step";
import type { RepatriationRecord } from "@/components/ward-management/ward-flow-reducer";
import { resolveSubjectPatient, type ResolvedPatientInfo } from "@/components/ward-management/ward-patient-resolver";
import { outOfAreaLedger, type OutOfAreaEntry } from "@/components/ward-management/ward-referrals";
import { siteByCode } from "@/components/ward-management/ward-sites";
import { WardPrototypeFooter } from "@/components/ward-management/shell/ward-prototype-footer";
import { WardTable } from "@/components/ward-management/ward-table/ward-table";
import { downloadCsv } from "@/components/ward-management/statistics/statistics-csv";
import { dateOf } from "@/components/ward-management/statistics/statistics-dates";

import {
  BLANK_REPAT_DRAFT,
  DAYS_AWAY_GROUPS,
  RETURN_STATUS_SHORT,
  TRAVEL_SHORT,
  closerBedOptions,
  daysAway,
  dischargeOffsetDays,
  dischargeShort,
  dischargeText,
  homeRegionBeds,
  homeWardDeclinedBy,
  inDaysAwayGroup,
  departureDayLabel,
  leavesToday,
  involuntaryReturnAnswers,
  missingAnswers,
  passedReviewText,
  returnStatus,
  showReturnWords,
  shiftLabel,
  shortSiteName,
  currentShiftStart,
  type DaysAwayGroupId,
  type RepatDraft,
  type ReturnStatus,
  currentReturnMovement,
  DEPART_TIME_NOT_RECORDED,
  outOfAreaEmptyLine,
} from "./out-of-area-model";
import { HomeServiceReturnDrawer } from "./home-service-return-drawer";
import { OutOfAreaEmpty } from "./out-of-area-empty";
import { OutOfAreaPhone, type PhonePerson } from "./out-of-area-phone";
import { homeServiceReturnOf, type HomeServiceReturnRecord } from "./home-service-return";
import { returnEarlyFlagOf } from "./return-early";
import {
  ReturnPlan,
  ReturnPlanActions,
  TravelIcon,
  canSendReturnPlan,
  whoseMove,
  type PlanPatient,
} from "./out-of-area-return-plan";
import { HomeBedsCard, ReadyCard, ShiftCard, type ReadyRow, type ShiftReturnRow } from "./out-of-area-side";
import styles from "./out-of-area-board.module.css";
import pageTop from "../page-top-hero.module.css";
import { StatusesDifferChip } from "@/components/ward-management/legal-mismatch-badge";
import {
  isOnOrder,
  stayLegalShort,
  stayLegalStatus,
  stayDifferingLegalStatuses,
} from "@/components/ward-management/ward-stay-legal";
import { patientHref } from "@/components/ward-management/shell/ward-facade";
import { instantFromEstimatedTimeInputs } from "@/components/ward-management/ward-transport-checks";
import { copyTextToClipboard } from "@/components/ward-management/ward-clipboard";
import { useAddressFilter, useAddressPick, useAddressTab } from "@/components/ward-management/ward-url-state";
import { plural } from "@/components/ward-management/ward-plural";
import { compareFormalNames } from "@/components/ward-management/ward-name-collation";

/**
 * Phase 8, Task 5 (spec D8-3): the out-of-area ledger — how many people are currently in a bed a
 * long way from where they live, and for how long. Rebuilt as option A, 9 October 2026.
 *
 * **It calls `outOfAreaLedger` and recomputes nothing.** Neither number is derived here, and the
 * register defaults to the order the ledger returns. Sorting by days away or by name is an
 * explicit view choice the coordinator makes; the default never ranks anybody, because a sort by
 * elapsed time would read as a repatriation priority nobody has decided.
 *
 * **In whole days, via `daysInBed`.** Counted from `arrivedAt`, floored at zero, and `null` rather
 * than a substituted fallback when there is no arrival. The length of stay carries no target and no
 * countdown. The discharge column is a different fact: the date the WARD recorded
 * (`expectedDischargeAt`) and the ward's own delay reason (`blockReason`), shown as they are.
 *
 * **The admissions come from the provider.** The optional `admissions` parameter survives so a
 * test can render the states the seed cannot produce (nobody away, or only an unclassified count);
 * omitting it, which is what the route does, reads live state on the same clock as `now`.
 *
 * **Highlights, never hides.** The hero counts, the days away strip, the home region rows and the
 * search all mark matching rows; every person stays in the register.
 *
 * **Return status** reads the coordinator's recorded `RECORD_REPATRIATION` first, then the page's own
 * unsaved draft. Drafts live in React state only and are never written to browser storage.
 */

const OUT_OF_AREA_TABS = ["now", "history"] as const;

/**
 * Only a resolved person gets a link. A UMRN is never put in a URL (it can be typed text, and the
 * search page reads no query anyway), so a row with no person id shows its UMRN unlinked.
 */
function getPatientProfileHref(info: ResolvedPatientInfo): string | null {
  return info.patient?.id ? patientHref(info.patient.id) : null;
}

type SortOrder = "ledger" | "days" | "patient";
type HighlightKey = "due" | "air" | "road" | "noplan" | "notagreed" | "bed" | `age:${DaysAwayGroupId}`;
const HIGHLIGHT_KEYS: readonly HighlightKey[] = [
  "due",
  "air",
  "road",
  "noplan",
  "notagreed",
  "bed",
  ...DAYS_AWAY_GROUPS.map((group) => `age:${group.id}` as const),
];

// Design audit 4 (B21): no plan yet is a gap (the ring), not declined or closed (the cross).
const STATUS_TONE: Record<ReturnStatus, WfTone> = {
  none: "neutral",
  started: "neutral",
  not_agreed: "neutral",
  agreed: "neutral",
  ward_declined: "closed",
  home_asked: "neutral",
  home_not_yet_agreed: "neutral",
  home_declined: "closed",
  home_agreed: "neutral",
};

/** True when the top-most open sheet is not the plan drawer, for example a dialog over it. */
function innerSheetOnTop(): boolean {
  if (!hasOpenSheet()) return false;
  const top = topSheetRoot();
  const drawer = document.querySelector('[data-testid="ward-out-of-area-subject"]');
  return !top || !drawer || !(top.contains(drawer) || drawer.contains(top));
}

/** Drawer review (6 Nov 2026): the return plan's tag carries the tone; the panel's borders stay neutral. */
const STATUS_TAG_TONE: Record<ReturnStatus, WfTone> = {
  none: "neutral",
  started: "info",
  not_agreed: "warning",
  agreed: "success",
  ward_declined: "warning",
  home_asked: "info",
  home_not_yet_agreed: "warning",
  home_declined: "warning",
  home_agreed: "info",
};

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ["INPUT", "SELECT", "TEXTAREA"].includes(target.tagName);
}

export function OutOfAreaBoard({
  admissions,
  openAdmissionId,
}: {
  admissions?: Admission[];
  /** R2-3-8: the stay an alert opened (`homeServiceReturnHref`). */
  openAdmissionId?: string;
}) {
  const {
    units,
    admissions: liveAdmissions,
    patients,
    referrals,
    movements,
    dispatch,
    dayZero,
    rejections,
    repatriations: liveRepatriations,
    returnEarlyFlags,
    homeServiceReturns,
  } = useWardFlowSelect(
    "units",
    "admissions",
    "patients",
    "referrals",
    "movements",
    "dispatch",
    "dayZero",
    "rejections",
    "repatriations",
    "returnEarlyFlags",
    "homeServiceReturns",
  );
  const now = useWardFlowClock();
  const ready = useSharedReadyLookup();
  const zone = useClockZoneLabel();
  const isPhone = useIsPhone();
  const repatriations: RepatriationRecord[] = liveRepatriations ?? [];

  const { entries, notBanded } = outOfAreaLedger(admissions ?? liveAdmissions, units, now);

  const [selectedId, setSelectedId] = useState<string | null>(openAdmissionId ?? null);
  const [drafts, setDrafts] = useState<Record<string, RepatDraft>>({});
  const [repatNotice, setRepatNotice] = useState<string | null>(null);
  // v10 pass 3: a recorded return offers Undo (`UNDO_REPATRIATION`) on the layout toast.
  const repatSave = useWardFormSave(`return-plan:${selectedId ?? "none"}`);
  const { offer: offerStep, run: runStep } = useUndoableStep({
    dispatch,
    requireConfirmation: true,
    rejections,
    now,
    routeRole: useRouteRole(),
    onMessage: setRepatNotice,
  });
  function saveReturn(event: Extract<WardFlowEvent, { type: "RECORD_REPATRIATION" }>, step: UndoableStep) {
    const draft = drafts[event.admissionId];
    setRepatNotice("Saving return plan. Waiting for confirmation.");
    repatSave.submit(
      () => {
        // Raised through the named helper, so its literal type stays visible to the override guard (#1326).
        const completion = wardRaise(dispatch, event.role, event.now)("RECORD_REPATRIATION", event);
        offerStep(step, { completion });
        return completion;
      },
      () => {
        setDrafts((current) => {
          if (current[event.admissionId] !== draft) return current;
          const next = { ...current };
          delete next[event.admissionId];
          return next;
        });
        setRepatNotice(step.success);
      },
    );
  }
  const [toolNote, setToolNote] = useState<string | null>(null);
  const [highlight, setHighlight] = useAddressPick("mark", HIGHLIGHT_KEYS);
  const [region, setRegion] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [sortOrder, setSortOrder] = useAddressFilter<SortOrder>("order", ["ledger", "days", "patient"], "ledger");
  // Usability review, 24 Oct 2026: the tab lives in the address, so Back from a record returns to it.
  const [tab, setTab] = useAddressTab("tab", OUT_OF_AREA_TABS, "now");

  const selectionOriginRef = useRef<HTMLElement | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);

  const people = new Map<string, ResolvedPatientInfo>(
    entries.map((entry) => [
      entry.admission.id,
      resolveSubjectPatient(entry.admission, { patients, referrals, movements }),
    ]),
  );
  const patientOf = (entry: OutOfAreaEntry): ResolvedPatientInfo =>
    people.get(entry.admission.id) ?? resolveSubjectPatient(entry.admission, { patients, referrals, movements });
  const recordOf = (id: string) => {
    const record = repatriations.find((row) => row.admissionId === id);
    const lastJourney = record
      ? movements.findLast((row) => row.sourceAdmissionId === id && row.openedAt >= record.at)
      : undefined;
    return lastJourney?.closure?.outcome === "did_not_proceed" ? undefined : record;
  };
  const homeReturnOf = (id: string) => homeServiceReturnOf(homeServiceReturns, id);
  const declinedByOf = (id: string) => homeWardDeclinedBy(recordOf(id), currentReturnMovement(movements, id), units);
  const statusOf = (entry: OutOfAreaEntry) =>
    returnStatus(recordOf(entry.admission.id), drafts[entry.admission.id], now, {
      home: homeReturnOf(entry.admission.id),
      declinedBy: declinedByOf(entry.admission.id),
    });
  const reviewPassedOf = (entry: OutOfAreaEntry) => passedReviewText(homeReturnOf(entry.admission.id), now);
  /** The list's own words for a copied or exported row. */
  const returnWords = (entry: OutOfAreaEntry) =>
    [RETURN_STATUS_SHORT[statusOf(entry)], reviewPassedOf(entry)].filter(Boolean).join(", ");
  // This page's own unsaved plan, whatever the home service has answered.
  const planStarted = (entry: OutOfAreaEntry) =>
    returnStatus(recordOf(entry.admission.id), drafts[entry.admission.id], now) === "started";
  const offsetOf = (entry: OutOfAreaEntry) => dischargeOffsetDays(entry, now);
  const returnMovementOf = (id: string) => currentReturnMovement(movements, id)?.id;

  // Device audit 11 Oct 2026: a Return column where every row reads the same says nothing the
  // Checking line has not; it shows only when the plan state differs between people.
  const planVaries = showReturnWords(
    entries.map((entry) => ({ status: statusOf(entry), reviewPassed: reviewPassedOf(entry) })),
  );
  const sorted = [...entries];
  if (sortOrder === "days") sorted.sort((a, b) => daysAway(b, now) - daysAway(a, now));
  if (sortOrder === "patient") {
    // D-83: the Name order sorts by surname, so it reads the record's formal (surname-first) name.
    sorted.sort((a, b) => compareFormalNames(patientOf(a).formalName, patientOf(b).formalName));
  }

  const selected = selectedId ? entries.find((entry) => entry.admission.id === selectedId) : undefined;
  // D-193: the list holds nobody until travel times are checked, so an alert's person opens on their own.
  const unlisted =
    openAdmissionId !== undefined && selectedId === openAdmissionId && !selected
      ? liveAdmissions.find((stay) => stay.id === openAdmissionId && stay.state !== "departed")
      : undefined;
  const unlistedDrawer = unlisted ? (
    <HomeServiceReturnDrawer
      admission={unlisted}
      name={resolveSubjectPatient(unlisted, { patients, referrals, movements }).formalName}
      ward={units.find((unit) => unit.id === unlisted.unitId)?.name}
      onClose={() => setSelectedId(null)}
    />
  ) : null;
  const selectedIndex = sorted.findIndex((entry) => entry.admission.id === selectedId);

  /* ---- highlight ---- */
  const matchesHighlight = (entry: OutOfAreaEntry, key: HighlightKey | null): boolean => {
    if (!key) return false;
    const offset = offsetOf(entry);
    const status = statusOf(entry);
    if (key === "due") return offset !== null && offset < 0;
    if (key === "air") return entry.band === "air_transport_only";
    if (key === "road") return entry.band === "three_hours_or_more";
    if (key === "noplan") return status === "none";
    if (key === "notagreed") return status === "not_agreed";
    if (key === "bed") return status === "agreed";
    return inDaysAwayGroup(entry, now, key.slice(4) as DaysAwayGroupId);
  };
  const query = searchQuery.trim().toLowerCase();
  const matchesQuery = (entry: OutOfAreaEntry): boolean => {
    if (!query) return false;
    const info = patientOf(entry);
    const site = siteByCode(entry.unit.siteCode);
    const fields = [
      info.displayName,
      info.formalName,
      info.umrn,
      entry.admission.id,
      entry.admission.homeRegion ?? "",
      entry.unit.name,
      site?.name ?? "",
      site?.service ?? "",
    ];
    // Every word, folded, in any order (search and forms review, 31 Oct 2026).
    return fieldsMatchEveryWord(query, fields);
  };
  const anyHighlight = highlight !== null || region !== null || query.length > 0;
  // Every active criterion must match (AND), so typing a search or adding a region narrows the
  // highlight inside a chip rather than widening it. With none active, nothing is highlighted.
  const isHighlighted = (entry: OutOfAreaEntry) =>
    anyHighlight &&
    (highlight === null || matchesHighlight(entry, highlight)) &&
    (region === null || entry.admission.homeRegion === region) &&
    (query.length === 0 || matchesQuery(entry));
  const highlightedCount = sorted.filter(isHighlighted).length;
  const clearHighlights = () => {
    setHighlight(null);
    setRegion(null);
    setSearchQuery("");
  };
  const toggleHighlight = (key: HighlightKey) => setHighlight((current) => (current === key ? null : key));
  const toggleRegion = (next: string) => setRegion((current) => (current === next ? null : next));

  /* ---- counts ---- */
  const countOf = (key: HighlightKey) => entries.filter((entry) => matchesHighlight(entry, key)).length;
  const bedDays = entries.reduce((sum, entry) => sum + daysAway(entry, now), 0);
  const longest = entries.reduce((max, entry) => Math.max(max, daysAway(entry, now)), 0);

  const readyEntries = entries
    .filter((entry) => {
      const offset = offsetOf(entry);
      return offset !== null && offset < 0;
    })
    .sort((a, b) => (offsetOf(a) ?? 0) - (offsetOf(b) ?? 0));
  // P192 (Josh, 27 Oct 2026, option A): the unplanned patient longest past discharge, as the tooltip says,
  // whatever the table order; with nobody past discharge, the earliest date due (no date last).
  const nextUp = entries
    .filter((entry) => statusOf(entry) === "none")
    .sort((a, b) => (offsetOf(a) ?? Infinity) - (offsetOf(b) ?? Infinity))[0];

  /* ---- selection ---- */
  const selectPlacement = (id: string, origin?: HTMLElement) => {
    if (origin) selectionOriginRef.current = origin;
    setSelectedId(id);
  };
  const returnToOverview = () => {
    setSelectedId(null);
    selectionOriginRef.current?.focus();
  };
  const step = (delta: number) => {
    const next = sorted[selectedIndex + delta];
    if (next) setSelectedId(next.admission.id);
  };

  // The row order as one string, so the shortcut effect below re-subscribes only when it changes.
  const sortedIdsKey = sorted.map((entry) => entry.admission.id).join("\n");
  useEffect(() => {
    const sortedIds = sortedIdsKey === "" ? [] : sortedIdsKey.split("\n");
    const handleKeyDown = (event: KeyboardEvent) => {
      // A sheet, dialog or inner control that already took the key (the kit Sheet prevents its
      // Escape) keeps it, and so does a sheet opened over the plan drawer (the drawer is itself a
      // sheet, so `hasOpenSheet()` alone would also stop j/k while it is open).
      if (event.defaultPrevented || innerSheetOnTop()) return;
      if (event.key === "Escape" && selectedId !== null) {
        setSelectedId(null);
        selectionOriginRef.current?.focus();
        return;
      }
      if (
        !areCharacterShortcutsEnabled() ||
        isPhone ||
        isTyping(event.target) ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey
      )
        return;
      if (event.key === "/") {
        event.preventDefault();
        searchRef.current?.focus();
        return;
      }
      if (event.key === "j" || event.key === "k") {
        const index = selectedId === null ? -1 : sortedIds.indexOf(selectedId);
        const next = sortedIds[index < 0 ? 0 : index + (event.key === "j" ? 1 : -1)];
        if (next) setSelectedId(next);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedId, isPhone, sortedIdsKey]);

  useEffect(() => {
    if (!repatNotice) return;
    const timer = setTimeout(() => setRepatNotice(null), 4000);
    return () => clearTimeout(timer);
  }, [repatNotice]);

  useEffect(() => {
    if (!toolNote) return;
    const timer = setTimeout(() => setToolNote(null), 4000);
    return () => clearTimeout(timer);
  }, [toolNote]);

  /* ---- the return plan ---- */
  const draftFor = (id: string) => drafts[id] ?? BLANK_REPAT_DRAFT;
  const updateDraft = (id: string, update: Partial<RepatDraft>) =>
    setDrafts((current) => ({ ...current, [id]: { ...(current[id] ?? BLANK_REPAT_DRAFT), ...update } }));

  function recordReturn(entry: OutOfAreaEntry) {
    const admissionId = entry.admission.id;
    const draft = draftFor(admissionId);
    if (missingAnswers(draft).length > 0) return;
    // W13 (Josh's card 3, 5 Nov 2026): the provider and depart time may be absent; they warn.
    const estimatedAt = instantFromEstimatedTimeInputs(draft.estimatedTime, draft.estimatedDay, now);
    if (
      draft.receivingWardAgreed === undefined ||
      (draft.mode !== "road" && draft.mode !== "flight") ||
      draft.transportLegalStatus === undefined
    ) {
      return;
    }
    const targetHospitalName = siteByCode(draft.homeHospital)?.name ?? draft.homeHospital;
    const movementFeedback = draft.receivingWardAgreed
      ? " Return transfer movement waiting for bed placement at home health service."
      : " Return movement pending receiving ward agreement.";
    const recorded = `Return recorded for ${patientOf(entry).formalName} to ${targetHospitalName}.`;
    saveReturn(
      {
        type: "RECORD_REPATRIATION",
        role: "coordinator",
        now,
        admissionId,
        homeHospital: draft.homeHospital,
        receivingWardAgreed: draft.receivingWardAgreed,
        mode: draft.mode,
        ...(draft.provider === undefined ? {} : { provider: draft.provider }),
        cadNumber: draft.cadNumber.trim(),
        transportLegalStatus: draft.transportLegalStatus,
        ...(estimatedAt === undefined ? {} : { estimatedAt }),
        ...involuntaryReturnAnswers(draft),
      },
      {
        success: `${recorded}${movementFeedback}`,
        undo: (at) => ({ type: "UNDO_REPATRIATION", role: "coordinator", now: at, admissionId }),
        undone: `Undone: Return for ${patientOf(entry).formalName} · Nothing is recorded`,
      },
    );
  }

  function sendPlanToWard(entry: OutOfAreaEntry) {
    const admissionId = entry.admission.id;
    const draft = draftFor(admissionId);
    if (!canSendReturnPlan(draft)) return;
    const estimatedAt = instantFromEstimatedTimeInputs(draft.estimatedTime, draft.estimatedDay, now);
    if ((draft.mode !== "road" && draft.mode !== "flight") || draft.transportLegalStatus === undefined) {
      return;
    }
    const targetHospitalName = siteByCode(draft.homeHospital)?.name ?? draft.homeHospital;
    // An explicit "Agreed" answer is kept: sending the plan never records it as still pending.
    const wardAgreed = draft.receivingWardAgreed === true;
    const sentNotice = `Return recorded for ${patientOf(entry).formalName} to ${targetHospitalName}. ${
      wardAgreed
        ? "Return transfer movement waiting for bed placement at home health service."
        : "Return movement pending receiving ward agreement."
    }`;
    saveReturn(
      {
        type: "RECORD_REPATRIATION",
        role: "coordinator",
        now,
        admissionId,
        homeHospital: draft.homeHospital,
        receivingWardAgreed: wardAgreed,
        mode: draft.mode,
        ...(draft.provider === undefined ? {} : { provider: draft.provider }),
        cadNumber: draft.cadNumber.trim(),
        transportLegalStatus: draft.transportLegalStatus,
        ...(estimatedAt === undefined ? {} : { estimatedAt }),
        ...involuntaryReturnAnswers(draft),
      },
      {
        success: sentNotice,
        undo: (at) => ({ type: "UNDO_REPATRIATION", role: "coordinator", now: at, admissionId }),
        undone: `Undone: Return for ${patientOf(entry).formalName} · Nothing is recorded`,
      },
    );
  }

  function markWardAgreed(entry: OutOfAreaEntry) {
    const admissionId = entry.admission.id;
    const existing = recordOf(admissionId);
    if (!existing || existing.receivingWardAgreed) return;
    const targetHospitalName = siteByCode(existing.homeHospital)?.name ?? existing.homeHospital;
    const agreedNotice = `Return recorded for ${patientOf(entry).formalName} to ${targetHospitalName}. Return transfer movement waiting for bed placement at home health service.`;
    saveReturn(
      {
        type: "RECORD_REPATRIATION",
        role: "coordinator",
        now,
        admissionId,
        homeHospital: existing.homeHospital,
        receivingWardAgreed: true,
        mode: existing.mode,
        ...(existing.provider === undefined ? {} : { provider: existing.provider }),
        cadNumber: existing.cadNumber,
        transportLegalStatus: existing.transportLegalStatus,
        // The recorded departure estimate stands; agreeing the return never moves it.
        ...(existing.estimatedAt === undefined ? {} : { estimatedAt: existing.estimatedAt }),
        // #177: the plan's Form 4C and escort answers stand too.
        ...(existing.form4CReceived === undefined ? {} : { form4CReceived: existing.form4CReceived }),
        ...(existing.escortRequired === undefined ? {} : { escortRequired: existing.escortRequired }),
      },
      {
        success: agreedNotice,
        undo: (at) => ({ type: "UNDO_REPATRIATION", role: "coordinator", now: at, admissionId }),
        // Undo takes back only the agreement: the sent plan stays, awaiting the receiving ward.
        undone: `Undone: Ward agreement for ${patientOf(entry).formalName} · The return plan is back to awaiting the receiving ward`,
      },
    );
  }

  // Out of area "Flag early" (Josh, 3 Nov 2026): raised from the tap only, with Undo on the toast.
  function flagEarly(entry: OutOfAreaEntry, homeHospital: string) {
    const admissionId = entry.admission.id;
    const hospital = siteByCode(homeHospital)?.name ?? homeHospital;
    runStep(
      { type: "FLAG_RETURN_EARLY", role: "coordinator", now, admissionId, homeHospital },
      {
        success: `Flagged early for ${patientOf(entry).formalName}. The receiving ward at ${hospital}, the home team and Transport can see it`,
        undo: (at) => ({ type: "UNDO_FLAG_RETURN_EARLY", role: "coordinator", now: at, admissionId }),
        undone: `Undone: Flagged early for ${patientOf(entry).formalName}`,
      },
    );
  }

  function undoFlagEarly(entry: OutOfAreaEntry) {
    const admissionId = entry.admission.id;
    runStep(
      { type: "UNDO_FLAG_RETURN_EARLY", role: "coordinator", now, admissionId },
      { success: `Undone: Flagged early for ${patientOf(entry).formalName}` },
    );
  }

  // Audit A3-18 (13 Oct 2026): every card and the return sheet carry the legal status or form.
  const legalOf = (entry: OutOfAreaEntry): string | undefined =>
    stayLegalShort(entry.admission, { movements, patients, referrals });
  // Josh, 9 Nov 2026: the table says "Legal not recorded" once, with this count, above the rows.
  const legalMissing = entries.filter((entry) => !legalOf(entry)).length;

  const planPatient = (entry: OutOfAreaEntry): PlanPatient => {
    const info = patientOf(entry);
    return {
      // D-83: the return plan prints this field as the person's name, so it carries the surname-first form.
      displayName: info.formalName,
      umrn: info.umrn,
      profileHref: getPatientProfileHref(info),
      legal: legalOf(entry),
      onOrder: isOnOrder(stayLegalStatus(entry.admission, { movements, patients, referrals })),
    };
  };

  const renderPlan = (entry: OutOfAreaEntry, header: ReactNode | undefined, idPrefix: string, showActions = true) => (
    <ReturnPlan
      entry={entry}
      patient={planPatient(entry)}
      daysLabel={sinceArrivalLabel(entry, now)}
      dischargeOffset={offsetOf(entry)}
      now={now}
      draft={draftFor(entry.admission.id)}
      onDraft={(update) => {
        if (!repatSave.pending) updateDraft(entry.admission.id, update);
      }}
      pending={repatSave.pending}
      record={recordOf(entry.admission.id)}
      returnMovementId={returnMovementOf(entry.admission.id)}
      declinedBy={declinedByOf(entry.admission.id)}
      options={closerBedOptions(entry, units, now, ready)}
      notice={repatSave.error ?? repatNotice}
      onDismissNotice={() => {
        repatSave.clearError();
        setRepatNotice(null);
      }}
      onRecord={() => recordReturn(entry)}
      onSendToWard={() => sendPlanToWard(entry)}
      onMarkWardAgreed={() => markWardAgreed(entry)}
      earlyFlag={returnEarlyFlagOf(returnEarlyFlags, entry.admission.id)}
      onFlagEarly={(homeHospital) => flagEarly(entry, homeHospital)}
      onUndoFlagEarly={() => undoFlagEarly(entry)}
      header={header}
      idPrefix={idPrefix}
      showActions={showActions}
    />
  );

  /* ---- tools ---- */
  const summaryText = () => {
    const lines = [
      `Out of area: ${entries.length} away from home, ${plural(bedDays, "bed day", "bed days")}, longest ${plural(longest, "day", "days")}.`,
      `${countOf("due")} past their discharge date, ${countOf("noplan")} with no return plan.`,
      ...sorted.map((entry) => {
        const info = patientOf(entry);
        return `${info.formalName}, ${entry.admission.homeRegion}, ${sinceArrivalLabel(entry, now)}, ${dischargeText(offsetOf(entry))}, ${returnWords(entry)}`;
      }),
      "Synthetic demonstration figures. Not approved for clinical use.",
    ];
    return lines.join("\n");
  };
  async function copySummary() {
    try {
      await copyTextToClipboard(summaryText());
      setToolNote("Bed meeting summary copied");
    } catch {
      setToolNote("Copy is not available in this browser");
    }
  }

  function exportList() {
    const lines: (string | number)[][] = [
      ["Admission", "UMRN", "Home region", "Unit", "Site", "Travel time", "Discharge", "Return", "Since arrival"],
    ];
    for (const entry of sorted) {
      lines.push([
        entry.admission.id,
        patientOf(entry).umrn,
        entry.admission.homeRegion ?? "",
        entry.unit.name,
        siteByCode(entry.unit.siteCode)?.name ?? "",
        TRAVEL_BAND_LABELS[entry.band],
        dischargeText(offsetOf(entry)),
        returnWords(entry),
        sinceArrivalLabel(entry, now),
      ]);
    }
    try {
      downloadCsv("bedchart-synthetic-out-of-area.csv", lines, {
        asAt: formatSheetMoment(now, dayZero, { includeYearAndZone: true, zone }),
        scope:
          "Out-of-area admissions; the complete current ledger, regardless of search, highlights or the selected tab",
      });
    } catch {
      setToolNote("Export is not available in this browser");
    }
  }

  /* ---- right column rows ---- */
  const shiftStart = currentShiftStart(now);
  const shiftReturns: ShiftReturnRow[] = repatriations
    .filter((record) => record.at >= shiftStart)
    .map((record) => {
      const entry = entries.find((candidate) => candidate.admission.id === record.admissionId);
      return { record, entry };
    })
    .filter((row): row is { record: RepatriationRecord; entry: OutOfAreaEntry } => row.entry !== undefined)
    .sort((a, b) => (a.record.estimatedAt ?? Infinity) - (b.record.estimatedAt ?? Infinity))
    .map(({ record, entry }) => ({
      id: entry.admission.id,
      name: patientOf(entry).formalName,
      to: shortSiteName(record.homeHospital),
      mode: record.mode === "road" ? "Road" : "Flight",
      time: record.estimatedAt === undefined ? DEPART_TIME_NOT_RECORDED : formatInstant(record.estimatedAt),
      day: departureDayLabel(record, now),
    }));
  const leavingToday = repatriations.filter(
    (record) => leavesToday(record, now) && record.estimatedAt !== undefined && record.estimatedAt >= now,
  );
  const dueSoon = entries.filter((entry) => {
    const offset = offsetOf(entry);
    return offset === 0 || offset === 1;
  }).length;
  const regionRows = homeRegionBeds(entries, units, now, ready);
  const readyRows: ReadyRow[] = readyEntries.map((entry) => ({
    id: entry.admission.id,
    name: patientOf(entry).formalName,
    detail: entry.admission.blockReason ?? `${entry.admission.homeRegion} · ${TRAVEL_SHORT[entry.band]}`,
    detailIsReason: entry.admission.blockReason !== null,
    overdue: dischargeShort(offsetOf(entry)),
    returnShort: RETURN_STATUS_SHORT[statusOf(entry)],
  }));
  const startedRows = entries.filter(planStarted).map((entry) => ({
    id: entry.admission.id,
    name: patientOf(entry).formalName,
    left: missingAnswers(draftFor(entry.admission.id)).length,
  }));

  const counts = (
    <p className="sr-only" data-testid="ward-out-of-area-counts">
      <span data-testid="ward-out-of-area-count-people">
        {entries.length} {entries.length === 1 ? "person is" : "people are"} recorded as being in a bed far from home.
      </span>{" "}
      <span data-testid="ward-out-of-area-count-not-banded">{notBanded} more could not be placed in a band.</span>
    </p>
  );

  /* ---- page top (Josh approved, 9 Nov 2026): figures, the next return, two chips, Days away ---- */
  const heroTitle = (
    <>
      {/* H-0887: the page heading names the page, not only the count. */}
      <SrOnly>Out of area:</SrOnly> {entries.length} away <span className={pageTop.titleSoft}>from home</span>
    </>
  );
  const shareMenu = (
    <Menu
      label="Share"
      align="end"
      items={[
        {
          id: "copy",
          label: <span data-testid="ward-out-of-area-copy">Copy for bed meeting</span>,
          icon: ClipboardCopy,
          onSelect: copySummary,
        },
        {
          id: "export",
          label: <span data-testid="ward-out-of-area-export">Export list</span>,
          icon: Download,
          onSelect: exportList,
        },
        {
          id: "print",
          label: <span data-testid="ward-out-of-area-print">Print list</span>,
          icon: Printer,
          onSelect: () => printPage(),
        },
      ]}
      trigger={(props) => (
        <button type="button" {...props} className={heroChipClassName} data-testid="ward-out-of-area-share">
          <Icon icon={Share2} size={16} />
          <span>Share</span>
          <Icon icon={ChevronDown} size={14} />
        </button>
      )}
    />
  );
  const heroAside = (
    <>
      {toolNote && !isPhone ? (
        <span className={styles.heroNote} role="status">
          {toolNote}
        </span>
      ) : null}
      {isPhone ? null : shareMenu}
      <LiveChip state="live" onHero age={formatInstant(now)} />
    </>
  );
  // V3-47 (13 Dec 2026 audit): with nobody away, the zero figures and the all-zero Days away band
  // said the same empty fact again; the hero keeps its title and one line, the card says the rest.
  const nobodyAway = entries.length === 0;
  const heroTop = (
    <HeroTop
      figures={
        nobodyAway ? undefined : (
          <HeroFigures
            label="Away from home figures"
            items={[
              {
                id: "due",
                value: countOf("due"),
                label: "date passed",
                onClick: () => toggleHighlight("due"),
                pressed: highlight === "due",
                testId: "ward-out-of-area-figure-due",
              },
              {
                id: "noplan",
                value: countOf("noplan"),
                label: "no return plan",
                onClick: () => toggleHighlight("noplan"),
                pressed: highlight === "noplan",
                testId: "ward-out-of-area-figure-noplan",
              },
            ]}
          />
        )
      }
      act={
        nextUp ? (
          <HeroAct
            tone="warning"
            title={`Next return: ${patientOf(nextUp).formalName}`}
            titleTestId="ward-out-of-area-next-return"
            action={{
              label: "Plan next return",
              phoneLabel: "Plan",
              onClick: () => selectPlacement(nextUp.admission.id),
              testId: "ward-out-of-area-plan-next",
            }}
          />
        ) : (
          // CARE-8: with nobody listed and some records unchecked, "everyone has a plan" would claim too much.
          <HeroAct
            tone="calm"
            title={entries.length === 0 && notBanded > 0 ? "No returns to plan" : "Everyone has a return plan"}
          />
        )
      }
      chips={
        // Design review (27 Nov 2026): on a tablet or laptop Share sits at the title row's right end
        // (in the hero's aside), so only the phone keeps it as a chip row.
        isPhone ? (
          <HeroQuickChips
            label="Out of area actions"
            // Audit two #28: Copy summary and Export are one Share chip.
            items={[{ id: "share", label: "Share", node: shareMenu }]}
          />
        ) : undefined
      }
      band={
        nobodyAway ? undefined : (
          <DaysAwayBand
            entries={entries}
            now={now}
            bedDays={bedDays}
            longest={longest}
            highlight={highlight}
            onToggle={toggleHighlight}
          />
        )
      }
    />
  );

  /* ---- phone ---- */
  if (isPhone) {
    const phonePeople: PhonePerson[] = sorted.map((entry) => {
      const info = patientOf(entry);
      const record = recordOf(entry.admission.id);
      return {
        entry,
        // F-06 (phone review, Oct 2026): family name first, as on the census.
        name: info.formalName,
        umrn: info.umrn,
        profileHref: getPatientProfileHref(info),
        legal: legalOf(entry),
        daysLabel: sinceArrivalLabel(entry, now),
        offset: offsetOf(entry),
        status: statusOf(entry),
        started: planStarted(entry),
        reviewPassed: reviewPassedOf(entry),
        record,
        highlighted: isHighlighted(entry),
        who: whoseMove(draftFor(entry.admission.id), record, declinedByOf(entry.admission.id)),
      };
    });
    return (
      <div className={styles.screen} data-testid="ward-out-of-area-board" data-ward-design="v8-a">
        <main id="main-content" className={cx(styles.main, styles.phoneMain)}>
          <OutOfAreaPhone
            hero={
              <Hero level={1} className={cx(pageTop.hero, folderTabClasses.hero)} title={heroTitle} aside={heroAside}>
                {heroTop}
              </Hero>
            }
            people={phonePeople}
            emptyLine={outOfAreaEmptyLine(notBanded)}
            notBanded={notBanded}
            returnTimes={repatriations.map((record) => record.at)}
            query={searchQuery}
            onQuery={setSearchQuery}
            anyHighlight={anyHighlight}
            highlightedCount={highlightedCount}
            onClear={clearHighlights}
            readyIds={readyEntries.map((entry) => entry.admission.id)}
            leavingToday={leavingToday}
            now={now}
            selectedId={selectedId}
            onSelect={(id) => setSelectedId(id)}
            onClose={() => setSelectedId(null)}
            toolNote={toolNote}
            renderPlan={(entry) => renderPlan(entry, undefined, "ward-out-of-area-phone-plan")}
            history={<HistoryList records={repatriations} entries={entries} patientOf={patientOf} now={now} />}
            historyCount={repatriations.length}
            shift={
              <ShiftCard
                idPrefix="ward-out-of-area-phone"
                label={shiftLabel(now)}
                returns={shiftReturns}
                leaving={leavingToday.length}
                dueSoon={dueSoon}
                onPick={(id) => setSelectedId(id)}
              />
            }
            beds={
              <HomeBedsCard
                idPrefix="ward-out-of-area-phone"
                rows={regionRows}
                region={region}
                onRegion={toggleRegion}
                notBanded={notBanded}
              />
            }
          />
          {counts}
          {unlistedDrawer}
          <WardPrototypeFooter
            testId="ward-out-of-area-governance"
            note="People in a bed away from home · Synthetic demonstration figures · Not approved for clinical use"
          />
        </main>
      </div>
    );
  }

  /* ---- desktop ---- */
  // A highlight with nobody in it is hidden (design audit B19), unless it is the one switched on.
  const pill = (key: HighlightKey, label: string) =>
    countOf(key) === 0 && highlight !== key ? null : (
      <button
        key={key}
        type="button"
        className={styles.pill}
        aria-pressed={highlight === key}
        data-testid={`ward-out-of-area-highlight-${key}`}
        onClick={() => toggleHighlight(key)}
      >
        {label}
        <span className={styles.pillCount}>{countOf(key)}</span>
      </button>
    );

  // Drawer review (6 Nov 2026): the return plan opens in the kit drawer at every width, as Home,
  // Capacity and Transport do. The register keeps the full width and the page's one scroll; the
  // drawer's body is the only scroll inside it, and its foot holds the next step.
  const planDrawer = selected
    ? (() => {
        const patient = planPatient(selected);
        const status = statusOf(selected);
        const pager = (
          <span className={styles.drawerPager}>
            <span role="status" className={styles.planPosition}>
              <SrOnly>Synthetic patient </SrOnly>
              {selectedIndex + 1} of {sorted.length}
            </span>
            <Button
              variant="ghost"
              size="sm"
              iconOnly
              icon={ChevronLeft}
              aria-label="Inspect previous patient"
              disabled={selectedIndex <= 0}
              onClick={() => step(-1)}
            />
            <Button
              variant="ghost"
              size="sm"
              iconOnly
              icon={ChevronRight}
              aria-label="Inspect next patient"
              disabled={selectedIndex < 0 || selectedIndex >= sorted.length - 1}
              onClick={() => step(1)}
            />
          </span>
        );
        return (
          <PanelDrawer
            open
            onClose={returnToOverview}
            title={patient.displayName}
            titleId="ward-out-of-area-plan-title"
            subtitle={
              <span className={styles.drawerSubtitle}>
                <span className={styles.mono}>{patient.umrn}</span>
                <span aria-hidden="true">·</span>
                <span>{patient.legal ?? "Legal not recorded"}</span>
              </span>
            }
            tag={<StatusPill tone={STATUS_TAG_TONE[status]}>{RETURN_STATUS_SHORT[status]}</StatusPill>}
            closeLabel="Return to cohort overview"
            testId="ward-out-of-area-subject"
            className={styles.planDrawer}
            bodyClassName={styles.planDrawerBody}
            bodyLabel="Return plan"
            foot={
              <ReturnPlanActions
                draft={draftFor(selected.admission.id)}
                record={recordOf(selected.admission.id)}
                now={now}
                pending={repatSave.pending}
                earlyFlag={returnEarlyFlagOf(returnEarlyFlags, selected.admission.id)}
                onFlagEarly={(homeHospital) => flagEarly(selected, homeHospital)}
                onUndoFlagEarly={() => undoFlagEarly(selected)}
                onRecord={() => recordReturn(selected)}
                onSendToWard={() => sendPlanToWard(selected)}
                onMarkWardAgreed={() => markWardAgreed(selected)}
                pager={pager}
              />
            }
          >
            {renderPlan(selected, undefined, "ward-out-of-area-plan", false)}
          </PanelDrawer>
        );
      })()
    : null;

  return (
    <div className={styles.screen} data-testid="ward-out-of-area-board" data-ward-design="v8-a">
      <main id="main-content" className={styles.main}>
        <Hero level={1} className={cx(pageTop.hero, folderTabClasses.hero)} title={heroTitle} aside={heroAside}>
          {heroTop}
        </Hero>
        {/* Page tops (9 Nov 2026): Away now and History as the folder tabs, the highlights after them. */}
        <FolderTabs label="Out of area views" value={tab} testId="ward-out-of-area-tabs">
          <Tabs
            className={folderTabClasses.switch}
            label="Out of area view"
            idPrefix="ward-out-of-area-view"
            value={tab}
            onChange={setTab}
            items={[
              { id: "now", label: "Away now", count: entries.length },
              // Page tops: History shows no 0, as Governance's Audit trail.
              { id: "history", label: "History", count: repatriations.length || undefined },
            ]}
          />
          {tab === "now" &&
          (["air", "road", "notagreed", "bed"] as const).some((key) => countOf(key) > 0 || highlight === key) ? (
            <>
              <span className={folderTabClasses.rule} aria-hidden="true" />
              <div className={cx(folderTabClasses.filters, styles.pills)} role="group" aria-label="Highlight people">
                {/* Audit two #69: Date passed and No plan are the hero's figures, so they are not repeated here. */}
                {pill("air", "Air only")}
                {pill("road", TRAVEL_SHORT.three_hours_or_more)}
                {pill("notagreed", "Not agreed")}
                {pill("bed", "Awaiting home bed")}
              </div>
            </>
          ) : null}
        </FolderTabs>

        {tab === "now" && entries.length === 0 ? (
          // Audit three #68 (mock-up): nobody away, so every figure is zero. The register and the three
          // overview cards give way to one empty state; the hero stays, and so does the line that says
          // how many have no travel time recorded (D-174).
          // It is the Away now tab's panel, so the tab's aria-controls names a real element.
          <Card
            data-testid="ward-out-of-area-empty-state"
            role="tabpanel"
            id="ward-out-of-area-view-panel-now"
            aria-labelledby="ward-out-of-area-view-tab-now"
          >
            <OutOfAreaEmpty
              notBanded={notBanded}
              returnTimes={repatriations.map((record) => record.at)}
              now={now}
              checkedAt
              countTestId="ward-out-of-area-empty"
              action={
                repatriations.length > 0 ? (
                  <Button variant="sec" size="sm" onClick={() => setTab("history")}>
                    {repatriations.length === 1 ? "See 1 return" : `See ${repatriations.length} returns`}
                  </Button>
                ) : undefined
              }
            />
            {/* The page's counts for screen readers stay on every layout, the empty state included. */}
            {counts}
          </Card>
        ) : (
          <div className={styles.layout}>
            <Card
              className={styles.registerCard}
              aria-labelledby="ward-out-of-area-entries-title"
              data-testid="ward-out-of-area-entries"
            >
              <h2 id="ward-out-of-area-entries-title" className="sr-only">
                Away from home register
              </h2>
              <div className={styles.toolbar}>
                {tab === "now" ? (
                  <span className={styles.toolbarTools}>
                    <TextInput
                      ref={searchRef}
                      icon={Search}
                      boxClassName={styles.searchBox}
                      placeholder="Name, UMRN or ward"
                      aria-label="Highlight people by name, UMRN or ward"
                      value={searchQuery}
                      onChange={(event) => setSearchQuery(event.target.value)}
                      onClear={() => setSearchQuery("")}
                    />
                    <Segmented
                      label="Sort placements"
                      value={sortOrder}
                      onChange={setSortOrder}
                      items={[
                        { id: "ledger", label: "Ledger" },
                        { id: "days", label: "Days away" },
                        { id: "patient", label: "Name" },
                      ]}
                    />
                  </span>
                ) : (
                  // Gate r10 FIX 7: the History card's head names its list instead of an empty band.
                  <h3 className={styles.toolbarTitle}>Returns this session</h3>
                )}
              </div>
              {counts}

              {tab === "history" ? (
                <div
                  role="tabpanel"
                  id="ward-out-of-area-view-panel-history"
                  aria-labelledby="ward-out-of-area-view-tab-history"
                >
                  <HistoryList records={repatriations} entries={entries} patientOf={patientOf} now={now} />
                </div>
              ) : (
                <div
                  role="tabpanel"
                  id="ward-out-of-area-view-panel-now"
                  aria-labelledby="ward-out-of-area-view-tab-now"
                >
                  <div className={styles.hlLine}>
                    <span aria-live="polite">
                      {anyHighlight ? (
                        <>
                          <b className={styles.mono}>{highlightedCount}</b> of {entries.length}{" "}
                          <SrOnly>synthetic records</SrOnly> highlighted, all rows stay
                        </>
                      ) : (
                        <>{entries.length} synthetic records</>
                      )}
                      {legalMissing > 0 ? (
                        <span data-testid="ward-out-of-area-legal-missing">
                          {" "}
                          · Legal not recorded for <b className={styles.mono}>{legalMissing}</b>
                        </span>
                      ) : null}
                    </span>
                    {anyHighlight ? (
                      <Button variant="ghost" size="sm" onClick={clearHighlights}>
                        Clear
                      </Button>
                    ) : null}
                    <span className={styles.keys} aria-hidden="true" data-kbd-hint="">
                      Press <kbd>/</kbd> to search, <kbd>J</kbd> <kbd>K</kbd> to move
                    </span>
                  </div>
                  {entries.length === 0 ? (
                    <EmptyState testId="ward-out-of-area-empty" title={outOfAreaEmptyLine(notBanded)} />
                  ) : (
                    <WardTable
                      className={cx(tableClasses.table, styles.table)}
                      wrapperClassName={styles.tableScroll}
                      testId="ward-out-of-area-table"
                      ariaLabel="Out-of-area placement register"
                    >
                      <colgroup>
                        <col className={styles.colPatient} />
                        <col className={styles.colRegion} />
                        <col className={styles.colPlace} />
                        <col className={styles.colDischarge} />
                        {planVaries ? <col className={styles.colReturn} /> : null}
                        <col className={styles.colDays} />
                      </colgroup>
                      <thead>
                        <tr>
                          <th scope="col">Patient</th>
                          <th scope="col">Home region</th>
                          <th scope="col">Placement</th>
                          <th scope="col">Discharge</th>
                          {planVaries ? <th scope="col">Return</th> : null}
                          <th scope="col" className={cx(tableClasses.num, styles.daysHead)}>
                            Days away
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {sorted.map((entry) => {
                          const info = patientOf(entry);
                          const href = getPatientProfileHref(info);
                          const site = siteByCode(entry.unit.siteCode);
                          const isSelected = entry.admission.id === selectedId;
                          const lit = isHighlighted(entry);
                          const offset = offsetOf(entry);
                          const status = statusOf(entry);
                          const record = recordOf(entry.admission.id);
                          return (
                            <tr
                              key={entry.admission.id}
                              data-testid={`ward-out-of-area-row-${entry.admission.id}`}
                              data-highlighted={lit || undefined}
                              data-dim={anyHighlight && !lit ? "true" : undefined}
                              className={cx(styles.row, isSelected && tableClasses.selected)}
                              aria-selected={isSelected}
                              tabIndex={0}
                              aria-label={`View placement detail for ${info.formalName} (${info.umrn}), ${entry.admission.homeRegion} in ${entry.unit.name}`}
                              onClick={(event) => selectPlacement(entry.admission.id, event.currentTarget)}
                              onKeyDown={(event) => {
                                if (
                                  event.target === event.currentTarget &&
                                  (event.key === "Enter" || event.key === " ")
                                ) {
                                  event.preventDefault();
                                  selectPlacement(entry.admission.id, event.currentTarget);
                                }
                              }}
                            >
                              <td>
                                <span className={styles.two}>
                                  <b title={info.formalName}>{info.formalName}</b>
                                  <span className={styles.legalUmrn}>
                                    {/* UX audit (21 Oct 2026): a stay with none recorded says so in the table,
                                      so the gap shows before a return trip is planned. Design audit B18
                                      (5 Nov 2026), drawer review (6 Nov 2026): the dot stays with the legal
                                      words, so a wrapped line never starts with a dot. */}
                                    {/* Josh, 9 Nov 2026: "Legal not recorded" is said once above the table
                                      with its count, not on every row; a recorded status still shows here. */}
                                    {legalOf(entry) ? (
                                      <>
                                        <span className={styles.umrnPair}>
                                          {legalOf(entry)}
                                          <span aria-hidden="true"> ·</span>
                                        </span>{" "}
                                        {/* H-32 (5 Dec 2026): the stay and the patient record disagree. */}
                                        <StatusesDifferChip
                                          id={entry.admission.id}
                                          statuses={stayDifferingLegalStatuses(entry.admission, {
                                            movements,
                                            patients,
                                            referrals,
                                          })}
                                        />{" "}
                                      </>
                                    ) : null}
                                    <span className={styles.umrnPair}>
                                      {href ? (
                                        <Link
                                          href={href}
                                          className={styles.umrnLink}
                                          onClick={(event) => event.stopPropagation()}
                                          title={`Open profile for ${info.formalName} (${info.umrn})`}
                                        >
                                          {info.umrn}
                                        </Link>
                                      ) : (
                                        <span className={styles.mono}>{info.umrn}</span>
                                      )}
                                    </span>
                                  </span>
                                </span>
                              </td>
                              <td>
                                <span className={styles.two}>
                                  <span className={styles.cellText}>{entry.admission.homeRegion}</span>
                                  <span className={styles.travel} title={TRAVEL_BAND_LABELS[entry.band]}>
                                    <TravelIcon entry={entry} />
                                    <span aria-hidden="true">{TRAVEL_SHORT[entry.band]}</span>
                                    <SrOnly>{TRAVEL_BAND_LABELS[entry.band]}</SrOnly>
                                  </span>
                                </span>
                              </td>
                              <td>
                                <span className={styles.two}>
                                  <span className={styles.cellText} title={entry.unit.name}>
                                    {entry.unit.name}
                                  </span>
                                  <span title={site?.name}>
                                    {site ? shortSiteName(site.code) : "Site not recorded"}
                                  </span>
                                </span>
                              </td>
                              <td>
                                <span className={styles.two}>
                                  <span
                                    className={cx(styles.status, offset !== null && offset < 0 && styles.inkWarning)}
                                  >
                                    {offset === null ? (
                                      <StatusGlyph tone="neutral" size={9} />
                                    ) : offset < 0 ? (
                                      <StatusGlyph tone="warning" size={9} />
                                    ) : null}
                                    {dischargeText(offset)}
                                  </span>
                                  <span title={entry.admission.blockReason ?? undefined}>
                                    {entry.admission.blockReason ??
                                      (entry.admission.expectedDischargeAt === null
                                        ? "Not set"
                                        : dateOf(entry.admission.expectedDischargeAt, dayZero))}
                                  </span>
                                </span>
                              </td>
                              {planVaries ? (
                                <td>
                                  <ReturnCell
                                    status={status}
                                    record={record}
                                    home={homeReturnOf(entry.admission.id)}
                                    declinedBy={declinedByOf(entry.admission.id)}
                                    reviewPassed={reviewPassedOf(entry)}
                                    left={missingAnswers(draftFor(entry.admission.id)).length}
                                  />
                                </td>
                              ) : null}
                              <td className={cx(tableClasses.num, styles.away)}>{sinceArrivalLabel(entry, now)}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </WardTable>
                  )}
                </div>
              )}
            </Card>

            {/* Drawer review (6 Nov 2026): the overview cards sit in a row under the register, not a
              sticky rail with its own scroll, so the register keeps the full width. A chosen person's
              plan opens in the drawer over the page. */}
            <div className={styles.side}>
              <ShiftCard
                idPrefix="ward-out-of-area"
                label={shiftLabel(now)}
                returns={shiftReturns}
                leaving={leavingToday.length}
                dueSoon={dueSoon}
                onPick={(id) => selectPlacement(id)}
              />
              <HomeBedsCard
                idPrefix="ward-out-of-area"
                rows={regionRows}
                region={region}
                onRegion={toggleRegion}
                foldUnchosen
              />
              {/* Pressing Date passed lights the same people in the register, so the list steps aside. */}
              {highlight === "due" ? null : (
                <ReadyCard
                  idPrefix="ward-out-of-area"
                  // The open plan drawer carries the subject test id while a person is chosen.
                  testId={selected ? "ward-out-of-area-ready" : "ward-out-of-area-subject"}
                  bodyTestId="ward-out-of-area-subject-empty"
                  rows={readyRows}
                  started={startedRows}
                  onPick={(id) => selectPlacement(id)}
                />
              )}
            </div>
            {planDrawer}
          </div>
        )}
        {unlistedDrawer}

        <WardPrototypeFooter
          testId="ward-out-of-area-governance"
          note="People in a bed away from home · Synthetic demonstration figures · Not approved for clinical use"
        />
      </main>
    </div>
  );
}

function ReturnCell({
  status,
  record,
  home,
  declinedBy,
  reviewPassed,
  left,
}: {
  status: ReturnStatus;
  record: RepatriationRecord | undefined;
  home: HomeServiceReturnRecord | undefined;
  declinedBy: string | undefined;
  /** R2-3-10: the home service review day has ended, in words. */
  reviewPassed: string | undefined;
  left: number;
}) {
  if (status === "none") {
    return (
      <span className={cx(styles.status, styles.quiet)}>
        <StatusGlyph tone={STATUS_TONE.none} size={9} />
        No plan
      </span>
    );
  }
  const fromHome = !record && home !== undefined;
  const head =
    fromHome || status === "ward_declined"
      ? RETURN_STATUS_SHORT[status]
      : status === "started"
        ? "Started"
        : status === "not_agreed"
          ? "Not agreed"
          : "Agreed";
  const sub = fromHome
    ? shortSiteName(home.homeHospital)
    : status === "ward_declined"
      ? declinedBy
      : status === "started"
        ? left
          ? `${left} to answer`
          : "Ready to record"
        : status === "agreed"
          ? `${shortSiteName(record!.homeHospital)}, bed to place`
          : shortSiteName(record!.homeHospital);
  return (
    <span className={styles.two}>
      <span className={styles.status}>
        <StatusGlyph tone={STATUS_TONE[status]} size={9} />
        {head}
      </span>
      <span title={sub}>{sub}</span>
      {reviewPassed ? <span className={cx(styles.status, styles.inkWarning)}>{reviewPassed}</span> : null}
    </span>
  );
}

/** Page tops: the short band words for the four Days away groups ("<7", "7–29", "30–89", "90+"). */
const DAYS_AWAY_SHORT: Record<string, string> = { under7: "<7", week: "7–29", month: "30–89", long: "90+" };

/**
 * Days away, in the four display groups, as the hero's band (page tops, 9 Nov 2026). Each cell
 * highlights its rows; the aside holds the bed days (once a hero figure and the register's foot
 * line) and names the longest stay away.
 */
function DaysAwayBand({
  entries,
  now,
  bedDays,
  longest,
  highlight,
  onToggle,
}: {
  entries: OutOfAreaEntry[];
  now: Instant;
  bedDays: number;
  longest: number;
  highlight: HighlightKey | null;
  onToggle: (key: HighlightKey) => void;
}) {
  return (
    <HeroBand
      title="Days away"
      testId="ward-out-of-area-days-away"
      aside={
        <span data-testid="ward-out-of-area-bed-days">
          <b>{bedDays}</b> {bedDays === 1 ? "bed day" : "bed days"} · longest <b>{longest}</b>{" "}
          {longest === 1 ? "day" : "days"}
        </span>
      }
      cells={DAYS_AWAY_GROUPS.map((group) => {
        const key = `age:${group.id}` as HighlightKey;
        const n = entries.filter((entry) => inDaysAwayGroup(entry, now, group.id)).length;
        return {
          id: group.id,
          label: DAYS_AWAY_SHORT[group.id] ?? group.label,
          value: n,
          pressed: highlight === key,
          // CB-3: the visible band and count lead the name (axe label-content-name-mismatch).
          ariaLabel: `${DAYS_AWAY_SHORT[group.id] ?? group.label} ${n}, away for ${group.label.toLowerCase()} days`,
          onClick: () => onToggle(key),
        };
      })}
    />
  );
}

function HistoryList({
  records,
  entries,
  patientOf,
  now,
}: {
  records: RepatriationRecord[];
  entries: OutOfAreaEntry[];
  patientOf: (entry: OutOfAreaEntry) => ResolvedPatientInfo;
  now: Instant;
}) {
  if (records.length === 0) {
    return (
      <div className={styles.noMatches}>
        <EmptyState icon={MapIcon} title="No returns recorded this session" />
      </div>
    );
  }
  return (
    <ul className={styles.rowList}>
      {[...records]
        .sort((a, b) => b.at - a.at)
        .map((record) => {
          const entry = entries.find((candidate) => candidate.admission.id === record.admissionId);
          const name = entry ? patientOf(entry).formalName : "Left the ledger";
          return (
            <li key={record.admissionId} className={styles.historyRow}>
              <span className={styles.mono}>{formatInstantWithDay(record.at, now)}</span>
              <StatusGlyph tone="success" size={10} />
              <span className={styles.two}>
                <b>{name}</b>
                <span>
                  {siteByCode(record.homeHospital)?.name ?? record.homeHospital} ·{" "}
                  {record.receivingWardAgreed ? "ward agreed" : "ward not yet agreed"}
                </span>
              </span>
              <span className={styles.sub}>Coordinator</span>
            </li>
          );
        })}
    </ul>
  );
}

/**
 * How long this person has been in this bed, in whole days.
 */
export function sinceArrivalLabel(entry: OutOfAreaEntry, now: Instant): string {
  const days = daysInBed(entry.admission, now);
  if (days === null) return "Arrival not recorded";
  if (days === 0) return "Under a day";
  return `${days} ${days === 1 ? "day" : "days"}`;
}
