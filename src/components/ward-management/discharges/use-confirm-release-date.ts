import { announceToWardShell } from "@/components/ward-management/shell/ward-live-region";
import { useUndoableStep } from "@/components/ward-management/use-undoable-step";
import { onRowTap } from "@/components/ward-management/row-tap-guard";
import type { BedRelease } from "@/components/ward-management/ward-model";

import { releaseActionPart, releaseDatePast } from "./discharge-release-actions";
import { recordName } from "./discharge-board-model";
import type { useDischargeWorkspaceState } from "./use-discharge-workspace-state";

type Workspace = ReturnType<typeof useDischargeWorkspaceState>;

/**
 * Mechanism review (1 Dec 2026), item 10: Confirm date confirms the date a release row shows
 * (`CONFIRM_BED_RELEASE`, acting as the release's own ward), as the ward's Sign off does, and offers
 * the same short Undo (`UNDO_RELEASE_STEP`, M37 words). A refusal is said as any step's is.
 */
export function useConfirmReleaseDate(
  s: Pick<Workspace, "dispatch" | "rejections" | "now" | "toast" | "recordActorFor" | "releaseActor">,
  records: Parameters<typeof recordName>[0][] | readonly Parameters<typeof recordName>[0][],
  canChangeDate: boolean,
) {
  const { run } = useUndoableStep({
    dispatch: s.dispatch,
    rejections: s.rejections,
    now: s.now,
    routeRole: s.recordActorFor().role,
    toast: s.toast,
    onMessage: announceToWardShell,
  });
  const confirmDate = (release: BedRelease) => {
    const actor = s.recordActorFor(release.unitId);
    const linked = records.find((candidate) => candidate.admissionId === release.admissionId);
    const who = linked ? recordName(linked) : "The person";
    run(
      {
        type: "CONFIRM_BED_RELEASE",
        role: actor.role,
        now: s.now,
        releaseId: release.id,
        actingUnitId: release.unitId,
      },
      {
        success: `Date confirmed for ${who}`,
        who,
        undo: (at) => ({
          type: "UNDO_RELEASE_STEP",
          role: actor.role,
          now: at,
          releaseId: release.id,
          actingUnitId: release.unitId,
        }),
        undone: `Date confirmation undone for ${who}`,
      },
    );
  };
  /** FE-68 (D-707): Clear hold-up here is the ward's Clear, so it ends the delay and offers the same Undo. */
  const clearHoldUp = (release: BedRelease) => {
    const { role } = s.releaseActor;
    const linked = records.find((candidate) => candidate.admissionId === release.admissionId);
    const who = linked ? recordName(linked) : "The person";
    const target = { releaseId: release.id, actingUnitId: release.unitId };
    run(
      { type: "CLEAR_BED_RELEASE_BLOCK", role, now: s.now, ...target, endsDelay: true },
      {
        success: `Hold cleared for ${who}`,
        who,
        undo: (at) => ({ type: "UNDO_RELEASE_STEP", role, now: at, ...target }),
        undone: `Hold restored for ${who}`,
      },
    );
  };
  // FLOW-19: a past date is never confirmed from the row; "Set new date" opens the date control.
  const confirmsDate = (release: BedRelease) =>
    releaseActionPart(release, canChangeDate) === "date" && !releaseDatePast(release, s.now);
  // MR-01: the confirmed row leaves Expected, so a double tap's second tap is ignored here.
  return {
    confirmDate: (release: BedRelease) => onRowTap(() => confirmDate(release)),
    confirmsDate,
    clearHoldUp: (release: BedRelease) => onRowTap(() => clearHoldUp(release)),
  };
}
