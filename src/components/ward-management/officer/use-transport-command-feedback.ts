"use client";

import { useCallback, useEffect, useRef } from "react";
import { useWardFlowClock } from "@/components/ward-management/ward-flow-provider";
import type { Instant } from "@/components/ward-management/ward-clock";
import { UNDO_WINDOW_TOAST_MS } from "@/components/ward-management/ward-operational-defaults";
import { stepUndoFor } from "@/components/ward-management/ward-undo";
import { noteJourneyUndoToast, noteUndoToastEnds } from "@/components/ward-management/ward-undo-journey-toasts";
import { undoWindowEnds, undoWindowUntil, untilToastTitle } from "@/components/ward-management/ward-undo-until";
import { useOptionalToast, type ToastInput } from "@/components/wf";
import type { WardCommandDispatch, WardCommandOutcome } from "@/components/ward-management/ward-shared-client";

const CHANGED_FIRST = /\bchanged this\b|\bchanged first\b|\bchanged this record\b/iu;
export const UNDO_MOVED_ON_LINE =
  "This job has moved on, so Undo is no longer possible. Check the board for its current step.";

/**
 * R-MOVE-4: a refused Undo says what blocks it and what to do, not that another desk acted. The
 * clash after the officer's own quick second step is fixed at its cause (D-237, shared client), so
 * any other "changed first" refusal is a real one and keeps the board's words.
 */
export function officerRefusalText(message: string, action: string): string {
  return action === "Undo" && CHANGED_FIRST.test(message) ? UNDO_MOVED_ON_LINE : message;
}

/**
 * The officer's outcome messages, shown in the app's shared toast. One at a time: a new outcome takes
 * the last one's place. Undo stays for its whole window and its toast names when that ends.
 */
export function useTransportCommandFeedback(undoCommand: (movementId: string) => ReturnType<WardCommandDispatch>) {
  const toast = useOptionalToast();
  const now = useWardFlowClock();
  const latest = useRef<{ now: Instant; undoStep?: (movementId: string) => void }>({ now });
  const shown = useRef<string | undefined>(undefined);
  const pendingSteps = useRef(new Set<string>());

  const showToast = useCallback(
    (message: string, warning = false, undo?: Pick<ToastInput, "title" | "body" | "undo">) => {
      if (shown.current !== undefined) toast?.dismiss(shown.current);
      shown.current = toast?.push({
        tone: warning ? "warning" : "success",
        title: message,
        wrap: true,
        ...undo,
      });
      return shown.current;
    },
    [toast],
  );

  /** Says what was recorded, with Undo for its whole window. */
  const offerUndo = useCallback(
    (movementId: string, success: string, outcome: WardCommandOutcome) => {
      const at = latest.current.now;
      // The first sentence is the title; the kit adds "Undo until" and the time after it.
      const [title, ...rest] = success.split(/(?<=\.)\s+/u);
      const id = showToast(success, false, {
        title: untilToastTitle(title),
        body: rest.join(" ") || undefined,
        undo: {
          until: undoWindowUntil(at),
          durationMs: UNDO_WINDOW_TOAST_MS,
          onUndo: () => {
            if (outcome.isCurrent?.() === false || outcome.canUndo?.() === false) return false;
            latest.current.undoStep?.(movementId);
            return undefined;
          },
        },
      });
      noteUndoToastEnds(id, undoWindowEnds(at));
      noteJourneyUndoToast(
        id,
        { type: "UNDO_TRANSPORT_STEP", movementId },
        stepUndoFor(outcome.undoRecords, "UNDO_TRANSPORT_STEP", movementId),
      );
    },
    [showToast],
  );

  // A shared command can finish after several renders. Its own outcome is authoritative.
  const reportOutcome = useCallback(
    async (
      movementId: string,
      record: () => ReturnType<WardCommandDispatch>,
      success: string,
      action: string,
      withUndo = true,
    ): Promise<boolean> => {
      if (pendingSteps.current.has(movementId)) return false;
      pendingSteps.current.add(movementId);
      showToast(`${action} pending confirmation.`, true);
      const notConfirmed = `${action} was not confirmed. If it is not on the board, record it again.`;
      try {
        const outcome = await record();
        if (outcome?.status === "accepted" && outcome.isCurrent?.() !== false) {
          if (!withUndo) {
            showToast(success);
            return true;
          }
          offerUndo(movementId, success, outcome);
          return true;
        }
        showToast(outcome?.message ? officerRefusalText(outcome.message, action) : notConfirmed, true);
      } catch {
        showToast(notConfirmed, true);
      } finally {
        pendingSteps.current.delete(movementId);
      }
      return false;
    },
    [offerUndo, showToast],
  );
  useEffect(() => {
    latest.current = {
      now,
      undoStep: (movementId) =>
        void reportOutcome(movementId, () => undoCommand(movementId), "Undone: Back as it was", "Undo", false),
    };
  });
  return { showToast, offerUndo, reportOutcome };
}
