"use client";

import { useEffect, useId, useRef } from "react";

/**
 * NAV-1 (D-412): the browser's and the phone's Back button closes the top-most open sheet, dialog
 * or phone sheet first, instead of leaving the page or leaving the layer open on another screen.
 * The bed panel and walk-round card already do this for themselves (`WARD_BED_DRAWER_ENTRY`,
 * `WALK_ROUND_ENTRY`, the shell's `wardDrawer`); this gives every other layer the same once.
 *
 * Opening pushes one entry marked with its depth. Closing from the layer steps back over it, so
 * Back never reopens a closed layer. Back closes the layer whose depth is above the entry it lands
 * on, so nested layers close one per press. Leaving the page with a layer open is not a close: the
 * entry is no longer the current one, so nothing steps back and the move stands.
 */
const DEPTH_KEY = "wfLayer";

const held = new Map<string, { depth: number; closing: boolean; close: () => void }>();
// The host's own entry for an open is pushed in the same press or key as the open, so a push with no
// newer input since it belongs to the layer opening now (time would not do: a slow phone renders late).
let inputs = 0;
let hostPushInput = -1;
// A layer closed by following a link is leaving the page: the router's push lands after the close, and
// a step back queued by then would undo it (the walk-round card has the same rule). The entry stays.
let linkInput = -1;
let ownPush = false;

if (typeof document !== "undefined")
  for (const type of ["pointerdown", "click", "keydown"])
    document.addEventListener(
      type,
      (event) => {
        inputs += 1;
        if (type === "click" && event.target instanceof Element && event.target.closest("a[href]")) linkInput = inputs;
      },
      true,
    );

if (typeof window !== "undefined" && !(window.history.pushState as { wfLayers?: true }).wfLayers) {
  const push = window.history.pushState;
  const watched = function (this: History, ...args: Parameters<History["pushState"]>) {
    if (!ownPush) hostPushInput = inputs;
    return push.apply(this, args);
  };
  (watched as { wfLayers?: true }).wfLayers = true;
  window.history.pushState = watched;
}

const depthNow = () => Number(window.history.state?.[DEPTH_KEY]) || 0;

// A step back is not instant: a layer opened before it lands waits, or the late popstate would close it.
let stepping = false;
const waiting: Array<() => void> = [];
function landed() {
  stepping = false;
  for (const push of waiting.splice(0)) push();
}
// One listener for every layer: Back closes the layer whose entry it has just left.
if (typeof window !== "undefined")
  window.addEventListener("popstate", () => {
    landed();
    for (const [id, layer] of [...held]) {
      if (layer.closing || depthNow() >= layer.depth) continue;
      held.delete(id);
      layer.close();
    }
  });

export function useBackClosesLayer(open: boolean, onClose: () => void) {
  const id = useId();
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    let live = true;
    const openedAt = inputs;
    const kept = held.get(id);
    if (kept) kept.closing = false;
    // After every effect of this commit: a host that pushes its own entry for the same open (the bed
    // panel does, in a parent effect) keeps it, so the layer adds none.
    const push = () => {
      if (!live || held.has(id)) return;
      const state = { ...window.history.state };
      // Next re-adds its own entries on a write (the walk-round card strips them the same way).
      delete state.__NA;
      delete state.__PRIVATE_NEXTJS_INTERNALS_TREE;
      const depth = depthNow() + 1;
      ownPush = true;
      try {
        window.history.pushState({ ...state, [DEPTH_KEY]: depth }, "", window.location.href);
      } finally {
        ownPush = false;
      }
      held.set(id, { depth, closing: false, close: () => onCloseRef.current() });
    };
    queueMicrotask(() => {
      if (!live || held.has(id) || hostPushInput === openedAt) return;
      if (!stepping) push();
      else {
        waiting.push(push);
        window.setTimeout(landed, 300);
      }
    });
    return () => {
      live = false;
      const closedAt = inputs;
      const layer = held.get(id);
      if (!layer) return;
      layer.closing = true;
      // Deferred so a re-run of this effect (dev Strict Mode, a close and reopen in one commit) keeps
      // its entry. Step back only while that entry is still the current one.
      queueMicrotask(() => {
        if (!layer.closing) return;
        held.delete(id);
        if (linkInput === closedAt || depthNow() !== layer.depth) return;
        stepping = true;
        window.history.back();
      });
    };
  }, [open, id]);
}
