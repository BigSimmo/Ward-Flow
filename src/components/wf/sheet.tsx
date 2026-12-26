"use client";

import {
  Suspense,
  useEffect,
  useCallback,
  useId,
  useRef,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type RefObject,
  type UIEventHandler,
} from "react";
import { ArrowLeft, X } from "lucide-react";
import { Button } from "./button";
import { OverlayPortal } from "./overlay-root";
import { cn } from "@/components/ui-primitives";
import styles from "./sheet.module.css";
import { handleModalKeyDown, openingFocusTarget, redrawnOpener } from "./use-modal-focus";
import { rememberOpener } from "./focus-opener";
import { fieldFocusResolver, useTypedInput } from "./sheet-fields";
import { swallowClickAfterPress, useSwallowRepeatClickAfterClose } from "./swallow-click";
import { useCloseOnBack } from "./sheet-history";
/** Re-exported for the shell's own popovers: they reach it through this approved, already-loaded leaf (ward-flow-seam). */
export { swallowClickAfterPress };
import {
  canRestoreFocusTo,
  overlayOpener,
  popSheet,
  pushSheet,
  SHEET_AUTOFOCUS_SELECTOR,
  startSheetOpenFocus,
  updateSheetRoot,
  type SheetFocusController,
} from "./sheet-focus";

type SheetMobileSize = "content" | "viewport";
type SheetMobileHeaderSafeArea = "none" | "padding" | "offset";

type SheetAccessibleName =
  | { title: string; labelledBy?: string; ariaLabel?: string }
  | { title?: undefined; labelledBy: string; ariaLabel?: string }
  | { title?: undefined; labelledBy?: undefined; ariaLabel: string };

type SheetBaseProps = {
  open: boolean;
  onClose: () => void;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  closeLabel?: string;
  initialFocusRef?: RefObject<HTMLElement | null>;
  /** Read at close time (not capture-on-open). Mutating `.current` while open retargets restore. */
  returnFocusRef?: RefObject<HTMLElement | null>;
  /**
   * Optional late resolver consulted before `returnFocusRef` / prior active element.
   * Must be referentially stable (e.g. `useCallback`); an inline arrow re-runs the
   * open-effect and fights the sheet for focus on every parent render.
   */
  resolveReturnFocusTarget?: () => HTMLElement | null;
  headerLeading?: ReactNode;
  titleAccessory?: ReactNode;
  descriptionContent?: ReactNode;
  headerActions?: ReactNode;
  headerBottom?: ReactNode;
  headerHidden?: boolean;
  headerRef?: RefObject<HTMLDivElement | null>;
  headerClassName?: string;
  titleClassName?: string;
  closeButtonClassName?: string;
  contentClassName?: string;
  contentStyle?: CSSProperties;
  bodyClassName?: string;
  bodyRef?: RefObject<HTMLDivElement | null>;
  /**
   * Makes the scrollable body reachable by keyboard when its content may not
   * always include a focusable descendant (WCAG 2.1.1 / axe
   * scrollable-region-focusable). Omit for bodies that always contain
   * interactive content.
   */
  bodyTabIndex?: number;
  /** Names the scrollable body as a region, for a body given `bodyTabIndex` (its tab stop needs a name). */
  bodyLabel?: string;
  onBodyScroll?: UIEventHandler<HTMLDivElement>;
  footerClassName?: string;
  /**
   * Stamps `data-footer-variant` on the footer wrapper. Only meaningful when the
   * footer opts into the shared phone dock chrome (`.answer-footer-search-dock`),
   * where `globals.css` reads it to pick the scrim height: `compact` is for a dock
   * carrying a single control row rather than a composer plus an action row.
   */
  footerVariant?: "default" | "compact";
  /** Side placement is opt-in so existing dialogs keep their centred layout. */
  placement?: "default" | "left" | "right" | "responsive-right";
  mobilePlacement?: "bottom" | "top" | "fullscreen";
  /**
   * Item 182 (mock-up): at phone width (under 40rem) a sheet that would reach near full height opens
   * as a full-screen page: no grip, no blurred sliver of the page above, a Back bar before the
   * content (when the sheet has no title header of its own). From 40rem up it is unchanged.
   */
  mobilePage?: boolean;
  /** The title shown beside Back in the page bar (a short label such as "Placement"). */
  mobilePageTitle?: ReactNode;
  mobileSize?: SheetMobileSize;
  /** Uses the phone bottom-sheet layout through the 48rem phone breakpoint. */
  mobileBreakpoint?: "default" | "phone";
  /**
   * Keeps the Sheet-owned header controls below the phone top safe area.
   * Fullscreen sheets default to `padding`; near-full bottom sheets must opt in
   * because short bottom sheets should not inherit a notch-sized empty band.
   * Use `offset` only for an absolutely positioned header.
   */
  mobileHeaderSafeArea?: SheetMobileHeaderSafeArea;
  portal?: boolean;
  desktopBackdropClassName?: string;
  testId?: string;
  /** Stable dialog id so an opener can advertise `aria-controls`. */
  id?: string;
};

