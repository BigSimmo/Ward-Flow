import { timedFetch } from "./ward-slow-connection";
import { readAccessDirectory, type SharedAccessDirectory } from "./ward-access-directory";
import { takeRecentUserInput } from "./recent-user-input";
import { recoverCommandReceipts } from "./ward-command-recovery-run";
import {
  COMMAND_RECOVERY_KEY,
  readCommandRecovery,
  recordCommandRecovery,
  removeCommandRecovery,
  type RecoveryEntry,
} from "./ward-command-recovery";
import * as activityAudit from "./ward-shared-activity-audit";
import type { SharedActivityAuditEvent } from "./ward-shared-activity-audit";
import { forecastHistoryFailure } from "./forecast/forecast-history-response";
import {
  anySignal,
  boundCommandReceipt,
  checkCommandReceipt,
  checkSharedSnapshot,
  commandReceiptDesk,
  legacyUrgencyOutcome,
  notModifiedUpdate,
  onDeviceClock,
  refusalText,
  sentence,
  serverClockLead,
  trackWorkspaceReads,
  untilAborted,
  URGENCY_RECEIPT_UNAVAILABLE,
} from "./ward-shared-client-helpers";
import { forgetDowntimePack } from "./reports/downtime-pack-store";
import { commandSheetHandles, openSheetHandles, subscribeToSheetStack } from "@/components/wf/sheet-focus";
import type { WardCommandMetadata } from "./ward-command-metadata";
import { WardAuthError } from "./ward-supabase-auth";
import type { WardFlowEvent } from "./ward-flow-events";
import type { WardFlowState } from "./ward-flow-reducer";
import type { OnBehalfReasonId } from "./ward-on-behalf-reason";
import type { RecordViewSurface } from "./shell/ward-shared-session-context";
import { appendSharedCommandLog } from "./ward-event-log";
import { bindReferralDraftAccessContext, endReferralDraftDesk } from "./referrals/referral-draft-lifecycle";
import type { BoundWardPartialView, WardPartialView } from "./ward-partial-view-contract";
import { boardNotRefreshed, isServerOwnReply, reportSaveRefused, saveProblem } from "./ward-save-failure";
import { anchorSharedBoard, anchoredBoardNow } from "./ward-shared-clock";
import {
  archivePartial,
  cutShortFlag,
  foldArchiveReply,
  withArchivedRecords,
  type ArchivedCollection,
  type HeldArchive,
} from "./ward-shared-archive-delta";
import { dropDanglingArchived } from "./ward-archive-links";
import { reuseUnchangedPayload } from "./ward-shared-client-reuse";
import type { WardExportKind } from "./ward-export-log";
import type { SharedRecordAccess, SharedRecordView } from "./ward-shared-record-access-types";
import { RecordDetailHold } from "./ward-shared-record-detail";
import * as roles from "./ward-shared-role-binding";
export type { ExecutiveAggregateSnapshot } from "./ward-shared-executive-snapshot";
import * as conflict from "./ward-conflict-scope";
import * as push from "./ward-shared-push-api";
import { referralOpen } from "./ward-referral-open";
export type { SharedBreakGlassOpening, SharedCoverGiven, SharedRecordView } from "./ward-shared-record-access-types";
import type { SharedAccessRequest, SharedMembership } from "./ward-shared-access-types";
import { readOwnRequestStatus } from "./ward-shared-own-request";
import {
  LEGACY_ATOMIC_URGENCY_REFUSAL,
  makePendingCommand,
  markOwnSave,
  noteOwnSeen,
  ownSeenSince,
  waitingBedKeys,
  pinToBoard,
  sheetBasis,
  type PendingCommand,
  type QueuedCommand,
  type SheetSeen,
} from "./ward-shared-pending-command";
export type { SharedAccessRequest, SharedMembership } from "./ward-shared-access-types";
import {
  bindSharedPartialView,
  isValidSharedState,
  loadSharedStateCheck,
  mergeSharedPartialView,
} from "./ward-shared-state-check";
import { unsavedOnPage, type UnsavedChanges } from "./ward-unsaved-changes";
import { SharedPacing } from "./ward-shared-pacing";
import type { SharedSnapshot, SharedView, SharedChangeResult, WardCommandOutcome } from "./ward-shared-client-types";
import { SharedIntentKeys } from "./shared-intent-keys";
import { restoreWorkspaceDelta, WORKSPACE_BASIS } from "./ward-workspace-delta";
import { readWardPeerPoll, wardTabPollingScope } from "./ward-shared-tab-polling";
export type * from "./ward-shared-client-types"; // the six types this module has always re-exported
/** The lists closed records are archived from, older than 30 days (Josh, 25 Oct 2026). */
type ArchivedRecords = Record<ArchivedCollection, { id: string }[]>;
export const WARD_COMMAND_RECOVERY_KEY = COMMAND_RECOVERY_KEY;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// The backend's own wording, which keeps the old name until backend messages are renamed (D-250).
const NO_ROLE = "No Ward Flow role is assigned to this account";
/** P056: one audit row as a desk's Activity reads it; nothing in it names a patient or a person. */
export type { SharedActivityAuditEvent, SharedActivityAuditPage } from "./ward-shared-activity-audit";
/** A member desk reads its part of the workspace in full at least this often (audit F-04). */
const FULL_READ_EVERY_MS = 60_000;
/** Thrown once by a request whose first 401 is asked again with a fresh token (audit A4-02). */
const FRESH_TOKEN = new Error("Ask again with a fresh token");

export class SharedWorkspaceClient {
  private readonly clash = new conflict.ClashText();
  private view: SharedView = { snapshot: null, receivedAt: 0, status: "loading", error: null, eventLog: [] };
  private pending: PendingCommand | null = null;
  private accessTimer: ReturnType<typeof setTimeout> | undefined;
  private recoveryPending = false;
  private recoveryStorageUnavailable = false;
  private recoveryWrite(commandId: string, phase: RecoveryEntry["phase"] = "sent") {
    const { receiptScope, accessUntil } = this.view;
    if (!this.options.recoveryStorage || !receiptScope || !Number.isFinite(accessUntil) || accessUntil! <= Date.now())
      return true;
    const stored = recordCommandRecovery(this.options.recoveryStorage, {
      commandId,
      receiptScope,
      expiresAt: accessUntil!,
      phase,
    });
    this.recoveryStorageUnavailable = !stored.available;
    return stored.sendSafe;
  }
  private clearRecovery(commandId?: string) {
    if (!commandId) this.recoveryPending = false;
    if (this.options.recoveryStorage)
      this.recoveryStorageUnavailable = !removeCommandRecovery(this.options.recoveryStorage, commandId);
  }

  private async recoverReceipt() {
    if (this.pending || this.queue.length || !this.options.recoveryStorage) return;
    const generation = this.viewGeneration,
      grantGeneration = this.grantGeneration;
    const roleSignal = this.roleLifetime.signal,
      receiptScope = this.view.receiptScope;
    await recoverCommandReceipts({
      storage: this.options.recoveryStorage,
      view: () => this.view,
      publish: (update) => this.publish(update),
      remove: (id) => this.clearRecovery(id),
      request: (path) => this.request(path),
      adopt: (snapshot) => this.adopt(snapshot),
      pending: (pending) => {
        this.recoveryPending = pending;
      },
      unavailable: () => {
        this.recoveryStorageUnavailable = true;
      },
      current: (held, checkExpiry = true) => {
        if (
          this.disposed ||
          roleSignal.aborted ||
          generation !== this.viewGeneration ||
          grantGeneration !== this.grantGeneration ||
          receiptScope !== this.view.receiptScope ||
          (this.view.accessUntil ?? Infinity) <= Date.now() ||
          (checkExpiry && held.expiresAt <= Date.now())
        ) {
          if (!this.disposed && !this.gated()) this.needsRefresh = true;
          throw new Error("The recovery view changed; reconnect to check the current desk.");
        }
      },
    });
  }

