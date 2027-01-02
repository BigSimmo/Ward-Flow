"use client";

/**
 * **ROLE ACCESS IN THE APP — role access plan PR 1 (Josh's go, 15 Oct 2026).**
 *
 * `WardAccessScope` sits under `WardFlowProvider` in the layout and re-provides the app context
 * scoped to the desk's access, so every screen AND every piece of shell chrome (rail, header,
 * Tasks, Activity, New referral) reads only what the role may see. `WardAccessGate` wraps the page
 * area and shows "This page belongs to another desk" for a closed screen. Both do nothing while the
 * `role-access` flag is off.
 *
 * The table is `ward-role-access.ts`, the scoping is `ward-access-scope.ts`, and the desk is
 * `ward-access-store.ts`. This file only connects them to React.
 */
import { RecordReasonGate } from "./ward-record-reason";
import type { OnBehalfReasonId } from "../ward-on-behalf-reason";
import { useWardAccessEnabled, useWardShellPublic } from "./ward-shell-public-context";
import { ExecutiveStatisticsUnavailable } from "../statistics/statistics-small-numbers";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { flushSync } from "react-dom";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

import { Button, buttonClass, useModalFocus } from "@/components/wf";
import { IdleLockScreen, IdleWarningSheet } from "@/components/ward-management/front-door/lock-cards-lazy";
import { communityTeamSlug } from "@/components/ward-management/community/community-derivations";
import { CLINICAL_VALUES } from "@/components/ward-management/ward-clinical-values";
import { WARD_BED_MEETING_TV_HREF, WARD_NAV, WARD_VIEWS } from "@/components/ward-management/ward-nav";
import {
  bookingDesk,
  plannedAdmissionsForDesk,
  supportNotificationsForDesk,
  withStayReferralsInView,
} from "@/components/ward-management/ward-access-desk-records";
import {
  coordinatorRecordScope,
  countsOnlyBedRelease,
  countsOnlyLeaveBed,
  datesOnlyRecordIds,
  scopeBroadcastAlerts,
  scopeWorkspace,
  smallNumberParts,
  smallNumberText,
  triagesForDesk,
  withBookedPatients,
} from "@/components/ward-management/ward-access-scope";
import type { HomeTeamHeadsUp } from "@/components/ward-management/community/home-team-heads-up";
import type { AuditReview } from "@/components/ward-management/ward-audit";
import { isBreakGlassReviewId } from "@/components/ward-management/ward-break-glass-review-id";
import type { RecordRead, WardRecordActor } from "@/components/ward-management/ward-discharge-records";
import { wardPlaceLookup } from "@/components/ward-management/ward-access-places";
import { teamIsOwn } from "@/components/ward-management/ward-permit-place-rules";
import {
  formatClock24,
  formatClock24WithDay,
  formatInstant,
  perthDateText,
  calendarDateOf,
  type Instant,
} from "@/components/ward-management/ward-clock";
import { INBOX_CATEGORIES } from "@/components/ward-management/ward-inbox-reducer";
import {
  WardFlowOverride,
  useOptionalWardFlowSelect,
  useWardFlow,
  useWardFlowSelect,
  type WardFlowContextValue,
} from "@/components/ward-management/ward-flow-provider";
import type { Rejection } from "@/components/ward-management/ward-model";
import {
  markRecordsWithheld,
  resolveSubjectPatient,
  withheldRecordIds,
} from "@/components/ward-management/ward-patient-resolver";
import { WardGround } from "@/components/ward-management/ward-shell";
import {
  ACCESS_ROLE_LABELS,
  BREAK_GLASS_REASONS,
  accessIsWholeNetwork,
  canBreakGlass,
  edInScope,
  homeHrefFor,
  ownStatisticsHrefFor,
  screenDecision,
  screenForPath,
  statisticsHeldToOwnPlace,
  unitInScope,
  type BreakGlassReasonId,
  type WardAccess,
} from "@/components/ward-management/ward-role-access";
import { useWardFeatureFlag } from "./ward-feature-flag-store";
import { usePersonaDeskHref, useShellPersonaRole } from "@/components/ward-management/settings/persona-sync";
import {
  breakGlass,
  endAccessPreview,
  endDueCovers,
  lockWardDesk,
  markDeskSwitch,
  markSignInLanding,
  sameDesk,
  useEffectiveWardAccess,
  useWardAccessSnapshot,
} from "./ward-access-store";

import { UnscopedWardFlowContext, useUnscopedWardFlow } from "./ward-access-context";
import { announceToWardShell } from "./ward-live-region";
import { LOCK_NOW_EVENT } from "./ward-menu-events";
import { forgetStepUp, useStepUp } from "./ward-step-up";
import { accessPlaceLabel } from "./ward-access-labels";
import { ACCESS_ADMIN_PERSONA, DEMO_DESK_ROLE, DESK_PERSONAS } from "./ward-desk-personas";
import { LocalSettingsNote } from "./local-settings-note-on-change";
import { SharedAccessContext } from "./ward-shared-access-context";
import { SharedSessionContext } from "./ward-shared-session-context";
import styles from "./ward-access.module.css";
import { DowntimePackBoundary } from "../reports/downtime-pack-context";
import {
  WardLocalPartialViewProvider,
  WardPartialViewProvider,
  useWardPartialDisplayHost,
  useWardPartialView,
} from "../ward-partial-view";
import { screenReturnPending } from "../ward-screen-return-pending";
import { allEmergencyDepartments } from "../ward-sites";
import { returnEarlyNoticesFor } from "../out-of-area/return-early";
import { retainSharedSenderReadCollection } from "../ward-sender-read-collection";
import { useTrainingMode } from "@/components/ward-management/demo-reset/ward-training-mode";

export { useUnscopedWardFlow } from "./ward-access-context";

/** Record operations declare the current desk, never borrow a coordinator identity. */
export function useWardRecordActors(): readonly WardRecordActor[] {
  const access = useEffectiveWardAccess();
  return useMemo(() => {
    if (access.role === "coordinator") return [{ role: "coordinator" }];
    if (access.role === "ward" && access.scope.kind === "ward")
      return [...new Set(access.scope.unitIds)].map((actingUnitId) => ({ role: "ward" as const, actingUnitId }));
    if (access.role === "community" && access.scope.kind === "team")
      return [{ role: "community", actingTeamId: communityTeamSlug(access.scope.teamName) }];
    if (access.role === "ed" || access.role === "officer") return [{ role: access.role }];
    // D-80: the site bed manager reads in its own name; the scope above keeps it to its site.
    if (access.role === "bed_manager" && access.scope.kind === "site") return [{ role: "bed_manager" }];
    return [{ role: "demo" }];
  }, [access]);
}

/** Shared empty set, so an unscoped desk's value keeps its identity from render to render. */
const NO_IDS: ReadonlySet<string> = new Set();

/** Break glass ids visible only through a grant, so a screen can say the record is read only. */
const BreakGlassContext = createContext<ReadonlySet<string>>(NO_IDS);

function useBreakGlassPatientIds(): ReadonlySet<string> {
  return useContext(BreakGlassContext);
}

/** Stays this desk sees with ward and dates only (a community team's catchment client), and their people. */
const DatesOnlyStayContext = createContext<ReadonlySet<string>>(NO_IDS);

/**
 * Whether this desk sees a stay with ward and dates only, so its observation level and other
 * clinical fields are withheld rather than recorded (H-0096, H-0700). Given a patient id, whether the
 * person is known only through such a stay (`datesOnlyRecordIds`).
 */
export function useIsDatesOnlyStay(): (id: string | undefined) => boolean {
  const ids = useContext(DatesOnlyStayContext);
  return useCallback((id) => id !== undefined && ids.has(id), [ids]);
}

/** D-154: a community desk's own patients in ED now, or `undefined` on any other desk. */
const CommunityEdArrivalsContext = createContext<readonly HomeTeamHeadsUp[] | undefined>(undefined);

/**
 * The community team desk's patients with an open episode who are in an ED now (UMRN, ED name and
 * time only, D-154), or `undefined` when this desk is not a community team's.
 */
