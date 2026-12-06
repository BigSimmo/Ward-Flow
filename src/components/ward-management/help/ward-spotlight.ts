"use client";

import { useEffect, useLayoutEffect, useState, type RefObject } from "react";

import type { WardTourDevice } from "./ward-tour-device";
import type { TourTarget } from "./ward-tour-steps";

/**
 * THE SPOTLIGHT, shared by the desk tour (`ward-tour.tsx`) and Show me (`ward-show-me.tsx`): find a
 * step's control on screen, bring it into view, light it, and keep the card beside it clear of it.
 * One engine, so the two walkthroughs look and behave the same on every device.
 */

/** Said on a step whose control is not on screen, so the card never just floats with no reason. */
export const SPOT_NOT_HERE = "This is not on the screen right now, for example when there is nothing to act on yet.";

/** The lit window, with `radius` following the control's own corners so the ring sits evenly round it. */
export type SpotBox = { top: number; left: number; width: number; height: number; radius: number };

const sameBox = (a: SpotBox | null, b: SpotBox | null) =>
  a === b ||
  (a !== null &&
    b !== null &&
    a.top === b.top &&
    a.left === b.left &&
    a.width === b.width &&
    a.height === b.height &&
    a.radius === b.radius);

/** How long a step waits for its control to appear (a page still loading) before it says so. */
const FIND_TIMEOUT_MS = 2500;
/** How often the spotlight re-measures, so a notice that shifts the page cannot leave it behind. */
const REMEASURE_MS = 400;
/** How many looks (one at once, then one each tenth of a second: about 0.3s) the light stays on the
 *  last control while the next is found, so it slides there rather than blinking off. */
const HOLD_LOOKS = 4;
const GAP = 12;
const EDGE = 8;
/** A control taller than this share of the window is shown from its top, at this share. */
const TALL_SHARE = 0.45;
/** Room left above a control scrolled to the top, for the header that sits over the page. */
const HEADER_ROOM = 72;

function tall(rect: DOMRect): boolean {
  return rect.height > window.innerHeight * TALL_SHARE;
}

/**
 * Brings the control into view: centred, or a tall one to just under the header. On a phone every
 * control goes to just under the header, so the card has room to dock underneath it.
 */
function bringIntoView(element: HTMLElement, device: WardTourDevice): void {
  const behavior: ScrollBehavior = "instant";
  if (device !== "phone" && !tall(element.getBoundingClientRect())) {
    element.scrollIntoView({ block: "center", inline: "nearest", behavior });
    return;
  }
  const margin = element.style.scrollMarginTop;
  element.style.scrollMarginTop = `${HEADER_ROOM}px`;
  element.scrollIntoView({ block: "start", inline: "nearest", behavior });
  element.style.scrollMarginTop = margin;
}

function shown(element: HTMLElement): boolean {
  if (element.getClientRects().length === 0) return false;
  // A control laid out but hidden (the phone dock under another dialog) is not on screen.
  return element.checkVisibility?.({ visibilityProperty: true }) ?? true;
}

/**
 * A wrapper that steps aside on a phone (`display: contents`, so its folder tabs can pin) has no box
 * of its own; its first child with one stands in for it, such as the ED overview's hero.
 */
function boxed(element: HTMLElement): HTMLElement {
  if (window.getComputedStyle(element).display !== "contents") return element;
  return (
    Array.from(element.children).find((child): child is HTMLElement => child instanceof HTMLElement && shown(child)) ??
    element
  );
}

/** The step's control on screen now, or null. See `TourTarget`. */
export function findTourTarget(target: TourTarget): HTMLElement | null {
  const match = Array.from(document.querySelectorAll<HTMLElement>(target.sel))
    .map(boxed)
    .find((element) => shown(element) && (!target.text || (element.textContent ?? "").includes(target.text)));
  let element: HTMLElement | null = match ?? null;
  for (let level = 0; element && level < (target.up ?? 0); level++) element = element.parentElement;
  return element;
}

