"use client";

import { createContext, useContext, useEffect, useState } from "react";

import { WardDemoSavingNote } from "./ward-demo-saving-note";

/**
 * Once this session holds typed text, whether its submitted demonstration state still saves on this
 * device (`undefined` before then, and outside the local demonstration). Since 21 Oct 2026 (Josh, fix
 * plan item 2) typed text no longer stops the save: the rest of the day is kept and typed fields read
 * "Typed text not kept on this device" after a reload. Saving stops only when that copy cannot be
 * made safely. Session draft recovery is separate.
 */
export const WardDemoNotSavedContext = createContext<boolean | undefined>(undefined);

// The note is part of the first load (Audit 4 A4-02, 13 Nov 2026). It used to load only once there
// was something to say, so with the connection down, which is when saving fails, the "not saved"
// note could not arrive. It is two short lines of text, so it costs the first load next to nothing.

/**
 * The note once saving has stopped. It outranks every other pinned note, broadcasts included (Josh,
 * 5 Nov 2026, audit SD-02): it warns of lost work, so the layout mounts it first.
 */
export function WardDemoNotSavedNote() {
  const saving = useContext(WardDemoNotSavedContext);
  return saving === false ? <WardDemoSavingNote saving={false} /> : null;
}

/** Friction item 197 (Josh, 18 Dec 2026): the quiet note has been shown in this browser session. */
const TYPED_TEXT_NOTE_SEEN = "ward-flow:demo-typed-text-note-seen:v1";

/**
 * The quieter note while the day still saves except typed text. It keeps the lowest rank. It shows
 * once per browser session (sessionStorage), not once per device: a shared PC (D-300) starts each
 * session afresh, and the same session no longer repeats it on top of every first action after a reload.
 */
export function WardDemoTypedTextNote() {
  const saving = useContext(WardDemoNotSavedContext);
  // Read once, when this page opens: a note already shown earlier in this session stays hidden here.
  // It renders nothing until `saving` is true, which only happens after a first action, so reading the
  // storage on the client cannot differ from the server's first paint.
  const [seenEarlier] = useState(() => {
    if (typeof window === "undefined") return false;
    try {
      return window.sessionStorage.getItem(TYPED_TEXT_NOTE_SEEN) === "1";
    } catch {
      return false;
    }
  });
  useEffect(() => {
    if (saving !== true) return;
    try {
      window.sessionStorage.setItem(TYPED_TEXT_NOTE_SEEN, "1");
    } catch {
      /* session storage refused: the note simply shows on every page, as before */
    }
  }, [saving]);
  return saving === true && !seenEarlier ? <WardDemoSavingNote saving /> : null;
}
