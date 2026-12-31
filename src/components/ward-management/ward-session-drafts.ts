import { CLINICAL_VALUES } from "./ward-clinical-values";
/** Explicit synthetic-form exception only. Submitted clinical state still uses the D-18 privacy lock. */
// v2 (19 Oct 2026): drafts saved while legal status still had a default are dropped, not restored.
const PREFIX = "wf-draft:v2:";
export const SESSION_DRAFT_MAX_AGE_MS = CLINICAL_VALUES.sessionLimit.value * 60 * 60_000;
export const SESSION_DRAFT_MAX_CHARS = 256_000;
const SESSION_KEY = "wf-draft-session:v1";
const ACCESS_CONTEXT_KEY = "wf-draft-access:v1";
let generation = 0;
let account = "synthetic-demo";
let activeScenarioScope: string | null = null;
let activeAccessContext: string | null = null;
let renewSession = false;
let fallbackSession = "memory-only";
let fallbackStartedAt: number | null = null;
// Q392: drafts hold names and free text, so they reach browser storage only in the prototype data
// mode. Any other mode keeps them in memory, so a refresh loses them.
let dataMode = process.env.NEXT_PUBLIC_WARD_DATA_MODE?.trim() || "prototype";

/** Whether drafts may be copied to sessionStorage in the current data mode. */
export const draftStorageAllowed = () => dataMode === "prototype";

/** Sets the data mode; leaving prototype clears every stored draft at once. */
export function setDraftDataMode(next: string): void {
  dataMode = next;
  if (!draftStorageAllowed()) clearSessionDrafts();
}

function fallbackDetails(): { id: string; startedAt: number } {
  fallbackStartedAt ??= Date.now();
  return { id: fallbackSession, startedAt: fallbackStartedAt };
}

function sessionId(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  // getRandomValues is also available on HTTP origins where randomUUID is absent.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export const draftSessionVersion = () => generation;

function sessionDetails(): { id: string; startedAt: number } {
  const fresh = () => ({ id: sessionId(), startedAt: Date.now() });
  if (typeof window === "undefined" || !draftStorageAllowed()) return fallbackDetails();
  try {
    const existing = renewSession ? null : window.sessionStorage.getItem(SESSION_KEY);
    if (existing) {
      const parsed: unknown = JSON.parse(existing);
      if (
        parsed &&
        typeof parsed === "object" &&
        "id" in parsed &&
        typeof parsed.id === "string" &&
        "startedAt" in parsed &&
        typeof parsed.startedAt === "number" &&
        Number.isFinite(parsed.startedAt) &&
        parsed.startedAt <= Date.now() &&
        Date.now() - parsed.startedAt < SESSION_DRAFT_MAX_AGE_MS
      )
        return { id: parsed.id, startedAt: parsed.startedAt };
      clearSessionDrafts();
    }
    const next = fresh();
    window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(next));
    renewSession = false;
    return next;
  } catch {
    return fallbackDetails();
  }
}

function sessionScope(id: string): string {
  // Bind each stored copy too: partial storage failures cannot relabel an old copy on reload.
  return activeAccessContext === null ? id : `${id}/${activeAccessContext}`;
}

export function sessionDraftKey(scenario: string, kind: string, subject: string): string {
  return (
    PREFIX + [account, sessionScope(sessionDetails().id), scenario, kind, subject].map(encodeURIComponent).join(":")
  );
}

export function clearSessionDrafts(): void {
  generation += 1;
  activeScenarioScope = null;
  activeAccessContext = null;
  activeDesk = null;
  carriedScopes = new Map();
  // A failed remove must not let sessionDetails adopt the outgoing browser session again.
  renewSession = true;
  fallbackSession = `memory-only-${generation}`;
  fallbackStartedAt = Date.now();
  if (typeof window === "undefined") return;
  try {
    const storage = window.sessionStorage;
    const keys = Array.from({ length: storage.length }, (_, i) => storage.key(i));
    for (const key of keys) if (key?.startsWith("wf-draft:")) storage.removeItem(key);
    storage.removeItem(SESSION_KEY);
    storage.removeItem(ACCESS_CONTEXT_KEY);
  } catch {
    /* Storage can be blocked. Old callbacks remain fenced. */
  }
}

/**
 * The desk a context belongs to, read from the server's own answer: who, which role worked as, and
 * the wards it holds. `unitIds` is null for any desk that is not a nurse in charge's wards, so a
 * change there clears every draft as before.
 */
