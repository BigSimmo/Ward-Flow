"use client";

import { Suspense, useEffect, useId, useRef, type ReactNode, type RefObject } from "react";
import { X } from "lucide-react";
import { OverlayPortal } from "./overlay-root";
import { Button } from "./button";
import { cx, present } from "./cx";
import styles from "./dialog.module.css";
import { useModalFocus } from "./use-modal-focus";
import { useScrollBodyFocus } from "./use-scroll-body-focus";
import { useSwallowRepeatClickAfterClose } from "./swallow-click";
import { useCloseOnBack } from "./sheet-history";
import { SHEET_ENTER_SAVE_ATTRIBUTE, useTypedInput } from "./sheet-fields";

export type DialogAction = {
  label: string;
  onAction: () => void;
  /** Shows a spinner and sets `aria-busy`; clicks are ignored while it runs. */
  loading?: boolean;
  /** Why the action is unavailable. Keeps the tab stop and shows the reason. */
  disabledReason?: string;
  /** Focus starts here when the dialog opens (a confirm starts on its safe choice). */
  autoFocus?: boolean;
  /** A stable test id for the button, for scripts and tests that press it. */
  testId?: string;
  /**
   * Item 150 (Josh, 18 Dec 2026): Enter in a one-line box of the pop-up presses this action while it
   * is allowed. For the primary Save of a plain form only: never seclusion or restraint times, legal
   * form times, sign-offs or identity checks (D-308, D-93).
   */
  enterSaves?: boolean;
};

export type DialogProps = {
  open: boolean;
  /** Escape, the close button and a press on the scrim all call this. */
  onClose: () => void;
  /** Names the dialog (`aria-labelledby`). Short and specific: "Release bed 4?". */
  title: string;
  /** One or two lines under the title, read as the dialog's description. */
  description?: ReactNode;
  children?: ReactNode;
  /** The one primary action. `danger` is for a step that cannot be undone. */
  primary?: DialogAction & { tone?: "default" | "danger" };
  /** Secondary actions (Cancel, Keep editing). Ghost buttons before the primary. */
  secondary?: DialogAction[];
  /** Shows the close button in the header. On by default. */
  closable?: boolean;
  /** Accessible name of the close button. */
  closeLabel?: string;
  /** A press that starts on the scrim closes the dialog. On by default. */
  closeOnScrim?: boolean;
  /** Where focus starts. Defaults to a `data-sheet-autofocus` child, then the close button. */
  initialFocusRef?: RefObject<HTMLElement | null>;
  /** Where focus returns on close. Defaults to whatever had focus when the dialog opened. */
  returnFocusRef?: RefObject<HTMLElement | null>;
  size?: "sm" | "md" | "lg";
  /** "alertdialog" for a question that needs an answer before going on (a confirm). */
  role?: "dialog" | "alertdialog";
  /**
   * Item 164 (Josh, 18 Dec 2026): the phone or browser Back closes the dialog, as it closes a sheet
   * (D-425). On by default for a dialog with a close cross. A confirmation that needs a choice (no
   * cross, D-95(3)) is left as it was: Back never quietly picks one of its answers.
   */
  closeOnBack?: boolean;
  className?: string;
  "data-testid"?: string;
};

/**
 * v9 modal dialog: sheet glass over the strong scrim, for a step that blocks the page (a confirm for
 * something that cannot be undone, or a short form). Header with the title and close, a body, and a
 * footer with secondary actions as ghost buttons and at most one primary. It joins the shared sheet
 * stack, so the page behind is inert, Tab stays inside, Escape closes only the top layer, and focus
 * returns to whatever opened it.
 */
export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  primary,
  secondary,
  closable = true,
  closeLabel = "Close",
  closeOnScrim = true,
  initialFocusRef,
  returnFocusRef,
  size = "md",
  role = "dialog",
  closeOnBack = closable,
  className,
  ...data
}: DialogProps) {
  const titleId = useId();
  const descId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  // The scrim closes the dialog only when the press starts on it, so a drag that begins inside the
  // panel and ends on the scrim does not dismiss.
  const scrimPressRef = useRef(false);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  // Item 164: Back closes the dialog first (D-425). Its own X, Escape and scrim close through
  // `closeByUser`, which also steps Back over the dialog's history entry, as a sheet's do.
  const closeByUser = useCloseOnBack(open && closeOnBack, onClose);
  const close = closeOnBack ? closeByUser : () => onCloseRef.current();
  const hasTypedInput = useTypedInput(panelRef, open);

  // Stack, inert background, opening focus, Tab wrap, top-layer Escape and focus return.
  const { rootRef: setScrimRef } = useModalFocus({
    open,
    onClose: closeOnBack ? closeByUser : onClose,
    panelRef,
    initialFocusRef,
    fallbackFocusRef: closeRef,
    returnFocusRef,
  });
  // A body that scrolls with nothing to focus inside takes a named tab stop, so arrow keys scroll it.
  useScrollBodyFocus(bodyRef, title, open);

  useSwallowRepeatClickAfterClose(open);

  if (!open) return null;

  return (
    <OverlayPortal layer="modal" name={title}>
      {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- a backdrop click closes it for the pointer, and Escape closes it from the keyboard */}
      <div
        ref={setScrimRef}
        className={styles.scrim}
        onPointerDown={(event) => {
          scrimPressRef.current = event.target === event.currentTarget;
        }}
        onClick={(event) => {
          const startedOnScrim = scrimPressRef.current;
          scrimPressRef.current = false;
          // Josh, 18 Dec 2026, item 166 (an exception to D-95(3)): a click outside does not close a
          // dialog that holds typed input. Escape, Cancel, Close and Back still close it.
          if (closeOnScrim && startedOnScrim && event.target === event.currentTarget && !hasTypedInput()) close();
        }}
      >
        <div
          ref={panelRef}
          role={role}
          aria-modal="true"
          aria-labelledby={titleId}
          aria-describedby={description ? descId : undefined}
          tabIndex={-1}
          className={cx(styles.panel, styles[size], className)}
          {...data}
        >
          <div className={styles.header}>
            <h2 id={titleId} className={styles.title}>
              {title}
            </h2>
            {closable ? (
              <Button
                ref={closeRef}
                variant="ghost"
                size="sm"
                iconOnly
                icon={X}
                aria-label={closeLabel}
                className={styles.close}
                onClick={close}
              />
            ) : null}
          </div>
          {present(description) || present(children) ? (
            <div ref={bodyRef} className={styles.body}>
              {present(description) ? (
                <p id={descId} className={styles.description}>
                  {description}
                </p>
              ) : null}
              {/* Item 144: a lazy part of the dialog waits here instead of suspending (and hiding) the page. */}
              <Suspense fallback={null}>{children}</Suspense>
            </div>
          ) : null}
          {primary || secondary?.length ? (
            <div className={styles.footer}>
              {secondary?.map((action) => (
                <Button
                  key={action.label}
                  variant="ghost"
                  loading={action.loading}
                  disabledReason={action.disabledReason}
                  onClick={action.onAction}
                  data-sheet-autofocus={action.autoFocus ? "" : undefined}
                  data-testid={action.testId}
                >
                  {action.label}
                </Button>
              ))}
              {primary ? (
                <Button
                  variant={primary.tone === "danger" ? "danger" : "pri"}
                  loading={primary.loading}
                  disabledReason={primary.disabledReason}
                  onClick={primary.onAction}
                  data-testid={primary.testId}
                  {...(primary.enterSaves ? { [SHEET_ENTER_SAVE_ATTRIBUTE]: "" } : {})}
                >
                  {primary.label}
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </OverlayPortal>
  );
}
