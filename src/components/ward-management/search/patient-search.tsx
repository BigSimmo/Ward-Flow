"use client";

import { areCharacterShortcutsEnabled } from "@/components/ward-management/shell/ward-character-shortcuts";
import { wardScrollBehavior } from "@/components/ward-management/ward-scroll";
import Link from "next/link";
import {
  useCallback,
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from "react";
import { UserPlus } from "lucide-react";
import {
  Card,
  FolderTabs,
  folderTabClasses,
  Hero,
  HeroBand,
  HeroQuickChips,
  HeroTop,
  Icon,
  Segmented,
  LiveChip,
  SearchField,
  buttonClass,
  cx,
  useMediaQuery,
} from "@/components/wf";

import { searchPatients } from "@/components/ward-management/ward-derivations";
import { formatInstant, formatSheetMoment } from "@/components/ward-management/ward-clock";
import {
  useDueSoonThresholds,
  useWardFlowClock,
  useWardFlowSelect,
} from "@/components/ward-management/ward-flow-provider";
import {
  findPatients,
  foldPatientSearchHaystack,
  foldPatientSearchText,
} from "@/components/ward-management/ward-patients";
import { readPatientQuery } from "@/components/ward-management/ward-patient-query";
import { WARD_ADD_PERSON_HREF } from "@/components/ward-management/ward-nav";
import { useCanOpenHref } from "@/components/ward-management/shell/ward-access";
import { useEffectiveWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { accessPlaceLabel } from "@/components/ward-management/shell/ward-access-labels";
import titles from "@/components/ward-management/page-top-title.module.css";
import { useRoleGate } from "@/components/ward-management/ward-role-gate";
import { resolveSubjectPatient } from "@/components/ward-management/ward-patient-resolver";

import { CensusBedNote, findBedOccupants } from "./bed-occupants";
import { recordSearch, type AccessEntry } from "./access-record";
import { handOffTypedPatientQuery, isNewTabClick, takeHandedOffPatientSearchText } from "./patient-query-handoff";
import { refusalFor } from "./search-refusals";
import { WardPrototypeFooter } from "@/components/ward-management/shell/ward-prototype-footer";

import {
  CENSUS_HIGHLIGHTS,
  buildCensus,
  censusLine,
  parseDob,
  splitTypedDob,
  sortCensusRows,
  type CensusGroup,
  type CensusHighlight,
  type CensusRow,
  type CensusSort,
} from "./patient-census";
import {
  CensusDetailDrawer,
  CensusEmpty,
  CensusHistory,
  CensusShareMenu,
  CensusTable,
  type CensusScrollPosition,
  countPeople,
  PhoneCensus,
} from "./patient-census-view";
import { ShiftSummary } from "./census-shift-summary";
import { CensusBeds } from "./census-beds";
import { searchBeds } from "./search-places";

import styles from "./search.module.css";
import cs from "./census.module.css";
import ct from "./census-top.module.css";
import {
  censusSections,
  countPatientStates,
  PATIENT_STATES,
  patientStateOf,
  type PatientStateFilter,
} from "./patient-states";
import { EdPlacementPrintSheet } from "./census-print";
import { usePrinting, usePrintScope } from "@/components/ward-management/use-printing";
import { patientPrintChoices } from "@/components/ward-management/ward-list-print-menu";
import { countGroups, highlightTest, resultId } from "./patient-search-model";
import { copyTextToClipboard } from "@/components/ward-management/ward-clipboard";
import { useAddressFilter } from "@/components/ward-management/ward-url-state";
import { rememberReturnRow, rowWithAttribute, useReturnedView, useReturnToPlace } from "../use-return-to-place";
import { useClockZoneLabel } from "@/components/ward-management/use-clock-zone-label";

const PATIENTS_ROUTE = "/bedchart/search";
const PATIENT_STATE_FILTERS: readonly PatientStateFilter[] = ["all", ...PATIENT_STATES.map((state) => state.id)];
/**
 * What Back brings back (`use-return-to-place.ts`): the census's tab, filters, order and opened
 * groups. The typed search text and the date of birth are never kept.
 */
type PatientsPlace = {
  censusScroll?: { top: number; left: number };
  highlight: CensusHighlight | null;
  censusSort: CensusSort;
  tab: "now" | "history";
  openGroups: Record<CensusGroup, boolean>;
  showAllWard: boolean;
};
/** The census row: a table row on desktop and tablet, the row's own button on a phone. */
const censusRow = (id: string) => rowWithAttribute("data-id", id);

export function PatientSearchPage({
  pageSwitch,
  heroTabs,
  initialQuery,
  onQueryChange,
}: {
  /** Find (mock-up, 26 Nov 2026): the Find tabs, drawn first in this page's tab row; the page is unchanged. */
  pageSwitch?: ReactNode;
  /** Find (mock-up): the Find tabs, drawn at the top of the hero. */
  heroTabs?: ReactNode;
  /** Find: words carried from another tab's search box, in memory only (never the address). */
  initialQuery?: string;
  /** Find: the search box's words, handed back so the next tab can carry them. */
  onQueryChange?: (query: string) => void;
} = {}) {
  const zone = useClockZoneLabel();
  const printing = usePrinting();
  const printScope = usePrintScope();
  const thresholds = useDueSoonThresholds();
  const {
    movements,
    referrals,
    units,
    patients,
    admissions,
    plannedAdmissions = [],
    dayZero,
  } = useWardFlowSelect("movements", "referrals", "units", "patients", "admissions", "plannedAdmissions", "dayZero");
  const registerAccess = useEffectiveWardAccess();
  const now = useWardFlowClock();
  // shell-6: a "Person not found" page can hand a UMRN over in memory, never in the address.
  const [typedText, setText] = useState(() => takeHandedOffPatientSearchText() ?? initialQuery ?? "");
  useEffect(() => {
    onQueryChange?.(typedText);
  }, [typedText, onQueryChange]);
  // Search audit, 8 Nov 2026: the census, its stage counts and the people list re-scan every record
  // per keystroke, so they read a deferred copy and the field itself never waits on them.
  // Audit three #62: a date of birth is typed into the same box; the rest of the words are the name.
  const typedSplit = splitTypedDob(readPatientQuery(typedText));
  const text = useDeferredValue(typedSplit.rest);
  const dob = typedSplit.dob ?? "";
  const dobOn = typedSplit.dob !== null;
  // Return to your place (usability item 3, 24 Oct 2026): null unless Back brought us here.
  const returned = useReturnedView<PatientsPlace>(PATIENTS_ROUTE);
  const [requestedSelectedId, setSelectedId] = useState<string | null>(null);
  const [copyNote, setCopyNote] = useState<string | null>(null);
  const [accessRecord, setAccessRecord] = useState<AccessEntry[]>([]);
  // Drawer review (6 Nov 2026): a chosen row opens in the kit right drawer at every width above the
  // phone, and the kit Sheet hands focus back to the row on close.
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [highlight, setHighlight] = useState<CensusHighlight | null>(returned?.highlight ?? null);
  const [censusSort, setCensusSort] = useState<CensusSort>(returned?.censusSort ?? "wait");
  const [tab, setTab] = useState<"now" | "history">(returned?.tab ?? "now");
  // PS1 (Josh, 3 Nov 2026): the register opens on everyone; a state narrows it.
  // R2-25-03 (card 30): kept in the address as a fixed id, so Back and a reload keep the narrowing.
  const [patientState, setPatientState] = useAddressFilter("status", PATIENT_STATE_FILTERS, "all");
  const [openGroups, setOpenGroups] = useState<Record<CensusGroup, boolean>>(
    returned?.openGroups ?? {
      ask: true,
      wait: true,
      found: true,
      move: true,
      ward: false,
      off: false,
    },
  );
  const [showAllWard, setShowAllWard] = useState(returned?.showAllWard ?? false);
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [flashKey, setFlashKey] = useState<string | null>(null);
  // Identity remains in this mounted component only; return memory holds numeric offsets.
  const censusScrollIdentity = JSON.stringify([text, dobOn, dob, highlight, censusSort, tab, patientState]);
  const censusScroll = useRef<CensusScrollPosition>({
    identity: censusScrollIdentity,
    top: returned?.censusScroll?.top ?? 0,
    left: returned?.censusScroll?.left ?? 0,
  });
  const readCensusScroll = useCallback(() => censusScroll.current, []);
  const recordCensusScroll = useCallback((position: CensusScrollPosition) => {
    censusScroll.current = position;
  }, []);
  useLayoutEffect(() => {
    // The table is absent on a phone, but changes to its view must still retire old offsets.
    if (censusScroll.current.identity !== censusScrollIdentity)
      censusScroll.current = { identity: censusScrollIdentity, top: 0, left: 0 };
  }, [censusScrollIdentity]);
  const currentPlace: PatientsPlace = {
    highlight,
    censusSort,
    tab,
    openGroups,
    showAllWard,
  };
  useReturnToPlace<PatientsPlace>(PATIENTS_ROUTE, currentPlace, censusRow, () => ({
    ...currentPlace,
    censusScroll:
      text.trim() === "" && !dobOn && patientState === "all" && censusScroll.current.identity === censusScrollIdentity
        ? { top: censusScroll.current.top, left: censusScroll.current.left }
        : { top: 0, left: 0 },
  }));

  const showToast = (msg: string) => setCopyNote(msg);

  useEffect(() => {
    // The record drawer is modal: the search behind it stays put until it closes.
    if (detailsOpen) return;
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || (e.key === "/" && !areCharacterShortcutsEnabled())) return;
      if ((e.key === "/" || (e.key === "k" && (e.metaKey || e.ctrlKey))) && !e.altKey) {
        const target = e.target as HTMLElement | null;
        const tagName = target?.tagName?.toLowerCase();
        if (tagName !== "input" && tagName !== "textarea" && tagName !== "select" && !target?.isContentEditable) {
          e.preventDefault();
          const input = document.querySelector<HTMLInputElement>('[data-testid="ward-patient-typeahead-input"]');
          input?.focus();
          input?.select();
        }
      }
    };
    window.addEventListener("keydown", handleGlobalKeyDown);
    return () => window.removeEventListener("keydown", handleGlobalKeyDown);
  }, [detailsOpen]);

  /*
   * Each row's person, as the table shows them: display name and record number. The engine's own
   * text match reads the record's id, department, ward, stage and owner, none of which holds the
   * name, so typing a name the table shows used to empty the table (9 Oct 2026).
   */
  const { subjectWords, subjectPerson } = useMemo(() => {
    const words = new Map<string, string>();
    const person = new Map<string, string>();
    const context = { patients, referrals, movements };
    for (const movement of movements) {
      const info = resolveSubjectPatient(movement, context);
      if (info.patient) person.set(movement.id, info.patient.id);
      words.set(movement.id, foldPatientSearchHaystack(`${info.displayName} ${info.formalName} ${info.umrn}`));
    }
    for (const referral of referrals) {
      const info = resolveSubjectPatient(referral, context);
      if (info.patient) person.set(referral.id, info.patient.id);
      words.set(referral.id, foldPatientSearchHaystack(`${info.displayName} ${info.formalName} ${info.umrn}`));
    }
    return { subjectWords: words, subjectPerson: person };
  }, [patients, referrals, movements]);

  const census = useMemo(
    () =>
      buildCensus({
        movements,
        referrals,
        units,
        patients,
        admissions,
        plannedAdmissions,
        now,
        thresholds,
        dayZero,
        // D-254: while the browser prints this screen, clock times take the 24-hour sheet face.
        face: printing ? "sheet" : "screen",
      }),
    [movements, referrals, units, patients, admissions, plannedAdmissions, now, dayZero, thresholds, printing],
  );

  const refusal = useMemo(() => refusalFor(text), [text]);

  const needle = foldPatientSearchText(text);
  const peopleIds = useMemo(
    () => new Set<string>(findPatients(patients, text).map((person) => person.id)),
    [patients, text],
  );
  // A numbered bed ("4B bed 4", or "bed 4" on a ward desk) lists who is in that bed, on the wards
  // this desk may open, and never people who only match those words elsewhere (card 27, 26 Dec 2026).
  const bedAnswer = useMemo(
    () =>
      findBedOccupants(
        text,
        registerAccess,
        units,
        admissions,
        census.rows,
        (stay) => resolveSubjectPatient(stay, { patients, referrals, movements }).patient?.id,
      ),
    [text, registerAccess, units, admissions, census, patients, referrals, movements],
  );

  // The open movements and waiting referrals a typed name, UMRN or place finds.
  const caseIds = useMemo(() => {
    const everyone = searchPatients(movements, referrals, units, { text: "" });
    if (needle === "") return new Set(everyone.map(resultId));
    const byRecord = new Set(searchPatients(movements, referrals, units, { text }).map(resultId));
    const byPlace = new Set(
      needle.length >= 2 ? census.rows.filter((row) => row.placeText.includes(needle)).map((row) => row.key) : [],
    );
    return new Set(
      everyone
        .map(resultId)
        .filter(
          (id) =>
            byRecord.has(id) ||
            byPlace.has(id) ||
            (subjectWords.get(id) ?? "").includes(needle) ||
            peopleIds.has(subjectPerson.get(id) ?? ""),
        ),
    );
  }, [movements, referrals, units, text, needle, subjectWords, subjectPerson, peopleIds, census]);

  const resetAllFilters = () => {
    setText("");
    setPatientState("all");
  };

  // ═══ THE CENSUS (Josh's pick, 9 Oct 2026: direction A with search bar 1) ═══
  // Every person the app holds, grouped by where they are now. The movement and referral rows answer
  // through `caseIds`; the bed and record rows answer the typed name, UMRN or place.
  const isPhone = usePhoneLayout();
  const dobIso = dobOn ? parseDob(dob) : null;
  const searching = needle !== "" || dobIso !== null;
  const visibleRows = useMemo(() => {
    const lifted = highlightTest(highlight);
    return sortCensusRows(
      (refusal ? [] : (bedAnswer?.rows ?? census.rows)).filter((row) => {
        if (bedAnswer) return dobIso === null || (row.dob ?? "").startsWith(dobIso);
        // A referral with a bed found has left the legacy record search (it only holds queued
        // referrals) but stays in the census, so it is filtered like a ward or person row instead of
        // dropped: dropping it made the list read "Bed found 31" under a hero "41" (device audit
        // 11 Oct 2026).
        const foundReferral = row.kind === "referral" && row.group === "found" && !caseIds.has(row.key);
        if ((row.kind === "movement" || row.kind === "referral") && !foundReferral) {
          // A place shown in the census also finds the case, not only the legacy record search.
          if (!caseIds.has(row.key)) return false;
        } else if (
          needle !== "" &&
          !row.searchText.includes(needle) &&
          !(row.patientRecordId !== null && peopleIds.has(row.patientRecordId)) &&
          !(needle.length >= 2 && row.placeText.includes(needle))
        ) {
          return false;
        }
        return dobIso === null || (row.dob ?? "").startsWith(dobIso);
      }),
      censusSort,
      lifted,
    );
  }, [census, refusal, caseIds, peopleIds, bedAnswer, needle, dobIso, censusSort, highlight]);

  const stateCounts = countPatientStates(visibleRows);
  const stateRows =
    patientState === "all" ? visibleRows : visibleRows.filter((row) => patientStateOf(row) === patientState);
  const stateItems = [
    { id: "all" as const, label: "Everyone", count: stateCounts.all },
    ...PATIENT_STATES.map((state) => ({ id: state.id, label: state.label, count: stateCounts[state.id] })),
  ];
  const chooseState = (next: PatientStateFilter) => {
    setTab("now");
    setPatientState(next);
  };
  // Page tops (Josh, 9 Nov 2026): the switch is the page's folder tabs under the hero, at every width.
  const stateTabs = (
    <FolderTabs label="Where people are now" value={patientState} className={ct.folder} testId="ward-patient-states">
      {/* Find (mock-up): the page's own switch keeps its folder tab look; Find's pinned and recent
          places (drawn only once used) take their own line under it. */}
      <Segmented<PatientStateFilter>
        className={folderTabClasses.switch}
        label="Where people are now"
        size="md"
        value={patientState}
        onChange={chooseState}
        items={stateItems}
      />
      {pageSwitch}
    </FolderTabs>
  );

  const groupTotals = countGroups(census.rows);
  const groupMatches = countGroups(visibleRows);
  const liveCount = census.rows.length - groupTotals.off;
  // shell-16: the highlight chips count what the search and filters leave, as the tiles do.
  const countedRows = searching ? visibleRows : census.rows;
  const highlightCounts = Object.fromEntries(
    CENSUS_HIGHLIGHTS.map((chip) => [chip.id, countedRows.filter(chip.test).length]),
  ) as Record<CensusHighlight, number>;

  // A search that finds exactly one person marks that row; the drawer opens only when a row is chosen.
  const selectedCensus =
    visibleRows.find((row) => row.key === requestedSelectedId) ??
    (searching && visibleRows.length === 1 ? visibleRows[0]! : null);
  const selectedId = selectedCensus?.key ?? null;
  // The drawer belongs to the row that opened it. If that row leaves the results the drawer closes,
  // and the open flag is cleared here (during render, not in an effect) so the shortcut comes back
  // and the drawer cannot reopen by itself if the row later returns.
  const drawerOpen = !isPhone && detailsOpen && requestedSelectedId !== null && selectedId === requestedSelectedId;
  if (detailsOpen && !drawerOpen) setDetailsOpen(false);

  const selectRow = (row: CensusRow) => {
    rememberReturnRow(PATIENTS_ROUTE, row.key);
    setSelectedId(row.key);
    setExpandedKey((current) => (current === row.key ? null : row.key));
    // The phone opens its own sheet from the expanded row; every wider page uses the drawer.
    if (!isPhone) setDetailsOpen(true);
  };

  // "This shift" shortcuts (longest wait, first expired pull) open the person and bring the row
  // into view with a brief flash, as before the drawer move.
  const jumpToRow = (row: CensusRow) => {
    setTab("now");
    setOpenGroups((current) => ({ ...current, [row.group]: true }));
    if (row.group === "ward") setShowAllWard(true);
    selectRow(row);
    setFlashKey(row.key);
    window.setTimeout(() => {
      document
        .querySelector(`[data-id="${CSS.escape(row.key)}"]`)
        ?.scrollIntoView({ block: "center", behavior: wardScrollBehavior() });
    }, 30);
    window.setTimeout(() => setFlashKey(null), 1800);
  };

  const jumpToGroup = (group: CensusGroup) => {
    setTab("now");
    setOpenGroups((current) => ({ ...current, [group]: true }));
    window.setTimeout(() => {
      document
        .getElementById(`ward-patient-search-group-${group}`)
        ?.scrollIntoView({ block: "start", behavior: wardScrollBehavior() });
    }, 30);
  };

  const copyText = (body: string, done: string) => {
    copyTextToClipboard(body).then(
      () => showToast(done),
      () => showToast("Copy was blocked by the browser"),
    );
  };
  const copyRow = (row: CensusRow) => copyText(`${censusLine(row)} (synthetic)`, "Summary copied");
  const copyList = () => {
    const chip = CENSUS_HIGHLIGHTS.find((entry) => entry.id === highlight);
    // PS1: copy what the state switch shows. Everyone keeps the old open-flow list (no ward or
    // Not active rows); a chosen state copies its own rows.
    const list = chip
      ? stateRows.filter(chip.test)
      : patientState === "all"
        ? stateRows.filter((row) => row.group !== "ward" && row.group !== "off")
        : stateRows;
    // MR-10 (26 Dec 2026): a list that leaves anyone out says so, how many, and what narrowed it. The
    // typed search is never copied, only that there was one.
    const everyone = refusal ? 0 : census.rows.length;
    const narrowedBy = [
      ...(chip ? [chip.label] : []),
      ...(patientState === "all" ? [] : [PATIENT_STATES.find((state) => state.id === patientState)!.label]),
      ...(typedText.trim() ? ["a search"] : []),
    ];
    const narrowed =
      list.length < everyone
        ? [
            `Not the whole list: ${list.length} of ${everyone} listed${
              narrowedBy.length > 0
                ? `, narrowed by ${narrowedBy.join(" and ")}`
                : ", without inpatients and people not active"
            }`,
          ]
        : [];
    copyText(
      [
        `Patients at ${formatSheetMoment(now, dayZero, { includeYearAndZone: true, zone })} (synthetic)`,
        ...narrowed,
        ...list.map((row) => `- ${censusLine(row)}`),
      ].join("\n"),
      `${list.length} ${list.length === 1 ? "row" : "rows"} copied`,
    );
  };

  // Print (option A, approved 18 Nov 2026): the whole list as the tab shows it, as Ctrl+P does, or a
  // short sheet of everyone in ED and in placement, from any tab. Ward, team and not active are left out.
  const shortRows = refusal ? [] : visibleRows.filter((row) => ["ed", "placement"].includes(patientStateOf(row)));
  // A choice with nobody in it is not offered to print; a phone is offered the short sheet only.
  const printChoices = patientPrintChoices({
    wholePeople: countPeople(refusal ? [] : stateRows),
    shortPeople: countPeople(shortRows),
    phone: isPhone,
  });

  // Export (feature 44): the rows on screen, never names; the builder loads on the click.
  const exportList = async () => {
    const narrowed = searching || patientState !== "all";
    (await import("./census-export")).downloadPatientList(
      stateRows,
      { wardName: (unitId) => units.find((unit) => unit.id === unitId)?.name ?? unitId },
      {
        asAt: formatSheetMoment(now, dayZero, { includeYearAndZone: true, zone }),
        scope: narrowed
          ? "Patients; the rows on screen, with the current search, filters and state applied"
          : "Patients; everyone on the list, no search or filter applied",
      },
    );
  };

  // While a search runs on the phone, a group with no match gives way to the first one with any.
  // Page tops (Josh, 9 Nov 2026): today's closures as one slim band; a tap opens History.
  const todayBand = (() => {
    const closed = census.closedToday;
    const count = (test: (outcome: string) => boolean) => closed.filter((row) => test(row.outcome)).length;
    const cell = (id: string, label: string, value: number) => ({
      id,
      label,
      value,
      onClick: () => setTab("history"),
      // The name starts with the cell's visible words (WCAG 2.5.3, label in name).
      ariaLabel: `${label} ${value} today, opens history`,
    });
    return (
      <HeroBand
        title="Today"
        testId="ward-patient-search-today"
        cells={[
          cell(
            "arrived",
            "Arrived",
            count((outcome) => outcome === "Arrived"),
          ),
          cell(
            "left",
            "Left",
            count((outcome) => outcome === "Discharged" || outcome === "Transferred"),
          ),
          cell(
            "stopped",
            "Did not proceed",
            count((outcome) => outcome === "Did not proceed"),
          ),
        ]}
      />
    );
  })();
  const scopePlace = accessPlaceLabel(registerAccess, units);
  const scopeWords = scopePlace === "Statewide" ? "statewide" : `at ${scopePlace}`;
  // shell-16: History lists every closure and search whatever is typed, so it shows no count while
  // a search is on rather than a figure that disagrees with the result.
  const historyCount = searching ? undefined : census.closedToday.length + accessRecord.length;
  // P165: only a desk whose role can add a patient is offered the way in (the page refuses the rest).
  const canOpenHref = useCanOpenHref();
  const gate = useRoleGate();
  const canAddPatient = canOpenHref(WARD_ADD_PERSON_HREF) && gate("ADD_PATIENT").allowed;
  const addPatientClick = (event: ReactMouseEvent<HTMLAnchorElement>) => {
    if (isNewTabClick(event)) {
      handOffTypedPatientQuery("", "carried");
      return;
    }
    handOffTypedPatientQuery(typedText, "carried");
  };

  const searchForm = (
    <form
      className={cx(cs.searchForm, isPhone && cs.searchFormPhone)}
      role="search"
      onSubmit={(event) => {
        event.preventDefault();
        const words = typedText.trim();
        if (words.length === 0) return;
        setAccessRecord((l) =>
          recordSearch(l, { words, text: typedSplit.rest, dob: dobOn ? dob : undefined, at: now }),
        );
      }}
    >
      {/* D-91: the kit's one page search field, with the date of birth beside it and the count under it. */}
      <div className={cs.searchRow}>
        <SearchField
          className={cs.searchMain}
          label="Find a person by name, UMRN, place or date of birth"
          placeholder={isPhone ? "Name, UMRN, place or DOB" : "Name, UMRN, place or DOB (DD/MM/YYYY)"}
          value={typedText}
          onValueChange={(next) => {
            setText(next);
            setTab("now");
          }}
          shortcut
          data-testid="ward-patient-typeahead-input"
          // The census, not a suggestion list, says how many people a search found. A date of birth
          // on its own reads as a plain total ("3 people"), as nothing was typed in the box.
          count={
            searching && !refusal
              ? {
                  shown: visibleRows.length,
                  total: needle === "" ? visibleRows.length : census.rows.length,
                  noun: "people",
                }
              : undefined
          }
        />
      </div>
    </form>
  );

  const history = (
    <CensusHistory
      searches={accessRecord}
      closed={census.closedToday}
      now={now}
      onRerun={(entry) => {
        setText(entry.text === undefined ? entry.words : [entry.text, entry.dob].filter(Boolean).join(" "));
        setTab("now");
      }}
    />
  );
  // D-682: a bed number with no ward named lists that bed on the wards this desk may open. With a ward
  // named, or on a ward desk, `bedAnswer` says who is in it.
  const beds =
    refusal || !bedAnswer?.wardMissing
      ? []
      : searchBeds(text, units, [], {
          admissions,
          patientIdFor: (admission) => resolveSubjectPatient(admission, { patients, referrals, movements }).patient?.id,
          canOpenHref,
        });
  const bedResults = tab === "now" && beds.length > 0 ? <CensusBeds key={text} beds={beds} /> : null;
  const empty = (
    <CensusEmpty
      bedsListed={beds.length > 0}
      query={`${text} ${dobOn ? dob : ""}`.trim()}
      onReset={resetAllFilters}
      nothingHeld={census.rows.length === 0 && !searching}
      addHref={canAddPatient ? WARD_ADD_PERSON_HREF : undefined}
      onAdd={addPatientClick}
    />
  );
  const bedNote = !refusal && bedAnswer && beds.length === 0 ? <CensusBedNote answer={bedAnswer} /> : null;
  const refusalNotice = refusal ? (
    <p className={cs.notice} role="status" aria-live="polite" data-testid="ward-patient-search-refusal">
      {refusal.sentence}
    </p>
  ) : null;

  return (
    <div
      className={styles.screen}
      data-testid="ward-patient-search"
      data-ward-design="v6"
      data-ward-rebuilt-screen="patient-search"
    >
      <main id="main-content" className={styles.main}>
        <div data-testid="ward-patient-search-cockpit" className={styles.v6HeroWrap}>
          <Hero
            // The hero title is the page's one h1 (a hidden "Patients" h1 no longer repeats it).
            level={1}
            className={cx(cs.censusHero, titles.hero, folderTabClasses.hero, isPhone && cs.heroPhone)}
            // WF-11 (live test, 4 Nov 2026): the title names the desk's real scope, since the counts are
            // that scope's, not the state's. Page tops (Josh, 9 Nov 2026): "Find a patient statewide".
            eyebrow={heroTabs}
            phoneEyebrow={heroTabs ? "show" : undefined}
            title={
              <>
                Find a patient <span className={titles.soft}>{scopeWords}</span>
              </>
            }
            aside={
              <>
                {/* Desktop: the Today band rides in the title line, before the Demo pill. */}
                {isPhone ? null : <div className={ct.titleBand}>{todayBand}</div>}
                <LiveChip state="live" onHero age={formatInstant(now)} />
              </>
            }
          >
            <HeroTop
              testId="ward-patient-search-top"
              act={
                <div className={cs.findRow}>
                  {searchForm}
                  {/* P140: Add patient sits apart from the live/Demo chip, so it is not a mis-tap. */}
                  {isPhone || !canAddPatient ? null : (
                    <Link
                      href={WARD_ADD_PERSON_HREF}
                      className={buttonClass({ variant: "light" })}
                      data-testid="ward-patient-search-add"
                      onClick={addPatientClick}
                    >
                      <Icon icon={UserPlus} size={16} />
                      <span>Add patient</span>
                    </Link>
                  )}
                </div>
              }
              chips={
                isPhone ? (
                  <HeroQuickChips
                    label="Patient actions"
                    items={[
                      ...(canAddPatient
                        ? [
                            {
                              id: "add",
                              label: "Add patient",
                              icon: <UserPlus size={16} strokeWidth={1.75} aria-hidden="true" />,
                              href: WARD_ADD_PERSON_HREF,
                              testId: "ward-patient-search-add",
                            },
                          ]
                        : []),
                      // #28 (audit two, 27 Nov 2026): Copy list and Print are one Share chip.
                      {
                        id: "share",
                        label: "Share",
                        node: (
                          <CensusShareMenu
                            look="chip"
                            onCopyList={copyList}
                            printChoices={printChoices}
                            testId="ward-patient-search-share"
                          />
                        ),
                      },
                    ]}
                  />
                ) : undefined
              }
              band={isPhone ? todayBand : undefined}
            />
          </Hero>
          {stateTabs}

          {/* One short count for screen readers; every filter is on screen (card 9, 26 Dec 2026). */}
          <p className="sr-only" data-testid="ward-patient-search-count">
            {`${stateRows.length} ${stateRows.length === 1 ? "person" : "people"} shown`}
          </p>

          {refusal ? (
            <p className={styles.v6Refusal} data-testid="ward-patient-search-refusal-filter-bar">
              {refusal.sentence}
            </p>
          ) : null}
        </div>

        {isPhone ? bedResults : null}
        {isPhone ? (
          <PhoneCensus
            rows={stateRows}
            totals={groupTotals}
            matched={groupMatches}
            searching={searching}
            needle={needle}
            highlight={highlight}
            onHighlight={setHighlight}
            highlightCounts={highlightCounts}
            lifted={highlightTest(highlight)}
            expandedKey={expandedKey}
            onExpand={(row) => selectRow(row)}
            onCopy={copyRow}
            copyNote={copyNote}
            tab={tab}
            onTab={setTab}
            history={history}
            historyCount={historyCount}
            empty={refusalNotice ?? (bedNote ? null : empty)}
            notice={bedNote}
            onJump={jumpToGroup}
          />
        ) : null}
        {isPhone ? null : (
          <div className={cs.layout}>
            {/* CodeRabbit (#1495): the "This shift" summary stays on wide pages, now a full-width
                band above the census instead of a side card. Hidden under 68rem, as before. */}
            <Card
              className={cs.shiftCard}
              role="region"
              aria-label="This shift"
              data-testid="ward-patient-search-shift"
            >
              <ShiftSummary
                rows={census.rows}
                closedToday={census.closedToday}
                now={now}
                dayZero={dayZero}
                highlight={highlight}
                highlightCounts={highlightCounts}
                onSelect={jumpToRow}
                onHighlight={(chip) => {
                  setTab("now");
                  setHighlight((current) => (current === chip ? null : chip));
                }}
                onHistory={() => setTab("history")}
              />
            </Card>
            {bedResults}
            <CensusTable
              readScrollPosition={readCensusScroll}
              recordScrollPosition={recordCensusScroll}
              scrollIdentity={censusScrollIdentity}
              rows={refusal ? [] : stateRows}
              narrowed={patientState !== "all"}
              totalPeople={census.rows.length}
              searching={searching}
              needle={needle}
              sort={censusSort}
              onSort={setCensusSort}
              highlight={highlight}
              onHighlight={setHighlight}
              highlightCounts={highlightCounts}
              lifted={highlightTest(highlight)}
              openGroups={openGroups}
              onToggleGroup={(group, open) => setOpenGroups((current) => ({ ...current, [group]: open }))}
              showAllWard={showAllWard}
              onShowAllWard={() => setShowAllWard(true)}
              selectedKey={selectedId}
              flashKey={flashKey}
              onSelect={selectRow}
              tab={tab}
              onTab={setTab}
              liveCount={patientState === "all" ? liveCount : stateRows.length}
              historyCount={historyCount}
              history={history}
              onCopyList={copyList}
              onExportList={exportList}
              printChoices={printChoices}
              printedAt={printing ? formatSheetMoment(now, dayZero, { includeYearAndZone: true, zone }) : undefined}
              copyNote={drawerOpen ? null : copyNote}
              empty={refusal || bedNote ? null : empty}
              notice={refusalNotice ?? bedNote}
            />
          </div>
        )}

        <CensusDetailDrawer
          row={selectedCensus}
          open={drawerOpen}
          now={now}
          onClose={() => setDetailsOpen(false)}
          onNavigate={() => setDetailsOpen(false)}
          onCopy={copyRow}
          copyNote={copyNote}
          testId="ward-patient-search-details"
          // Audit three #34: previous and next through the people shown.
          pager={
            selectedCensus
              ? (() => {
                  const index = stateRows.findIndex((row) => row.key === selectedCensus.key);
                  return {
                    index,
                    total: stateRows.length,
                    noun: "person",
                    onStep: (delta: -1 | 1) => {
                      const next = stateRows[(Math.max(index, 0) + delta + stateRows.length) % stateRows.length];
                      if (next) {
                        rememberReturnRow(PATIENTS_ROUTE, next.key);
                        setSelectedId(next.key);
                        setExpandedKey(next.key);
                      }
                    },
                  };
                })()
              : undefined
          }
        />

        {printing && printScope === "ed-placement" ? (
          <EdPlacementPrintSheet
            sections={censusSections(shortRows).filter((section) => section.rows.length > 0)}
            printedAt={formatSheetMoment(now, dayZero, { includeYearAndZone: true, zone })}
          />
        ) : null}

        <WardPrototypeFooter
          testId="ward-patient-search-governance"
          note="Demonstration records only — Not approved for clinical use. Cross-setting index across people, movements, active referrals and beds."
        />
      </main>
    </div>
  );
}

const PHONE_QUERY = "(max-width: 46.4375rem)";

/** Phone is its own design (Josh, 9 Oct 2026): below 40rem the census renders its phone layout. */
function usePhoneLayout(): boolean {
  return useMediaQuery(PHONE_QUERY);
}
