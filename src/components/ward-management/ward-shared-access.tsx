"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentType,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { Clock } from "lucide-react";
import dynamic from "next/dynamic";
import { withLoadRetry } from "@/components/ward-management/load-retry";
import { usePathname } from "next/navigation";
import type { SharedChangeResult, SharedView, SharedWorkspaceClient, WardCommandDispatch } from "./ward-shared-client";
import { PhonePushAccessContext, type PhonePushAccess, type PhonePushApi } from "./shell/ward-phone-push";
import { useWardSupabaseShared, type WardCredentialForm } from "./use-ward-supabase-shared";
import {
  FrontDoor,
  FrontDoorStatus,
  FrontDoorStatusButton,
} from "@/components/ward-management/front-door/front-door-lazy";
import { PUSH_ROLES } from "./ward-access-shell-rules";
import { WardSharedReceivedAtContext } from "./ward-shared-freshness";
import { accessIsWholeNetwork, isTvAccess, type WardAccess } from "./ward-role-access";
import {
  markSignInLanding,
  parseStoredAccess,
  readWardAccessSnapshot,
  sameDesk,
  setWardAccess,
} from "./shell/ward-access-store";
import { StepUpReauthContext } from "./shell/ward-step-up-context";
import { SharedAccessContext, type SharedAccessApi } from "./shell/ward-shared-access-context";
import { navigateWithDirtyGuard } from "./use-dirty-state-guard";
import { SharedSessionContext, type SharedSession } from "./shell/ward-shared-session-context";
import { sharedDeskLabel } from "./shell/ward-access-labels";
import styles from "./ward-shared-access.module.css";
import { CLINICAL_VALUES } from "./ward-clinical-values";
import { DowntimePackBoundary } from "./reports/downtime-pack-context";
import { SHARED_REFRESH_MS } from "./ward-operational-defaults";
import { observedCycleMs, staleAfterMsFor } from "./ward-shared-stale-limit";
import { publishLiveRefresh, Spinner } from "@/components/wf";
import { subscribeDemoMenu } from "./tools/ward-demo-menu-open";
import { announceToWardShell } from "./shell/ward-live-region";
import { WardSharedSaveContext, type WardSharedSave } from "./shell/ward-shared-save-context";
import { WardSharedSaveStatus } from "./ward-shared-save-status";
import { WardPartialViewProvider } from "./ward-partial-view";
import { RECOVERY_OUTCOME_WORDS } from "./ward-command-recovery-words";
import { isTvPath } from "./bed-meeting/tv-lock-guard";
import type { SenderReadSource } from "./ward-sender-read-collection";
import { perthClockTime } from "@/components/ward-management/ward-clock";

/** How long the first connection may wait before Reconnect is offered: one shared request's limit. */
const CONNECTING_STALL_MS = 15_000;
const UNAVAILABLE_ACCESS_MESSAGE =
  "Shared access is unavailable. Reconnect and finish checking any uncertain save first.";
/** Explicit shared-unavailable source: never let an outage select the local demonstration store. */
const unavailableAccessApi: SharedAccessApi = {
  listAccess: async () => {
    throw new Error(UNAVAILABLE_ACCESS_MESSAGE);
  },
  listCovers: async () => {
    throw new Error(UNAVAILABLE_ACCESS_MESSAGE);
  },
  listRecordViews: async () => {
    throw new Error(UNAVAILABLE_ACCESS_MESSAGE);
  },
  grantAccess: async () => UNAVAILABLE_ACCESS_MESSAGE,
  revokeAccess: async () => UNAVAILABLE_ACCESS_MESSAGE,
  giveCover: async () => UNAVAILABLE_ACCESS_MESSAGE,
  decideRequest: async () => UNAVAILABLE_ACCESS_MESSAGE,
  breakGlass: async () => UNAVAILABLE_ACCESS_MESSAGE,
};

// The role picker and Ask for access show only in the shared workspace, before the board opens,
// so a first load skips their code.
// The Demo menu (change 8) loads only when the Synthetic pill opens it.
const WardRolePicker = dynamic(
  withLoadRetry(() => import("./ward-shared-role-gate").then((m) => m.WardRolePicker)),
  {
    ssr: false,
    loading: () => null,
  },
);
const WardAskForAccess = dynamic(
  withLoadRetry(() => import("./ward-shared-role-gate").then((m) => m.WardAskForAccess)),
  {
    ssr: false,
    loading: () => null,
  },
);

/** The shared workspace's access calls, through the signed-in connection. Reject when not connected. */
/**
 * P056: the audit readers ride on the shell's access context for the Activity feed
 * (`ward-desk-audit.ts`). API-04: the paged reader keeps "more to load" instead of a single page
 * that the feed would otherwise have to treat as complete.
 */
