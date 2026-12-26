"use client";

import type { Movement } from "@/components/ward-management/ward-model";
import { pullReleaseDesk } from "@/components/ward-management/ward-pull-release-desk";
import { useCanOpenHref } from "@/components/ward-management/shell/ward-access";
import { useEffectiveWardAccess } from "@/components/ward-management/shell/ward-access-store";
import type { AlertAction } from "./alerts-model";

/**
 * Whether this desk can use an alert's one action: open the page its link names (R2-12-02), or release
 * the pulled bed (R2-12-05). An action it cannot use is left out, with nothing in its place (D-223 item 3).
 */
export function useCanUseAlertAction(): (action: AlertAction, movement: Movement | undefined) => boolean {
  const canOpen = useCanOpenHref();
  const access = useEffectiveWardAccess();
  return (action, movement) =>
    action.kind === "link" ? canOpen(action.href) : pullReleaseDesk(access, movement) !== undefined;
}