export function useCommunityEdArrivals(): readonly HomeTeamHeadsUp[] | undefined {
  return useContext(CommunityEdArrivalsContext);
}

/** D-285: an officer desk's count of pulled beds with no transport booked yet, or `undefined` elsewhere. */
const OfficerAwaitingBookingContext = createContext<number | undefined>(undefined);

/**
 * How many pulled beds in the officer's service have no transport booked yet (a count only; the
 * sending place books them), or `undefined` when this desk is not a transport officer's.
 */
export function useOfficerAwaitingBooking(): number | undefined {
  return useContext(OfficerAwaitingBookingContext);
}

/**
 * Whether a movement or stay belongs to a person this desk sees only through break glass. The
 * patient link is read here, inside the archived D-14 allowlist, so callers never touch it themselves.
 */
export function useIsBreakGlassRecord(): (record: { patientId?: string | null } | undefined) => boolean {
  const glass = useBreakGlassPatientIds();
  return useCallback((record) => Boolean(record?.patientId && glass.has(record.patientId)), [glass]);
}

/**
 * Whether a ward or ED desk id is in this desk's place, or `undefined` when every desk is. A scoped
 * desk holds only its own acknowledgements, so its counts are against its own desks (review on PR #330).
 */
export function useDeskInScope(): ((deskId: string) => boolean) | undefined {
  const on = useWardAccessEnabled();
  const access = useEffectiveWardAccess();
  // Only the place lookup: the shell value also carries the clock, which this answer does not need.
  const places = useWardShellPublic()?.places;
  return useMemo(() => {
    if (!on || accessIsWholeNetwork(access)) return undefined;
    return (deskId: string) =>
      places !== undefined && (unitInScope(access.scope, deskId, places) || edInScope(access.scope, deskId, places));
  }, [on, access, places]);
}

function sameItems(a: readonly unknown[], b: readonly unknown[]): boolean {
  return a.length === b.length && a.every((item, index) => item === b[index]);
}

/**
 * The scoped value rebuilds its lists on every change, the clock tick included. Screens read the app
 * state field by field, so a list keeps its previous identity while it holds the same items, and a
 * reader of that field does not re-render for an unrelated change (review on PR #322).
 */
function isSteadyContextKey(value: WardFlowContextValue, key: string): key is keyof WardFlowContextValue {
  return key in value;
}

function copySteadyKey<K extends keyof WardFlowContextValue>(
  target: WardFlowContextValue,
  source: WardFlowContextValue,
  key: K,
): void {
  target[key] = source[key];
}

function useSteadyLists(next: WardFlowContextValue): WardFlowContextValue {
  const [steady, setSteady] = useState(next);
  let changed = false;
  const merged: WardFlowContextValue = { ...next };
  for (const key of Object.keys(merged)) {
    if (!isSteadyContextKey(merged, key)) continue;
    const was = steady[key];
    const now = merged[key];
    if (was !== now && Array.isArray(was) && Array.isArray(now) && sameItems(was, now)) {
      copySteadyKey(merged, steady, key);
    }
    if (merged[key] !== was) changed = true;
  }
  if (Object.keys(steady).length !== Object.keys(merged).length) changed = true;
  const result = changed ? merged : steady;
  if (result !== steady) setSteady(result);
  return result;
}

export type StatisticsCounts = {
  /** A counts-only desk (executive, or a ward, ED or community desk on its own page): no list of people is shown. */
  countsOnly: boolean;
  /** One count of people. Under the line it reads "fewer than 5". */
  small: (count: number) => number | string;
  /** The parts of a breakdown whose total is shown, hidden together (`smallNumberParts`). */
  parts: (counts: readonly number[]) => (number | string)[];
};

/**
 * Executive figures (role access plan, Josh's yes 15 Oct 2026): a count of people under the small
 * number line reads "fewer than 5" on every Statistics figure, table and chart, so a small group
 * cannot be picked out, and lists of people are not shown (plan, medium finding 6). Beds and their
 * states (in use, pulled, ready) stay exact, because the bed count and occupancy beside them would
 * give a hidden one away (review on PR #345). Every other desk sees exact counts and the lists.
 */
export function useStatisticsCounts(): StatisticsCounts {
  const on = useWardAccessEnabled();
  const access = useEffectiveWardAccess();
  const hide = on && access.role === "executive";
  // D-80: a ward, ED or community desk holds a `counts` grant on its own place's page, which is
  // numbers without names. Only the executive also gets the small-number rule.
  const countsOnly = hide || (on && statisticsHeldToOwnPlace(access));
  return useMemo(
    () => ({
      countsOnly,
      // A worded count is a string and an exact one stays a number, so a caller can tell them apart.
      small: (count: number) => {
        if (!hide) return count;
        const text = smallNumberText(count);
        return text === String(count) ? count : text;
      },
      parts: (counts: readonly number[]) => (hide ? smallNumberParts(counts) : [...counts]),
    }),
    [hide, countsOnly],
  );
}

/** The single count form of `useStatisticsCounts`, for the headline figures. */
export function useSmallNumber(): (count: number) => number | string {
  return useStatisticsCounts().small;
}

/**
 * Re-provides the app context, scoped. A statewide coordinator gets the original value back, so the
 * flag costs nothing on the coordinator's own view.
 */