export type WardSharedAccessApi = SharedAccessApi &
  Pick<SharedWorkspaceClient, "ownRequest" | "ownRequestStatus" | "requestAccess"> &
  Partial<Pick<SharedWorkspaceClient, "readActivityAudit" | "readActivityAuditPage">>;

export type WardSharedConnection = SharedView & {
  /** Reports may freeze a new snapshot only after this exact server state has been adopted. */
  reportSnapshotReady?: boolean;
  credentials?: WardCredentialForm;
  enabled: boolean;
  signedIn: boolean;
  /** P013: signed in and the first workspace read has not settled yet. */
  connecting?: boolean;
  /** #791: the signed-in account's email, shown beside Sign out so the person knows which account this is. */
  accountEmail?: string | null;
  signIn: () => void;
  /** Sign out. With a `reason`, only this tab, and the sign-in screen says why. */
  signOut: (reason?: unknown) => void;
  /** When this sign-in reaches the session limit, in wall-clock milliseconds. */
  sessionEndsAt?: number | null;
  /** What the sign-in screen says after a deliberate sign-out, such as the shared computer reminder. */
  farewell?: string | null;
  retry: () => void | Promise<void>;
  /** Why the saved sign-in check is still waiting, while it retries by itself. */
  restoreNotice?: string | null;
  /** P172: clears the outcome of an uncertain save once read. Not offered while the receipt is being checked. */
  dismissRecovery?: (shown?: string) => void;
  dispatch: WardCommandDispatch;
  /** Phone alerts (feature 4) through the signed-in connection. Rejects when not connected. */
  pushApi: PhonePushApi;
  /** Roles, cover and requests for access through the signed-in connection. */
  accessApi?: WardSharedAccessApi;
  /** Work as one of this account's roles, or list them again. */
  chooseRole?: (workingAs: string) => void;
  switchRole?: () => void;
  /** The step-up sign-in with the account's own password. */
  reauthenticate?: (password: string) => Promise<void>;
  /** Tells the server this desk opened a patient's record. Best effort; nothing when not connected. */
  logRecordView?: SharedSession["logRecordView"];
  referralOpen?: SharedSession["referralOpen"];
};

/**
 * Where the header asks the data mode to sit (v10: the Prototype pill beside the service pill).
 * Without a header slot (a test, a page with no shell) the full Data mode bar shows above the app.
 */
const DataModeSlotContext = createContext<((slot: DataModeSlot | null) => void) | null>(null);

/** The Demo menu the pill opens (change 8, D-77). The header passes in its loader, as the menu's demo
 * panel reaches back to the provider this file sits under, so importing it here would be a cycle. The
 * pill keeps the loaded menu in state rather than a lazy component, so opening it never waits on a
 * Suspense reveal timer (a paused test clock would hold that forever). */
export type WardDemoMenuComponent = ComponentType<{ onClose: (refocus?: boolean) => void }>;
export type WardDemoMenuLoader = () => Promise<WardDemoMenuComponent>;
type DataModeSlot = { element: HTMLElement; menu?: WardDemoMenuLoader };

/** What the data mode says, for the phone menu (the phone's lean bar has no room for the pill). */
export type WardDataMode = {
  detail: string;
  openHospitalRecords: () => void;
  /** On the shared board: referral files are not sent, only their name, type and size (audit F-01). */
  shared: boolean;
};
const DataModeContext = createContext<WardDataMode | null>(null);

/** The current data mode, or null outside `WardSharedAccess`. */
export function useWardDataMode(): WardDataMode | null {
  return useContext(DataModeContext);
}

/** The header's place for the Prototype pill. Renders nothing outside `WardSharedAccess`. */
export function WardDataModeSlot({ className, menu }: { className?: string; menu?: WardDemoMenuLoader }) {
  const setSlot = useContext(DataModeSlotContext);
  const place = useCallback(
    (element: HTMLElement | null) => setSlot?.(element ? { element, menu } : null),
    [setSlot, menu],
  );
  return setSlot ? <span ref={place} className={className} data-wf-data-mode-slot="" /> : null;
}

/**
 * The browser sign-in provider. Supabase is the current and only shipped provider (decision D-55);
 * blank selects it. Any other name is refused rather than silently falling back. This mirrors
 * `resolveWardAuthProvider` in src/lib/security-headers.ts (the CSP side); Ward Flow may not import
 * outside its folders, so tests/security-headers.test.ts keeps the two in step.
 * See docs/ward-flow/DATABASE.md before adding a provider.
 */
export function selectWardAuthProvider(): string {
  return process.env.NEXT_PUBLIC_WARD_AUTH_PROVIDER?.trim() || "supabase";
}

