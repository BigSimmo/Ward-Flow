"use client";

import { useMemo, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { withLoadRetry } from "@/components/ward-management/load-retry";
import { WardFlowProvider } from "../ward-flow-provider";
import { WardSharedAccess, useWardShared, type WardSharedConnection } from "../ward-shared-access";
import { useExecutiveStatisticsControl } from "../statistics/executive-statistics-context";
import { ExecutiveWorkspacePending } from "./ward-executive-loading";
import { parseStoredAccess } from "./ward-access-store";
import { WardShellAuthorityProvider } from "./ward-shell-public-context";
import { isTvAccess } from "../ward-role-access";
// Executive views do not need to be downloaded by the operational desks.
const ExecutiveWorkspace = dynamic(
  withLoadRetry(() => import("./ward-executive-workspace").then((module) => module.ExecutiveWorkspace)),
  { loading: () => <ExecutiveWorkspacePending loading /> },
);
export const WardExecutiveChromeMount = dynamic(
  withLoadRetry(() => import("./ward-executive-workspace").then((module) => module.ExecutiveChromeMount)),
  { loading: () => <ExecutiveWorkspacePending loading /> },
);
const WardTvWorkspace = dynamic(
  withLoadRetry(() => import("../bed-meeting/ward-tv-workspace").then((module) => module.WardTvWorkspace)),
  { ssr: false, loading: () => null },
);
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

type WorkspaceHostProps = {
  children: ReactNode;
  initialDayZero?: number;
  /** Supplied only after the existing chrome's public frame/slots are adopted and reviewed. */
  executiveChildren?: ReactNode;
  connection?: WardSharedConnection;
};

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
