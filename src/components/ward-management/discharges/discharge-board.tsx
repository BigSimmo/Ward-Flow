"use client";

import { DischargeGoalNote } from "./discharge-goal-note";
import { holdLiveRowPress } from "../ward-live-row-press";
import { WardPeekButton } from "@/components/ward-management/board/ward-peek";
import { useState } from "react";
import { useWardRecordActors } from "@/components/ward-management/shell/ward-access";
import {
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  FileText,
  Filter,
  Printer,
  Send,
  Share2,
  TrendingUp,
  Ambulance,
} from "lucide-react";
import { releaseBand, type ReleaseBand } from "@/components/ward-management/ward-bed-availability";
import { type LeavingDestination } from "@/components/ward-management/ward-admissions";
import { copyTextToClipboard } from "@/components/ward-management/ward-clipboard";
import { wardScrollBehavior } from "@/components/ward-management/ward-scroll";
import { MINUTES_PER_DAY, formatInstant, formatSheetMoment } from "@/components/ward-management/ward-clock";
import { useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { WardPrototypeFooter } from "@/components/ward-management/shell/ward-prototype-footer";
import { DownloadRefusedError } from "@/components/ward-management/ward-download";
import {
  Button,
  Card,
  cx,
  DrawerFootRow,
  FolderTabs,
  folderTabClasses,
  Hero,
  HeroAct,
  HeroBand,
  HeroFigures,
  HeroQuickChips,
  HeroTop,
  heroChipClassName,
  Icon,
  LiveChip,
  Menu,
  PanelDrawer,
  PhoneSheet,
  ShowMoreRow,
  SrOnly,
  StatusGlyph,
  type HeroNextStep,
} from "@/components/wf";
import { criteriaLedTileChip, dischargeCriteriaStatus } from "@/components/ward-management/ward-discharge-criteria";
import { useWardFeatureFlag } from "@/components/ward-management/shell/ward-feature-flag-store";
import { CriteriaLedTag } from "@/components/ward-management/ward/ward-criteria-led-tag";
import { DischargeDayChart } from "./discharge-flow-charts";
import styles from "./discharges.module.css";
import releaseList from "./discharge-release-list.module.css";
import {
  GROUP_CAP,
  GROUP_NOTES,
  GROUP_TITLES,
  HELD_UP,
  PHONE_GROUP_TITLES,
  heldUpByReason,
  pastWords,
  releaseActionLabel,
  releaseActionPart,
  type ReleasePanelPart,
  useOpenGroupsForPrint,
} from "./discharge-release-actions";
import pageStyles from "./discharges-third-edition.module.css";
import pageTop from "../page-top-hero.module.css";
import {
  PHONE_GROUP_TONES,
  GROUP_ORDER,
  BAND_LABELS,
  unitLabel,
  healthServiceLabel,
  WORK_STATUS_LABELS,
  WORK_ORDER,
  kpiCardLabel,
  recordStage,
  recordName,
  recordedMoment,
  recordedDate,
  matchesHighlight,
  recordGoingTo,
} from "./discharge-board-model";
import {
  DISCHARGE_TAB_IDS,
  DISCHARGE_TABPANEL_ID,
  DischargePopulationSwitch,
  DischargeFilterCard,
} from "./discharge-board-filters";
import {
  DischargeRecordDetail,
  DischargeReleaseDetail,
  dischargeDrawerTabs,
  recordDrawerHead,
  releaseDrawerHead,
} from "./discharge-detail-panes";
import { useDischargeDeskView } from "./discharge-desk-view";
import { useDischargeWorkspaceState } from "./use-discharge-workspace-state";
import { useConfirmReleaseDate } from "./use-confirm-release-date";
import { DischargeRecordDeparture, useDischargeDepartureField } from "./discharge-departure-field";
import { dischargeChartDays } from "./discharge-chart-days";
// Closing-the-loop package B (24 Oct 2026): the weekend and holiday list. Since the redesign (approved
// 31 Oct 2026) it is a compact notice ABOVE the list, so it loads with the board: loaded lazily, the
// server's copy vanished on hydration and came back, and the whole list jumped (layout shift 0.21).
import { DischargeWeekendPrep } from "./discharge-weekend-prep";
import { DischargeWeekendCard } from "./discharge-weekend-card";
import { useEffectiveWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { DischargeHeldUpNetwork } from "./discharge-held-up-network";
import { DischargeStepDownPlaces } from "./discharge-step-down-places";
import { DischargeWeekendReview } from "./discharge-weekend-review-card";
import { weekendReviewLeads } from "./discharge-weekend-review";
import { DischargeSlippingList } from "./discharge-slipping-list";
import { DischargeChecklistTag } from "./discharge-checklist-tag";
import { followUpWithinWindowCheck } from "./discharge-follow-up-check";
import { useAskOverdueWards } from "./discharge-message-ward";
import { OnBehalfReasonForm } from "../on-behalf-reason-form-lazy";
import { useClockZoneLabel } from "@/components/ward-management/use-clock-zone-label";

/**
 * Task 6, spec D9: the discharge and egress board. A coordinator's whole reason to open this
 * board is "which bed do I chase, and which one is simply on its way" — so releases are grouped
 * by how much work is left on them, worst first: a **blocked** release needs somebody to act on
 * it right now, a **confirmed** one is just waiting for the clock, a **expected** one is a
 * belief rather than a fact yet, and **discharged today** is done. Within a group, releases are
 * ordered by `releaseBand` — the same "now / by midday / by 1600 / tonight" ladder the capacity
 * board uses (`ward-bed-availability.ts`), so the two boards never disagree about how soon
 * "soon" is.
 *
 * This board is LIVE, unlike `HandoverPage` — it reads `useWardFlow()` on every render and never
 * freezes a snapshot. There is nothing here a coordinator needs to have held still while they
 * read it; the opposite is true, a discharge board that lagged reality would be actively
 * misleading about which bed is actually free to chase next.
 */

/** Recorded (DC4): the days of recorded discharges it lists. */
const RECORDED_DAYS = 7;

/** Moved to `./discharge-board-model` and `./discharge-board-parts`; re-exported so imports keep working. */
export { groupDischarges } from "./discharge-board-model";
export { DischargeGroupSection } from "./discharge-board-parts";

/**
 * `initialAdmissionId`: a Tasks link (`?admissionId=`) opens that stay's detail once on arrival.
 * Redesign (approved by Josh, 31 Oct 2026): person first, one action a row, barriers beside the list;
 * the nurse in charge and the site bed manager read it through role branches (`useDischargeDeskView`).
 */
export function DischargeBoard({ initialAdmissionId }: { initialAdmissionId?: string } = {}) {
  const { worldGeneration } = useWardFlowSelect("worldGeneration");
  const actors = useWardRecordActors();
  // Clear receipts synchronously when generation, role or place changes.
  return (
    <DischargeWorkspace key={`${worldGeneration}:${JSON.stringify(actors)}`} initialAdmissionId={initialAdmissionId} />
  );
}

function DischargeWorkspace({ initialAdmissionId }: { initialAdmissionId?: string }) {
  const zone = useClockZoneLabel();
  const base = useDischargeWorkspaceState({ initialAdmissionId });
  useOpenGroupsForPrint(base.setPhoneGroupsOpen, GROUP_ORDER);
  /* Josh, 30 Oct: on Now the barrier panel and the day chart count bed releases, the list's
     own rows, and a click on either highlights within Now; it never switches to History. History keeps
     today's admission-record counts and behaviour. */
  const nowView = base.population === "releases";
  const { releaseGroups: groups } = base;
  const toWorkCount = groups.blocked.length + groups.confirmed.length + groups.expected.length;
  const openReleases = base.scopedReleases.filter((release) => release.state !== "discharged");
  const overdueOpen = openReleases.filter((release) => release.expectedAt < base.now);
  const highlightWithinView: typeof base.highlightOn = (next) => {
    if (!nowView) {
      base.highlightOn(next);
      return;
    }
    base.setHighlight(next);
    // A status filter could hide the highlighted rows, so it goes back to all statuses.
    base.setStatus("all");
    const list = base.listRef.current;
    if (list) {
      list.scrollTo?.({ top: 0 });
      if (typeof window !== "undefined" && window.matchMedia?.("(max-width: 46.4375rem)").matches) {
        list.scrollIntoView?.({ block: "start", behavior: wardScrollBehavior() });
      }
    }
  };
  const copyCounts = nowView
    ? () => {
        const text =
          `Discharges, by bed, as of ${formatSheetMoment(base.now, base.dayZero)}. ` +
          `${toWorkCount} to work now of ${openReleases.length} open: ${groups.blocked.length} held up, ` +
          `${groups.confirmed.length} confirmed, ${groups.expected.length} expected · ` +
          `${groups["discharged-today"].length} discharged today. ` +
          `${base.datePassed.length} past the ward's date, ${base.bedDaysPast} bed days.`;
        copyTextToClipboard(text).then(
          () => base.setCopyNote("Summary copied."),
          () => base.setCopyNote("Copying is not available in this browser."),
        );
      }
    : base.copySummary;
  const s: typeof base = {
    ...base,
    highlightOn: highlightWithinView,
    copySummary: copyCounts,
    barrierCounts: nowView ? heldUpByReason(groups.blocked) : base.barrierCounts,
  };
  // Josh, 30 Oct: a row's button opens the release panel on the part it names.
  const [slippingOpen, setSlippingOpen] = useState(false);
  const [openOn, setOpenOn] = useState<{ releaseId: string; part: ReleasePanelPart; n: number } | null>(null);
  const openReleaseOn = (releaseId: string, opener: HTMLElement, part: ReleasePanelPart) => {
    base.selectRelease(releaseId, opener);
    setOpenOn((current) => ({ releaseId, part, n: (current?.n ?? 0) + 1 }));
    // Confirm date's control ("New expected out") sits in the release's arrangements, beside its barriers.
    base.setDrawerTab(part === "date" ? "barriers" : part);
  };
  // D-64: rows show where criteria led discharge stands, behind its flag (now on everywhere, D-65). L21 dropped
  // the Stage column, so the tag now sits in the Now list's Hold-up cell for a patient still in a bed.
  const criteriaLedOn = useWardFeatureFlag("top25-criteria-led-discharge");
  const {
    units,
    dayZero,
    dispatch,
    recordWardDeparture,
    now,
    population,
    status,
    setStatus,
    service,
    ward,
    identity,
    selected,
    releaseId,
    isPhone,
    phoneChart,
    setPhoneChart,
    phoneFiltersOpen,
    setPhoneFiltersOpen,
    phoneGroupsOpen,
    setPhoneGroupsOpen,
    phoneGroupsFolded,
    setPhoneGroupsFolded,
    highlight,
    setHighlight,
    copyNote,
    listRef,
    setDeparture,
    offerDeparture,
    guarded,
    records,
    releaseGroups,
    counts,
    releaseLit,
    dimmed,
    statusHighlight,
    litFirst,
    visibleRecords,
    visibleReleaseGroups,
    activeRecord,
    detailRelease,
    linkedReleaseRecord,
    selectedUnitId,
    canRecordDeparture,
    departureDestination,
    phoneClearBlocker,
    shown,
    total,
    closeDrawer,
    openRecord,
    drawerTab,
    setDrawerTab,
    filtersActive,
    openCount,
    openScopedRecords,
    barrierCounts,
    highlightOn,
    highlightedCount,
    copySummary,
  } = s;
  // ROLE BRANCHES (approved 31 Oct 2026). Nurse in charge: the own ward's name replaces the statewide
  // wording, and the ward line under each person (always this ward) is left out. Site bed manager: the
  // site's name, and each row names the ward alone (one site, one service).
  const { ownWard, siteName, deskPlace } = useDischargeDeskView(units);
  // Item 122 (mock-up): the network held-up card names people on the coordinator and bed manager desks only.
  const deskRole = useEffectiveWardAccess().role;
  const networkNames = deskRole === "coordinator" || deskRole === "bed_manager";
  // Site bed manager: only the ward or the coordinator can change an expected date, so an expected
  // release offers Open (on its milestones), not Confirm date (Josh, 30 Oct).
  const canChangeDate = siteName === undefined;
  // Mechanism review (1 Dec 2026), item 10: Confirm date confirms the date the row shows, with Undo.
  const { confirmDate, confirmsDate } = useConfirmReleaseDate(s, records, canChangeDate);
  const placeLine = (unit: (typeof units)[number] | undefined, unitId: string) =>
    siteName ? unitLabel(unit, unitId) : `${unitLabel(unit, unitId)} · ${healthServiceLabel(unit)}`;
  const chartDays = dischargeChartDays({ now, dayZero, nowView, units, openReleases, openScopedRecords });
  // The phone's Per day chip shows the overdue count, as the old Per day card did; its name adds today.
  const phoneOverdue = chartDays[0] ? chartDays[0].expected + chartDays[0].blocked : 0;
  const phoneTodayDay = chartDays.find((candidate) => candidate.key === 0);
  const phoneToday = phoneTodayDay ? phoneTodayDay.expected + phoneTodayDay.blocked : 0;
  const phoneDayChart = guarded.status === "allowed" && isPhone && nowView;
  // A day two or more ahead also holds releases the list leaves out (due in 2+ days, not held up).
  // DC5 (Josh, 3 Nov 2026): choosing that day's bar opens its people, so they join the Expected
  // group, lit and first, while the day stays chosen.
  const dayExtra =
    nowView && highlight?.kind === "day"
      ? openReleases.filter(
          (release) =>
            matchesHighlight(highlight, release.expectedAt, null, now) &&
            !releaseGroups.blocked.includes(release) &&
            !releaseGroups.confirmed.includes(release) &&
            !releaseGroups.expected.includes(release),
        )
      : [];
  const shownGroups: typeof releaseGroups =
    dayExtra.length > 0 ? { ...releaseGroups, expected: [...releaseGroups.expected, ...dayExtra] } : releaseGroups;
  const shownHighlighted = highlightedCount + dayExtra.length;
  // A highlight shows every lit row of a group before its Show more row.
  const groupCap = (key: (typeof GROUP_ORDER)[number]) =>
    Math.max(GROUP_CAP, highlight === null ? 0 : shownGroups[key].filter(releaseLit).length);
  /* DC4 (Josh, 3 Nov 2026): Recorded, which replaces History, lists only the discharges recorded in
     the last 7 days, newest first, with where each person went and whether their 7 day follow-up is
     booked. Held up and expected people stay on Now alone, so the two tabs never repeat each other. */
  const recordedSince = now - RECORDED_DAYS * MINUTES_PER_DAY;
  const recorded = visibleRecords
    .filter((record) => recordStage(record) === "departed" && record.leftAt !== null && record.leftAt >= recordedSince)
    .sort((a, b) => (b.leftAt ?? 0) - (a.leftAt ?? 0));
  const followUpOf = (record: (typeof recorded)[number]) =>
    followUpWithinWindowCheck({
      followUp: record.followUp,
      careJourney: record.careJourney,
      leftAt: record.leftAt,
      expectedDischargeAt: record.expectedDischargeAt,
      now,
      onCto: false,
    });
  const followUpToCheck = recorded.filter((record) => followUpOf(record).warning).length;
  // Codex review (#1374): Recorded copies its own figures, the same ones its headline and list show.
  const copyRecorded = () => {
    const text =
      `Recorded discharges, last ${RECORDED_DAYS} days, as of ${formatSheetMoment(now, dayZero)}. ` +
      `${recorded.length} ${recorded.length === 1 ? "discharge" : "discharges"} recorded, ` +
      `${followUpToCheck} ${followUpToCheck === 1 ? "follow-up" : "follow-ups"} to check.`;
    copyTextToClipboard(text).then(
      () => base.setCopyNote("Summary copied."),
      () => base.setCopyNote("Copying is not available in this browser."),
    );
  };
  // Export (feature 44): the list on screen, never names; the builder loads on the click.
  const exportList = async () =>
    (await import("./discharge-export")).exportDischargeList({
      nowView,
      narrowed: [service, ward, status, base.blockerCategory, ...(nowView ? [] : [identity, base.destination])].some(
        (value) => value !== "all",
      ),
      recordedDays: RECORDED_DAYS,
      asAt: formatSheetMoment(now, dayZero, { includeYearAndZone: true, zone }),
      at: (instant) => formatSheetMoment(instant, dayZero),
      wardName: (unitId) =>
        unitLabel(
          units.find((unit) => unit.id === unitId),
          unitId,
        ),
      releases: visibleReleaseGroups.flatMap((key) =>
        shownGroups[key].map((release) => ({
          ...release,
          statusWord: WORK_STATUS_LABELS[key === "discharged-today" ? "departed" : key],
        })),
      ),
      recorded,
      records,
      // The same words as the Going to cell, so a transport wait is kept in the export (item 18).
      destinationOf: (record) => recordGoingTo(record, dayZero, { amPm: false }),
      followUpOf: (record) => followUpOf(record).status,
    });
  const exportCount = nowView ? visibleReleaseGroups.reduce((n, k) => n + shownGroups[k].length, 0) : recorded.length;
  const filterCard = <DischargeFilterCard s={s} />;
  // Page tops (Josh, 9 Nov 2026): the held-up reasons as one slim band in the hero.
  const reasons = barrierCounts.filter((barrier) => barrier.count > 0);
  // Ask overdue wards, now a hero chip (it was a bar under the hero).
  const askWards = useAskOverdueWards({
    overdue: overdueOpen,
    wardName: (unitId) => units.find((unit) => unit.id === unitId)?.name ?? "Ward",
    now,
    dispatch,
  });
  // The place the counts cover, for the hero's spoken heading in the old eyebrow's words.
  const heroPlace =
    ownWard || siteName || deskPlace
      ? `Discharges · ${ownWard ? ownWard.name : (siteName ?? deskPlace)}`
      : // One word on every width (Josh, 16 Nov 2026): "statewide", as the header's service chip says.
        `Discharges · ${service === "all" ? "statewide" : service}`;
  // Plan item 2i (proposal): the hero's next step, from the same status counts as the chips. Held up
  // first, as the list is ordered; with nothing held up, the confirmed ones are next to see out.
  const noun = (n: number) =>
    population === "releases" ? (n === 1 ? "discharge" : "discharges") : n === 1 ? "record" : "records";
  const nextKey: "blocked" | "confirmed" | null =
    counts.blocked > 0 ? "blocked" : counts.confirmed > 0 ? "confirmed" : null;
  // Desk and scope (role branches, 31 Oct 2026): the counts are already the desk's own (a ward desk's
  // ward, a site bed manager's site, or the chosen service), so the sentence names that place.
  const nextPlace = ownWard
    ? ` on ${ownWard.name}`
    : siteName
      ? ` at ${siteName}`
      : service === "all"
        ? ""
        : ` in ${service}`;
  const heroNext: HeroNextStep = {
    answer:
      nextKey === "blocked"
        ? // Page tops (Josh approved, 9 Nov 2026): the act row's short words.
          `${counts.blocked} held up · any date${nextPlace}`
        : nextKey === "confirmed"
          ? `Nothing held up${nextPlace} · ${counts.confirmed} confirmed ${noun(counts.confirmed)} to see out`
          : `Nothing held up${nextPlace}`,
    // CodeRabbit (#1380): the status counts are open records, not Recorded's list, so no action there.
    // Audit four 55 (A2-115, Josh 28 Nov): "Open next" opens the first person in that group, as on
    // every other page, instead of selecting the tab just below.
    action:
      nextKey === null || !nowView || groups[nextKey].length === 0
        ? undefined
        : {
            label: "Open next",
            testId: "ward-discharge-next-action",
            onClick: () => {
              const first = groups[nextKey][0];
              const opener = document.activeElement instanceof HTMLElement ? document.activeElement : document.body;
              openReleaseOn(first.id, opener, nextKey === "blocked" ? "barriers" : "milestones");
            },
          },
  };

  /* ---- detail drawer (drawer review, 6 Nov 2026) ---- */
  const drawerHead = activeRecord
    ? recordDrawerHead(s, activeRecord)
    : detailRelease
      ? releaseDrawerHead(s, detailRelease)
      : null;
  // Audit four #31: the kit pager in the drawer head steps through the list the row was opened from:
  // the shown groups on Now (in their order), the Recorded list on Recorded. A record opened from the
  // slipped-dates list over Now is not in either list, so it shows no pager.
  const pagerReleases = nowView ? visibleReleaseGroups.flatMap((key) => shownGroups[key]) : [];
  const drawerPager = (() => {
    if (detailRelease && nowView) {
      const index = pagerReleases.findIndex((release) => release.id === detailRelease.id);
      if (pagerReleases.length < 2 || index < 0) return undefined;
      return {
        index,
        total: pagerReleases.length,
        noun: "discharge",
        onStep: (delta: -1 | 1) => {
          const next = pagerReleases[(index + delta + pagerReleases.length) % pagerReleases.length];
          if (next) base.selectRelease(next.id, base.triggerRef.current ?? document.body);
        },
      };
    }
    if (activeRecord && !nowView) {
      const index = recorded.findIndex((record) => record.admissionId === activeRecord.admissionId);
      if (recorded.length < 2 || index < 0) return undefined;
      return {
        index,
        total: recorded.length,
        noun: "discharge",
        onStep: (delta: -1 | 1) => {
          const next = recorded[(index + delta + recorded.length) % recorded.length];
          if (next) openRecord(next);
        },
      };
    }
    return undefined;
  })();
  // The phone shows the release's panes together (no tabs); a record keeps its tabs at every width.
  const drawerTabs =
    drawerHead && (activeRecord || !isPhone) ? dischargeDrawerTabs(drawerHead.hasBlocker, !activeRecord) : undefined;
  // "Going to" sits in the body, beside the facts, so the foot keeps one primary and one secondary.
  const departure = useDischargeDepartureField(
    canRecordDeparture ? detailRelease : undefined,
    departureDestination,
    setDeparture,
  );
  const recordDepartureTo = (destination: LeavingDestination, awaitingTransport: boolean) => {
    if (!detailRelease) return;
    const who = linkedReleaseRecord ? recordName(linkedReleaseRecord) : "The person";
    const admissionId = detailRelease.admissionId;
    const completion = recordWardDeparture(
      admissionId,
      detailRelease.unitId,
      destination,
      s.releaseActor.role === "coordinator" ? "coordinator" : "ward",
      // D-339 item 3: the typed real time, when one was typed after a recorded outage.
      { awaitingTransport, ...(departure.happenedAt === undefined ? {} : { happenedAt: departure.happenedAt }) },
    );
    // The completion carries this command's accepted Undo record, including shared saves.
    offerDeparture(
      {
        success: awaitingTransport
          ? `Recorded: ${who} has left the ward and is waiting for transport.`
          : `Recorded: ${who} has left the ward.`,
        undo: (at) => ({
          type: "UNDO_DEPARTURE",
          role: s.releaseActor.role,
          now: at,
          admissionId,
          ...(s.releaseActor.role === "ward" ? { actingUnitId: s.releaseActor.actingUnitId } : {}),
        }),
        undone: `Undone: ${who} is back in their bed`,
      },
      { completion },
    );
  };
  const recordDeparture = (variant: "pri" | "sec") =>
    canRecordDeparture && detailRelease ? (
      <DischargeRecordDeparture
        variant={variant}
        destination={departureDestination}
        departure={departure}
        onChoose={(destination) => {
          setDeparture({ releaseId: detailRelease.id, destination });
          if (!departure.asksFor(destination) && !departure.lateBlock) recordDepartureTo(destination, false);
        }}
        onRecord={recordDepartureTo}
      />
    ) : null;
  // The next step: Clear hold-up on a phone, Record discharge once confirmed, otherwise the row's own
  // action (Chase opens Held up, Confirm date the date control).
  const releaseAction =
    detailRelease && detailRelease.state !== "discharged" && !canRecordDeparture
      ? releaseActionLabel(detailRelease, canChangeDate, false, now)
      : null;
  // Feature 14 (Josh, 9 Nov 2026): Weekend discharges leads on Thu and Fri, else sits under the list; filtered too.
  const weekendShown = guarded.status === "allowed" && population === "releases";
  const weekendRecords = records.filter(
    (record) => s.scopedUnits.some((unit) => unit.id === record.unitId) && (ward === "all" || record.unitId === ward),
  );
  // DC3 (Josh, 3 Nov 2026): the closed services follow the Service and Ward filters, as the list does.
  const weekendReleases = s.bedReleases.filter(
    (release) =>
      s.scopedUnits.some((unit) => unit.id === release.unitId) && (ward === "all" || release.unitId === ward),
  );
  const weekendReviewFor = (embedded: boolean) => (
    <DischargeWeekendReview
      records={weekendRecords}
      releases={s.bedReleases}
      units={units}
      now={now}
      dayZero={dayZero}
      actorFor={s.recordActorFor}
      dispatch={dispatch}
      embedded={embedded}
    />
  );
  const weekendPrepFor = (embedded: boolean) => (
    <DischargeWeekendPrep
      releases={weekendReleases}
      units={units}
      nameFor={(release) => {
        const record = records.find((candidate) => candidate.admissionId === release.admissionId);
        return record ? recordName(record) : null;
      }}
      umrnFor={(release) => {
        const record = records.find((candidate) => candidate.admissionId === release.admissionId);
        return record?.identity.kind === "linked" ? record.identity.patient.umrn : null;
      }}
      now={now}
      dayZero={dayZero}
      onOpen={(id, opener) => openReleaseOn(id, opener, "barriers")}
      foldable={isPhone}
      embedded={embedded}
    />
  );
  const weekendReview = weekendShown ? weekendReviewFor(false) : null;
  const weekendReviewFirst = weekendReviewLeads(now, dayZero);
  // Thread C mock-up (26 Nov 2026): on Thu and Fri the people to review and the services closing
  // over the weekend are one card, review first. An empty section hides; other days are unchanged.
  const weekendCard =
    weekendShown && weekendReviewFirst ? (
      <DischargeWeekendCard
        records={weekendRecords}
        releases={s.bedReleases}
        weekendReleases={weekendReleases}
        now={now}
        dayZero={dayZero}
        review={weekendReviewFor(true)}
        prep={weekendPrepFor(true)}
      />
    ) : null;
  // Thread C mock-up: one Share chip holds the page's three outputs (copy, CSV, print).
  const exportFromMenu = () =>
    void exportList().catch((error: unknown) => {
      if (error instanceof DownloadRefusedError) {
        base.setCopyNote("Export is not available in this browser.");
        return;
      }
      console.error("List export failed", error);
      base.setCopyNote("Export failed. Try again.");
    });
  const drawerPrimary =
    phoneClearBlocker && detailRelease ? (
      <Button
        variant="pri"
        className={pageStyles.drawerPrimary}
        data-testid="ward-discharge-clear-blocker"
        onClick={() =>
          dispatch({
            type: "CLEAR_BED_RELEASE_BLOCK",
            role: s.releaseActor.role,
            now,
            releaseId: detailRelease.id,
            actingUnitId: detailRelease.unitId,
          })
        }
      >
        Clear hold-up
      </Button>
    ) : canRecordDeparture ? (
      recordDeparture("pri")
    ) : detailRelease && releaseAction && releaseAction !== "Open" ? (
      <Button
        variant="pri"
        className={pageStyles.drawerPrimary}
        onClick={(e) =>
          confirmsDate(detailRelease)
            ? confirmDate(detailRelease)
            : openReleaseOn(detailRelease.id, e.currentTarget, releaseActionPart(detailRelease, canChangeDate))
        }
      >
        {releaseAction}
      </Button>
    ) : null;
  // Ward peek (8 Nov 2026): the ward's beds in a pop-up, the ward page one link further.
  const openWard = selectedUnitId ? (
    <WardPeekButton unitId={selectedUnitId} href={`/bedchart/ward/${selectedUnitId}`} label="Open ward" />
  ) : null;
  const recordLink =
    detailRelease && linkedReleaseRecord ? (
      <Button
        variant="sec"
        icon={FileText}
        onClick={(e) => {
          s.setPopulation("records");
          openRecord(linkedReleaseRecord, e.currentTarget);
        }}
      >
        {/* Audit three #1: a name that cannot be read as "Record discharge"; it opens the stay's record. */}
        Discharge summary
      </Button>
    ) : null;
  // Phone (drawer review): one primary and one secondary. A wider screen keeps the record link too.
  const drawerSecondary = isPhone ? (
    phoneClearBlocker && canRecordDeparture ? (
      recordDeparture("sec")
    ) : (
      openWard
    )
  ) : (
    <>
      {recordLink}
      {openWard}
    </>
  );
  const drawerFoot = selectedUnitId ? (
    <>
      {drawerPrimary}
      <DrawerFootRow className={pageStyles.drawerFootRow}>{drawerSecondary}</DrawerFootRow>
    </>
  ) : undefined;

  return (
    <div className={`${styles.screen} ${pageStyles.screen}`} data-testid="ward-discharge-board" data-ward-design="v6">
      <main id="main-content" className={pageStyles.main}>
        <p className={pageStyles.printScope}>
          {population === "records" ? "Admission records" : "Discharges by bed"} · Identifiers may be included
          {" · "}
          {ownWard ? ownWard.name : (siteName ?? deskPlace ?? (service === "all" ? "Statewide" : service))}
          {" · "}
          {ownWard
            ? "Own ward only"
            : ward === "all"
              ? "All wards"
              : unitLabel(
                  units.find((unit) => unit.id === ward),
                  ward,
                )}
          {" · "}
          {status === "all" ? "All statuses" : WORK_STATUS_LABELS[status]}
          {population === "records"
            ? ` · ${identity === "all" ? "All records" : identity === "linked" ? "Linked patient" : "Missing or unavailable"}`
            : ""}
          {" · "}As of {formatSheetMoment(now, dayZero, { includeYearAndZone: true, zone })}
        </p>
        <Hero
          // Page tops (Josh, 9 Nov 2026): one plain title, as Home's; the place leads the spoken heading, the h1.
          level={1}
          className={cx(pageTop.hero, folderTabClasses.hero)}
          title={
            nowView ? (
              <>
                <SrOnly>{heroPlace}</SrOnly>
                <SrOnly>:</SrOnly> Discharge work <span className={pageTop.titleSoft}>right now</span>
              </>
            ) : (
              <>
                {ownWard ? <SrOnly>{`${ownWard.name}:`}</SrOnly> : null} Recorded discharges{" "}
                <span className={pageTop.titleSoft}>last {RECORDED_DAYS} days</span>
              </>
            )
          }
          aside={
            <div className={pageStyles.heroTools}>
              <LiveChip state="live" onHero age={formatInstant(now)} />
              <span className={pageStyles.copyNote} role="status" aria-live="polite">
                {copyNote}
              </span>
            </div>
          }
        >
          <HeroTop
            figures={
              nowView ? (
                <HeroFigures
                  label="Discharge figures"
                  items={[
                    {
                      id: "work",
                      // Josh, 30 Oct: "59 to work now · of 207 open". Open is every release not yet
                      // discharged; the ones due in 2+ days are said once, in the list's footer.
                      value: openCount,
                      unit: (
                        <>
                          <span aria-hidden="true"> / </span>
                          <SrOnly> of </SrOnly>
                          {openReleases.length}
                          <SrOnly> open,</SrOnly>
                        </>
                      ),
                      label: "to work now",
                      testId: "ward-discharge-figure-work",
                    },
                    {
                      id: "overdue",
                      value: overdueOpen.length,
                      label: overdueOpen.length === 1 ? "date overdue" : "dates overdue",
                      testId: "ward-discharge-figure-overdue",
                      // #127: the figure shows or folds the Slipping list; it starts folded.
                      onClick: () => setSlippingOpen((open) => !open),
                      pressed: slippingOpen,
                    },
                  ]}
                />
              ) : (
                <HeroFigures
                  label="Recorded discharge figures"
                  items={[
                    {
                      id: "recorded",
                      value: recorded.length,
                      label: "recorded",
                      testId: "ward-discharge-figure-recorded",
                    },
                    {
                      id: "follow-up",
                      value: followUpToCheck,
                      label: followUpToCheck === 1 ? "follow-up to check" : "follow-ups to check",
                      tone: followUpToCheck > 0 ? "warning" : undefined,
                      testId: "ward-discharge-bed-days-past",
                    },
                  ]}
                />
              )
            }
            act={
              nowView ? (
                <HeroAct
                  // Red only for the act-now chase: held-up discharges. Confirmed ones to see out are calm.
                  tone={nextKey === "blocked" ? "danger" : "calm"}
                  title={heroNext.answer}
                  titleTestId="hero-next-answer"
                  sub={
                    base.openOnCto > 0 ? (
                      <span data-testid="ward-discharge-cto-note">
                        {base.openOnCto} on a CTO: tell their community team or GP
                      </span>
                    ) : undefined
                  }
                  action={
                    heroNext.action
                      ? {
                          label: heroNext.action.label,
                          phoneLabel: "Open next",
                          pressed: heroNext.action.pressed,
                          onClick: heroNext.action.onClick,
                          testId: heroNext.action.testId,
                        }
                      : undefined
                  }
                />
              ) : undefined
            }
            chips={
              <HeroQuickChips
                label="Discharge actions"
                items={[
                  // DC1 round 2 (3 Nov 2026): ask just the wards with an overdue date; a hero chip.
                  ...(askWards && nowView && s.releaseActor.role === "coordinator"
                    ? [
                        {
                          id: "ask",
                          label: askWards.label,
                          icon: <Send strokeWidth={1.75} aria-hidden="true" />,
                          onClick: () => void askWards.ask(),
                          testId: "ward-discharge-ask-overdue",
                        },
                      ]
                    : []),
                  // Page tops: the phone's Per day card is a chip that opens the day chart to pick a day.
                  ...(phoneDayChart
                    ? [
                        {
                          id: "per-day",
                          label: "Per day",
                          icon: <TrendingUp strokeWidth={1.75} aria-hidden="true" />,
                          // CB-3: the name starts with the chip's visible words (axe label-content-name-mismatch).
                          ariaLabel: `Per day, ${phoneOverdue} overdue, ${phoneToday} today. Expected discharges per day, overdue and the next ${chartDays.filter((day) => day.key !== "past").length} days`,
                          onClick: () => setPhoneChart("days"),
                          testId: "ward-discharge-phone-per-day",
                        },
                      ]
                    : []),
                  // The phone has one output, so it keeps Copy counts as its own chip beside Filter.
                  ...(isPhone
                    ? [
                        {
                          id: "copy",
                          label: "Copy counts",
                          icon: <Copy strokeWidth={1.75} aria-hidden="true" />,
                          onClick: nowView ? copySummary : copyRecorded,
                          testId: "ward-discharge-copy",
                        },
                        {
                          id: "filter",
                          label: filtersActive ? "Filters on" : "Filter",
                          icon: <Filter strokeWidth={1.75} aria-hidden="true" />,
                          onClick: () => setPhoneFiltersOpen(true),
                          testId: "ward-discharge-phone-filters",
                        },
                      ]
                    : [
                        {
                          id: "share",
                          label: "Share",
                          node: (
                            <Menu
                              label="Share"
                              align="end"
                              items={[
                                {
                                  id: "copy",
                                  label: <span data-testid="ward-discharge-copy">Copy counts</span>,
                                  icon: Copy,
                                  onSelect: nowView ? copySummary : copyRecorded,
                                },
                                {
                                  id: "export",
                                  label: <span data-testid="ward-discharge-export">Export list</span>,
                                  icon: Download,
                                  disabled: exportCount === 0,
                                  meta: exportCount === 0 ? "Nothing shown" : undefined,
                                  onSelect: () => {
                                    if (exportCount > 0) exportFromMenu();
                                  },
                                },
                                {
                                  id: "print",
                                  // A privacy cue: the paper copy may carry identifiers.
                                  label: (
                                    <span data-testid="ward-discharge-print">
                                      Print list<span className="sr-only"> (may include identifiers)</span>
                                    </span>
                                  ),
                                  icon: Printer,
                                  onSelect: () => window.print(),
                                },
                              ]}
                              trigger={(props) => (
                                <button
                                  type="button"
                                  {...props}
                                  className={heroChipClassName}
                                  data-testid="ward-discharge-share"
                                >
                                  <Icon icon={Share2} size={16} />
                                  <span>Share</span>
                                  <Icon icon={ChevronDown} size={14} />
                                </button>
                              )}
                            />
                          ),
                        },
                      ]),
                ]}
              />
            }
            band={
              nowView &&
              guarded.status === "allowed" &&
              reasons.length > 0 &&
              // Audit three #61 (mock): the reasons strip shows with the Held up tab, the one list it
              // narrows (and while one of its reasons is on). A phone, with no such tab, keeps it.
              (isPhone || statusHighlight === "blocked" || highlight?.kind === "barrier") ? (
                // Redesign (Josh, 30 Oct): held-up releases by reason; a reason highlights its rows.
                <HeroBand
                  title="Held up by reason"
                  testId="ward-discharge-barrier-bars"
                  cells={reasons.map((barrier) => ({
                    id: barrier.id,
                    label: barrier.label,
                    value: barrier.count,
                    pressed: highlight?.kind === "barrier" && highlight.id === barrier.id,
                    ariaLabel: `${barrier.label}: ${barrier.count} held up`,
                    onClick: () =>
                      highlight?.kind === "barrier" && highlight.id === barrier.id
                        ? setHighlight(null)
                        : highlightOn({ kind: "barrier", id: barrier.id }),
                  }))}
                />
              ) : undefined
            }
          />
        </Hero>
        <FolderTabs label="Discharge views" value={population} testId="ward-discharge-tabs">
          <DischargePopulationSwitch s={s} className={cx(folderTabClasses.switch, pageStyles.viewTabs)} />
        </FolderTabs>
        {/* FLOW-19 and V1-53 (13 Dec 2026 audit): Now and Recorded are the only tabs; Held up,
            Confirmed, Expected and Discharged are highlight chips on their own row under them. */}
        {nowView && !isPhone ? (
          <div
            className={pageStyles.filterTabs}
            data-testid="ward-discharge-kpi-strip"
            role="group"
            aria-label="Discharge pipeline highlights"
          >
            {WORK_ORDER.map((key) => (
              <button
                key={key}
                type="button"
                data-testid={`ward-discharge-kpi-${key}`}
                className={pageStyles.filterTab}
                aria-pressed={statusHighlight === key}
                // P082: the name starts with what the button shows (label, then count).
                aria-label={`${key === "blocked" ? HELD_UP : kpiCardLabel(key, population)} ${counts[key]}${key === "blocked" ? ` (${kpiCardLabel(key, population)})` : ""}`}
                onClick={() => {
                  setHighlight(statusHighlight === key ? null : { kind: "status", status: key });
                  setStatus("all");
                }}
              >
                {/* Josh, 30 Oct: one word for a release with a blocker, "Held up", at every width. */}
                <span>{key === "blocked" ? HELD_UP : kpiCardLabel(key, population)}</span>{" "}
                <span className={pageStyles.filterCount}>{counts[key]}</span>
              </button>
            ))}
          </div>
        ) : null}
        {isPhone ? (
          <PhoneSheet open={phoneFiltersOpen} onClose={() => setPhoneFiltersOpen(false)} title="Filters">
            {filterCard}
          </PhoneSheet>
        ) : null}
        {phoneDayChart ? (
          /* v10 phone: the day chart's sheet scrolls sideways with 48px tap columns. A tap highlights
             rows and closes the sheet. */
          <PhoneSheet
            open={phoneChart === "days"}
            onClose={() => setPhoneChart(null)}
            title="Expected discharges per day"
            height="tall"
            data-testid="ward-discharge-phone-chart-sheet"
          >
            <DischargeDayChart
              days={chartDays}
              selected={highlight?.kind === "day" ? highlight.day : null}
              onSelect={(day) => {
                highlightOn({ kind: "day", day });
                setPhoneChart(null);
              }}
              onClear={() => setHighlight(null)}
            />
          </PhoneSheet>
        ) : null}
        {/* Josh, 30 Oct: the weekend and holiday cut-offs are a compact notice above the list, not a
            panel under about 60 rows. */}
        {weekendReviewFirst ? weekendCard : weekendShown ? weekendPrepFor(false) : null}
        {/* Item 122 (mock-up): every held-up person across the network, by reason and owner. Names on
            the coordinator and bed manager desks only. */}
        {guarded.status === "allowed" && population === "releases" && networkNames ? (
          <DischargeHeldUpNetwork
            releases={s.bedReleases}
            units={units}
            showNames
            nameFor={(release) => {
              const record = records.find((candidate) => candidate.admissionId === release.admissionId);
              return record ? recordName(record) : null;
            }}
            umrnFor={(release) => {
              const record = records.find((candidate) => candidate.admissionId === release.admissionId);
              return record?.identity.kind === "linked" ? record.identity.patient.umrn : null;
            }}
            now={now}
            dayZero={dayZero}
            onOpen={(id, opener) => openReleaseOn(id, opener, "barriers")}
            onExport={(shown) => {
              void import("./discharge-export")
                .then(({ downloadDischargeReleases }) =>
                  downloadDischargeReleases(
                    shown.map((release) => ({ ...release, statusWord: "Held up" })),
                    {
                      umrnOf: (release) => {
                        const record = records.find((candidate) => candidate.admissionId === release.admissionId);
                        return record?.identity.kind === "linked" ? record.identity.patient.umrn : "UMRN not recorded";
                      },
                      wardName: (unitId) =>
                        unitLabel(
                          units.find((unit) => unit.id === unitId),
                          unitId,
                        ),
                      statusOf: (release) => release.statusWord,
                      at: (instant) => formatSheetMoment(instant, dayZero),
                    },
                    {
                      asAt: formatSheetMoment(now, dayZero, { includeYearAndZone: true, zone }),
                      scope: "Held up across the network, every open discharge with a recorded hold-up",
                    },
                  ),
                )
                .catch(() => base.setCopyNote("Export is not available in this browser."));
            }}
          />
        ) : null}
        {/* Item 139 (mock-up): sample step-down and hostel places. Read only, coordinator desk. */}
        {guarded.status === "allowed" && population === "releases" && deskRole === "coordinator" ? (
          <DischargeStepDownPlaces />
        ) : null}
        {/* Feature 6 (9 Nov 2026): stays whose expected date has slipped past the flag, most slipped first.
            A row opens its bed release when that release is on the Now list. Otherwise (no release yet, or
            one due in 2+ days that the list leaves out) it opens the stay's discharge record in the drawer,
            and the page stays on Now (walk C item 6). A14-12: the Now drawer only opened a release in view,
            and only Admission records opened a record, so both used to show the error. */}
        {guarded.status === "allowed" && population === "releases" && slippingOpen ? (
          <DischargeSlippingList
            records={visibleRecords}
            units={units}
            dayZero={dayZero}
            onOpen={(admissionId, opener) => {
              const release = s.bedReleases.find(
                (candidate) => candidate.admissionId === admissionId && candidate.state !== "discharged",
              );
              if (release && base.visibleReleaseIds.includes(release.id)) {
                openReleaseOn(release.id, opener, "milestones");
                return;
              }
              const record = visibleRecords.find((candidate) => candidate.admissionId === admissionId);
              if (!record) return;
              // Walk C item 6 (F-107): the record opens in the drawer and the page stays on Now.
              openRecord(record, opener);
            }}
          />
        ) : null}
        <div
          className={`${pageStyles.workspace} ${releaseList.workspace}`}
          id={DISCHARGE_TABPANEL_ID}
          role="tabpanel"
          aria-labelledby={DISCHARGE_TAB_IDS[population]}
          data-recorded={population === "records" || undefined}
        >
          <Card className={`${pageStyles.register} ${releaseList.list}`} aria-labelledby="discharge-register-heading">
            <header className={pageStyles.panelHeader}>
              <h2 id="discharge-register-heading" className={isPhone ? pageStyles.localTitle : pageStyles.listTitle}>
                {population === "releases" ? "Discharges by bed" : "Recorded discharges"}
              </h2>
              {/* Redesign (Josh, 30 Oct): the List / Barriers switch is gone. Its Barriers view was a third
                  copy of the barrier counts; the one panel beside the list keeps that job. */}
              {/* Josh, 30 Oct: the order line is cut; the order itself (held up first, then by stage,
                  soonest time band first in each) stays. */}
              <span className={releaseList.headerSpacer} aria-hidden="true" />
              {highlight !== null ? (
                <span className={pageStyles.highlightNote} data-testid="ward-discharge-highlight-note">
                  <StatusGlyph tone="info" size={9} />
                  {shownHighlighted} of {nowView ? toWorkCount + dayExtra.length : shown} highlighted, all rows stay
                  <Button size="sm" variant="ghost" onClick={() => setHighlight(null)}>
                    Clear
                  </Button>
                </span>
              ) : null}
              <span
                className="sr-only"
                role="status"
                aria-live="polite"
                aria-atomic="true"
                data-testid="discharge-pipeline-announcement"
              >
                {population === "releases" ? "Discharges by bed" : "Admission records"}: {counts.blocked} held up,{" "}
                {counts.confirmed} confirmed, {counts.expected} expected, {counts.departed} discharged.
              </span>
              {/* Not a live region: the screen-reader summary above (discharge-pipeline-announcement)
                  already speaks these counts as one sentence, so this badge is for the eye only. */}
              <span className={pageStyles.shownCountBadge}>
                {/* Device audit, 11 Oct 2026: the hero says 53 open and the list holds 57, so the
                    list names both parts rather than a bare "57 shown". */}
                {population === "records" && guarded.status === "denied"
                  ? "Unavailable"
                  : population === "records"
                    ? `Last ${RECORDED_DAYS} days`
                    : status === "all" && shown === total
                      ? `${toWorkCount} to work${counts.departed > 0 ? ` · ${counts.departed} discharged` : ""}`
                      : `${shown} shown`}
              </span>
              {/* Thread C mock-up: Export moved into the hero's Share chip with Copy counts and Print. */}
            </header>
            {isPhone ? null : <DischargeFilterCard s={s} bare />}
            {population === "records" && guarded.status === "denied" ? null : (
              <DischargeGoalNote recorded={recorded} now={now} days={RECORDED_DAYS} />
            )}
            <div
              ref={listRef}
              className={pageStyles.listBody}
              role="region"
              aria-label="Discharge worklist"
              tabIndex={0}
            >
              {population === "records" && guarded.status === "denied" ? (
                <p className={pageStyles.emptyState}>Discharge records are unavailable for this role.</p>
              ) : population === "records" && recorded.length === 0 ? (
                <p className={pageStyles.emptyState}>
                  {filtersActive
                    ? "No recorded discharges match these filters."
                    : `No discharges recorded in the last ${RECORDED_DAYS} days.`}
                </p>
              ) : shown === 0 ? (
                <p className={pageStyles.emptyState}>
                  {/* Q277 (pre-launch review E5, 2 Nov 2026): with every filter on All, nothing is
                      filtered out, so the line says plainly what is there. Open discharges due later
                      than the worklist's window can leave it empty while some are still open. */}
                  {population === "releases" && !filtersActive
                    ? openReleases.length === 0
                      ? "No discharges open."
                      : "No discharges to work now."
                    : `No ${population === "releases" ? "discharges" : "records"} match these filters.`}
                </p>
              ) : (
                <table className={pageStyles.workTable}>
                  <caption className={pageStyles.localTitle}>
                    {population === "releases"
                      ? "Discharges by bed, held up first. Rows may include identifiers. Completed discharges cover the last 24 hours."
                      : `Discharges recorded in the last ${RECORDED_DAYS} days, newest first. Rows may include identifiers.`}
                  </caption>
                  {population === "releases" && !isPhone ? (
                    <thead>
                      <tr>
                        <th scope="col" className={pageStyles.colPerson}>
                          Person
                        </th>
                        <th scope="col" className={pageStyles.colOut}>
                          Expected out
                        </th>
                        {/* DC2 (Josh, 3 Nov 2026): the group heading already names the stage, so the
                            Stage column is gone; a held up row says its stage under the hold-up. */}
                        <th scope="col" className={pageStyles.colBlocker}>
                          Held up by
                        </th>
                        <th scope="col" className={releaseList.actionHead}>
                          <span className="sr-only">Next</span>
                        </th>
                      </tr>
                    </thead>
                  ) : (
                    <thead>
                      <tr>
                        <th scope="col">{ownWard ? "Patient" : "Patient / ward"}</th>
                        <th scope="col">{population === "releases" ? "Timing" : "Left"}</th>
                        <th scope="col">{population === "releases" ? "Stage / hold-up" : "Going to"}</th>
                        {population === "records" ? <th scope="col">7 day follow-up</th> : null}
                        {population === "releases" ? (
                          <th scope="col" className={releaseList.actionHead}>
                            <span className="sr-only">Next</span>
                          </th>
                        ) : null}
                      </tr>
                    </thead>
                  )}
                  {population === "records" ? (
                    <tbody>
                      {recorded.map((record) => {
                        const unit = units.find((candidate) => candidate.id === record.unitId);
                        const isSelected = selected?.admissionId === record.admissionId;
                        const check = followUpOf(record);
                        return (
                          <tr
                            key={record.id}
                            /* Return to your place: Back focuses the row that was opened. */
                            data-record-key={record.id}
                            data-selected={isSelected}
                            onClick={(e) => openRecord(record, e.currentTarget)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === " ") {
                                e.preventDefault();
                                openRecord(record, e.currentTarget);
                              }
                            }}
                            className={pageStyles.interactiveRow}
                            tabIndex={0}
                          >
                            <td data-label="Patient / ward">
                              <button
                                type="button"
                                className={pageStyles.recordButton}
                                aria-pressed={isSelected}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openRecord(record, e.currentTarget);
                                }}
                              >
                                {recordName(record)}
                              </button>
                              <span className={pageStyles.secondaryMono}>
                                {record.identity.kind === "linked" ? record.identity.patient.umrn : record.admissionId}
                              </span>
                              {ownWard ? null : (
                                <span className={pageStyles.secondary}>{placeLine(unit, record.unitId)}</span>
                              )}
                            </td>
                            <td data-label="Left" className={pageStyles.timingCell}>
                              <strong className={pageStyles.due}>{recordedMoment(record.leftAt, dayZero)}</strong>
                            </td>
                            <td data-label="Going to">{recordGoingTo(record, dayZero)}</td>
                            <td data-label="7 day follow-up">
                              <span className={releaseList.followUp} data-warning={check.warning || undefined}>
                                <StatusGlyph tone={check.warning ? "warning" : "success"} size={9} />
                                {check.status === "booked_within"
                                  ? "Booked"
                                  : check.status === "booked_outside"
                                    ? "Booked late"
                                    : check.status === "arranged_no_date"
                                      ? "No time yet"
                                      : "Not arranged"}
                              </span>
                              <DischargeChecklistTag record={record} showChecklist={false} />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  ) : (
                    visibleReleaseGroups.map((key) => (
                      <tbody
                        key={key}
                        data-testid={`ward-discharge-group-${key}`}
                        data-has-items={shownGroups[key].length > 0}
                      >
                        <tr className={pageStyles.groupRow}>
                          <th colSpan={4} scope="rowgroup">
                            {isPhone ? (
                              <button
                                type="button"
                                className={pageStyles.phGroupToggle}
                                aria-expanded={!phoneGroupsFolded[key]}
                                data-testid={`ward-discharge-group-toggle-${key}`}
                                onClick={() => setPhoneGroupsFolded((folded) => ({ ...folded, [key]: !folded[key] }))}
                              >
                                <StatusGlyph tone={PHONE_GROUP_TONES[key]} size={10} />
                                <h3>
                                  {PHONE_GROUP_TITLES[key]}{" "}
                                  <span className={pageStyles.phGroupCount}>{releaseGroups[key].length}</span>
                                </h3>
                                {phoneGroupsFolded[key] ? (
                                  <ChevronRight size={16} aria-hidden="true" className={pageStyles.phGroupChevron} />
                                ) : (
                                  <ChevronDown size={16} aria-hidden="true" className={pageStyles.phGroupChevron} />
                                )}
                              </button>
                            ) : (
                              <div className={pageStyles.groupHead}>
                                <StatusGlyph tone={PHONE_GROUP_TONES[key]} size={10} />
                                <h3>
                                  {GROUP_TITLES[key]}{" "}
                                  <span className={pageStyles.groupCount}>{releaseGroups[key].length}</span>
                                  {key === "expected" && dayExtra.length > 0 ? (
                                    <span className={pageStyles.groupCount}>+{dayExtra.length} that day</span>
                                  ) : null}
                                </h3>
                                {/* Josh, 30 Oct: the held-up and discharged groups lose their sentence. */}
                                {GROUP_NOTES[key] ? (
                                  <span className={pageStyles.groupSub}>{GROUP_NOTES[key]}</span>
                                ) : null}
                              </div>
                            )}
                          </th>
                        </tr>
                        {isPhone && phoneGroupsFolded[key] ? null : shownGroups[key].length === 0 ? (
                          <tr>
                            <td colSpan={4} className={pageStyles.emptyGroup}>
                              None
                            </td>
                          </tr>
                        ) : (
                          // Josh, 30 Oct: every width shows a group's first rows, then Show more, as the phone did.
                          (!phoneGroupsOpen[key]
                            ? litFirst(shownGroups[key], releaseLit).slice(0, groupCap(key))
                            : litFirst(shownGroups[key], releaseLit)
                          ).map((release, index) => {
                            const unit = units.find((candidate) => candidate.id === release.unitId);
                            const linked = records.find((candidate) => candidate.admissionId === release.admissionId);
                            const overdue = release.state !== "discharged" && release.expectedAt < now;
                            const criteriaChip =
                              criteriaLedOn && linked && release.state !== "discharged"
                                ? criteriaLedTileChip(
                                    dischargeCriteriaStatus(linked.dischargeCriteria, linked.criteriaEligibility, now),
                                  )
                                : null;
                            const criteriaTag = criteriaChip ? (
                              <span data-testid="ward-discharge-criteria-led">
                                <SrOnly>, </SrOnly>
                                <CriteriaLedTag chip={criteriaChip} />
                                <SrOnly>{criteriaChip.phrase}</SrOnly>
                              </span>
                            ) : null;
                            // Features 37 and 13 (9 Nov 2026): the checklist tally and the team's follow-up reply.
                            const checklistTag =
                              linked && release.state !== "discharged" ? (
                                <DischargeChecklistTag record={linked} dependencies={release.dependencies} />
                              ) : null;
                            const recordButton = (
                              <button
                                type="button"
                                className={pageStyles.recordButton}
                                aria-pressed={releaseId === release.id}
                                onPointerDown={holdLiveRowPress}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openReleaseOn(release.id, e.currentTarget, "milestones");
                                }}
                              >
                                {linked ? recordName(linked) : "Name not recorded"}
                              </button>
                            );
                            return (
                              <tr
                                key={release.id}
                                data-release-id={release.id}
                                data-selected={releaseId === release.id}
                                data-highlighted={releaseLit(release) || undefined}
                                data-dim={dimmed(releaseLit(release))}
                                // The first held-up row only takes the page's one tint, amber since the 4 Nov 2026
                                // audit (device audit, 11 Oct 2026; no side edge since the 31 Oct 2026 owner ruling).
                                data-act={(key === "blocked" && index === 0) || undefined}
                                onClick={(e) => openReleaseOn(release.id, e.currentTarget, "milestones")}
                                onKeyDown={(e) => {
                                  // Only the row's own key press: Enter on Chase or Confirm date must reach that button.
                                  if (e.target !== e.currentTarget) return;
                                  if (e.key === "Enter" || e.key === " ") {
                                    e.preventDefault();
                                    openReleaseOn(release.id, e.currentTarget, "milestones");
                                  }
                                }}
                                className={pageStyles.interactiveRow}
                                tabIndex={0}
                              >
                                {isPhone ? null : (
                                  <>
                                    <td className={pageStyles.colPerson}>
                                      {recordButton}
                                      <span className={pageStyles.personMeta}>
                                        {linked?.identity.kind === "linked" ? (
                                          <span className={pageStyles.mono}>{linked.identity.patient.umrn}</span>
                                        ) : null}
                                        <span>
                                          {ownWard ? healthServiceLabel(unit) : unitLabel(unit, release.unitId)}
                                        </span>
                                      </span>
                                    </td>
                                    <td className={`${pageStyles.colOut} ${pageStyles.timingCell}`}>
                                      {overdue ? (
                                        <span className={pageStyles.outLate}>
                                          <StatusGlyph tone="danger" size={9} />
                                          {pastWords(now - release.expectedAt)}
                                        </span>
                                      ) : (
                                        <span className={pageStyles.outBand}>
                                          {/* Audit A2 (5 Nov 2026): as in the list cell, a discharge that has
                                              happened says "Left", never "Now". */}
                                          {release.state === "discharged"
                                            ? "Left"
                                            : BAND_LABELS[releaseBand(release, now) as ReleaseBand]}
                                        </span>
                                      )}
                                      <span className={pageStyles.outWhen}>
                                        {release.state === "discharged"
                                          ? recordedMoment(release.confirmedAt, dayZero)
                                          : overdue || releaseBand(release, now) === "beyond-today"
                                            ? recordedDate(release.expectedAt, dayZero)
                                            : recordedMoment(release.expectedAt, dayZero)}
                                      </span>
                                    </td>
                                    <td className={pageStyles.colBlocker}>
                                      {release.state !== "discharged" && release.blocker ? (
                                        <span className={pageStyles.blockerCell}>
                                          <span className={pageStyles.blockerTag}>
                                            {/* Icon rules (3 Nov 2026): the tag carries no triangle (red tint only); the one act-now mark is the overdue date. */}
                                            {release.blocker.replace(/^Awaiting (\w)/, (_, first: string) =>
                                              first.toUpperCase(),
                                            )}
                                          </span>
                                          <span className={pageStyles.personMeta}>
                                            {release.waitingOn ? (
                                              <>
                                                <Ambulance
                                                  size={12}
                                                  className={pageStyles.inlineIcon}
                                                  aria-hidden="true"
                                                />{" "}
                                                {release.waitingOn}
                                                {" · "}
                                              </>
                                            ) : null}
                                            {release.state === "confirmed" ? "Confirmed" : "Expected"}
                                          </span>
                                        </span>
                                      ) : release.state === "discharged" ? null : (
                                        <span className="sr-only">Not held up</span>
                                      )}
                                      {criteriaTag}
                                      {checklistTag}
                                    </td>
                                  </>
                                )}
                                {isPhone ? (
                                  <>
                                    <td data-label={ownWard ? "Patient" : "Patient / ward"}>
                                      {recordButton}
                                      {ownWard ? null : (
                                        <span className={pageStyles.secondary}>{placeLine(unit, release.unitId)}</span>
                                      )}
                                    </td>
                                    <td
                                      data-label="Timing"
                                      className={`${pageStyles.timingCell} ${releaseList.timing}`}
                                    >
                                      {/* Device audit, 11 Oct 2026: a release past its date says how far
                                      past, with the date alone; "Now" and the clock time read as
                                      due this minute on rows one to four days late. */}
                                      {overdue ? (
                                        <>
                                          <strong className={pageStyles.band}>
                                            <StatusGlyph tone="danger" size={9} />
                                            {pastWords(now - release.expectedAt)}
                                          </strong>{" "}
                                          <span className={pageStyles.due}>
                                            {recordedDate(release.expectedAt, dayZero)}
                                          </span>
                                        </>
                                      ) : (
                                        <>
                                          <strong className={pageStyles.band}>
                                            {/* Review 5 Nov 2026: a completed discharge said "Now" beside
                                            the time it left. It says "Left" and keeps that time. */}
                                            {release.state === "discharged"
                                              ? "Left"
                                              : BAND_LABELS[releaseBand(release, now) as ReleaseBand]}
                                          </strong>{" "}
                                          <span className={pageStyles.due}>
                                            {/* Josh, 30 Oct: a Later row shows its date alone; its clock time
                                            only mirrored the board clock. */}
                                            {release.state !== "discharged" &&
                                            releaseBand(release, now) === "beyond-today"
                                              ? recordedDate(release.expectedAt, dayZero)
                                              : recordedMoment(
                                                  release.state === "discharged"
                                                    ? release.confirmedAt
                                                    : release.expectedAt,
                                                  dayZero,
                                                )}
                                          </span>
                                        </>
                                      )}
                                    </td>
                                    <td data-label="Hold-up">
                                      <div className={pageStyles.stageCluster}>
                                        {/* A stuck release keeps its own stage word, so a blocked confirmation
                                        still reads apart from a blocked prediction, but never with the
                                        green tick beside its blocker (UX audit, 21 Oct 2026). */}
                                        {release.state !== "discharged" && release.blocker !== null ? (
                                          <span className={pageStyles.badge} data-status="blocked">
                                            {/* Phone audit (Josh, 1 Nov 2026): one warning mark per row; a
                                            row already marked past its date keeps that mark alone. */}
                                            <span className="sr-only">Held up: </span>
                                            <span>{WORK_STATUS_LABELS[release.state]}</span>
                                          </span>
                                        ) : (
                                          /* DC2 round 2 (3 Nov 2026): the group heading already says
                                          Confirmed, Expected or Discharged, so a row without a hold-up
                                          no longer repeats it as a badge. Screen readers still hear it. */
                                          <SrOnly>
                                            {
                                              WORK_STATUS_LABELS[
                                                release.state === "discharged" ? "departed" : release.state
                                              ]
                                            }
                                          </SrOnly>
                                        )}
                                        {release.blocker && (
                                          <>
                                            {/* Q238: a hidden comma in place of the old "· " prefix. */}
                                            <SrOnly>, </SrOnly>
                                            <span className={pageStyles.blocker}>{release.blocker}</span>
                                          </>
                                        )}
                                        {release.waitingOn && (
                                          <>
                                            <SrOnly>, </SrOnly>
                                            <span className={pageStyles.secondary}>
                                              <Ambulance
                                                size={12}
                                                className={pageStyles.inlineIcon}
                                                aria-hidden="true"
                                              />{" "}
                                              {release.waitingOn}
                                            </span>
                                          </>
                                        )}
                                        {criteriaTag}
                                        {checklistTag}
                                      </div>
                                    </td>
                                  </>
                                ) : null}
                                <td className={releaseList.actionCell}>
                                  {release.state === "discharged" ? null : (
                                    <Button
                                      size="sm"
                                      variant="sec"
                                      className={releaseList.rowAction}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        if (confirmsDate(release)) {
                                          confirmDate(release);
                                          return;
                                        }
                                        openReleaseOn(
                                          release.id,
                                          e.currentTarget,
                                          releaseActionPart(release, canChangeDate),
                                        );
                                      }}
                                    >
                                      {releaseActionLabel(release, canChangeDate, true, now)}
                                    </Button>
                                  )}
                                </td>
                              </tr>
                            );
                          })
                        )}
                        {!(isPhone && phoneGroupsFolded[key]) && shownGroups[key].length > groupCap(key) ? (
                          <tr className={releaseList.moreRow} data-testid={`ward-discharge-more-${key}`}>
                            <td colSpan={4}>
                              <ShowMoreRow
                                expanded={Boolean(phoneGroupsOpen[key])}
                                onClick={() => setPhoneGroupsOpen((open) => ({ ...open, [key]: !open[key] }))}
                              >
                                {phoneGroupsOpen[key]
                                  ? "Show fewer"
                                  : `Show ${shownGroups[key].length - groupCap(key)} more ${(key === "discharged-today" ? "discharged" : key === "blocked" ? HELD_UP : GROUP_TITLES[key]).toLowerCase()}`}
                              </ShowMoreRow>
                            </td>
                          </tr>
                        ) : null}
                      </tbody>
                    ))
                  )}
                </table>
              )}
            </div>
            <footer
              className={pageStyles.registerFooter}
              data-testid="ward-discharge-excluded"
              hidden={population === "records" && guarded.status === "denied"}
            >
              {population === "releases" ? (
                <>
                  <span>{releaseGroups.excludedBeyondToday} due in 2+ days, not listed</span>
                  <span data-testid="ward-discharge-completed-before-today">
                    {releaseGroups.completedBeforeToday} discharged 24h+ ago
                  </span>
                  <span className={pageStyles.footNote}>No expected bed counts as ready</span>
                </>
              ) : (
                <>
                  <span>
                    {followUpToCheck} of {recorded.length} follow-ups to check
                  </span>
                </>
              )}
            </footer>
          </Card>
          {/* Redesign (Josh, 30 Oct): the one barrier panel, and under it the day chart, beside the list on a
              wide screen, so "Choose a day" sits beside the rows it highlights. On a tablet both keep their
              place under the list. The Barriers view is gone. */}
          {guarded.status === "allowed" && !isPhone && nowView ? (
            <div className={releaseList.barrierSide}>
              {/* Page tops (9 Nov 2026): the held-up reasons moved to the hero's band. */}
              <DischargeDayChart
                days={chartDays}
                layout="rows"
                fold
                selected={highlight?.kind === "day" ? highlight.day : null}
                onSelect={(day) => highlightOn({ kind: "day", day })}
                onClear={() => setHighlight(null)}
              />
            </div>
          ) : null}
        </div>
        {/* Drawer review (6 Nov 2026): the chosen discharge opens in the kit drawer at every width, as
            Home, Capacity and Transport do. The list keeps the page's one scroll and its full width;
            the drawer's body is the only scroll inside it. */}
        {selected || releaseId ? (
          <PanelDrawer
            open
            onClose={closeDrawer}
            title={drawerHead?.title ?? "Selected discharge"}
            titleId="discharge-detail-heading"
            subtitle={drawerHead?.subtitle}
            tag={drawerHead?.tag}
            pager={drawerPager}
            tabs={drawerTabs}
            tab={drawerTab}
            onTabChange={setDrawerTab}
            tabsLabel="Discharge inspection sections"
            bodyLabel="Selected discharge details"
            testId="ward-discharge-detail"
            className={pageStyles.detailDrawer}
            bodyClassName={pageStyles.detailDrawerBody}
            foot={drawerFoot}
          >
            {activeRecord ? (
              <DischargeRecordDetail key={activeRecord.id} s={s} activeRecord={activeRecord} />
            ) : detailRelease ? (
              <DischargeReleaseDetail
                key={`${detailRelease.id}:${openOn?.n ?? 0}`}
                s={s}
                detailRelease={detailRelease}
                openOn={openOn?.releaseId === detailRelease.id ? openOn.part : null}
                departure={departure.field}
              />
            ) : selected?.handle === null ? (
              // D-80 item 17: the coordinator says why before the ward's record opens.
              <OnBehalfReasonForm key={selected.admissionId} onOpen={s.openOnBehalf} />
            ) : (
              <p className={pageStyles.emptyState}>This record could not be opened. Select it again to retry.</p>
            )}
          </PanelDrawer>
        ) : null}
        {guarded.status === "allowed" && !isPhone && nowView ? (
          /* Tablet: the day chart and the barrier panel under the list. A wide screen has both beside the
             list instead, so CSS hides this pair there (one barrier panel on screen at any width). */
          <div className={`${pageStyles.flowCharts} ${releaseList.chartsBottom}`}>
            <DischargeDayChart
              days={chartDays}
              fold
              selected={highlight?.kind === "day" ? highlight.day : null}
              onSelect={(day) => highlightOn({ kind: "day", day })}
              onClear={() => setHighlight(null)}
            />
          </div>
        ) : null}
        {weekendReviewFirst ? null : weekendReview}
        <WardPrototypeFooter testId="ward-discharge-governance" />
      </main>
    </div>
  );
}