export function useWardShared(enabled: boolean): WardSharedConnection {
  // The API bindings below already use explicit memoisation. Compiler wrapper caches add phone download weight.
  "use no memo";
  const supabaseMode = selectWardAuthProvider() === "supabase";
  const supabase = useWardSupabaseShared(enabled && supabaseMode);
  // An account without a role still needs its own access-request API. Include the account in
  // the binding even when React batches a replacement without an intervening signed-out render.
  const accountBinding = supabase.signedIn ? (supabase.actorId ?? "signed-in-without-role") : null;
  const pushApi = useMemo<PhonePushApi>(() => {
    const client = accountBinding ? supabase.client.current : null;
    const connected = () => {
      if (!client || supabase.client.current !== client) throw new Error("Shared workspace not connected");
      return client;
    };
    return {
      ownerId: supabase.actorId ?? undefined,
      pushKey: async () => connected().pushKey(),
      pushStatus: async (endpoint) => connected().pushStatus(endpoint),
      pushSubscribe: async (subscription) => connected().pushSubscribe(subscription),
      pushUnsubscribe: async (endpoint) => connected().pushUnsubscribe(endpoint),
      pushDesks: async () => connected().pushDesks(),
    };
  }, [supabase.client, supabase.actorId, accountBinding]);
  const accessApi = useMemo<WardSharedAccessApi>(() => {
    const client = accountBinding ? supabase.client.current : null;
    const connected = () => {
      if (!client || supabase.client.current !== client) throw new Error("Shared workspace not connected");
      return client;
    };
    return {
      listAccess: async () => connected().listAccess(),
      listCovers: async () => connected().listCovers(),
      listRecordViews: async () => connected().listRecordViews(),
      grantAccess: async (input): Promise<SharedChangeResult> => connected().grantAccess(input),
      revokeAccess: async (id) => connected().revokeAccess(id),
      giveCover: async (input) => connected().giveCover(input),
      decideRequest: async (id, decision, minutes) => connected().decideRequest(id, decision, minutes),
      ownRequest: async () => connected().ownRequest(),
      ownRequestStatus: async () => connected().ownRequestStatus(),
      requestAccess: async (role, scope) => connected().requestAccess(role, scope),
      breakGlass: async (patientId, reason) => connected().breakGlass(patientId, reason),
      readRecordAccess: async () => connected().readRecordAccess(),
      readRoleChanges: async () => connected().readRoleChanges(),
      readActivityAudit: async () => connected().readActivityAudit(),
      readActivityAuditPage: async (before) => connected().readActivityAuditPage(before),
      readOwnCommand: async (commandId) => connected().readOwnCommand(commandId),
      forecastHistory: async (body) => connected().forecastHistory(body),
      preferences: async (body) => connected().preferences(body),
    };
  }, [supabase.client, accountBinding]);
  if (!supabaseMode)
    return {
      ...supabase,
      credentials: undefined,
      enabled,
      pushApi,
      dispatch: () =>
        Promise.resolve({
          commandId: "",
          status: "cancelled",
          message: "Shared sign-in configuration is unavailable.",
        }),
      snapshot: null,
      eventLog: [],
      signedIn: false,
      status: "unavailable",
      error: "Shared sign-in configuration is unavailable.",
    };
  return {
    ...supabase,
    enabled,
    pushApi,
    accessApi,
    logRecordView: (...view) => supabase.client.current?.logRecordView(...view),
    referralOpen: (id) => supabase.client.current?.referralOpen(id) ?? Promise.resolve([]),
    dispatch: (event) =>
      supabase.client.current?.dispatchConfirmed(event) ??
      Promise.resolve({
        commandId: "",
        status: "cancelled",
        message: "Sign in and review the board before trying again.",
      }),
    signOut: supabase.signOut,
  };
}

/** Observe only the supplied session deadline. The external snapshot is a stable boolean;
 * no report data is retained and the component does not read the wall clock during render. */
function useDisplaySessionLifetime(until: number | null | undefined): boolean {
  const current = useCallback(() => until == null || (Number.isFinite(until) && Date.now() < until), [until]);
  const subscribe = useCallback(
    (changed: () => void) => {
      if (until == null || !Number.isFinite(until)) return () => {};
      let timer: ReturnType<typeof setTimeout>;
      const check = () => {
        const remaining = until - Date.now();
        if (remaining <= 0) changed();
        else timer = setTimeout(check, Math.min(remaining, 2_147_483_647));
      };
      check();
      return () => clearTimeout(timer);
    },
    [until],
  );
  const server = useCallback(() => until == null, [until]);
  return useSyncExternalStore(subscribe, current, server);
}

