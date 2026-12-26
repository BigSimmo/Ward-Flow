import { undoneToastTitle, type UndoToastApi } from "@/components/ward-management/use-undoable-step";
import type { WardRaise } from "@/components/ward-management/ward-flow-raise";
import type { DeclineReason } from "@/components/ward-management/ward-model";
import { UNDO_WINDOW_TOAST_MS } from "@/components/ward-management/ward-operational-defaults";
import type { Instant } from "@/components/ward-management/ward-clock";
import { undoWindowUntil } from "@/components/ward-management/ward-undo-until";
import {
  type useWardCommandCompletion,
  wardCommandFailure,
  wardCommandKey,
  wardCommandUndoSeq,
  wardUndoBlocked,
} from "./use-ward-command-completion";
import { declineReasonWaitlists, declineToastText } from "./ward-decline-toast-text";
import { undoableToast } from "./ward-undo-toast";

/**
 * Ward Home's Decline: records it, then says what was recorded ("waitlisted" or "declined", A9-05).
 * D-271 (2), D-326: the toast offers Undo for exactly this decline, or the waiting list place it recorded
 * instead. Without a toast region, or with no Undo record, it says the outcome only.
 */
export function recordWardDecline(decline: {
  complete: ReturnType<typeof useWardCommandCompletion>;
  raise: WardRaise;
  toast: UndoToastApi | null | undefined;
  movementId: string;
  unitId: string;
  reason: DeclineReason;
  who: string | undefined;
  undoLimit: string | undefined;
  /** The board clock when Decline was pressed, so the toast can say when its Undo ends. */
  now: Instant;
  say: (message: string) => void;
  warn: (message: string) => void;
  onRecorded: () => void;
}): void {
  const { complete, raise, toast, movementId, unitId, reason, who, say, warn } = decline;
  complete(
    `movement:${movementId}`,
    () => raise("DECLINE", { movementId, unitId, actingUnitId: unitId, reason }),
    (outcome) => {
      const failure = wardCommandFailure(outcome);
      if (failure) {
        warn(failure);
        return;
      }
      decline.onRecorded();
      const title = declineToastText(reason, who);
      const recordSeq = wardCommandUndoSeq(outcome, "UNDO_WARD_DECLINE", movementId);
      if (!toast || (outcome && recordSeq === undefined)) {
        say(title);
        return;
      }
      const undoneTitle = undoneToastTitle(declineReasonWaitlists(reason) ? "Waiting list place" : "Decline", who);
      toast.push(
        undoableToast(title, decline.undoLimit, {
          // R2-46-06: the same Undo window, and the same end time, as the Answer view's Decline.
          until: undoWindowUntil(decline.now),
          durationMs: UNDO_WINDOW_TOAST_MS,
          onUndo: () => {
            if (wardUndoBlocked(outcome, warn)) return false;
            return complete(
              wardCommandKey("undo-decline", movementId),
              () => raise("UNDO_WARD_DECLINE", { movementId, actingUnitId: unitId, recordSeq }),
              (undone) => {
                const undoFailure = wardCommandFailure(undone);
                if (undoFailure) warn(undoFailure);
                else say(undoneTitle);
              },
            );
          },
        }),
      );
    },
  );
}
