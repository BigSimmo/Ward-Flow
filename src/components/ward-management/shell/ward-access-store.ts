"use client";

/**
 * **WHO IS AT THIS DESK — the local demo's access, held for this tab (role access plan, PR 1).**
 *
 * With the `role-access` flag on, the desk picked in Switch workstation becomes the access: its role
 * and its place. Every page is checked against it and the workspace is scoped to it. With the flag
 * off nothing here is read and everyone has the statewide coordinator's view, as before.
 *
 * Storage: the role and place ids only, in this tab's session storage, so a reload keeps the desk.
 * No names, no typed text. Break glass grants and their reasons are held in memory only, because a
 * reason can be typed (`CLAUDE.md`: no typed text in browser storage). The shared workspace will
 * take its access from the server instead (plan PR 2).
 *
 * Cover (feature 2): a coordinator or a nurse in charge gives another ward's desk cover of a ward
 * until the end of the shift. While it runs, that desk's access holds both wards (`withCover`). Held
 * in memory only, like break glass, and ended by `endDueCovers` when its time passes.
 */
import { useSyncExternalStore } from "react";
import { useWardShellAuthority } from "./ward-shell-public-context";
import type { Instant } from "@/components/ward-management/ward-clock";
import {
  ACCESS_ROLE_LABELS,
  STATEWIDE_COORDINATOR,
  WARD_ACCESS_ROLES,
  accessIsValid,
  accessIsWholeNetwork,
  type BreakGlassReasonId,
  type CoverReasonId,
  type WardAccess,
  type WardAccessScope,
} from "@/components/ward-management/ward-role-access";
import type { BreakGlassGrant } from "@/components/ward-management/ward-access-scope";
import { withCover } from "@/components/ward-management/ward-access-shell-rules";
import { HEALTH_SERVICES } from "@/components/ward-management/ward-model";
import { CHROME_ROLE_LABELS, type WardChromeRole } from "@/components/ward-management/ward-chrome-role";
import {
  onWardDemoReset,
  onWardSessionEnd,
  type WardDemoResetScope,
} from "@/components/ward-management/ward-browser-data";
import { useWardFeatureFlag } from "./ward-feature-flag-store";
import { syncWardDeskHeldCookie } from "./ward-desk-early";

const WARD_ACCESS_STORAGE_KEY = "wardflow:access-desk-v1";

/** Per-person browser keys cleared when the desk changes or the screen locks (review finding 5). */
const WARD_PERSONAL_SESSION_KEYS = [
  "ward-flow-coordinator-last-look",
  "ward_flow_home_ed_filter",
  "wardflow:census-bed-opener",
  "wardflow:census-bed-opener-target",
] as const;

/** One break glass opening, kept in memory for the coordinator's review list. */
export type BreakGlassRecord = BreakGlassGrant & {
  readonly id: number;
  readonly openedAt: Instant;
  readonly role: WardAccess["role"];
  readonly roleLabel: string;
  readonly placeLabel: string;
  readonly reason: BreakGlassReasonId;
  /** Only for "Other". Memory only, never stored. */
  readonly otherText?: string;
};

/** Cover of one ward or ED given to another desk until a set time (feature 2). Memory only. */
export type CoverRecord = {
  readonly id: number;
  /** The desk holding the cover: a nurse in charge's ward desk, or an ED desk. */
  readonly recipient: WardAccess;
  /** The ward or ED it covers. */
  readonly scope: WardAccessScope;
  readonly givenBy: WardAccess;
  readonly givenAt: Instant;
  readonly until: Instant;
  /** Why it was given (M58, D-129), from `COVER_REASONS`. */
  readonly reason: CoverReasonId | null;
};

type Snapshot = {
  /** The desk's own access, with any cover it holds joined in (`withCover`). */
  readonly access: WardAccess;
  /** The desk as picked, before cover. */
  readonly desk: WardAccess;
  readonly records: readonly BreakGlassRecord[];
  /** The coordinator previewing another role: the coordinator's own access to return to. */
  readonly previewOf: WardAccess | null;
  readonly covers: readonly CoverRecord[];
  /**
   * M58 (D-129): every cover given in this tab, kept after it ends so the coordinator's review list
   * holds it as it holds this tab's break glass openings. Memory only.
   */
  readonly coversGiven: readonly CoverRecord[];
  /** The page a desk switch is leaving while the new desk's home loads (`markDeskSwitch`). */
  readonly switchFrom?: string;
  /** The page an account's sign-in landed on, while it is still showing (`markSignInLanding`). */
  readonly signInLanding?: string;
};