export function WardAccessScope({ children }: { children: ReactNode }) {
  const context = useWardFlow();
  const access = useEffectiveWardAccess();
  const { records, previewOf } = useWardAccessSnapshot();
  const previewing = previewOf !== null;
  const now = context.now;
  // Cover ends by itself at its time, on the demo clock (feature 2).
  useEffect(() => endDueCovers(now), [now]);
  const activeGrants = useMemo(
    () => records.filter((record) => record.role === access.role && record.until > now),
    [records, access.role, now],
  );
  const displayHost = useWardPartialDisplayHost();
  const sharedPartialView = useWardPartialView();
  const readSource = displayHost.readSource;
  const actualAccess = readSource?.access ?? null;
  const sharedCollectionReady =
    displayHost.shared &&
    !previewing &&
    context.shared?.enabled === true &&
    readSource !== null &&
    actualAccess !== null &&
    sameDesk(actualAccess, access);
  const localDisplay = context.shared?.enabled === false && !displayHost.shared;
  const coordinatorPreview =
    context.shared?.enabled === true &&
    displayHost.shared &&
    displayHost.previewAllowed &&
    previewOf?.role === "coordinator";
  const deriveDisplay =
    (localDisplay || coordinatorPreview) && (access.role === "ward" || access.role === "bed_manager");
  // Load code only. No projected row is held in an effect, and children remain mounted while
  // the code loads. Until then the display is unavailable, never an invented empty response.
  const [projectPartialView, setProjectPartialView] = useState<
    typeof import("../ward-partial-view-projector").projectWardPartialView | null
  >(null);
  useEffect(() => {
    if (!deriveDisplay || projectPartialView) return;
    let current = true;
    void import("../ward-partial-view-projector")
      .then((module) => {
        if (current) setProjectPartialView(() => module.projectWardPartialView);
      })
      .catch(() => {
        /* Display remains unavailable; no shared-data fallback. */
      });
    return () => {
      current = false;
    };
  }, [deriveDisplay, projectPartialView]);
  const partialDisplay = useMemo(() => {
    if (!deriveDisplay || !projectPartialView) return null;
    return projectPartialView({ ...context, edDepartments: allEmergencyDepartments() }, access, {
      now,
      places: wardPlaceLookup(context.units),
      grants: activeGrants,
      replyRules: { ...context.configuration, dayZero: context.dayZero },
    });
  }, [deriveDisplay, projectPartialView, context, access, activeGrants, now]);

  const value = useMemo<{
    scoped: WardFlowContextValue;
    glass: ReadonlySet<string>;
    datesOnly: ReadonlySet<string>;
    edArrivals?: readonly HomeTeamHeadsUp[];
    awaitingBooking?: number;
  }>(() => {
    if (accessIsWholeNetwork(access) && activeGrants.length === 0)
      return { scoped: context, glass: NO_IDS, datesOnly: NO_IDS };
    const places = wardPlaceLookup(context.units);
    const baseScoped = scopeWorkspace(context, access, { now, places, grants: activeGrants });
    const collection = retainSharedSenderReadCollection({
      source: context,
      scoped: baseScoped,
      snapshot: readSource?.snapshot,
      bound: sharedPartialView,
      actualAccess,
      effectiveAccess: access,
      ready: sharedCollectionReady,
      now,
    });
    const shownReferrals =
      collection.referrals === baseScoped.referrals ? baseScoped.referrals : [...collection.referrals];
    const scoped = {
      ...baseScoped,
      referrals: shownReferrals,
      admissions: withStayReferralsInView(
        baseScoped.admissions,
        new Set(shownReferrals.map((referral) => referral.id)),
        new Set(context.referrals.map((referral) => referral.id)),
      ),
      patients: collection.patients === baseScoped.patients ? baseScoped.patients : [...collection.patients],
      breakGlassPatientIds: collection.breakGlassPatientIds,
    };
    // R2-12-04: the people a booking desk's own planned admissions name, as the server copy sends them.
    if (bookingDesk(access.role))
      scoped.patients = withBookedPatients(
        scoped.patients,
        context.patients,
        plannedAdmissionsForDesk(context.plannedAdmissions ?? [], access.role, (unitId) =>
          unitInScope(access.scope, unitId, places),
        ),
      );
    // Bug list row 28 (Q29): a link to a person, referral or movement this desk is not sent reads
    // "Name not shown on this desk", never "Name not recorded". Ids only: no name is added.
    const withheldIds = withheldRecordIds(context, scoped);
    // Never mark the whole workspace's own array, which unscoped screens read too.
    if (withheldIds.size > 0 && scoped.patients === context.patients) scoped.patients = [...scoped.patients];
    markRecordsWithheld(scoped.patients, withheldIds);
    const coordinator = access.role === "coordinator";
    const wholeNetwork = accessIsWholeNetwork(access);
    const unitIn = (unitId: string) => unitInScope(access.scope, unitId, places);
    const byUnit = <T extends { unitId: string }>(items: readonly T[]): T[] =>
      items.filter((item) => unitIn(item.unitId));
    // The server copy's rule, so a desk's screens and forecast read the same bookings either way.
    // Fix 58: a service coordinator too, so its Home lists no other service's booking with the name withheld.
    const plannedAdmissions =
      coordinator && wholeNetwork
        ? context.plannedAdmissions
        : plannedAdmissionsForDesk(context.plannedAdmissions ?? [], access.role, unitIn);
    const resolveIndex = {
      patients: scoped.patients,
      referrals: scoped.referrals,
      movements: scoped.movements,
      plannedAdmissions,
    };
    const { breakGlassPatientIds, ...rest } = scoped;
    // Break glass is read only: an event about a person seen only through it is refused here, before
    // the reducer, and said aloud. Movement, stay and referral ids are traced to their person, so a
    // write keyed only by one of those is caught too (review on PR #330).
    const glassIds = (items: readonly { id: string; patientId?: string | null }[]) =>
      new Set<string>(
        items.filter((item) => item.patientId && breakGlassPatientIds.has(item.patientId)).map((item) => item.id),
      );
    const glassMovementIds = glassIds(scoped.movements);
    const glassAdmissionIds = glassIds(scoped.admissions);
    const glassReferralIds = glassIds(scoped.referrals);
    // An inbox row id is its category and then the movement or stay it is about, so an inbox
    // action on a read only person is caught too (review on PR #330).
    const inboxNamesGlass = (value: unknown) =>
      typeof value === "string" &&
      Object.values(INBOX_CATEGORIES).some(({ idPrefix }) => {
        if (!value.startsWith(idPrefix)) return false;
        const rest = value.slice(idPrefix.length);
        return glassMovementIds.has(rest) || glassAdmissionIds.has(rest);
      });
    // A coordinator's preview is read only: nothing it does lands in the shared workspace (review on
    // PR #330), so a previewed ward never appears to have acted.
    const dispatch: WardFlowContextValue["dispatch"] = previewing
      ? () => {
          const message = "Preview only. Nothing was changed.";
          announceToWardShell(message);
          return { commandId: "", status: "refused", message };
        }
      : breakGlassPatientIds.size === 0
        ? context.dispatch
        : (event) => {
            const fields = event as {
              patientId?: unknown;
              movementId?: unknown;
              admissionId?: unknown;
              referralId?: unknown;
              inboxItemId?: unknown;
            };
            const names = (value: unknown, ids: ReadonlySet<string>) => typeof value === "string" && ids.has(value);
            const touchesGlass =
              names(fields.patientId, breakGlassPatientIds) ||
              names(fields.movementId, glassMovementIds) ||
              names(fields.admissionId, glassAdmissionIds) ||
              names(fields.referralId, glassReferralIds) ||
              inboxNamesGlass(fields.inboxItemId);
            if (touchesGlass) {
              const message = "Read only. This record was opened outside your care.";
              announceToWardShell(message);
              return { commandId: "", status: "refused", message };
            }
            return context.dispatch(event);
          };
    // The record readers close over the whole workspace, so they are narrowed to the desk's own stays
    // too (review on PR #330). Audit and governance records stay the coordinator's.
    const admissionIds = new Set(scoped.admissions.map((admission) => admission.id));
    const denied = { status: "denied" } as const;
    // Audit, governance, refusals and the event log are the coordinator's. A service coordinator
    // keeps only the records about its own service's wards, journeys and referrals (Josh's yes,
    // 15 Oct 2026), so a whole network record or another service's never reaches it.
    const scope = coordinatorRecordScope(
      scoped,
      context.bedReleases,
      unitIn,
      (edId) => edInScope(access.scope, edId, places),
      context.leaveBeds,
    );
    const reviewInScope = (actor: WardRecordActor) => {
      // A review can be of a seeded governance entry, so the governance read is the fuller list.
      const read = context.readGovernanceAuditEvents?.(actor) ?? context.readAuditEvents(actor);
      const kept = new Set(read.status === "allowed" ? scope.auditEvents(read.value).map((event) => event.id) : []);
      // D-80 item 14: a break glass opening's review names no record here; the server scopes the openings.
      return (review: AuditReview) => kept.has(review.eventId) || isBreakGlassReviewId(review.eventId);
    };
    // A refusal names its subject: a journey, ward, stay, release, leave bed or ED, or for a
    // community treatment order a person this desk already sees. A refused record command names none, so it follows its own audit row and stays only when that row is in
    // scope, which lets the desk's screen hear its own refusal (reviews on PR #345).
    // The audit log is read only when a refusal is paired with a row, and through the governance read
    // so a refused undo of a review on a seeded entry is still heard.
    const rejectionInScope = (): ((rejection: Rejection) => boolean) => {
      const paired = context.rejections.some((rejection) => rejection.id.startsWith("record-rejection-"));
      const actor = { role: "coordinator" } as const;
      const read = paired ? (context.readGovernanceAuditEvents?.(actor) ?? context.readAuditEvents(actor)) : null;
      return scope.refusals(read?.status === "allowed" ? read.value : []);
    };
    const auditRead = <T,>(
      read: RecordRead<readonly T[]>,
      keep: (items: readonly T[]) => T[],
    ): RecordRead<readonly T[]> => {
      if (!coordinator) return denied;
      if (wholeNetwork || read.status !== "allowed") return read;
      return { status: "allowed", value: keep(read.value) };
    };
    const outsideHandle = { generation: -1, requestId: -1 } as const;
    return {
      glass: breakGlassPatientIds,
      datesOnly: datesOnlyRecordIds(scoped),
      edArrivals: baseScoped.communityEdArrivals,
      // REG-285: signed in, the server's count; the demo and a preview, which hold every journey, count here.
      awaitingBooking: context.officerAwaitingBooking ?? baseScoped.officerAwaitingBooking,
      scoped: {
        ...rest,
        // R2-3-13: a desk that cannot see a stay flagged early still hears it without the name. The
        // signed-in copy arrives with these worked out; the demo and a preview work them out here.
        returnEarlyNotices: context.returnEarlyNotices?.length
          ? context.returnEarlyNotices
          : returnEarlyNoticesFor(context.returnEarlyFlags, context.admissions, {
              role: access.role,
              seesSite: (siteCode) => context.units.some((unit) => unit.siteCode === siteCode && unitIn(unit.id)),
              seesStay: (admissionId) =>
                admissionIds.has(admissionId) && !scoped.datesOnlyAdmissionIds.has(admissionId),
            }),
        triages: triagesForDesk(context.triages, access.role, scoped),
        dispatch,
        readDischargeRecords: (actor, unitId) => {
          const read = context.readDischargeRecords(actor, unitId);
          return read.status === "allowed"
            ? { status: "allowed", value: read.value.filter((record) => admissionIds.has(record.admissionId)) }
            : read;
        },
        openDischargeRecord: (actor, admissionId, onBehalfReason) =>
          admissionIds.has(admissionId)
            ? context.openDischargeRecord(actor, admissionId, onBehalfReason)
            : outsideHandle,
        readDischargeRecord: (actor, admissionId, handle) =>
          admissionIds.has(admissionId) ? context.readDischargeRecord(actor, admissionId, handle) : denied,
        // D-222 item 1 (Fix 19): every desk reads the accepted lines about its own records, as the server
        // sends them. Refused saves, and the executive's counts-only desk, stay out.
        readAuditEvents: (actor) => {
          const read = context.readAuditEvents(actor);
          if (coordinator || access.role === "executive") return auditRead(read, scope.auditEvents);
          return read.status === "allowed"
            ? { ...read, value: scope.auditEvents(read.value.filter((event) => event.outcome === "accepted")) }
            : read;
        },
        readAuditReviews: (actor) =>
          auditRead(context.readAuditReviews(actor), (reviews) => {
            if (wholeNetwork) return [...reviews];
            const keep = reviewInScope(actor);
            return reviews.filter(keep);
          }),
        readGovernanceAuditEvents: (actor) =>
          coordinator && context.readGovernanceAuditEvents
            ? auditRead(context.readGovernanceAuditEvents(actor), scope.auditEvents)
            : denied,
        rejections: wholeNetwork
          ? context.rejections
          : coordinator
            ? context.rejections.filter(rejectionInScope())
            : [],
        eventLog: wholeNetwork ? context.eventLog : coordinator ? (context.eventLog ?? []).filter(scope.logEntry) : [],
        bedReleases: byUnit(context.bedReleases).map((release) =>
          access.role === "executive" ? countsOnlyBedRelease(release) : release,
        ),
        leaveBeds: byUnit(context.leaveBeds).map((bed) =>
          access.role === "executive" ? countsOnlyLeaveBed(bed) : bed,
        ),
        inboxAcknowledgements: access.role === "executive" ? {} : context.inboxAcknowledgements,
        inboxCompletions: access.role === "executive" ? {} : context.inboxCompletions,
        inboxOwnership: access.role === "executive" ? {} : context.inboxOwnership,
        inboxSnoozes: access.role === "executive" ? {} : context.inboxSnoozes,
        // As the server's own projection: the ward asked and its site bed manager keep the ask too, so
        // the ward sees who asked and the bed manager sees that the ward has been asked (D-709).
        refreshRequests: wholeNetwork
          ? context.refreshRequests
          : coordinator || access.role === "ward" || access.role === "bed_manager"
            ? byUnit(context.refreshRequests)
            : [],
        // Bed calls name the wards they ask, so a desk sees only calls to its own wards. A directive
        // with no named wards is for everyone. Undo records hold whole before and after records, and
        // a saved scenario is the whole workspace, so both stay the statewide desk's. A service
        // coordinator's alerts are scoped like any other desk's (review on PR #330).
        broadcastAlerts: wholeNetwork
          ? context.broadcastAlerts
          : scopeBroadcastAlerts(context.broadcastAlerts, access, context.units, places),
        undoRecords: wholeNetwork ? context.undoRecords : [],
        saveScenarioFile: wholeNetwork ? context.saveScenarioFile : undefined,
        repatriations: coordinator ? context.repatriations : [],
        // Item 120: a team's contacts (and follow-up results) go to that team's own desk only, as the
        // shared server's projection sends them.
        clinicalContacts: (context.clinicalContacts ?? []).filter((contact) =>
          teamIsOwn(access, contact.teamId, places),
        ),
        plannedAdmissions,
        supportNotifications: supportNotificationsForDesk(context.supportNotifications, {
          coordinator,
          wholeNetwork,
          unitIn,
          role: access.role,
          movements: scoped.movements,
          wholeStay: (admissionId) => admissionIds.has(admissionId) && !scoped.datesOnlyAdmissionIds.has(admissionId),
        }),
        wardReferralInbox: (unitId: string) => (unitIn(unitId) ? context.wardReferralInbox(unitId) : []),
        resolvePatientIdentity: (subject) => resolveSubjectPatient(subject, resolveIndex),
      },
    };
  }, [
    context,
    access,
    activeGrants,
    now,
    previewing,
    readSource,
    sharedPartialView,
    actualAccess,
    sharedCollectionReady,
  ]);
  const steadyScoped = useSteadyLists(value.scoped);
  const packIdentity = JSON.stringify([
    access,
    previewOf,
    activeGrants.map((grant) => [grant.id, grant.patientId, grant.until]),
  ]);

  const surface = (
    <WardLocalPartialViewProvider
      display={{ source: coordinatorPreview ? "coordinator-preview" : "local", view: partialDisplay }}
    >
      <UnscopedWardFlowContext.Provider value={context}>
        <WardFlowOverride value={steadyScoped}>
          <BreakGlassContext.Provider value={value.glass}>
            <DatesOnlyStayContext.Provider value={value.datesOnly}>
              <CommunityEdArrivalsContext.Provider value={value.edArrivals}>
                <OfficerAwaitingBookingContext.Provider value={value.awaitingBooking}>
                  <DowntimePackBoundary identity={packIdentity}>{children}</DowntimePackBoundary>
                </OfficerAwaitingBookingContext.Provider>
              </CommunityEdArrivalsContext.Provider>
            </DatesOnlyStayContext.Provider>
          </BreakGlassContext.Provider>
        </WardFlowOverride>
      </UnscopedWardFlowContext.Provider>
    </WardLocalPartialViewProvider>
  );
  // Match the same UI clock used for collection visibility, even before the next cheap poll.
  // Keep the shared provider in place through saving/adoption gaps: source values expire, but
  // inserting or removing the provider would remount children and discard their drafts/filters.
  // Coordinator previews retain only the current explicit capability from the outer host.
  const coordinatorSource = actualAccess?.role === "coordinator" ? readSource : null;
  const currentSource = coordinatorSource ?? (sharedCollectionReady ? readSource : null);
  return displayHost.shared ? (
    <WardPartialViewProvider
      response={coordinatorSource ? undefined : sharedCollectionReady ? sharedPartialView : null}
      currentRevision={currentSource?.snapshot.revision ?? null}
      currentAccessContext={currentSource?.snapshot.accessContext ?? null}
      currentNow={now}
      previewAllowed={coordinatorSource !== null && displayHost.previewAllowed}
      senderRequired={displayHost.senderRequired}
      readSource={currentSource}
    >
      {surface}
    </WardPartialViewProvider>
  ) : (
    surface
  );
}