/** The first of `targets` on screen now: a desktop control first, then its phone stand-in. */
function findFirst(targets: readonly TourTarget[]): HTMLElement | null {
  return targets.reduce<HTMLElement | null>((found, each) => found ?? findTourTarget(each), null);
}

/** The control's own top-left corner radius in px (a percentage read against its shorter side). */
function cornerRadius(element: HTMLElement, rect: DOMRect): number {
  const raw = window.getComputedStyle(element).borderTopLeftRadius ?? "";
  const value = Number.parseFloat(raw);
  if (!Number.isFinite(value)) return 0;
  return raw.trim().endsWith("%") ? (Math.min(rect.width, rect.height) * value) / 100 : value;
}

/** The spotlight's box: the control with a little room, kept inside the window. */
function spotBox(element: HTMLElement): SpotBox {
  const rect = element.getBoundingClientRect();
  const pad = rect.width < 120 || rect.height < 40 ? 8 : 6;
  // The ring's corners follow the control's, grown by the room round it, within sensible bounds.
  const radius = Math.min(22, Math.max(6, Math.round(cornerRadius(element, rect) + pad)));
  const top = Math.max(EDGE / 2, rect.top - pad);
  const left = Math.max(EDGE / 2, rect.left - pad);
  // A tall control is lit from its top only, leaving room under it for the card.
  const tallest = tall(rect) ? window.innerHeight * TALL_SHARE : Infinity;
  const bottom = Math.min(window.innerHeight - EDGE / 2, rect.bottom + pad, top + tallest);
  const right = Math.min(window.innerWidth - EDGE / 2, rect.right + pad);
  return { top, left, width: Math.max(0, right - left), height: Math.max(0, bottom - top), radius };
}

/** The phone's home-indicator inset, which the CSS hands over as the card's bottom scroll margin. */
function safeBottom(card: HTMLElement): number {
  return Number.parseFloat(window.getComputedStyle(card).scrollMarginBottom) || 0;
}

/** Turns on the card's glide between steps once it has been placed, so it never flies in. */
function markReady(card: HTMLElement): void {
  if (card.dataset.ready) return;
  card.dataset.ready = "pending";
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      card.dataset.ready = "true";
    }),
  );
}

/**
 * Where the card goes. On a desktop it sits beside the control (right, left, below, then above),
 * kept inside the window. On a phone it spans the width, docked to the foot whenever it fits under
 * the control (else whichever end has more room), lifted clear of the home indicator.
 * With no control it sits in the middle (a phone docks it to the foot).
 *
 * H-0376 / H-0890 (L1 re-measure, 26 Oct 2026): the card stays at the window's top left and moves
 * by transform only, so settling from the middle to beside its control, or a phone card changing
 * height at the foot, never counts as a layout shift.
 */