const EMPTY: Snapshot = {
  access: STATEWIDE_COORDINATOR,
  desk: STATEWIDE_COORDINATOR,
  records: [],
  previewOf: null,
  covers: [],
  coversGiven: [],
};
let snapshot: Snapshot = EMPTY;
let loaded = false;
let sequence = 1;
const listeners = new Set<() => void>();

/** One desk is its role at its place. */
export function sameDesk(a: WardAccess, b: WardAccess): boolean {
  return a.role === b.role && JSON.stringify(a.scope) === JSON.stringify(b.scope);
}

/** The desk's access with the cover it holds now joined in. Ended cover is already gone. */
function covered(desk: WardAccess, covers: readonly CoverRecord[]): WardAccess {
  const held = covers.filter((cover) => sameDesk(cover.recipient, desk)).map((cover) => cover.scope);
  return held.length ? withCover(desk, held) : desk;
}

function emit(next: Omit<Snapshot, "access">): void {
  const access = covered(next.desk, next.covers);
  snapshot = { ...next, access: sameDesk(access, snapshot.access) ? snapshot.access : access };
  for (const listener of listeners) listener();
}

/**
 * Reads a stored desk, keeping only a known role with a scope that role may hold. `shared` reads a
 * role from the shared server, which refuses a transport officer with no health service (audit
 * 24-5 RA-02); the local demo's officer desk works across every service and keeps reading.
 */
export function parseStoredAccess(
  raw: string | null,
  { shared = false }: { shared?: boolean } = {},
): WardAccess | null {
  if (!raw) return null;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!value || typeof value !== "object") return null;
  const { role, scope } = value as { role?: unknown; scope?: unknown };
  if (typeof role !== "string" || !(WARD_ACCESS_ROLES as readonly string[]).includes(role)) return null;
  if (!scope || typeof scope !== "object") return null;
  const s = scope as Record<string, unknown>;
  let parsed: WardAccess["scope"] | null = null;
  switch (s.kind) {
    case "statewide":
      parsed = { kind: s.kind };
      break;
    case "jobs":
      if (s.service === undefined) parsed = shared ? null : { kind: "jobs" };
      else
        parsed =
          typeof s.service === "string" && (HEALTH_SERVICES as readonly string[]).includes(s.service)
            ? { kind: "jobs", service: s.service as (typeof HEALTH_SERVICES)[number] }
            : null;
      break;
    case "service":
      parsed =
        typeof s.service === "string" && (HEALTH_SERVICES as readonly string[]).includes(s.service)
          ? { kind: "service", service: s.service as (typeof HEALTH_SERVICES)[number] }
          : null;
      break;
    case "site":
      parsed =
        typeof s.siteCode === "string" && s.siteCode.length <= 40 ? { kind: "site", siteCode: s.siteCode } : null;
      break;
    case "ward":
      parsed =
        Array.isArray(s.unitIds) && s.unitIds.every((id) => typeof id === "string" && id.length <= 80)
          ? { kind: "ward", unitIds: s.unitIds as string[] }
          : null;
      break;
    case "tv":
      parsed = typeof s.unitId === "string" && s.unitId.length <= 80 ? { kind: "tv", unitId: s.unitId } : null;
      break;
    case "ed":
      parsed = typeof s.edId === "string" && s.edId.length <= 80 ? { kind: "ed", edId: s.edId } : null;
      break;
    case "team":
      parsed =
        typeof s.teamName === "string" && s.teamName.length <= 120 ? { kind: "team", teamName: s.teamName } : null;
      break;
  }
  if (!parsed) return null;
  const access = { role: role as WardAccess["role"], scope: parsed };
  return accessIsValid(access) ? access : null;
}