export type SheetProps = SheetBaseProps & SheetAccessibleName;

/** The close button, unless it sits in a hidden header (`inert` or `aria-hidden`), where it cannot hold focus. */
function usableCloseButton(button: HTMLButtonElement | null): HTMLButtonElement | null {
  if (!button || button.closest('[inert], [aria-hidden="true"]')) return null;
  return button;
}

/**
 * DA-022: the panel's marked first control, only when it is drawn. A drawer's own Close is hidden on
 * a phone, and focusing a hidden button left focus on the page behind.
 */
function shownAutofocus(panel: HTMLElement | null): HTMLElement | null {
  const marked = Array.from(panel?.querySelectorAll<HTMLElement>(SHEET_AUTOFOCUS_SELECTOR) ?? []);
  // With no layout at all (tests, a panel not yet drawn) there is nothing to judge by.
  if (!panel || panel.getClientRects().length === 0) return marked[0] ?? null;
  return marked.find((element) => element.getClientRects().length > 0) ?? null;
}

/**
 * Responsive overlay: a bottom sheet on mobile (rises from the bottom, safe-area
 * aware, drag-grip) and a centred dialog from `sm:` up. CSS-only animation.
 * v6 material: thick glass over a scrim (`sheet.module.css`), hairline edges, e3 depth.
 * Portals into `OverlayRoot` (`layer="modal"`) by default so stacking and
 * inerting stay consistent across product overlays; pass `portal={false}` to
 * keep the sheet in-tree when an ancestor-scoped style must still apply.
 * Focus is trapped while open and returned on close; Escape and backdrop click
 * both dismiss. Return focus is resolved late from `resolveReturnFocusTarget`
 * (stable callback), then `returnFocusRef.current`, then the previously focused
 * element — so callers can retarget restore while the sheet is still open.
 */
