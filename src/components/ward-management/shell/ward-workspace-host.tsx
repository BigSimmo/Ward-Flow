"use client";

import { useCallback, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { ExecutivePreviewExit } from "./executive-preview-exit";
import { withLoadRetry } from "@/components/ward-management/load-retry";
import { WardFlowProvider } from "../ward-flow-provider";
import { WardSharedAccess, useWardShared, type WardSharedConnection } from "../ward-shared-access";
import type { ExecutiveAggregateSnapshot } from "../ward-shared-client";
import { ExecutiveStatisticsProvider, useExecutiveStatisticsControl } from "../statistics/executive-statistics-context";
import { ExecutiveStatisticsUnavailable } from "../statistics/statistics-small-numbers";
import { ExecutiveWorkspacePending } from "./ward-executive-loading";
import { parseStoredAccess } from "./ward-access-store";
import { WardShellAuthorityProvider, WardShellPublicProvider, executiveShellPlaces } from "./ward-shell-public-context";
import { isTvAccess, type PlaceLookup, type WardAccess } from "../ward-role-access";
import { communityTeamSlug } from "../community/community-derivations";
const ExecutiveChrome = dynamic(
  withLoadRetry(() => import("./ward-executive-chrome").then((module) => module.WardExecutiveChrome)),
  {
    // While the executive chrome's code loads, say so calmly, not "unavailable" (Josh, 31 Oct 2026).
    loading: () => <ExecutiveWorkspacePending loading />,
  },
);
const WardTvWorkspace = dynamic(
  withLoadRetry(() => import("../bed-meeting/ward-tv-workspace").then((module) => module.WardTvWorkspace)),
  { ssr: false, loading: () => null },
);
/** Code-split independently of the operational phone chrome. */
export function WardExecutiveChromeMount({ children }: { children: ReactNode }) {
  return (
    <>
      <ExecutivePreviewExit />
      <ExecutiveChrome>{children}</ExecutiveChrome>
    </>
  );
}
/** A local/coordinator preview uses the same public chrome, with its authorised source retained
 * above this selector. Normal desks keep their existing chrome and operational hooks. */
export function WardPreviewChrome({
  executiveChildren,
  children,
}: {
  executiveChildren: ReactNode;
  children: ReactNode;
}) {
  return useExecutiveStatisticsControl().executive ? executiveChildren : children;
}

/** No report, so no public directory: every place reads as unknown. */
const NO_PLACES: PlaceLookup = {
  unitSiteCode: () => undefined,
  unitService: () => undefined,
  edSiteCode: () => undefined,
  edService: () => undefined,
  teamSlug: communityTeamSlug,
  teamService: () => undefined,
  siteService: () => undefined,
};

type WorkspaceHostProps = {
  children: ReactNode;
  initialDayZero?: number;
  /** Supplied only after the existing chrome's public frame/slots are adopted and reviewed. */
  executiveChildren?: ReactNode;
  connection?: WardSharedConnection;
};

/** One stable snapshot for each validity interval. Every getter checks the real clock, while
 * the receipt/deadline pair gives a replacement poll its own current clock sample. */
function executiveReportLifetime(until: number | null, receivedAt: number) {
  const server = { valid: false, now: 0 };
  let sampled: { valid: boolean; now: number } | null = null;
  return {
    current: () => {
      const now = Date.now();
      const valid =
        until !== null &&
        Number.isFinite(until) &&
        Number.isFinite(receivedAt) &&
        receivedAt > 0 &&
        receivedAt <= now &&
        now < until;
      if (sampled === null || sampled.valid !== valid) sampled = { valid, now };
      return sampled;
    },
    server: () => server,
    subscribe: (changed: () => void) => {
      if (until === null || !Number.isFinite(until)) return () => {};
      let timer: ReturnType<typeof setTimeout>;
      const check = () => {
        const remaining = until - Date.now();
        if (remaining <= 0) changed();
        else timer = setTimeout(check, Math.min(remaining, 2_147_483_647));
      };
      check();
      return () => clearTimeout(timer);
    },
  };
}

/** One auth/poll owner, above the operational reducer. Unknown authenticated access never seeds. */
export function WardWorkspaceHost(props: WorkspaceHostProps) {
  return props.connection ? (
    <ConnectedWorkspaceHost {...props} connection={props.connection} />
  ) : (
    <WorkspaceConnection {...props} />
  );
}
function WorkspaceConnection(props: WorkspaceHostProps) {
  const connection = useWardShared(process.env.NEXT_PUBLIC_WARD_SHARED_ENABLED === "true");
  return <ConnectedWorkspaceHost {...props} connection={connection} />;
}
function ConnectedWorkspaceHost({
  connection,
  children,
  executiveChildren,
  initialDayZero,
}: WorkspaceHostProps & { connection: WardSharedConnection }) {
  // One object while the role and place stay the same: a poll hands over a fresh copy every few
  // seconds, and consumers keyed on access (the idle lock's clock) must not restart for it.
  // Keyed on the parsed form, which has a fixed key order and only known fields.
  const accessKey = JSON.stringify(parseStoredAccess(JSON.stringify(connection.access ?? null)));
  const access = useMemo(() => parseStoredAccess(accessKey), [accessKey]);
  if (!connection.enabled)
    return (
      <WardFlowProvider sharedConnection={connection} initialDayZero={initialDayZero}>
        {children}
      </WardFlowProvider>
    );
  if (!connection.signedIn || !access) return <WardSharedAccess connection={connection}>{null}</WardSharedAccess>;
  // D-772: a ward TV gets its own board and nothing else. The page and the shell are never drawn for it.
  if (isTvAccess(access))
    return (
      <WardShellAuthorityProvider access={access}>
        <WardFlowProvider sharedConnection={connection} initialDayZero={initialDayZero}>
          <WardTvWorkspace unitId={access.scope.unitId} />
        </WardFlowProvider>
      </WardShellAuthorityProvider>
    );
  if (access.role !== "executive") {
    return (
      <WardShellAuthorityProvider access={access}>
        <WardFlowProvider sharedConnection={connection} initialDayZero={initialDayZero}>
          {children}
        </WardFlowProvider>
      </WardShellAuthorityProvider>
    );
  }
  const identity = JSON.stringify([
    connection.actorId,
    connection.workingAs,
    access,
    connection.viewEpoch,
    connection.executiveSnapshot?.accessContext,
  ]);
  return (
    <WardShellAuthorityProvider access={access}>
      <WardSharedAccess connection={connection}>
        <ExecutiveWorkspace key={identity} connection={connection} access={access}>
          {executiveChildren}
        </ExecutiveWorkspace>
      </WardSharedAccess>
    </WardShellAuthorityProvider>
  );
}

/** Actual executive input is exclusively the strict aggregate envelope; operational snapshots
 * cannot become a report, even while a role transition or a failed refresh is in progress. */
function ExecutiveWorkspace({
  connection,
  access,
  children,
}: {
  connection: WardSharedConnection;
  access: WardAccess;
  children?: ReactNode;
}) {
  const current = connection.executiveSnapshot ?? null;
  const [held, setHeld] = useState<{ snapshot: ExecutiveAggregateSnapshot; receivedAt: number } | null>(null);
  const selected = held?.snapshot ?? current;
  const selectedReceivedAt = held?.receivedAt ?? connection.receivedAt;
  const currentDeadline = connection.accessUntil;
  const sessionDeadline = connection.sessionEndsAt;
  // All three deadlines are on this device's clock: the access deadlines through `onDeviceClock`, the
  // session limit through `toDeviceClock` (time audit C2), so the earliest is a like-for-like minimum.
  const finiteSession = sessionDeadline === null || sessionDeadline === undefined || Number.isFinite(sessionDeadline);
  const expiresAt =
    selected && typeof currentDeadline === "number" && Number.isFinite(currentDeadline) && finiteSession
      ? Math.min(selected.accessUntil, currentDeadline, sessionDeadline ?? Number.POSITIVE_INFINITY)
      : null;
  const lifetime = useMemo(
    () => executiveReportLifetime(expiresAt, selectedReceivedAt),
    [expiresAt, selectedReceivedAt],
  );
  const subscribe = useCallback(
    (changed: () => void) =>
      lifetime.subscribe(() => {
        setHeld(null);
        changed();
      }),
    [lifetime],
  );
  const displayLifetime = useSyncExternalStore(subscribe, lifetime.current, lifetime.server);
  const scopeMatches =
    selected !== null &&
    (access.scope.kind === "statewide"
      ? selected.report.network.scope.kind === "statewide"
      : access.scope.kind === "service" &&
        selected.report.network.scope.kind === "service" &&
        selected.report.network.scope.service === access.scope.service);
  const ready =
    selected !== null &&
    current !== null &&
    connection.actorId === selected.actorId &&
    current.actorId === selected.actorId &&
    current.accessContext === selected.accessContext &&
    Number.isSafeInteger(connection.viewEpoch) &&
    connection.viewEpoch! >= 0 &&
    displayLifetime.valid &&
    scopeMatches;
  const binding =
    ready && selected
      ? {
          actorId: selected.actorId,
          accessContext: selected.accessContext,
          epoch: connection.viewEpoch!,
          revision: selected.revision,
        }
      : null;
  const snapshot = ready
    ? { binding: binding!, receivedAt: selectedReceivedAt, expiresAt: expiresAt!, data: selected!.report }
    : null;
  const report = ready && selected ? selected.report : null;
  const publicModel = useMemo(
    () =>
      report
        ? {
            places: executiveShellPlaces(report),
            placeLabel: report.network.scope.kind === "service" ? report.network.scope.service : "Statewide",
            now: report.network.asAt.now,
            authenticated: true,
            switchRole: connection.switchRole,
            accessLifetime: JSON.stringify([
              connection.actorId,
              connection.workingAs,
              current?.accessContext,
              connection.viewEpoch,
            ]),
          }
        : null,
    [
      report,
      connection.switchRole,
      connection.actorId,
      connection.workingAs,
      current?.accessContext,
      connection.viewEpoch,
    ],
  );
  const loading = current === null && (connection.connecting === true || connection.status === "loading");
  // DA-152: with no report the desk keeps its menu and header round the one "unavailable" card.
  const unavailableModel = useMemo(
    () => ({
      places: NO_PLACES,
      placeLabel: access.scope.kind === "service" ? access.scope.service : "Statewide",
      now: 0,
      authenticated: true,
      switchRole: connection.switchRole,
      unavailable: true,
    }),
    [access, connection.switchRole],
  );
  return (
    <ExecutiveStatisticsProvider
      binding={binding}
      snapshot={snapshot}
      now={displayLifetime.now}
      controls={{
        executive: true,
        archiveCutShort: ready && selected?.archiveCutShort === true,
        // The first report is still on its way: screens say "Loading the executive view…".
        loading,
        paused: held !== null,
        togglePause:
          ready && current
            ? () => setHeld((value) => (value ? null : { snapshot: current, receivedAt: connection.receivedAt }))
            : null,
      }}
    >
      {publicModel ? (
        <WardShellPublicProvider value={publicModel}>
          {children ?? <ExecutiveStatisticsUnavailable />}
        </WardShellPublicProvider>
      ) : loading ? (
        <ExecutiveWorkspacePending />
      ) : (
        <WardShellPublicProvider value={unavailableModel}>
          <ExecutiveChrome>
            <ExecutiveStatisticsUnavailable loading={false} />
          </ExecutiveChrome>
        </WardShellPublicProvider>
      )}
    </ExecutiveStatisticsProvider>
  );
}