/** The nav entry that becomes a desk's own place, and what it is called there. */
const OWN_PLACE_ENTRY: Partial<Record<WardAccess["scope"]["kind"], { id: string; label: string }>> = {
  ward: { id: "wards", label: "My ward" },
  ed: { id: "ed", label: "My ED" },
  team: { id: "community", label: "My team" },
};

/**
 * ROLES-8 (13 Dec 2026 audit): the closed page's one button names where it goes ("Back to My ward"),
 * in the menu's own words, rather than "Go to your home".
 */
function homeButtonWords(access: WardAccess, home: string): string {
  const own = OWN_PLACE_ENTRY[access.scope.kind];
  const screen = screenForPath(home)?.screen;
  const label =
    own && (screen === "ward" || screen === "ed" || screen === "community")
      ? own.label
      : (HOME_SCREEN_WORDS[screen ?? "home"] ?? "your home");
  return `Back to ${label}`;
}
const HOME_SCREEN_WORDS: Partial<Record<string, string>> = {
  home: "Home",
  capacity: "Capacity",
  wards: "Wards",
  ed: "All EDs",
  community: "Community",
  officer: "Transport",
  statistics: "Statistics",
  governance: "Governance",
  settings: "Settings",
};

/** The menu entry that is a chosen desk's own place, by the desk's role (Q201). */
const PERSONA_OWN_ENTRY: Partial<Record<string, string>> = { ward: "wards", ed: "ed", community: "community" };

