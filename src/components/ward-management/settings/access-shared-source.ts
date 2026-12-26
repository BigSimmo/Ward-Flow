"use client";

/**
 * **THE ACCESS TAB IN THE SHARED WORKSPACE — its lists read from the server (role access plan,
 * later pass, Josh's go 16 Oct 2026).**
 *
 * The server decides every change and answers "step-up" when the sign-in is too old, which the
 * step-up dialog handles. Lists are read when the tab opens and again after each change. The
 * server sends times as minutes from its own now, so they are placed on the demo clock here and
 * the browser's clock is never compared with the server's. Nothing here is stored.
 */
import { useCallback, useEffect, useMemo, useState } from "react";

import type { AccessMembership, AccessRequest } from "@/components/ward-management/ward-access-admin";
import type { Instant } from "@/components/ward-management/ward-clock";
import type { CoverReasonId, WardAccess, WardAccessScope } from "@/components/ward-management/ward-role-access";
import type {
  SharedAccessRequest,
  SharedChangeResult,
  SharedMembership,
  SharedRecordView,
} from "@/components/ward-management/ward-shared-client";
import type { SharedAccessDirectory } from "@/components/ward-management/ward-access-directory";
import type { SharedAccessApi } from "@/components/ward-management/shell/ward-shared-access-context";
import { parseStoredAccess, sharedAccessNeedsService } from "@/components/ward-management/shell/ward-access-store";
import type { StepUpResult } from "@/components/ward-management/shell/ward-step-up";

const NOT_REACHED = "The server was not reached. Nothing was confirmed.";

/** An account in words: "You", or the start of its id. Names are not held by Ward Flow. */
function accountLabel(actorId: string, self: string | null): string {
  return actorId === self ? "You" : `Account ${actorId.slice(0, 8)}`;
}

function accessOf(role: string, scope: unknown): WardAccess | null {
  return parseStoredAccess(JSON.stringify({ role, scope }), { shared: true });
}

/**
 * A role from the server, on the demo clock. A row the access table would not allow is dropped,
 * except a transport officer's role naming no health service: the server refuses it, so the admin
 * sees it as not active and can give it again with one (audit 24-5 RA-02).
 */
export function sharedMembership(row: SharedMembership, now: Instant): AccessMembership | null {
  const needsService = row.kind !== "cover" && sharedAccessNeedsService({ role: row.role, scope: row.scope });
  const access = needsService
    ? parseStoredAccess(JSON.stringify({ role: row.role, scope: row.scope }))
    : accessOf(row.role, row.scope);
  const minutes = row.minutes;
  if (!access || typeof minutes?.granted !== "number" || typeof minutes.expires !== "number") return null;
  return {
    id: row.id,
    actorId: row.actorId,
    access,
    kind: row.kind === "cover" ? "cover" : "role",
    grantedBy: row.grantedBy,
    grantedAt: now + minutes.granted,
    expiresAt: now + minutes.expires,
    approvedBy: row.approvedBy,
    // Only an older backend sends `approved: false`; it still refuses this role until it is updated.
    ...((row.kind !== "cover" && row.approved === false) || needsService ? { blockedByOlderServer: true } : {}),
    lastUsedAt: typeof minutes.lastUsed === "number" ? now + minutes.lastUsed : null,
    revokedAt: null,
  };
}

export function sharedRequest(row: SharedAccessRequest, now: Instant): AccessRequest | null {
  const access = accessOf(row.role, row.scope);
  if (!access || typeof row.minutes?.requested !== "number") return null;
  return { id: row.id, actorId: row.actorId, access, requestedAt: now + row.minutes.requested, decision: row.decision };
}

function present<T>(value: T | null): value is T {
  return value !== null;
}

/**
 * Reads a list once per `round`, so a change can ask for a fresh read. `at` is the demo clock when
 * the list arrived: the server's minutes are placed from it, so times age as the clock runs.
 */
