import type { WardCommandMetadata } from "./ward-command-metadata";
import type { WardFlowEvent } from "./ward-flow-events";
import type { WardFlowState } from "./ward-flow-reducer";
import type { EventLogEntry } from "./ward-event-log";
import type { BoundWardPartialView } from "./ward-partial-view-contract";
import type { ExecutiveAggregateSnapshot } from "./ward-shared-executive-snapshot";
import type { SharedBoardAnchor } from "./ward-shared-clock";
import type { UnsavedChanges } from "./ward-unsaved-changes";

// The shared client's public types, kept apart so ward-shared-client.ts stays under the line limit.
export type SharedSnapshot = {
  dataMode: "prototype";
  revision: number;
  now: number;
  payload: { version: 1; state: WardFlowState; dayZero: string; startedAt: string };
  /** False when the server refuses the demonstration controls (clock, reset and scenario). */
  demoControls?: boolean;
  /** Opaque server access lifetime for retained reports; absent on older servers. Never a grant. */
  accessContext?: string;
  /** Earliest known membership, cover or temporary-opening expiry. */
  accessUntil?: number;
  /** Display-only response data, validated against this outer snapshot before publication. */
  partialView?: BoundWardPartialView;
  /** How many closed records this world has archived (migration 14); absent on older servers. */
  archived?: number;
  /** D-338: the archive holds more rows than one read gives, so History shows the newest only. */
  archiveCutShort?: true;
  /** LIVE-4: the last archive read failed, so History may be behind. */
  archiveFailed?: true;
};
/**
 * `choose-role`: the account holds more than one role and must say which to work as.
 * `no-role`: signed in, but no role is assigned. Neither signs the person out.
 */
type SharedStatus = "loading" | "ready" | "saving" | "unavailable" | "not-authorised" | "choose-role" | "no-role";
/** One role this account may work as: the membership id (or "bootstrap") and its role and place. */
export type SharedRoleChoice = {
  workingAs: string;
  role: string;
  scope: unknown;
  /** Card 26: act-now rows waiting there, a number only. Absent for a desk that hears none. */
  waiting?: number;
};
/** Card 26: cover this account holds now. `joined`: the open desk already works the covered place. */
export type SharedCover = { id: string; role: string; scope: unknown; until: number; joined: boolean };
export type SharedView = {
  /** The authoritative server workspace; absent on older servers until a full read supplies it. */
  workspaceId?: string;
  snapshot: SharedSnapshot | null;
  /** Aggregate-only reports never enter the operational payload/archive/command path. */
  executiveSnapshot?: ExecutiveAggregateSnapshot | null;
  /** Local display lifetime, changed when the accepted actor/access/variant is replaced or cleared. */
  viewEpoch?: number;
  receivedAt: number;
  /** L1: where the board clock counts from between answers (`anchorSharedBoard`). */
  boardClock?: SharedBoardAnchor;
  status: SharedStatus;
  error: string | null;
  /** Payload stays in this tab; only opaque receipt identity may survive a reload. */
  unconfirmedSave?: boolean;
  /** D-769: with `not-authorised`, what ending the session lost (a count only). */
  unsaved?: UnsavedChanges;
  /** Saves waiting on this page while the connection is down; they go by themselves when it returns. */
  waiting?: number;
  /** Audit 24-3 SM-4: `unavailable` only because a save waits on Retry; the board itself is current. */
  boardCurrent?: boolean;
  eventLog?: readonly EventLogEntry[];
  /** The role and place the server says this account is working as now. Checked by the caller. */
  access?: unknown;
  /** The membership id worked as, or "bootstrap" for a WARD_COORDINATOR_USER_IDS account. */
  workingAs?: string | null;
  /** With `choose-role`: the roles to choose from. */
  choices?: readonly SharedRoleChoice[];
  /** With `no-role`: whether this server takes requests for access, and its refusal code (`role-needs-service`, `no-role-ended`). */
  canRequest?: boolean;
  noRoleReason?: string;
  /** The signed-in account's id, to say "You" in the access lists. */
  actorId?: string | null;
  /** This tab chose its role, so it can go back and choose another. */
  canSwitch?: boolean;
  covers?: readonly SharedCover[];
  /** Server-bounded retention authorisation; a failed poll never renews it. */
  accessUntil?: number;
  receiptScope?: string;
  recovery?: string;
  recovering?: boolean;
  pendingCount?: number;
  /** D-151: `unitId:bedNumber` of each bed a waiting save will change, for the tile's marker. */
  waitingBeds?: readonly string[];
  recoveryStorageUnavailable?: boolean;
  recoveryResults?: readonly import("./ward-command-recovery").RecoveryResult[];
};
/** What a change returns: `null` when done, "step-up" for a fresh sign-in first, or the refusal. */
export type SharedChangeResult = string | null;
/** In-memory completion for one command. A failed save may have reached the server. */
export type WardCommandOutcome = WardCommandMetadata & {
  commandId: string;
  status: "accepted" | "refused" | "failed" | "cancelled";
  /** This command's definitive answer, including after an uncertain response and same-ID Retry.
   * Memory only: scoped forms need no access to another command's event history. */
  confirmation?: Promise<WardCommandOutcome>;
  message?: string;
  /**
   * Audit E-05: an accepted "Refer to wards" that held a ward back, and why. The wards that were
   * suitable were referred; the person must still be told about the one that was not.
   */
  partly?: string;
  undoRecords?: WardFlowState["undoRecords"];
  generation?: number;
  /** Memory-only fence for an accepted toast; never serialized with workspace state. */
  isCurrent?: () => boolean;
  /** Current board availability, separate from the command's permanent lifetime fence. */
  canUndo?: () => boolean;
};
export type WardCommandDispatch = (event: WardFlowEvent) => void | WardCommandOutcome | Promise<WardCommandOutcome>;