/**
 * Nav entries the desk may open. The index entry for the desk's own kind of place (All wards for a
 * ward desk, All EDs for an ED desk, Community for a team) becomes a link to its own place.
 */
export function useAccessNavFilter(): <T extends { href: string; id: string; label: string }>(
  entries: readonly T[],
) => T[] {
  const on = useWardAccessEnabled();
  const access = useEffectiveWardAccess();
  const shell = useWardShellPublic();
  const personaRole = useShellPersonaRole();
  const personaHref = usePersonaDeskHref();
  return useCallback(
    <T extends { href: string; id: string; label: string }>(entries: readonly T[]): T[] => {
      if (!on) {
        // Q201 (Josh, 1 Nov 2026): with role access off, the menu follows the desk chosen in "Go to a
        // desk", so its "My ward", "My ED board" or "My team" link opens that desk, not the index.
        const ownId = PERSONA_OWN_ENTRY[personaRole];
        if (!ownId || !personaHref) return [...entries];
        return entries.map((entry) => (entry.id === ownId ? { ...entry, href: personaHref } : entry));
      }
      if (accessIsWholeNetwork(access)) return [...entries];
      const places = shell?.places;
      const own = OWN_PLACE_ENTRY[access.scope.kind];
      // D-80: Statistics opens a ward, ED or team desk's own place's page.
      const ownStatistics = ownStatisticsHrefFor(access, communityTeamSlug);
      if (!places) return [];
      return entries.flatMap((entry) => {
        const shown =
          own && entry.id === own.id
            ? { ...entry, href: homeHrefFor(access, communityTeamSlug), label: own.label }
            : ownStatistics && entry.id === "statistics"
              ? { ...entry, href: ownStatistics }
              : entry;
        return screenDecision(access, screenForPath(shown.href), places).open ? [shown] : [];
      });
    },
    [on, access, shell, personaRole, personaHref],
  );
}

/**
 * DA-09 (design audit, 19 Oct 2026): whether this desk may open an address, by the same table the
 * menu reads. Chrome links outside the menu (the brand, Policy, Capacity, Handover, an ED's other
 * pages) ask this first, so none of them leads to the closed page. Always true while the
 * `role-access` flag is off or for the statewide coordinator.
 */
export function useCanOpenHref(): (href: string) => boolean {
  const on = useWardAccessEnabled();
  const access = useEffectiveWardAccess();
  const shell = useWardShellPublic();
  return useCallback(
    (href: string) => {
      if (!on || accessIsWholeNetwork(access)) return true;
      return shell !== null && screenDecision(access, screenForPath(href), shell.places).open;
    },
    [on, access, shell],
  );
}

/**
 * DA-09: this desk's own home (`homeHrefFor`), so the brand never opens a screen the desk cannot.
 * With the flag off the effective access is the statewide coordinator, whose home is Ward Flow's own.
 */
export function useDeskHomeHref(): string {
  const access = useEffectiveWardAccess();
  return homeHrefFor(access, communityTeamSlug);
}

/**
 * One line under the header while the coordinator previews another desk, with the way back. A desk
 * signed in as itself gets none: its name already shows on the rail's identity card and its place on
 * the header's scope pill (Josh, 27 Oct 2026: a strip on every page looked poor).
 */
export function WardAccessBanner() {
  const on = useWardAccessEnabled();
  const { previewOf } = useWardAccessSnapshot();
  const access = useEffectiveWardAccess();
  const shell = useWardShellPublic();
  if (!on || !previewOf) return null;
  return (
    <div className={styles.banner} role="status" data-testid="ward-access-banner">
      <span>
        {previewOf ? "Previewing as " : "Desk: "}
        <b>{ACCESS_ROLE_LABELS[access.role]}</b>, {shell?.placeLabel}. Lists show only the places this desk covers.
      </span>
      {previewOf ? (
        <Button size="sm" variant="sec" onClick={endAccessPreview} data-testid="ward-access-end-preview">
          Back to coordinator
        </Button>
      ) : null}
    </div>
  );
}

/**
 * The page area. A closed screen is replaced, never hidden by style, so its data is not drawn. A
 * patient or movement page outside the desk's care gives the same words whether or not that person
 * exists (review finding 12).
 */
export function WardAccessGate({ children }: { children: ReactNode }) {
  const access = useEffectiveWardAccess();
  return access.role === "executive" ? (
    <ExecutiveAccessGate access={access}>{children}</ExecutiveAccessGate>
  ) : (
    <OperationalWardAccessGate>{children}</OperationalWardAccessGate>
  );
}
function samePath(a: string, b: string): boolean {
  return a.split("?")[0].replace(/\/+$/, "") === b.split("?")[0].replace(/\/+$/, "");
}

/** A desk switch ends when its new page arrives, so going Back later finds the page as it is. */
function useEndArrivedSwitch(pathname: string): void {
  const { switchFrom, signInLanding } = useWardAccessSnapshot();
  useEffect(() => {
    if (switchFrom !== undefined && !samePath(switchFrom, pathname)) markDeskSwitch();
    if (signInLanding !== undefined && !samePath(signInLanding, pathname)) markSignInLanding();
  }, [switchFrom, signInLanding, pathname]);
}
function ExecutiveAccessGate({ access, children }: { access: WardAccess; children: ReactNode }) {
  const shell = useWardShellPublic();
  const pathname = usePathname() ?? "";
  useEndArrivedSwitch(pathname);
  if (!shell) return <ExecutiveStatisticsUnavailable />;
  return screenDecision(access, screenForPath(pathname), shell.places).open ? (
    <>{children}</>
  ) : (
    <ClosedScreen access={access} />
  );
}
function OperationalWardAccessGate({ children }: { children: ReactNode }) {
  const on = useWardAccessEnabled();
  const pathname = usePathname() ?? "";
  const access = useEffectiveWardAccess();
  const scoped = useWardFlowSelect("movements", "patients");
  const unscoped = useUnscopedWardFlow();
  const glass = useBreakGlassPatientIds();
  useEndArrivedSwitch(pathname);
  const address = screenForPath(pathname);
  const logged = recordViewFor(address, unscoped.movements);
  if (!on || accessIsWholeNetwork(access))
    return (
      <>
        <LoggedRecord logged={logged} access={access}>
          {children}
        </LoggedRecord>
      </>
    );
  const places = wardPlaceLookup(unscoped.units);
  const decision = screenDecision(access, address, places);
  if (!decision.open) return <ClosedScreen access={access} />;
  if (address?.movementId !== undefined && !scoped.movements.some((movement) => movement.id === address.movementId))
    return <ClosedScreen access={access} />;
  const subject = address?.patientId ?? address?.movementId;
  if (subject === undefined) return <>{children}</>;
  // The patient page takes a person id or a movement id (`people/[patientId]/page.tsx`).
  const seen =
    scoped.patients.some((patient) => patient.id === subject) ||
    scoped.movements.some((movement) => movement.id === subject);
  // Break glass opens the person, so a movement address is traced to its patient first. An address
  // that names nobody gets the same closed page, so the page never confirms who exists.
  const person = subject.startsWith("PT-")
    ? subject
    : unscoped.movements.find((movement) => movement.id === subject)?.patientId;
  if (!seen) return <ClosedScreen access={access} patientId={person ?? subject} />;
  return (
    <>
      {person && glass.has(person) ? <WardBreakGlassNote patientId={person} /> : null}
      <LoggedRecord logged={logged} access={access} breakGlass={person !== undefined && glass.has(person)}>
        {children}
      </LoggedRecord>
    </>
  );
}