export function WardSharedAccess({ connection, children }: { connection: WardSharedConnection; children: ReactNode }) {
  // Keep the explicit context memoisation; automatic JSX caches inflate every route's initial script.
  "use no memo";
  const hasSnapshot = !!(connection.snapshot || connection.executiveSnapshot);
  const [showLiveInfo, setShowLiveInfo] = useState(false);
  const [slot, setSlot] = useState<DataModeSlot | null>(null);
  const displaySessionCurrent = useDisplaySessionLifetime(connection.sessionEndsAt);
  const connected = connection.enabled && ["ready", "saving"].includes(connection.status) && hasSnapshot;
  // Audit 1 (CS-13, Josh 20 Oct): Live chips read Stale while the shared board cannot refresh or
  // its last good refresh is more than two refreshes old. The one publisher; nothing in local mode.
  const refreshUnavailable = connection.enabled && connection.status === "unavailable";
  const receivedAt = connection.enabled && connection.receivedAt > 0 ? connection.receivedAt : undefined;
  // Engine audit item 9: two missed checks in a row, where one check is the cycle just observed, so a
  // slow but healthy link does not flicker the cue (`ward-shared-stale-limit.ts`).
  const readCycle = useRef<{ receivedAt: number | undefined; cycleMs: number }>({
    receivedAt: undefined,
    cycleMs: SHARED_REFRESH_MS,
  });
  useEffect(() => {
    if (receivedAt !== undefined && receivedAt !== readCycle.current.receivedAt) {
      readCycle.current = {
        receivedAt,
        cycleMs: observedCycleMs(readCycle.current.receivedAt, receivedAt),
      };
    }
    publishLiveRefresh(
      connection.enabled
        ? { unavailable: refreshUnavailable, receivedAt, staleAfterMs: staleAfterMsFor(readCycle.current.cycleMs) }
        : undefined,
    );
  }, [connection.enabled, refreshUnavailable, receivedAt]);
  useEffect(() => () => publishLiveRefresh(undefined), []);
  // The server's role and place for this account. Checked against the access table, never widened.
  // Keyed on the parsed form (fixed key order, known fields only), so an equal access sent in a
  // different order by a refresh keeps the same object and does not remount the workspace.
  const accessKey =
    connection.enabled && connection.access
      ? JSON.stringify(parseStoredAccess(JSON.stringify(connection.access)))
      : null;
  const serverAccess = useMemo(() => (accessKey ? parseStoredAccess(accessKey) : null), [accessKey]);
  // The desk follows the server's role, so every screen is scoped to it (a coordinator's preview
  // of another role is left alone until it ends).
  useEffect(() => {
    if (!serverAccess) return;
    const { desk, previewOf, covers } = readWardAccessSnapshot();
    const isNewDesk = !sameDesk(previewOf ?? desk, serverAccess);
    if (isNewDesk || covers.length > 0) {
      const landingPath = isNewDesk && typeof window !== "undefined" ? window.location.pathname : undefined;
      setWardAccess(serverAccess, { fromServer: true, landingPath });
      // #804, #797: a page closed to this desk opens its home, not "Not part of your role".
      if (isNewDesk && landingPath) markSignInLanding(landingPath);
    }
  }, [serverAccess]);
  const tvAccess = isTvAccess(serverAccess);
  const hearsAlerts = !serverAccess || (PUSH_ROLES.includes(serverAccess.role) && !tvAccess);
  const pushKind = !connection.enabled
    ? "local"
    : connection.signedIn && hasSnapshot && connection.status !== "not-authorised"
      ? hearsAlerts
        ? "connected"
        : "role"
      : "signed-out";
  const { pushApi } = connection;
  const pushAccess = useMemo<PhonePushAccess>(
    () => (pushKind === "connected" ? { kind: "connected", api: pushApi } : { kind: pushKind }),
    [pushKind, pushApi],
  );
  const { accessApi, reauthenticate } = connection;
  // The connection's functions are new on every render; the session reads the latest through a
  // ref, so the idle lock and the record log do not restart on every poll.
  const latest = useRef(connection);
  useEffect(() => {
    latest.current = connection;
  });
  const sessionOpen = connection.enabled && connection.signedIn;
  const accountEmail = connection.accountEmail ?? undefined;
  const canSwitchRole = !!(connection.canSwitch && connection.switchRole);
  const session = useMemo<SharedSession | null>(
    () =>
      sessionOpen
        ? {
            signOut: (reason) => latest.current.signOut(reason),
            logRecordView: (...view) => latest.current.logRecordView?.(...view),
            referralOpen: (id) => latest.current.referralOpen?.(id) ?? Promise.resolve([]),
            accountEmail,
            // R2-24-6 (D-94 item 3): the desk change clears a half-typed form, so it asks as leaving a page does.
            switchRole: canSwitchRole ? () => navigateWithDirtyGuard(() => latest.current.switchRole?.()) : undefined,
          }
        : null,
    [sessionOpen, accountEmail, canSwitchRole],
  );
  const actorId = typeof connection.actorId === "string" ? connection.actorId : null;
  const sharedAccess = useMemo(
    () =>
      connection.enabled
        ? {
            api: connected && !connection.recovering && accessApi ? accessApi : unavailableAccessApi,
            actorId,
            scopeKey: connection.snapshot?.accessContext,
            workspaceId: connection.workspaceId
              ? JSON.stringify([
                  process.env.NEXT_PUBLIC_WARD_API_BASE_URL?.replace(/\/$/u, "") ?? "",
                  connection.workspaceId,
                ])
              : undefined,
          }
        : null,
    [
      connection.enabled,
      connection.recovering,
      connection.workspaceId,
      connected,
      accessApi,
      actorId,
      connection.snapshot?.accessContext,
    ],
  );
  // The header holds the Prototype pill, so the only strip above the app is the account strip
  // (`WardSharedSaveStatus`), which publishes its own height as --wf-data-bar-height.
  const detail = `Invented records · ${
    connection.enabled
      ? connected
        ? "Shared database connected"
        : "Shared database not connected"
      : "Local demonstration"
  }`;
  const openLiveInfo = useCallback(() => {
    setShowLiveInfo(true);
  }, []);
  const shared = connection.enabled;
  const dataMode = useMemo<WardDataMode>(
    () => ({ detail, openHospitalRecords: openLiveInfo, shared }),
    [detail, openLiveInfo, shared],
  );
  const packAccessContext =
    typeof connection.snapshot?.accessContext === "string" && /^[a-f0-9]{64}$/u.test(connection.snapshot.accessContext)
      ? connection.snapshot.accessContext
      : null;
  // Account/client ownership is established by the existing connection, not by an opaque hash.
  // Only its exact already-adopted world may supply this display. Unknown session expiry adds
  // no invented lifetime; when supplied, it is enforced without waiting for another poll.
  const displayReady =
    connection.enabled &&
    connection.signedIn &&
    connection.status === "ready" &&
    connection.reportSnapshotReady === true &&
    actorId !== null &&
    actorId.length > 0 &&
    serverAccess !== null &&
    connection.snapshot !== null &&
    packAccessContext !== null &&
    displaySessionCurrent;
  const displayReadSource = useMemo<SenderReadSource | null>(() => {
    if (!displayReady || !serverAccess || !connection.snapshot) return null;
    return { access: serverAccess, snapshot: connection.snapshot };
  }, [displayReady, serverAccess, connection.snapshot]);
  const packIdentity = JSON.stringify([
    connection.enabled,
    connection.signedIn,
    actorId,
    connection.workingAs ?? null,
    accessKey,
    connection.snapshot?.payload.startedAt ?? null,
    packAccessContext,
  ]);
  const packUnavailable =
    connection.enabled && connection.signedIn && connection.snapshot && packAccessContext === null
      ? "Your current access must be confirmed before a downtime snapshot can be taken. Reconnect and try again."
      : null;
  const unconfirmedSave =
    connection.status === "saving" || ("unconfirmedSave" in connection && connection.unconfirmedSave === true);
  // Stable, so recovery consumers do not re-render on every poll; it still calls the latest retry.
  const retryLatest = useCallback(() => latest.current.retry(), []);
  // D-151: one string, so the context changes only when the beds waiting to save do.
  const waitingBeds = (connection.waitingBeds ?? []).join(" ");
  const pendingCount = connection.pendingCount ?? 0;
  const saveRecovery = useMemo<WardSharedSave | null>(
    () =>
      connection.enabled && connection.signedIn
        ? {
            unconfirmedSave,
            status: connection.status,
            error: connection.error,
            retry: retryLatest,
            waitingBeds: waitingBeds ? waitingBeds.split(" ") : [],
            pendingCount,
          }
        : null,
    [
      connection.enabled,
      connection.signedIn,
      connection.status,
      connection.error,
      retryLatest,
      unconfirmedSave,
      waitingBeds,
      pendingCount,
    ],
  );
  return (
    <DowntimePackBoundary
      identity={packIdentity}
      ready={serverAccess?.role !== "executive" && connection.reportSnapshotReady !== false}
      unavailable={packUnavailable}
    >
      <PhonePushAccessContext.Provider value={pushAccess}>
        <StepUpReauthContext.Provider value={connected && reauthenticate ? reauthenticate : null}>
          <SharedSessionContext.Provider value={session}>
            <SharedAccessContext.Provider value={sharedAccess}>
              <DataModeSlotContext.Provider value={setSlot}>
                <DataModeContext.Provider value={dataMode}>
                  {/* The Prototype pill lives only in the header slot; the standalone data-mode bar was removed. */}
                  {slot ? createPortal(<DataModePill detail={detail} loadMenu={slot.menu} />, slot.element) : null}
                  {showLiveInfo && (
                    <section className={styles.notice} aria-label="Hospital records unavailable">
                      <h1>Hospital records are not connected</h1>
                      <p>
                        Needs hospital approval and a separate clinical database. Prototype mode uses invented records.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setShowLiveInfo(false);
                        }}
                      >
                        Return to prototype
                      </button>
                    </section>
                  )}
                  <div hidden={showLiveInfo} inert={showLiveInfo}>
                    <WardSharedSaveContext.Provider value={saveRecovery}>
                      <WardPartialViewProvider
                        shared={shared}
                        response={displayReady ? connection.snapshot?.partialView : null}
                        currentRevision={displayReady ? (connection.snapshot?.revision ?? null) : null}
                        currentAccessContext={displayReady ? packAccessContext : null}
                        currentNow={displayReady ? (connection.snapshot?.now ?? null) : null}
                        previewAllowed={displayReady && serverAccess?.role === "coordinator"}
                        senderRequired={
                          !tvAccess && (serverAccess?.role === "ward" || serverAccess?.role === "bed_manager")
                        }
                        readSource={displayReadSource}
                      >
                        <WardSharedWorkspaceContent connection={connection} access={serverAccess}>
                          <WardSharedReceivedAtContext.Provider
                            value={connection.enabled ? connection.receivedAt : null}
                          >
                            {children}
                          </WardSharedReceivedAtContext.Provider>
                        </WardSharedWorkspaceContent>
                      </WardPartialViewProvider>
                    </WardSharedSaveContext.Provider>
                  </div>
                </DataModeContext.Provider>
              </DataModeSlotContext.Provider>
            </SharedAccessContext.Provider>
          </SharedSessionContext.Provider>
        </StepUpReauthContext.Provider>
      </PhonePushAccessContext.Provider>
    </DowntimePackBoundary>
  );
}