export type DraftDesk = { readonly id: string; readonly unitIds: readonly string[] | null };

/** R2-24-7: the desk behind an access answer, or undefined when the answer does not say. */
export function draftDeskOf(actorId: unknown, workingAs: unknown, access: unknown): DraftDesk | undefined {
  if (typeof actorId !== "string" || typeof workingAs !== "string" || !access || typeof access !== "object")
    return undefined;
  const { role, scope } = access as { role?: unknown; scope?: unknown };
  if (typeof role !== "string") return undefined;
  const ids = (scope as { unitIds?: unknown } | null)?.unitIds;
  const wards =
    role === "ward" &&
    (scope as { kind?: unknown }).kind === "ward" &&
    Array.isArray(ids) &&
    ids.every((id) => typeof id === "string")
      ? [...(ids as string[])].sort()
      : null;
  return { id: JSON.stringify([actorId, workingAs, role, wards ? "ward" : (scope ?? null)]), unitIds: wards };
}

/**
 * The ward a stored draft belongs to, read from its key only (nothing extra is stored). Only a
 * ward closure names its ward; every other form gives none, so ending cover clears it (fail safe).
 */
function draftWardOf(kind: string, subject: string): string | undefined {
  return kind === "ward-closure" ? subject : undefined;
}

let activeDesk: DraftDesk | null = null;
/**
 * Memory only: a session scope whose drafts were moved under a later one by a cover change, and
 * which of its forms came along. A form opened before the change keeps saving to the same draft.
 */
let carriedScopes = new Map<string, { next: string; keeps: (kind: string, subject: string) => boolean }>();

/** A form's key as it reads now: carried forward, or null when its ward's cover ended. */
export function currentDraftKey(key: string): string | null {
  if (!key.startsWith(PREFIX)) return key;
  const parts = key.split(":");
  let scope = parts[3];
  const kind = decodeURIComponent(parts[5] ?? "");
  const subject = decodeURIComponent(parts[6] ?? "");
  for (let hops = 0; scope !== undefined && hops <= carriedScopes.size; hops += 1) {
    const carried = carriedScopes.get(scope);
    if (!carried) break;
    if (!carried.keeps(kind, subject)) return null;
    scope = carried.next;
  }
  if (scope === undefined || scope === parts[3]) return key;
  parts[3] = scope;
  return parts.join(":");
}

/**
 * R2-24-7 (Josh, 31 Dec 2026): what a change of desk does to this tab's drafts. Starting cover of
 * another ward keeps them all; ending it keeps only drafts whose ward the desk still holds. Any
 * other change (another person or role, wards both added and removed, or an unknown desk) clears.
 */
function coverChange(previous: DraftDesk | null, next: DraftDesk | undefined): "start" | "end" | null {
  if (!previous || !next || previous.id !== next.id || !previous.unitIds || !next.unitIds) return null;
  const before = new Set(previous.unitIds);
  const after = new Set(next.unitIds);
  const added = next.unitIds.some((id) => !before.has(id));
  const removed = previous.unitIds.some((id) => !after.has(id));
  if (added && !removed) return "start";
  if (removed && !added && after.size > 0) return "end";
  return null;
}

/** Move this tab's drafts from the outgoing scope to the incoming one, keeping only `keeps`. */
function carryDrafts(context: string, keeps: (kind: string, subject: string) => boolean): void {
  const id = sessionDetails().id;
  const from = encodeURIComponent(sessionScope(id));
  activeAccessContext = context;
  const to = encodeURIComponent(sessionScope(id));
  carriedScopes.set(from, { next: to, keeps });
  // The scope now in use is never carried on: cover that starts and then ends returns the same scope.
  carriedScopes.delete(to);
  if (typeof window === "undefined") return;
  try {
    const storage = window.sessionStorage;
    for (const key of Array.from({ length: storage.length }, (_, i) => storage.key(i))) {
      if (!key?.startsWith(PREFIX) || key.split(":")[3] !== from) continue;
      const moved = currentDraftKey(key);
      const raw = moved === null ? null : storage.getItem(key);
      storage.removeItem(key);
      // The copy keeps its own save time and expiry, so the session limit still ends it.
      if (moved !== null && raw !== null) storage.setItem(moved, raw);
    }
    storage.setItem(ACCESS_CONTEXT_KEY, context);
  } catch {
    /* A copy that failed to move is unreadable under the new scope, so it is lost, never reused. */
  }
}