/** A patient or movement page, with its opening logged; a coordinator gives a reason first (REG-35). */
function LoggedRecord({
  logged,
  access,
  breakGlass = false,
  children,
}: {
  logged: ReturnType<typeof recordViewFor>;
  access: WardAccess;
  breakGlass?: boolean;
  children: ReactNode;
}) {
  const { movements, patients, worldGeneration } = useUnscopedWardFlow();
  const session = useContext(SharedSessionContext);
  if (!logged) return <>{children}</>;
  const exists =
    patients.some((patient) => patient.id === logged.patientId) ||
    movements.some((movement) => movement.id === logged.patientId);
  return (
    <RecordReasonGate
      patientId={logged.patientId}
      ask={session !== null && access.role === "coordinator" && exists && !breakGlass}
    >
      {(reason) => (
        <>
          <WardRecordViewLog {...logged} reason={reason} generation={worldGeneration} />
          {children}
        </>
      )}
    </RecordReasonGate>
  );
}

/**
 * The patient a patient, triage or movement page shows, for the record access log: a movement is traced
 * to its patient, so the log names the person. A triage page is logged as the patient's. Undefined on
 * every other page.
 */
export function recordViewFor(
  address: ReturnType<typeof screenForPath>,
  movements: readonly { id: string; patientId?: string }[],
): { patientId: string; surface: "patient" | "movement" } | undefined {
  const onPatient = address?.screen === "patient" || address?.screen === "triage";
  const id = onPatient ? address.patientId : address?.movementId;
  if (id === undefined) return undefined;
  const patientId = id.startsWith("WF-") ? (movements.find((movement) => movement.id === id)?.patientId ?? id) : id;
  return { patientId, surface: onPatient ? "patient" : "movement" };
}

/**
 * Readiness review item 9: in the signed-in shared workspace, an opened patient or movement page is
 * logged on the server, who and as which desk, in a log nobody can change. Logged once on opening,
 * and again only when the page shows someone else. Nothing in the local demo.
 */
function WardRecordViewLog({
  patientId,
  surface,
  reason,
  generation,
}: {
  patientId: string;
  surface: "patient" | "movement";
  reason?: OnBehalfReasonId;
  generation: number;
}) {
  const session = useContext(SharedSessionContext);
  useEffect(() => {
    if (reason) session?.logRecordView(patientId, surface, reason);
    else session?.logRecordView(patientId, surface);
  }, [session, patientId, surface, reason, generation]);
  return null;
}

/**
 * REG-303: one journey opened inside a page (a transport job, not its own address) goes in the same log
 * as a page opening. The trace to its person stays here, so the screen never reads the link (archived D-14).
 */
export function useLogJourneyOpening(
  movementId: string | undefined,
  movements: readonly { id: string; patientId?: string }[],
): void {
  const session = useContext(SharedSessionContext);
  const view = movementId === undefined ? undefined : recordViewFor({ screen: "movements", movementId }, movements);
  const patientId = view?.patientId;
  useEffect(() => {
    if (patientId !== undefined) void session?.logRecordView(patientId, "movement");
  }, [session, patientId]);
}

/** WF-13 (live test, 4 Nov 2026): a closed page's tab names no ward, ED or team. Unknown and forbidden share it. */
const CLOSED_TAB_TITLE = "This page belongs to another desk — BedChart";

const NOT_FOUND_TAB_TITLE = "Page not found — BedChart";

/**
 * Sets the tab's title while a refusal shows, before paint, so a refused ward, ED or team never
 * flashes its name (WF-13). REG-212: the page's own title comes back when the refusal leaves, or a
 * next page with the same title would keep "Not part of your role".
 */
function useTabTitle(title: string | undefined, pathname: string | null) {
  useLayoutEffect(() => {
    if (title === undefined) return;
    const before = document.title;
    document.title = title;
    return () => {
      if (document.title === title) document.title = before;
    };
  }, [title, pathname]);
}

/**
 * Replaces the address with the desk's own page, so Back does not return to the closed one (DR-06).
 * WF-40: a refused deep link says why it moved, so it does not flash then vanish silently. Ward
 * Flow's own address (the brand, the app icon) refused nothing, so it moves without the notice
 * (#1470 review).
 */
function OwnHomeRedirect({ href, refused, status }: { href: string; refused: boolean; status: string }) {
  const router = useRouter();
  // REG-298: after a change of user the page still open is the last person's, not a link this person
  // followed, so it moves home without a refusal. Held from the first draw: the return is taken once.
  const [leftOpen] = useState(screenReturnPending);
  const says = refused && !leftOpen;
  useTabTitle(says ? CLOSED_TAB_TITLE : undefined, usePathname());
  useEffect(() => {
    router.replace(href);
  }, [router, href]);
  return (
    <WardGround>
      <main className={`${styles.closed} ${styles.opening}`} data-testid="ward-access-own-home">
        {says ? <p data-testid="ward-access-own-home-notice">That page belongs to another desk.</p> : null}
        <p role="status">{status}</p>
        <OpeningRows />
      </main>
    </WardGround>
  );
}

/** Grey lines while a desk's page is on its way: placeholders, not data. */
function OpeningRows() {
  return (
    <div className={styles.openingRows} aria-hidden="true">
      {[38, 62, 54, 70, 46].map((width) => (
        <div key={width}>
          <span style={{ width: `${width}%` }} />
          <span />
        </div>
      ))}
    </div>
  );
}

function GenericClosedTitle({ notFound }: { notFound: boolean }) {
  // Unknown and forbidden places share one title. Re-run on each route change: the gate stays
  // mounted across client navigation (PR #1470 review).
  useTabTitle(notFound ? NOT_FOUND_TAB_TITLE : CLOSED_TAB_TITLE, usePathname());
  return null;
}

function ClosedScreen({ access, patientId }: { access: WardAccess; patientId?: string }) {
  const { previewOf, switchFrom, signInLanding } = useWardAccessSnapshot();
  // A desk switch still on its way from this page (`markDeskSwitch`): say so, not "closed".
  const opening = switchFrom === usePathname();
  // Focus the heading on arrival, or when a switch's wait ends here, never again on a re-render
  // (review on PR #330), so a reason being chosen or typed below keeps its place.
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    headingRef.current?.focus();
  }, [opening]);
  const shell = useWardShellPublic();
  const home = homeHrefFor(access, communityTeamSlug);
  // DR-06: Ward Flow's own address (the app icon, the brand) sends a desk whose Home is closed to
  // that desk's own home instead of saying the screen is not part of the role.
  const pathname = usePathname() ?? "";
  const address = screenForPath(pathname);
  // Only a menu page is named: a ward, ED or team address stays unnamed (WF-13).
  const pageName = [...WARD_VIEWS, ...WARD_NAV].find((entry) => entry.href === pathname)?.label ?? "This page";
  const atWardFlowHome = address?.screen === "home";
  // REG-239: only an address that matches no page at all. An unknown ward, ED, team or patient still
  // gives the same answer as a refused one (WF-13), so nothing confirms who or what exists.
  const notFound = address === undefined && patientId === undefined;
  // WF-42 (Josh, 5 Nov 2026): bare /statistics stays closed to a ward, ED or team desk (D-80), and
  // its closed screen sends that desk on to its own place's Statistics instead. This runs before the
  // sign-in landing below, so a saved bare /statistics opens the desk's statistics, not its home.
  const ownStatistics =
    address?.screen === "statistics" && address.statisticsSection === undefined
      ? ownStatisticsHrefFor(access, communityTeamSlug)
      : undefined;
  if (!opening && patientId === undefined && ownStatistics !== undefined)
    return <OwnHomeRedirect href={ownStatistics} refused={false} status="Opening your statistics" />;
  // #804, #797: so does a page a sign-in landed on, often left open by the account before.
  const landed = signInLanding !== undefined && samePath(signInLanding, pathname);
  const toOwnHome =
    !opening &&
    patientId === undefined &&
    // untested-537 S1 (INV-ROUTE-061): an old /transport link lands on the officer's page; a desk
    // that is not the officer goes to its own home, as the bare address does (DR-06).
    (atWardFlowHome || address?.screen === "officer" || landed) &&
    !samePath(home, pathname);
  if (toOwnHome) return <OwnHomeRedirect href={home} refused={!atWardFlowHome} status="Opening your home" />;
  if (opening)
    return (
      <WardGround>
        <main className={`${styles.closed} ${styles.opening}`}>
          <p role="status">Opening the {ACCESS_ROLE_LABELS[access.role]} desk</p>
          <OpeningRows />
        </main>
      </WardGround>
    );
  return (
    <WardGround>
      <main className={styles.closed} data-testid="ward-access-closed">
        <GenericClosedTitle notFound={notFound} />
        <h1 tabIndex={-1} ref={headingRef}>
          {notFound
            ? "Page not found"
            : patientId
              ? "This patient is not in your care"
              : "This page belongs to another desk"}
        </h1>
        <p>
          {notFound
            ? "This page is not in BedChart. The link may be wrong or out of date."
            : patientId
              ? `You are working as ${ACCESS_ROLE_LABELS[access.role]}, ${shell?.placeLabel}.`
              : `${pageName} is not part of the ${ACCESS_ROLE_LABELS[access.role]} desk.`}{" "}
          Nothing is wrong, and nothing has changed.
        </p>
        <div className={styles.actions}>
          <Link href={home} className={buttonClass({ variant: "pri" })} data-testid="ward-access-home">
            {homeButtonWords(access, home)}
          </Link>
        </div>
        {/* A preview is read only, so it never offers break glass (review on PR #330). */}
        {patientId && canBreakGlass(access.role) && previewOf === null ? (
          <BreakGlassForm access={access} patientId={patientId} />
        ) : null}
      </main>
    </WardGround>
  );
}

