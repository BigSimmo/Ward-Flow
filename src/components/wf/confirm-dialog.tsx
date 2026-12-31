"use client";

import { useEffect, useState } from "react";

import type { Dialog } from "./dialog";
import { setSheetQuestion } from "./sheet-leave";

/**
 * The kit's styled confirm (#1118 handover: "Three window.confirm boxes remain ... They need a styled
 * confirm dialog"). One host is mounted with the toasts on every Ward Flow page; code outside React
 * (the unsaved-changes guard) asks through `requestConfirm`.
 *
 * - The question is the caller's words, shown word for word as the description. The title is short.
 * - Focus starts on the safe choice ("Cancel" by default; "Keep editing" on a discard guard); Escape
 *   and a press outside keep. No close cross.
 * - Nothing is pre-selected and nothing happens until a choice is pressed.
 * - With no host mounted (a test, or a page outside the app frame) it falls back to the browser's
 *   own confirm box, so a guard never silently lets a change go.
 * - Phone size trim (31 Oct 2026): the dialog's code is fetched just after the page starts, not in
 *   the first download. If that fetch fails (offline), the question resolves as "Keep editing"
 *   (W34, design audit 5 Nov 2026: never the browser's own box on a Ward Flow page), so the change
 *   is kept rather than lost, and the host's `onUnavailable` shows a toast saying it could not open. The host itself mounts on every Ward Flow page through the
 *   `ToastProvider` that the Ward Flow layout wraps round every page.
 */
export type ConfirmRequest = {
  /** Short title, for example "Leave this page?". */
  title: string;
  /** The caller's question, shown word for word. */
  message: string;
  /** The choice that lets the change go, for example "Leave without saving" or "Discard". */
  confirmLabel: string;
  /**
   * The safe choice. "Cancel" by default (audit two #37): a discard guard passes "Keep editing", an
   * offer "Not now". The accept label names the step, never "Yes" or "Confirm".
   */
  cancelLabel?: string;
  /** The confirm button's tone. "danger" by default; "default" when confirming loses nothing. */
  confirmTone?: "default" | "danger";
};

type Pending = ConfirmRequest & { resolve: (confirmed: boolean) => void };

let showRequest: ((request: Pending) => void) | null = null;
let openRequest: Pending | null = null;

/** True when a styled confirm host is mounted, so a caller may ask without blocking. */
export function hasConfirmHost(): boolean {
  return showRequest !== null;
}

/**
 * Asks the person. Resolves true only for the confirm choice. While one question is open, a second
 * one resolves false at once (the person is already deciding). With no host, uses the browser box.
 */
export function requestConfirm(request: ConfirmRequest): Promise<boolean> {
  if (!showRequest) {
    return Promise.resolve(typeof window !== "undefined" ? window.confirm(request.message) : false);
  }
  if (openRequest) return Promise.resolve(false);
  const show = showRequest;
  return new Promise<boolean>((resolve) => {
    const pending: Pending = { ...request, resolve };
    openRequest = pending;
    show(pending);
  });
}

/** Answers the open question. Module state is changed only here, outside the component, so the
 *  React Compiler's memoised handlers never read a stale copy of it (seen in the browser, 31 Oct). */
function settle(current: Pending | null, confirmed: boolean) {
  if (openRequest === current) openRequest = null;
  current?.resolve(confirmed);
}

/** An unmounted host cannot be answered: keep the change rather than lose it. */
function abandonOpenRequest() {
  const current = openRequest;
  openRequest = null;
  current?.resolve(false);
}

type DialogPart = typeof Dialog;

function loadDialog(): Promise<DialogPart> {
  return import("./dialog").then((module) => module.Dialog);
}

/** The dialog code could not be fetched: answer "Keep editing", so nothing is lost (W34). */
function keepEditing(current: Pending) {
  settle(current, false);
}

export function ConfirmHost({
  onUnavailable,
}: {
  /** Called when a question cannot be shown because the dialog code failed to load (a toast says so). */
  onUnavailable?: () => void;
} = {}) {
  const [request, setRequest] = useState<Pending | null>(null);
  const [LoadedDialog, setLoadedDialog] = useState<DialogPart | null>(null);

  useEffect(() => {
    showRequest = setRequest;
    setSheetQuestion(requestConfirm);
    return () => {
      if (showRequest === setRequest) {
        showRequest = null;
        setSheetQuestion(null);
      }
      abandonOpenRequest();
    };
  }, []);

  // Fetches the dialog once the page has started. A question asked before it arrives waits for it.
  useEffect(() => {
    if (LoadedDialog) return;
    let live = true;
    loadDialog().then(
      (part) => {
        if (live) setLoadedDialog(() => part);
      },
      () => {
        if (!live || !request) return;
        setRequest(null);
        keepEditing(request);
        onUnavailable?.();
      },
    );
    return () => {
      live = false;
    };
  }, [LoadedDialog, request, onUnavailable]);

  // The question shown is the one answered: it comes from this host's state.
  const answer = (confirmed: boolean) => {
    setRequest(null);
    settle(request, confirmed);
  };

  if (!LoadedDialog) return null;
  return (
    <LoadedDialog
      open={request !== null}
      onClose={() => answer(false)}
      title={request?.title ?? ""}
      description={request?.message}
      size="sm"
      role="alertdialog"
      // Escape and a press outside keep the work. No close cross: it would be a second "keep" answer.
      closable={false}
      secondary={[{ label: request?.cancelLabel ?? "Cancel", onAction: () => answer(false), autoFocus: true }]}
      primary={{
        label: request?.confirmLabel ?? "",
        onAction: () => answer(true),
        tone: request?.confirmTone ?? "danger",
      }}
      data-testid="wf-confirm-dialog"
    />
  );
}
