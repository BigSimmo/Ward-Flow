"use client";

import { useEffect, useRef } from "react";
import { TriangleAlert, RefreshCw, ClipboardCopy, Check } from "lucide-react";

import { cx } from "@/components/wf/cx";
import { useCopyDiagnostics } from "@/lib/use-copy-diagnostics";

/**
 * The shared main button (`primaryControl`) at this card's size, written out: this card ships with every
 * page, and merging the two at run time would bring the class merger with it.
 * `tests/wf-sheet-classes-agree.dom.test.tsx` keeps it the same as the recipe.
 */
export const RETRY_BUTTON_CLASSES =
  "min-h-tap rounded-lg transition active:translate-y-px focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--focus)] forced-colors:border disabled:cursor-not-allowed disabled:border-[color:var(--border)] disabled:bg-[color:var(--surface-subtle)]! disabled:text-[color:var(--disabled)]! disabled:shadow-none! disabled:active:translate-y-0 aria-disabled:cursor-not-allowed aria-disabled:border-[color:var(--border)] aria-disabled:bg-[color:var(--surface-subtle)]! aria-disabled:text-[color:var(--disabled)]! aria-disabled:shadow-none! aria-disabled:active:translate-y-0 bg-[color:var(--command)] text-[color:var(--command-contrast)] shadow-[var(--e1)] hover:bg-[color:var(--command-hover)] hover:shadow-[var(--shadow-hover)] flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium";

export type RouteErrorBoundaryProps = {
  /** The error thrown by the segment, forwarded by Next.js. */
  error: Error & { digest?: string };
  /** Re-fetches and re-renders the segment, forwarded by Next.js (H-0349: `retry`, not `reset`). */
  retry: () => void;
  /** Heading shown above the recovery actions. */
  title?: string;
  /** Explanatory copy under the heading. */
  description?: string;
  /** Prefix used when logging the error to the console. */
  logLabel?: string;
  /** Whether to offer a full page reload in addition to `retry()`. */
  showReload?: boolean;
  /** Minimum-height utility so route segments and the app shell can size differently. */
  minHeightClass?: string;
};

/**
 * Shared recovery panel for App Router `error.tsx` boundaries. Centralising the
 * markup keeps every segment boundary visually and behaviourally consistent and
 * removes the copy-paste friction that previously left new routes without a
 * boundary at all. Individual `error.tsx` files stay as the thin default exports
 * Next.js requires and delegate here.
 */
export function RouteErrorBoundary({
  error,
  retry,
  title = "Something went wrong",
  description = "An unexpected error occurred. You can try to reset the current view or refresh the browser.",
  logLabel = "Unhandled runtime error captured by boundary:",
  showReload = false,
  minHeightClass = "min-h-[50vh]",
}: RouteErrorBoundaryProps) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const { copied, copyFailed, copyDiagnostics } = useCopyDiagnostics(error);

  useEffect(() => {
    // TE-12 (front-end audit, 5 Nov 2026): production logs the type and digest only, never the
    // message, which can carry record content. Development logs the whole object with its stack.
    console.error(logLabel, process.env.NODE_ENV === "production" ? { name: error.name, digest: error.digest } : error);
    // R8 (30 Nov 2026 audit): the same name-free count the uncaught-error listener sends.
    void import("@/lib/browser-error-report").then((report) => report.reportCaughtError(error)).catch(() => {});
    headingRef.current?.focus({ preventScroll: true });
  }, [error, logLabel]);

  return (
    <div
      className={cx(
        "flex flex-col items-center justify-center bg-[color:var(--surface-lux)] px-4 font-sans text-[color:var(--text)] select-none",
        minHeightClass,
      )}
    >
      <div className="w-full max-w-md rounded-2xl border border-[color:var(--border)] bg-[color:var(--surface-raised)] p-6 text-center shadow-[var(--shadow-elevated)]">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[color:var(--danger-soft)] text-[color:var(--danger)]">
          <TriangleAlert aria-hidden="true" className="h-6 w-6" />
        </div>

        <h1
          ref={headingRef}
          tabIndex={-1}
          className="mt-4 text-lg font-semibold tracking-tight text-[color:var(--text-heading)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--focus)]"
        >
          {title}
        </h1>

        <p role="alert" className="mt-2 text-sm leading-relaxed text-[color:var(--text-muted)]">
          {description}
        </p>

        {error.digest && (
          <div className="mt-4 rounded-lg bg-[color:var(--surface-subtle)] p-2 font-mono text-xs text-[color:var(--text-muted)]">
            Error reference: {error.digest}
          </div>
        )}

        <div className="mt-6 flex flex-col gap-2">
          <button type="button" onClick={() => retry()} className={RETRY_BUTTON_CLASSES}>
            <RefreshCw aria-hidden="true" className="h-4 w-4" />
            Try again
          </button>

          {showReload && (
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="flex items-center justify-center gap-2 rounded-lg border border-[color:var(--border)] bg-[color:var(--surface)] px-4 py-2 text-sm font-medium text-[color:var(--text)] transition hover:bg-[color:var(--surface-subtle)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--focus)]"
            >
              Reload page
            </button>
          )}

          <button
            type="button"
            onClick={copyDiagnostics}
            className="flex items-center justify-center gap-2 rounded-lg border border-[color:var(--border)] bg-[color:var(--surface)] px-4 py-2 text-sm font-medium text-[color:var(--text)] transition hover:bg-[color:var(--surface-subtle)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--focus)]"
          >
            {copied ? (
              <Check aria-hidden="true" className="h-4 w-4 text-green-600" />
            ) : (
              <ClipboardCopy aria-hidden="true" className="h-4 w-4" />
            )}
            {copied ? "Copied Diagnostics" : copyFailed ? "Copy failed — try again" : "Copy Diagnostics"}
          </button>
        </div>
      </div>
    </div>
  );
}
