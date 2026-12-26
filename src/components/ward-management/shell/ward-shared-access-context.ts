"use client";

/**
 * The signed-in shared workspace's access calls, for the Access tab and the break glass panel.
 * Absent in the local demo. Kept apart from the Access tab's code so the shell can read it
 * without loading that tab.
 */
import { createContext } from "react";

import type { SharedWorkspaceClient } from "../ward-shared-client";

/** The shared workspace's access calls (`SharedWorkspaceClient`). */
export type SharedAccessApi = Pick<
  SharedWorkspaceClient,
  | "listAccess"
  | "listCovers"
  | "listRecordViews"
  | "grantAccess"
  | "revokeAccess"
  | "giveCover"
  | "decideRequest"
  | "breakGlass"
> &
  /**
   * D-80 item 14: the coordinator's record views and break glass openings. Proposal 013: the desk's
   * forecast history. Migration 17: the account's Help memory. Activity: this actor's own command receipt.
   */
  Partial<
    Pick<
      SharedWorkspaceClient,
      "readRecordAccess" | "readRoleChanges" | "forecastHistory" | "readOwnCommand" | "preferences"
    >
  >;

export const SharedAccessContext = createContext<{
  api: SharedAccessApi;
  actorId: string | null;
  scopeKey?: string;
  /** Stable, non-secret identity of the configured shared API workspace. */
  workspaceId?: string;
} | null>(null);