/**
 * Bind recovery to the server's effective desk, including temporary access and its expiry.
 * `desk` (R2-24-7): who and which wards the same answer gave. Returns "same" when nothing changed,
 * "kept" when cover started and every draft stayed, "narrowed" when cover ended and only the drafts
 * for wards still held stayed, and "cleared" when every draft went.
 */
/** R2-24-7: whether a move to this desk is a cover change, so its drafts are carried, not wiped. */
export function isDraftCoverChange(desk: DraftDesk | undefined): boolean {
  return activeAccessContext !== null && coverChange(activeDesk, desk) !== null;
}

export function setDraftAccessContext(context: string, desk?: DraftDesk): "same" | "kept" | "narrowed" | "cleared" {
  let previous = activeAccessContext;
  if (previous === null && typeof window !== "undefined") {
    try {
      previous = window.sessionStorage.getItem(ACCESS_CONTEXT_KEY);
    } catch {
      /* Unconfirmed recovery is discarded rather than reused under another desk. */
    }
  }
  if (previous === context) {
    activeAccessContext = context;
    activeDesk = desk ?? activeDesk;
    return "same";
  }
  const change = activeAccessContext === null ? null : coverChange(activeDesk, desk);
  if (change && desk) {
    const held = new Set(desk.unitIds);
    carryDrafts(
      context,
      change === "start"
        ? () => true
        : (kind, subject) => {
            const ward = draftWardOf(kind, subject);
            return ward !== undefined && held.has(ward);
          },
    );
    activeDesk = desk;
    return change === "start" ? "kept" : "narrowed";
  }
  clearSessionDrafts();
  activeAccessContext = context;
  activeDesk = desk ?? null;
  if (typeof window !== "undefined") {
    try {
      window.sessionStorage.setItem(ACCESS_CONTEXT_KEY, context);
    } catch {
      /* Memory ownership still rotates; recovery after reload requires a confirmed context. */
    }
  }
  return "cleared";
}

/** Whether the drafts held belong to another account than this one (D-338 item 5): the demo's own placeholder owns none. */
export function draftAccountDiffers(actorId: string): boolean {
  return account !== "synthetic-demo" && account !== actorId;
}

export function setDraftAccount(next: string): void {
  // Start the bounded local recovery window when the account is connected, not on its first keystroke.
  sessionDetails();
  if (account === next) return;
  // A refresh may re-establish the same account; remove only other accounts' entries.
  generation += 1;
  account = next;
  if (typeof window === "undefined") return;
  try {
    const storage = window.sessionStorage;
    const prefix = PREFIX + encodeURIComponent(account) + ":";
    for (const key of Array.from({ length: storage.length }, (_, i) => storage.key(i))) {
      if (key?.startsWith("wf-draft:") && !key.startsWith(prefix)) storage.removeItem(key);
    }
  } catch {
    /* The in-memory session fence still applies. */
  }
}

/** Feature 47: scopes of the throwaway training world start with this. */
const TRAINING_SCOPE = "training/";

/**
 * Observed world replacement, including incoming shared or cross-tab resets. A training world
 * (feature 47) replaces only other training drafts, so starting training never deletes the real
 * world's drafts; returning to a real world removes every draft outside its scope, training ones too.
 */
export function setDraftScenarioScope(scope: string): void {
  activeScenarioScope = scope;
  if (typeof window === "undefined") return;
  const encoded = encodeURIComponent(scope);
  const trainingOnly = scope.startsWith(TRAINING_SCOPE);
  const trainingPrefix = encodeURIComponent(TRAINING_SCOPE);
  try {
    const storage = window.sessionStorage;
    for (const key of Array.from({ length: storage.length }, (_, i) => storage.key(i))) {
      if (!key?.startsWith(PREFIX)) continue;
      const keyScope = key.split(":")[4] ?? "";
      if (keyScope === encoded || (trainingOnly && !keyScope.startsWith(trainingPrefix))) continue;
      storage.removeItem(key);
    }
  } catch {
    /* Writes to an outgoing world's scope remain fenced even with blocked storage. */
  }
}

export function clearLegacySessionDrafts(): void {
  if (typeof window === "undefined") return;
  try {
    const storage = window.sessionStorage;
    for (const key of Array.from({ length: storage.length }, (_, i) => storage.key(i))) {
      if (key?.startsWith("wf-draft:") && !key.startsWith(PREFIX)) storage.removeItem(key);
    }
  } catch {
    /* Browser storage may be disabled. */
  }
}

