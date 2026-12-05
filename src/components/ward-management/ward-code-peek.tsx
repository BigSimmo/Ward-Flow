"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";

import { OverlayPortal } from "@/components/wf/overlay-root";
import { resolveTipPosition } from "@/components/wf/tooltip";
import tip from "@/components/wf/info-tip.module.css";

/**
 * P11 (psychology audit, mock-up): a site or service code names itself on a tap, not only on mouse
 * hover. It reuses the ⓘ tip's own look and rules (D-224: opens on a tap, click or key; closes on
 * Escape, an outside press or a second press). The dotted underline stays. A press never reaches
 * the row around it, so reading a code does not open the row.
 */
export function CodePeek({ code, name }: { code: string; name: string }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<ReturnType<typeof resolveTipPosition> | null>(null);
  const buttonRef = useRef<HTMLElement>(null);
  const tipRef = useRef<HTMLSpanElement>(null);
  const close = useCallback((returnFocus: boolean) => {
    setOpen(false);
    setPosition(null);
    if (returnFocus) buttonRef.current?.focus();
  }, []);
  useEffect(() => {
    if (!open) return;
    const place = () => {
      const button = buttonRef.current;
      const note = tipRef.current;
      if (button && note) setPosition(resolveTipPosition(button.getBoundingClientRect(), note.getBoundingClientRect(), "top"));
    };
    const frame = window.requestAnimationFrame(place);
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      close(true);
    };
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (target && (buttonRef.current?.contains(target) || tipRef.current?.contains(target))) return;
      close(false);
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
  }, [close, open]);
  return (
    <>
      {/* An abbr (keeps its dotted underline) with a button role, not a button: codes sit inside rows that are buttons or links, and a button cannot nest. */}
      <abbr
        ref={buttonRef}
        // eslint-disable-next-line jsx-a11y/no-noninteractive-element-to-interactive-role -- the abbr stays (its title and the spelt-codes tests read it); it is the tap target
        role="button"
        tabIndex={0}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        data-testid="code-peek"
        title={name}
        onClick={(event) => {
          event.stopPropagation();
          event.preventDefault();
          if (open) close(false);
          else setOpen(true);
        }}
        onKeyDown={(event) => {
          if (event.key !== "Enter" && event.key !== " ") return;
          event.stopPropagation();
          event.preventDefault();
          if (open) close(false);
          else setOpen(true);
        }}
        style={{ cursor: "pointer" }}
      >
        {code}
      </abbr>
      {open ? (
        <OverlayPortal layer="popover" name="code-peek">
          <span
            ref={tipRef}
            id={id}
            role="note"
            data-testid="code-peek-text"
            className={tip.tip}
            style={{
              position: "fixed",
              left: position?.left ?? 0,
              top: position?.top ?? 0,
              maxWidth: position?.maxWidth ?? "min(20rem, calc(100vw - 1rem))",
              visibility: position ? "visible" : "hidden",
            }}
          >
            {code}: {name}
          </span>
        </OverlayPortal>
      ) : null}
    </>
  );
}