/**
 * v10 header pill: "Synthetic prototype" (Audit 1 SS-4). Change 8 (D-77, 21 Oct 2026): it opens the
 * Demo menu, the scenario, clock and reset controls that left Tools. The pill's label still says
 * what the data is. The Board time pill opens the same menu (`requestDemoMenu`).
 */
function DataModePill({ detail, loadMenu }: { detail: string; loadMenu?: WardDemoMenuLoader }) {
  const [open, setOpen] = useState(false);
  const [Menu, setMenu] = useState<WardDemoMenuComponent | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const show = useCallback(
    (from?: HTMLElement) => {
      returnFocus.current = from ?? button.current;
      setOpen(true);
      // H-0309: a menu that fails to load closes again and says so, rather than sitting "expanded".
      void loadMenu?.()
        .then((menu) => setMenu(() => menu))
        .catch(() => {
          setOpen(false);
          announceToWardShell("The demo menu could not load.");
        });
    },
    [loadMenu],
  );
  // The menu closes itself on Escape (refocusing the opener) and on a press outside (not refocusing).
  const close = useCallback((refocus = true) => {
    setOpen(false);
    if (refocus) returnFocus.current?.focus();
  }, []);
  useEffect(() => subscribeDemoMenu(show), [show]);
  return (
    <div className={styles.pillWrap} data-data-mode="prototype">
      <button
        type="button"
        className={styles.pill}
        ref={button}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={`Data mode: Synthetic prototype. ${detail}. Opens the demo menu`}
        onClick={() => {
          if (open) close();
          else show();
        }}
      >
        <span className={styles.pillRing} aria-hidden="true" />
        {/* P077: both words stay on screen at every header width (200% zoom too). */}
        <span>Synthetic prototype</span>
      </button>
      {open && Menu ? <Menu onClose={close} /> : null}
    </div>
  );
}

