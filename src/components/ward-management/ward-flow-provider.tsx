"use client";

import { lateReasonToKeep } from "@/components/ward-management/ward-entered-late";
import { whenStreamRevealed } from "./when-stream-revealed";
import { localCommandOutcome, useLocalCommandCompletion, type LocalCommandState } from "./use-local-command-completion";
import type { WardCommandDispatch, WardCommandOutcome } from "./ward-shared-client";
import type { SharedCover } from "./ward-shared-client-types";
import type { OnBehalfReasonId } from "./ward-on-behalf-reason";
import { WardDemoNotSavedContext } from "@/components/ward-management/shell/ward-demo-saving";
import { WardRecoveryNoticeContext } from "@/components/ward-management/shell/ward-recovery-notice";
import { ToastDeviceSaveContext } from "@/components/wf";
import { clearReferralDraftMemory, clearReferralDraftSession } from "./referrals/referral-draft-lifecycle";
import {
  dayIsFollowed,
  markDayFollowed,
  seedSafeSenderId,
  useOpenTabsDay,
  worldsCertainlyDiffer,
} from "./ward-flow-open-tabs-day";
import { clearLegacySessionDrafts, setDraftScenarioScope } from "./ward-session-drafts";
import { wardReferralInboxEntries, type WardReferralInboxEntry } from "./referrals/referral-inbox";
import { wardOverridesBeyondMovements, type ReferralOverrideEntry } from "./ward-referral-overrides";
import type { OverrideEntry } from "./ward-derivations";
import type { Admission, LeavingDestination } from "./ward-admissions";
import { communityScopedReferrals, communitySentView, type CommunityScopedReferral } from "./ward-referral-visibility";
import {
  diversionReturnPrompts,
  type DiversionReturnPrompt,
  type TeamMatch,
} from "./community/diversion-return-review";
import {
  type Context,
  createContext,
  type Dispatch,
  Fragment,
  type ReactNode,
  type SetStateAction,
  startTransition,
  use,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react";

import {
  readOpenedDischargeRecord,
  selectDischargeRecords,
  selectDischargeRecord,
  safeCounter,
  validRecordActor,
  newDischargeRequestNamespace,
  type DepartureEntry,
  type DischargeOpenHandle,
  type DischargeRecord,
  type RecordRead,
  type WardRecordActor,
} from "./ward-discharge-records";
import { PROTECTED_REFUSAL_REASONS } from "./ward-protected-refusal-reasons";
import {
  readAuditEvents,
  readAuditReviews,
  readGovernanceAuditEvents,
  type AuditEvent,
  type AuditReview,
} from "./ward-audit";
import { forgetDowntimePack } from "./reports/downtime-pack-store";

import { anchoredBoardNow, deviceClockMs, sharedBoardNow } from "@/components/ward-management/ward-shared-clock";
import {
  absoluteWallClockMinutes,
  demoDayZero,
  type DueSoonThresholds,
  dueSoonThresholdsOf,
  type Instant,
} from "@/components/ward-management/ward-clock";
import {
  clearWardFlowDemoState,
  buildScenarioFileLater,
  deviceCopyOf,
  deviceSaveUnchanged,
  type DeviceSaveInputs,
  keepLastSafeDemoSave,
  loadTypedTextScrub,
  readDemoStateLater,
  STORAGE_UNAVAILABLE,
  tryWriteDemoState,
  useDeferredDeviceSave,
  useDemoStateRead,
  useTypedTextScrubRetry,
  WARD_FLOW_DEMO_STORAGE_KEY,
} from "./ward-flow-demo-storage";
import { BROUGHT_UP_TO_DATE_NOTICE, OPEN_ITEMS_CLOSED_NOTICE } from "./ward-flow-demo-storage-constants";
import { resolveSubjectPatient, type ResolvedPatientInfo } from "./ward-patient-resolver";
import * as closingLoop from "./ward-flow-closing-loop-context";
import type { Patient } from "@/components/ward-management/ward-patients";
import type { WardFlowEvent } from "@/components/ward-management/ward-flow-events";
import { raisedNotices } from "@/components/ward-management/ward-late-notices";
import type { BroadcastAlert } from "./alerts/ward-broadcast-model";
import { useSliceGatedDispatch } from "./ward-flow-slice-dispatch";
import { useDeskStampedDispatch } from "./ward-desk-stamp-dispatch";
import {
  seedWardFlowStateAt,
  wardFlowReducer,
  type HandoverSignOffRecord,
  type RepatriationRecord,
  type WardFlowState,
} from "@/components/ward-management/ward-flow-reducer";
import type {
  BedRelease,
  CapacityRefreshRequest,
  LeaveBed,
  Movement,
  Referral,
  Unit,
} from "@/components/ward-management/ward-model";
import { activeWardNetwork, NOW_ANCHOR, type WardNetwork } from "@/components/ward-management/ward-sites";
import { scenarioWardNetwork, type WardScenario } from "@/components/ward-management/ward-scenarios";
import type { EventLogEntry } from "@/components/ward-management/ward-event-log";
import {
  WARD_FLOW_TEXT_SAFE_EVENT_TYPES,
  WARD_FLOW_TYPED_TEXT_EVENT_TYPES,
  findWardFlowEventTypeCoverageGaps,
  type AssertNever,
  type UnreviewedStringOrUnknownKeys,
} from "@/components/ward-management/ward-flow-persistence-classification";
import { withCurrentRoleWords } from "@/components/ward-management/ward-role-words-display";
import { readOwnedScenario, type ScenarioFileLoader } from "./ward-scenario-import-owner";
import type { ScenarioFileBuild } from "@/components/ward-management/ward-flow-scenario-file";
import { useWardShared, WardSharedAccess, type WardSharedConnection } from "./ward-shared-access";
import { TrainingSessionScope, trainingOf, useTrainingRuntime } from "./ward-training-connection";
import { useWardMinuteTick } from "./use-ward-minute-tick";
import { WardShellAuthorityProvider, WardShellPublicProvider } from "./shell/ward-shell-public-context";
import { parseStoredAccess } from "./shell/ward-access-store";
import { useWardShellValues } from "./ward-flow-shell-values";
import { ExecutiveWorkspacePending } from "@/components/ward-management/shell/ward-executive-loading";
import {
  broadcastDispatchEvent,
  danglingReferralIds,
  getOrCreateBroadcastInstanceId,
  nextOpenRequestSequence,
} from "./ward-flow-provider-helpers";
// The reducer container moved to `ward-flow-provider-container.ts` (F-17, 26 Oct 2026).
import {
  ADOPT_SESSION,
  fixtureWorlds,
  syncWorldGlobals,
  replayEarlyEvents,
  type WardFlowContainer,
  wardFlowContainerReducer,
} from "./ward-flow-provider-container";

/**
 * The provider owns reducer state, session recovery and the shared connection. Public hooks
 * expose state fields or recipient projections. Focus is shared UI navigation state;
 * it never enters the reducer or an event.
 */
type WardFlowContextValue = closingLoop.ClosingLoopContext & {
  worldGeneration: number;
  /** True once the saved session has been read (or declined). Before then the world is the seed. */
  sessionAdopted: boolean;
  /** A deferred action stays valid only while its original provider and world remain current. */
  captureCommandLifetime?: () => () => boolean;
  /**
   * Records a departure as the ward (the default) or, when the Discharges sheet is held by the
   * coordinator, as the coordinator. Both may record it (`ward-flow-event-roles.ts`); the site bed
   * manager may not, so no other role is accepted. A stay that cannot be read is refused here, with
   * its reason, and nothing is dispatched.
   */
  recordWardDeparture(
    admissionId: string,
    actingUnitId: string,
    leavingDestination: LeavingDestination,
    actingRole?: "ward" | "coordinator",
    /**
     * Item 18: "Left the ward", still on site waiting for transport (the bed is Ready at once).
     * D-339 item 3: `happenedAt`, the typed real time they left (Q12, 26 Dec 2026).
     */
    options?: { awaitingTransport?: boolean; bedReadyNow?: boolean } & DepartureEntry,
  ): ReturnType<WardCommandDispatch>;
  readDischargeRecords(actor: WardRecordActor, unitId?: string): RecordRead<readonly DischargeRecord[]>;
  openDischargeRecord(actor: WardRecordActor, admissionId: string, reason?: OnBehalfReasonId): DischargeOpenHandle;
  readDischargeRecord(
    actor: WardRecordActor,
    admissionId: string,
    handle: DischargeOpenHandle | null,
  ): RecordRead<DischargeRecord>;
  readAuditEvents(actor: WardRecordActor): RecordRead<readonly AuditEvent[]>;
  /** v10 pass 2: `readAuditEvents` plus the synthetic seeded governance entries, for Governance. */
  readGovernanceAuditEvents?(actor: WardRecordActor): RecordRead<readonly AuditEvent[]>;
  readAuditReviews(actor: WardRecordActor): RecordRead<readonly AuditReview[]>;
  movements: Movement[];
  units: Unit[];
  /** Task 5 (Phase 7, "The front door"): the referral board and match view need every front-door
   *  referral, live from reducer state — the same reasoning `bedReleases`/`leaveBeds` below
   *  already document for their own collections. Previously omitted: the intake form's own
   *  success banner (since retired; the referral slide-out replaced it) could not echo the referral it had just raised,
   *  because nothing on this context carried it. */
  referrals: Referral[];
  /** A recipient projection; other wards and their answers never leave this selector. */
  wardReferralInbox(unitId: string): WardReferralInboxEntry[];
  /** R2-15-06: one ward's own yeses by override, never where else the person was referred. */
  wardReferralOverrides(unitId: string): (OverrideEntry | ReferralOverrideEntry)[];
  rejections: WardFlowState["rejections"];
  /** Task 11 (spec item 9): beds expected to free up, live from reducer state so a ward's own
   *  `FLAG_BED_RELEASE` shows up on every screen reading `unitCapacity()`'s `potential` figure. */
  bedReleases: BedRelease[];
  /** Task 3: beds occupied by someone on approved leave, live from reducer state so a ward's own
   *  `RECORD_LEAVE_BED`/`END_LEAVE_BED` shows up on every screen reading it. Never merged into
   *  availability (spec D4). */
  leaveBeds: LeaveBed[];
  /** Task 3, spec D12: every `REQUEST_CAPACITY_REFRESH` a coordinator has raised, live from
   *  reducer state. Records that somebody asked — nothing here ever changes a bed figure. */
  refreshRequests: CapacityRefreshRequest[];
  /** Handover sign-offs, role and time only (`RECORD_HANDOVER_SIGN_OFF`). Read by the Handover page's History. */
  handoverSignOffs: HandoverSignOffRecord[];
  /** Phone-logged repatriations (`RECORD_REPATRIATION`), read by the Out of area page's return status.
   *  Optional so hand-built test contexts need not supply it. */
  repatriations?: RepatriationRecord[];
  /** Item 120: team contacts (`RECORD_CLINICAL_CONTACT`), with any 7-day follow-up result. Own team only.
   *  Optional so hand-built test contexts need not supply it. */
  clinicalContacts?: WardFlowState["clinicalContacts"];
  /**
   * Who has acknowledged which inbox item, and who has completed which — live from reducer state so
   * the global tasks drawer shows the same answer on every route rather than each screen keeping
   * its own.
   *
   * ⚠️ **Exposed READ-ONLY, and the distinction between the two maps is a safety property, not a
   * naming choice.** Every category in `INBOX_CATEGORIES` is classified `kind: "fact"` by owner
   * ruling, so nothing is completable today: an acknowledgement records that a human has seen a
   * live clinical or legal fact and is on it, and **never removes the row or marks it resolved**.
   * The completion map exists because the machinery does, not because anything currently uses it.
   * **The gate is the reducer's own refusal in `COMPLETE_INBOX_ITEM`** — a component reading these
   * maps is displaying a decision, never making one.
   */
  inboxAcknowledgements: WardFlowState["inboxAcknowledgements"];
  inboxCompletions: WardFlowState["inboxCompletions"];
  /** Stream A, 9 Oct 2026: inbox row ownership and snooze histories, read-only like the two above. */
  inboxOwnership: WardFlowState["inboxOwnership"];
  inboxSnoozes: WardFlowState["inboxSnoozes"];
  /** Undo records, read-only: a toast's Undo names the exact step it was offered for. */
  undoRecords?: WardFlowState["undoRecords"];
  /** Authored notices remain reducer-owned; Activity reads their existing audience and time. */
  notices: WardFlowState["notices"];
  morningRollupConfirmations: WardFlowState["morningRollupConfirmations"];
  /** The people in the beds - seeded occupants plus anyone who has ARRIVED during this session.
   *  Task 17, 2026-08-30: before this, arrival closed the movement and created no person, so a
   *  patient who reached a ward disappeared from every surface that filters to open movements. */
  /** The people. A patient exists before any referral and outlives every admission, so search can
   *  find somebody with nothing attached at all - which is the case the owner's flow turns on. */
  /** FD-23 / universal identity: resolve one explicit subject without exposing referral records,
   * destinations or history to ward-facing callers. Conflicting/missing links remain unknown. */
  resolvePatientIdentity(subject: Parameters<typeof resolveSubjectPatient>[0]): ResolvedPatientInfo;
  patients: Patient[];
  admissions: Admission[];
  now: Instant;
  /** The calendar day that `Instant` 0 falls on - local midnight of the day this session opened.
   *  An instant plus this is a real moment; an instant alone is only an offset. Screens that must
   *  say a DATE rather than a relative day read it from here so every surface agrees. */
  dayZero: Date;
  /** Which synthetic night is seeded — `ward-scenarios.ts`'s `WardScenario` — so a UI surface
   *  (`ward-demo-controls.tsx`'s scenario switch) can mark the active one without guessing it
   *  from `units` itself. */
  scenario: WardScenario;
  /** M12: whether the worked examples are on in this world (`WardFlowState.workedExamples`). */
  workedExamples: boolean;
  /** Task 5 of the audit-wiring plan, 2026-09-16: the coordinator-tunable figures (ED access
   *  target, parallel referral cap, pull hold), live from reducer state — see
   *  `WardFlowState.configuration`'s own doc comment. Read-only here; `SET_CONFIGURATION` is the
   *  only writer. */
  configuration: WardFlowState["configuration"];
  broadcastAlerts: BroadcastAlert[];
  /** Known future admissions (stream D). Optional so hand-built test contexts need not supply it. */
  plannedAdmissions?: WardFlowState["plannedAdmissions"];
  /** Advisory carer/PSP/MHAS notification records. Optional so hand-built test contexts need not supply it. */
  supportNotifications?: NonNullable<WardFlowState["supportNotifications"]>;
  /** Event log, step 1: every event dispatched this session (type, role, time, accepted, ids). */
  eventLog?: readonly EventLogEntry[];
  dispatch: WardCommandDispatch;
  focusMovementId: string | undefined;
  setFocusMovementId: Dispatch<SetStateAction<string | undefined>>;
  resetDemoState: () => void;
  /** K8: the clear-down half of `resetDemoState` (cancel a waiting save, clear the saved demo day),
   *  for a reset raised as a command. Optional so hand-built test contexts need not supply it. */
  clearDemoDeviceState?: () => void;
  /** Demo scenario files (`ward-flow-scenario-file.ts`): the whole synthetic world as a file the
   *  presenter downloads, and a loader that replaces this world with one read back from a file.
   *  Optional so hand-built test contexts need not supply them. */
  saveScenarioFile?: () => Promise<ScenarioFileBuild>;
  loadScenarioFile?: ScenarioFileLoader;
  /** False when the D-18 free-text privacy lock (or storage unavailability) has paused device saving. */
  savingOnDevice?: boolean;
  /** Shared status and error; `receivedAt` (moves every poll) comes from `useWardSharedReceivedAt()`, not here. */
  shared?: {
    enabled: boolean;
    status: WardSharedConnection["status"];
    error: string | null;
    /** D-338: History holds the newest archived records only; older ones stay in the archive. */
    archiveCutShort?: boolean;
    /** LIVE-4: the last archive read failed, so History may be behind. */
    archiveFailed?: boolean;
    /** Card 26: the signed-in account's own cover, for the start and end notes. */
    cover?: { actorId: string; held: readonly SharedCover[] };
    receivedAt?: number;
  };
  /** False when the shared workspace has switched demo controls off. Optional for test contexts. */
  demoControlsAvailable?: boolean;
  /**
   * D-229 (stress test D1a-S-1): the Demo panel's Pause holds Board time, on this device's own demo
   * only. Absent on the shared board, whose clock is the server's, and in test contexts.
   */
  boardClockPause?: { readonly paused: boolean; readonly toggle: () => void };
};

export type { WardFlowContextValue };
/** The whole value in one object. Every reader re-renders on every change and every clock tick, so
 *  screens read through `useWardFlowSelect` instead; this stays for whole-value readers and tests. */
export const WardFlowContext = createContext<WardFlowContextValue | null>(null);
export const WardFlowClockContext = createContext<Instant | null>(null);
const WardClockContext = createContext<Instant | null>(null);

export type WardFlowKey = keyof WardFlowContextValue;

/**
 * Every field of the value, each in its own context (fix list 1.2 and 7.1, 15 Oct 2026). A screen
 * that reads `movements` and `now` re-renders when either changes, and not when an acknowledgement,
 * the event log or a far-off collection changes. The compile-time check below fails if a field is
 * added to `WardFlowContextValue` without a context here.
 */
const WARD_FLOW_KEY_SET = {
  worldGeneration: true,
  sessionAdopted: true,
  captureCommandLifetime: true,
  recordWardDeparture: true,
  readDischargeRecords: true,
  openDischargeRecord: true,
  readDischargeRecord: true,
  readAuditEvents: true,
  readGovernanceAuditEvents: true,
  readAuditReviews: true,
  movements: true,
  units: true,
  referrals: true,
  wardReferralInbox: true,
  wardReferralOverrides: true,
  rejections: true,
  bedReleases: true,
  leaveBeds: true,
  refreshRequests: true,
  handoverSignOffs: true,
  repatriations: true,
  clinicalContacts: true,
  ...closingLoop.CLOSING_LOOP_CONTEXT_KEYS,
  inboxAcknowledgements: true,
  inboxCompletions: true,
  inboxOwnership: true,
  inboxSnoozes: true,
  undoRecords: true,
  notices: true,
  morningRollupConfirmations: true,
  resolvePatientIdentity: true,
  patients: true,
  admissions: true,
  now: true,
  dayZero: true,
  scenario: true,
  workedExamples: true,
  configuration: true,
  broadcastAlerts: true,
  plannedAdmissions: true,
  supportNotifications: true,
  eventLog: true,
  dispatch: true,
  focusMovementId: true,
  setFocusMovementId: true,
  resetDemoState: true,
  clearDemoDeviceState: true,
  saveScenarioFile: true,
  loadScenarioFile: true,
  savingOnDevice: true,
  demoControlsAvailable: true,
  boardClockPause: true,
  shared: true,
} as const satisfies Record<WardFlowKey, true>;
const WARD_FLOW_KEYS = Object.keys(WARD_FLOW_KEY_SET) as WardFlowKey[];

/** Marks a field context with no provider above it, as distinct from a field whose value is undefined. */
const NO_WARD_FLOW_PROVIDER: unique symbol = Symbol("no-ward-flow-provider");
type WardFlowFieldContexts = { [K in WardFlowKey]: Context<WardFlowContextValue[K] | typeof NO_WARD_FLOW_PROVIDER> };
const WARD_FLOW_FIELD_CONTEXTS = Object.fromEntries(
  WARD_FLOW_KEYS.map((key) => {
    const context = createContext<unknown>(NO_WARD_FLOW_PROVIDER);
    context.displayName = `WardFlow.${key}`;
    return [key, context];
  }),
) as unknown as WardFlowFieldContexts;

/** Provides each field of `value` through its own context, around `children`. */
function WardFlowFieldProviders({ value, children }: { value: WardFlowContextValue; children: ReactNode }) {
  let tree = children;
  for (const key of WARD_FLOW_KEYS) {
    const FieldContext = WARD_FLOW_FIELD_CONTEXTS[key] as Context<unknown>;
    tree = <FieldContext.Provider value={value[key]}>{tree}</FieldContext.Provider>;
  }
  return tree;
}

/**
 * Replaces part of the value for one subtree, for both whole-value and field readers. A bare
 * `WardFlowContext.Provider` inside the real provider would reach only whole-value readers, so every
 * override goes through this instead (the coordinator cockpit's coordinator-role dispatch, tests).
 */
export function WardFlowOverride({ value, children }: { value: WardFlowContextValue; children: ReactNode }) {
  return (
    <WardFlowContext.Provider value={value}>
      <WardFlowFieldProviders value={value}>{children}</WardFlowFieldProviders>
    </WardFlowContext.Provider>
  );
}

function pickWardFlow<K extends WardFlowKey>(
  value: WardFlowContextValue,
  keys: readonly K[],
): Pick<WardFlowContextValue, K> {
  const picked = {} as Pick<WardFlowContextValue, K>;
  for (const key of keys) picked[key] = value[key];
  return picked;
}

/**
 * The named fields only, re-rendering when one of them changes. `null` outside any provider.
 *
 * `configuration` and `scenario` are always read as well, even when not named. The scenario points
 * the module-wide ward lookups at its network during the provider's render (`activateScenarioNetwork`),
 * which many derivations read without naming it, so every reader must still re-render when it
 * changes. `configuration` doubles as the check for a real provider. Both change rarely, so this
 * costs nothing in ordinary use.
 *
 * A hand-built `WardFlowContext.Provider` with no `WardFlowProvider` (some tests) has no field
 * contexts, so the whole value is read from it instead.
 */
export function useOptionalWardFlowSelect<K extends WardFlowKey>(
  ...keys: readonly K[]
): Pick<WardFlowContextValue, K> | null {
  if (use(WARD_FLOW_FIELD_CONTEXTS.configuration) === NO_WARD_FLOW_PROVIDER) {
    const whole = use(WardFlowContext);
    return whole ? pickWardFlow(whole, keys) : null;
  }
  use(WARD_FLOW_FIELD_CONTEXTS.scenario);
  const picked = {} as Pick<WardFlowContextValue, K>;
  for (const key of keys) picked[key] = use(WARD_FLOW_FIELD_CONTEXTS[key]) as WardFlowContextValue[K];
  return picked;
}

/** `useWardFlow()` narrowed to the named fields: `const { movements, now } = useWardFlowSelect("movements", "now")`. */
export function useWardFlowSelect<K extends WardFlowKey>(...keys: readonly K[]): Pick<WardFlowContextValue, K> {
  const picked = useOptionalWardFlowSelect(...keys);
  if (!picked) throw new Error("useWardFlow must be used within WardFlowProvider.");
  return picked;
}

// `use`, not `useContext`, so a reader that finds the first clock never subscribes to the next
// context, in particular never to the whole `WardFlowContext` and its every change.
export function useWardClock(fallback?: Instant): Instant {
  const clock = use(WardClockContext);
  if (clock !== null) return clock;
  const flowClock = use(WardFlowClockContext);
  if (flowClock !== null) return flowClock;
  const wardFlow = use(WardFlowContext);
  if (wardFlow) return wardFlow.now;
  if (fallback !== undefined) return fallback;
  throw new Error("useWardClock must be used within WardFlowProvider.");
}

const EMPTY_ARRAY = Object.freeze([]) as never[];

type WardFlowProviderProps = {
  /** An outer workspace host owns this one connection; never start a second poller. */
  sharedConnection?: WardSharedConnection;
  children: ReactNode;
  /**
   * Pins the clock at this instant and stops it from ticking. Tests and any deterministic
   * render (screenshots, contract walks) pass this; the live app omits it so the clock takes its
   * baseline from the wall clock once at mount, re-renders at the top of each minute
   * (`useWardMinuteTick`), and each render measures the minutes since that baseline.
   */
  initialNow?: Instant;
  /** Perth midnight captured by the server layout, reused by the client's first render. Epoch ms
   *  keeps the boundary serialisable. Client-only/test mounts can omit it. */
  initialDayZero?: number;
};

export { clearWardFlowDemoState, WARD_FLOW_DEMO_STORAGE_KEY };
export { WARD_FLOW_TEXT_SAFE_EVENT_TYPES, WARD_FLOW_TYPED_TEXT_EVENT_TYPES, findWardFlowEventTypeCoverageGaps };
export type { AssertNever, UnreviewedStringOrUnknownKeys };

/**
 * 🔴 **THE WALL CLOCK IS READ AFTER MOUNT, NOT DURING RENDER — BECAUSE A `useState` INITIALISER
 * RUNS TWICE AND THE TWO RUNS ARE ON DIFFERENT MACHINES.**
 *
 * Found 2026-09-06 by opening a ward page and reading the console. React reported *"Hydration
 * failed because the server rendered text…"* on `/bedchart/board/rph-adult-secure`.
 * Measured, not inferred — the same URL, fetched server-side and compared with the live DOM:
 *
 *     server HTML   As at <!-- -->01:17
 *     browser DOM   As at 01:16
 *
 * `useState(() => wallClockNow() - NOW_ANCHOR)` runs once during SSR and again during hydration.
 * Any minute boundary between the two makes the offset differ by one — and that offset feeds
 * `seedWardFlowStateAt`, which is `shiftInstants(seed, offset)`, so **every instant in the whole
 * seeded world moves at once**. That is why React sees a text mismatch rather than one stale clock.
 *
 * ⚠️ **NOTHING CAUGHT IT, AND THE REASON IS WORTH MORE THAN THE BUG.** jsdom component tests never
 * server-render, so no component suite could have seen a hydration mismatch however it renders.
 *
 * 🔴 **CORRECTED 2026-09-07 — this paragraph used to say "Every ward test passes `initialNow`", and
 * that is FALSE.** Measured from the tree, not recalled: 236 provider render sites under `tests/`,
 * of which **20 pass no `initialNow` at all**, across 14 files. Two of those are deliberate and must
 * STAY unpinned — `ward-flow-provider.dom.test.tsx` and `ward-out-of-area-live-state.dom.test.tsx`
 * mock the clock functions instead, and the latter says so in as many words: *"No `initialNow` on
 * the provider either — that is the point."* Pinning either would delete the property it exists to
 * test. **The remaining 18 sites, across 12 files, are unpinned by omission with no clock control of
 * any kind** — for those the effect below does NOT return, the world re-seeds at the real wall-clock
 * offset, and the minute tick is installed.
 *
 * ⚠️ **Whether any of the 18 actually varies run to run is UNMEASURED.** A timezone probe was
 * attempted and its own control showed `TZ` is ignored by Node on this machine, so it proved
 * nothing and is not evidence either way. Do not cite it; do not cite its absence either.
 *
 * ⚠️ **The conclusion above survives, but the premise did not — and the premise travelled.** Nothing
 * caught the hydration bug because of the SSR half, which holds for pinned and unpinned suites
 * alike. The pinning half was repeated as *"every DOM suite pins `initialNow`"* in a handover on
 * 2026-09-07 and reasoned from, to conclude that a whole class of clock-advance defect was
 * unreachable. It is reachable and merely unasserted, which is a weaker and far more fixable
 * position. **A scope sentence written wider than it was checked is the same defect this programme
 * exists to catch, committed in a comment instead of on a screen.**
 *
 * ⚠️ **IT IS INTERMITTENT, NOT CONSTANT.** Roughly the SSR-to-hydration gap over sixty seconds, so
 * it gets likelier the slower the render. One reproduction with both values captured; four clean
 * loads afterwards. An earlier reading of "every route, every load" was the browser console buffer
 * accumulating across in-tab navigations — every later route was showing the board's error.
 *
 * **What this does.** The first render — server, and the client's hydration render — uses offset
 * zero: the frozen 10:42 night the fixture was authored against, which is exactly what every test
 * already renders, so the first paint is a coherent board rather than a placeholder. A mount effect
 * then reads the wall clock once and hands it to `WardFlowWorld`, which restores any saved session
 * through its reducer without remounting. **A state update after hydration is not a hydration mismatch** —
 * React compares only the first client render against the server HTML.
 *
 * 🔴 **`suppressHydrationWarning` WOULD HAVE BEEN THE WORST OF THE OPTIONS AND IS RECORDED HERE SO
 * NOBODY REACHES FOR IT.** It silences the warning while the server and the client go on showing
 * genuinely different figures, on a board about beds. The warning is the only thing that would say
 * so.
 *
 * The server layout supplies `initialDayZero` so calendar dates also match across hydration,
 * including Perth midnight. After hydration the same clock-adoption effect captures the client's
 * opening day; local restore still refuses yesterday's save. The opening day then stays fixed for
 * this session, and a shared snapshot's own day remains authoritative.
 */
export function WardFlowProvider(props: WardFlowProviderProps) {
  return props.sharedConnection ? (
    <WardFlowConnection {...props} shared={props.sharedConnection} />
  ) : (
    <WardFlowOwnConnection {...props} />
  );
}
function WardFlowOwnConnection(props: WardFlowProviderProps) {
  const shared = useWardShared(
    props.initialNow === undefined && process.env.NEXT_PUBLIC_WARD_SHARED_ENABLED === "true",
  );
  return <WardFlowConnection {...props} shared={shared} />;
}
function WardFlowConnection({ shared, ...props }: WardFlowProviderProps & { shared: WardSharedConnection }) {
  const training = useTrainingRuntime(shared); // feature 47: local-only connection, keyed so Stop discards it
  const access = parseStoredAccess(JSON.stringify(shared.access ?? null));
  if (shared.enabled && (!shared.signedIn || !shared.snapshot || !access || access.role === "executive")) {
    return (
      <WardSharedAccess connection={shared}>
        {/* Signed in and the first read not settled: say it is loading, not unavailable (31 Oct 2026). */}
        {access?.role === "executive" ? <ExecutiveWorkspacePending loading={shared.connecting === true} /> : null}
      </WardSharedAccess>
    );
  }
  const identity = shared.enabled
    ? JSON.stringify([shared.actorId, shared.workingAs, shared.snapshot?.accessContext])
    : "local";
  const runtime = <WardFlowRuntime key={training ? "training" : identity} {...props} shared={training ?? shared} />;
  return shared.enabled && access ? (
    <WardShellAuthorityProvider access={access}>{runtime}</WardShellAuthorityProvider>
  ) : (
    runtime
  );
}
function WardFlowRuntime({
  children,
  initialNow,
  initialDayZero,
  shared,
}: WardFlowProviderProps & { shared: WardSharedConnection }) {
  useEffect(() => {
    clearLegacySessionDrafts();
  }, []);
  /**
   * `null` until the mount effect below runs. While null, the world is the deterministic anchor
   * night — identical on the server and in the hydration render, which is the whole point.
   *
   * A pinned `initialNow` never defers: it is already deterministic, and every existing suite
   * renders through this branch unchanged.
   */
  const [adopted, setAdopted] = useState<{ mountedAtAbsolute: number; dayZero: Date } | null>(null);

  useEffect(() => {
    if (initialNow !== undefined) return; // pinned: never touch the wall clock
    /*
     * ⚠️ **`react-hooks/set-state-in-effect` IS DISABLED HERE ON PURPOSE, AND THE RULE IS RIGHT
     * ABOUT ALMOST EVERY OTHER EFFECT IN THIS TREE**: a `setState` in an effect is usually state
     * that could be derived during render. **Here deriving it during render is the DEFECT.** Server
     * and client disagree about the wall clock by construction, so reading it during render made
     * every ward route able to fail hydration. Adoption must happen after the first paint.
     * One extra render per mount. If the clock becomes deterministic, delete the effect, not this.
     * In a transition, so code-split panels keep their server-drawn content until their code loads:
     * an urgent update blanked them and the phone Home jumped (design re-score DR-03).
     */
    const adopt = () => {
      const next = { mountedAtAbsolute: absoluteWallClockMinutes(), dayZero: demoDayZero(new Date()) };
      startTransition(() => setAdopted(next));
    };
    return whenStreamRevealed(adopt); // not while the streamed page is pending: React would duplicate it
  }, [initialNow]);

  /*
   * 🔴 **DETERMINISM FIX — the live demo no longer adopts the wall clock's minute of day.** Before
   * this, `anchorOffsetMinutes` was `wallClockNow() - NOW_ANCHOR`, so the seeded world remounted
   * onto the real wall clock and "Board time" flipped non-deterministically between the pinned demo
   * anchor (10:42) and whatever the machine's clock read (e.g. 22:45). The live demo now keeps
   * `anchorOffsetMinutes` at 0, so `now = NOW_ANCHOR + elapsed` — it ticks forward in REAL TIME from
   * the scenario anchor instead of jumping to the wall clock. Only a pinned `initialNow` (tests,
   * screenshots, contract walks) sets a non-zero offset, and that path is unchanged. `adopted` above
   * carries `mountedAtAbsolute` (the elapsed baseline) and the client's opening calendar day,
   * never an anchor offset.
   */
  const anchorOffsetMinutes = initialNow !== undefined ? initialNow - NOW_ANCHOR : 0;

  /**
   * 🔴 **NO `key` HERE — ADOPTION NO LONGER REMOUNTS THE TREE (open item 5, 3 Oct 2026).** Until
   * then this element was keyed `adopted !== null ? "live" : "pinned"`, so the mount effect above
   * flipped the key and React threw away and rebuilt the WHOLE layout (rail, bar, every screen) about
   * a second after load. PR #31 measured it: the server-rendered shell was replaced by a fresh copy,
   * so a click or a half-typed entry landing in that window went to a node about to be discarded.
   * The only reason for the remount was to re-run `useReducer`'s initialiser so a saved session
   * could be restored after hydration. `WardFlowWorld` now does that restore in its own mount
   * effect, through a private reducer action. A first visit, or a reload with nothing changed, keeps
   * every node. Only a reload of a day that was actually changed remounts the screens (not the
   * provider), because screens seed one-time drafts from provider data and must reseed from the
   * restored day; that is the same remount as before, now confined to the case that needs it.
   */
  return (
    <WardFlowWorld
      anchorOffsetMinutes={anchorOffsetMinutes}
      mountedAtAbsolute={adopted?.mountedAtAbsolute ?? null}
      initialNow={initialNow}
      initialDayZero={initialDayZero}
      adoptedDayZero={adopted?.dayZero ?? null}
      shared={shared}
    >
      {children}
    </WardFlowWorld>
  );
}

function WardFlowWorld({
  children,
  initialNow,
  initialDayZero,
  adoptedDayZero,
  anchorOffsetMinutes,
  mountedAtAbsolute,
  shared,
}: WardFlowProviderProps & {
  anchorOffsetMinutes: number;
  mountedAtAbsolute: number | null;
  adoptedDayZero: Date | null;
  shared: WardSharedConnection;
}) {
  // Feature 47: a training world is memory only, never restored, saved on this device or sent to another tab.
  const training = trainingOf(shared);
  const inTraining = training !== undefined;
  const ownDevice = !shared.enabled && !inTraining;
  /**
   * How far the demo's day sits from the day the fixture was authored on. Read ONCE, at mount, so
   * every instant the app shows moves together; re-reading it per render would let the seed and the
   * clock drift apart between two renders of the same screen.
   *
   * Zero on the pinned path. A deterministic render (tests, screenshots, contract walks) keeps the
   * frozen 10:42 night the fixture was measured against, which is what lets 53 test files assert
   * against it without depending on the hour the suite happens to run.
   */
  //
  // 🔴 THIS READ `initialNow !== undefined ? 0 : …` UNTIL 2026-08-30 — the prop was accepted and its
  // VALUE was never used, here or anywhere else. All three reads of it were `!== undefined`, so a
  // caller pinning the clock to any instant other than `NOW_ANCHOR` silently got `NOW_ANCHOR`.
  // Nothing was wrong the day it was found: all ~85 call sites pass `NOW_ANCHOR` or
  // `WARD_ADMISSIONS_ANCHOR`, and both constants are `10 * 60 + 42`. The seed-default class with the
  // trigger not yet pulled. Reported by Ward Referrals.
  //
  /**
   * The moment this session opened, and the day 0 that every `Instant` counts from. Captured once:
   * two components deriving it separately would disagree across midnight, which is the
   * two-clocks-on-one-card failure a layer down.
   *
   * ISSUE-P1-83 defect 3b: the adoption effect uses today's `dayZero` to validate a saved day.
   *
   * A lazy `useState` initialiser captures the date once per mount without reading refs
   * during render (`react-hooks/refs`, 2026-09-17).
   */
  // The server's calendar is used through hydration; the client opening day is adopted once
  // afterwards, alongside mountedAtAbsolute, before any local restore/save is allowed.
  const [firstDayZero] = useState<Date>(() =>
    initialDayZero === undefined ? demoDayZero(new Date()) : new Date(initialDayZero),
  );
  const localDayZero = adoptedDayZero ?? firstDayZero;
  const [localStartedAt] = useState(() => new Date().toISOString());
  // Key on the primitive dayZero string, not the snapshot object: SharedWorkspaceClient.adopt
  // publishes a fresh snapshot every 3s even when the revision is unchanged, and dayZero feeds
  // the context value memo — so object identity would re-render every consumer every poll.
  const sharedDayZero = shared.snapshot?.payload.dayZero;
  const dayZero = useMemo(
    () => (sharedDayZero ? new Date(sharedDayZero) : localDayZero),
    [sharedDayZero, localDayZero],
  );
  // `trackWardFlowTypedTextDispatch` is a plain top-level function — pure, no closure over any
  // per-mount ref — so it can be passed directly; its own identity being stable or not is
  // irrelevant to `useReducer`, which always calls whatever function is currently passed. Pinned
  // and live `now` take the same shape — the offset is *the now we want* minus the anchor, wherever
  // that now came from. `initialNow === NOW_ANCHOR` is offset zero, which is exactly the old
  // behaviour, which is why no existing suite moves.
  const [container, dispatchContainer] = useReducer(
    wardFlowContainerReducer,
    anchorOffsetMinutes,
    // A pinned `now` never reads a saved session, so it starts adopted and holds no replay queue.
    (offset): WardFlowContainer => {
      if (shared.enabled) {
        if (!shared.snapshot) throw new Error("An authenticated workspace requires its validated scoped snapshot.");
        const world = shared.snapshot.payload.state;
        syncWorldGlobals(world);
        return {
          world,
          sharedRevision: shared.snapshot.revision,
          sharedAccessContext: shared.snapshot.accessContext,
          typedTextSeen: true,
          restoredElapsed: 0,
          sessionAdopted: true,
          sessionRestored: true,
          eventLog: [],
        };
      }
      const world = seedWardFlowStateAt(offset, "standard", { dayZero: firstDayZero });
      syncWorldGlobals(world);
      return {
        world,
        typedTextSeen: false,
        restoredElapsed: 0,
        sessionAdopted: initialNow !== undefined || inTraining,
      };
    },
  );
  // Scope changes must be visible in this render, before the adoption effect copies the new desk.
  const state = shared.enabled && shared.snapshot ? shared.snapshot.payload.state : container.world;
  const { enabled: sharedEnabled, dispatch: dispatchShared } = shared;
  const broadcastInstanceIdRef = useRef("");
  const lastAdoptedBroadcastWorldRef = useRef<WardFlowState | null>(null);
  // Saving is not a concurrency boundary: once this tab owns a day, peer snapshots
  // cannot replace it. Untouched tabs may still follow another open tab.
  const ownsLocalDayRef = useRef(false);
  // Design audit DA-01: true while this tab is on the untouched seed day (`useOpenTabsDay`).
  const freshSeedRef = useRef(true);
  // Local commands complete before persistence; the stable getter reports actual device durability.
  const commandsRef = useRef<LocalCommandState>({ world: state, sequence: 0, early: new Map(), active: true });
  useLocalCommandCompletion(commandsRef, state, container.earlyOutcomes, Boolean(container.sessionAdopted));
  const accessLifetime = useRef({ context: container.sharedAccessContext, epoch: 0 });
  useLayoutEffect(() => {
    if (accessLifetime.current.context !== container.sharedAccessContext) {
      accessLifetime.current = { context: container.sharedAccessContext, epoch: accessLifetime.current.epoch + 1 };
    }
  }, [container.sharedAccessContext]);
  const captureCommandLifetime = useCallback(() => {
    const generation = commandsRef.current.world.worldGeneration;
    const accessEpoch = accessLifetime.current.epoch;
    return () =>
      commandsRef.current.active &&
      commandsRef.current.world.worldGeneration === generation &&
      accessLifetime.current.epoch === accessEpoch;
  }, []);
  const savesOnDeviceRef = useRef(false);
  const localReplacementSequence = useRef(0);
  const savesOnDevice = useCallback(() => savesOnDeviceRef.current, []);
  // Screens dispatch only `WardFlowEvent`s; the file-load action stays internal to this provider.
  const dispatchLocal = useCallback(
    (event: WardFlowEvent): WardCommandOutcome | Promise<WardCommandOutcome> => {
      if (
        event.type === "ACKNOWLEDGE_INBOX_ITEM" ||
        event.type === "TAKE_INBOX_ITEM_OWNERSHIP" ||
        event.type === "RELEASE_INBOX_ITEM_OWNERSHIP" ||
        event.type === "UNSNOOZE_INBOX_ITEM"
      )
        event = { ...event, dayZeroMs: dayZero.getTime() };
      // Acceptance precedes durability: only an actual device write may mark this command saved.
      savesOnDeviceRef.current = false;
      if (event.type === "RESET_SCENARIO" || event.type === "SET_SCENARIO") localReplacementSequence.current += 1;
      ownsLocalDayRef.current = true;
      freshSeedRef.current = false;
      const commandId = `local-${++commandsRef.current.sequence}`;
      if (!container.sessionAdopted) {
        const queuedEvent = { ...event } as WardFlowEvent;
        const completion = new Promise<WardCommandOutcome>((resolve) =>
          commandsRef.current.early.set(queuedEvent, (outcome) =>
            resolve({
              commandId,
              ...outcome,
              isCurrent: () =>
                commandsRef.current.active && commandsRef.current.world.worldGeneration === outcome.generation,
            }),
          ),
        );
        dispatchContainer(queuedEvent);
        return completion;
      }
      const before = commandsRef.current.world;
      const next = wardFlowReducer(before, event);
      // Feature 47: a training reset keeps the real world's stored drafts and browser session.
      if (before.worldGeneration !== next.worldGeneration)
        (inTraining ? clearReferralDraftMemory : clearReferralDraftSession)();
      commandsRef.current.world = next;
      dispatchContainer(event);
      if (!inTraining) broadcastDispatchEvent(event.type, getOrCreateBroadcastInstanceId(broadcastInstanceIdRef));
      return {
        commandId,
        ...localCommandOutcome(
          before,
          next,
          () => commandsRef.current.active && commandsRef.current.world.worldGeneration === next.worldGeneration,
          event,
        ),
      };
    },
    [dispatchContainer, container.sessionAdopted, inTraining, dayZero],
  );
  // THE ROUTING POINT. Training always dispatches locally, even if a shared connection is enabled.
  const dispatch = useSliceGatedDispatch(
    useDeskStampedDispatch(dispatchLocal), // D-222: every local change names the session desk
    sharedEnabled && !inTraining ? dispatchShared : null,
    commandsRef,
    captureCommandLifetime,
  );
  // Every ward lookup follows the scenario on screen (`ward-scenarios.ts`). Synchronised in
  // `useLayoutEffect` (as well as reducer state transitions) so the component render body stays pure.
  useLayoutEffect(() => {
    syncWorldGlobals(state);
  }, [state]);
  useLayoutEffect(() => {
    if (container.sessionAdopted)
      setDraftScenarioScope(`${inTraining ? "training/" : ""}${state.scenario}/${state.worldGeneration}`);
  }, [state.scenario, state.worldGeneration, container.sessionAdopted, inTraining]);
  // Monotonic across reducer resets; remount destroys the allocator and consumer subtree together.
  // Audit finding ISSUE-P1-83, defect 3c: seeded from the restored (or freshly-seeded) state's own
  // audit log rather than always 0 — see `nextOpenRequestSequence`'s own doc comment for why
  // restarting at 0 after a restore is a replay-collision waiting to happen. `useRef`'s argument is
  // only ever consulted on this component's first render, so recomputing it here costs nothing on
  // every later render and stays correct exactly once, which is the only time it matters.
  const openRequestSequence = useRef(nextOpenRequestSequence(state.auditEvents));

  /**
   * Minutes since the epoch at mount, carrying the DATE and not only the time of day.
   *
   * This is what removed the midnight workaround rather than improving it. `wallClockNow()` returns
   * 0-1439, so two readings cannot say how many days apart they are: the old code assumed a negative
   * difference meant exactly one rollover, which held only because it re-read every thirty seconds,
   * and needed a running accumulator so a session spanning several midnights did not reset to zero.
   * An absolute count makes elapsed time a plain subtraction that is correct over any span, and the
   * whole class of bug disappears rather than being handled.
   */
  // Board and event callers share one minute tick (`useWardMinuteTick`). A separate board-only clock left
  // event callers recording the time of the last unrelated state change.
  // A pinned `initialNow` (tests, deterministic renders) never touches the wall clock, and neither
  // does the render before the mount effect has adopted it — `mountedAtAbsolute` is null until then,
  // and reading the clock against a null baseline is exactly the non-determinism this split removes.
  const deviceElapsed =
    initialNow !== undefined || mountedAtAbsolute === null ? 0 : absoluteWallClockMinutes() - mountedAtAbsolute;
  // Time audit C1 (13 Nov 2026): a device clock set back while the page is open holds the board at
  // the furthest minute it has shown until the device catches up, as the shared clock reads a set-back
  // clock as no time passed. Before, the board ran backwards, a later action was stamped before an
  // earlier one, and the restore guard (`ward-flow-demo-restore.ts`) then refused the whole saved day.
  const [elapsedHighWater, setElapsedHighWater] = useState(0);
  const elapsed = Math.max(elapsedHighWater, deviceElapsed);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- records the furthest minute shown, read from the device clock in render
    if (elapsed > elapsedHighWater) setElapsedHighWater(elapsed);
  }, [elapsed, elapsedHighWater]);

  // L1 (mechanics and clock audit, 14 Nov 2026): the shared board counts from the server's own time
  // in its last answer and never shows a minute earlier than it already showed (`anchorSharedBoard`).
  // Read beside `elapsed`, so the compiled render reads the device clock each time, as it does there.
  const deviceMs = initialNow !== undefined || mountedAtAbsolute === null ? null : deviceClockMs();
  const boardClock = shared.enabled ? shared.boardClock : undefined;
  // D-229 (stress test D1a-S-1, Josh 14 Nov 2026): the Demo panel's Pause holds Board time on this
  // device's demo. The pause keeps the board minute less any +15 min/+1 hour steps, so those still
  // move the clock while it is paused. It holds only the day it was taken on: Reset, a loaded file
  // or a restored save (a new generation or elapsed baseline) ends it (see the layout effect below).
  // A reload ends it too.
  const [boardPause, setBoardPause] = useState<{
    base: number;
    elapsed: number;
    generation: number;
    restoredElapsed: number;
  } | null>(null);
  const heldPause =
    !shared.enabled &&
    boardPause !== null &&
    boardPause.generation === state.worldGeneration &&
    boardPause.restoredElapsed === container.restoredElapsed
      ? boardPause
      : null;
  const now =
    shared.enabled && shared.snapshot
      ? boardClock && deviceMs !== null
        ? anchoredBoardNow(boardClock, deviceMs)
        : sharedBoardNow(shared.snapshot.now, shared.receivedAt)
      : heldPause
        ? heldPause.base + state.clockOffsetMinutes
        : NOW_ANCHOR + anchorOffsetMinutes + container.restoredElapsed + elapsed + state.clockOffsetMinutes;
  // The toggle reads the latest render through a ref, so it stays one function for the session.
  const boardPauseInputs = useRef({ heldPause, elapsed, now, state, container, shared: shared.enabled });
  useEffect(() => {
    boardPauseInputs.current = { heldPause, elapsed, now, state, container, shared: shared.enabled };
  });
  const toggleBoardPause = useCallback(() => {
    const inputs = boardPauseInputs.current;
    if (inputs.shared) return;
    if (inputs.heldPause) {
      // Resume carries on from the paused minute: the minutes spent paused leave the elapsed term.
      dispatchContainer({
        type: "RESUME_BOARD_CLOCK_INTERNAL",
        pausedMinutes: inputs.elapsed - inputs.heldPause.elapsed,
      });
      setBoardPause(null);
      return;
    }
    setBoardPause({
      base: inputs.now - inputs.state.clockOffsetMinutes,
      elapsed: inputs.elapsed,
      generation: inputs.state.worldGeneration,
      restoredElapsed: inputs.container.restoredElapsed,
    });
  }, [dispatchContainer, setBoardPause]);
  // Reset or a scenario card taken while paused builds its day at the paused minute, so the pause
  // ends with its minutes taken off the clock, as Resume does; the new day then starts where the
  // board stood. A loaded file or a restored save sets its own clock, so nothing is taken off then.
  useLayoutEffect(() => {
    if (boardPause === null || heldPause !== null) return;
    if (boardPause.restoredElapsed === container.restoredElapsed && !shared.enabled)
      dispatchContainer({ type: "RESUME_BOARD_CLOCK_INTERNAL", pausedMinutes: elapsed - boardPause.elapsed });
    // eslint-disable-next-line react-hooks/set-state-in-effect -- ends a pause the new day no longer holds
    setBoardPause(null);
  }, [boardPause, heldPause, container.restoredElapsed, shared.enabled, elapsed]);
  const boardPaused = heldPause !== null;
  const boardClockPause = useMemo(
    () => (shared.enabled ? undefined : { paused: boardPaused, toggle: toggleBoardPause }),
    [shared.enabled, boardPaused, toggleBoardPause],
  );

  const nowRef = useRef(now);
  useEffect(() => {
    nowRef.current = now;
  }, [now]);
  const elapsedRef = useRef(elapsed);
  // The device's own reading goes into a save beside the board minute, so a reload measures time
  // away on the device clock (C1): the board may be ahead of it after a set-back, never behind.
  const deviceElapsedRef = useRef(deviceElapsed);
  useEffect(() => {
    elapsedRef.current = elapsed;
    deviceElapsedRef.current = deviceElapsed;
  }, [elapsed, deviceElapsed]);

  const [, setTick] = useState(0);
  useEffect(() => {
    if (!shared.enabled) return;
    // The connection host unmounts this branch when access/snapshot is absent. It must never
    // replace an authenticated workspace with a seeded local demonstration while that happens.
    if (!shared.snapshot) return;
    const snapshot = shared.snapshot;
    openRequestSequence.current = Math.max(
      openRequestSequence.current,
      nextOpenRequestSequence(snapshot.payload.state.auditEvents),
    );
    dispatchContainer({
      type: "ADOPT_SAVED_SESSION",
      [ADOPT_SESSION]: (current) =>
        // Grants and cover change the scoped payload without changing the clinical revision.
        // A clock-only poll preserves the state reference, so it still skips adoption.
        current.sharedRevision === snapshot.revision &&
        current.world === snapshot.payload.state &&
        current.sharedAccessContext === snapshot.accessContext
          ? current
          : {
              ...current,
              world: snapshot.payload.state,
              sharedRevision: snapshot.revision,
              sharedAccessContext: snapshot.accessContext,
              sessionAdopted: true,
              sessionRestored: true,
              typedTextSeen: true,
              preAdoptionEvents: undefined,
              recoveryNotice: undefined,
            },
    });
  }, [shared.enabled, shared.snapshot, anchorOffsetMinutes]);

  // L1: in shared mode the tick lands when the server's minute turns, not this device's.
  useWardMinuteTick(
    initialNow === undefined && mountedAtAbsolute !== null,
    setTick,
    boardClock ? boardClock.at - boardClock.ms : 0,
  );

  useEffect(() => {
    if (inTraining || typeof window === "undefined" || typeof window.BroadcastChannel === "undefined") return;
    const instanceId = getOrCreateBroadcastInstanceId(broadcastInstanceIdRef);
    // A read settling after cleanup or after a newer broadcast's read must not adopt (stale closure).
    const reads = { live: true, latest: 0 };
    try {
      const channel = new BroadcastChannel("ward-flow-sync");
      channel.onmessage = (messageEvent) => {
        if (
          initialNow !== undefined ||
          messageEvent.data?.type !== "WARD_FLOW_DISPATCH" ||
          !messageEvent.data.payload
        ) {
          return;
        }
        if (messageEvent.data?.type === "WARD_FLOW_DISPATCH") {
          if (messageEvent.data.senderId && messageEvent.data.senderId === instanceId) {
            return;
          }
          if (!shared.enabled && !ownsLocalDayRef.current) {
            const rawPayload = typeof messageEvent.data.payload === "string" ? messageEvent.data.payload : undefined;
            const referenceAbsolute = Math.max(mountedAtAbsolute ?? 0, absoluteWallClockMinutes());
            const read = ++reads.latest;
            void readDemoStateLater(dayZero, referenceAbsolute, rawPayload).then(({ saved }) => {
              if (!reads.live || read !== reads.latest || !saved || ownsLocalDayRef.current) return;
              openRequestSequence.current = Math.max(
                openRequestSequence.current,
                nextOpenRequestSequence(saved.state.auditEvents),
              );
              lastAdoptedBroadcastWorldRef.current = saved.state;
              // Read before the updater, which may run twice and clears the ref the first time.
              const firstAdoption = freshSeedRef.current;
              dispatchContainer({
                type: "ADOPT_SAVED_SESSION",
                [ADOPT_SESSION]: (current) => {
                  if (current.typedTextSeen || !current.sessionAdopted) return current;
                  const baseMounted = mountedAtAbsolute ?? saved.savedAtAbsolute;
                  const restoredElapsed =
                    saved.now - NOW_ANCHOR - saved.state.clockOffsetMinutes + baseMounted - saved.savedAtAbsolute;
                  const isSameWorld =
                    !worldsCertainlyDiffer(saved.state, current.world) &&
                    JSON.stringify(saved.state) === JSON.stringify({ ...current.world, rejections: [] });
                  if (isSameWorld) {
                    return current;
                  }
                  freshSeedRef.current = false; // only once accepted: a refused day leaves the seed (DA-01)
                  return {
                    ...current,
                    // NB-08: the new tab's first day from another tab is said, never silent.
                    ...(firstAdoption ? { recoveryNotice: BROUGHT_UP_TO_DATE_NOTICE, recoveryNoticeQuiet: false } : {}),
                    world: saved.state,
                    restoredElapsed,
                    sessionAdopted: true,
                    // As an ordinary restore does, so screens keyed on the seed day start from this world.
                    sessionRestored: true,
                    preAdoptionEvents: undefined,
                  };
                },
              });
            });
          }
          // Review finding 13: no clock refresh per message. An adopted day re-renders through its own
          // dispatch; a tab that keeps its own day has nothing new to show.
        }
      };
      return () => {
        reads.live = false;
        channel.close();
      };
    } catch {
      return undefined;
    }
  }, [dayZero, mountedAtAbsolute, initialNow, shared.enabled, inTraining]);
  const [storageUnavailable, setStorageUnavailable] = useState(false);
  // The world generation whose typed-text copy could not be made safely, or "loaded" to re-run the
  // save once the copy's code arrives.
  const [deviceCopyCheck, setDeviceCopyCheck] = useState<number | "loaded" | null>(null);
  const typedTextLocked = container.typedTextSeen && deviceCopyCheck === state.worldGeneration;
  // A4-02 (13 Nov 2026): the copy's code failed to load (offline, server away). Saving pauses and the
  // "not saved" note shows, but it is not stopped for the day: the next save attempt and the
  // connection's return load it again (`useTypedTextScrubRetry`).
  const [typedTextCopyLoadFailed, setTypedTextCopyLoadFailed] = useState(false);
  const typedTextCopyLoaded = useCallback(() => {
    setTypedTextCopyLoadFailed(false);
    setDeviceCopyCheck("loaded");
  }, []);
  useTypedTextScrubRetry(typedTextCopyLoadFailed && !!container.typedTextSeen, typedTextCopyLoaded);
  // Local saving runs only in the unpinned local demonstration, until storage fails or a typed-text
  // copy cannot be made safely. Shared mode does not save actions on this device.
  const savingOnDevice =
    ownDevice &&
    initialNow === undefined &&
    !typedTextLocked &&
    !storageUnavailable &&
    !(typedTextCopyLoadFailed && container.typedTextSeen);
  const demoControlsAvailable = !shared.enabled || shared.snapshot?.demoControls !== false;
  useEffect(() => {
    if (!savingOnDevice) savesOnDeviceRef.current = false;
  }, [savingOnDevice, state]);

  // The device save runs when the browser is idle (review finding 23); it is flushed before leaving.
  const deviceSave = useDeferredDeviceSave();
  useOpenTabsDay(
    savingOnDevice && !!container.sessionAdopted,
    freshSeedRef,
    broadcastInstanceIdRef,
    ownsLocalDayRef,
    deviceSave.flush,
  );
  // Protect accepted local work until its device write, including safe-copy loading or failure.
  useEffect(() => {
    if (!ownDevice || initialNow !== undefined) return;
    const warn = (event: BeforeUnloadEvent) => {
      deviceSave.flush();
      if (!ownsLocalDayRef.current || savesOnDeviceRef.current) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [ownDevice, initialNow, deviceSave]);

  // FR-24: half-filled forms and unread refusals also ask before the page closes. Loaded after first paint.
  useEffect(() => {
    let stop: (() => void) | undefined;
    let left = false;
    void import("./unsaved-form-warning").then(
      ({ watchUnsavedForms }) => {
        if (!left) stop = watchUnsavedForms();
      },
      () => {},
    );
    return () => {
      left = true;
      stop?.();
    };
  }, []);

  /**
   * Restores a saved same-day session once the mount effect in `WardFlowProvider` has supplied
   * `mountedAtAbsolute`. The restored state arrives through the reducer. The screens are re-keyed
   * (remounted) once only when the restored day differs from the seed — see the `Fragment` key in
   * the render below; a first visit or an unchanged reload keeps every node. Runs once per mount;
   * `sessionAdopted` gates the storage write below until it has run. The read loads on demand.
   */
  const demoRead = useDemoStateRead(ownDevice && initialNow === undefined, dayZero, mountedAtAbsolute);
  // CS3-17: a click or key press before the saved day is adopted may have opened a panel, which the
  // re-key below closes. Noted here so the restore notice can say so (`OPEN_ITEMS_CLOSED_NOTICE`).
  // A layout effect, so it listens from the first commit, before any screen's own effects run.
  const touchedBeforeAdoption = useRef(false);
  useLayoutEffect(() => {
    if (container.sessionAdopted) return;
    const mark = () => {
      touchedBeforeAdoption.current = true;
    };
    window.addEventListener("pointerdown", mark, true);
    window.addEventListener("keydown", mark, true);
    return () => {
      window.removeEventListener("pointerdown", mark, true);
      window.removeEventListener("keydown", mark, true);
    };
  }, [container.sessionAdopted]);
  useEffect(() => {
    if (shared.enabled) return;
    if (initialNow !== undefined || mountedAtAbsolute === null || !demoRead) return;
    const { saved, recoveryNotice, quietRecoveryNotice } = demoRead;
    if (saved) {
      freshSeedRef.current = false; // a restored day is not the untouched seed (DA-01)
      // Mechanics and clock audit L8: a tab that only followed another tab's day still follows
      // after its own reload; only a day this tab worked on is its own.
      ownsLocalDayRef.current = !dayIsFollowed();
    }
    // Never move the allocator backwards: a record opened before adoption already used its number.
    if (saved)
      openRequestSequence.current = Math.max(
        openRequestSequence.current,
        nextOpenRequestSequence(saved.state.auditEvents),
      );
    // eslint-disable-next-line react-hooks/set-state-in-effect -- display the outcome of the external storage read
    if (recoveryNotice === STORAGE_UNAVAILABLE) setStorageUnavailable(true);
    const touched = touchedBeforeAdoption.current;
    // M10: the device's minute now, read here because the updater below must stay pure.
    const adoptedAtAbsolute = absoluteWallClockMinutes();
    dispatchContainer({
      type: "ADOPT_SAVED_SESSION",
      [ADOPT_SESSION]: (current) => {
        if (current.sessionAdopted) return current;
        if (saved) {
          const restoredElapsed =
            saved.now - NOW_ANCHOR - saved.state.clockOffsetMinutes + mountedAtAbsolute - saved.savedAtAbsolute;
          // A saved day identical to the seed already on screen (nothing was changed before the
          // reload) only moves the clock and keeps every node. Nothing was lost: no notice unless storage fails.
          const isSameWorld =
            !current.preAdoptionEvents?.length &&
            JSON.stringify(saved.state) === JSON.stringify({ ...current.world, rejections: [] });
          const quiet = { recoveryNotice, recoveryNoticeQuiet: true, sessionAdopted: true };
          if (isSameWorld) return { ...current, ...quiet, restoredElapsed, preAdoptionEvents: undefined };
          // Anything dispatched before adoption is replayed on the restored day through the same
          // tracker, so its log entry and typed-text lock survive, and a now-stale action is refused
          // on screen rather than lost.
          let restored: WardFlowContainer = {
            world: saved.state,
            typedTextSeen: false,
            restoredElapsed,
            sessionAdopted: false,
            sessionRestored: true,
            recoveryNotice:
              touched && (recoveryNotice ?? quietRecoveryNotice)
                ? `${recoveryNotice ?? quietRecoveryNotice} ${OPEN_ITEMS_CLOSED_NOTICE}`
                : recoveryNotice,
          };
          // M10: each at the restored board's minute: the board `now` once this day is adopted
          // (`NOW_ANCHOR + restoredElapsed + elapsed + clockOffsetMinutes`, elapsed never below 0, C1).
          restored = replayEarlyEvents(
            restored,
            current.preAdoptionEvents ?? [],
            (world) =>
              NOW_ANCHOR +
              restoredElapsed +
              Math.max(0, adoptedAtAbsolute - mountedAtAbsolute) +
              world.clockOffsetMinutes,
          );
          return { ...restored, sessionAdopted: true, preAdoptionEvents: undefined };
        }
        // The rejected or unreadable save leaves the first-render seed in place, with its notice.
        if (recoveryNotice) return { ...current, recoveryNotice, sessionAdopted: true, preAdoptionEvents: undefined };
        return { ...current, sessionAdopted: true, preAdoptionEvents: undefined };
      },
    });
    // A downtime pack taken from the first-render seed no longer describes a restored day. Forget
    // it here, after the dispatch and outside the updater (an updater must stay pure): the open
    // downtime screen is told and takes a fresh pack from the restored world, whether or not the
    // tree is re-keyed below. A saved day identical to the seed only costs a retaken snapshot.
    if (saved) forgetDowntimePack();
  }, [initialNow, mountedAtAbsolute, dayZero, shared.enabled, demoRead]);

  const [focusMovementId, setFocusMovementId] = useState<string | undefined>(undefined);
  const lastDeviceSaveRef = useRef<DeviceSaveInputs | undefined>(undefined);

  useEffect(() => {
    // A path that writes nothing first writes any save still waiting, as an immediate write would have.
    if (!ownDevice || initialNow !== undefined || mountedAtAbsolute === null || !container.sessionAdopted)
      return deviceSave.flush();
    if (storageUnavailable) return deviceSave.flush();
    // Fresh audit P-1: a refused or empty action would store the same world again, so skip it.
    const saveInputs = {
      state,
      held: container,
      locked: typedTextLocked,
      dayZero,
      mountedAtAbsolute,
      clockBaseline: container.restoredElapsed,
    };
    const previousSave = lastDeviceSaveRef.current;
    lastDeviceSaveRef.current = undefined;
    if (deviceSaveUnchanged(previousSave, saveInputs)) {
      lastDeviceSaveRef.current = previousSave;
      savesOnDeviceRef.current = commandsRef.current.world === state;
      return;
    }
    // D-18, option A (Josh, 21 Oct 2026): once typed text is DISPATCHED, accepted or refused, only a copy with
    // every typed value replaced is written, or nothing until a reseed when no safe copy can be made
    // (`deviceCopyOf`): the last safe save then stays (SD-01, SD-07). Read from the COMMITTED container.
    savesOnDeviceRef.current = false;
    const deviceCopy = deviceCopyOf(state, container, typedTextLocked, fixtureWorlds);
    if (deviceCopy === undefined) {
      deviceSave.flush();
      keepLastSafeDemoSave();
      // A failed load pauses saving only until a retry loads it (A4-02); D-18 still holds meanwhile.
      void loadTypedTextScrub().then(typedTextCopyLoaded, () => setTypedTextCopyLoadFailed(true));
      return;
    }
    if (!deviceCopy) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- display the outcome of the external storage operation
      setDeviceCopyCheck(state.worldGeneration);
      deviceSave.flush();
      if (!keepLastSafeDemoSave()) setStorageUnavailable(true);
      return;
    }
    const isFromRemoteBroadcast = lastAdoptedBroadcastWorldRef.current === state;
    const senderId = seedSafeSenderId(isFromRemoteBroadcast || freshSeedRef.current, broadcastInstanceIdRef);
    // Replaces any save still waiting: this one holds the newer day.
    deviceSave.schedule(() => {
      if (
        !tryWriteDemoState(deviceCopy, dayZero, nowRef.current, mountedAtAbsolute + deviceElapsedRef.current, senderId)
      )
        setStorageUnavailable(true);
      else {
        lastDeviceSaveRef.current = saveInputs;
        savesOnDeviceRef.current = commandsRef.current.world === state;
        // L8: the save says whether this tab only follows the day, for its next reload.
        markDayFollowed(!ownsLocalDayRef.current);
      }
    });
  }, [
    state,
    container,
    typedTextLocked,
    deviceCopyCheck,
    initialNow,
    mountedAtAbsolute,
    dayZero,
    storageUnavailable,
    ownDevice,
    deviceSave,
    typedTextCopyLoaded,
  ]);

  // ISSUE-P1-83 3e: stable, as the `value` useMemo below depends on it.
  const clearDemoDeviceState = useCallback(() => {
    // A save still waiting holds the day being reset, so it must not land after the clear.
    deviceSave.cancel();
    if (ownDevice) clearWardFlowDemoState();
    lastDeviceSaveRef.current = undefined;
  }, [ownDevice, deviceSave]);
  const resetDemoState = useCallback(() => {
    clearDemoDeviceState();
    dispatch({ type: "RESET_SCENARIO", role: "demo", now: nowRef.current });
  }, [dispatch, clearDemoDeviceState]);

  // The file records the board's day 0, so a later load moves its typed days onto that day (CC-4).
  const saveScenarioFile = useCallback(() => buildScenarioFileLater(state, nowRef.current, dayZero), [state, dayZero]);

  const importSequence = useRef(0);
  const loadScenarioFile = useCallback(
    async (
      text: string | Promise<string>,
      isCurrent: () => boolean = () => true,
    ): Promise<{ ok: true } | { ok: false; reason: string }> => {
      if (shared.enabled)
        return {
          ok: false,
          reason:
            "Scenario file replacement is available only in the local demonstration. Shared changes must use audited commands.",
        };
      const request = ++localReplacementSequence.current;
      const read = await readOwnedScenario(
        text,
        importSequence,
        commandsRef,
        () => isCurrent() && request === localReplacementSequence.current,
        dayZero,
      );
      if (!read.ok) return read;
      if (!read.isCurrent())
        return { ok: false, reason: "The demo changed while the file was loading. Nothing was loaded." };
      const generation = Math.max(commandsRef.current.world.worldGeneration, read.state.worldGeneration);
      if (!safeCounter(generation) || generation >= Number.MAX_SAFE_INTEGER)
        return { ok: false, reason: "This scenario file is damaged or incomplete, so nothing was loaded." };
      // The clock resumes at the file's own scenario time: `now` is rebuilt from the same parts the
      // render uses, so the elapsed term is read fresh rather than from the last minute tick.
      const elapsedNow =
        initialNow !== undefined || mountedAtAbsolute === null ? 0 : absoluteWallClockMinutes() - mountedAtAbsolute;
      const base = NOW_ANCHOR + anchorOffsetMinutes + Math.max(elapsedRef.current, elapsedNow);
      // A new generation, as a reseed does, so every screen keyed on it drops drafts and
      // selections that belonged to the world being replaced.
      const world: WardFlowState = {
        ...read.state,
        worldGeneration: generation + 1,
      };
      // Continue past every record-request id either world has used (`nextOpenRequestSequence`).
      openRequestSequence.current = Math.max(openRequestSequence.current, nextOpenRequestSequence(world.auditEvents));
      (inTraining ? clearReferralDraftMemory : clearReferralDraftSession)();
      ownsLocalDayRef.current = true;
      savesOnDeviceRef.current = false;
      commandsRef.current.world = world;
      dispatchContainer({
        type: "LOAD_SCENARIO_FILE_INTERNAL",
        world,
        restoredElapsed: read.now - read.state.clockOffsetMinutes - base,
      });
      return { ok: true };
    },
    [initialNow, mountedAtAbsolute, anchorOffsetMinutes, shared.enabled, inTraining, dayZero],
  );

  const reportSnapshotReady = !shared.enabled || container.world === shared.snapshot?.payload.state;
  const sharedConnection = useMemo(
    () =>
      shared.enabled && container.sharedRevision === undefined
        ? { ...shared, snapshot: null, reportSnapshotReady }
        : shared.enabled && container.sharedRevision !== shared.snapshot?.revision
          ? { ...shared, status: "saving" as const, reportSnapshotReady }
          : { ...shared, reportSnapshotReady },
    [shared, container.sharedRevision, reportSnapshotReady],
  );

  // The readers and the two record actions close over `state`, so they are rebuilt when it changes,
  // and only then: in the value memo below they were rebuilt on every clock tick as well, which woke
  // every screen that reads one of them.
  // Q77 (Josh, 31 Oct 2026): screens read records saved before the role names changed under the new
  // names. Display only: `state` itself, which is saved, synced and reduced, keeps the saved words.
  const shown = useMemo(() => withCurrentRoleWords(state), [state]);
  const stateBound = useMemo(
    () =>
      ({
        recordWardDeparture: (admissionId, actingUnitId, leavingDestination, actingRole = "ward", options) => {
          const awaiting = {
            ...(options?.awaitingTransport === true ? { awaitingTransport: true as const } : {}),
            // Q5 (D-330): "Bed ready now" ticked on "Record discharge".
            ...(options?.bedReadyNow === true ? { bedReadyNow: true as const } : {}),
            ...(options?.alreadyLeftReason ? { alreadyLeftReason: options.alreadyLeftReason } : {}),
            ...(options?.receivingUnitId ? { receivingUnitId: options.receivingUnitId } : {}),
          };
          const read = selectDischargeRecord(
            state,
            actingRole === "coordinator" ? { role: "coordinator" } : { role: "ward", actingUnitId },
            admissionId,
          );
          const late =
            typeof options?.happenedAt === "number"
              ? { happenedAt: options.happenedAt, ...lateReasonToKeep(options) }
              : {};
          if (read.status === "allowed" && read.value.identity.kind === "legacy-anonymous") {
            // D-339 item 3: an older stay with no patient link records no typed late time.
            if ("happenedAt" in late)
              return {
                commandId: `local-${++commandsRef.current.sequence}`,
                status: "refused",
                message: "This stay has no patient link, so an earlier time cannot be recorded. Record it without one.",
              };
            return dispatch({
              type: "RECORD_LEAVING",
              role: actingRole,
              now: nowRef.current,
              admissionId,
              actingUnitId,
              leavingDestination,
              ...awaiting,
            });
          }
          // A stay that cannot be read, or whose patient link cannot be checked, is not recorded
          // under a stand-in patient id: say why, and change nothing.
          if (read.status !== "allowed" || read.value.identity.kind !== "linked") {
            return {
              commandId: `local-${++commandsRef.current.sequence}`,
              status: "refused",
              message:
                PROTECTED_REFUSAL_REASONS[read.status === "allowed" ? "identity-link" : "missing-or-inaccessible"],
            };
          }
          return dispatch({
            type: "RECORD_PATIENT_DISCHARGE",
            role: actingRole,
            now: nowRef.current,
            admissionId,
            actingUnitId,
            leavingDestination,
            patientId: read.value.identity.patient.id,
            expectedGeneration: state.worldGeneration,
            expectedRevision: state.dischargeRevisions[admissionId] ?? 0,
            ...awaiting,
            ...late,
          });
        },
        readDischargeRecords: (actor, unitId) => selectDischargeRecords(shown, actor, unitId),
        readDischargeRecord: (actor, admissionId, handle) =>
          readOpenedDischargeRecord(shown, actor, admissionId, handle),
        readAuditEvents: (actor) => readAuditEvents(shown, actor),
        readGovernanceAuditEvents: (actor) => readGovernanceAuditEvents(shown, actor),
        readAuditReviews: (actor) => readAuditReviews(shown, actor),
        openDischargeRecord: (actor, admissionId, onBehalfReason) => {
          if (!safeCounter(openRequestSequence.current) || openRequestSequence.current >= Number.MAX_SAFE_INTEGER)
            throw new Error("Record request allocation unavailable");
          const handle = {
            generation: state.worldGeneration,
            requestId: openRequestSequence.current++,
            requestNamespace: newDischargeRequestNamespace(),
          };
          const declaredActor = { ...(validRecordActor(actor) ? actor : { role: "demo" as const }), onBehalfReason };
          dispatch({
            ...declaredActor,
            type: "OPEN_DISCHARGE_RECORD",
            now: nowRef.current,
            admissionId,
            expectedGeneration: handle.generation,
            requestId: handle.requestId,
            requestNamespace: handle.requestNamespace,
          });
          return handle;
        },
        wardReferralInbox: (unitId: string) => wardReferralInboxEntries(shown.referrals, unitId),
        wardReferralOverrides: (unitId: string) => wardOverridesBeyondMovements(shown, unitId),
        resolvePatientIdentity: (subject) =>
          resolveSubjectPatient(subject, {
            patients: state.patients,
            referrals: state.referrals,
            movements: state.movements,
            // A stay converted from an initials-only booking is named through that booking.
            plannedAdmissions: state.plannedAdmissions,
          }),
      }) satisfies Partial<WardFlowContextValue>,
    [state, shown, dispatch],
  );

  // One object per change of status, so readers of `shared` do not wake on every clock tick or poll.
  const { enabled, status, error } = sharedConnection;
  const { covers } = sharedConnection;
  const coverActor = enabled && sharedConnection.snapshot ? sharedConnection.actorId : null;
  const archiveCutShort = sharedConnection.snapshot?.archiveCutShort === true;
  const archiveFailed = sharedConnection.snapshot?.archiveFailed === true;
  const sharedStatus = useMemo(
    () => ({
      enabled,
      status,
      error,
      ...(archiveCutShort ? { archiveCutShort } : {}),
      ...(archiveFailed ? { archiveFailed } : {}),
      ...(coverActor ? { cover: { actorId: coverActor, held: covers ?? [] } } : {}),
    }),
    [enabled, status, error, archiveCutShort, archiveFailed, coverActor, covers],
  );

  const value = useMemo<WardFlowContextValue>(
    () => ({
      worldGeneration: shown.worldGeneration,
      sessionAdopted: container.sessionAdopted === true,
      captureCommandLifetime,
      ...stateBound,
      movements: shown.movements,
      units: shown.units,
      referrals: shown.referrals,
      rejections: shown.rejections,
      bedReleases: shown.bedReleases,
      leaveBeds: shown.leaveBeds,
      refreshRequests: shown.refreshRequests,
      handoverSignOffs: Array.isArray(shown.handoverSignOffs) ? shown.handoverSignOffs : EMPTY_ARRAY,
      repatriations: Array.isArray(shown.repatriations) ? shown.repatriations : EMPTY_ARRAY,
      clinicalContacts: Array.isArray(shown.clinicalContacts) ? shown.clinicalContacts : EMPTY_ARRAY,
      ...closingLoop.closingLoopContext(shown),
      inboxAcknowledgements: shown.inboxAcknowledgements,
      inboxCompletions: shown.inboxCompletions,
      inboxOwnership: shown.inboxOwnership,
      inboxSnoozes: shown.inboxSnoozes,
      undoRecords: shown.undoRecords,
      // D-221: a late notice stored ahead at the save is listed from its first late minute.
      notices: raisedNotices(shown.notices, now),
      morningRollupConfirmations: shown.morningRollupConfirmations,
      patients: shown.patients,
      admissions: shown.admissions,
      now,
      dayZero,
      scenario: shown.scenario,
      workedExamples: shown.workedExamples === true,
      configuration: shown.configuration,
      broadcastAlerts: shown.broadcastAlerts ?? EMPTY_ARRAY,
      plannedAdmissions: shown.plannedAdmissions ?? EMPTY_ARRAY,
      supportNotifications: shown.supportNotifications ?? EMPTY_ARRAY,
      eventLog: shared.enabled ? (shared.eventLog ?? EMPTY_ARRAY) : (container.eventLog ?? EMPTY_ARRAY),
      dispatch,
      focusMovementId,
      setFocusMovementId,
      resetDemoState,
      clearDemoDeviceState,
      saveScenarioFile,
      loadScenarioFile,
      // Training is never saved anywhere by design, so Tools gives no device-saving warning for it.
      savingOnDevice: inTraining
        ? undefined
        : initialNow !== undefined
          ? !typedTextLocked && !storageUnavailable
          : savingOnDevice,
      shared: sharedStatus,
      demoControlsAvailable,
      boardClockPause,
    }),
    [
      // Individual `state.movements`/`state.patients`/`state.inboxAcknowledgements`/
      // `state.configuration`/etc. entries used to sit here too, added one at a time (2026-08-30,
      // 2026-09-08, 2026-09-16) after each was found MISSING and caught a real stale-memo defect —
      // a patient or an acknowledgement or a configuration change landing mid-session was memoised
      // away. `state` alone is enough: `wardFlowReducer` (`ward-flow-reducer.ts`) always returns
      // either the SAME `state` reference (a refused/no-op event) or a freshly spread one, never a
      // mutated one, so every field below is already covered by `state` itself changing reference —
      // `react-hooks/exhaustive-deps` flagged the individual fields as redundant once `state` was
      // added, not as a reason to remove `state` and go back to naming fields one at a time.
      // `shown` is `state` read for display (Q77), so it changes exactly when `state` does.
      shown,
      stateBound,
      container.sessionAdopted,
      captureCommandLifetime,
      typedTextLocked,
      // The log grows even when an event leaves `state` untouched (a no-op), so it is its own dep.
      container.eventLog,
      shared.enabled,
      shared.eventLog,
      sharedStatus,
      demoControlsAvailable,
      boardClockPause,
      dayZero,
      dispatch,
      focusMovementId,
      resetDemoState,
      clearDemoDeviceState,
      saveScenarioFile,
      loadScenarioFile,
      savingOnDevice,
      storageUnavailable,
      initialNow,
      inTraining,
      now,
    ],
  );

  const { shellPublic, previewChildren } = useWardShellValues({
    state,
    now,
    dayZero,
    startedAt: shared.snapshot?.payload.startedAt ?? localStartedAt,
    events: shared.enabled ? (shared.eventLog ?? EMPTY_ARRAY) : (container.eventLog ?? EMPTY_ARRAY),
    shared,
    children,
  });
  const screenKey =
    (shared.enabled && container.sharedAccessContext) || (container.sessionRestored ? "restored" : "seed");
  return (
    <WardShellPublicProvider value={shellPublic}>
      <WardFlowOverride value={value}>
        <WardClockContext.Provider value={now}>
          <WardRecoveryNoticeContext.Provider
            value={
              storageUnavailable
                ? container.recoveryNotice && container.recoveryNotice !== STORAGE_UNAVAILABLE
                  ? `${STORAGE_UNAVAILABLE} ${container.recoveryNotice}`
                  : STORAGE_UNAVAILABLE
                : (!container.recoveryNoticeQuiet && container.recoveryNotice) || null
            }
          >
            <WardDemoNotSavedContext.Provider
              value={!ownDevice || initialNow !== undefined || !container.typedTextSeen ? undefined : savingOnDevice}
            >
              <ToastDeviceSaveContext.Provider value={savesOnDevice}>
                <WardFlowClockContext.Provider value={now}>
                  {/* Replaced access or restored sessions retire forms; ordinary saves retain edits. */}
                  <WardSharedAccess connection={sharedConnection}>
                    <TrainingSessionScope training={training}>
                      <Fragment key={screenKey}>{previewChildren}</Fragment>
                    </TrainingSessionScope>
                  </WardSharedAccess>
                </WardFlowClockContext.Provider>
              </ToastDeviceSaveContext.Provider>
            </WardDemoNotSavedContext.Provider>
          </WardRecoveryNoticeContext.Provider>
        </WardClockContext.Provider>
      </WardFlowOverride>
    </WardShellPublicProvider>
  );
}