export function Sheet({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  closeLabel = "Close",
  labelledBy,
  ariaLabel,
  initialFocusRef,
  returnFocusRef,
  resolveReturnFocusTarget,
  headerLeading,
  titleAccessory,
  descriptionContent,
  headerActions,
  headerBottom,
  headerHidden = false,
  headerRef,
  headerClassName,
  titleClassName,
  closeButtonClassName,
  contentClassName,
  contentStyle,
  bodyClassName,
  bodyRef,
  bodyTabIndex,
  bodyLabel,
  onBodyScroll,
  footerClassName,
  footerVariant,
  placement = "default",
  mobilePlacement = "bottom",
  mobilePage = false,
  mobilePageTitle,
  mobileSize = "content",
  mobileBreakpoint = "default",
  mobileHeaderSafeArea,
  portal = true,
  desktopBackdropClassName,
  testId,
  id,
}: SheetProps) {
  const backdropRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  const dragRef = useRef<{ startY: number; dragging: boolean }>({ startY: 0, dragging: false });
  // Backdrop dismiss must require the gesture to *start* on the dimmed area.
  // Otherwise a press that begins on the panel and ends on the backdrop would
  // synthesize a click on the common ancestor and accidentally close the sheet.
  const backdropPointerDownRef = useRef(false);
  // Pending focus-restore timers from the previous close. Cleared on the next
  // open and on unmount so a torn-down jsdom environment cannot throw from a
  // stale 50ms retry under Vitest coverage workers, and so a fast
  // close-then-reopen cannot restore focus to the opener mid-open.
  const restoreTimersRef = useRef<{ frame: number | null; timeout: number | null }>({
    frame: null,
    timeout: null,
  });
  const openFocusRef = useRef<SheetFocusController | null>(null);
  const unmountingRef = useRef(false);
  const titleId = useId();
  const descId = useId();
  const sheetId = useId();
  const setBackdropRef = useCallback(
    (node: HTMLDivElement | null) => {
      backdropRef.current = node;
      updateSheetRoot(sheetId, node);
    },
    [sheetId],
  );
  const resolveReturnFocusRefTarget = useCallback(() => returnFocusRef?.current ?? null, [returnFocusRef]);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);
  // NAV-1: the phone or browser Back closes the sheet first. The sheet's own controls close through
  // `closeByUser`, which also steps Back over the sheet's history entry.
  const closeByUser = useCloseOnBack(open, onClose);
  const hasTypedInput = useTypedInput(panelRef, open);

  useEffect(() => {
    unmountingRef.current = false;
    const restoreTimers = restoreTimersRef.current;
    return () => {
      unmountingRef.current = true;
      if (restoreTimers.frame != null) {
        window.cancelAnimationFrame(restoreTimers.frame);
        restoreTimers.frame = null;
      }
      if (restoreTimers.timeout != null) {
        window.clearTimeout(restoreTimers.timeout);
        restoreTimers.timeout = null;
      }
      openFocusRef.current?.cancel();
      openFocusRef.current = null;
    };
  }, []);

  // Swipe-to-dismiss for the mobile bottom sheet: dragging the grip down past a
  // threshold closes the sheet; a shorter drag snaps back. Grip-initiated only,
  // so it never competes with scrolling the sheet body. Keyboard/backdrop/close
  // dismissal is unaffected.
  function handleGripPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    const panel = panelRef.current;
    if (!panel) return;
    dragRef.current = { startY: event.clientY, dragging: true };
    panel.style.transition = "none";
    // Release the entry animation's `both` fill so the inline drag transform is
    // not overridden by the finished keyframes (CSS animations beat inline style).
    panel.style.animation = "none";
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handleGripPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (!dragRef.current.dragging) return;
    const delta = Math.max(0, event.clientY - dragRef.current.startY);
    if (panelRef.current) panelRef.current.style.transform = `translateY(${delta}px)`;
  }

  function handleGripPointerUp(event: ReactPointerEvent<HTMLDivElement>) {
    if (!dragRef.current.dragging) return;
    const delta = Math.max(0, event.clientY - dragRef.current.startY);
    resetGripDrag();
    if (delta > 96) closeByUser();
  }

  function resetGripDrag() {
    dragRef.current = { startY: 0, dragging: false };
    const panel = panelRef.current;
    if (panel) {
      // Restore the class-based transition so a non-dismiss snaps back smoothly.
      panel.style.transition = "";
      panel.style.transform = "";
    }
  }

  useEffect(() => {
    if (!open) return;

    const previousActiveElement = overlayOpener();
    // Item 168: the opener's redrawn copy is found again by its test id, whichever way the sheet closes.
    const openerIdentity = rememberOpener(previousActiveElement);
    // Item 149: on a desktop a form sheet opens in its first empty box, before the close button.
    const emptyField = fieldFocusResolver(() => panelRef.current);
    const restoreTimers = restoreTimersRef.current;
    // A close-then-reopen inside one frame leaves this instance's own restore
    // scheduled; left pending it pulls focus back to the opener mid-open.
    if (restoreTimers.frame != null) {
      window.cancelAnimationFrame(restoreTimers.frame);
      restoreTimers.frame = null;
    }
    if (restoreTimers.timeout != null) {
      window.clearTimeout(restoreTimers.timeout);
      restoreTimers.timeout = null;
    }
    openFocusRef.current?.cancel();

    pushSheet(sheetId, backdropRef.current);
    openFocusRef.current = startSheetOpenFocus({
      sheetId,
      getPanel: () => panelRef.current,
      // The close button is only a fallback: the controller upgrades to a
      // deferred `data-sheet-autofocus` child (lazy DocumentDrawer Find field /
      // UtilityDrawer) as soon as it mounts. A sheet with its header hidden has no usable close
      // button (it is absent, or inert inside the hidden header), so the dialog itself is the last
      // resort: focus always enters the sheet (v9 section 8).
      resolveTarget: () =>
        openingFocusTarget(
          panelRef.current,
          initialFocusRef?.current ??
            shownAutofocus(panelRef.current) ??
            emptyField() ??
            usableCloseButton(closeRef.current),
        ) ?? panelRef.current,
    });

    // Spec item 5 (13 Nov 2026): the same Escape and Tab contract as every other kit overlay. Only
    // the top-most layer reacts, so a stacked overlay (lightbox over the Evidence sheet) does not
    // also close on one Escape or fight over the Tab trap.
    function onKeyDown(event: KeyboardEvent) {
      handleModalKeyDown(event, {
        modalId: sheetId,
        panel: panelRef.current,
        onClose: () => closeByUser(),
        emptyTabPasses: true,
      });
    }

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      openFocusRef.current?.cancel();
      openFocusRef.current = null;
      popSheet(sheetId);
      // D3 (design audit, 5 Nov 2026; Q299): the opener, then the caller's target, then what had
      // focus before. A connected target can still refuse focus (a bar button hidden on a phone, an
      // item in a menu that has closed), so each is tried in turn, and when none takes it focus goes
      // to the shell's own fallback (the phone Menu button), as Tools already did, never the body.
      const restoreCandidates = () =>
        [
          resolveReturnFocusTarget?.() ?? null,
          resolveReturnFocusRefTarget(),
          previousActiveElement,
          redrawnOpener(openerIdentity),
        ].filter((target): target is HTMLElement => Boolean(target?.isConnected));
      const resolveConnectedRestoreTarget = () => restoreCandidates()[0] ?? null;
      // The first try leaves the shell's fallback out: a target can refuse focus for a frame while
      // the page restyles after the panel goes (the phone dock stays hidden by its open-sheet rule
      // until then), and the fallback would otherwise win for good. The retry below includes it.
      const restoreFocus = (allowFallback = true) => {
        const active = document.activeElement;
        const lost = active == null || active === document.body || !active.isConnected;
        // The shell's fallback only ever picks up focus that has fallen to the page.
        const fallbacks =
          lost && allowFallback ? Array.from(document.querySelectorAll<HTMLElement>("[data-wf-focus-fallback]")) : [];
        for (const target of [...restoreCandidates(), ...fallbacks]) {
          if (!canRestoreFocusTo(target)) continue;
          target.focus({ preventScroll: true });
          if (document.activeElement === target) return true;
        }
        return false;
      };
      if (restoreTimers.frame != null) {
        window.cancelAnimationFrame(restoreTimers.frame);
        restoreTimers.frame = null;
      }
      if (restoreTimers.timeout != null) {
        window.clearTimeout(restoreTimers.timeout);
        restoreTimers.timeout = null;
      }
      if (unmountingRef.current) {
        // Removed while open (a drawer that renders only while it has a record): restore focus
        // now rather than through timers, which must not outlive the component. The panel is
        // already gone here, so focus has fallen to the body unless something else took it.
        if (
          typeof document !== "undefined" &&
          (document.activeElement === document.body || document.activeElement == null)
        ) {
          restoreFocus();
        }
        return;
      }
      // Focus restore is best-effort. Under Vitest coverage workers the jsdom
      // `document` can be torn down before this rAF/setTimeout pair fires; bare
      // `document` access then becomes an unhandled ReferenceError that fails
      // the whole suite even when every test assertion passed.
      restoreTimers.frame = window.requestAnimationFrame(() => {
        restoreTimers.frame = null;
        if (typeof document === "undefined") return;
        const restoreTarget = resolveConnectedRestoreTarget();
        // A sheet opened while this one was closing (switching between two
        // sheets in one tick) now owns focus. Instances cannot cancel each
        // other's timers, so the stack is the only place this is knowable —
        // without it the new sheet has to fight the restore back. Handing
        // focus back down to a sheet this one was stacked on still restores.
        if (restoreTarget && !canRestoreFocusTo(restoreTarget)) return;
        restoreFocus(false);
        restoreTimers.timeout = window.setTimeout(() => {
          restoreTimers.timeout = null;
          if (typeof document === "undefined") return;
          // Only retry when focus fell through to the document body. If another
          // surface (e.g. a Guide dialog opened from a phone menu sheet) already
          // took focus, do not steal it back.
          if (document.activeElement !== document.body && document.activeElement != null) return;
          restoreFocus();
        }, 50);
      });
    };
  }, [open, initialFocusRef, resolveReturnFocusRefTarget, resolveReturnFocusTarget, sheetId, closeByUser]);

  useSwallowRepeatClickAfterClose(open);

  if (!open) return null;

  // Empty-string titles still satisfy the type-level union (`title: string`) but
  // leave the dialog unnamed at runtime. Never drop the overlay in production —
  // keep a generic accessible name so the user can still dismiss and finish.
  const hasAccessibleName = Boolean(title || labelledBy || ariaLabel);
  if (!hasAccessibleName && process.env.NODE_ENV !== "production") {
    throw new Error("Sheet requires an accessible name through title, labelledBy, or ariaLabel.");
  }
  const resolvedAriaLabel = ariaLabel || (!title && !labelledBy ? "Dialog" : undefined);
  const resolvedLabelledBy = labelledBy ?? (title ? titleId : undefined);
  const sideSheet = placement === "left" || placement === "right";
  const responsiveSideSheet = placement === "responsive-right";
  const defaultSheetIsFullscreen = !sideSheet && mobilePlacement === "fullscreen";
  const defaultSheetIsTopAligned = !sideSheet && mobilePlacement === "top";
  const defaultSheetUsesViewportSize = !sideSheet && mobileSize === "viewport";
  const resolvedMobileHeaderSafeArea = mobileHeaderSafeArea ?? (defaultSheetIsFullscreen ? "padding" : "none");
  const contentClassTokens = contentClassName?.split(/\s+/) ?? [];
  const hasMobileMaxHeight = contentClassTokens.some((token) => /^!?max-h-/.test(token));
  const hasSmallScreenMaxHeight = contentClassTokens.some((token) => /^sm:!?max-h-/.test(token));

  const sheet = (
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- a backdrop click closes it for the pointer, and Escape closes it from the keyboard
    <div
      ref={setBackdropRef}
      data-wf-layer-surface=""
      className={cn(
        // The modal rung is kept on the backdrop itself so the non-portal
        // branch still stacks above sibling chrome.
        "pointer-events-auto fixed inset-0 z-[var(--wf-z-modal)] flex motion-reduce:animate-none motion-reduce:transition-none",
        styles.backdrop,
        desktopBackdropClassName,
        !sideSheet && !responsiveSideSheet && "motion-safe:animate-overlay-in",
        placement === "left"
          ? "items-stretch justify-start"
          : placement === "right"
            ? "items-stretch justify-end"
            : placement === "responsive-right"
              ? "items-end justify-center sm:items-stretch sm:justify-end sm:p-0"
              : defaultSheetIsFullscreen
                ? "items-stretch justify-center p-0 lg:items-center lg:p-6"
                : defaultSheetIsTopAligned
                  ? "items-start justify-center px-3 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:items-center sm:p-6"
                  : "items-end justify-center sm:items-center sm:p-6",
        mobileBreakpoint === "phone" && styles.phoneBreakpointBackdrop,
      )}
      // Dismiss on click (not pointerdown) so the sheet stays mounted through
      // pointerup and the same gesture cannot click-through into content below.
      // Only honor the click when the pointerdown also began on the backdrop.
      onPointerDown={(event) => {
        backdropPointerDownRef.current = event.target === event.currentTarget;
      }}
      onClick={(event) => {
        if (event.target !== event.currentTarget || !backdropPointerDownRef.current) return;
        backdropPointerDownRef.current = false;
        // A stray click does not lose what you typed (Josh, 18 Dec 2026, item 166): an exception to
        // D-95(3). While the sheet holds typed input a click outside leaves it open; Escape, Cancel,
        // Close and Back still close it.
        if (hasTypedInput()) return;
        closeByUser();
      }}
    >
      <div
        ref={panelRef}
        id={id}
        data-testid={testId}
        data-mobile-header-safe-area={resolvedMobileHeaderSafeArea}
        data-sheet-placement={placement}
        data-mobile-page={mobilePage ? "true" : undefined}
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        aria-labelledby={resolvedLabelledBy}
        aria-label={resolvedAriaLabel}
        aria-describedby={description || descriptionContent ? descId : undefined}
        onPointerDown={(event) => {
          backdropPointerDownRef.current = false;
          event.stopPropagation();
        }}
        style={contentStyle}
        className={cn(
          "flex min-w-0 w-full flex-col overflow-hidden border pb-safe",
          styles.panel,
          "transition duration-[var(--duration-moderate)] motion-reduce:transition-none sm:duration-[var(--duration-quick)]",
          placement === "left"
            ? "h-full max-h-full max-w-[min(var(--wf-sheet-sm),calc(100vw-1rem))] rounded-r-2xl border-y-0 border-l-0 pt-safe sm:max-h-dvh sm:max-w-[var(--wf-sheet-sm)] sm:rounded-l-none sm:rounded-r-2xl sm:pb-0"
            : placement === "right"
              ? "h-full max-h-full max-w-[min(var(--wf-sheet-md),calc(100vw-1rem))] rounded-l-2xl border-y-0 border-r-0 pt-safe sm:max-h-dvh sm:max-w-[var(--wf-sheet-md)] sm:rounded-l-2xl sm:rounded-r-none sm:pb-0"
              : placement === "responsive-right"
                ? "max-h-[calc(100dvh-2rem)] rounded-t-2xl motion-safe:animate-sheet-up sm:h-full sm:max-h-full sm:max-w-[var(--wf-sheet-md)] sm:rounded-l-2xl sm:rounded-r-none sm:border-y-0 sm:border-r-0 sm:pb-0 sm:motion-safe:animate-dialog-rise"
                : cn(
                    defaultSheetIsFullscreen
                      ? // Fullscreen panels size from the inset-0 backdrop (h-full), not
                        // 100dvh: iOS Safari resolves dvh stale across toolbar
                        // collapse, which strands a dead band under the sheet.
                        "h-full max-h-full rounded-none border-0 motion-safe:animate-pop-in sm:max-w-none sm:rounded-none lg:h-auto lg:max-h-[calc(100dvh-3rem)] lg:rounded-2xl lg:border lg:pb-0 lg:motion-safe:animate-dialog-rise"
                      : cn(
                          "sm:max-w-[var(--wf-sheet-md)] sm:rounded-2xl sm:pb-0 sm:motion-safe:animate-dialog-rise",
                          defaultSheetIsTopAligned
                            ? cn(
                                "max-h-[calc(100dvh-1.5rem)] rounded-2xl motion-safe:animate-pop-in",
                                defaultSheetUsesViewportSize && "min-h-[calc(100dvh-2rem)] sm:min-h-0",
                              )
                            : cn(
                                "rounded-t-2xl motion-safe:animate-sheet-up",
                                defaultSheetUsesViewportSize
                                  ? "min-h-[calc(100dvh-2rem)] max-h-[calc(100dvh-1rem)] sm:min-h-0"
                                  : cn(
                                      !hasMobileMaxHeight && "max-h-[calc(100dvh-2rem)]",
                                      !hasSmallScreenMaxHeight && "sm:max-h-[88dvh]",
                                    ),
                              ),
                        ),
                  ),
          "motion-reduce:animate-none",
          mobileBreakpoint === "phone" && styles.phoneBreakpointPanel,
          contentClassName,
        )}
      >
        <div
          className={cn(
            "mx-auto flex w-full shrink-0 cursor-grab touch-none justify-center pb-1 pt-2 active:cursor-grabbing sm:hidden",
            sideSheet && "hidden",
            defaultSheetIsFullscreen && "hidden",
            defaultSheetIsTopAligned && "hidden",
            mobilePage && "hidden",
          )}
          aria-hidden
          onPointerDown={handleGripPointerDown}
          onPointerMove={handleGripPointerMove}
          onPointerUp={handleGripPointerUp}
          onPointerCancel={resetGripDrag}
        >
          <span className={cn("h-1 w-9 rounded-full", styles.grip)} />
        </div>
        {mobilePage && !title ? (
          <div className={styles.pageBar} data-sheet-page-bar="">
            <Button
              variant="ghost"
              iconOnly
              icon={ArrowLeft}
              aria-label="Back"
              className={styles.pageBack}
              onClick={closeByUser}
              data-testid="wf-sheet-page-back"
            />
            {mobilePageTitle ? (
              <span className={styles.pageTitle} aria-hidden="true">
                {mobilePageTitle}
              </span>
            ) : (
              <span className={styles.pageTitle} />
            )}
            {/* The bar's X is for the eye and the thumb. Keyboard and screen reader users close with Back
                (or the sheet's own Close), so this one is kept out of the tab order and the tree. */}
            <button
              type="button"
              className={styles.pageClose}
              onClick={closeByUser}
              aria-hidden="true"
              tabIndex={-1}
              data-testid="wf-sheet-page-close"
            >
              <X aria-hidden="true" className="h-4 w-4" />
            </button>
          </div>
        ) : null}
        {title ? (
          <div
            ref={headerRef}
            data-sheet-header="true"
            aria-hidden={headerHidden}
            inert={headerHidden || undefined}
            className={cn(
              "flex items-center justify-between gap-x-3 border-b p-4 sm:p-5",
              styles.header,
              Boolean(headerBottom) && "flex-wrap",
              headerClassName,
              !headerHidden &&
                resolvedMobileHeaderSafeArea === "padding" &&
                "pt-[max(1rem,var(--safe-area-top))] sm:pt-5",
              !headerHidden &&
                resolvedMobileHeaderSafeArea === "offset" &&
                "top-[max(0.75rem,var(--safe-area-top))] sm:top-4",
            )}
          >
            <div className="flex min-w-0 flex-1 items-center gap-3">
              {headerLeading ? <div className="shrink-0">{headerLeading}</div> : null}
              <div className="min-w-0">
                <div className="flex min-w-0 items-center gap-2">
                  <h2 id={titleId} className={cn("break-words", styles.title, titleClassName)}>
                    {title}
                  </h2>
                  {titleAccessory}
                </div>
                {descriptionContent ? (
                  <div id={descId} className="mt-1">
                    {descriptionContent}
                  </div>
                ) : description ? (
                  <p id={descId} className={cn("mt-1", styles.description)}>
                    {description}
                  </p>
                ) : null}
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {headerActions}
              <button
                ref={closeRef}
                type="button"
                onClick={closeByUser}
                aria-label={closeLabel}
                className={closeButtonClassName ?? styles.close}
              >
                <X aria-hidden="true" className="h-4 w-4" />
              </button>
            </div>
            {headerBottom ? (
              <div className="order-last -mx-4 mt-3 w-[calc(100%+2rem)] basis-full sm:-mx-5 sm:w-[calc(100%+2.5rem)]">
                {headerBottom}
              </div>
            ) : null}
          </div>
        ) : null}
        <div
          ref={bodyRef}
          data-sheet-body="true"
          onScroll={onBodyScroll}
          tabIndex={bodyTabIndex}
          role={bodyLabel ? "region" : undefined}
          aria-label={bodyLabel}
          // overscroll-contain: without it a gesture that reaches the end of this
          // body continues into the page behind the sheet. `.polished-scroll` is
          // scrollbar styling only and never carried this.
          className={cn(
            "min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain p-4 polished-scroll sm:p-5",
            bodyClassName,
          )}
        >
          {/* Item 144: a lazy part inside the sheet waits here. Without this boundary it suspended the
              whole page, which hid it and lost the page's scroll place. */}
          <Suspense fallback={null}>{children}</Suspense>
        </div>
        {footer ? (
          <div
            data-footer-variant={footerVariant}
            data-sheet-footer="true"
            className={cn("shrink-0 border-t p-3 sm:p-4", styles.footer, footerClassName)}
          >
            <Suspense fallback={null}>{footer}</Suspense>
          </div>
        ) : null}
      </div>
    </div>
  );

  if (portal) {
    return (
      <OverlayPortal layer="modal" name={title ?? resolvedAriaLabel ?? labelledBy ?? "sheet"}>
        {sheet}
      </OverlayPortal>
    );
  }

  return sheet;
}

/**
 * v6 drawer: the shared `Sheet` (thick glass over a scrim, focus trap, Escape closes the top-most
 * sheet first) docked to the right on desktop and rising from the bottom on a phone. Same API as
 * `Sheet`; only the placement default differs.
 *
 * @deprecated For a page's detail panel use `PanelDrawer` (./drawer.tsx): fixed head, one scroll
 * body, pinned light foot. Its six callers (activity panel, Community hero, ward referral detail and
 * awaiting referral, the bar's lazy panels, Capacity) move by 31 December 2026, then this export is
 * removed (L38, Josh 3 Nov 2026).
 */
export function Drawer({ placement = "responsive-right", ...props }: SheetProps) {
  return <Sheet placement={placement} {...(props as SheetProps)} />;
}
