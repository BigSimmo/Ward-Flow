"use client";

import { useEffect, useRef, useState } from "react";
import { useRefocusAfterRowLeaves } from "@/components/ward-management/use-refocus-after-row-leaves";
import { StatusGlyph, useOptionalToast } from "@/components/wf";
import styles from "./ward-answer-view.module.css";
import { UNDO_WINDOW_TOAST_MS } from "@/components/ward-management/ward-operational-defaults";
import type { Instant } from "@/components/ward-management/ward-clock";
import { undoWindowUntil, untilToastTitle } from "@/components/ward-management/ward-undo-until";
import { declineToastText } from "./ward-decline-toast-text";

const DECLINE_NOT_CONFIRMED = "Decline was not confirmed. Your reason is kept; review the board before trying again.";

/** The Ward answer view's action toast. A success closes itself; a warning stays until closed or replaced (H-1010). */
export function useAnswerToast() {
  const [toastMessage, setToastMessage] = useState<{ message: string; warning: boolean } | null>(null);
  // Walk-through WT-10: a refusal shows as a warning, never with the success tick.
  const triggerToast = (message: string, tone: "success" | "warning" = "success") =>
    setToastMessage({ message, warning: tone === "warning" });
  useEffect(() => {
    if (!toastMessage || toastMessage.warning) return;
    const timer = setTimeout(() => setToastMessage(null), 3500);
    return () => clearTimeout(timer);
  }, [toastMessage]);
  // 16 Nov walk: a recorded decline shows on the shared toast, where Accept's does; this page's own
  // line carries it only where no toast region is mounted. D-271 (2): the shared toast offers Undo.
  const kit = useOptionalToast();
  // D-192 (3): Undo lasts the whole 5-minute window and names its end, "Undo until 14:47".
  const toastDeclined = (reason: string | undefined, who?: string, onUndo?: () => void | false, stepAt?: Instant) => {
    const text = declineToastText(reason, who);
    const until = onUndo && stepAt !== undefined ? undoWindowUntil(stepAt) : undefined;
    if (kit)
      kit.push({
        tone: "success",
        title: until === undefined ? text : untilToastTitle(text),
        testId: "ward-answer-decline-toast",
        ...(onUndo
          ? { undo: { durationMs: UNDO_WINDOW_TOAST_MS, ...(until === undefined ? {} : { until }), onUndo } }
          : {}),
      });
    else triggerToast(text);
  };
  return { toastMessage, setToastMessage, triggerToast, toastDeclined };
}

export { declineToastText };

type DeclineFailure = { movementId: string; message: string };

/**
 * Audit A-2: a decline that did not save stays on screen beside the request until the next try,
 * and its warning toast stays until closed. The toast's live region is always on the page, so it
 * says the failure when the words arrive.
 */
export function useDeclineFailure(warn: (message: string, tone: "warning") => void) {
  const [failure, setFailure] = useState<DeclineFailure>();
  return {
    failure,
    clear: () => setFailure(undefined),
    fail(movementId: string, message = DECLINE_NOT_CONFIRMED) {
      setFailure({ movementId, message });
      warn(message, "warning");
    },
  };
}

export function DeclineFailureNote({ failure, movementId }: { failure?: DeclineFailure; movementId: string }) {
  if (failure?.movementId !== movementId) return null;
  return (
    <p className={styles.noticeProminent} data-testid={`ward-decline-failure-${movementId}`}>
      <StatusGlyph tone="warning" size={10} /> {failure.message}
    </p>
  );
}

/**
 * A1K-04: Accept takes the request off the Awaiting list, and its button with it, so focus goes to
 * the next request's Accept, or to the list once nothing is waiting.
 */
export function useAwaitingFocus(incoming: readonly { id: string }[]) {
  const awaitingRef = useRef<HTMLElement | null>(null);
  const markAccepted = useRefocusAfterRowLeaves({
    list: awaitingRef,
    selector: 'button[data-testid^="ward-accept-"]',
    rowsKey: incoming.map((movement) => movement.id).join("|"),
    fallback: awaitingRef,
  });
  return { awaitingRef, markAccepted };
}