/** A role from the server that is a transport officer naming no health service (audit 24-5 RA-02). */
export function sharedAccessNeedsService(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  const { role, scope } = value as { role?: unknown; scope?: unknown };
  if (role !== "officer" || !scope || typeof scope !== "object") return false;
  const s = scope as Record<string, unknown>;
  return s.kind === "jobs" && s.service === undefined;
}

/**
 * F-115 (RC 5.6, Audit 7 claim 5): the desk cookie is shared by every tab in the browser, so the last
 * tab to write it won. A ward desk tab reloaded after a coordinator tab wrote "0" was sent the
 * coordinator's page by the server. Each tab now writes its own stored desk back whenever it comes to
 * the front and as it unloads, so the request a reload sends carries this tab's desk. A tab with no
 * stored desk writes nothing (D-137: the cookie is left as it is, and the server holds the page).
 * Read from storage each time, so a sign-out that removed the desk is never written back.
 */
export function syncStoredDeskCookie(): void {
  let stored: WardAccess | null;
  try {
    stored = parseStoredAccess(window.sessionStorage.getItem(WARD_ACCESS_STORAGE_KEY));
  } catch {
    return;
  }
  if (stored) syncWardDeskHeldCookie(accessIsWholeNetwork(stored));
}

function watchDeskCookie(): void {
  window.addEventListener("focus", syncStoredDeskCookie);
  window.addEventListener("pageshow", syncStoredDeskCookie);
  window.addEventListener("pagehide", syncStoredDeskCookie);
  window.addEventListener("beforeunload", syncStoredDeskCookie);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") syncStoredDeskCookie();
  });
}

function load(): void {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  watchDeskCookie();
  try {
    const stored = parseStoredAccess(window.sessionStorage.getItem(WARD_ACCESS_STORAGE_KEY));
    if (stored) snapshot = { ...snapshot, access: covered(stored, snapshot.covers), desk: stored };
  } catch {
    // Storage blocked: the desk lasts until the tab reloads.
  }
}

function persist(access: WardAccess): void {
  try {
    window.sessionStorage.setItem(WARD_ACCESS_STORAGE_KEY, JSON.stringify(access));
  } catch {
    // Storage blocked: keep the desk in memory.
  }
  // Desk walk follow-up (9 Nov 2026): the server sends no page before it knows the desk (`ward-desk-early.ts`).
  syncWardDeskHeldCookie(accessIsWholeNetwork(access));
}

function clearPersonalKeys(): void {
  try {
    for (const key of WARD_PERSONAL_SESSION_KEYS) window.sessionStorage.removeItem(key);
  } catch {
    // Nothing to clear.
  }
}

/** Ends every open grant but keeps the record for the coordinator's review list. */
function expireGrants(records: readonly BreakGlassRecord[]): BreakGlassRecord[] {
  return records.map((record) => ({ ...record, until: Math.min(record.until, record.openedAt) }));
}

