"use client";

import type { QueueEntry } from "@/components/ward-management/alerts/alerts-queue";
import { ReleasePulledBedSheet } from "@/components/ward-management/release-pulled-bed-sheet";
import { useEffectiveWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { pullReleaseDesk } from "@/components/ward-management/ward-pull-release-desk";

/**
 * H-0977 (workflow-speed audit WS-14, 26 Oct 2026): Home's "Release bed" on an expired bed pull
 * releases in place. Mock-up (simplification R1, 26 Nov 2026): the sheet itself is now the shared
 * `ReleasePulledBedSheet`, which every other door opens too; this wrapper fills it from an alert.
 *
 * The parent keeps this mounted with no entry once the sheet closes, because the step's outcome
 * (released, or refused with the engine's reason) is said by `useUndoableStep` after the press.
 */
export function HomeReleaseSheet({
  entry,
  onClose,
  testId = "home-release-sheet",
}: {
  entry: QueueEntry | undefined;
  onClose: () => void;
  testId?: string;
}) {
  const access = useEffectiveWardAccess();
  const movementId = entry?.item.movementId;
  // R2-12-05: the ward holding the bed may release it too, and the release is recorded under that ward.
  const desk = pullReleaseDesk(access, entry?.movement);
  return (
    <ReleasePulledBedSheet
      target={
        entry && movementId
          ? {
              movementId,
              kind: "pull",
              displayName: entry.subject.displayName,
              umrn: entry.subject.umrn,
              context: `${entry.item.title}.`,
            }
          : undefined
      }
      role={desk?.role ?? "coordinator"}
      actingUnitId={desk?.role === "ward" ? desk.actingUnitId : undefined}
      disabledReason={
        desk ? undefined : "Only the coordinator or the ward holding the bed can release a pulled bed here."
      }
      onClose={onClose}
      testId={testId}
    />
  );
}
