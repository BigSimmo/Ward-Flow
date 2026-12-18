import type { Instant } from "./ward-clock";
import type { WardFlowEvent } from "./ward-flow-events";
import type { WardFlowState } from "./ward-flow-reducer";
import type { WardCommandMetadata } from "./ward-command-metadata";
import type { WardCommandOutcome } from "./ward-shared-client-types";
import { withoutChartContent } from "./ward-shared-client-helpers";

export const LEGACY_ATOMIC_URGENCY_REFUSAL = "A synthetic command, command ID and valid revision are required";

/** A command waiting to be sent to the shared workspace (split from ward-shared-client.ts for its size limit). */
export type PendingCommand = {
  dataMode: "prototype";
  classification: "synthetic";
  commandId: string;
  expectedRevision: number;
  /** Records the popups have seen at a later revision than `expectedRevision`, by token. */
  seen?: Record<string, number>;
  event: WardFlowEvent;
  /** Revision-only saves omit the snapshot. Atomic urgency requires a server that applies both changes. */
  reply?: "revision" | "atomic-urgency";
  /**
   * H1 (D-210 (Josh, 14 Nov 2026), ruling 1): the board minute the person pressed the save at,
   * beside the command so every retry sends the same body. The server stamps a save that arrives
   * within a minute with its own time, and keeps this time for one that waited (`ward-offline-entry.ts`).
   */
  actedAt?: Instant;
};

type QueuedCommand = {
  event: WardFlowEvent;
  commandId: string;
  confirmed: boolean;
  worldEpoch: number;
  /** The popups open when this was asked for (audit CS-19); it is checked against what they showed. */
  sheets?: readonly object[];
  /** Made or held while this desk was offline, for the "while you were offline" message (audit M10). */
  offline?: boolean;
  /** H1: the board minute this was asked for at (`PendingCommand.actedAt`). */
  actedAt?: Instant;
};
/**
 * What an open popup has shown (audit CS-19): the revision this tab held when it opened, and the
 * records (by the server's opaque tokens) it has since seen at a later revision through this tab's
 * own saves from it. `boardPin` distinguishes synthetic offline/restore board pins from real open
 * popups (`openSheetsNoted()`), so same-batch offline pins never cross-contaminate live popups.
 */
type SheetSeen = { revision: number; records: Map<string, number>; boardPin?: true };
export type { QueuedCommand, SheetSeen };

export function makePendingCommand(
  queued: QueuedCommand,
  expectedRevision: number,
  seen: Record<string, number>,
  moreQueued: boolean,
): PendingCommand {
  const { event, commandId, actedAt } = queued;
  return {
    classification: "synthetic",
    dataMode: "prototype",
    commandId,
    expectedRevision,
    ...(Object.keys(seen).length ? { seen } : {}),
    event: withoutChartContent(event),
    reply:
      event.type === "CHANGE_URGENCY" && event.clearUrgentFlag === true
        ? "atomic-urgency"
        : moreQueued && !queued.confirmed
          ? "revision"
          : undefined,
    ...(actedAt !== undefined ? { actedAt } : {}),
  };
}

/**
 * What a command from these popups is checked against: the oldest revision they showed, and each
 * record all of them have seen later, at the oldest of those. `undefined` when none is noted.
 */
export function sheetBasis(sheetSeen: WeakMap<object, SheetSeen>, sheets: readonly object[] | undefined) {
  const seen = (sheets ?? []).flatMap((sheet) => sheetSeen.get(sheet) ?? []);
  if (!seen.length) return undefined;
  const revision = Math.min(...seen.map((entry) => entry.revision));
  const records: Record<string, number> = {};
  const candidates = new Set(seen.flatMap((entry) => [...entry.records.keys()]));
  for (const token of candidates) {
    const at = Math.min(...seen.map((entry) => entry.records.get(token) ?? entry.revision));
    if (at > revision) records[token] = at;
  }
  return { revision, records };
}

/**
 * This tab's own save is not a change made while the person was looking, so popups and queued
 * commands based on the revision it was checked against move on with it. Only when nothing came
 * in between: otherwise another desk's save sits in the gap, and a later save from the same popup
 * is still checked against it. `tracked` lists the open popups and those of queued commands.
 */
export function markOwnSave(
  sheetSeen: WeakMap<object, SheetSeen>,
  tracked: () => Set<object>,
  from: number,
  to: number | undefined,
  sheets?: readonly object[],
  covered?: unknown,
) {
  if (to === undefined) return;
  const held = tracked();
  if (to === from + 1)
    for (const sheet of held) {
      const seen = sheetSeen.get(sheet);
      if (seen?.revision === from) seen.revision = to;
    }
  // Otherwise the server still names the records it checked against what these popups showed:
  // nobody else changed those since, so the popups have now seen them at this save.
  if (!Array.isArray(covered)) return;
  for (const sheet of sheets ?? [])
    for (const token of covered)
      if (typeof token === "string") {
        const seen = sheetSeen.get(sheet);
        if (seen) keepSeen(seen.records, token, to);
      }
  // H2: propagate covered tokens to tracked board-pinned queued commands whose pin revision is
  // within [from, to) so sequential offline commands do not self-conflict after an unrelated
  // foreign save (`to > from + 1`), while keeping real open popups (`!seen.boardPin`) isolated.
  for (const sheet of held) {
    const seen = sheetSeen.get(sheet);
    if (!seen?.boardPin || seen.revision < from || seen.revision >= to) continue;
    for (const token of covered) if (typeof token === "string") keepSeen(seen.records, token, to);
  }
}