function subscribe(listener: () => void): () => void {
  load();
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot(): Snapshot {
  load();
  return snapshot;
}

const SERVER_SNAPSHOT: Snapshot = EMPTY;

export function useWardAccessSnapshot(): Snapshot {
  return useSyncExternalStore(subscribe, getSnapshot, () => SERVER_SNAPSHOT);
}

/** The access in force: the desk's when the flag is on, the whole view when it is off. */
export function useEffectiveWardAccess(): WardAccess {
  const on = useWardFeatureFlag("role-access");
  const { access, previewOf } = useWardAccessSnapshot();
  const authority = useWardShellAuthority();
  if (authority) {
    // Only an actual coordinator can retain the existing authorised preview. A stale local desk
    // or a disabled demonstration flag can never override an authenticated non-coordinator role.
    return authority.role === "coordinator" && on && previewOf?.role === "coordinator" && sameDesk(previewOf, authority)
      ? access
      : authority;
  }
  return on ? access : STATEWIDE_COORDINATOR;
}

/** The access role as the existing chrome knows roles. An access admin has no clinical chrome, so it
 *  reads as executive there, which offers no actions at all. Exported for the permission matrix
 *  (`scripts/ward-flow/permission-matrix.ts`), which asks the screen layer the same question. */
export function chromeRoleForAccess(access: WardAccess): WardChromeRole {
  return access.role === "admin" ? "executive" : access.role;
}

/**
 * The shell's role: the desk's when the flag is on and the desk is not a coordinator's, otherwise
 * `fallback` (today's route-based behaviour, which a coordinator keeps).
 */
export function useAccessShellRole(fallback: WardChromeRole): WardChromeRole {
  const access = useEffectiveWardAccess();
  return access.role === "coordinator" ? fallback : chromeRoleForAccess(access);
}

/** The desk's name in the menus. The access admin borrows the executive chrome but is named for itself. */
export function useDeskRoleLabel(role: WardChromeRole): string {
  const access = useEffectiveWardAccess();
  return access.role === "admin" ? ACCESS_ROLE_LABELS.admin : CHROME_ROLE_LABELS[role];
}

/**
 * Take a desk. A new person at the desk loses the last person's grants and session keys. In the
 * shared workspace (`fromServer`) the server's access already carries any cover, so the local
 * demo's covers are dropped and never widen it.
 */
export function setWardAccess(
  access: WardAccess,
  {
    fromServer = false,
    landingPath,
  }: {
    fromServer?: boolean;
    landingPath?: string;
  } = {},
): void {
  if (!accessIsValid(access)) return;
  load();
  persist(access);
  clearPersonalKeys();
  const cleanLanding = landingPath ? landingPath.split("?")[0].replace(/\/+$/, "") : undefined;
  emit({
    desk: access,
    records: expireGrants(snapshot.records),
    previewOf: null,
    covers: fromServer ? [] : snapshot.covers,
    coversGiven: fromServer ? [] : snapshot.coversGiven,
    signInLanding: cleanLanding !== undefined ? cleanLanding : snapshot.signInLanding,
  });
}

/**
 * Go to a desk takes the new desk's access at once, then moves to its home. On a slow server the old
 * page stays up for seconds and, under the new desk, read "Not part of your role" as though the
 * switch had failed (visual desk, #576). While a switch is on its way that page's closed screen says
 * the desk is opening instead. The switcher marks it and clears it after a wait. Nothing here
 * changes what a desk can open.
 */
export function markDeskSwitch(leaving?: string): void {
  emit({ ...snapshot, switchFrom: leaving });
}

/**
 * #804, #797: a sign-in lands on whatever page the tab last showed, often another account's. When the
 * server's desk arrives there, the page is marked, so a page closed to the new desk opens that desk's
 * home instead of reading "Not part of your role". Cleared once the person moves on.
 */
export function markSignInLanding(path?: string): void {
  const clean = path ? path.split("?")[0].replace(/\/+$/, "") : undefined;
  if (snapshot.signInLanding === clean) return;
  emit({ ...snapshot, signInLanding: clean });
}

/** The coordinator previews another role, read only, and can return in one tap (feature 4). */
export function startAccessPreview(access: WardAccess): void {
  load();
  if (snapshot.access.role !== "coordinator" || !accessIsValid(access)) return;
  // A preview started from another preview still returns to the coordinator who began it.
  emit({ ...snapshot, desk: access, previewOf: snapshot.previewOf ?? snapshot.desk });
}

export function endAccessPreview(): void {
  if (!snapshot.previewOf) return;
  emit({ ...snapshot, desk: snapshot.previewOf, previewOf: null });
}

/**
 * Give another desk cover of one ward or ED until `until` (feature 2). The rules (who may give it,
 * for how long) are checked by the caller with `coverRefusal`. A preview gives nothing, because a
 * preview is read only.
 */
export function giveCover(input: {
  recipient: WardAccess;
  scope: WardAccessScope;
  now: Instant;
  until: Instant;
  reason?: CoverReasonId;
}): CoverRecord | null {
  load();
  if (snapshot.previewOf !== null || !accessIsValid(input.recipient) || !(input.until > input.now)) return null;
  const record: CoverRecord = {
    id: sequence++,
    recipient: input.recipient,
    scope: input.scope,
    givenBy: snapshot.desk,
    givenAt: input.now,
    until: input.until,
    reason: input.reason ?? null,
  };
  emit({ ...snapshot, covers: [...snapshot.covers, record], coversGiven: [...snapshot.coversGiven, record] });
  return record;
}

/** End one cover now. */
export function endCover(id: number): void {
  load();
  if (!snapshot.covers.some((cover) => cover.id === id)) return;
  emit({ ...snapshot, covers: snapshot.covers.filter((cover) => cover.id !== id) });
}

/** Cover whose time has passed ends by itself. The scoped layout calls this as the clock moves. */
export function endDueCovers(now: Instant): void {
  if (!snapshot.covers.some((cover) => cover.until <= now)) return;
  emit({ ...snapshot, covers: snapshot.covers.filter((cover) => cover.until > now) });
}

/**
 * The idle lock: every grant ends and the personal keys are cleared, but the desk keeps its own
 * restricted access. Locking never widens access (review on PR #330): falling back to the
 * statewide view would hand the next person at a shared computer every patient.
 */
export function lockWardDesk(): void {
  load();
  clearPersonalKeys();
  emit({ ...snapshot, records: expireGrants(snapshot.records) });
}

/**
 * A signed-in session ended (sign-out, expiry or the idle lock signing out): forget this account's
 * break glass records (with any typed "Other" reason), cover and any coordinator preview, so the
 * next account in this tab inherits none of them (Codex review on PR #487). Like the idle lock, it
 * never widens access: the desk keeps its own restricted scope until the next account's access
 * arrives from the server.
 */
function forgetAccountAccess(): void {
  load();
  clearPersonalKeys();
  emit({ desk: snapshot.desk, records: [], previewOf: null, covers: [], coversGiven: [] });
}
onWardSessionEnd(forgetAccountAccess);

/**
 * F-65 (K8, A12-03, A14-17, approved by Josh 13 Nov 2026): Reset demo puts this tab back on the bed
 * coordinator's desk and drops the demo day's break glass openings, cover and any preview, all
 * memory only. Left alone where the shared server owns the desk (`desk` false).
 */
function resetDemoDesk({ desk }: WardDemoResetScope): void {
  if (!desk) return;
  load();
  persist(STATEWIDE_COORDINATOR);
  clearPersonalKeys();
  emit({ desk: STATEWIDE_COORDINATOR, records: [], previewOf: null, covers: [], coversGiven: [] });
}
onWardDemoReset(resetDemoDesk);

/**
 * Open one patient record outside the desk's care, read only, for a set time (plan section 7).
 * Returns `null` and records nothing during a coordinator preview: a preview is read only and must
 * never be logged as the previewed desk (review on PR #330).
 */
export function breakGlass(input: {
  patientId: string;
  now: Instant;
  windowMinutes: number;
  reason: BreakGlassReasonId;
  otherText?: string;
  placeLabel: string;
}): BreakGlassRecord | null {
  load();
  if (snapshot.previewOf !== null) return null;
  const record: BreakGlassRecord = {
    id: sequence++,
    patientId: input.patientId,
    openedAt: input.now,
    until: input.now + input.windowMinutes,
    role: snapshot.access.role,
    roleLabel: ACCESS_ROLE_LABELS[snapshot.access.role],
    placeLabel: input.placeLabel,
    reason: input.reason,
    ...(input.reason === "other" && input.otherText ? { otherText: input.otherText.slice(0, 200) } : {}),
  };
  emit({ ...snapshot, records: [...snapshot.records, record] });
  return record;
}

/**
 * D-80 item 14: this tab's openings in the shape of the coordinator's review list, which also holds
 * the server's openings and the demo's synthetic ones. Local demo only; never stored.
 */
export function breakGlassOpeningsForReview(records: readonly BreakGlassRecord[]) {
  return records.map((record) => ({
    key: `local-${record.id}-${Math.max(0, Math.round(record.openedAt))}`,
    at: record.openedAt,
    until: record.until,
    record: record.patientId,
    reason: record.reason,
    desk: record.role,
    place: record.placeLabel,
    ...(record.otherText ? { otherText: record.otherText } : {}),
  }));
}

/** The desk as it stands, outside React (tests and one-off reads). */
export function readWardAccessSnapshot(): Snapshot {
  return getSnapshot();
}

/** Test seam: forget everything. */
export function resetWardAccessStoreForTests(): void {
  loaded = false;
  sequence = 1;
  snapshot = EMPTY;
  for (const listener of listeners) listener();
}
