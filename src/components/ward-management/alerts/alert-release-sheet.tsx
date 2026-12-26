"use client";

import { ReleasePulledBedSheet } from "@/components/ward-management/release-pulled-bed-sheet";
import { useEffectiveWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { canDispatch } from "@/components/ward-management/ward-role-permissions";

import type { QueueEntry } from "./alerts-queue";

/**
 * Alerts' "Release pulled bed": the shared sheet, filled from the row. The coordinator releases any
 * pull; a ward releases its own, as `RELEASE_PULL` allows (REG-308). Mounted with no entry once
 * closed, because the outcome is said after the press.
 */
export function AlertReleaseSheet({ entry, onClose }: { entry: QueueEntry | undefined; onClose: () => void }) {
  const { role } = useEffectiveWardAccess();
  const desk = role === "ward" ? "ward" : "coordinator";
  const allowed = entry?.action.kind === "release" && role !== "admin" && canDispatch(role, "RELEASE_PULL");
  return (
    <ReleasePulledBedSheet
      target={
        entry?.item.movementId
          ? {
              movementId: entry.item.movementId,
              kind: "pull",
              displayName: entry.subject.displayName,
              umrn: entry.subject.umrn,
              context: `${entry.item.title}.`,
            }
          : undefined
      }
      role={desk}
      actingUnitId={desk === "ward" ? entry?.movement?.acceptedUnitId : undefined}
      disabledReason={
        allowed ? undefined : "Only the coordinator, or the ward holding the bed, can release a pulled bed."
      }
      onClose={onClose}
      testId="alerts-release-sheet"
    />
  );
}