/** Break glass: warn, ask why, then open one record read only for a set time (plan section 7). */
/** Exported for its DOM test (`tests/ward-break-glass-in-flight.dom.test.tsx`). */
export function BreakGlassForm({ access, patientId }: { access: WardAccess; patientId: string }) {
  const { now, units } = useUnscopedWardFlow();
  const [reason, setReason] = useState<BreakGlassReasonId | null>(null);
  const [other, setOther] = useState("");
  // A2-04 (10 Nov 2026): the button stays off from the tap until the reply, so a double tap sends
  // one request. The ref stops a second tap that lands before React redraws the button.
  const [sending, setSending] = useState(false);
  const sendingRef = useRef(false);
  const minutes = CLINICAL_VALUES.breakGlassWindow.value;
  const ready = reason !== null && (reason !== "other" || other.trim().length > 0);
  // Opening a record outside your care needs a recent sign-in (feature 9).
  const { guard, dialog } = useStepUp();
  const shared = useContext(SharedAccessContext);
  return (
    <section className={styles.glass} aria-labelledby="ward-break-glass-title">
      <h2 id="ward-break-glass-title">Open this record anyway</h2>
      <p>
        Only if you need it for this person&apos;s care. It opens read only for {minutes} minutes and is listed for the
        coordinator to review in Governance.
      </p>
      <fieldset>
        <legend>Why do you need it?</legend>
        {BREAK_GLASS_REASONS.map((option) => (
          <label key={option.id} className={styles.reason}>
            <input
              type="radio"
              name="ward-break-glass-reason"
              value={option.id}
              checked={reason === option.id}
              onChange={() => setReason(option.id)}
            />
            {option.label}
          </label>
        ))}
        {reason === "other" ? (
          <input
            className={styles.other}
            type="text"
            aria-label="Reason in your own words"
            maxLength={200}
            autoComplete="off"
            value={other}
            onChange={(event) => setOther(event.target.value)}
          />
        ) : null}
      </fieldset>
      <Button
        variant="danger"
        disabled={!ready || sending}
        data-testid="ward-break-glass-open"
        onClick={() => {
          if (!reason || sendingRef.current) return;
          sendingRef.current = true;
          setSending(true);
          void guard(async () => {
            // In the shared workspace the server opens the record, asks for a fresh sign-in and
            // keeps the review record (the reason from the list only, never the typed words).
            if (shared) {
              const refusal = await shared.api.breakGlass(patientId, reason);
              if (refusal !== null) return refusal;
            }
            return breakGlass({
              patientId,
              now,
              windowMinutes: minutes,
              reason,
              otherText: other,
              placeLabel: accessPlaceLabel(access, units),
            }) || shared
              ? null
              : "Not opened.";
          }).finally(() => {
            sendingRef.current = false;
            setSending(false);
          });
        }}
      >
        Open read only
      </Button>
      {dialog}
    </section>
  );
}

/** Says a record is open only through break glass, on the patient page. */
function WardBreakGlassNote({ patientId }: { patientId: string }) {
  const glass = useBreakGlassPatientIds();
  if (!glass.has(patientId)) return null;
  return (
    <p className={styles.readOnly} role="status" data-testid="ward-break-glass-note">
      Opened outside your care, read only. It is listed for the coordinator to review.
    </p>
  );
}

const ACTIVITY_EVENTS = ["pointerdown", "keydown", "wheel", "touchstart"] as const;
const IDLE_WARNING_SECONDS = 60;

/**
 * Shared computer lock (feature 10, readiness review item 8): after the set time with no use, the
 * screen is covered and every break glass grant ends at once. The desk keeps its own access, so
 * unlocking never widens it. It runs on every build, whatever the role access switch says. In the
 * signed-in shared workspace the lock also signs out, here and on the server, so the next person
 * needs the password to carry on; the local demo has no sign-in, so it stays a privacy screen.
 * The bed meeting TV is left running (Josh, 19 Oct 2026): it is read only, shows names (26 Oct) and
 * is meant to stay up all day; leaving the TV page starts the clock again. With TV views switched
 * off the page is only a notice, so it locks like any other.
 */