function placeCard(card: HTMLElement, box: SpotBox | null, device: WardTourDevice, next?: readonly DOMRect[]): void {
  const style = card.style;
  style.maxHeight = "";
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const safe = device === "phone" ? safeBottom(card) : 0;
  markReady(card);
  const moveTo = (left: number, top: number) => {
    style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
  };
  // A phone card spans the width from its CSS insets, so it only ever moves down.
  const dock = (end: "top" | "bottom") => {
    card.dataset.place = end;
    moveTo(0, end === "top" ? EDGE : Math.max(EDGE, vh - EDGE - safe - card.offsetHeight));
  };
  if (!box) {
    // B6-20 (device sweep, 24 Oct 2026): on a phone a step with no control still docks to the foot
    // like every other phone step, rather than floating mid-screen over the page.
    if (device === "phone") {
      dock("bottom");
      return;
    }
    card.dataset.place = "centre";
    moveTo((vw - card.offsetWidth) / 2, (vh - card.offsetHeight) / 2);
    return;
  }
  if (device === "phone") {
    const above = box.top;
    const below = vh - safe - (box.top + box.height);
    // The foot first, so the card stays put from step to step; the top only when it would not fit.
    const end = below - GAP - EDGE >= card.offsetHeight || below >= above ? "bottom" : "top";
    const room = (end === "bottom" ? below : above) - GAP - EDGE;
    // Never cover the control when there is room for a readable card, else take just over half,
    // and on a short screen (a phone on its side) at least 260px, so a step reads with Next in view.
    style.maxHeight = `${room >= 200 ? room : Math.round(Math.max(vh * 0.56, Math.min(vh - EDGE * 2, 260)))}px`;
    dock(end);
    return;
  }
  card.dataset.place = "beside";
  const cw = card.offsetWidth;
  const ch = card.offsetHeight;
  // D2 (device sweep, 24 Oct 2026): twice the edge below, so Next and its focus ring never touch the
  // bottom of the window.
  const clampTop = (top: number) => Math.min(Math.max(EDGE, top), Math.max(EDGE, vh - ch - EDGE * 2));
  const clampLeft = (left: number) => Math.min(Math.max(EDGE, left), Math.max(EDGE, vw - cw - EDGE));
  const bottom = box.top + box.height;
  const right = box.left + box.width;
  // Below the lit control first when there is room (the eye reads down), then right, left, above.
  // Of those that leave the control clear, the one that covers least of the NEXT step's control
  // wins, so the card never hides what the person is about to be shown.
  const candidates = [
    { left: clampLeft(box.left), top: clampTop(bottom + GAP) },
    { left: clampLeft(right + GAP), top: clampTop(box.top) },
    { left: clampLeft(box.left - GAP - cw), top: clampTop(box.top) },
    { left: clampLeft(box.left), top: clampTop(box.top - GAP - ch) },
    // The foot of the window, when every place beside the control would hide the next one.
    { left: clampLeft(box.left), top: clampTop(vh) },
    { left: clampLeft(vw), top: clampTop(vh) },
  ];
  const overlap = ({ left, top }: { left: number; top: number }, rect: DOMRect) =>
    Math.max(0, Math.min(left + cw, rect.right) - Math.max(left, rect.left)) *
    Math.max(0, Math.min(top + ch, rect.bottom) - Math.max(top, rect.top));
  const hidden = (candidate: { left: number; top: number }) =>
    (next ?? []).reduce((sum, rect) => sum + overlap(candidate, rect), 0);
  const covered = (candidate: { left: number; top: number }) =>
    overlap(candidate, new DOMRect(box.left, box.top, box.width, box.height));
  const best = candidates.reduce((chosen, candidate) => {
    const a = covered(candidate);
    const b = covered(chosen);
    if (a !== b) return a < b ? candidate : chosen;
    return hidden(candidate) < hidden(chosen) ? candidate : chosen;
  });
  moveTo(best.left, best.top);
}

/**
 * Finds the first of `targets` on screen (waiting a moment for a page still drawing), brings it into
 * view and follows it while the window scrolls or resizes. A control the page draws again (React
 * replacing it) or that turns up late (a page that opened after the step began) is looked for again
 * on every re-measure, so the light never stays lost. `key` names the step: a new key keeps the last
 * step's light for a moment while its control is found, so the light slides there rather than
 * blinking off, then goes dark. `missing` turns true once the wait is over with nothing found, so the
 * card can say so. `device` sets where the control is scrolled to (see `bringIntoView`).
 */
