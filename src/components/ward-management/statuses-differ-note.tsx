"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";

import { Badge, OverlayPortal } from "@/components/wf";
import { resolveTipPosition } from "@/components/wf/tooltip";
import { LEGAL_STATUSES_DIFFER } from "@/components/ward-management/ward-stay-legal";
import styles from "./statuses-differ-note.module.css";

/**
 * The "Statuses differ" label as a button: a tap, a click or the keyboard opens a short note naming
 * both recorded legal statuses. Escape, a second press or a press elsewhere closes it. Display only.
 */
export function StatusesDifferNote({
  id,
  here,
  hereStatus,
  recordStatus,
}: {
  id: string;
  /** What holds the first status: "This movement" or "This stay". */
  here: string;
  hereStatus: string;
  recordStatus: string;
}) {
  const noteId = useId();
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<ReturnType<typeof resolveTipPosition> | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const note = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const place = () => {
      if (!button.current || !note.current) return;
      setPosition(
        resolveTipPosition(button.current.getBoundingClientRect(), note.current.getBoundingClientRect(), "bottom"),
      );
    };
    const frame = window.requestAnimationFrame(place);
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      setOpen(false);
      button.current?.focus();
    };
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (target && (button.current?.contains(target) || note.current?.contains(target))) return;
      setOpen(false);
    };
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, { capture: true, passive: true });
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer, true);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, { capture: true });
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer, true);
    };
  }, [open]);

  return (
    <span data-testid={`ward-statuses-differ-chip-${id}`}>
      <button
        ref={button}
        type="button"
        className={styles.trigger}
        // A legal warning, so it prints as plain text (globals.css hides every other button on paper).
        data-print-show=""
        aria-expanded={open}
        aria-controls={open ? noteId : undefined}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          setOpen((shown) => !shown);
        }}
      >
        <Badge tone="warning" size="sm">
          Statuses differ
          <span className="sr-only">. {LEGAL_STATUSES_DIFFER}</span>
          <ChevronDown size={12} strokeWidth={1.75} aria-hidden="true" className={styles.chevron} />
        </Badge>
      </button>
      {open ? (
        <OverlayPortal layer="popover" name="statuses-differ">
          <div
            ref={note}
            id={noteId}
            role="note"
            aria-label="Statuses differ"
            className={styles.note}
            style={{
              left: position?.left ?? 0,
              top: position?.top ?? 0,
              visibility: position ? "visible" : "hidden",
            }}
          >
            <dl className={styles.pair}>
              <dt>{here}</dt>
              <dd>{hereStatus}</dd>
              <dt>Patient record</dt>
              <dd>{recordStatus}</dd>
            </dl>
            <p className={styles.check}>Check which is current.</p>
          </div>
        </OverlayPortal>
      ) : null}
    </span>
  );
}