export function useOptionalWardFlow(): WardFlowContextValue | null {
  return useContext(WardFlowContext);
}

/** Conservative failure: a screen rendered outside the provider must fail loudly, never fall
 * back to a default empty world that would silently read as "no patients tonight". */
export function useWardFlow(): WardFlowContextValue {
  const context = useContext(WardFlowContext);
  if (!context) throw new Error("useWardFlow must be used within WardFlowProvider.");
  return context;
}

/**
 * FD-23: the referrals a community team may see, already projected. The community team page takes
 * its referrals from here and never from `useWardFlow()`, so it never holds another destination.
 */
export function useCommunityScopedReferrals(): CommunityScopedReferral[] {
  const { referrals } = useWardFlowSelect("referrals");
  return useMemo(() => communityScopedReferrals(referrals), [referrals]);
}

/**
 * FD-23, as above, for a surface that may also draw outside the provider (a mock-up or a single
 * component test): the projected community referrals, or an empty list with no provider.
 */
export function useOptionalCommunityScopedReferrals(): CommunityScopedReferral[] {
  const referrals = useOptionalWardFlowSelect("referrals")?.referrals;
  return useMemo(() => (referrals ? communityScopedReferrals(referrals) : []), [referrals]);
}

/** Batch 3 item 28 (D-136): a team's "returned to ED" prompts, from the full record here (FD-23). */
export function useDiversionReturnPrompts(matchesTeam: TeamMatch, windowMinutes: number): DiversionReturnPrompt[] {
  // Shared mode (D-152): `diversionReturns` are the server's returns for this desk's own referrals.
  const source = useWardFlowSelect("referrals", "movements", "diversionReturns", "now");
  return diversionReturnPrompts(source, matchesTeam, windowMinutes, source.now);
}