export function readSessionDraft(formKey: string): string | null {
  const key = currentDraftKey(formKey);
  if (
    key === null ||
    typeof window === "undefined" ||
    !draftStorageAllowed() ||
    !key.startsWith(PREFIX + [account, sessionScope(sessionDetails().id)].map(encodeURIComponent).join(":") + ":")
  )
    return null;
  try {
    const raw = window.sessionStorage.getItem(key);
    if (!raw) return null;
    const entry: unknown = JSON.parse(raw);
    if (
      !entry ||
      typeof entry !== "object" ||
      !("version" in entry) ||
      entry.version !== 1 ||
      !("value" in entry) ||
      typeof entry.value !== "string" ||
      entry.value.length > SESSION_DRAFT_MAX_CHARS ||
      !("savedAt" in entry) ||
      typeof entry.savedAt !== "number" ||
      !Number.isFinite(entry.savedAt) ||
      entry.savedAt > Date.now() ||
      entry.savedAt < sessionDetails().startedAt ||
      !("expiresAt" in entry) ||
      typeof entry.expiresAt !== "number" ||
      !Number.isFinite(entry.expiresAt) ||
      entry.expiresAt <= Date.now() ||
      entry.expiresAt <= entry.savedAt ||
      entry.expiresAt > sessionDetails().startedAt + SESSION_DRAFT_MAX_AGE_MS
    ) {
      window.sessionStorage.removeItem(key);
      return null;
    }
    return entry.value;
  } catch {
    removeSessionDraft(key);
    return null;
  }
}

/** One kept draft as the Profile list shows it (L12): what and who, never the typed text. */
export type SessionDraftSummary = {
  readonly key: string;
  readonly kind: string;
  /** A patient id, or "new" for a referral started before a patient was chosen. */
  readonly subject: string;
  readonly savedAt: number;
};

/** The newest kept drafts in this tab, read by key and save time only (L12, Josh 3 Nov 2026). */
export function listSessionDrafts(limit = 20): SessionDraftSummary[] {
  if (typeof window === "undefined" || !draftStorageAllowed()) return [];
  const scope = PREFIX + [account, sessionScope(sessionDetails().id)].map(encodeURIComponent).join(":") + ":";
  const found: SessionDraftSummary[] = [];
  try {
    const storage = window.sessionStorage;
    const keys = Array.from({ length: storage.length }, (_, i) => storage.key(i));
    for (const key of keys) {
      if (!key?.startsWith(scope) || readSessionDraft(key) === null) continue;
      const [, kind, subject] = key.slice(scope.length).split(":").map(decodeURIComponent);
      const savedAt: unknown = JSON.parse(storage.getItem(key) ?? "null")?.savedAt;
      if (kind && subject && typeof savedAt === "number") found.push({ key, kind, subject, savedAt });
    }
  } catch {
    return [];
  }
  return found.sort((a, b) => b.savedAt - a.savedAt).slice(0, limit);
}

export function writeSessionDraft(formKey: string, value: string, owner: number): boolean {
  const key = currentDraftKey(formKey);
  if (key === null || typeof window === "undefined" || !draftStorageAllowed()) return false;
  const session = sessionDetails();
  if (
    owner !== generation ||
    session.startedAt > Date.now() ||
    Date.now() - session.startedAt >= SESSION_DRAFT_MAX_AGE_MS ||
    (activeScenarioScope !== null && key.split(":")[4] !== encodeURIComponent(activeScenarioScope)) ||
    value.length > SESSION_DRAFT_MAX_CHARS ||
    !key.startsWith(PREFIX + [account, sessionScope(session.id)].map(encodeURIComponent).join(":") + ":")
  )
    return false;
  try {
    window.sessionStorage.setItem(
      key,
      JSON.stringify({
        version: 1,
        value,
        savedAt: Date.now(),
        expiresAt: session.startedAt + SESSION_DRAFT_MAX_AGE_MS,
      }),
    );
    return true;
  } catch {
    return false;
  }
}

export function removeSessionDraft(formKey: string): void {
  const key = currentDraftKey(formKey) ?? formKey;
  try {
    if (typeof window !== "undefined") window.sessionStorage.removeItem(key);
  } catch {
    /* Browser storage may be disabled. */
  }
}

/** Clear approved recovery on termination, or only legacy caches on a guarded form's mount. */
export function clearWardFlowDraftCaches({ legacyOnly = false }: { legacyOnly?: boolean } = {}): void {
  if (legacyOnly) clearLegacySessionDrafts();
  else clearSessionDrafts();
}