  /** A started POST may have committed even when changing roles aborts its response. */
  private sentCommandId: string | null = null;
  private queue: QueuedCommand[] = [];
  private unloadWarningActive = false;
  private readonly warnBeforeUnload = (event: BeforeUnloadEvent) => {
    if (this.disposed || (!this.pending && !this.queue.length && !this.recoveryPending)) return;
    event.preventDefault();
    event.returnValue = "";
  };
  /** Only commands need protection: an ordinary board refresh must not block leaving the page. */
  private syncUnloadWarning() {
    if (typeof window === "undefined") return;
    const needed = !this.disposed && (this.pending !== null || this.queue.length > 0 || this.recoveryPending);
    if (needed === this.unloadWarningActive) return;
    if (needed) window.addEventListener("beforeunload", this.warnBeforeUnload);
    else window.removeEventListener("beforeunload", this.warnBeforeUnload);
    this.unloadWarningActive = needed;
  }
  private completions = new Map<string, (outcome: WardCommandOutcome) => void>();
  private confirmations = new Map<string, (outcome: WardCommandOutcome) => void>();
  /** A save whose answer was lost, so a later refusal of its resend cannot prove it was not saved. */
  private uncertainId: string | null = null;
  /** D-769: what ending the session now would lose. `refused`: the save in flight was just refused. */
  unsavedNow(refused = false): UnsavedChanges {
    const id = this.pending?.commandId;
    const unsure = !!id && (this.uncertainId === id || (!refused && this.sentCommandId === id));
    return unsavedOnPage(id, unsure, this.queue, this.options.recoveryStorage);
  }
  private roleLifetime = new AbortController();
  private settle(
    commandId: string,
    status: WardCommandOutcome["status"],
    message?: string,
    undoRecords?: WardFlowState["undoRecords"],
    metadata?: WardCommandMetadata,
    partly?: string,
  ) {
    const outcome: WardCommandOutcome = {
      commandId,
      status,
      message,
      undoRecords,
      undoStep: metadata?.undoStep,
      ...(metadata?.bedPull ? { bedPull: metadata.bedPull } : {}),
      ...(partly ? { partly } : {}),
    };
    if (status !== "failed" && !this.disposed) this.clearRecovery(commandId);
    // FR-24: closing the tab before reading a refusal would lose the work without a word.
    if (status === "refused" && !this.disposed) reportSaveRefused();
    this.completions.get(commandId)?.(outcome);
    this.completions.delete(commandId);
    if (status !== "failed") {
      this.confirmations.get(commandId)?.(outcome);
      this.confirmations.delete(commandId);
    }
  }
  private cancelQueued(message = saveProblem("queuedCancelled")) {
    for (const command of this.queue) this.settle(command.commandId, "cancelled", message);
    this.queue = [];
    this.syncUnloadWarning();
  }
  /** Offline: queued saves stay, pinned to the board they were made on (`pinToBoard`), and say so. */
  private holdQueued() {
    this.offlineHold = this.pendingOffline = true;
    pinToBoard(this.queue, this.sheetSeen, this.held(), true, this.ownSeen);
    for (const queued of this.queue) this.settle(queued.commandId, "failed", saveProblem("heldOffline"));
  }
  /** P058: a conflict cancels only the queued actions on its own record; the rest still go. */
  private cancelQueuedOn(event: WardFlowEvent, value: unknown, exact: boolean) {
    const hit = this.queue.filter((queued) => conflict.sameConflictRecord(event, queued.event, exact));
    this.queue = this.queue.filter((queued) => !hit.includes(queued));
    for (const queued of hit) this.settle(queued.commandId, "cancelled", conflict.queuedNotSentText(hit.length, value));
    this.syncUnloadWarning();
  }
  /** `sentMessage` is for a command already sent: the server may have applied it, so never say "not saved". */
  private cancelAll(message: string, sentMessage = saveProblem("notConfirmed")) {
    if (this.pending)
      this.settle(
        this.pending.commandId,
        "cancelled",
        this.sentCommandId === this.pending.commandId ? sentMessage : message,
      );
    this.pending = null;
    this.sentCommandId = null;
    this.cancelQueued(message);
  }
  private cancelForRoleChange(reply?: object) {
    // Fence outgoing drawers before their unmount cleanup can autosave into the next desk (not cover).
    if (this.options.manageDrafts !== false) endReferralDraftDesk(reply);
    if (this.pending && this.sentCommandId === this.pending.commandId)
      this.settle(this.pending.commandId, "failed", saveProblem("roleChangedWhileSaving"));
    this.cancelAll(saveProblem("roleChanged"), saveProblem("roleChangedWhileSaving"));
  }
  /** End the working view before replacing a role or authoritative workspace. */
  private retireWorkingView() {
    this.cancelForRoleChange();
    this.clearRecovery();
    forgetDowntimePack();
    this.roleLifetime.abort();
    this.roleLifetime = new AbortController();
    this.viewGeneration += 1;
    this.headRevision = 0;
    this.ownSeen.clear();
    this.sheetSeen = new WeakMap();
  }
  /** Only this command's own refusal is definite; a session ending after send leaves its outcome uncertain. */
  private settleForSessionEnd(body: unknown, message: string, answered: boolean) {
    const pending = this.pending;
    if (!pending) return;
    if (answered && body === pending) this.settle(pending.commandId, "refused", message);
    else if (this.sentCommandId === pending.commandId)
      this.settle(pending.commandId, "failed", saveProblem("sessionEndedWhileSaving"));
  }
  private disposed = false;
  /** The server clock's lead over this device in its latest answer that said (C2); 0 until then. */
  private serverLead = 0;
  /** A moment on the server's clock, moved onto this device's, as `onDeviceClock` moves the access deadline. */
  toDeviceClock(serverMs: number): number {
    return serverMs - this.serverLead;
  }
  private busy = false;
  /** Tier 1 item 1: saves held in memory (D-18) after a dropped connection, sent once a read succeeds. */
  private offlineHold = false;
  /** The save in flight got an HTTP answer: a failure is the server's, so it waits on Retry. */
  private saveAnswered = false;
  /** #817: the poll in flight, which a new save stops so the save is not held behind it. */
  private pollAbort: AbortController | null = null;
  private viewGeneration = 0; // Requests stay with the desk that started them, even while waiting for a token.
  private intentKeys = new SharedIntentKeys();
  /** Polls started before a grant must not replace the newly opened view. */
  private grantGeneration = 0;
  private needsRefresh = false;
  /** Bumped when the working role ends, so a reply to a request sent under it is not adopted. */
  private roleEpoch = 0;
  /** Local selection remains authoritative when a cleanup connection cannot persist a change. */
  private workingAsOverride: string | null | undefined;
  /** The revision this tab's own accepted revision-only commands reached, ahead of its snapshot. */
  private headRevision = 0;
  /** Drill 4: the server's restore marker last read; undefined before the first read. */
  private restoreMarker: string | null | undefined;
  /** CS-19: popup opening revisions let the server refuse stale edits after another desk changed the record. */
  private sheetSeen = new WeakMap<object, SheetSeen>();
  /**
   * D-237 (Together-X1b-2): records this tab's own saves changed, with the revision each landed at,
   * for a command sent with no popup. When another desk saved in between, `headRevision` cannot move
   * on, so without this the next step on the same record (Accepted, then On the way to collect) was refused as
   * "Another desk changed this movement first" for this tab's own change.
   */
  private readonly ownSeen = new Map<string, number>();
  /** The popups the command in flight was asked for from, while it is in flight. */
  private pendingSheets: readonly object[] | undefined;
  private pendingOffline = false; // The command in flight waited offline (audit M10).
  private readonly stopWatchingSheets = subscribeToSheetStack(() => this.noteOpenSheets());
  private worldEpoch = 0;
  /** When this desk last read the whole workspace (its own part of it), for `FULL_READ_EVERY_MS`. */
  private fullReadAt = 0;
  private readonly reads = trackWorkspaceReads();
  private deltaBasis: { key: string; revision: number; raw: SharedSnapshot["payload"] } | null = null;
  private readonly lifetime = new AbortController();
  private readonly pacing = new SharedPacing(() => (this.options.random ?? Math.random)());
  /** Back online: read the board, which sends any held saves (`offlineHold`), spread across desks. */
  private readonly watchOnline = this.pacing.onOnline(() => void this.refresh(), this.lifetime.signal);
  /** Refused, or waiting on the person: no polling or saving until they act. */
  private gated() {
    return ["not-authorised", "choose-role", "no-role"].includes(this.view.status);
  }
  private bindingHost() {
    return {
      view: () => this.view,
      publish: (update: Partial<SharedView>) => this.publish(update),
      endRole: (reply?: object) => {
        this.cancelForRoleChange(reply);
        this.clearRecovery();
      },
    };
  }
  private workingAs() {
    return this.workingAsOverride === undefined ? (this.options.workingAs?.get() ?? null) : this.workingAsOverride;
  }
  constructor(
    private readonly options: {
      baseUrl: string;
      token: (options?: { refresh?: boolean }) => Promise<string>;
      changed: (view: SharedView) => void;
      fetch?: typeof fetch;
      commandId?: () => string;
      /** False for detached sign-out cleanup: it never owns the current board's drafts. */
      manageDrafts?: boolean;
      /** Tab-session opaque command identity only; never store an event or payload. */
      recoveryStorage?: Pick<Storage, "getItem" | "setItem" | "removeItem">;
      /** Which of this account's roles to work as. The membership id only, never a name. */
      workingAs?: { get: () => string | null; set: (id: string | null) => void };
      /** Actual current Auth identity; required before an executive report may be adopted. */
      authenticatedActorId?: () => string | null;
      /** The deployed browser opts in to the incremental workspace-read protocol. */
      incremental?: boolean;
      /** Only the elected tab publishes an authenticated workspace poll to its session peers. */
      publishPoll?: (value: unknown) => void;
      random?: () => number; // In [0, 1), for spreading reads (ward-shared-pacing.ts); tests fix it.
    },
  ) {}
  private held() {
    return Math.max(this.view.snapshot?.revision ?? 0, this.headRevision);
  }
  /** Notes each open popup not yet noted. One opened before the board arrived is noted when it does. */
  private noteOpenSheets() {
    if (!this.view.snapshot) return;
    for (const sheet of openSheetHandles())
      if (!this.sheetSeen.has(sheet)) this.sheetSeen.set(sheet, { revision: this.held(), records: new Map() });
  }
  /** The popups open now, each noted, for a command asked for now; `undefined` when none is. */
  private openSheetsNoted() {
    this.noteOpenSheets();
    const sheets = commandSheetHandles().filter((sheet) => this.sheetSeen.has(sheet));
    return sheets.length ? sheets : undefined;
  }
  /** What a command from these popups is checked against (`sheetBasis`). */
  private basis(sheets: readonly object[] | undefined) {
    return sheetBasis(this.sheetSeen, sheets);
  }
  /** This tab's own save moves its popups' basis on with it (`markOwnSave`). */
  private ownSaveLanded(from: number, to: number | undefined, sheets?: readonly object[], covered?: unknown) {
    const tracked = () => new Set([...openSheetHandles(), ...this.queue.flatMap((queued) => queued.sheets ?? [])]);
    markOwnSave(this.sheetSeen, tracked, from, to, sheets, covered);
    noteOwnSeen(this.ownSeen, to, covered);
  }
  /** Server archive for this desk and world; restored beside live records for History and reports. */
  private archive: {
    count: number;
    generation: number;
    accessContext: SharedSnapshot["accessContext"];
    records: ArchivedRecords;
    /** What a delta read builds on (audit PS-01); null when this archive came from an older server. */
    held: HeldArchive | null;
    /** D-338: the server held more rows than one read gives, so History has the newest only. */
    cutShort: boolean;
    /** The server's sender progress for these records, bound to the same access view and a
     * revision no older than the snapshot held when the read was asked. Null when absent or invalid. */
    view: WardPartialView | null;
  } | null = null;
  /** The live snapshot's bound sender display alone, before archived progress is added to it. */
  private liveSibling: BoundWardPartialView | undefined;
  /** The count the archive read in flight was asked for, so one read serves one change. */
  private archiveAsked: number | null = null;
  /** LIVE-4: the archive epoch whose last read failed; History says so until a read succeeds or the board changes. */
  private archiveFailedEpoch: number | null = null;
  /** Bumped whenever the board is dropped, so an archive read sent before then is not used. */
  private archiveEpoch = 0;
  /** The last snapshot's payload as the server sent it, before archived records were put back. */
  private rawPayload: SharedSnapshot["payload"] | null = null;
  private recordDetail = new RecordDetailHold();
  private withArchive(
    payload: SharedSnapshot["payload"],
    accessContext: SharedSnapshot["accessContext"],
  ): SharedSnapshot["payload"] {
    return withArchivedRecords(this.recordDetail.apply(payload, accessContext), this.archive, accessContext);
  }
  /** The live display with the archive's progress beside it, for the same access view and world
   * generation only. Archived progress that is missing or invalid is simply left out. */
  private withArchivePartial(live: BoundWardPartialView | undefined, generation: number, context: unknown) {
    return archivePartial(live, this.archive, generation, context, mergeSharedPartialView);
  }
  /** Reads the archive again when the server's count for it changed, then shows it. */
  private async readArchive(count: number) {
    if (this.archiveAsked === count || this.disposed || !this.rawPayload) return;
    const generation = this.rawPayload.state.worldGeneration;
    this.archiveAsked = count;
    const epoch = this.archiveEpoch;
    const accessContext = this.view.snapshot?.accessContext;
    const askedAtRevision = this.view.snapshot?.revision ?? Number.POSITIVE_INFINITY;
    // Audit PS-01: an archive already held for this world and access view asks only for what was
    // archived since; a delta that does not check out is followed by one whole read.
    const base =
      this.archive?.held &&
      this.archive.accessContext === accessContext &&
      this.archive.generation === this.rawPayload?.state.worldGeneration
        ? this.archive.held
        : null;
    let ok = false;
    try {
      const read = async (path: string) => {
        const { response, value } = await this.request(path);
        const held = this.view.snapshot;
        if (
          epoch !== this.archiveEpoch ||
          !held ||
          held.accessContext !== accessContext ||
          held.payload.state.worldGeneration !== generation ||
          !this.rawPayload ||
          this.rawPayload.state.worldGeneration !== generation ||
          !response.ok
        )
          return null;
        return { held, value };
      };
      let reply = await read(base ? `/v1/workspace/archive?since=${base.through}` : "/v1/workspace/archive");
      if (!reply) return;
      let folded = foldArchiveReply(reply.value, base);
      if (folded === "reread") {
        reply = await read("/v1/workspace/archive");
        if (!reply) return;
        folded = foldArchiveReply(reply.value, null);
      }
      if (folded === "invalid" || folded === "reread" || !this.rawPayload) return;
      const { held, value } = reply;
      const records: ArchivedRecords = {
        movements: [],
        referrals: [],
        broadcastAlerts: [],
        admissions: [],
        bedReleases: [],
      };
      // A cut-short read can hold a stay without its older referral or movement; those are not shown.
      for (const entry of dropDanglingArchived(this.rawPayload.state, folded.entries))
        records[entry.collection].push(entry.body);
      // Sender progress is trusted only if bound to this reply's revision and access view, and not
      // older than when the read was asked; a reply without a valid one still shows the records.
      const sibling =
        value.partialView !== undefined && Number.isSafeInteger(value.revision) && value.revision >= askedAtRevision
          ? bindSharedPartialView?.(value.partialView, {
              revision: value.revision,
              accessContext: accessContext ?? null,
            })
          : null;
      const archive = {
        count,
        generation,
        accessContext,
        records,
        held: folded.held,
        cutShort: value.cutShort === true,
        view: sibling?.view ?? null,
      };
      const previous = this.archive;
      this.archive = archive;
      const payload = this.withArchive(this.rawPayload, accessContext);
      // The records go back only when the board with them still passes the shared-state check.
      if (!isValidSharedState?.(structuredClone(payload.state))) {
        this.archive = previous;
        return;
      }
      ok = true;
      this.archiveFailedEpoch = null;
      this.publish({
        snapshot: {
          ...held,
          archiveFailed: undefined, // LIVE-4: a good read clears an earlier "behind" note.
          payload,
          ...cutShortFlag(archive, archive.generation, accessContext),
          partialView: this.withArchivePartial(this.liveSibling, archive.generation, accessContext),
        },
      });
    } catch {
      // History keeps what it had; the next count change asks again.
    } finally {
      if (epoch === this.archiveEpoch && this.archiveAsked === count) {
        this.archiveAsked = null;
        if (!ok && this.view.snapshot && !this.disposed) {
          this.archiveFailedEpoch = epoch;
          this.publish({ snapshot: { ...this.view.snapshot, archiveFailed: true } });
        }
      }
    }
  }
  private publish(update: Partial<SharedView>) {
    if (this.disposed) return;
    if (update.snapshot === null) {
      // A dropped desk has no inherited access deadline. Preserve an explicit replacement.
      update = {
        executiveSnapshot: null,
        workspaceId: undefined,
        accessUntil: undefined,
        recovery: undefined,
        recoveryResults: undefined,
        boardClock: undefined,
        ...update,
      };
      this.archive = null;
      this.archiveAsked = null;
      this.rawPayload = null;
      this.deltaBasis = null;
      this.liveSibling = undefined;
      this.recordDetail = new RecordDetailHold();
      this.archiveEpoch++;
    }
    if (update.snapshot) update = { ...update, executiveSnapshot: null };
    const changedLifetime = roles.viewLifetimeChanged(this.view, update);
    this.syncUnloadWarning();
    this.view = {
      ...this.view,
      boardCurrent: false,
      ...update,
      viewEpoch: (this.view.viewEpoch ?? 0) + (changedLifetime ? 1 : 0),
      recovering: this.recoveryPending,
      recoveryStorageUnavailable: this.recoveryStorageUnavailable,
      pendingCount: (this.pending ? 1 : 0) + this.queue.length,
      waitingBeds: waitingBedKeys([this.pending, ...this.queue], update.snapshot, this.view.snapshot),
      unconfirmedSave: this.pending !== null || this.queue.length > 0 || this.recoveryPending,
      waiting: this.offlineHold ? (this.pending ? 1 : 0) + this.queue.length : 0,
    };
    if ("accessUntil" in update) {
      clearTimeout(this.accessTimer);
      const deadline = this.view.accessUntil;
      if (Number.isFinite(deadline)) {
        const expire = () => {
          if (this.disposed || this.view.accessUntil !== deadline) return;
          const remaining = deadline! - Date.now();
          if (remaining > 0) {
            this.accessTimer = setTimeout(expire, Math.min(2_147_483_647, remaining));
            return;
          }
          this.viewGeneration += 1;
          this.roleLifetime.abort();
          this.roleLifetime = new AbortController();
          if (this.pending && this.sentCommandId === this.pending.commandId)
            this.settle(
              this.pending.commandId,
              "failed",
              "Access expired while this action was being saved. Its outcome is uncertain; review the board after reconnecting.",
            );
          this.cancelAll(`Access expired. ${saveProblem("notReady")}`);
          this.clearRecovery();
          forgetDowntimePack();
          this.publish({
            snapshot: null,
            accessUntil: undefined,
            status: "unavailable",
            error: "Access verification expired. Reconnect to confirm your current role before viewing records.",
          });
        };
        // Longer delays overflow browser timers; check again without ending future access.
        this.accessTimer = setTimeout(expire, Math.min(2_147_483_647, Math.max(0, deadline! - Date.now())));
      }
    }
    this.options.changed(this.view);
  }
  /** `serverTime`: the server's time in the same answer (L1); `desk`: its desk, so cover keeps drafts (R2-24-7). */
  private adopt(snapshot: SharedSnapshot, serverTime?: number, desk?: object) {
    const unchanged = checkSharedSnapshot(snapshot, this.rawPayload, isValidSharedState);
    if (Number.isFinite(snapshot.accessUntil)) {
      if (!Number.isFinite(this.view.accessUntil) || snapshot.accessUntil! < this.view.accessUntil!)
        this.publish({ accessUntil: snapshot.accessUntil });
    }
    const held = this.view.snapshot;
    if (snapshot.revision >= (held?.revision ?? 0)) {
      const generationChanged = held && snapshot.payload.state.worldGeneration !== held.payload.state.worldGeneration;
      if (generationChanged) this.worldEpoch++;
      this.clash.note(snapshot);
      // Cached and in-flight archive rows belong to the access view and world that requested them.
      if (held && (snapshot.accessContext !== held.accessContext || generationChanged)) {
        this.archive = null;
        this.archiveAsked = null;
        this.archiveEpoch++;
      }
      // PS-06: reuse unchanged records and lists, including on permission-only full polls.
      if (!unchanged) this.rawPayload = reuseUnchangedPayload(this.rawPayload, snapshot.payload);
      const raw = this.rawPayload!;
      const payload = reuseUnchangedPayload(held?.payload, this.withArchive(raw, snapshot.accessContext));
      if (this.options.manageDrafts !== false && snapshot.accessContext !== undefined)
        bindReferralDraftAccessContext(snapshot.accessContext, desk);
      // A missing, malformed or stale sibling clears the display; only the outer response sets the lifetime.
      const partialView =
        bindSharedPartialView?.(snapshot.partialView, {
          revision: snapshot.revision,
          accessContext: snapshot.accessContext ?? null,
        }) ?? undefined;
      this.liveSibling = partialView;
      const receivedAt = Date.now();
      this.publish({
        boardClock: anchorSharedBoard(this.view.boardClock, snapshot, receivedAt, serverTime),
        snapshot: {
          ...snapshot,
          payload,
          ...cutShortFlag(this.archive, snapshot.payload.state.worldGeneration, snapshot.accessContext),
          ...(this.archiveFailedEpoch === this.archiveEpoch ? { archiveFailed: true as const } : {}),
          partialView: this.withArchivePartial(
            partialView,
            snapshot.payload.state.worldGeneration,
            snapshot.accessContext,
          ),
        },
        receivedAt,
      });
      this.noteOpenSheets();
      const archived = snapshot.archived;
      if (
        typeof archived === "number" &&
        archived > 0 &&
        (archived !== this.archive?.count || this.archive.generation !== snapshot.payload.state.worldGeneration)
      )
        void this.readArchive(archived);
    }
  }
  private async request(path: string, body?: PendingCommand | Record<string, unknown>) {
    try {
      return await this.requestOnce(path, body, false);
    } catch (error) {
      if (error !== FRESH_TOKEN) throw error;
      return this.requestOnce(path, body, true);
    }
  }
  private async requestOnce(
    path: string,
    body: PendingCommand | Record<string, unknown> | undefined,
    retried: boolean,
  ) {
    if (roles.refusesRecordPath(this.view, path))
      throw new Error("Record operations are unavailable for aggregate reporting.");
    const roleSignal = this.roleLifetime.signal;
    const generation = this.viewGeneration;
    const grantGeneration = this.grantGeneration;
    const authenticatedActor = this.options.authenticatedActorId?.();
    const workspaceRead = path === "/v1/workspace" || path.startsWith("/v1/workspace?");
    const tvRead = workspaceRead && globalThis.location?.pathname.startsWith("/bedchart/bed-meeting");
    const current = () => {
      if (
        this.options.authenticatedActorId &&
        (!authenticatedActor || authenticatedActor !== this.options.authenticatedActorId())
      ) {
        this.cancelForRoleChange();
        this.clearRecovery();
        this.publish({ snapshot: null, eventLog: [], access: undefined, actorId: null, status: "unavailable" });
        throw new Error("The signed-in account changed; reconnect.");
      }
      if (generation !== this.viewGeneration || (workspaceRead && grantGeneration !== this.grantGeneration))
        throw new Error("The working view changed; try again.");
    };
    let token: string;
    // #817: a queued save stops the poll even while the poll still waits for its token.
    const pollSignal = workspaceRead ? this.pollAbort?.signal : undefined;
    try {
      // Audit 24-3 SM-2: the retry after a 401 forces one refresh, so it never re-sends the same token.
      const auth = Promise.resolve().then(() =>
        retried ? this.options.token({ refresh: true }) : this.options.token(),
      );
      [, token] = await Promise.all([loadSharedStateCheck(), untilAborted(auth, pollSignal)]);
    } catch (error) {
      if (this.disposed || roleSignal.aborted || pollSignal?.aborted) throw error;
      if (
        generation === this.viewGeneration &&
        (!workspaceRead || grantGeneration === this.grantGeneration) &&
        error instanceof WardAuthError &&
        error.kind === "session"
      ) {
        const unsaved = this.unsavedNow();
        this.clearRecovery();
        this.settleForSessionEnd(body, error.message, false);
        this.cancelAll("The session ended. Sign in and review the board before trying again.");
        this.roleLifetime.abort();
        this.roleLifetime = new AbortController();
        this.publish({ snapshot: null, eventLog: [], status: "not-authorised", error: error.message, unsaved });
      }
      throw error;
    }
    current();
    if (this.disposed || roleSignal.aborted) throw new Error("Connection closed");
    const stored = this.workingAs();
    const workingAs = stored && (stored === "bootstrap" || UUID.test(stored)) ? stored : null;
    let sentBinding: roles.SentBinding | undefined;
    const send = async (as: string | null) => {
      // A token wait may outlive the ready board. Check at the actual access-write boundary too.
      if (
        body &&
        (path.startsWith("/v1/workspace/access/") || path === "/v1/workspace/break-glass") &&
        !this.accessChangeAllowed(path === "/v1/workspace/access/request")
      )
        throw new Error(`Shared access changes are unavailable. ${saveProblem("notReady")}`);
      if (path === "/v1/workspace/commands" && body && "commandId" in body) {
        if (Number.isFinite(this.view.accessUntil) && this.view.accessUntil! <= Date.now())
          throw new Error(`Access expired. ${saveProblem("notReady")}`);
        // H2 (mechanics and clock audit, 14 Nov 2026): while the browser says it is offline the save
        // is not sent, so its reload record stays "queued" (certainly not sent), never "sent".
        if (typeof navigator !== "undefined" && navigator.onLine === false)
          throw new TypeError("Offline: the save was not sent");
        if (!this.recoveryWrite(body.commandId as string)) throw new Error(saveProblem("recoveryNotRecorded"));
        this.sentCommandId = body.commandId as string;
      }
      if (body && this.options.authenticatedActorId)
        sentBinding =
          roles.sentBindingFor(this.view, authenticatedActor, this.roleEpoch, this.grantGeneration) ?? sentBinding;
      const response = await timedFetch(this.options.fetch ?? fetch)(`${this.options.baseUrl}${path}`, {
        method: body ? "POST" : "GET",
        cache: "no-store",
        headers: {
          authorization: `Bearer ${token}`,
          ...(workspaceRead && this.options.incremental ? { accept: "application/json; ward-workspace-delta=1" } : {}),
          ...(body ? { "content-type": "application/json" } : {}),
          ...(as ? { "x-ward-working-as": as } : {}),
          // The server logs a whole read from the bed meeting TV board as "tv" (H-0731).
          ...(tvRead ? { "x-ward-screen": "tv" } : {}),
          // S6: tells the server a poll follows real input, so it counts as use (not just a timer).
          ...(!body && takeRecentUserInput() ? { "x-ward-active": "1" } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
        signal: anySignal([
          AbortSignal.timeout(15000),
          this.lifetime.signal,
          roleSignal,
          ...(workspaceRead && this.pollAbort ? [this.pollAbort.signal] : []),
        ]),
      });
      if (this.disposed || roleSignal.aborted) throw new Error("Connection closed");
      const parsed = await response.json().catch(() => null);
      // R15 (30 Nov 2026 audit): only the server's own reply counts as "answered"; a gateway fault holds saves.
      if (path === "/v1/workspace/commands") this.saveAnswered = isServerOwnReply(response.status, parsed);
      const deviceNow = Date.now();
      this.serverLead = serverClockLead(parsed, deviceNow) ?? this.serverLead;
      const value = onDeviceClock(parsed, deviceNow);
      current();
      if (this.disposed || roleSignal.aborted) throw new Error("Connection closed");
      const noRole = response.status === 403 && (value?.code === "no-role" || value?.error === NO_ROLE);
      return { response, value, noRole };
    };
    // Audit 8 (#1571): an ended session or role forgets the downtime pack, as the access deadline does.
    const denied = (error: string) => {
      const unsaved = this.unsavedNow(!!body && body === this.pending);
      this.clearRecovery();
      forgetDowntimePack();
      this.settleForSessionEnd(body, error, true);
      this.cancelAll(saveProblem("sessionEnded"), saveProblem("sessionEndedWhileSaving"));
      this.roleLifetime.abort();
      this.roleLifetime = new AbortController();
      this.publish({ snapshot: null, eventLog: [], status: "not-authorised", error, unsaved });
      return new Error("Access denied");
    };
    const settleForRoleGate = () => {
      this.clearRecovery();
      if (this.pending && body === this.pending)
        this.settle(this.pending.commandId, "refused", saveProblem("roleEnded"));
      this.cancelForRoleChange();
    };
    const gate = (update: Partial<SharedView>) => {
      this.clearRecovery();
      forgetDowntimePack();
      settleForRoleGate();
      this.roleLifetime.abort();
      this.roleLifetime = new AbortController();
      this.publish({ snapshot: null, eventLog: [], error: null, ...update });
      return new Error("Waiting on the person");
    };
    const answer = await send(workingAs);
    current();
    if (answer.noRole && workingAs) {
      // The working role has ended or been removed. Forget it, even when the external setter cannot
      // persist that; never re-send a write under a remaining role the server would pick by default.
      this.workAs(null);
      if (body) {
        // Commands queued or awaiting retry were made under the ended role, so they go too. The desk
        // is cleared, so nothing more can be queued, and read again in full before any change.
        settleForRoleGate();
        this.roleEpoch += 1;
        this.viewGeneration += 1;
        this.publish({ snapshot: null, eventLog: [] });
        this.needsRefresh = true;
        queueMicrotask(() => {
          if (!this.busy && this.needsRefresh) {
            this.needsRefresh = false;
            void this.refresh();
          }
        });
        const ended = {
          code: "role-ended",
          error: "The role this tab was working as has ended. Review the current desk before making changes.",
        };
        return { response: new Response(JSON.stringify(ended), { status: 422 }), value: ended };
      }
      // A read invalidates every concurrent request, including access steps waiting for a token. A
      // fresh read chooses from the remaining roles without the old cache.
      this.viewGeneration += 1;
      const changed = gate({ status: "loading" });
      void this.refresh();
      throw changed;
    }
    const { response, value, noRole } = answer;
    // A powerful step needs a fresh sign-in. The caller asks for the password and tries again.
    if (response.status === 401 && value?.code === "step-up") return { response, value };
    const noRoleReason = typeof value?.code === "string" ? value.code : undefined;
    if (noRole) throw gate({ status: "no-role", canRequest: value?.canRequest === true, noRoleReason });
    // A role refusal on an access step or the record access log comes back as its reason, not as a sign-out.
    if (response.status === 403 && (path.startsWith("/v1/workspace/access") || path === "/v1/workspace/record-access"))
      return { response, value };
    // The sign-in reached the session limit (ISM-0428): signed out, with the server's reason.
    // Or it was signed out, here or on another tab: the server refuses its tokens at once.
    if (response.status === 401 && (value?.code === "session-limit" || value?.code === "signed-out"))
      throw denied(typeof value.error === "string" ? value.error : "Signed out. Sign in again to carry on.");
    // A4-02: only the server's own JSON refusal ends the session. A first 401 is retried once with a
    // fresh token (a command keeps its id, so it can't run twice); a proxy's 401/403 is lost network.
    if (response.status === 401 || response.status === 403) {
      if (typeof value?.error !== "string") throw new Error("Workspace unavailable");
      if (response.status === 401 && !retried) throw FRESH_TOKEN;
      // Audit 24-3 SV-6: the server's own reason, as for `signed-out` and `session-limit` above.
      throw denied(value.error);
    }
    // The server holds more than one role for this account and needs to be told which.
    if (response.status === 409 && value?.code === "choose-role") {
      const choices = roles.roleChoices(value.choices);
      const held = retried || this.workingAs() ? null : roles.heldDesk(this.view, choices);
      if (held) {
        this.workAs(held);
        throw FRESH_TOKEN;
      }
      throw gate({ status: "choose-role", choices });
    }
    if (value === null) throw new Error("Workspace unavailable");
    if (path === "/v1/workspace/commands" && body && response.ok)
      checkCommandReceipt(value, this.rawPayload, isValidSharedState);
    if (this.options.authenticatedActorId && (workspaceRead || value.snapshot || path === "/v1/workspace/commands")) {
      const rebound = await roles.verifyResponseBinding(
        {
          ...this.bindingHost(),
          current,
          cancelQueued: () => this.cancelQueued(),
          clearRecovery: () => this.clearRecovery(),
          hasPending: () => !!this.pending,
          newRoleEpoch: () => {
            this.roleEpoch++;
            this.roleLifetime.abort();
            this.roleLifetime = new AbortController();
          },
          roleEpoch: () => this.roleEpoch,
          grantGeneration: () => this.grantGeneration,
        },
        { path, body, response, value, sentBinding, authenticatedActor, workspaceRead },
      );
      if (rebound) return rebound;
    }
    return { response, value };
  }
  tabPollingScope(): string | null {
    return this.disposed ? null : wardTabPollingScope(this.view, this.options.authenticatedActorId?.());
  }

  abortPoll() {
    this.pollAbort?.abort();
  }

  receivePeerPoll(value: unknown) {
    const reply = readWardPeerPoll(value, this.tabPollingScope(), this.view, this.restoreMarker);
    if (reply === "unavailable") {
      if (!this.busy && this.view.status === "ready")
        this.publish({ status: "unavailable", error: saveProblem("notRefreshed") });
    } else if (reply === "refresh") void this.refresh();
    else if (reply) void this.trackRead(reply);
  }

  refresh = () => this.trackRead();

  private trackRead(peer?: Record<string, unknown>): Promise<"skipped" | void> {
    return this.busy ? Promise.resolve("skipped") : this.reads.track(this.readWorkspace(peer));
  }

  private async readWorkspace(peer?: Record<string, unknown>): Promise<void> {
    // Audit 4 A4-03: a save waiting on Retry does not stop the board being read: reads change
    // nothing. Held saves go once a read succeeds; the server still refuses a stale one (CS-19).
    if (this.disposed || this.gated()) return;
    this.busy = true;
    let resend = false;
    const poll = (this.pollAbort = new AbortController());
    const roleSignal = this.roleLifetime.signal;
    const generation = this.viewGeneration;
    const grantGeneration = this.grantGeneration;
    const authenticatedActor = this.options.authenticatedActorId?.();
    const initialScope = this.tabPollingScope();
    try {
      const current = this.view.executiveSnapshot ?? this.view.snapshot;
      const epoch = this.roleEpoch;
      // The poll names its revision; unchanged answers clock only. The access context lets members get
      // "not modified" too (F-04); left out once a minute so time-limited records drop off.
      const context =
        current?.accessContext && Date.now() - this.fullReadAt < FULL_READ_EVERY_MS
          ? `&context=${current.accessContext}`
          : "";
      const whole = "/v1/workspace";
      const basis = this.deltaBasis;
      const raw = this.rawPayload;
      const canPatch =
        this.options.incremental && context && basis && basis.raw === raw && basis.revision === current?.revision;
      const path =
        current && (!this.options.incremental || !current.accessContext || context)
          ? `/v1/workspace?since=${current.revision}${context}${canPatch ? `&basis=${basis.key}` : ""}`
          : whole;
      let { response, value } = peer ? { response: { ok: true }, value: peer } : await this.request(path);
      let incremental = false;
      if (!peer && response.ok && value?.delta !== undefined) {
        const folded =
          canPatch && raw && current && !("kind" in current)
            ? restoreWorkspaceDelta(raw, current, value.snapshot, value.delta)
            : null;
        if (folded) {
          try {
            checkSharedSnapshot(folded, raw, isValidSharedState);
            value.snapshot = folded;
            incremental = true;
          } catch {
            // The held board is still intact. A whole read can establish a new delta basis.
          }
        }
        if (!incremental) ({ response, value } = await this.request(whole));
      }
      // The role ended or a grant landed while this read was out: drop it; the follow-up read replaces it.
      if (generation !== this.viewGeneration || grantGeneration !== this.grantGeneration || epoch !== this.roleEpoch)
        return;
      if (!response.ok) throw new Error("Workspace unavailable");
      const workspaceId =
        typeof value.workspaceId === "string" && value.workspaceId.trim() ? value.workspaceId : undefined;
      // Drill 4: a new restore marker (a database restore): read the board whole; waiting saves get a 409.
      const restoreMarker = typeof value.restoreMarker === "string" ? value.restoreMarker : null;
      const restored = this.restoreMarker !== undefined && restoreMarker !== this.restoreMarker;
      this.restoreMarker = restoreMarker;
      if (this.view.snapshot && workspaceId !== this.view.workspaceId) {
        // The endpoint may have been rebound to another workspace at the same revision. Retire
        // its commands, openings and receipt before asking for that workspace's full board.
        this.retireWorkingView();
        this.publish({
          snapshot: null,
          workspaceId,
          eventLog: [],
          access: undefined,
          actorId: null,
          status: "loading",
          error: null,
        });
        return;
      }
      if (restored && (this.view.snapshot || this.view.executiveSnapshot)) {
        pinToBoard(this.queue, this.sheetSeen, this.held(), false);
        this.ownSeen.clear();
        [this.headRevision, this.needsRefresh] = [0, true];
        return this.publish({ snapshot: null, workspaceId, status: "loading", error: null });
      }
      const bound = await roles.bindWorkspaceReply(
        {
          ...this.bindingHost(),
          stale: () =>
            this.disposed ||
            roleSignal.aborted ||
            generation !== this.viewGeneration ||
            grantGeneration !== this.grantGeneration ||
            epoch !== this.roleEpoch,
          canSwitch: () => !!this.workingAs(),
          fullRead: () => {
            this.fullReadAt = Date.now();
          },
        },
        { current, value, authenticatedActor, authenticatedActorId: this.options.authenticatedActorId },
      );
      if (!bound) return;
      const actualAccess = bound.access;
      if (Number.isFinite(value.accessUntil) && value.accessUntil <= Date.now())
        throw new Error("Access verification expired");
      if (value?.notModified === true) {
        if (!current || "kind" in current || value.revision !== current.revision || !Number.isFinite(value.now))
          throw new Error("Incompatible workspace data");
        if (this.view.snapshot === current) {
          const receivedAt = Date.now();
          const update = notModifiedUpdate(current, value.now, receivedAt);
          this.publish({
            ...update,
            boardClock: anchorSharedBoard(
              this.view.boardClock,
              update.snapshot ?? current,
              receivedAt,
              value.serverTime,
            ),
          });
        }
      } else {
        this.adopt(value.snapshot, value.serverTime, { ...value, access: actualAccess });
        if (!incremental) this.fullReadAt = Date.now();
        this.deltaBasis =
          this.rawPayload &&
          this.view.snapshot?.revision === value.snapshot.revision &&
          typeof value.basis === "string" &&
          WORKSPACE_BASIS.test(value.basis)
            ? { key: value.basis, revision: value.snapshot.revision, raw: this.rawPayload }
            : null;
      }
      // Gate nested dispatches from changed() before exposing a recovered board as ready.
      try {
        this.recoveryPending =
          !this.pending &&
          !this.queue.length &&
          (this.recoveryPending || readCommandRecovery(this.options.recoveryStorage).entries.length > 0);
      } catch {
        /* Storage unavailable. */
      }
      this.publish({
        ...(this.pending && !this.pacing.limited // M53: in a 429's wait the save sends itself; stay ready.
          ? {
              status: "unavailable" as const,
              boardCurrent: true,
              error: "Your last change was not confirmed. The board is up to date. Press Retry to send it.",
            }
          : { status: "ready" as const, error: this.view.status === "unavailable" ? null : this.view.error }),
        access: actualAccess,
        workspaceId,
        workingAs: typeof value.workingAs === "string" ? value.workingAs : null,
        actorId: typeof value.actorId === "string" ? value.actorId : null,
        canSwitch: !!this.workingAs(),
        covers: roles.sharedCovers(value.covers, this.view.covers),
        choices: undefined,
        canRequest: undefined,
        accessUntil: Number.isFinite(value.accessUntil) ? value.accessUntil : undefined,
        receiptScope: typeof value.receiptScope === "string" ? value.receiptScope : undefined,
      });
      const scope = this.tabPollingScope();
      if (!peer && scope && !poll.signal.aborted) {
        // The authenticated result is safe for this exact session and scope. Send the original
        // live projection, without this tab's archive, open record details or queued edits.
        const reply = { ...value };
        delete reply.delta;
        this.options.publishPoll?.({ scope, reply });
      }
      await this.recoverReceipt();
      resend = this.offlineHold && (this.pending !== null || this.queue.length > 0);
    } catch {
      if (
        generation === this.viewGeneration &&
        grantGeneration === this.grantGeneration &&
        !roleSignal.aborted &&
        !poll.signal.aborted &&
        !this.gated()
      ) {
        if (peer) return;
        if (!this.offlineHold) this.cancelQueued(saveProblem("queuedNotRefreshed"));
        this.publish({
          status: "unavailable",
          error: saveProblem("notRefreshed"),
        });
        if (initialScope) this.options.publishPoll?.({ scope: initialScope, unavailable: true });
      }
    } finally {
      this.busy = false;
      this.pollAbort = null;
      if (resend && !this.disposed) void this.drain();
      if (!this.disposed && this.needsRefresh) {
        this.needsRefresh = false;
        void this.refresh();
      }
      if (generation !== this.viewGeneration && this.view.status === "loading") await this.refresh();
      else if (this.queue.length && this.view.status === "ready") void this.drain();
    }
  }
  dispatch = (event: WardFlowEvent): Promise<WardCommandOutcome> => this.enqueue(event, false);
  /** Feedback and Undo need this command's full accepted snapshot, even in a queued burst. */
  dispatchConfirmed = (event: WardFlowEvent): Promise<WardCommandOutcome> => this.enqueue(event, true);
  private enqueue(event: WardFlowEvent, confirmed: boolean): Promise<WardCommandOutcome> {
    const commandId = (this.options.commandId ?? (() => crypto.randomUUID()))();
    if (
      !this.view.snapshot ||
      !(["ready", "saving"].includes(this.view.status) || (this.offlineHold && this.view.status === "unavailable")) ||
      this.disposed ||
      this.recoveryPending ||
      (Number.isFinite(this.view.accessUntil) && this.view.accessUntil! <= Date.now())
    )
      return Promise.resolve({
        commandId,
        status: "cancelled",
        message: saveProblem("notReady"),
      });
    const roleSignal = this.roleLifetime.signal;
    const generation = this.viewGeneration;
    const worldEpoch = this.worldEpoch;
    const worldGeneration = this.view.snapshot.payload.state.worldGeneration;
    const replacesWorld = event.type === "RESET_SCENARIO" || event.type === "SET_SCENARIO";
    const currentOutcome = (outcome: WardCommandOutcome): WardCommandOutcome => {
      return {
        ...outcome,
        isCurrent: () =>
          !this.disposed &&
          !roleSignal.aborted &&
          generation === this.viewGeneration &&
          (this.worldEpoch === worldEpoch ||
            (replacesWorld &&
              outcome.status === "accepted" &&
              this.worldEpoch === worldEpoch + 1 &&
              this.view.snapshot?.payload.state.worldGeneration === worldGeneration + 1)),
        canUndo: () => !!this.view.snapshot && ["ready", "saving"].includes(this.view.status),
      };
    };
    const confirmation = new Promise<WardCommandOutcome>((resolve) =>
      this.confirmations.set(commandId, (outcome) => resolve(currentOutcome(outcome))),
    );
    const completion = new Promise<WardCommandOutcome>((resolve) =>
      this.completions.set(commandId, (outcome) => {
        resolve({
          ...currentOutcome(outcome),
          confirmation,
        });
      }),
    );
    const anchor = this.view.boardClock;
    this.queue.push({
      event,
      commandId,
      confirmed: confirmed || event.type === "RESET_SCENARIO" || event.type === "SET_SCENARIO",
      worldEpoch: this.worldEpoch,
      sheets: this.openSheetsNoted(),
      // H1: the board minute the person pressed this at, as the board showed it.
      ...(anchor ? { actedAt: anchoredBoardNow(anchor, Date.now()) } : {}),
    });
    // Made while offline: pinned now, before a resend can adopt a newer board.
    this.recoveryWrite(commandId, "queued");
    if (this.offlineHold)
      pinToBoard(this.queue.slice(-1), this.sheetSeen, this.held(), this.view.status === "unavailable", this.ownSeen);
    // #817: a poll in flight is stopped (reads change nothing) so the save goes now, not after it.
    this.pollAbort?.abort();
    this.publish({});
    void this.drain();
    return completion;
  }
  private async drain() {
    if (this.busy || this.disposed || this.pacing.limited) return;
    this.busy = true;
    const generation = this.viewGeneration;
    let refusal: string | null = null; // Audit M10: kept on the board (see `joinNotes`).
    try {
      while (!this.disposed && (this.pending || this.queue.length)) {
        if (!this.pending) {
          const snapshot = this.view.snapshot;
          const queued = this.queue.shift();
          if (!snapshot || !queued) break;
          if (queued.worldEpoch !== this.worldEpoch) {
            this.settle(queued.commandId, "cancelled", saveProblem("replaced"));
            continue;
          }
          const basis = this.basis(queued.sheets);
          this.pendingSheets = basis ? queued.sheets : undefined;
          this.pendingOffline = !!queued.offline;
          const expectedRevision = basis?.revision ?? Math.max(snapshot.revision, this.headRevision);
          const seen = basis ? basis.records : ownSeenSince(this.ownSeen, expectedRevision);
          this.pending = makePendingCommand(queued, expectedRevision, seen, this.queue.length > 0);
        }
        this.publish({ status: "saving", error: refusal });
        const command = this.pending;
        const grantGeneration = this.grantGeneration;
        const epoch = this.roleEpoch;
        this.saveAnswered = false;
        const { response, value } = await this.request("/v1/workspace/commands", command);
        const clash = response.status === 409 && (await this.clash.for(value, command, this.view, this.pendingOffline));
        // An ended role is this command's own definitive answer, though it also bumps the generation.
        if (generation !== this.viewGeneration && value?.code !== "role-ended") return;
        if (
          command.reply === "atomic-urgency" &&
          response.status === 400 &&
          value?.error === LEGACY_ATOMIC_URGENCY_REFUSAL
        ) {
          // If its caller has already seen an unconfirmed answer, this 400 only describes the
          // retry. Settle the original ID under the server's receipt lock before retiring it.
          const receipt = this.completions.has(command.commandId)
            ? undefined
            : await this.readCommandReceipt(command.commandId, true).catch(() => null);
          if (generation !== this.viewGeneration || this.disposed || this.pending !== command) return;
          if (receipt === null) {
            this.publish({ status: "unavailable", error: URGENCY_RECEIPT_UNAVAILABLE });
            break;
          }
          this.sentCommandId = null;
          this.pending = null;
          if (receipt) {
            const { status, message, partly, recovery } = legacyUrgencyOutcome(receipt.outcome);
            this.settle(command.commandId, status, message, undefined, receipt, partly);
            this.needsRefresh = true;
            this.offlineHold = this.queue.length > 0;
            this.publish({ status: "unavailable", boardCurrent: false, error: null, recovery });
            break;
          }
          this.settle(command.commandId, "refused", LEGACY_ATOMIC_URGENCY_REFUSAL);
          this.publish({ status: "ready", error: refusal });
          continue;
        }
        if (response.status >= 500) throw new Error("Save not confirmed");
        if (response.status === 429) {
          // M53: refused before any work, so every save is kept and sent again after Retry-After.
          this.sentCommandId = null;
          this.pacing.holdFor(
            response,
            () => void this.drain(),
            () => this.busy,
          );
          for (const kept of [...(this.pending ? [this.pending] : []), ...this.queue])
            this.settle(kept.commandId, "failed", saveProblem("busy"));
          this.publish({ status: "ready", error: saveProblem("busy") });
          break;
        }
        if (value.responseBindingChanged) {
          this.sentCommandId = null;
          this.clearRecovery(command.commandId);
          this.pending = null;
          this.settle(command.commandId, response.ok ? "accepted" : "refused");
          this.needsRefresh = true;
          this.publish({ status: "unavailable", error: boardNotRefreshed(response.ok) });
          break;
        }
        let reconciliationFailed = false;
        if (value.snapshot && epoch === this.roleEpoch) {
          if (grantGeneration === this.grantGeneration) this.adopt(value.snapshot);
          else {
            // The command has its definitive answer; a permissions-only read must not retry or reclassify it.
            this.pending = null;
            this.publish({});
            this.settle(
              command.commandId,
              response.ok ? "accepted" : "refused",
              response.ok ? undefined : typeof value.error === "string" ? value.error : "The action was not applied.",
              response.ok ? value.snapshot.payload.state.undoRecords : undefined,
              response.ok ? value : undefined,
            );
            // Keep the definitive result but read the newly granted view (a concurrent grant retries it).
            try {
              let latest: Awaited<ReturnType<typeof this.request>>;
              for (;;) {
                const readGrantGeneration = this.grantGeneration;
                try {
                  latest = await this.request("/v1/workspace");
                  if (generation !== this.viewGeneration) return;
                  if (readGrantGeneration !== this.grantGeneration) continue;
                  break;
                } catch (error) {
                  if (generation === this.viewGeneration && readGrantGeneration !== this.grantGeneration) continue;
                  throw error;
                }
              }
              if (!latest.response.ok) throw new Error("Save not confirmed");
              this.adopt(latest.value.snapshot);
            } catch {
              if (generation !== this.viewGeneration || this.disposed || this.gated()) return;
              reconciliationFailed = true;
            }
          }
        } else if (response.ok && Number.isSafeInteger(value.commandRevision)) {
          // A command on an older revision can land on saves this tab hasn't seen, so its base moves
          // on only when nothing came in between; else later commands check against what it saw.
          if (value.commandRevision === command.expectedRevision + 1)
            this.headRevision = Math.max(this.headRevision, value.commandRevision);
          else this.needsRefresh = true;
        }
        // Keep the uncertain-save marker until the returned board has passed adoption checks.
        this.sentCommandId = null;
        this.clearRecovery(command.commandId);
        if (response.ok)
          this.ownSaveLanded(
            command.expectedRevision,
            value.commandRevision ?? value.snapshot?.revision,
            this.pendingSheets,
            value.covered,
          );
        this.publish({
          eventLog: appendSharedCommandLog(this.view.eventLog, command.event, response.ok, value?.enteredOffline),
        });
        this.pending = null;
        if (reconciliationFailed) {
          this.cancelQueued();
          if (
            response.ok &&
            value.snapshot.payload.state.worldGeneration !== this.view.snapshot?.payload.state.worldGeneration
          )
            this.worldEpoch++;
          this.settle(
            command.commandId,
            response.ok ? "accepted" : "refused",
            response.ok ? undefined : typeof value.error === "string" ? value.error : "The action was not applied.",
            response.ok ? value.snapshot.payload.state.undoRecords : undefined,
            response.ok ? value : undefined,
          );
          this.publish({
            status: "unavailable",
            error: boardNotRefreshed(response.ok),
          });
          return;
        }
        if (!response.ok) {
          const scoped = conflict.definiteRefusal(response.status, value);
          if (scoped) this.cancelQueuedOn(command.event, value, response.status === 422);
          else this.cancelQueued();
          if (response.status === 409) {
            // The person has been told; open popups are checked against the board from here on.
            this.sheetSeen = conflict.keepBasis(scoped && this.queue, this.sheetSeen, command.expectedRevision);
            if (!value?.snapshot) this.needsRefresh = true;
            else this.noteOpenSheets();
          }
          this.publish({
            status: "ready",
            error:
              response.status === 409
                ? (scoped && clash) || saveProblem("changedMeanwhile")
                : refusalText(response.status, value, command.event.role === "demo"),
          });
          this.settle(command.commandId, "refused", this.view.error ?? "The action was not applied.");
          refusal = this.view.error;
          if (scoped && this.queue.length) continue;
          break;
        }
        if (!value.snapshot && (command.event.type === "RESET_SCENARIO" || command.event.type === "SET_SCENARIO"))
          this.worldEpoch++;
        const partly = value.outcome === "partly" && typeof value.error === "string" ? value.error : undefined;
        this.settle(command.commandId, "accepted", undefined, value.snapshot?.payload.state.undoRecords, value, partly);
        // Audit E-05: the board's message line names the ward that was not asked, as the local refusal note does.
        const note = partly ? `Sent to the suitable wards only. ${sentence(partly)}` : null;
        // A later accepted save settles an earlier read-outcome ("A previous uncertain save was not
        // applied"): the server has answered, so the line clears itself unless a receipt is still open.
        const stale = this.view.recovery !== undefined && !this.view.recovering && !this.recoveryPending;
        this.publish({
          status: "ready",
          error: conflict.joinNotes(refusal, note),
          ...(stale ? { recovery: undefined, recoveryResults: undefined, boardCurrent: this.view.boardCurrent } : {}),
        });
      }
    } catch {
      if (generation === this.viewGeneration) {
        if (this.pending && this.sentCommandId === this.pending.commandId) this.uncertainId = this.sentCommandId;
        if (this.pending) this.settle(this.pending.commandId, "failed", saveProblem("connectionLost"));
        // A server that answered waits on Retry, so a fault is not resent on every poll.
        if (this.saveAnswered || (!this.pending && !this.queue.length)) {
          this.offlineHold = false;
          this.cancelQueued();
        } else this.holdQueued();
      }
      if (generation === this.viewGeneration && !this.disposed && !this.gated() && this.view.status !== "loading")
        this.publish({
          status: "unavailable",
          error: saveProblem("mayNotBeSaved"),
        });
    } finally {
      this.busy = false;
      if (!this.pending && !this.queue.length && this.offlineHold) {
        this.offlineHold = false;
        this.publish({});
      }
      if (generation !== this.viewGeneration && this.view.status === "loading") await this.refresh();
      // A run that ended on a revision-only reply or an ended role reads the board once to catch up.
      if (
        !this.disposed &&
        (this.needsRefresh || (this.headRevision > (this.view.snapshot?.revision ?? 0) && this.view.status === "ready"))
      ) {
        this.needsRefresh = false;
        void this.refresh();
      }
    }
  }
  /** Phone push (feature 4): the calls live in `ward-shared-push-api.ts`. */
  private readonly ask: push.SharedAsk = (path, body) => this.request(path, body);
  referralOpen = (id: string) => referralOpen(this.ask, id);
  pushKey = () => push.pushKey(this.ask);
  pushSubscribe = (subscription: push.PushSubscriptionShape) => push.pushSubscribe(this.ask, subscription);
  pushStatus = (endpoint: string) => push.pushStatus(this.ask, endpoint);
  pushUnsubscribe = (endpoint: string) => push.pushUnsubscribe(this.ask, endpoint);
  pushDesks = () => push.pushDesks(this.ask);
  /** D-80: log an opening best-effort; true only once its H-0731 detail was adopted. */
  async logRecordView(patientId: string, surface: RecordViewSurface, reason?: OnBehalfReasonId): Promise<boolean> {
    if (this.view.executiveSnapshot || !this.view.snapshot) return false;
    const asked = this.recordDetail.view; // H-0731: a logged opening also sends that record's detail.
    try {
      const { response, value } = await this.request("/v1/workspace/record-access", { patientId, surface, reason });
      const held = this.view.snapshot;
      if (!held || !this.rawPayload || !this.recordDetail.take(response.ok ? value : null, asked)) return false;
      const payload = this.withArchive(this.rawPayload, held.accessContext);
      this.publish({ snapshot: { ...held, payload: reuseUnchangedPayload(held.payload, payload) } });
      return true;
    } catch {
      return false; // Logged on the next opening; the page itself is unaffected.
    }
  }
  /**
   * Item 39 (30 Nov 2026 rulings): log a print, copy or download best-effort, with the board revision
   * on screen, so the server can rebuild what was taken out. Sends the kind and revision only. A
   * frozen pack's print passes the revision it was taken at (Codex P2), not the latest one.
   */
  async logExport(kind: WardExportKind, revision?: number): Promise<boolean> {
    const held = this.view.snapshot;
    if (this.disposed || this.view.executiveSnapshot || !held) return false;
    try {
      const { response, value } = await this.request("/v1/workspace/export", {
        kind,
        revision: revision ?? held.revision,
      });
      return response.ok && (value as { logged?: unknown } | null)?.logged === true;
    } catch {
      return false; // The export already happened; the log is best effort.
    }
  }
  /** The board revision on screen, or null before the first read (a frozen pack captures it). */
  heldRevision(): number | null {
    return this.disposed || this.view.executiveSnapshot ? null : (this.view.snapshot?.revision ?? null);
  }
  /** D-80 item 14: the last 7 days' record views, break glass openings and covers given (M58). */
  async readRecordAccess(): Promise<SharedRecordAccess> {
    const { response, value } = await this.request("/v1/workspace/record-access");
    if (!response.ok) throw new Error("Record access could not be read");
    return {
      views: Array.isArray(value?.views) ? value.views : [],
      openings: Array.isArray(value?.openings) ? value.openings : [],
      covers: Array.isArray(value?.covers) ? value.covers : [],
    };
  }
  /**
   * Audit pages keep completeness and the permitted continuation cursor. P056: rows are reduced to
   * the Activity contract (with this actor's own command id) and refused if the desk changed meanwhile.
   */
  readActivityAuditPage = async (before?: string) => {
    const generation = this.viewGeneration;
    const context = this.view.snapshot?.accessContext;
    const page = await activityAudit.readActivityAuditPage(this.ask, before);
    return { ...page, events: await this.ownActivityEvents(page.events, generation, context) };
  };
  readRoleChanges = () => activityAudit.readRoleChanges(this.ask);
  /** Compatibility for callers that only need the newest permitted audit page. */
  readActivityAudit = async () => {
    const generation = this.viewGeneration;
    const context = this.view.snapshot?.accessContext;
    return this.ownActivityEvents(await activityAudit.readActivityAudit(this.ask), generation, context);
  };
  private async ownActivityEvents(
    events: SharedActivityAuditEvent[],
    generation: number,
    context: string | undefined,
  ): Promise<SharedActivityAuditEvent[]> {
    const { activityAuditEvents } = await import("./ward-own-command-receipt");
    if (this.disposed || generation !== this.viewGeneration || context !== this.view.snapshot?.accessContext)
      throw new Error("Activity could not be read");
    return activityAuditEvents(events);
  }
  /** An outcome belongs to this actor; Undo attribution additionally belongs to this exact desk. */
  readOwnCommand = (commandId: string) => this.readCommandReceipt(commandId);
  private readCommandReceipt(commandId: string, settle = false) {
    return boundCommandReceipt(commandId, settle, this.ask, () =>
      (settle || this.view.status === "ready") && this.accessChangeAllowed()
        ? commandReceiptDesk(this.view, this.options.authenticatedActorId?.(), [
            this.viewGeneration,
            this.grantGeneration,
            this.roleLifetime.signal,
          ])
        : null,
    );
  }
  /** End the server sign-in immediately; true only when the server recorded it. */
  async signOutServer(): Promise<boolean> {
    const { response, value } = await this.request("/v1/workspace/sign-out", {});
    return response.ok && value?.signedOut === true;
  }
  /** Work as one of this account's roles (`choose-role`), then read the board again. */
  chooseRole = (workingAs: string) => {
    if (workingAs !== "bootstrap" && !UUID.test(workingAs)) return;
    this.openAs(workingAs);
  };
  /** Forget the role worked as, so the server lists this account's roles again. */
  switchRole = () => this.openAs(null);
  private openAs(id: string | null) {
    this.retireWorkingView();
    this.workAs(id);
    this.publish({ snapshot: null, eventLog: [], status: "loading", choices: undefined, error: null });
    void this.refresh();
  }
  private workAs(id: string | null) {
    this.workingAsOverride = id;
    this.options.workingAs?.set(id);
  }
  private accessChangeAllowed(requestingRole = false): boolean {
    if (
      this.disposed ||
      this.recoveryPending ||
      (Number.isFinite(this.view.accessUntil) && this.view.accessUntil! <= Date.now())
    )
      return false;
    if (requestingRole && this.view.status === "no-role") return true;
    return !!this.view.snapshot && ["ready", "saving"].includes(this.view.status);
  }
  private keyedRequest(path: string, d: Record<string, unknown>) {
    return this.intentKeys.send([this.viewGeneration, path], d, this.options.commandId, (b) => this.request(path, b));
  }
  /** A change on an access route: done, a fresh sign-in first, or the server's reason. */
  private async change(path: string, body: Record<string, unknown>, keyed = false): Promise<SharedChangeResult> {
    if (!this.accessChangeAllowed(path === "/v1/workspace/access/request"))
      return "Shared access changes are unavailable. Reconnect and finish checking any uncertain save first.";
    const { response, value } = await (keyed ? this.keyedRequest(path, body) : this.request(path, body));
    if (response.ok) return null;
    if (response.status === 401 && value?.code === "step-up") return "step-up";
    if (response.status >= 500) throw new Error("Change not confirmed");
    return typeof value?.error === "string" ? value.error : "The change was not made.";
  }
  /** Roles and open requests inside this access admin's own place. */
  async listAccess(): Promise<SharedAccessDirectory> {
    const lifetime = this.roleLifetime;
    return readAccessDirectory(
      (path) => this.request(path),
      () => lifetime === this.roleLifetime && !lifetime.signal.aborted,
    );
  }
  /** D-80: newest openings; only statewide coordinator and access admin may read them. */
  async listRecordViews(): Promise<SharedRecordView[]> {
    const { response, value } = await this.request("/v1/workspace/record-access");
    if (!response.ok)
      throw new Error(typeof value?.error === "string" ? value.error : "The access log could not be read");
    return Array.isArray(value.views) ? value.views : [];
  }
  /** Migration 17: this account's Help memory; with a body, saves first. */
  async preferences(body?: Record<string, unknown>): Promise<unknown> {
    const { response, value } = await this.request("/v1/workspace/preferences", body);
    if (!response.ok) throw new Error("Saved Help memory could not be read");
    return value;
  }
  /** Proposal 013: this desk's shared forecast history; with a body, records a snapshot or reason first. */
  async forecastHistory(body?: Record<string, unknown>): Promise<unknown> {
    const { response, value } = await this.request("/v1/workspace/forecast-history", body);
    if (!response.ok) throw forecastHistoryFailure(value);
    return value;
  }
  /** Cover given or held by this account, and, for a coordinator, inside its place. */
  async listCovers(): Promise<SharedMembership[]> {
    const { response, value } = await this.request("/v1/workspace/access/cover");
    if (!response.ok) throw new Error(typeof value?.error === "string" ? value.error : "Cover could not be read");
    return Array.isArray(value.covers) ? value.covers : [];
  }
  grantAccess(input: { actorId: string; role: string; scope: unknown; expiresInMinutes: number }) {
    const { actorId, role, scope, expiresInMinutes } = input;
    return this.change("/v1/workspace/access/grant", { actorId, role, scope, expiresInMinutes });
  }
  /** Removes a role, or ends cover early (its giver may too). */
  revokeAccess(membershipId: string) {
    return this.change("/v1/workspace/access/revoke", { membershipId });
  }
  giveCover(input: { actorId: string; scope: unknown; minutes: number; reason: string }) {
    return this.change("/v1/workspace/access/cover", input, true);
  }
  decideRequest(requestId: string, decision: "approved" | "declined", expiresInMinutes: number) {
    return this.change("/v1/workspace/access/decide", { requestId, decision, expiresInMinutes });
  }
  /** Open one out-of-care record read only for the window. The server checks and records the listed
   *  reason (never typed text) and answers with the board, so the record shows at once. */
  async breakGlass(patientId: string, reason: string): Promise<SharedChangeResult> {
    if (!this.accessChangeAllowed())
      return "Opening records is unavailable. Reconnect and finish checking any uncertain save first.";
    const generation = this.viewGeneration;
    const grantGeneration = this.grantGeneration;
    const { response, value } = await this.keyedRequest("/v1/workspace/break-glass", { patientId, reason });
    if (generation !== this.viewGeneration) return "The working view changed; open the record again.";
    if (response.ok) {
      this.grantGeneration += 1;
      try {
        let opened = value;
        if (value.responseBindingChanged || grantGeneration !== this.grantGeneration - 1) {
          // Response order is not commit order. Once another opening has answered, re-read the
          // server's full current grant set instead of accepting an earlier response's subset.
          const latest = await this.request("/v1/workspace");
          if (generation !== this.viewGeneration) return "The working view changed; open the record again.";
          if (!latest.response.ok) throw new Error("Opened view unavailable");
          opened = latest.value;
        }
        if (opened?.snapshot) {
          this.adopt(opened.snapshot);
          if (this.options.authenticatedActorId)
            this.publish({
              access: opened.access,
              actorId: opened.actorId,
              accessUntil: opened.accessUntil,
              status: this.pending ? "saving" : "ready",
            });
        }
      } catch {
        // The next poll reads the board again.
        if (generation !== this.viewGeneration) return "The working view changed; open the record again.";
        if (value.responseBindingChanged) {
          this.needsRefresh = this.busy;
          this.publish({ status: "unavailable", error: boardNotRefreshed(true) });
        }
      }
      return null;
    }
    if (response.status === 401 && value?.code === "step-up") return "step-up";
    if (response.status >= 500) throw new Error("Change not confirmed");
    return typeof value?.error === "string" ? value.error : "The record was not opened.";
  }
  /** This account's own open request for access, if any. Open to an account with no role. */
  ownRequest = async (): Promise<SharedAccessRequest | null> => (await this.ownRequestStatus()).request;
  /** Item 90: the open request, or with none open the newest answer to this account's own request. */
  ownRequestStatus = () => readOwnRequestStatus((path) => this.request(path));
  /** Ask an access admin for a role at a place. The answer is the server's reason, or `null`. */
  async requestAccess(role: string, scope: unknown): Promise<SharedChangeResult> {
    return this.change("/v1/workspace/access/request", { role, scope });
  }
  retry = async () => {
    // "Check again" from the role picker or the ask for access screen reads the account again.
    if (this.view.status === "no-role" || this.view.status === "choose-role")
      this.publish({ status: "loading", error: null });
    if (this.pending) await this.drain();
    // An explicit Retry waits for the workspace read already serving this tab.
    else await (this.reads.active ?? this.refresh());
  };
  /** P172: dismiss a read outcome, keeping an unresolved receipt's warning until it settles. */
  dismissRecovery = (shown?: string) => {
    if (this.disposed || this.view.recovering || this.view.recovery === undefined) return;
    // A newer outcome than the one the person read stays until they read it.
    if (shown !== undefined && shown !== this.view.recovery) return;
    // Putting a message away is not news about the board, so what the status bar knows stays as it was.
    this.publish({ recovery: undefined, recoveryResults: undefined, boardCurrent: this.view.boardCurrent });
  };
  dispose() {
    this.disposed = true;
    this.stopWatchingSheets();
    // Detached sign-out cleanup belongs to the outgoing account, never the replacement desk.
    if (this.options.manageDrafts !== false) forgetDowntimePack();
    clearTimeout(this.accessTimer);
    this.pacing.stop();
    this.syncUnloadWarning();
    this.lifetime.abort();
    this.cancelAll(saveProblem("connectionClosed"));
    this.view = { snapshot: null, receivedAt: 0, status: "loading", error: null, eventLog: [] };
  }
}