function useServerList<T>(
  api: SharedAccessApi | null,
  read: ((api: SharedAccessApi) => Promise<T>) | null,
  now: Instant,
) {
  const [loaded, setLoaded] = useState<{
    api: SharedAccessApi;
    round: number;
    value: T | null;
    at: Instant | null;
  } | null>(null);
  const [round, setRound] = useState(0);
  useEffect(() => {
    if (!api || !read) return;
    let cancelled = false;
    read(api).then(
      (value) => {
        if (!cancelled) setLoaded({ api, round, value, at: null });
      },
      () => {
        if (!cancelled) setLoaded({ api, round, value: null, at: null });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [api, read, round]);
  // Stamped with the clock on the first render after it arrives.
  if (loaded && loaded.at === null) setLoaded({ ...loaded, at: now });
  const current = loaded?.api === api ? loaded : null;
  const after = useCallback((result: SharedChangeResult): StepUpResult => {
    if (result === null) setRound((value) => value + 1);
    return result;
  }, []);
  return {
    value: current?.value ?? null,
    at: current?.at ?? now,
    problem: current && current.value === null ? "The list could not be read from the server." : null,
    loading: api !== null && current === null,
    after,
  };
}

const readAccess = (api: SharedAccessApi) => api.listAccess();
const readCovers = (api: SharedAccessApi) => api.listCovers();
const readRecordViews = (api: SharedAccessApi) => api.listRecordViews();

export type KnownAccount = { readonly id: string; readonly label: string; readonly access: WardAccess | null };

/** Everyone who can be picked for a role: never yourself, and never an id nobody has signed in with. */
export function knownAccounts(list: SharedAccessDirectory | null, self: string | null): KnownAccount[] {
  const found = new Map<string, KnownAccount>();
  for (const row of [...(list?.memberships ?? []), ...(list?.requests ?? []), ...(list?.accounts ?? [])])
    if (row.actorId !== self && !found.has(row.actorId))
      found.set(row.actorId, {
        id: row.actorId,
        label: accountLabel(row.actorId, self),
        access: accessOf(row.role, row.scope),
      });
  return [...found.values()].sort((a, b) => a.label.localeCompare(b.label));
}

/** What `AccessSettings` needs for the admin's lists, from the server. */
export type SharedAdminSource = {
  readonly memberships: readonly AccessMembership[];
  readonly requests: readonly AccessRequest[];
  /** REG-286: the accounts this workspace knows, each with a role it holds, held or asked for. */
  readonly people: readonly KnownAccount[];
  /** The signed-in account, so the roles list can keep an admin from removing their own admin role. */
  readonly self: string | null;
  readonly problem: string | null;
  readonly loading: boolean;
  readonly label: (actorId: string) => string;
  readonly grant: (input: { actorId: string; access: WardAccess; expiresAt: Instant }) => Promise<StepUpResult>;
  readonly revoke: (id: string) => Promise<StepUpResult>;
  readonly decide: (id: string, decision: "approved" | "declined", expiresAt: Instant) => Promise<StepUpResult>;
};

export function useSharedAdminSource(
  shared: { api: SharedAccessApi; actorId: string | null } | null,
  now: Instant,
  enabled: boolean,
): SharedAdminSource | null {
  const api = enabled ? (shared?.api ?? null) : null;
  const self = shared?.actorId ?? null;
  const { value, at, problem, loading, after } = useServerList(api, api ? readAccess : null, now);
  return useMemo(() => {
    if (!api) return null;
    const settle = (change: Promise<SharedChangeResult>) => change.then(after, () => NOT_REACHED);
    return {
      memberships: (value?.memberships ?? []).map((row) => sharedMembership(row, at)).filter(present),
      requests: (value?.requests ?? []).map((row) => sharedRequest(row, at)).filter(present),
      people: knownAccounts(value, self),
      self,
      problem,
      loading,
      label: (actorId) => accountLabel(actorId, self),
      grant: ({ actorId, access, expiresAt }) =>
        settle(api.grantAccess({ actorId, role: access.role, scope: access.scope, expiresInMinutes: expiresAt - now })),
      revoke: (id) => settle(api.revokeAccess(id)),
      decide: (id, decision, expiresAt) => settle(api.decideRequest(id, decision, expiresAt - now)),
    };
  }, [api, value, at, problem, loading, now, self, after]);
}

/** One cover from the server, on the demo clock. */
type SharedCover = {
  readonly id: string;
  readonly actorId: string;
  readonly grantedBy: string;
  readonly scope: WardAccessScope;
  readonly until: Instant;
};

export type SharedCoverSource = {
  readonly covers: readonly SharedCover[];
  readonly problem: string | null;
  readonly loading: boolean;
  readonly self: string | null;
  readonly label: (actorId: string) => string;
  readonly give: (input: {
    actorId: string;
    scope: WardAccessScope;
    minutes: number;
    reason: CoverReasonId;
  }) => Promise<StepUpResult>;
  readonly end: (id: string) => Promise<StepUpResult>;
};

export function useSharedCoverSource(
  shared: { api: SharedAccessApi; actorId: string | null } | null,
  now: Instant,
  enabled: boolean,
): SharedCoverSource | null {
  const api = enabled ? (shared?.api ?? null) : null;
  const self = shared?.actorId ?? null;
  const { value, at, problem, loading, after } = useServerList(api, api ? readCovers : null, now);
  return useMemo(() => {
    if (!api) return null;
    const settle = (change: Promise<SharedChangeResult>) => change.then(after, () => NOT_REACHED);
    return {
      covers: (value ?? [])
        .map((row) => {
          const membership = sharedMembership(row, at);
          return membership
            ? {
                id: membership.id,
                actorId: membership.actorId,
                grantedBy: membership.grantedBy,
                scope: membership.access.scope,
                until: membership.expiresAt,
              }
            : null;
        })
        .filter(present),
      problem,
      loading,
      self,
      label: (actorId) => accountLabel(actorId, self),
      give: (input) => settle(api.giveCover(input)),
      end: (id) => settle(api.revokeAccess(id)),
    };
  }, [api, value, at, problem, loading, self, after]);
}

/** One record opening in the Access log, on the demo clock. */
export type RecordOpening = {
  readonly id: string;
  readonly actorId: string;
  /** The desk the account was working as, or null when the server sent one this table refuses. */
  readonly access: WardAccess | null;
  readonly recordId: string;
  readonly surface: string;
  readonly at: Instant | null;
  /**
   * R-FIGS-13: the break glass reason id when the record was opened through break glass, null when
   * it was opened inside the desk's own scope, undefined when the server did not say.
   */
  readonly breakGlassReason?: string | null;
  /** REG-35: a coordinator's own reason, a list id. */
  readonly onBehalfReason?: string | null;
};

export type SharedRecordViewSource = {
  readonly openings: readonly RecordOpening[];
  readonly problem: string | null;
  readonly loading: boolean;
  readonly label: (actorId: string) => string;
};

function sharedRecordOpening(row: SharedRecordView, now: Instant): RecordOpening | null {
  if (typeof row?.actor_id !== "string" || typeof row.patient_id !== "string") return null;
  return {
    id: String(row.id),
    actorId: row.actor_id,
    access: accessOf(row.actor_role, row.actor_scope),
    recordId: row.patient_id,
    surface: row.surface,
    at: typeof row.minutes === "number" ? now + row.minutes : null,
    ...(row.break_glass_reason === undefined
      ? {}
      : { breakGlassReason: typeof row.break_glass_reason === "string" ? row.break_glass_reason : null }),
    ...(typeof row.on_behalf_reason === "string" ? { onBehalfReason: row.on_behalf_reason } : {}),
  };
}

/** The Access log's openings from the server (D-80 item 14). Read once when the tab opens. */
export function useSharedRecordViews(
  shared: { api: SharedAccessApi; actorId: string | null } | null,
  now: Instant,
  enabled: boolean,
): SharedRecordViewSource | null {
  const api = enabled ? (shared?.api ?? null) : null;
  const self = shared?.actorId ?? null;
  const { value, at, problem, loading } = useServerList(api, api ? readRecordViews : null, now);
  return useMemo(() => {
    if (!api) return null;
    return {
      openings: (value ?? []).map((row) => sharedRecordOpening(row, at)).filter(present),
      problem,
      loading,
      label: (actorId) => accountLabel(actorId, self),
    };
  }, [api, value, at, problem, loading, self]);
}

/** One role change in Governance's list (REG-73), on the demo clock. */
export type RoleChange = {
  readonly id: string;
  readonly action: string;
  /** The account that made the change, and the one it was about. */
  readonly by: string;
  readonly who: string | null;
  readonly access: WardAccess | null;
  readonly at: Instant | null;
};

const readRoleChanges = (api: SharedAccessApi) => api.readRoleChanges!();

/** The server's role changes. Read once when the page opens; `null` in the demo. */
export function useSharedRoleChanges(
  shared: { api: SharedAccessApi; actorId: string | null } | null,
  now: Instant,
  dayZero: Date,
) {
  const api = shared?.api ?? null;
  const self = shared?.actorId ?? null;
  const { value, problem, loading } = useServerList(api, api?.readRoleChanges ? readRoleChanges : null, now);
  return useMemo(() => {
    if (!api) return null;
    return {
      changes: (value ?? []).map((row): RoleChange => {
        const at = Math.floor((Date.parse(row.committed_at) - dayZero.getTime()) / 60_000);
        return {
          id: String(row.sequence),
          action: row.action,
          by: row.actor_id,
          who: typeof row.changes?.actorId === "string" ? row.changes.actorId : null,
          access: typeof row.changes?.role === "string" ? accessOf(row.changes.role, row.changes.scope) : null,
          at: Number.isFinite(at) ? at : null,
        };
      }),
      problem: problem ?? (api.readRoleChanges ? null : "The list could not be read from the server."),
      loading,
      label: (actorId: string) => accountLabel(actorId, self),
    };
  }, [api, value, problem, loading, self, dayZero]);
}