export function useSpotlight(
  targets: readonly TourTarget[] | undefined,
  key: string,
  device: WardTourDevice = "desk",
): { box: SpotBox | null; missing: boolean; held: boolean; element: HTMLElement | null } {
  const [spot, setSpot] = useState<{
    key: string;
    box: SpotBox | null;
    missing: boolean;
    element: HTMLElement | null;
  } | null>(null);
  useEffect(() => {
    // The last step's light is let go when this step has none, or its control is not found in time.
    const letGo = () => setSpot((last) => (last && last.key !== key ? null : last));
    if (!targets?.length) {
      const soon = window.setTimeout(letGo);
      return () => window.clearTimeout(soon);
    }
    let looks = 0;
    let element: HTMLElement | null = null;
    let frame = 0;
    let follow = 0;
    let gaveUp = false;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (!element || !element.isConnected) {
          const found = findFirst(targets);
          if (found && found !== element) bringIntoView(found, device);
          element = found;
        }
        const box = element ? spotBox(element) : null;
        const missing = !element && gaveUp;
        // The 400 ms re-measure mostly finds nothing moved: keep the same state so nothing re-renders.
        setSpot((last) =>
          last && last.key === key && last.element === element && last.missing === missing && sameBox(last.box, box)
            ? last
            : { key, box, missing, element },
        );
      });
    };
    const started = Date.now();
    let poll = 0;
    let looking = true;
    const look = () => {
      if (!looking) return;
      element = findFirst(targets);
      if (!element && ++looks === HOLD_LOOKS) letGo();
      if (!element && Date.now() - started < FIND_TIMEOUT_MS) return;
      looking = false;
      window.clearInterval(poll);
      gaveUp = !element;
      if (element) bringIntoView(element, device);
      measure();
      follow = window.setInterval(measure, REMEASURE_MS);
    };
    poll = window.setInterval(look, 100);
    // Looked for straight away too, so a control already on screen is lit within a frame.
    look();
    window.addEventListener("scroll", measure, true);
    window.addEventListener("resize", measure);
    return () => {
      looking = false;
      window.clearInterval(poll);
      window.clearInterval(follow);
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", measure, true);
      window.removeEventListener("resize", measure);
    };
  }, [targets, key, device]);
  if (spot && spot.key === key)
    return {
      box: spot.box,
      missing: spot.missing,
      held: false,
      element: spot.element?.isConnected ? spot.element : null,
    };
  // Still looking: the last step's light stays put until this step's control is found. It says so
  // (`held`), so a check that this step lit its control never counts the last step's light.
  if (spot?.box && targets?.length) return { box: spot.box, missing: false, held: true, element: null };
  return { box: null, missing: false, held: false, element: null };
}

/**
 * Keeps the card placed beside the lit control (or in the middle without one), and stops a tall
 * control's light short of a card below it. `step` re-places the card when its words change size.
 */
export function usePlacedCard(
  cardRef: RefObject<HTMLElement | null>,
  spotRef: RefObject<HTMLElement | null>,
  box: SpotBox | null,
  device: WardTourDevice,
  step: unknown,
  // The "not on this screen" line makes the card taller, so it is placed again when that appears.
  missing = false,
  // The next step's control, so the card keeps clear of it too (placeCard).
  nextTarget?: readonly (readonly TourTarget[])[],
): void {
  useLayoutEffect(() => {
    // The card is placed by transform, so a step with no control is placed again when the window
    // changes size (one with a control follows it through the spotlight's own re-measure).
    const card = cardRef.current;
    if (!card || box) return;
    const place = () => placeCard(card, null, device);
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [box, cardRef, device]);

  useLayoutEffect(() => {
    const next = (nextTarget ?? []).flatMap((targets) => {
      const found = targets.length ? findFirst(targets) : null;
      return found ? [found.getBoundingClientRect()] : [];
    });
    if (cardRef.current) placeCard(cardRef.current, box, device, next);
    // A tall control with no room beside it: the light stops short of the card below it.
    const spotElement = spotRef.current;
    const card = cardRef.current;
    if (!spotElement || !card || !box) return;
    const rect = card.getBoundingClientRect();
    const stop = rect.top - GAP / 2 - box.top;
    const sideBySide = rect.left >= box.left + box.width || rect.right <= box.left;
    spotElement.style.height =
      !sideBySide && rect.top > box.top && stop < box.height ? `${Math.max(24, stop)}px` : `${box.height}px`;
  }, [box, cardRef, device, missing, nextTarget, spotRef, step]);
}