/**
 * D-237 (Together-X1b-2): the records the server says this tab's own save changed (`covered`), each
 * at the revision it landed at. Nobody else changed them between the save's basis and then, so a
 * later command from this tab with no popup reports them as seen there (`ownSeenSince`).
 */
export function noteOwnSeen(ownSeen: Map<string, number>, to: number | undefined, covered: unknown) {
  if (to === undefined || !Array.isArray(covered)) return;
  for (const token of covered) if (typeof token === "string") keepSeen(ownSeen, token, to);
}
const OWN_SEEN_MAX = 500;

/**
 * Notes a record as seen at `at`, newest revision wins, and keeps the map within OWN_SEEN_MAX.
 * The server takes at most 1,000 tokens in `seen`; leaving the oldest out only makes a later clash
 * possible (a conservative stale refusal), never a lost change or an invalid request.
 */
function keepSeen(records: Map<string, number>, token: string, at: number) {
  records.set(token, Math.max(records.get(token) ?? 0, at));
  for (const oldest of records.keys()) {
    if (records.size <= OWN_SEEN_MAX) break;
    records.delete(oldest);
  }
}

/** The own-save records newer than `revision`, as `seen` for a command checked from there; older ones are dropped. */
export function ownSeenSince(ownSeen: Map<string, number>, revision: number): Record<string, number> {
  const seen: Record<string, number> = {};
  for (const [token, at] of ownSeen) {
    if (at > revision) seen[token] = at;
    else ownSeen.delete(token);
  }
  return seen;
}

/**
 * Tier 1 item 1: a save held while offline is pinned to the board it was made on, so when it is
 * sent later the server refuses it if another desk changed the record meanwhile, rather than it
 * overwriting that change (CS-19). One already tied to an open popup keeps that popup's basis.
 * H2: unpinned commands in the same batch share one `boardPin` entry (seeded with any own-save
 * tokens already newer than `revision` when pinning offline), kept separate from live popups.
 */
export function pinToBoard(
  queue: QueuedCommand[],
  sheetSeen: WeakMap<object, SheetSeen>,
  revision: number,
  offline: boolean,
  ownSeen?: ReadonlyMap<string, number>,
) {
  let pin: object | undefined;
  for (const queued of queue) {
    queued.offline ||= offline;
    if (queued.sheets?.some((sheet) => sheetSeen.has(sheet))) continue;
    if (!pin) {
      pin = {};
      const records = new Map<string, number>();
      if (offline && ownSeen) for (const [token, at] of ownSeen) if (at > revision) keepSeen(records, token, at);
      sheetSeen.set(pin, { revision, records, boardPin: true });
    }
    queued.sheets = [pin];
  }
}

type BoardStays = { payload: { state: { admissions: readonly { id: string; unitId: string; bedNumber?: number }[] } } };

/**
 * D-151: the beds that a save waiting on this page will change, as `unitId:bedNumber`, so the bed
 * tile can say "Waiting to save". Read from memory only, like the queue itself (D-18, D-72, D-124).
 * A step on a stay (a bed move, `PLACE_IN_BED`, and its Undo) names no unit, so its beds are found
 * from the stay on this page's board: the bed it is in now, and the bed it is moving to.
 */
export function waitingBedKeys(
  commands: readonly ({ event: WardFlowEvent } | null)[],
  next?: BoardStays | null,
  current?: BoardStays | null,
): string[] {
  // The board about to be published (`next`, null when it is cleared), else the one shown now.
  const admissions = (next === undefined ? current : next)?.payload.state.admissions ?? [];
  const keys = new Set<string>();
  for (const command of commands) {
    const event = command?.event as
      { unitId?: unknown; bedNumber?: unknown; admissionId?: unknown; actingUnitId?: unknown } | undefined;
    if (!event) continue;
    const stay =
      typeof event.admissionId === "string" ? admissions.find((entry) => entry.id === event.admissionId) : undefined;
    const unitId =
      typeof event.unitId === "string"
        ? event.unitId
        : typeof event.actingUnitId === "string"
          ? event.actingUnitId
          : stay?.unitId;
    if (typeof unitId === "string" && typeof event.bedNumber === "number") keys.add(`${unitId}:${event.bedNumber}`);
    // Item 27: a leave start names its own unit and the stay, so its bed is the stay's bed.
    if (
      stay &&
      typeof stay.bedNumber === "number" &&
      (typeof event.unitId !== "string" || (event.unitId === stay.unitId && typeof event.bedNumber !== "number"))
    )
      keys.add(`${stay.unitId}:${stay.bedNumber}`);
  }
  return [...keys];
}

/** One command's in-memory outcome, as the shared client settles it. */
export function commandOutcome(
  commandId: string,
  status: WardCommandOutcome["status"],
  message?: string,
  undoRecords?: WardFlowState["undoRecords"],
  metadata?: WardCommandMetadata,
  partly?: string,
): WardCommandOutcome {
  return {
    commandId,
    status,
    message,
    undoRecords,
    undoStep: metadata?.undoStep,
    ...(metadata?.bedPull ? { bedPull: metadata.bedPull } : {}),
    ...(partly ? { partly } : {}),
  };
}
