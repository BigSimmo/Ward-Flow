"use client";

import { useEffect, useRef } from "react";

import { announceToWardShell } from "@/components/ward-management/shell/ward-live-region";
import { useUndoableStep, type UndoToastApi } from "@/components/ward-management/use-undoable-step";
import type { Instant } from "@/components/ward-management/ward-clock";
import { confirmedWardCommand } from "@/components/ward-management/ward-command-completion";
import type { WardFlowEvent, WardFlowRole } from "@/components/ward-management/ward-flow-events";
import type { Rejection } from "@/components/ward-management/ward-model";
import { UNDO_WINDOW_TOAST_MS } from "@/components/ward-management/ward-operational-defaults";
import { refusalReasonText } from "@/components/ward-management/ward-refusal-words";
import { SAVE_NOT_CONFIRMED } from "@/components/ward-management/ward-save-failure";
import type { WardCommandDispatch, WardCommandOutcome } from "@/components/ward-management/ward-shared-client";
import { noteUndoToastEnds } from "@/components/ward-management/ward-undo-journey-toasts";
import { undoWindowEnds, undoWindowUntil } from "@/components/ward-management/ward-undo-until";
import { undoRecordSeqFor, undoStepSubjectId } from "@/components/ward-management/ward-undo";

export type WeekendReviewMark = Extract<WardFlowEvent, { type: "MARK_WEEKEND_DISCHARGE_REVIEWED" }>;
type WeekendReviewUndoEvent = Extract<WardFlowEvent, { type: "UNDO_BED_STEP" }>;

/** The tick's Undo (`UNDO_BED_STEP`, filed per stay as "weekend-review"); a ward names itself. */
function weekendReviewUndo(mark: WeekendReviewMark, now: Instant, recordSeq?: number): WeekendReviewUndoEvent {
  return {
    type: "UNDO_BED_STEP",
    role: mark.role,
    now,
    admissionId: mark.admissionId,
    stayStep: "weekend-review",
    ...(mark.role === "ward" && mark.actingUnitId ? { actingUnitId: mark.actingUnitId } : {}),
    ...(recordSeq === undefined ? {} : { recordSeq }),
  };
}

/** The record this accepted tick made, so its Undo is refused once a later tick replaced it. */
function recordSeqOf(mark: WeekendReviewMark, outcome: WardCommandOutcome): number | undefined {
  const subjectId = undoStepSubjectId(weekendReviewUndo(mark, mark.now));
  const own = outcome.undoStep;
  if (own?.undoType === "UNDO_BED_STEP" && own.subjectId === subjectId) return own.seq;
  return undoRecordSeqFor(outcome.undoRecords, "UNDO_BED_STEP", subjectId);
}

async function confirmed(sent: () => ReturnType<WardCommandDispatch>): Promise<WardCommandOutcome> {
  try {
    return await confirmedWardCommand(sent());
  } catch {
    return { commandId: "", status: "failed", message: SAVE_NOT_CONFIRMED };
  }
}

// Each dispatch below names its event type as a literal, so the override-surface guard reads it.
const settleMark = (dispatch: WardCommandDispatch, mark: WeekendReviewMark) =>
  confirmed(() => dispatch({ ...mark, type: "MARK_WEEKEND_DISCHARGE_REVIEWED" }));
const settleUndo = (dispatch: WardCommandDispatch, undo: WeekendReviewUndoEvent) =>
  confirmed(() => dispatch({ ...undo, type: "UNDO_BED_STEP" }));

/**
 * Item 93 (18 Dec 2026, the D-421 pattern): the weekend discharge "Reviewed" tick offers the
 * standard Undo toast in place of an "it cannot be undone" question. One tick is the shared
 * `useUndoableStep`. "Mark all N reviewed" records each tick as before, then offers one toast whose
 * Undo takes back every tick it recorded; each Undo keeps the engine's own guards (role, window,
 * "changed since"), and any tick that cannot come back is said by count with the engine's reason.
 */
