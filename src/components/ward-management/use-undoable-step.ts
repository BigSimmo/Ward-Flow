"use client";

import { stepUndoSubjectId } from "./ward-flow-subject-id";
import { useEffect, useRef, useState } from "react";

import { useToast, type ToastInput } from "@/components/wf";
import type { WardFlowEvent, WardFlowRole } from "@/components/ward-management/ward-flow-events";
import type { Instant } from "@/components/ward-management/ward-clock";
import type { WardCommandDispatch, WardCommandOutcome } from "./ward-shared-client";
import { confirmedWardCommand } from "./ward-command-completion";
import type { Rejection } from "@/components/ward-management/ward-model";
import { UNDO_WINDOW_TOAST_MS } from "@/components/ward-management/ward-operational-defaults";
import { undoWindowEnds, undoWindowUntil, untilToastTitle } from "./ward-undo-until";
import { useOptionalWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { roleLimitReason } from "@/components/ward-management/ward-role-permissions";
import {
  PHONE_ALERT_NOT_RECALLED,
  UNDO_STEP_TYPES,
  stepUndoFor,
  undoRaisedNotices,
  undoRecordSeqFor,
  type UndoStepType,
} from "@/components/ward-management/ward-undo";
import { refusalReasonText } from "@/components/ward-management/ward-refusal-words";
import { SAVE_NOT_CONFIRMED } from "@/components/ward-management/ward-save-failure";
import {
  noteJourneyUndoToast,
  noteRefusalAbout,
  noteUndoRefusalToast,
  noteUndoToastEnds,
  plainUndoRefusal,
  takeRefusalsAbout,
} from "./ward-undo-journey-toasts";

/**
 * Audit two #16 (O31, D-192 item 3): one wording per step. An Undo toast reads "<Step> for <person>"
 * with no full stop (the kit adds " · Undo until HH:MM"); a step that names nobody is the step alone.
 */
export function stepToastTitle(step: string, who?: string): string {
  const bare = untilToastTitle(step.trim());
  return who && !bare.includes(who) ? `${bare} for ${who}` : bare;
}

/** Every accepted undo: "Undone: <step> for <person>", no full stop. */
export function undoneToastTitle(step: string, who?: string): string {
  return `Undone: ${stepToastTitle(step, who)}`;
}

/** The part of a toast API this hook needs: a page passes its own, or the layout's is used. */
export type UndoToastApi = { push: (toast: ToastInput) => string; dismiss?: (toastId: string) => void };

/** The layout's toast, or null where a screen renders without a `ToastProvider` (a test or preview). */
function useLayoutToast(): UndoToastApi | null {
  try {
    return useToast();
  } catch {
    return null;
  }
}

type Pending = {
  outcome?: WardCommandOutcome;
  prior: number;
  success: string;
  /** Builds the undo event at the moment Undo is pressed; absent for an undo itself. */
  undo?: (now: Instant) => WardFlowEvent;
  /** What the toast says once the undo is accepted. */
  undone?: string;
  /** A refusal is already said inline by the page; see `UndoableStep.refusalShownInline`. */
  refusalShownInline?: boolean;
  onRefused?: (reason: string) => void;
  onAccepted?: () => void;
  /** Who the step is for; see `UndoableStep.who`. */
  who?: string;
  /** The record number already kept for this undo and subject before the step, if any. */
  priorSeq?: number;
  /**
   * Legacy callers may explicitly omit the record guard. Confirmed commands always carry
   * their own accepted snapshot and keep its record number.
   */
  guard?: boolean;
  /**
   * Audit 24-7 (CT-08): this is the toast's own Undo. Its outcome is still said through the layout
   * toast when the page that raised the toast has gone, because the toast outlives the page.
   */
  sayAfterLeaving?: boolean;
  /** See `UndoableStep.choices`. */
  choices?: UndoStepChoices;
  /** See `UndoableStep.nextStep`. */
  nextStep?: ToastInput["nextStep"];
  /** Runs once this step is accepted, in place of its toast: a choice's undo before its redo. */
  then?: () => void;
  /** See `UndoableStep.undoToastMs`. */
  undoToastMs?: number;
  /** See `UndoableStep.refusalAbout`. */
  refusalAbout?: string;
  /** See `UndoableStep.onToastShown`. */
  onToastShown?: (toastId: string) => void;
};

/**
 * D-148: an optional choice on the success toast, such as a bed closure's reason. Choosing undoes
 * the step and records it again with the choice, so the step itself stays one tap and the audit
 * trail keeps both. The new step offers Undo as the first did.
 */
export type UndoStepChoices = {
  label: string;
  items: readonly { id: string; label: string }[];
  /** The step again with the choice, built when it is chosen. */
  redo: (id: string, now: Instant) => WardFlowEvent;
  /** The toast's title once the step with the choice is accepted. */
  success: (id: string) => string;
  /** Said if the page has gone when the undo lands, so the step is not redone. */
  notRedone: string;
};

type RecordWatch = { undoType: string; subjectId: string; priorSeq?: number; seq?: number };

/** The record's number once the state shows a record newer than the one before the step. */
function newRecordSeq(records: Parameters<typeof stepUndoFor>[0], watch: RecordWatch): number | undefined {
  const seq = undoRecordSeqFor(records, watch.undoType, watch.subjectId);
  return seq !== undefined && seq !== watch.priorSeq ? seq : undefined;
}

export type UndoableStep = {
  /** The toast's title once the engine accepts the step. */
  success: string;
  /** The undo event, built with the clock as it is when Undo is pressed. */
  undo?: (now: Instant) => WardFlowEvent;
  /**
   * The toast's title once the undo is accepted. Defaults to "Undone: <step> for <person>" (audit two
   * #16), built from `success` and `who`.
   */
  undone?: string;
  /**
   * The page already says a refusal beside the control that raised it (from `rejections`), so the
   * toast stays silent for a refusal that reached `rejections`. A refusal known only from the
   * command outcome, and an unconfirmed save, are still said, because nothing inline covers them.
   */
  refusalShownInline?: boolean;
  /** Told the engine's own reason when the step is refused, so the page can say it beside its control. */
  onRefused?: (reason: string) => void;
  /** Told once the engine has accepted the step, so a form can close only then and keep its draft otherwise. */
  onAccepted?: () => void;
  /**
   * Audit M2: who the step is for, as the success message names them. A refusal names them too
   * (Josh, 26 Sept 2026), because a shared-board refusal never names the patient (P058).
   */
  who?: string;
  /** D-148: an optional follow-up choice on the success toast. */
  choices?: UndoStepChoices;
  /** Where to go next, offered beside Undo on the success toast. */
  nextStep?: ToastInput["nextStep"];
  /**
   * How long the toast's Undo stays offered, when not `UNDO_WINDOW_TOAST_MS`. D-187 (F-49): the toast
   * names when the window ends ("Undo until 14:47", D-192), so by default it keeps Undo for that whole
   * window, or until dismissed.
   */
  undoToastMs?: number;
  /**
   * R2-11-6: what a refusal of this step is about (`legalFormStepAbout`). Its "Not recorded" warning
   * closes once a step about the same thing is accepted. Left out, a warning stays until closed.
   */
  refusalAbout?: string;
  /**
   * Fable M2 (30 Nov 2026): told the id of the Undo toast once the accepted step shows it, so a page
   * can hide its own duplicate Undo only while that toast is on screen (`useToastShown`).
   */
  onToastShown?: (toastId: string) => void;
};

/**
 * Screen audit 19 Nov 2026 (item 4b): a toast's own Undo that the engine refused says why in plain
 * words ("Can't undo: this person has already arrived."). Undefined for any other step or reason.
 */
function undoRefusalWords(pending: Pending, reason: string | undefined): string | undefined {
  return pending.sayAfterLeaving && pending.undo === undefined && reason ? plainUndoRefusal(reason) : undefined;
}

/**
 * Re-walk 20 Nov 2026 (fault 1): a warning about a toast's own Undo is noted, so a demo reset closes
 * it with the record it was about. Other warnings are left as they are.
 */
function noteUndoRefusal(pending: Pending, toastId: string | undefined): void {
  if (pending.sayAfterLeaving && pending.undo === undefined) noteUndoRefusalToast(toastId);
}

/** The refusal's words, led by the person's name when the words do not already name them. */
function namedRefusal(who: string | undefined, reason: string): string {
  return who && !reason.includes(who) ? `${who}: ${reason}` : reason;
}

export type UndoableStepOptions = {
  dispatch: WardCommandDispatch;
  /** Require an explicit command outcome; false retains older local-adapter behaviour. */
  requireConfirmation?: boolean;
  rejections: readonly Rejection[];
  now: Instant;
  /** The route's role: the toast's Undo is greyed with its reason like any other control. */
  routeRole: WardFlowRole;
  /** The page's own toast hook, when it has one; otherwise the layout's toast is used. */
  toast?: UndoToastApi | null;
  /** Where the outcome goes when there is no toast region at all (a screen rendered alone). */
  /** `tone` says whether the step was refused (walk-through WT-10), so the screen can show a warning. */
  onMessage?: (message: string, tone: "success" | "warning") => void;
  /** Turns an engine refusal into page words (for example record codes into names). */
  sayRefusal?: (reason: string) => string;
};

/**
 * **v10 pass 3: dispatch a step, then offer Undo on the toast** (PASS2-ENGINE.md "Wiring Undo").
 * `run(event, { success, undo })` dispatches at once; when the engine accepts it the toast shows
 * `success` with Undo for `UNDO_WINDOW_TOAST_MS` (D-187), and Undo dispatches `undo(now)`. A refusal, of the step
 * or of its undo, shows the engine's own reason. Nothing is held back: leaving the page keeps the
 * step, and the engine still allows its undo for `UNDO_WINDOW_MINUTES`.
 */
export function useUndoableStep({
  dispatch,
  requireConfirmation = false,
  rejections,
  now,
  routeRole,
  toast,
  onMessage,
  sayRefusal,
}: UndoableStepOptions) {
  const layoutToast = useLayoutToast();
  // Read where a provider exists; a screen rendered alone falls back to the step's time alone.
  const undoRecords = useOptionalWardFlowSelect("undoRecords")?.undoRecords;
  const sink = toast ?? layoutToast;
  const pendingRef = useRef<Pending[]>([]);
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);
  const [token, setToken] = useState(0);
  const nowRef = useRef(now);
  const rejectionCountRef = useRef(rejections.length);
  /** Open toasts still learning their step's record number; resolved as soon as the state shows it. */
  const watchersRef = useRef(new Set<RecordWatch>());
  useEffect(() => {
    nowRef.current = now;
    rejectionCountRef.current = rejections.length;
  }, [now, rejections.length]);
  // Legacy local offer callers learn the record from the committed state. Confirmed commands
  // take the sequence directly from their own accepted snapshot.
  useEffect(() => {
    for (const watch of watchersRef.current) if (watch.seq === undefined) watch.seq = newRecordSeq(undoRecords, watch);
  }, [undoRecords]);

  useEffect(() => {
    if (token === 0) return;
    for (const pending of pendingRef.current.splice(0)) {
      if (pending.outcome?.isCurrent && !pending.outcome.isCurrent()) continue;
      const refused = pending.outcome
        ? undefined
        : rejections.length > pending.prior
          ? rejections[rejections.length - 1]
          : undefined;
      if (pending.outcome?.status === "refused")
        pending.onRefused?.(pending.outcome.message ?? "The action was refused.");
      else if (!pending.outcome && refused) pending.onRefused?.(refused.reason);
      if (pending.outcome && pending.outcome.status !== "accepted") {
        // Only when the refusal also reached `rejections`, which is what the inline surface reads;
        // a refusal known only from the command outcome (shared mode) is still said here.
        if (pending.outcome.status === "refused" && pending.refusalShownInline && rejections.length > pending.prior)
          continue;
        const said =
          pending.outcome.status === "refused"
            ? (undoRefusalWords(pending, pending.outcome.message) ??
              `Not recorded: ${namedRefusal(pending.who, (sayRefusal ?? refusalReasonText)(pending.outcome.message ?? "The action was refused."))}`)
            : (pending.outcome.message ?? SAVE_NOT_CONFIRMED);
        if (sink) {
          const toastId = sink.push({ tone: "warning", title: said });
          noteUndoRefusal(pending, toastId);
          if (pending.outcome.status === "refused") noteRefusalAbout(pending.refusalAbout, toastId);
        } else onMessage?.(said, "warning");
        continue;
      }
      if (refused) {
        if (pending.refusalShownInline) continue;
        const said =
          undoRefusalWords(pending, refused.reason) ??
          `Not recorded: ${namedRefusal(pending.who, (sayRefusal ?? refusalReasonText)(refused.reason))}. Nothing was changed.`;
        if (sink) {
          const toastId = sink.push({ tone: "warning", title: said });
          noteUndoRefusal(pending, toastId);
          noteRefusalAbout(pending.refusalAbout, toastId);
        } else onMessage?.(said, "warning");
        continue;
      }
      for (const toastId of takeRefusalsAbout(pending.refusalAbout)) sink?.dismiss?.(toastId);
      if (pending.then) {
        pending.then();
        continue;
      }
      pending.onAccepted?.();
      const build = pending.undo;
      if (!sink) {
        onMessage?.(pending.success, "success");
        continue;
      }
      if (!build) {
        sink.push({ tone: "info", title: pending.success });
        continue;
      }
      const offered = build(nowRef.current);
      const undoType = offered.type;
      // The record this toast is for, so its Undo is refused once a newer step replaces it.
      const watch: RecordWatch = {
        undoType,
        subjectId: stepUndoSubjectId(offered),
        priorSeq: pending.priorSeq,
      };
      const ownStep = pending.outcome?.undoStep;
      watch.seq =
        pending.guard === false && !pending.outcome
          ? undefined
          : ownStep?.undoType === watch.undoType && ownStep.subjectId === watch.subjectId
            ? ownStep.seq
            : newRecordSeq(pending.outcome ? pending.outcome.undoRecords : undoRecords, watch);
      if (pending.outcome && UNDO_STEP_TYPES.includes(undoType as UndoStepType) && watch.seq === undefined) {
        sink.push({ tone: "info", title: pending.success, body: "No Undo record is available for this step." });
        continue;
      }
      if (watch.seq === undefined && !pending.outcome && pending.guard !== false) {
        watchersRef.current.add(watch);
        setTimeout(() => watchersRef.current.delete(watch), pending.undoToastMs ?? UNDO_WINDOW_TOAST_MS);
      }
      const limit = roleLimitReason(routeRole, undoType);
      const pull = pending.outcome?.bedPull;
      const undoAt =
        offered.type === "RELEASE_PULL" && pull?.movementId === offered.movementId ? pull.at : nowRef.current;
      const toastId = sink.push({
        tone: "success",
        ...(pending.nextStep ? { nextStep: pending.nextStep } : {}),
        ...(limit
          ? { title: pending.success, body: `Undo: ${limit}` }
          : {
              // Audit 24-7 (CT-10): the engine refuses Undo after its window, even while the toast is
              // still on screen (its countdown pauses on hover), so the toast says the limit. D-192
              // (shared design parts item 4): as one clock time, "Bed pulled · Undo until 14:47".
              // Audit four #10: every Undo toast names its person, "<Act> for <person>".
              title: stepToastTitle(pending.success, pending.who),
              // R7: a step that raised notices may have sent a phone alert, which Undo cannot recall.
              ...(undoRaisedNotices(
                pending.outcome ? pending.outcome.undoRecords : undoRecords,
                undoType,
                watch.subjectId,
              )
                ? { body: PHONE_ALERT_NOT_RECALLED }
                : {}),
              undo: {
                until: undoWindowUntil(undoAt),
                durationMs: pending.undoToastMs ?? UNDO_WINDOW_TOAST_MS,
                onUndo: () =>
                  takeBack(pending, build, watch, {
                    success: pending.undone ?? undoneToastTitle(pending.success, pending.who),
                  }),
              },
              ...(pending.choices ? { choices: toastChoices(pending, pending.choices, build, watch) } : {}),
            }),
      });
      // Re-walk 20 Nov 2026 (fault 1): and once the board clock passes the time it names.
      if (!limit) noteUndoToastEnds(toastId, undoWindowEnds(undoAt));
      if (!limit) pending.onToastShown?.(toastId);
      // Item 4 (19 Nov 2026): this Undo closes itself once its journey records a later step.
      if (!limit)
        noteJourneyUndoToast(
          toastId,
          offered,
          // Only the record of this very step: an older step's record on the journey says nothing here.
          watch.seq !== undefined && UNDO_STEP_TYPES.includes(undoType as UndoStepType)
            ? [
                stepUndoFor(
                  pending.outcome ? pending.outcome.undoRecords : undoRecords,
                  undoType as UndoStepType,
                  watch.subjectId,
                ),
              ].find((record) => record?.seq === watch.seq)
            : undefined,
        );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- The token drives this; `sink`, `routeRole` and the callbacks are read as they are now.
  }, [token, rejections]);

  /** The toast's Undo, or a choice's undo: fenced as one, then sent with the record it was offered for. */
  function takeBack(
    pending: Pending,
    build: (now: Instant) => WardFlowEvent,
    watch: RecordWatch,
    next: Pick<Pending, "success" | "then">,
  ): void | false {
    if (!sink) return undefined;
    if (pending.outcome?.isCurrent && !pending.outcome.isCurrent()) {
      sink.push({
        tone: "warning",
        title: "Undo is unavailable because the workspace or working role changed. Review the current board.",
      });
      return undefined;
    }
    if (pending.outcome?.canUndo && !pending.outcome.canUndo()) {
      sink.push({
        tone: "warning",
        title: "Undo is unavailable until the shared board is ready. Wait for it to reconnect, then check the board.",
      });
      return false;
    }
    const undoEvent = {
      ...build(nowRef.current),
      ...(watch.seq === undefined ? {} : { recordSeq: watch.seq }),
    } as WardFlowEvent;
    submit(undoEvent, { prior: rejectionCountRef.current, sayAfterLeaving: true, ...next });
    return undefined;
  }

  /** D-148: the toast's choices. Choosing undoes the step, then records it again with the choice. */
  function toastChoices(
    pending: Pending,
    choices: UndoStepChoices,
    build: (now: Instant) => WardFlowEvent,
    watch: RecordWatch,
  ) {
    return {
      label: choices.label,
      items: choices.items,
      onChoose: (id: string) =>
        takeBack(pending, build, watch, {
          success: choices.notRedone,
          then: () =>
            runStep(choices.redo(id, nowRef.current), {
              success: choices.success(id),
              undo: pending.undo,
              undone: pending.undone,
              who: pending.who,
              undoToastMs: pending.undoToastMs,
            }),
        }),
    };
  }

  function runStep(event: WardFlowEvent, step: UndoableStep) {
    const offered = step.undo?.(nowRef.current);
    const priorSeq = offered ? undoRecordSeqFor(undoRecords, offered.type, stepUndoSubjectId(offered)) : undefined;
    // Run after the page has gone (a toast choice's second step): its outcome is said on the layout toast.
    submit(event, {
      prior: rejectionCountRef.current,
      ...step,
      priorSeq,
      ...(mountedRef.current ? {} : { sayAfterLeaving: true }),
    });
  }

  function submit(event: WardFlowEvent, pending: Pending, record?: () => ReturnType<WardCommandDispatch>) {
    let result: ReturnType<WardCommandDispatch>;
    try {
      result = record ? record() : dispatch(event);
    } catch {
      // A synchronous throw takes the same failed-outcome path as a rejected completion.
      result = {
        commandId: "",
        status: "failed",
        message: SAVE_NOT_CONFIRMED,
      };
    }
    const completion = requireConfirmation ? confirmedWardCommand(result) : result;
    // After the page has gone, one command says one thing: an unconfirmed save already told the
    // person to check, so the same command's later receipt does not raise a second toast.
    let saidAfterLeaving = false;
    // PR #1626 review: a toast choice's second step (D-148's reasoned close) still runs after the
    // page has gone, once its Undo is accepted, even after an earlier "not confirmed" was said.
    let ranThen = false;
    const publish = (outcome: WardCommandOutcome | void) => {
      if (!mountedRef.current) {
        if (pending.then && outcome?.status === "accepted" && !(outcome.isCurrent && !outcome.isCurrent())) {
          if (!ranThen) {
            ranThen = true;
            pending.then();
          }
          return;
        }
        if (!saidAfterLeaving) saidAfterLeaving = sayAfterLeaving(pending, outcome || undefined);
        return;
      }
      pendingRef.current.push(outcome ? { ...pending, outcome } : pending);
      setToken((value) => value + 1);
    };
    const receive = (outcome: WardCommandOutcome | void) => {
      publish(outcome);
      // Keep immediate unconfirmed feedback, then follow the same command's eventual receipt.
      // This offers success/Undo only after acceptance, without dispatching the action again.
      if (outcome?.status === "failed" && outcome.confirmation) {
        void outcome.confirmation.then(
          (terminal) => {
            if (terminal.commandId === outcome.commandId && terminal.status !== "failed") publish(terminal);
          },
          () => {
            /* The existing unconfirmed feedback remains truthful. */
          },
        );
      }
    };
    if (completion && "then" in completion) {
      void completion.then(receive, () => receive({ commandId: "", status: "failed", message: SAVE_NOT_CONFIRMED }));
    } else receive(completion);
  }

  /**
   * Audit 24-7 (CT-08): the page that raised an Undo toast has gone, so its effect never runs. The
   * Undo's outcome is said through the layout toast instead, which outlives the page. The inline
   * refusal has gone with the page, so a refusal is always said here.
   */
  /** Says `outcome` through the layout toast; true when a toast was raised. */
  function sayAfterLeaving(pending: Pending, outcome: WardCommandOutcome | undefined) {
    const out = layoutToast ?? sink;
    if (!pending.sayAfterLeaving || !out) return false;
    if (outcome?.isCurrent && !outcome.isCurrent()) return false;
    if (!outcome) {
      // A local dispatch with no outcome: its refusal reached only the page that has gone.
      out.push({ tone: "info", title: "Undo sent. Check the board to confirm it." });
      return true;
    }
    if (outcome.status === "accepted") {
      out.push({ tone: "info", title: pending.success });
      return true;
    }
    const reason = outcome.message ?? "The action was refused.";
    noteUndoRefusal(
      pending,
      out.push({
        tone: "warning",
        title:
          outcome.status === "refused"
            ? (undoRefusalWords(pending, reason) ?? `Not recorded: ${(sayRefusal ?? refusalReasonText)(reason)}`)
            : (outcome.message ?? SAVE_NOT_CONFIRMED),
      }),
    );
    return true;
  }

  return {
    /** Dispatches `event` now, then offers Undo once the engine has accepted it. */
    run: runStep,
    /** Records through a provider helper while keeping the command's completion and Undo guard. */
    runRecorded(record: () => ReturnType<WardCommandDispatch>, step: UndoableStep) {
      const offered = step.undo?.(nowRef.current);
      const priorSeq = offered ? undoRecordSeqFor(undoRecords, offered.type, stepUndoSubjectId(offered)) : undefined;
      submit(offered!, { prior: rejectionCountRef.current, ...step, priorSeq }, record);
    },
    /** Offers Undo for a step another component on the page has already recorded. */
    offer(step: UndoableStep, options?: { guard?: boolean; completion?: ReturnType<WardCommandDispatch> }) {
      if (options?.completion || requireConfirmation) {
        const offered = step.undo?.(nowRef.current);
        submit(
          offered!,
          { prior: rejectionCountRef.current, ...step, guard: options?.guard },
          () => options?.completion,
        );
      } else {
        pendingRef.current.push({ prior: rejectionCountRef.current, ...step, guard: options?.guard });
        setToken((value) => value + 1);
      }
    },
  };
}
