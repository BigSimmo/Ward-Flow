"use client";

import { useAddressFilter } from "@/components/ward-management/ward-url-state";
import { useFormModalFocus } from "@/components/ward-management/ward-modal-focus";
import { useWardFormSave } from "../use-ward-form-save";
import { useAlertCommandFeedback, type TrackAlertCommand } from "./use-alert-command-feedback";

import { useUndoableStep } from "@/components/ward-management/use-undoable-step";
import { useRouteRole } from "@/components/ward-management/ward-role-gate";
import { useEffectiveWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { accessPlaceLabel } from "@/components/ward-management/shell/ward-access-labels";
import { Fragment, useState, useRef, useEffect, useMemo, useCallback, type ReactNode } from "react";
import { AlarmClock } from "lucide-react";
import Link from "next/link";
import { unitHref } from "@/components/ward-management/shell/ward-facade";
import { isOpen } from "@/components/ward-management/ward-derivations";
import { taskItems } from "@/components/ward-management/ward-act-now-items";
import {
  activeSnooze,
  currentAcknowledgements,
  currentInboxOwner,
  isSnoozeReason,
  partitionSnoozed,
  snoozeAllowed,
} from "@/components/ward-management/ward-inbox-snooze";
import { inboxItemIsActNow, inboxItemSnoozeCapsAtShiftEnd } from "@/components/ward-management/ward-flow-reducer";
import { useWardFlowClock, useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { useWardRaise } from "@/components/ward-management/ward-flow-raise";
import { useDirtyStateGuard } from "@/components/ward-management/use-dirty-state-guard";
import { usePrintableDisclosures } from "@/components/ward-management/use-printable-disclosures";
import { formatInstantWithDay } from "@/components/ward-management/ward-clock";
import { WARD_FLOW_ROLE_LABELS } from "@/components/ward-management/ward-flow-roles";
import { ACCESS_ROLE_LABELS } from "@/components/ward-management/ward-role-access";
import { CHROME_ROLE_LABELS } from "@/components/ward-management/ward-chrome-role";
import type { InboxItem } from "@/components/ward-management/ward-derivations";
import type { Movement } from "@/components/ward-management/ward-model";
import { ESCALATION_CONTACTS, ESCALATION_RECORDED_ONLY } from "@/components/ward-management/ward-change-reasons";
import { AlertReleaseSheet } from "./alert-release-sheet";
import { pullReleaseDesk } from "@/components/ward-management/ward-pull-release-desk";
import { WardPrototypeFooter } from "@/components/ward-management/shell/ward-prototype-footer";
import { recordIdFromParam } from "@/components/ward-management/shell/ward-record-address";
import { useOptionalSearchParams } from "@/components/ward-management/ward/ward-screen-helpers";
import { usePageLive } from "@/components/ward-management/ward-page-live";
import {
  enableActNowNotifications,
  setActNowNotificationPreference,
  useActNowNotificationPreference,
} from "@/components/ward-management/shell/ward-act-now-notifications";
import {
  WA_BROADCAST_TEMPLATES,
  getActiveBroadcastAlert,
  type BroadcastSeverity,
  type BroadcastTargetScope,
  type BroadcastCategory,
  broadcastKind,
  broadcastNeedsTick,
  type BroadcastKind,
} from "./ward-broadcast-model";
import { useDeskInScope, WardPrintAttribution } from "@/components/ward-management/shell/ward-access";
import { directiveAcknowledgements, isAlertLive, replyBoard } from "./global-alert-view";

import {
  broadcastDraftBaseline,
  isBroadcastDraftDirty,
  parseBroadcastDraft,
  serialiseBroadcastDraft,
  type BroadcastDraft,
} from "./broadcast-draft";
import { deskCanReadRow, deskCountsAlert, deskOwnsAlerts } from "@/components/ward-management/ward-alert-owners";
import { ACCEPTED_NO_BED_TITLE } from "@/components/ward-management/ward-accepted-awaiting-pull";
import { AlertsAcceptedSection } from "./alerts-accepted-section";
import { ACT_NOW_ORDER_LINE, NOTHING_TO_ACT_ON, actNowOrder } from "@/components/ward-management/act-now-order";
import {
  deskActionFor,
  groupNotices,
  alertGroupOf,
  alertKindOf,
  OWNER_ORDER_LINE,
  byOldest,
  escalationAppliesTo,
  effectiveOwner,
  isQueueItem,
  admissionIdOfInboxId,
  raisedAt,
  resolveAlertSubject,
  shownAgeFrom,
  waitStart,
  waitingAside,
  waitingOrder,
  type AlertKind,
  alertsNowFigures,
} from "./alerts-model";
import { sameNameIds } from "@/components/ward-management/ward-same-name";
import { AlertPhoneRow, AlertRow, GroupHead, ownerShort, type QueueEntry, type QueueHandlers } from "./alerts-queue";
import { groupLinkedAlerts, type LinkedQueueItem } from "@/components/ward-management/ward-alert-linked-groups";
import { LinkedAlertItem } from "@/components/ward-management/ward-alert-linked-group";
import { AlertDetail, type AlertDetailHandlers } from "./alert-detail";
import { TodayChart } from "./alerts-visuals";
import { TodayBand } from "./alerts-today-band";
import { raisedCounts, todayMarks } from "./alerts-today-marks";
import { arrangeMenuItems, type ArrangeBy } from "./alerts-view-switch";
import homeStyles from "@/components/ward-management/coordinator/home-list.module.css";
import { alertChecks } from "./alerts-checks";
import { useAlertsHistory } from "./alerts-history";
import { AlertsHero, AlertsToolsMenu, deskBroadcasts, topFilters } from "./alerts-hero";
import { AlertsDesksNoPhone } from "./alerts-desks-no-phone";
import { AlertsPhoneOffLine } from "./alerts-phone-off-line";
import { useAcceptedPull } from "@/components/ward-management/coordinator/accepted-pull-rows";
import { acceptedReferralsAwaitingPull } from "@/components/ward-management/referrals/accepted-ward-referral";
import { groupSameKind, KindGroup } from "@/components/ward-management/ward-alerts-queue-groups";
import { PhoneOwnerMenu } from "./alerts-phone-owner";
import { AlertsSidePanelEmpty, CheckingList, ChecksCard, ownWardName } from "./alerts-checking";
import {
  AlertsBroadcastsPanel,
  AlertsClearedPanel,
  AlertsLiveBroadcasts,
  AlertsNoticesGroup,
  useDueReminderCount,
} from "./alerts-tab-panels";
import { weeklyReportReminderDue } from "../weekly-report-reminder";
import { ownWardIdsOf } from "@/components/ward-management/ward-own-reminders";
import {
  AlertsViewTabs,
  FeedbackLine,
  FilteredEmpty,
  HighlightNote,
  OpenFilters,
  TodayPhoneCard,
  handoverText,
  useAlertsTab,
  useOpenFilter,
  type AlertsTab,
} from "./alerts-log-filters";
import { useForecastAlerts } from "@/components/ward-management/forecast/use-forecast-model";
import { BroadcastComposer } from "./broadcast-composer";
import { QUICK_STARTS } from "./broadcast-audience";
import { liveBedCallFor, useBroadcastAudience } from "./use-broadcast-audience";

import { ForecastAlertsGroup } from "@/components/ward-management/forecast/forecast-alerts-group";
import styles from "./alerts.module.css";
import parts from "./alerts-screen-parts.module.css";
import { Card, PhoneSheet, StatusGlyph, TabPanel, useIsPhone, useIsTabletPortrait } from "@/components/wf";
import { copyTextToClipboard } from "@/components/ward-management/ward-clipboard";

/** Alerts addressed to the current role. Highlights never hide rows.
 * Checking names examined conditions and limits; an empty queue must not claim "all clear".
 */

export { extractOverdue } from "./alerts-model";

const COORDINATOR = WARD_FLOW_ROLE_LABELS.coordinator;

type ActionRequest = Parameters<TrackAlertCommand>[0];

export function AlertsScreen() {
  const { worldGeneration } = useWardFlowSelect("worldGeneration");
  return <AlertsWorkspace key={worldGeneration} />;
}

function AlertsWorkspace() {
  usePrintableDisclosures();
  const access = useEffectiveWardAccess();
  const deskRole = access.role === "admin" ? "executive" : access.role;
  const deskRoleLabel = access.role === "admin" ? ACCESS_ROLE_LABELS.admin : WARD_FLOW_ROLE_LABELS[deskRole];
  const coordDesk = access.role === "coordinator";
  const actionDisabledReason = coordDesk ? undefined : "Only the coordinator can change alerts.";
  const broadcastDisabledReason = // coordinator or site bed manager (`EVENT_ROLE.DISPATCH_BROADCAST_ALERT`)
    coordDesk || access.role === "bed_manager"
      ? undefined
      : "Only the coordinator or a site bed manager can broadcast.";

  const state = useWardFlowSelect(
    "movements",
    "units",
    "referrals",
    "patients",
    "dispatch",
    "inboxAcknowledgements",
    "inboxOwnership",
    "inboxSnoozes",
    "configuration",
    "broadcastAlerts",
    "notices",
    "plannedAdmissions",
    "admissions",
    "bedReleases",
    "supportNotifications",
    "leaveBeds",
    "homeServiceReturns",
    "eventLog",
    "dayZero",
    "rejections",
    "morningRollupConfirmations",
  );
  const {
    movements,
    units,
    referrals,
    patients,
    dispatch,
    inboxAcknowledgements,
    inboxOwnership,
    inboxSnoozes,
    configuration,
    broadcastAlerts,
    notices,
  } = state;
  const wardName = ownWardName(access, units);
  // Events carry the engine clock; what the page shows follows the Live chip, which can pause.
  const clockNow = useWardFlowClock();
  const raise = useWardRaise(deskRole);
  const routeRole = useRouteRole();
  const { offer: offerStep } = useUndoableStep({ dispatch, rejections: state.rejections, now: clockNow, routeRole });
  const live = usePageLive();
  const now = live.now;
  const isPhone = useIsPhone();
  // Tablet portrait (v10) has its own Checking card; wider pages show a quiet ward's checks in the column.
  const isTabletPortrait = useIsTabletPortrait();
  const slideOver = isPhone || isTabletPortrait;
  const openMovements = useMemo(() => movements.filter(isOpen), [movements]);
  const umrnLookup = useMemo(() => ({ patients, referrals, movements }), [patients, referrals, movements]);
  const plannedAdmissions = state.plannedAdmissions;
  // Every row this screen covers; snoozed ones come back when their time passes (stream A). L1: the
  // one task list the Tasks badge reads (`taskItems`), so "Now" and the badge agree.
  const admissions = state.admissions;
  const supportNotifications = state.supportNotifications;
  const leaveBeds = state.leaveBeds;
  // REG-31 and BL-31: a ward desk's own reminders.
  const ownWardIds = ownWardIdsOf(access);
  const morningRollupConfirmations = state.morningRollupConfirmations;
  const allInbox = useMemo(
    () =>
      taskItems(
        {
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
          homeServiceReturns: state.homeServiceReturns,
          stuckHandoverMinutes: configuration.transportBookedTargetMinutes,
          dayZero: state.dayZero,
          ownWardIds,
          morningRollupConfirmations,
        },
        now,
      ).filter((item) => isQueueItem(item) && deskCanReadRow(item, access.role)),
    [
      state.dayZero,
      ownWardIds,
      morningRollupConfirmations,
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
      state.homeServiceReturns,
      now,
      access.role,
    ],
  );
  const { active: inbox, snoozed: snoozedInbox } = useMemo(
    () => partitionSnoozed(allInbox, inboxSnoozes, now),
    [allInbox, inboxSnoozes, now],
  );
  const feedNotices = useMemo(() => [...notices].sort((a, b) => b.raisedAt - a.raisedAt), [notices]);
  // Q181, AL2: unread notices sit in Open; read ones in Cleared.
  const unreadNotices = feedNotices.filter((notice) => notice.readAt === undefined);
  const readNotices = feedNotices.filter((notice) => notice.readAt !== undefined);
  // Where this desk is, in words, for the hero eyebrow and the empty state.
  const deskPlace = accessPlaceLabel(access, units);
  function openLiveBroadcast() {
    setTab("broadcasts");
    window.requestAnimationFrame(() =>
      document.getElementById("alerts-live-broadcast")?.scrollIntoView({ block: "nearest" }),
    );
  }

  const [tab, setTab] = useAlertsTab();
  const [arrangeBy, setArrangeBy] = useAddressFilter<ArrangeBy>("group", ["urgency", "owner"], "urgency");
  const [ownerHighlight, setOwnerHighlight] = useState<string | null>(null);
  const [watchHighlight, setWatchHighlight] = useState<AlertKind | null>(null);
  const [chosenId, setChosenId] = useState<string | undefined>(undefined);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [phoneChecks, setPhoneChecks] = useState(false);
  const [phoneToday, setPhoneToday] = useState(false);
  // Simplification R1 (mock-up, 26 Nov 2026): the alert whose pulled bed is being released, in the
  // one shared "Release pulled bed" sheet (the same sheet Home opens).
  const [releaseForId, setReleaseForId] = useState<string | undefined>(undefined);
  const [notifyOn] = useActNowNotificationPreference();

  const [broadcastModalOpen, setBroadcastModalOpen] = useState(false);
  const [broadcastConfirmed, setBroadcastConfirmed] = useState(false);
  // Item 22 (30 Nov 2026 rulings): the one line on why a Critical send is Critical.
  const [broadcastCriticalReason, setBroadcastCriticalReason] = useState("");

  // Alerts redesign (1 Nov 2026): the composer opens on Ask wards for beds, Adult beds today.
  const defaultTmpl =
    WA_BROADCAST_TEMPLATES.find((tmpl) => tmpl.id === QUICK_STARTS.bed_call[0]) ?? WA_BROADCAST_TEMPLATES[0];
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(defaultTmpl?.id ?? "custom");
  const [broadcastTitle, setBroadcastTitle] = useState(defaultTmpl?.title ?? "Demo: HDU full — check discharges");
  const [broadcastMessage, setBroadcastMessage] = useState(defaultTmpl?.defaultMessage ?? "");

  const [broadcastSeverity, setBroadcastSeverity] = useState<BroadcastSeverity>(defaultTmpl?.severity ?? "critical");
  const [broadcastCategory, setBroadcastCategory] = useState<BroadcastCategory>(
    defaultTmpl?.category ?? "capacity_gridlock",
  );
  const [broadcastScope, setBroadcastScope] = useState<BroadcastTargetScope>(defaultTmpl?.targetScope ?? "all");
  const [broadcastDurationMinutes, setBroadcastDurationMinutes] = useState(defaultTmpl?.defaultDurationMinutes ?? 240);
  const [broadcastType, setBroadcastType] = useState<BroadcastKind>(defaultTmpl?.kind ?? "directive");
  const audienceState = useBroadcastAudience(
    state,
    {
      templateId: defaultTmpl?.id ?? "custom",
      scope: defaultTmpl?.targetScope ?? "all",
    },
    broadcastType === "bed_call",
  );
  const { audience: broadcastAudience, setAudience: setBroadcastAudience } = audienceState;
  const [broadcastSuccessNotice, setBroadcastSuccessNotice] = useState<string | null>(null);
  const actionFeedback = useAlertCommandFeedback();
  const [broadcastRequest, setBroadcastRequest] = useState<{
    type: "DISPATCH_BROADCAST_ALERT" | "STAND_DOWN_BROADCAST_ALERT";
    title: string;
    scope: BroadcastTargetScope;
    scopeLabel: string;
  } | null>(null);
  const broadcastSave = useWardFormSave("alerts-broadcast");
  const { forget: forgetBroadcast } = broadcastSave;
  const [broadcastResult, setBroadcastResult] = useState<{ accepted: boolean }>();
  const broadcastAccepted = broadcastResult?.accepted === true;
  const broadcastRefused = !!broadcastSave.error;
  const isBroadcastModalOpen =
    broadcastModalOpen && !(broadcastAccepted && broadcastRequest?.type === "DISPATCH_BROADCAST_ALERT");

  // ONE draft of the WHOLE broadcast form, cached and restored together, so any edit is protected.
  // A restored draft reopens the composer, because a draft is only cached while it is open.
  const broadcastDraft = useMemo<BroadcastDraft>(
    () => ({
      templateId: selectedTemplateId,
      title: broadcastTitle,
      message: broadcastMessage,
      severity: broadcastSeverity,
      category: broadcastCategory,
      scope: broadcastScope,
      durationMinutes: broadcastDurationMinutes,
      kind: broadcastType === "bed_call" ? "bed_call" : "directive",
      audience: broadcastAudience,
    }),
    [
      selectedTemplateId,
      broadcastTitle,
      broadcastMessage,
      broadcastSeverity,
      broadcastCategory,
      broadcastScope,
      broadcastDurationMinutes,
      broadcastType,
      broadcastAudience,
    ],
  );
  const restoreBroadcastDraft = useCallback(
    (raw: string) => {
      const draft = parseBroadcastDraft(raw);
      if (!draft) return;
      setSelectedTemplateId(draft.templateId);
      setBroadcastTitle(draft.title);
      setBroadcastMessage(draft.message);
      setBroadcastSeverity(draft.severity);
      setBroadcastCategory(draft.category);
      setBroadcastScope(draft.scope);
      setBroadcastDurationMinutes(draft.durationMinutes);
      setBroadcastType(draft.kind ?? broadcastDraftBaseline(draft.templateId).kind ?? "directive");
      if (draft.audience) setBroadcastAudience(draft.audience);
      setBroadcastModalOpen(true);
    },
    [
      setBroadcastAudience,
      setBroadcastTitle,
      setBroadcastMessage,
      setBroadcastSeverity,
      setBroadcastDurationMinutes,
      setBroadcastModalOpen,
    ],
  );
  const { clearDraft: clearBroadcastDraft } = useDirtyStateGuard({
    key: "alerts-broadcast-directive",
    isDirty: isBroadcastModalOpen && isBroadcastDraftDirty(broadcastDraft),
    value: serialiseBroadcastDraft(broadcastDraft),
    onRestore: restoreBroadcastDraft,
    confirmMessage: "You have an unsaved statewide broadcast directive. Are you sure you want to leave?",
  });

  useEffect(() => {
    if (broadcastAccepted && broadcastRequest?.type === "DISPATCH_BROADCAST_ALERT") {
      clearBroadcastDraft();
    }
  }, [broadcastAccepted, broadcastRequest, clearBroadcastDraft]);
  const broadcastFeedback =
    broadcastSave.error?.startsWith("Not recorded:") && broadcastRequest?.type === "DISPATCH_BROADCAST_ALERT"
      ? `Broadcast was not accepted. Your draft has been kept. ${broadcastSave.error}`
      : (broadcastSave.error ??
        (broadcastRequest && broadcastResult
          ? broadcastRequest.type === "STAND_DOWN_BROADCAST_ALERT"
            ? broadcastRequest.scope === "all"
              ? "Statewide broadcast directive stood down."
              : `Broadcast directive stood down for ${broadcastRequest.scopeLabel}.`
            : broadcastRequest.scope === "all"
              ? `Broadcast Directive "${broadcastRequest.title}" shown in this prototype only; no external notifications are sent. Target: ${broadcastRequest.scopeLabel}.`
              : `Broadcast Directive "${broadcastRequest.title}" shown in this prototype for ${broadcastRequest.scopeLabel} only; no external notifications are sent.`
          : (actionFeedback.result?.message ?? broadcastSuccessNotice)));
  const feedbackRefused = broadcastRefused || (!!actionFeedback.result?.refused && !broadcastRequest);

  const activeBroadcast = getActiveBroadcastAlert(broadcastAlerts ?? [], now);
  const deskInScope = useDeskInScope();
  const broadcastBoard =
    activeBroadcast && broadcastKind(activeBroadcast) !== "directive" ? replyBoard(activeBroadcast, units) : undefined;
  const allAcks = !activeBroadcast
    ? undefined
    : broadcastBoard
      ? { acknowledged: broadcastBoard.answered, of: broadcastBoard.rows.length }
      : directiveAcknowledgements(activeBroadcast, units, deskInScope);
  const broadcastAcks = allAcks && (allAcks.of > 0 || !deskInScope) ? allAcks : undefined;
  const livePullNows = (broadcastAlerts ?? []).filter(
    (alert) => broadcastKind(alert) === "pull_now" && isAlertLive(alert, movements, now),
  );

  const modalRef = useRef<HTMLDivElement | null>(null);
  const broadcastTriggerRef = useRef<HTMLButtonElement | null>(null);
  const modalCloseRef = useRef<HTMLButtonElement | null>(null);

  const handleCloseBroadcastModal = useCallback(() => {
    forgetBroadcast();
    setBroadcastModalOpen(false);
  }, [setBroadcastModalOpen, forgetBroadcast]);

  // The shared modal contract: the page behind is inert and held still, focus starts on the close
  // button, Tab wraps inside, Escape closes only this top layer, and focus returns to the trigger.
  useFormModalFocus({
    open: isBroadcastModalOpen,
    onClose: handleCloseBroadcastModal,
    panelRef: modalRef,
    initialFocusRef: modalCloseRef,
    returnFocusRef: broadcastTriggerRef,
    focusOnOpen: "immediate",
  });

  useEffect(() => {
    if (broadcastAccepted && broadcastRequest?.type === "DISPATCH_BROADCAST_ALERT") {
      broadcastTriggerRef.current?.focus();
    }
  }, [broadcastAccepted, broadcastRequest]);
  const entryFor = useCallback(
    (item: InboxItem, snoozed: boolean): Omit<QueueEntry, "highlighted"> => {
      const movement = movements.find((candidate: Movement) => candidate.id === item.movementId);
      const booking = item.plannedAdmission
        ? { planned: item.plannedAdmission, personLabel: item.personLabel }
        : undefined;
      const dischargeAdmissionId = admissionIdOfInboxId(item.id);
      const admission =
        dischargeAdmissionId !== undefined ? admissions.find((stay) => stay.id === dischargeAdmissionId) : undefined;
      const subject = resolveAlertSubject(
        movement,
        item.movementId,
        umrnLookup,
        units,
        booking,
        admission,
        item.personId,
        item.place,
      );
      const recorded = effectiveOwner(item, inboxOwnership[item.id]);
      // #801: only the coordinator takes alerts, so other desks see its rows by its desk name, never "You".
      const owner = recorded === COORDINATOR && !coordDesk ? CHROME_ROLE_LABELS.coordinator : recorded;
      return {
        item,
        movement,
        subject,
        group: alertGroupOf(item),
        owner,
        mine: coordDesk && recorded === COORDINATOR,
        owned: deskCountsAlert(item, access, inboxOwnership),
        raised: raisedAt(item, movement),
        seen: currentAcknowledgements(inboxAcknowledgements[item.id], item.since).at(-1),
        ownedSince: currentInboxOwner(inboxOwnership[item.id], item.since)?.at,
        snooze: snoozed ? activeSnooze(inboxSnoozes[item.id], now, item.since) : undefined,
        action: deskActionFor(item, subject, access, movement),
      };
    },
    [
      movements,
      admissions,
      umrnLookup,
      units,
      inboxOwnership,
      inboxAcknowledgements,
      inboxSnoozes,
      now,
      coordDesk,
      access,
    ],
  );
  const isHighlighted = useCallback(
    (entry: Omit<QueueEntry, "highlighted">) =>
      (ownerHighlight !== null && entry.owner === ownerHighlight) ||
      (watchHighlight !== null && alertKindOf(entry.item.id) === watchHighlight),
    [ownerHighlight, watchHighlight],
  );
  const highlightOn = ownerHighlight !== null || watchHighlight !== null;
  const toEntries = useCallback(
    (items: InboxItem[], snoozed: boolean): QueueEntry[] =>
      items
        .map((item) => entryFor(item, snoozed))
        .map((entry) => {
          const highlighted = isHighlighted(entry);
          // Safety rule 2 (Alerts redesign, 1 Nov 2026): a highlight never dims an act-now row.
          return { ...entry, highlighted, dimmed: highlightOn && !highlighted && entry.group !== "act" };
        })
        .sort((a, b) => byOldest({ at: a.raised }, { at: b.raised })),
    [entryFor, isHighlighted, highlightOn],
  );
  const activeEntries = useMemo(() => toEntries(inbox, false), [toEntries, inbox]);
  const snoozedEntries = useMemo(() => toEntries(snoozedInbox, true), [toEntries, snoozedInbox]);
  const oldestRaised = useMemo(() => {
    // A passed legal form adds no age: its time reads as typed (D-93).
    const times = activeEntries.flatMap((entry) => {
      const from = entry.group === "running" ? undefined : shownAgeFrom(entry.item, entry.raised);
      return from === undefined ? [] : [from];
    });
    return times.length > 0 ? Math.min(...times) : undefined;
  }, [activeEntries]);
  const actEntries = activeEntries.filter((entry) => entry.group === "act");
  // Clinical sitting 26 Dec 2026, Q9: form times first, then the longest wait.
  const waitEntries = waitingOrder(activeEntries.filter((entry) => entry.group === "wait"));
  const acceptedEntries = activeEntries.filter((entry) => entry.group === "accepted");
  const runningEntries = activeEntries.filter((entry) => entry.group === "running");
  const allEntries = useMemo(() => [...activeEntries, ...snoozedEntries], [activeEntries, snoozedEntries]);
  const countedActive = useMemo(() => activeEntries.filter((entry) => entry.group !== "running"), [activeEntries]);
  // Q111 (Josh, 1 Nov 2026): a ward's acceptance with no bed pulled is listed on the coordinator's
  // desk (neutral since the clinical sitting of 26 Dec 2026, Q16). D-197 item 7: the ward desk sees, and pulls, its own ward's acceptances too.
  const ownPullUnitIds = access.role === "ward" && access.scope.kind === "ward" ? access.scope.unitIds : undefined;
  const ownWardHref = ownPullUnitIds?.[0] === undefined ? undefined : unitHref(ownPullUnitIds[0]);
  const toPull = useMemo(() => {
    if (!coordDesk && !ownPullUnitIds) return [];
    const all = acceptedReferralsAwaitingPull(referrals, units, movements, { referrals, movements, admissions });
    return coordDesk ? all : all.filter((entry) => ownPullUnitIds?.includes(entry.unitId));
  }, [coordDesk, ownPullUnitIds, referrals, units, movements, admissions]);
  // Q260: as the bell and Menu.
  const { actNow: actCount, waiting: waitCount, accepted, outstanding } = alertsNowFigures(inbox, toPull.length);
  // Q17: Yours lists and counts the people the bell counts, on every desk that owns alerts.
  const yours = alertsNowFigures(
    activeEntries.flatMap((entry) => (entry.owned ? [entry.item] : [])),
    coordDesk ? toPull.length : 0,
  );
  const pull = useAcceptedPull();
  const highlightedCount = allEntries.filter((entry) => entry.highlighted).length;
  const anyHighlight = highlightOn;
  const maxAge = Math.max(
    1,
    ...allEntries.map((entry) => {
      const from = shownAgeFrom(entry.item, waitStart(entry.item, entry.raised));
      return from === undefined ? 0 : now - from;
    }),
  );
  const owners = useMemo(() => {
    const names = [...new Set(allEntries.map((entry) => entry.owner))];
    return names.sort((a, b) => (a === COORDINATOR ? -1 : b === COORDINATOR ? 1 : a.localeCompare(b)));
  }, [allEntries]);
  // The owners a highlight can pick, never a blank one. The transport officer has none (only the
  // coordinator takes an alert).
  const namedOwners = access.role === "officer" ? [] : owners.filter(Boolean);
  // Nurse in charge: a quiet ward gets one line, not two empty groups and a sort rule over nothing.
  const quietWard = wardName !== undefined && allEntries.length === 0 && toPull.length + pull.kept.length === 0;
  // AL2: the Open view's filters, each counted as its group's heading counts it.
  const forecastDesk = access.role === "coordinator" || access.role === "bed_manager";
  const forecastCount = useForecastAlerts(now).length;
  // The weekly report reminder counts with the reminders (Monday 08:00 Perth, executives and coordinators).
  const weeklyReportDue = weeklyReportReminderDue(access.role, now, state.dayZero);
  const dueReminders = useDueReminderCount(now) + (weeklyReportDue ? 1 : 0);
  const lens = useOpenFilter(quietWard, {
    act: actCount,
    wait: waitCount,
    notices: groupNotices(unreadNotices).length,
    yours: deskOwnsAlerts(access.role) ? yours.outstanding : undefined,
  });

  // "Next alert": act now before waiting, yours first, unacknowledged only, oldest first. Act now is
  // listed in this same order, so Next is the top row not yet seen (a seen row stays listed, and is skipped).
  // V1-3: the one Act now order, shared with Home (`act-now-order.ts`).
  const nextRule = actNowOrder;
  const nextQueue = useMemo(() => {
    const open = countedActive.filter((entry) => !entry.seen);
    const ranked = [...open].sort(nextRule);
    return ranked.length > 0 ? ranked : countedActive;
  }, [countedActive, nextRule]);

  // Drawer review (6 Nov 2026): the chosen alert opens in the kit right drawer at every width, so the
  // queue keeps the full width and the page's one scroll. Nothing opens until a row is chosen.
  const selected = allEntries.find((entry) => entry.item.id === chosenId);

  // A release can remove the chosen alert, and with it the row that opened the drawer. Focus then
  // returns to the page's main region rather than falling to the body (CodeRabbit, #1495).
  // While the chosen alert's row is still in the queue the Sheet's own opener rule applies (null).
  const chosenIdRef = useRef<string | null>(null);
  useEffect(() => {
    chosenIdRef.current = chosenId ?? null;
  }, [chosenId]);
  const alertsMainRef = useRef<HTMLElement | null>(null);
  const resolveAlertReturnFocus = useCallback(() => {
    const id = chosenIdRef.current;
    const row = id ? document.querySelector(`[data-alert-id="${CSS.escape(id)}"]`) : null;
    return row ? null : alertsMainRef.current;
  }, []);

  const select = useCallback(
    (entry: QueueEntry, options: { release?: boolean } = {}) => {
      setChosenId(entry.item.id);
      // Release opens the shared release sheet on its own, never stacked over the alert drawer.
      if (options.release) {
        setSheetOpen(false);
        setReleaseForId(entry.item.id);
      } else setSheetOpen(true);
    },
    [setSheetOpen, setChosenId, setReleaseForId],
  );

  // Change 7 (D-77): `?alert=<id>&release=1` chooses the alert and focuses its release reason. Read
  // from the router, so each new address is used once, during render.
  const address = useOptionalSearchParams()?.toString() ?? "";
  const [addressUsed, setAddressUsed] = useState("");
  if (address && address !== addressUsed) {
    const query = new URLSearchParams(address);
    const entry = allEntries.find((candidate) => candidate.item.id === query.get("alert"));
    setAddressUsed(address);
    if (entry) select(entry, { release: query.get("release") === "1" });
    // REG-133: `?pull=<referral>` opens that person's Pull the bed form.
    const pullId = recordIdFromParam(query.get("pull"));
    const toPullNow = pullId === null ? undefined : toPull.find((row) => row.referral.id === pullId);
    if (toPullNow) pull.setPulling(toPullNow);
  }

  const releaseEntry = releaseForId ? allEntries.find((entry) => entry.item.id === releaseForId) : undefined;

  const handleNext = () => {
    if (nextQueue.length === 0) {
      setBroadcastSuccessNotice("No open alert to move to.");
      return;
    }
    const index = selected ? nextQueue.findIndex((entry) => entry.item.id === selected.item.id) : -1;
    const next = nextQueue[(index + 1) % nextQueue.length]!;
    setTab("now");
    lens.setFilter("all");
    select(next);
    const row = document.querySelector<HTMLElement>(`[data-alert-id="${CSS.escape(next.item.id)}"]`);
    row?.scrollIntoView?.({ block: "nearest" });
  };
  const track: TrackAlertCommand = (request: ActionRequest, record) => {
    setBroadcastRequest(null);
    setBroadcastSuccessNotice(null);
    return actionFeedback.track(request, record);
  };
  const nameOf = useCallback(
    (item: InboxItem) => allEntries.find((entry) => entry.item.id === item.id)?.subject.displayName ?? "this patient",
    [allEntries],
  );
  // Acting on the open alert keeps it open, so the panel never jumps to the next one mid-task.
  const detailHandlers: AlertDetailHandlers = {
    onTake: (item) => {
      if (actionDisabledReason) return;
      setChosenId(item.id);
      // The reducer refuses a role re-taking a row it already owns; no notice for a refused act.
      if (currentInboxOwner(inboxOwnership[item.id], item.since)?.by === COORDINATOR) return;
      track(
        {
          type: "TAKE_INBOX_ITEM_OWNERSHIP",
          ok: `You own "${item.title}" for ${nameOf(item)}.`,
          refused: "Take was not accepted.",
        },
        () => dispatch({ type: "TAKE_INBOX_ITEM_OWNERSHIP", role: "coordinator", now: clockNow, inboxItemId: item.id }),
      );
    },
    onAcknowledge: (item) => {
      if (actionDisabledReason) return;
      setChosenId(item.id);
      track(
        {
          type: "ACKNOWLEDGE_INBOX_ITEM",
          ok: `"${item.title}" acknowledged and kept on watch.`,
          refused: "Acknowledge was not accepted.",
        },
        () => dispatch({ type: "ACKNOWLEDGE_INBOX_ITEM", role: "coordinator", now: clockNow, inboxItemId: item.id }),
      );
    },
    onSnooze: (item, until, reason) => {
      if (actionDisabledReason) return;
      // Say "snoozed" only for a snooze the reducer accepts: the same cap it enforces.
      if (
        !isSnoozeReason(reason) ||
        !snoozeAllowed(until, clockNow, inboxItemIsActNow(item.id), inboxItemSnoozeCapsAtShiftEnd(item.id))
      )
        return;
      setChosenId(item.id);
      track(
        {
          type: "SNOOZE_INBOX_ITEM",
          ok: `"${item.title}" snoozed until ${formatInstantWithDay(until, clockNow)}.`,
          refused: "Snooze was not accepted.",
        },
        () =>
          dispatch({
            type: "SNOOZE_INBOX_ITEM",
            role: "coordinator",
            now: clockNow,
            inboxItemId: item.id,
            until,
            reason,
          }),
      );
    },
    onReturn: (item) => {
      if (actionDisabledReason) return;
      track(
        {
          type: "UNSNOOZE_INBOX_ITEM",
          ok: `"${item.title}" is back on the queue.`,
          refused: "Return was not accepted.",
        },
        () => dispatch({ type: "UNSNOOZE_INBOX_ITEM", role: "coordinator", now: clockNow, inboxItemId: item.id }),
      );
    },
    // R2-12-05: the ward holding the bed releases it here too, in the same sheet as its row's button.
    onRelease: (item) => {
      const movement = movements.find((candidate: Movement) => candidate.id === item.movementId);
      if (!item.movementId || !pullReleaseDesk(access, movement)) return;
      setSheetOpen(false);
      setReleaseForId(item.id);
    },
    onEscalate: (item) => {
      if (actionDisabledReason) return;
      setChosenId(item.id);
      const movement = movements.find((candidate: Movement) => candidate.id === item.movementId);
      if (item.movementId && escalationAppliesTo(item, movement, units, now)) {
        const movementId = item.movementId;
        // Bug-hunt card 4 (Josh, 7 Dec 2026, D-421): Escalate here comes back from its toast, as on Waiting.
        const completion = track(
          {
            type: "RECORD_ESCALATION",
            ok: `${nameOf(item)}: ${ESCALATION_RECORDED_ONLY}`,
            refused: "Escalation was not accepted.",
          },
          () =>
            raise("RECORD_ESCALATION", {
              movementId,
              triedUnitIds: movement?.declines.map((decline) => decline.unitId) ?? [],
              contact: ESCALATION_CONTACTS[0],
            }),
        );
        void Promise.resolve(completion).then(
          (outcome) => {
            if (outcome?.status !== "accepted" || outcome.isCurrent?.() === false) return;
            offerStep(
              {
                success: ESCALATION_RECORDED_ONLY,
                who: nameOf(item),
                undo: (at) => ({ type: "UNDO_ED_STEP", role: routeRole, now: at, movementId }),
                undone: `Escalation to ${ESCALATION_CONTACTS[0]} undone for ${nameOf(item)}`,
              },
              { completion: outcome },
            );
          },
          () => {},
        );
      }
      // An alert with no movement, or not about a bed search, has nothing to escalate: the button is disabled, so no notice is made.
    },
  };
  const queueHandlers: QueueHandlers = {
    // RR-03 (Josh, 26 Dec 2026): two people on the list with one surname both carry the tag.
    sameNames: sameNameIds(
      [...activeEntries, ...snoozedEntries].map(({ item, subject }) => ({
        id: item.id,
        formalName: subject.displayName,
        umrn: subject.umrn,
      })),
    ),
    selectedId: selected?.item.id,
    firstInLineId: nextQueue[0]?.item.id,
    onSelect: (entry) => select(entry),
    onRelease: (entry) => select(entry, { release: true }),
    onReturn: (entry) => detailHandlers.onReturn(entry.item),
    onSeen: actionDisabledReason ? undefined : (entry) => detailHandlers.onAcknowledge(entry.item),
  };

  const checks = alertChecks({
    allInbox,
    openMovements,
    referrals,
    movements,
    now,
    coordDesk,
    wardDesk: ownWardIds !== undefined,
    awaitingPull: coordDesk || ownPullUnitIds ? toPull.length : undefined,
  });

  // ---- History: what this session recorded, newest first ----
  const history = useAlertsHistory({
    inboxAcknowledgements,
    inboxOwnership,
    inboxSnoozes,
    eventLog: state.eventLog,
    broadcastAlerts,
    movements,
    umrnLookup,
    units,
    plannedAdmissions,
    admissions,
    now,
  });

  // ---- Broadcast ----
  const handleSelectTemplate = (tmplId: string) => {
    setSelectedTemplateId(tmplId);
    setBroadcastConfirmed(false);
    setBroadcastCriticalReason("");
    const base = broadcastDraftBaseline(tmplId);
    audienceState.resetFor(base.templateId, base.scope);
    if (tmplId === "custom") {
      setBroadcastTitle(base.title);
      setBroadcastMessage(base.message);
      setBroadcastSeverity(base.severity);
      setBroadcastCategory(base.category);
      setBroadcastScope(base.scope);
      setBroadcastDurationMinutes(base.durationMinutes);
      setBroadcastType("directive");
      return;
    }
    const tmpl = WA_BROADCAST_TEMPLATES.find((t) => t.id === tmplId);
    if (tmpl) {
      setBroadcastTitle(tmpl.title);
      setBroadcastMessage(tmpl.defaultMessage);
      setBroadcastSeverity(tmpl.severity);
      setBroadcastCategory(tmpl.category);
      setBroadcastScope(tmpl.targetScope);
      setBroadcastDurationMinutes(tmpl.defaultDurationMinutes);
      setBroadcastType(tmpl.kind ?? "directive");
    }
  };

  const handleDispatchBroadcast = () => {
    if (!broadcastTitle.trim() || !broadcastMessage.trim()) return;
    if (broadcastNeedsTick(broadcastSeverity, audienceState.recipients.length) && !broadcastConfirmed) return;
    const critical = broadcastSeverity === "critical";
    if (critical && !broadcastCriticalReason.trim()) return;
    if (broadcastSave.pending) return;
    if (audienceState.recipients.length === 0) return;
    // Alerts redesign (1 Nov 2026): Everyone, the groups chosen or the units ticked.
    const { targetScope, targetScopeLabel } = audienceState.target;

    setBroadcastSuccessNotice(null);
    actionFeedback.clear();
    setBroadcastRequest({
      type: "DISPATCH_BROADCAST_ALERT",
      title: broadcastTitle.trim(),
      scope: targetScope,
      scopeLabel: targetScopeLabel,
    });
    setBroadcastResult(undefined);
    // The new directive shows at the top of Broadcasts, where it can be stood down (Q181, AL2).
    openLiveBroadcast();
    broadcastSave.submit(
      () =>
        dispatch({
          type: "DISPATCH_BROADCAST_ALERT",
          role: deskRole,
          now: clockNow,
          title: broadcastTitle,
          message: broadcastMessage,
          severity: broadcastSeverity,
          category: broadcastCategory,
          ...audienceState.target,
          durationMinutes: broadcastDurationMinutes,
          dispatchedByName: coordDesk ? "State bed desk" : deskRoleLabel,
          kind: broadcastType === "bed_call" ? "bed_call" : "directive",
          ...(critical ? { criticalReason: broadcastCriticalReason.trim() } : {}),
        }),
      () => {
        setBroadcastResult({ accepted: true });
        setBroadcastModalOpen(false);
      },
    );
  };

  const handleStandDown = (alertId: string) => {
    if (broadcastSave.pending) return;
    const alert = broadcastAlerts?.find((entry) => entry.id === alertId);
    setBroadcastSuccessNotice(null);
    actionFeedback.clear();
    setBroadcastRequest({
      type: "STAND_DOWN_BROADCAST_ALERT",
      title: alert?.title ?? "Directive",
      scope: alert?.targetScope ?? "all",
      scopeLabel: alert?.targetScopeLabel ?? "the selected scope",
    });
    setBroadcastResult(undefined);
    broadcastSave.submit(
      () =>
        dispatch({
          type: "STAND_DOWN_BROADCAST_ALERT",
          role: deskRole,
          now: clockNow,
          alertId,
          stoodDownByRole: deskRole,
        }),
      () => setBroadcastResult({ accepted: true }),
    );
  };

  const openComposer = (trigger: HTMLButtonElement) => {
    broadcastTriggerRef.current = trigger;
    broadcastSave.forget();
    setBroadcastResult(undefined);
    setBroadcastRequest(null);
    actionFeedback.clear();
    setBroadcastSuccessNotice(null);
    setBroadcastConfirmed(false);
    setBroadcastCriticalReason("");
    setBroadcastModalOpen(true);
  };

  const handleNotify = () => {
    setBroadcastRequest(null);
    actionFeedback.clear();
    if (notifyOn) {
      setActNowNotificationPreference(false);
      setBroadcastSuccessNotice("Browser notifications off.");
      return;
    }
    void enableActNowNotifications().then((answer) => {
      setBroadcastSuccessNotice(
        answer === "granted"
          ? "Browser notifications on for act-now alerts while this tab is open."
          : answer === "unsupported"
            ? "This browser cannot show notifications."
            : "Notifications are blocked for this site in the browser.",
      );
    });
  };

  const handleCopy = () => {
    setBroadcastRequest(null);
    actionFeedback.clear();
    const text = handoverText(
      [
        ["Act now", actEntries],
        ["Waiting", waitEntries],
        ["Accepted, bed not pulled", acceptedEntries.filter((entry) => !entry.item.noBedReady)],
        [ACCEPTED_NO_BED_TITLE, acceptedEntries.filter((entry) => entry.item.noBedReady)],
        ["Snoozed", snoozedEntries],
      ],
      activeBroadcast,
      now,
      state.dayZero,
    );
    copyTextToClipboard(text).then(
      () => setBroadcastSuccessNotice(`Copied ${allEntries.length} alerts for handover.`),
      () => setBroadcastSuccessNotice("Copy was blocked by the browser."),
    );
  };

  const clearHighlights = () => {
    setOwnerHighlight(null);
    setWatchHighlight(null);
  };

  const pastBroadcasts = (broadcastAlerts ?? []).filter(
    (alert) => alert.id !== activeBroadcast?.id && !livePullNows.includes(alert),
  );
  const rowFor = (entry: QueueEntry) =>
    isPhone ? (
      <AlertPhoneRow key={entry.item.id} entry={entry} now={now} handlers={queueHandlers} />
    ) : (
      <AlertRow key={entry.item.id} entry={entry} now={now} maxAge={maxAge} handlers={queueHandlers} />
    );
  // Closing-the-loop (package E): alerts naming one record show as one grouped item. Recorded order,
  // no re-sorting; every alert keeps its own row inside the item. See `alert-linked-groups.ts`.
  // Alerts redesign (point 17): runs of one recorded kind also show as one group row.
  const linkedItems = (
    items: LinkedQueueItem<QueueEntry>[],
    listClassName: string,
    sectionLabels: readonly string[],
    renderEntry: (entry: QueueEntry) => ReactNode,
  ) =>
    groupSameKind(items)
      // DA-023: a chosen check shows its alerts, so a folded group holding one lists each row.
      .flatMap((queued) =>
        watchHighlight !== null && queued.kind === "kind" && queued.entries.some((entry) => entry.highlighted)
          ? queued.entries.map((entry) => ({ kind: "single" as const, entry }))
          : [queued],
      )
      .map((queued) =>
        queued.kind === "single" ? (
          renderEntry(queued.entry)
        ) : queued.kind === "kind" ? (
          <KindGroup
            key={queued.key}
            group={queued}
            now={now}
            listClassName={listClassName}
            renderEntry={renderEntry}
          />
        ) : (
          <LinkedAlertItem
            key={queued.key}
            item={queued}
            sectionLabels={sectionLabels}
            listClassName={listClassName}
            renderEntry={renderEntry}
            onOpen={queueHandlers.onSelect}
          />
        ),
      );
  const linkedNote = (count: number) =>
    count > 0 ? (
      <p className={styles.groupEmpty}>
        {count === 1 ? "1 alert here is" : `${count} alerts here are`} shown earlier, with its record.
      </p>
    ) : null;
  const rows = (items: LinkedQueueItem<QueueEntry>[], sectionLabels: readonly string[]) => {
    const listClassName = isPhone ? styles.phoneRows : homeStyles.hrows;
    return <ul className={listClassName}>{linkedItems(items, listClassName, sectionLabels, rowFor)}</ul>;
  };
  const groupSection = (
    key: string,
    label: string,
    list: QueueEntry[],
    head: ReactNode,
    empty?: string,
    linked?: { items: LinkedQueueItem<QueueEntry>[]; shownEarlier: number; sectionLabels: readonly string[] },
  ) => (
    <section
      key={key}
      className={styles.group}
      aria-label={label}
      data-testid={key === "snoozed" ? "ward-alerts-snoozed" : undefined}
    >
      {head}
      {list.length === 0 ? (
        <p className={styles.groupEmpty}>{empty}</p>
      ) : linked ? (
        <>
          {linked.items.length > 0 ? rows(linked.items, linked.sectionLabels) : null}
          {linkedNote(linked.shownEarlier)}
        </>
      ) : (
        rows(
          list.map((entry) => ({ kind: "single", entry })),
          [label],
        )
      )}
    </section>
  );
  const nothingNeedsYou = (
    <div className={styles.nothingEmpty} data-testid="ward-alerts-nothing">
      <StatusGlyph tone="success" size={16} />
      {/* U19 (30 Nov 2026, option 1 for Josh): on a ward desk the useful line leads, with its link. */}
      <strong>
        {wardName !== undefined ? (
          <>Your ward&apos;s own alerts stay on {ownWardHref ? <Link href={ownWardHref}>My ward</Link> : "My ward"}</>
        ) : (
          "Nothing needs you"
        )}
      </strong>
      <span>
        {wardName !== undefined ? (
          <>Nothing late or blocked in the network queue for {deskPlace}.</>
        ) : (
          <>Nothing is late or blocked for {deskPlace}. You&apos;ll be told when that changes.</>
        )}
      </span>
    </div>
  );
  const urgencyLabels = ["Act now", "Waiting", "Targets running"] as const;
  const snoozedAct = snoozedEntries.filter((entry) => entry.group === "act");
  const filtered = lens.filter !== "all";
  const actListed = [...lens.pick(actEntries)].sort(nextRule).concat(lens.pick(snoozedAct));
  const [waitShown, runningShown, snoozedShown] = [waitEntries, runningEntries, snoozedEntries].map(lens.pick);
  // Q16: accepted is its own neutral list. Beds to pull are the coordinator's, so only its Yours has them.
  const acceptedShown = lens.shows("accepted") ? lens.pick(acceptedEntries) : [];
  const pullListed = lens.shows("accepted") && (lens.filter !== "yours" || coordDesk) ? toPull : [];
  // A bed just pulled keeps its row but is not counted: the pull is done (ruling item 3).
  const keptShown = lens.shows("accepted") ? pull.kept.length : 0;
  const acceptedTotal = acceptedShown.length + pullListed.length + keptShown;
  const actHead = lens.filter === "yours" ? yours.actNow : actCount;
  const waitHead = lens.filter === "yours" ? yours.waiting : waitCount;
  const showsGroup = (key: string, count: number) => lens.shows(key) && (!filtered || count > 0);
  const filteredNothing =
    filtered &&
    actListed.length + acceptedTotal + waitShown.length + runningShown.length + snoozedShown.length === 0 &&
    (!lens.shows("forecast") || forecastCount === 0) &&
    (!lens.shows("reminders") || dueReminders === 0) &&
    (!lens.shows("notices") || unreadNotices.length === 0);
  const urgencyLinked = groupLinkedAlerts([actListed, waitShown, runningShown]);
  const urgencyLink = (section: number) => ({
    items: urgencyLinked.sections[section] ?? [],
    shownEarlier: urgencyLinked.shownEarlier[section] ?? 0,
    sectionLabels: urgencyLabels,
  });
  // Q179 no: two groups; one line only when both are empty and none of your reminders is due.
  const nothingNow =
    !filtered && actEntries.length + snoozedAct.length + acceptedTotal + waitEntries.length + dueReminders === 0;
  const urgencyView = quietWard ? (
    dueReminders === 0 && nothingNeedsYou
  ) : (
    <>
      {nothingNow
        ? nothingNeedsYou
        : showsGroup("act", actListed.length)
          ? groupSection(
              "act",
              "Act now",
              actListed,
              // DA-038: at zero the red mark and the order hint go.
              <GroupHead
                tone={actHead > 0 ? "danger" : "neutral"}
                label="Act now"
                count={actHead}
                order={actListed.length > 0 ? ACT_NOW_ORDER_LINE : undefined}
              />,
              NOTHING_TO_ACT_ON,
              urgencyLink(0),
            )
          : null}
      {forecastDesk && lens.shows("forecast") ? (
        <ForecastAlertsGroup
          now={now}
          className={styles.group}
          readOnly={access.role === "bed_manager"}
          head={(count) => <GroupHead tone="warning" label="Expected from recorded dates" count={count} />}
        />
      ) : null}
      {nothingNow || !showsGroup("wait", waitShown.length)
        ? null
        : groupSection(
            "wait",
            "Waiting",
            waitShown,
            <GroupHead tone="warning" label="Waiting" count={waitHead} order={waitingAside(waitShown)} />,
            "Nothing is waiting on a transport leg or a planned arrival.",
            urgencyLink(1),
          )}
      <AlertsAcceptedSection
        className={styles.group}
        toPull={pullListed}
        entries={acceptedShown}
        now={now}
        phone={isPhone}
        pull={keptShown > 0 ? pull : { ...pull, kept: [] }}
        renderEntry={rowFor}
      />
      {runningShown.length > 0 && lens.shows("running")
        ? groupSection(
            "running",
            "Targets running",
            runningShown,
            <GroupHead
              tone="neutral"
              label="Targets running"
              count={runningShown.length}
              aside="listed, not counted"
            />,
            undefined,
            urgencyLink(2),
          )
        : null}
      {snoozedShown.length > 0 && lens.shows("snoozed")
        ? groupSection(
            "snoozed",
            "Snoozed",
            snoozedShown,
            <GroupHead
              icon={<AlarmClock size={14} aria-hidden="true" />}
              label="Snoozed"
              count={snoozedShown.length}
              aside="back when due"
            />,
          )
        : null}
    </>
  );
  const ownerLists = owners.flatMap((owner) => {
    // Safety rule 3: act now first inside each owner, then the rest in their recorded order.
    const list = lens
      .pick(allEntries.filter((entry) => entry.owner === owner))
      .sort((a, b) => (a.group === "act" ? 0 : 1) - (b.group === "act" ? 0 : 1));
    const isYou = ownerShort(owner, coordDesk) === "You";
    const pulls = isYou ? pullListed.length : 0;
    return filtered && list.length + pulls === 0 ? [] : [{ owner, list, isYou, pulls }];
  });
  const ownerView = ownerLists.map(({ owner, list, isYou, pulls }, index) => {
    // A snoozed act-now alert stays listed but is not counted as act now (review on #1238).
    const ownerAct = list.filter((e) => e.group === "act" && !e.snooze).length;
    const section = groupSection(
      `owner-${owner}`,
      owner,
      list,
      <GroupHead
        tone={ownerAct > 0 ? "danger" : undefined}
        icon={ownerAct > 0 ? undefined : <span aria-hidden="true" />}
        label={isYou ? `You, ${owner}` : owner}
        count={list.length + pulls}
        aside={ownerAct > 0 ? `${ownerAct} act now` : undefined}
        order={index === 0 ? OWNER_ORDER_LINE : undefined}
      />,
      undefined,
      { items: groupLinkedAlerts([list]).sections[0] ?? [], shownEarlier: 0, sectionLabels: [owner] },
    );
    if (!isYou) return section;
    return (
      <Fragment key={`owner-${owner}`}>
        {section}
        <AlertsAcceptedSection
          className={styles.group}
          toPull={pullListed}
          entries={[]}
          now={now}
          phone={isPhone}
          pull={pull}
          renderEntry={rowFor}
        />
      </Fragment>
    );
  });
  // Forecast, reminders and notices are not in Lanes or Owner, so their filters show the Urgency list.
  const view: ArrangeBy = isPhone || lens.filter === "notices" ? "urgency" : arrangeBy;

  const liveBroadcasts = (
    <AlertsLiveBroadcasts
      livePullNows={livePullNows}
      handleStandDown={handleStandDown}
      activeBroadcast={activeBroadcast}
      broadcastAcks={broadcastAcks}
      units={units}
      now={now}
      track={track}
      raise={raise}
      deskRole={deskRole}
      onCopyAnswers={(text) =>
        copyTextToClipboard(text).then(
          () => setBroadcastSuccessNotice("Copied the answers."),
          () => setBroadcastSuccessNotice("Copy was blocked by the browser."),
        )
      }
    />
  );
  const noticesGroup = (
    <AlertsNoticesGroup
      notices={unreadNotices}
      now={now}
      umrnLookup={umrnLookup}
      showReminders={lens.shows("reminders")}
      showNotices={lens.shows("notices")}
      weeklyReport={weeklyReportDue}
    />
  );
  // AL2 (Josh, 3 Nov 2026): Open counts what the headline counts; Cleared has no count; Broadcasts
  // counts what is live, and shows only on a desk that has a broadcast or can send one.
  const liveCount = livePullNows.length + (activeBroadcast ? 1 : 0);
  const showBroadcasts = !broadcastDisabledReason || (broadcastAlerts ?? []).length > 0;
  const tabs = [
    { id: "now" as const, label: "Open", count: outstanding },
    { id: "earlier" as const, label: "Cleared", count: 0 },
    ...(showBroadcasts ? [{ id: "broadcasts" as const, label: "Broadcasts", count: liveCount }] : []),
  ];
  const shownTab: AlertsTab = tab === "broadcasts" && !showBroadcasts ? "now" : tab;

  // Josh review (4 Nov 2026): the panel opens on the patient header; the row stays marked in the list.
  const selectedPanel = selected ? (
    <>
      <AlertDetail
        key={selected.item.id}
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        resolveReturnFocusTarget={resolveAlertReturnFocus}
        item={selected.item}
        movement={selected.movement}
        subject={selected.subject}
        units={units}
        now={now}
        mine={selected.mine}
        acknowledgements={currentAcknowledgements(inboxAcknowledgements[selected.item.id], selected.item.since)}
        ownership={inboxOwnership[selected.item.id]}
        snoozeEntries={inboxSnoozes[selected.item.id]}
        snoozedUntil={selected.snooze}
        configuration={configuration}
        handlers={detailHandlers}
        actionDisabledReason={actionDisabledReason}
        // Audit four #31: the kit pager steps through the open alerts in the queue's own order.
        pager={(() => {
          const list = [...countedActive].sort(nextRule);
          return {
            index: list.findIndex((entry) => entry.item.id === selected.item.id),
            total: list.length,
            noun: "alert",
            onStep: (delta: -1 | 1) => {
              const at = list.findIndex((entry) => entry.item.id === selected.item.id);
              const next = list[(at + delta + list.length) % list.length];
              if (next) setChosenId(next.item.id);
            },
          };
        })()}
      />
    </>
  ) : null;

  const today = todayMarks(allEntries, history, broadcastAlerts ?? [], now);
  const pickToday = (id: string) => {
    const entry = allEntries.find((candidate) => candidate.item.id === id);
    if (entry) select(entry);
  };
  const todayChart = (
    <TodayChart
      now={now}
      selectedId={selected?.item.id}
      onPick={pickToday}
      raised={today.raised}
      acted={today.acted}
      broadcasts={today.broadcasts}
    />
  );

  const onWatch = (kind: AlertKind | undefined) => {
    setTab("now");
    lens.setFilter("all");
    setPhoneChecks(false);
    setWatchHighlight((current) => (current === kind ? null : (kind ?? null)));
    // DA-023: the list closes and the page shows those alerts.
    window.setTimeout(
      () => document.querySelector('[data-alert-id][data-highlighted="true"]')?.scrollIntoView?.({ block: "center" }),
      100,
    );
  };
  // A quiet ward's checks sit under "Checked for <ward>" or in the Checking sheet, already titled.
  const phoneOwner = (
    <PhoneOwnerMenu
      owners={namedOwners}
      coordDesk={coordDesk}
      value={ownerHighlight}
      onChange={setOwnerHighlight}
      entries={allEntries}
    />
  );
  const checkingList = (
    <CheckingList
      checks={checks}
      watchHighlight={watchHighlight}
      onWatch={onWatch}
      showLabel={!quietWard}
      nonZeroOnly={quietWard}
    />
  );
  // Desktop: the Today track above the top's Today band (page tops, 9 Nov 2026). A quiet ward's side
  // panel lists the checks instead.
  const todayBand =
    isPhone || quietWard ? undefined : (
      <TodayBand
        now={now}
        selectedId={selected?.item.id}
        onPick={pickToday}
        {...today}
        noTimeCount={countedActive.filter((entry) => entry.raised === undefined).length}
      />
    );

  return (
    <div className={styles.screen} data-testid="ward-alerts-page" data-ward-design="v8">
      {pull.sheet}
      <main id="main-content" ref={alertsMainRef} tabIndex={-1} className={styles.main}>
        {/* 16 Nov walk: on paper the print time also heads the list, so a reader sees its age first. */}
        <p className={styles.printStamp} data-testid="ward-alerts-print-stamp">
          <WardPrintAttribution />
        </p>
        <AlertsHero
          isPhone={isPhone}
          wardName={wardName}
          oldestRaised={oldestRaised}
          now={now}
          live={live}
          actCount={actCount}
          waitCount={waitCount}
          acceptedCount={accepted}
          filters={topFilters(lens, () => setTab("now"))}
          handleNext={handleNext}
          openComposer={openComposer}
          broadcastDisabledReason={broadcastDisabledReason}
          activeBroadcast={activeBroadcast}
          onOpenBroadcast={openLiveBroadcast}
          broadcastAcks={broadcastAcks}
          nextQueue={nextQueue}
          today={{ ...raisedCounts(allEntries, now), acted: today.acted.length }}
          checks={quietWard ? undefined : checks}
          onChecking={() => setPhoneChecks(true)}
          onToday={() => setPhoneToday(true)}
          todayBand={todayBand}
        />
        <AlertsPhoneOffLine />
        <AlertsDesksNoPhone enabled={coordDesk} />
        <AlertsViewTabs
          isPhone={isPhone}
          tabs={tabs}
          value={shownTab}
          onChange={setTab}
          lens={quietWard ? undefined : lens}
          end={
            <span className={parts.tabsEnd}>
              <AlertsToolsMenu
                canCopy={access.role !== "officer"}
                onCopy={handleCopy}
                notifyOn={notifyOn}
                onNotify={handleNotify}
                onBroadcast={isPhone && deskBroadcasts(access.role, broadcastDisabledReason) ? openComposer : undefined}
                arrange={
                  !isPhone && shownTab === "now" && wardName === undefined && namedOwners.length > 0
                    ? arrangeMenuItems(arrangeBy, setArrangeBy)
                    : undefined
                }
              />
            </span>
          }
        />

        {/* Feedback after a broadcast or an act on a row */}
        {broadcastFeedback && (!broadcastRefused || !isBroadcastModalOpen) ? (
          <FeedbackLine
            refused={Boolean(feedbackRefused)}
            text={broadcastFeedback}
            onDismiss={() => {
              if (broadcastAccepted) setBroadcastModalOpen(false);
              setBroadcastRequest(null);
              actionFeedback.clear();
              setBroadcastSuccessNotice(null);
            }}
          />
        ) : null}

        <div className={styles.grid}>
          <div className={styles.column}>
            <Card as="section" className={styles.queueCard} aria-label="Alerts">
              {shownTab === "now" ? (
                <TabPanel idPrefix="alerts" id="now">
                  {/* #48: a phone keeps all its filters here (All, Act now, Waiting, Notices, Yours). */}
                  {quietWard || !isPhone ? null : (
                    <OpenFilters lens={lens} end={wardName === undefined ? phoneOwner : undefined} />
                  )}
                  {/* Nurse in charge: one ward needs no arrange-by or owner lens (Josh, 31 Oct 2026, answer 17). */}
                  {wardName !== undefined || !anyHighlight ? null : (
                    <HighlightNote count={highlightedCount} of={allEntries.length} onClear={clearHighlights} />
                  )}
                  {isPhone ? (
                    <>
                      <div className={styles.phoneList}>
                        {filteredNothing ? <FilteredEmpty lens={lens} /> : urgencyView}
                      </div>
                      {filteredNothing ? null : noticesGroup}
                    </>
                  ) : (
                    <>
                      {filteredNothing ? <FilteredEmpty lens={lens} /> : view === "owner" ? ownerView : urgencyView}
                      {filteredNothing ? null : noticesGroup}
                    </>
                  )}
                </TabPanel>
              ) : null}

              {shownTab === "earlier" ? (
                <AlertsClearedPanel history={history} readNotices={readNotices} now={now} umrnLookup={umrnLookup} />
              ) : null}
              {shownTab === "broadcasts" ? (
                <AlertsBroadcastsPanel
                  live={liveBroadcasts}
                  anyLive={liveCount > 0}
                  pastBroadcasts={pastBroadcasts}
                  units={units}
                  movements={movements}
                  now={now}
                />
              ) : null}
            </Card>

            {/* A quiet ward's checks, once its side panel is gone; tablet portrait and phone keep the
                Checking card below. */}
            {quietWard && !slideOver ? (
              <Card as="div">
                <AlertsSidePanelEmpty wardName={wardName} quiet checks={checkingList} />
              </Card>
            ) : null}

            {isPhone ? (
              <>
                {quietWard ? null : (
                  <TodayPhoneCard
                    {...raisedCounts(allEntries, now)}
                    acted={history.filter((entry) => entry.action).length}
                    broadcast={(broadcastAlerts ?? []).length}
                    onOpen={() => setPhoneToday(true)}
                  />
                )}
                <ChecksCard checks={checks} onOpen={() => setPhoneChecks(true)} />
              </>
            ) : (
              <ChecksCard checks={checks} className={styles.checkingCardPortrait} onOpen={() => setPhoneChecks(true)} />
            )}
            <PhoneSheet open={phoneChecks} onClose={() => setPhoneChecks(false)} title="Checking" height="tall">
              <div className={styles.phoneChecks}>{checkingList}</div>
            </PhoneSheet>
            <PhoneSheet open={phoneToday} onClose={() => setPhoneToday(false)} title="Today">
              <div className={styles.phoneChecks}>{todayChart}</div>
            </PhoneSheet>
          </div>
        </div>

        {selectedPanel}
        <AlertReleaseSheet entry={releaseEntry} onClose={() => setReleaseForId(undefined)} />

        {/* Broadcast composer sheet */}
        {isBroadcastModalOpen && (
          <BroadcastComposer
            modalRef={modalRef}
            modalCloseRef={modalCloseRef}
            onClose={handleCloseBroadcastModal}
            refusedFeedback={broadcastRefused ? broadcastFeedback : null}
            kind={broadcastType}
            onSelectKind={(kind) => handleSelectTemplate(QUICK_STARTS[kind][0])}
            templateId={selectedTemplateId}
            onSelectTemplate={handleSelectTemplate}
            audience={broadcastAudience}
            setAudience={setBroadcastAudience}
            groups={audienceState.groups}
            wardsWithBedNow={audienceState.wardsWithBedNow}
            severity={broadcastSeverity}
            setSeverity={setBroadcastSeverity}
            durationMinutes={broadcastDurationMinutes}
            setDurationMinutes={setBroadcastDurationMinutes}
            title={broadcastTitle}
            setTitle={setBroadcastTitle}
            message={broadcastMessage}
            setMessage={setBroadcastMessage}
            confirmed={broadcastConfirmed}
            setConfirmed={setBroadcastConfirmed}
            criticalReason={broadcastCriticalReason}
            setCriticalReason={setBroadcastCriticalReason}
            sending={broadcastSave.pending}
            liveBedCall={liveBedCallFor(activeBroadcast, audienceState.recipients, now)}
            onExtendLive={(alertId) => {
              const title = broadcastAlerts?.find((alert) => alert.id === alertId)?.title ?? "Live bed call";
              track(
                {
                  type: "EXTEND_BROADCAST_ALERT",
                  ok: `Extended "${title}".`,
                  refused: `Extension of "${title}" was not accepted.`,
                },
                () => raise("EXTEND_BROADCAST_ALERT", { alertId }),
              );
              handleCloseBroadcastModal();
              openLiveBroadcast();
            }}
            senderName={coordDesk ? "Bed coordinator" : deskRoleLabel}
            now={now}
            onSend={handleDispatchBroadcast}
          />
        )}
        {/* Audit four #90: inside the page margins, the standard card footer, as on every other page. */}
        <WardPrototypeFooter testId="ward-alerts-governance" />
      </main>
    </div>
  );
}