function WardSharedWorkspaceContent({
  connection,
  access,
  children,
}: {
  connection: WardSharedConnection;
  access: WardAccess | null;
  children: ReactNode;
}) {
  "use no memo";
  const recoveryOutcomeRef = useRef<HTMLDivElement>(null);
  const hasSnapshot = !!(connection.snapshot || connection.executiveSnapshot);
  const [checkedAt, setCheckedAt] = useState(() => Date.now());
  // TV-13 (H-0787): a wall TV whose session ends says so at TV size, not as a small sign-in page.
  const onTv = isTvPath(usePathname() ?? "");
  useEffect(() => {
    if (!Number.isFinite(connection.accessUntil) || connection.accessUntil! <= checkedAt) return;
    // A checkpoint updates checkedAt and re-arms this effect while the deadline is still ahead.
    const timer = setTimeout(
      () => setCheckedAt(Date.now()),
      Math.min(2_147_483_647, Math.max(0, connection.accessUntil! - Date.now())),
    );
    return () => clearTimeout(timer);
  }, [connection.accessUntil, checkedAt]);
  // #805: while the saved sign-in is checked and the board first read, nothing has failed, so the
  // screen says so instead of offering Reconnect or a sign-in button, which read as a sign-out.
  // Reconnect comes back only if the wait runs past the request limit without an answer.
  const connecting =
    connection.enabled &&
    connection.status === "loading" &&
    !connection.error &&
    !connection.credentials?.open &&
    !hasSnapshot;
  const [stalled, setStalled] = useState(false);
  useEffect(() => {
    if (!connecting) return;
    const timer = setTimeout(() => setStalled(true), CONNECTING_STALL_MS);
    return () => {
      clearTimeout(timer);
      setStalled(false);
    };
  }, [connecting]);
  if (!connection.enabled) return children;
  if (connection.signedIn && connection.status === "choose-role")
    return (
      <WardRolePicker
        choices={connection.choices ?? []}
        onChoose={(id) => connection.chooseRole?.(id)}
        accountEmail={connection.accountEmail}
        onSignOut={connection.signOut}
      />
    );
  if (connection.signedIn && connection.status === "no-role")
    return (
      <WardAskForAccess
        canRequest={connection.canRequest === true}
        reason={connection.noRoleReason}
        api={connection.accessApi ?? null}
        onRetry={connection.retry}
        accountEmail={connection.accountEmail}
        onSignOut={connection.signOut}
      />
    );
  // An authenticated payload without a current parsed role never opens an operational world.
  if (connection.signedIn && hasSnapshot && access === null)
    return (
      <WardAskForAccess
        canRequest={connection.canRequest === true}
        api={connection.accessApi ?? null}
        onRetry={connection.retry}
        accountEmail={connection.accountEmail}
        onSignOut={connection.signOut}
      />
    );
  if (connecting)
    return (
      <FrontDoorStatus
        title="Opening BedChart"
        testId="ward-shared-connecting"
        status={
          connection.restoreNotice ??
          (connection.signedIn
            ? "Signed in. Connecting to the shared workspace. This can take up to 15 seconds."
            : "Checking your sign-in. This usually takes a few seconds.")
        }
      >
        {stalled && (
          <FrontDoorStatusButton primary onClick={connection.retry}>
            {connection.signedIn ? "Reconnect" : "Try again"}
          </FrontDoorStatusButton>
        )}
        {connection.signedIn && <FrontDoorStatusButton onClick={connection.signOut}>Sign out</FrontDoorStatusButton>}
      </FrontDoorStatus>
    );
  // P013 (Josh, 27 Oct 2026): while the first read after connecting is still out, a spinner with
  // no text stands in for the sign-in or Reconnect screen, since nothing has failed yet.
  if (connection.signedIn && connection.connecting && !hasSnapshot)
    return (
      <div
        data-testid="ward-shared-reconnecting"
        aria-busy="true"
        style={{ display: "grid", placeItems: "center", minHeight: "100dvh" }}
      >
        <Spinner />
      </div>
    );
  // Signed in, but the shared workspace did not open: say so, and offer the two ways on.
  if (connection.signedIn && !hasSnapshot && connection.status !== "not-authorised")
    return (
      <FrontDoorStatus
        title="BedChart did not open"
        busy={connection.status === "loading"}
        status={connection.error ?? "The shared workspace did not answer. Try again in a moment."}
      >
        <FrontDoorStatusButton primary onClick={connection.retry}>
          Reconnect
        </FrontDoorStatusButton>
        <FrontDoorStatusButton onClick={connection.signOut}>Sign out</FrontDoorStatusButton>
      </FrontDoorStatus>
    );
  if (!connection.signedIn || !hasSnapshot)
    return (
      <FrontDoor
        form={connection.credentials}
        notice={connection.error ?? connection.farewell ?? null}
        tv={onTv}
        demoUrl={onTv ? null : undefined}
      />
    );
  const outage =
    connection.status === "unavailable" &&
    Number.isFinite(connection.accessUntil) &&
    connection.accessUntil! > checkedAt;
  const blocked = connection.status !== "ready" && !outage;
  return (
    <>
      <WardSessionEndingNotice endsAt={connection.sessionEndsAt ?? null} />
      <WardSharedSaveStatus
        connection={connection}
        deskLabel={
          access && !accessIsWholeNetwork(access)
            ? sharedDeskLabel(access, connection.snapshot?.payload.state.units)
            : "Coordinator"
        }
      />
      {/* Always mounted, so focus has somewhere to land when Dismiss removes the outcome it sat beside. */}
      <div ref={recoveryOutcomeRef} tabIndex={-1} data-testid="ward-shared-recovery-outcome">
        {connection.recovery && <span role="alert"> {connection.recovery}</span>}
        {connection.recoveryStorageUnavailable && connection.unconfirmedSave && (
          <p role="alert">
            Reload recovery is unavailable on this browser. Keep this page open until your changes are confirmed.
          </p>
        )}
        {!!connection.recoveryResults?.length && (
          <ul aria-label="Recovered changes">
            {connection.recoveryResults.map((result, index) => (
              <li key={result.commandId}>
                Change {index + 1}: {RECOVERY_OUTCOME_WORDS[result.outcome]}.{" "}
                <button
                  type="button"
                  className={styles.dismissRecovery}
                  onClick={(event) => {
                    const opener = event.currentTarget;
                    // TE-05: offline the panel's code may not load; say so rather than doing nothing.
                    void import("./shell/ward-activity-panel-store").then(
                      ({ openActivityPanel }) =>
                        openActivityPanel({ tab: "recent", commandId: result.commandId, opener }),
                      () => announceToWardShell("The change could not open. Check the connection, then try again."),
                    );
                  }}
                >
                  Review change {index + 1}
                </button>
              </li>
            ))}
          </ul>
        )}
        {connection.recovery && !connection.recovering && connection.dismissRecovery && (
          <button
            type="button"
            className={styles.dismissRecovery}
            onClick={() => {
              connection.dismissRecovery?.(connection.recovery);
              recoveryOutcomeRef.current?.focus({ preventScroll: true });
            }}
          >
            Dismiss
          </button>
        )}
      </div>
      <FocusKeepingInert
        key={JSON.stringify([
          connection.actorId,
          connection.workingAs,
          access,
          (connection.snapshot ?? connection.executiveSnapshot)?.accessContext,
        ])}
        blocked={blocked}
      >
        {children}
      </FocusKeepingInert>
    </>
  );
}

