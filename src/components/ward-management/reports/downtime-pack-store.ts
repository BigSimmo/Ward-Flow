import { onWardSessionEnd } from "@/components/ward-management/ward-browser-data";
import type { Instant } from "@/components/ward-management/ward-clock";

import type { DowntimePack } from "./downtime-pack";

/*
 * The remembered downtime pack, apart from the code that builds one (`downtime-pack.ts`): every page's
 * shell reads this, and only a tab that takes or prints a pack needs the builder (phone size limits).
 */

/**
 * The last pack taken in this tab, held in memory only (D-18): it survives moving between screens
 * and is gone on reload. Nothing is written to browser storage.
 */
let lastPack: DowntimePack | null = null;
/** The world generation the pack was taken in. A reset or scenario switch makes any pack stale. */
let packGeneration: number | null = null;
/** An opaque, in-memory session/access boundary. Revoked owners cannot write late snapshots. */
export type DowntimePackOwner = { active: boolean; ready?: boolean };
let packOwner: DowntimePackOwner | null = null;
/**
 * The pack whose print window was last opened, or whose "ready" prompt was put aside. Compared by
 * identity, so a new pack prompts again. Memory only, like the pack (D-18).
 */
let handledPack: DowntimePack | null = null;
/**
 * Item 14 (30 Nov 2026 rulings, R9): the pack whose print window was opened. Unlike `handledPack`,
 * a silent opening pack or a put-aside prompt does not count. Memory only, like the pack (D-18).
 */
let printedPack: DowntimePack | null = null;
const listeners = new Set<() => void>();

function notify(): void {
  for (const listener of listeners) listener();
}

export function rememberDowntimePack(
  pack: DowntimePack,
  worldGeneration: number | null = null,
  owner: DowntimePackOwner | null = null,
): void {
  if (typeof window === "undefined") return; // never hold a pack in the server process
  if (owner?.active === false || owner?.ready === false) return;
  // A pack taken online is kept: an offline one never replaces it (owner, 22 Oct 2026).
  const held = lastDowntimePack(owner, worldGeneration ?? undefined);
  if (pack.offline && held !== null && held.offline === undefined) return;
  if (lastPack !== pack) handledPack = null;
  lastPack = pack;
  packGeneration = worldGeneration;
  packOwner = owner;
  notify();
}

/**
 * When this tab last saw the browser online, in world time, and in which world generation. Memory
 * only (D-18). Codex on #551: a sync belongs to its world and session, so a reset or scenario switch
 * (new generation) or a forgotten pack (session end, restore) leaves it unrecorded rather than
 * carrying an older, or after a clock reset a future, time onto the next offline pack.
 */
let lastSync: { at: Instant; worldGeneration: number | null } | null = null;
export function noteDowntimeSync(now: Instant, worldGeneration: number | null = null): void {
  lastSync = { at: now, worldGeneration };
}
export function lastDowntimeSyncAt(worldGeneration: number | null = null, now?: Instant): Instant | null {
  if (lastSync === null || lastSync.worldGeneration !== worldGeneration) return null;
  if (now !== undefined && lastSync.at > now) return null;
  return lastSync.at;
}

/** True when the remembered pack was taken in another world generation (a reset or scenario switch). */
function downtimePackIsStale(worldGeneration: number): boolean {
  return lastPack !== null && packGeneration !== null && packGeneration !== worldGeneration;
}

export function lastDowntimePack(owner?: DowntimePackOwner | null, worldGeneration?: number): DowntimePack | null {
  if (packOwner?.active === false || owner?.active === false) return null;
  if (owner !== undefined && owner !== packOwner) return null;
  if (worldGeneration !== undefined && downtimePackIsStale(worldGeneration)) return null;
  return lastPack;
}

/**
 * The print window was opened for this pack (to print it or save it as a PDF), or its prompt was
 * put aside, so the shell stops offering it until the next pack. Ignored for a pack no longer held.
 */
export function markDowntimePackHandled(pack: DowntimePack): void {
  if (pack !== lastPack || handledPack === pack) return;
  handledPack = pack;
  notify();
}

/** Item 14: the print window was opened for this pack (the Print button or the browser's own menu). */
export function markDowntimePackPrinted(pack: DowntimePack): void {
  if (pack !== lastPack || printedPack === pack) return;
  printedPack = pack;
  notify();
}

/** Item 14: whether a pack is held in this tab whose print window has never been opened. */
export function heldDowntimePackUnprinted(owner?: DowntimePackOwner | null, worldGeneration?: number): boolean {
  const pack = lastDowntimePack(owner, worldGeneration);
  return pack !== null && printedPack !== pack;
}

export function downtimePackHandled(pack: DowntimePack): boolean {
  return handledPack === pack;
}

/** For `useSyncExternalStore`: the screen re-renders when a pack is remembered or forgotten. */
export function subscribeDowntimePack(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Forget the remembered pack and tell any open screen, which then takes a fresh one. Called when a
 * saved session is restored (the seed's pack no longer describes the world) and by tests.
 */
export function forgetDowntimePack(owner?: DowntimePackOwner | null): void {
  // An exiting boundary must not erase a fresh snapshot already taken by its replacement.
  if (owner !== undefined && owner !== packOwner) return;
  lastPack = null;
  packGeneration = null;
  packOwner = null;
  handledPack = null;
  printedPack = null;
  // A session end or restore replaces the records, so their last sync no longer describes them.
  if (owner === undefined) lastSync = null;
  notify();
}
// The pack lists one account's patients, so a session ending forgets it (Codex review on PR #487).
onWardSessionEnd(() => forgetDowntimePack());