export function WardIdleLock() {
  const access = useEffectiveWardAccess();
  const pathname = usePathname() ?? "";
  const onTv = useWardFeatureFlag("bed-meeting-tv") && pathname === WARD_BED_MEETING_TV_HREF;
  const session = useContext(SharedSessionContext);
  const [locked, setLocked] = useState<false | "screen" | "signed-out">(false);
  const [byHand, setByHand] = useState(false);
  // Seconds left on the "Still there?" countdown before an idle sign-out, or null (Josh, 21 Oct 2026).
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const lockRef = useRef<HTMLDivElement | null>(null);
  const stillHere = useRef(() => {});
  const minutes = CLINICAL_VALUES.idleLock.value;
  // Escape must not unlock: only the visible button does, so the cover stays until someone acts on it.
  useModalFocus({
    open: locked !== false || secondsLeft !== null,
    onClose: () => undefined,
    panelRef: lockRef,
    closeOnEscape: false,
    focusOnOpen: "immediate",
    keyPhase: "capture",
  });
  useEffect(() => {
    let countdown: number | undefined;
    // Idle time is measured on two clocks and the larger reading wins (TC2-09, audit 26 Oct 2026,
    // H-0768). The wall clock (`Date.now`) keeps running while a laptop sleeps, so one woken after
    // its timers were held still signs out on time; the monotonic clock (`performance.now`) cannot
    // be set back, so a device clock turned back mid-session no longer delays the lock. A clock set
    // forward only locks early, the safe side. `Infinity` once locked: see `lock`.
    let idleFromWall = 0;
    let idleFromMonotonic = 0;
    const idleMs = () => Math.max(Date.now() - idleFromWall, performance.now() - idleFromMonotonic);
    const msToLock = () => minutes * 60_000 - idleMs();
    const lock = (pressed = false) => {
      window.clearInterval(countdown);
      setSecondsLeft(null);
      lockWardDesk();
      forgetStepUp();
      // Only this tab: another tab in use keeps its own idle lock (Audit 4 A4-04, A4-06).
      if (session)
        session.signOut(
          pressed
            ? "Signed out. Sign in again to carry on."
            : `Signed out after ${minutes} minutes without use. Sign in again to carry on.`,
        );
      setByHand(pressed);
      setLocked((current) => current || (session ? "signed-out" : "screen"));
      // Past this lock, the next use (after "Carry on") starts a new clock rather than locking again.
      idleFromWall = Number.POSITIVE_INFINITY;
      idleFromMonotonic = Number.POSITIVE_INFINITY;
    };
    // A signed-in desk is asked "Still there?" for the last minute, so a person at it is not signed out.
    const warn = () => {
      const secondsTo = () => Math.ceil(msToLock() / 1000);
      // Audit 24-3 SM-5: a laptop woken after the deadline signs out at once, never counts below 1.
      if (secondsTo() <= 0) {
        lock();
        return;
      }
      setSecondsLeft(Math.min(IDLE_WARNING_SECONDS, secondsTo()));
      countdown = window.setInterval(() => {
        const left = secondsTo();
        if (left <= 0) lock();
        else setSecondsLeft(left);
      }, 1000);
    };
    const arm = () => {
      idleFromWall = Date.now();
      idleFromMonotonic = performance.now();
      return session
        ? window.setTimeout(warn, minutes * 60_000 - IDLE_WARNING_SECONDS * 1000)
        : window.setTimeout(() => lock(), minutes * 60_000);
    };
    let timer: number | undefined;
    const onLockNow = () => {
      window.clearTimeout(timer);
      flushSync(() => lock(true));
    };
    window.addEventListener(LOCK_NOW_EVENT, onLockNow);
    // Every desk locks when idle, the statewide coordinator's too: its view is the widest (review on PR #330).
    if (onTv) return () => window.removeEventListener(LOCK_NOW_EVENT, onLockNow);
    timer = arm();
    const reset = (event?: Event) => {
      // A press on one of the warning's own controls is answered by that control's click: closing the
      // warning on the press would take the control away before the click lands.
      const pressed = event?.target;
      if (event?.type !== "keydown" && pressed instanceof Element && lockRef.current?.contains(pressed))
        if (pressed.closest("a, button") && msToLock() > 0) return;
      if (msToLock() <= 0) {
        window.clearTimeout(timer);
        lock();
        return;
      }
      window.clearTimeout(timer);
      window.clearInterval(countdown);
      setSecondsLeft(null);
      timer = arm();
    };
    stillHere.current = reset;
    // R-STRUCT-44: a device woken past its idle time covers the screen before the page draws again.
    // Timers held during sleep fire only after the first paint, so check on wake and commit the
    // cover synchronously (`flushSync`) so names never flash on a shared ward computer.
    const onWake = () => {
      if (document.visibilityState !== "visible" || msToLock() > 0) return;
      window.clearTimeout(timer);
      flushSync(() => lock());
    };
    for (const name of ACTIVITY_EVENTS) window.addEventListener(name, reset, { passive: true });
    document.addEventListener("visibilitychange", onWake);
    window.addEventListener("pageshow", onWake);
    return () => {
      window.clearTimeout(timer);
      window.clearInterval(countdown);
      for (const name of ACTIVITY_EVENTS) window.removeEventListener(name, reset);
      document.removeEventListener("visibilitychange", onWake);
      window.removeEventListener("pageshow", onWake);
      window.removeEventListener(LOCK_NOW_EVENT, onLockNow);
    };
  }, [access, minutes, onTv, session]);
  if (!locked && secondsLeft !== null)
    return (
      <IdleWarningSheet
        panelRef={lockRef}
        minutes={minutes}
        secondsLeft={secondsLeft}
        warningSeconds={IDLE_WARNING_SECONDS}
        onStillHere={() => stillHere.current()}
        onSignOutNow={session ? () => session.signOut() : undefined}
      />
    );
  if (!locked) return null;
  return (
    <IdleLockScreen
      panelRef={lockRef}
      // #808: say what the minutes were, the same words as the sign-in page that follows.
      title={
        byHand
          ? locked === "signed-out"
            ? "Signed out"
            : "Locked"
          : locked === "signed-out"
            ? `Signed out after ${minutes} minutes without use`
            : `Locked after ${minutes} minutes without use`
      }
      action={locked === "signed-out" ? "Sign in again" : "Carry on"}
      onAction={() => setLocked(false)}
    >
      {locked === "signed-out"
        ? "Signed out so the next person cannot see this desk's patients or act as you."
        : "Covered so the next person cannot see this desk's patients. Records opened outside your care are closed."}
    </IdleLockScreen>
  );
}

/** Reused inside isolated paper stacks as well as ordinary page print footers. */
export function WardPrintAttribution({
  at,
  className,
  lead = "Printed by",
}: {
  at?: Instant;
  className?: string;
  /** Callers that stamp before the print dialog opens say "Prepared for printing by". */
  lead?: string;
}) {
  const access = useEffectiveWardAccess();
  const shell = useWardShellPublic();
  // Josh, 2 Dec 2026: the training banner is hidden on paper, so a sheet printed in training says so.
  const training = useTrainingMode();
  if (!shell) return null;
  const { now } = shell;
  const stamped = at ?? now;
  // F-109 (A14-23): the time is the demo's scripted board clock, not the printer's real clock, so
  // it says "board time" beside the browser's own date and AWST. Paper keeps the 24-hour clock
  // (D-254, D-269 item 1). `formatClock24WithDay` always
  // starts with the clock face, so the rest is its day words ("yesterday", ", 2 days ago").
  const clock = formatClock24(stamped);
  const day = formatClock24WithDay(stamped, now).slice(clock.length);
  return (
    <span className={className} data-testid="ward-print-attribution">
      {lead} {ACCESS_ROLE_LABELS[access.role]}, {shell.placeLabel}, at {clock} board time{day}.{" "}
      {training ? "Training copy, practice patients only. " : ""}Synthetic data.
    </span>
  );
}

/**
 * One small line at the foot of every printed page: synthetic data, not a medical record, who printed
 * it and when. It is a page-margin box, so it repeats on each page and never sits over a row.
 * `shared-clinical-output` is the named page of the isolated sheets (globals.css).
 */
function WardPrintPageLine() {
  const access = useEffectiveWardAccess();
  const shell = useWardShellPublic();
  const session = useContext(SharedSessionContext);
  const training = useTrainingMode();
  const dayZero = useOptionalWardFlowSelect("dayZero")?.dayZero;
  if (!shell) return null;
  const role = ACCESS_ROLE_LABELS[access.role];
  const persona = access.role === "admin" ? ACCESS_ADMIN_PERSONA : DESK_PERSONAS[access.role];
  // A signed-in desk is named by its role: the sample names belong to the demo only.
  const who = session || persona.role === DEMO_DESK_ROLE ? role : `${persona.name}, ${role}`;
  const day = dayZero
    ? `, ${perthDateText(calendarDateOf(shell.now, dayZero), { weekday: "short", day: "numeric", month: "short", year: "numeric" })}`
    : "";
  const words = [
    training ? "Training copy, practice patients only" : null,
    "Synthetic data",
    "Not a medical record",
    `Printed by ${who}, ${formatInstant(shell.now)}${day}`,
  ]
    .filter(Boolean)
    .join(" · ");
  const box = `{@bottom-left{content:"${words.replace(/["\\\n<]/gu, " ")}";width:80%;text-align:left;font:7pt/1 sans-serif;color:var(--wf-print-muted)}}`;
  return (
    <style data-testid="ward-print-page-line">{`@media print{@page${box}@page shared-clinical-output${box}}`}</style>
  );
}

/** Every print names who printed it, from where, and when (feature 11). */
export function WardPrintFooter({ reportCoverage }: { reportCoverage?: string } = {}) {
  return (
    <p className={styles.printFooter} data-testid="ward-print-footer">
      <WardPrintPageLine />
      <WardPrintAttribution /> <LocalSettingsNote as="span" testId="ward-print-local-settings" />
      {reportCoverage ? <> {reportCoverage}</> : null}
    </p>
  );
}
