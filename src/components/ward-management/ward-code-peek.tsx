"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";

import { OverlayPortal } from "@/components/wf";
import { resolveTipPosition } from "@/components/wf/tooltip";
import { INFO_TIP_BUBBLE_CLASS } from "@/components/wf/info-tip";

/**
 * P11 (final cross-check, 5 Dec 2026): a site or service code showed its full name on hover only, so a
 * tap on a phone or tablet showed nothing. The code stays a plain `<abbr title>` (it often sits inside a
 * link or a row, where a nested button is not valid), and a touch or pen press on it also opens the kit's
 * info-tip bubble with the full name. A mouse keeps the native title and the link or row works as usual. The touch press stops there, so it neither follows the link around the
 * code nor opens the row. The bubble closes on Escape, an outside press, or a second tap. A screen
 * reader already hears the name from the hidden text beside the code, so the bubble adds nothing for it
 * beyond `aria-describedby`.
 */
export function WardCodePeek({ code, name }: { code: string; name: string }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<ReturnType<typeof resolveTipPosition> | null>(null);
  const codeRef = useRef<HTMLElement>(null);
  const tipRef = useRef<HTMLSpanElement>(null);
  // How the last press arrived: a mouse keeps the native hover title and the link or row stays clickable.
  const pointerKind = useRef("");

  const close = useCallback(() => {
    setOpen(false);
    setPosition(null);
  }, []);

  useEffect(() => {
    if (!open) return;
    const place = () => {
      const anchor = codeRef.current;
      const bubble = tipRef.current;
      if (anchor && bubble)
        setPosition(resolveTipPosition(anchor.getBoundingClientRect(), bubble.getBoundingClientRect(), "bottom"));
    };
    const frame = window.requestAnimationFrame(place);
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      close();
    };
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (target && (codeRef.current?.contains(target) || tipRef.current?.contains(target))) return;
      close();
    };
    const scrollOptions: AddEventListenerOptions = { capture: true, passive: true };
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, scrollOptions);
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer, true);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, scrollOptions);
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer, true);
    };
  }, [close, open]);

  return (
    <>
      {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions -- a touch aid only: a keyboard or screen reader user already has the name from the hidden text beside the code, and a focusable control inside a link is not valid */}
      <abbr
        ref={codeRef}
        title={name}
        aria-describedby={open ? id : undefined}
        data-testid="ward-code-peek"
        onPointerDown={(event) => {
          pointerKind.current = event.pointerType;
        }}
        onClick={(event) => {
          const kind = pointerKind.current || (event.nativeEvent as { pointerType?: string }).pointerType || "";
          pointerKind.current = "";
          if (kind === "mouse") return;
          // The press ends here: not the link around the code, not the row around that.
          event.preventDefault();
          event.stopPropagation();
          setOpen((current) => !current);
        }}
      >
        {code}
      </abbr>
      {open ? (
        <OverlayPortal layer="popover" name="ward-code-peek">
          <span
            ref={tipRef}
            id={id}
            role="note"
            data-testid="ward-code-peek-text"
            className={INFO_TIP_BUBBLE_CLASS}
            style={{
              position: "fixed",
              left: position?.left ?? 0,
              top: position?.top ?? 0,
              maxWidth: position?.maxWidth ?? "min(20rem, calc(100vw - 1rem))",
              visibility: position ? "visible" : "hidden",
            }}
          >
            {name}
          </span>
        </OverlayPortal>
      ) : null}
    </>
  );
}