export function useWeekendReviewMarks({
  dispatch,
  rejections,
  now,
  routeRole,
  toast,
}: {
  dispatch: WardCommandDispatch;
  rejections: readonly Rejection[];
  now: Instant;
  routeRole: WardFlowRole;
  toast: UndoToastApi | null;
}) {
  const { run } = useUndoableStep({ dispatch, rejections, now, routeRole, toast, onMessage: announceToWardShell });
  // The board clock as it is when Undo is pressed, as `useUndoableStep` builds its own undo.
  const nowRef = useRef(now);
  useEffect(() => {
    nowRef.current = now;
  }, [now]);

  const markOne = (mark: WeekendReviewMark, who: string) =>
    run(mark, {
      success: "Marked reviewed",
      who,
      undo: (at) => weekendReviewUndo(mark, at),
      undone: `Weekend review tick undone for ${who}`,
    });

  const say = (tone: "info" | "warning", title: string) => {
    if (toast) toast.push({ tone, title });
    else announceToWardShell(title);
  };

  const markAll = async (marks: readonly WeekendReviewMark[]) => {
    const outcomes = await Promise.all(marks.map((mark) => settleMark(dispatch, mark)));
    const done = marks.flatMap((mark, index) =>
      outcomes[index]!.status === "accepted" ? [{ mark, outcome: outcomes[index]! }] : [],
    );
    const missed = outcomes.filter((outcome) => outcome.status !== "accepted");
    const missedWords =
      missed.length === 0
        ? undefined
        : `${missed.length} not recorded: ${
            missed[0]!.status === "refused"
              ? refusalReasonText(missed[0]!.message ?? "The action was refused.")
              : (missed[0]!.message ?? SAVE_NOT_CONFIRMED)
          }`;
    if (done.length === 0) {
      say("warning", missedWords ?? "Not recorded.");
      return;
    }
    const stepAt = marks[0]!.now;
    const takeBack = (): void | false => {
      if (done.some(({ outcome }) => outcome.isCurrent && !outcome.isCurrent())) {
        say("warning", "Undo is unavailable because the workspace or working role changed. Review the current board.");
        return undefined;
      }
      if (done.some(({ outcome }) => outcome.canUndo && !outcome.canUndo())) {
        say(
          "warning",
          "Undo is unavailable until the shared board is ready. Wait for it to reconnect, then check the board.",
        );
        return false;
      }
      const at = Math.max(nowRef.current, stepAt);
      void Promise.all(
        done.map(({ mark, outcome }) => settleUndo(dispatch, weekendReviewUndo(mark, at, recordSeqOf(mark, outcome)))),
      ).then((undos) => {
        const back = undos.filter((outcome) => outcome.status === "accepted").length;
        const kept = undos.find((outcome) => outcome.status !== "accepted");
        if (!kept) {
          say("info", `Undone: ${back} weekend review ${back === 1 ? "tick" : "ticks"}`);
          return;
        }
        const reason =
          kept.status === "refused"
            ? refusalReasonText(kept.message ?? "The action was refused.")
            : (kept.message ?? SAVE_NOT_CONFIRMED);
        say("warning", `Undid ${back} of ${undos.length} weekend review ticks. ${undos.length - back} kept: ${reason}`);
      });
      return undefined;
    };
    if (!toast) {
      announceToWardShell(`Marked ${done.length} synthetic records reviewed`);
      return;
    }
    const toastId = toast.push({
      tone: "success",
      title: `Marked ${done.length} reviewed`,
      ...(missedWords ? { body: missedWords } : {}),
      undo: { until: undoWindowUntil(stepAt), durationMs: UNDO_WINDOW_TOAST_MS, onUndo: takeBack },
    });
    noteUndoToastEnds(toastId, undoWindowEnds(stepAt));
  };

  return { markOne, markAll };
}