/** Audit 4 A4-05 (Josh, 21 Oct 2026): the session limit is announced before it ends (`sessionWarning`). */
const SESSION_WARNING_MS = CLINICAL_VALUES.sessionWarning.value * 60_000;

function subscribeFullscreen(onChange: () => void): () => void {
  document.addEventListener("fullscreenchange", onChange);
  return () => document.removeEventListener("fullscreenchange", onChange);
}

export function WardSessionEndingNotice({ endsAt }: { endsAt: number | null }) {
  // Wall-clock time, not the demonstration clock: the server measures the limit in real time.
  const [now, setNow] = useState(() => Date.now());
  // TV-13 (H-0787): a full screen TV shows only its own element, so the warning goes inside it.
  const fullscreen = useSyncExternalStore(
    subscribeFullscreen,
    () => document.fullscreenElement,
    () => null,
  );
  const warning = endsAt !== null && now >= endsAt - SESSION_WARNING_MS;
  useEffect(() => {
    if (endsAt === null) return;
    // Once the warning shows, its "left" chip counts down by the second.
    const timer = window.setInterval(() => setNow(Date.now()), warning ? 1_000 : 15_000);
    return () => window.clearInterval(timer);
  }, [endsAt, warning]);
  if (endsAt === null || !warning) return null;
  const secondsLeft = Math.max(0, Math.ceil((endsAt - now) / 1000));
  // Item 13 (Josh, 14 Nov 2026): a time on screen reads am/pm, "2:05 pm".
  const at = perthClockTime(new Date(endsAt));
  const notice = (
    <p
      role="alert"
      className={fullscreen ? `${styles.sessionEnding} ${styles.sessionEndingOnTop}` : styles.sessionEnding}
      data-testid="ward-session-ending"
    >
      <Clock aria-hidden="true" className={styles.sessionEndingIcon} />
      <span className={styles.sessionEndingText}>
        You will be signed out at {at}, the {CLINICAL_VALUES.sessionLimit.value}-hour sign-in limit. Finish what you are
        typing and save it now.
      </span>
      <span className={styles.sessionEndingLeft} aria-hidden="true">
        {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, "0")} left
      </span>
    </p>
  );
  return fullscreen ? createPortal(notice, fullscreen) : notice;
}

/**
 * Audit F-09: the app is inert while a shared save is out, so a second press cannot race the
 * first. Going inert drops keyboard focus, so the control last focused gets it back once the save
 * ends, unless the person has since moved focus somewhere else.
 */
function FocusKeepingInert({ blocked, children }: { blocked: boolean; children: ReactNode }) {
  const container = useRef<HTMLDivElement>(null);
  const lastFocused = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const element = container.current;
    if (!element) return;
    const remember = (event: FocusEvent) => {
      if (event.target instanceof HTMLElement) lastFocused.current = event.target;
    };
    element.addEventListener("focusin", remember);
    return () => element.removeEventListener("focusin", remember);
  }, []);
  useEffect(() => {
    if (blocked) return;
    const target = lastFocused.current;
    const active = document.activeElement;
    if (
      target &&
      target.isConnected &&
      container.current?.contains(target) &&
      (active === null || active === document.body)
    )
      target.focus({ preventScroll: true });
  }, [blocked]);
  return (
    <div ref={container} inert={blocked}>
      {children}
    </div>
  );
}
