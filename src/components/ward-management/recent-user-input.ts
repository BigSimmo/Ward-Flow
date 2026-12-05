// S6: the server ends a sign-in with no use for the idle time, and a background poll is not use.
// Real input (pointer, key, scroll, touch) since the last request is sent with the next poll, so
// someone reading or typing for a long time is not signed out under unsaved work. The browser's
// own idle lock is separate and unchanged.
const EVENTS = ["pointerdown", "keydown", "wheel", "scroll", "touchstart"] as const;
let seen = false;
let listening = false;

function listen() {
  if (listening || typeof window === "undefined") return;
  listening = true;
  for (const name of EVENTS) window.addEventListener(name, () => (seen = true), { capture: true, passive: true });
}

/** True once if real input happened since the last call; call when building a request. */
export function takeRecentUserInput(): boolean {
  listen();
  const was = seen;
  seen = false;
  return was;
}