/** Fix plan item 17 (D-74): referrals as the community team that sent them sees them, never the record. */
export function useCommunitySentReferrals(): ReturnType<typeof communitySentView> {
  const { referrals, movements } = useWardFlowSelect("referrals", "movements");
  return useMemo(() => communitySentView(referrals, movements), [referrals, movements]);
}

/**
 * The referral ids on `admissions` that match no referral at all. Ids only, read against the full
 * record here so the community page can tell a broken link from a referral it may not see (FD-23).
 */
export function useDanglingReferralIds(admissions: readonly Admission[]): ReadonlySet<string> {
  const { referrals } = useWardFlowSelect("referrals");
  return useMemo(() => danglingReferralIds(admissions, referrals), [admissions, referrals]);
}

export function useWardFlowClock(fallback?: Instant): Instant {
  const clock = use(WardFlowClockContext);
  if (clock !== null) return clock;
  const wardFlow = use(WardFlowContext);
  if (wardFlow) return wardFlow.now;
  if (fallback !== undefined) return fallback;
  throw new Error("useWardFlowClock must be used within WardFlowProvider.");
}

/**
 * The due-time warnings Settings sets (Josh, 26 Sept 2026, question 3), as an input a screen passes
 * on: `clockState(due, now, thresholds)`. The defaults outside a provider.
 */
export function useDueSoonThresholds(): DueSoonThresholds {
  const picked = useOptionalWardFlowSelect("configuration");
  return dueSoonThresholdsOf(picked?.configuration);
}

/**
 * The wards of the scenario on screen, as an input a screen passes on (`network.unitById(id)`,
 * `network.sites`). Outside a provider, whichever network the module-wide lookups point at.
 */
export function useWardNetwork(): WardNetwork {
  const picked = useOptionalWardFlowSelect("scenario");
  return picked ? scenarioWardNetwork(picked.scenario) : activeWardNetwork();
}
