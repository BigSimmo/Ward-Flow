"use client";

import { useSyncExternalStore } from "react";

import { WF_PHONE_QUERY } from "@/components/wf";

export type WardDrawerId = "activity" | "tasks" | "tools" | "referral" | "service";

const WARD_DRAWER_EVENT = "ward-flow-open-drawer";

const WARD_DRAWER_CLOSE_EVENT = "ward-flow-close-drawer";

export function openWardDrawer(drawerId: WardDrawerId) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(WARD_DRAWER_EVENT, { detail: { drawerId } }));
}

/**
 * Opens the referral slide-out with what a referral link (`raiseReferralHref`) asks for: the same
 * request a click on that link opens, for a control that is a button rather than a link.
 */
export function openReferralSheet(href: string) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(WARD_DRAWER_EVENT, { detail: { drawerId: "referral", href } }));
}

export function closeWardDrawer() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(WARD_DRAWER_CLOSE_EVENT));
}

export function subscribeWardDrawer(onOpen: (drawerId: WardDrawerId, href?: string) => void) {
  if (typeof window === "undefined") return () => {};
  function handler(event: Event) {
    const custom = event as CustomEvent<{ drawerId: WardDrawerId; href?: string }>;
    if (custom.detail?.drawerId) {
      onOpen(custom.detail.drawerId, custom.detail.href);
    }
  }
  window.addEventListener(WARD_DRAWER_EVENT, handler);
  return () => window.removeEventListener(WARD_DRAWER_EVENT, handler);
}

export function subscribeWardDrawerClose(onClose: () => void) {
  if (typeof window === "undefined") return () => {};
  function handler() {
    onClose();
  }
  window.addEventListener(WARD_DRAWER_CLOSE_EVENT, handler);
  return () => window.removeEventListener(WARD_DRAWER_CLOSE_EVENT, handler);
}

const WARD_MENU_EVENT = "ward-flow-open-menu";

/** The phone layout's one breakpoint (8 Oct 2026). Everything phone-only in the shell keys off it. */
const PHONE_QUERY = WF_PHONE_QUERY;

/** Read once, outside React, so the phone menu and the rail's sheet never both answer Menu. */
export function isPhoneViewport(): boolean {
  return (
    typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia(PHONE_QUERY).matches
  );
}

/** Phone bar Menu button: opens the rail's navigation sheet, returning focus to `trigger`. */
export function openWardMenu(trigger: HTMLButtonElement | null) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(WARD_MENU_EVENT, { detail: { trigger } }));
}

export function subscribeWardMenu(onOpen: (trigger: HTMLButtonElement | null) => void) {
  if (typeof window === "undefined") return () => {};
  function handler(event: Event) {
    onOpen((event as CustomEvent<{ trigger: HTMLButtonElement | null }>).detail?.trigger ?? null);
  }
  window.addEventListener(WARD_MENU_EVENT, handler);
  return () => window.removeEventListener(WARD_MENU_EVENT, handler);
}

const WARD_EDIT_BAR_EVENT = "ward-flow-edit-bottom-bar";

/**
 * R3 navigation tidy (5 Dec 2026): Edit bottom bar lives in Settings, Display. Settings asks the phone
 * menu, which owns the bottom bar and its editor, to open the editor.
 */
export function openWardEditBar() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(WARD_EDIT_BAR_EVENT));
}

export function subscribeWardEditBar(onOpen: () => void) {
  if (typeof window === "undefined") return () => {};
  const handler = () => onOpen();
  window.addEventListener(WARD_EDIT_BAR_EVENT, handler);
  return () => window.removeEventListener(WARD_EDIT_BAR_EVENT, handler);
}

const WARD_EDIT_BAR_AVAILABLE_EVENT = "ward-flow-edit-bottom-bar-available";
let editBarAvailable = false;

/**
 * Whether a bottom-bar editor is mounted and has a choice to offer. Only the phone menu of the
 * standard shell answers `openWardEditBar`, and only on a desk with more than one option, so it
 * publishes this and Settings shows its Edit row only while it is true.
 */
export function publishWardEditBarAvailable(available: boolean) {
  if (typeof window === "undefined" || editBarAvailable === available) return;
  editBarAvailable = available;
  window.dispatchEvent(new Event(WARD_EDIT_BAR_AVAILABLE_EVENT));
}

function subscribeEditBarAvailable(onChange: () => void) {
  window.addEventListener(WARD_EDIT_BAR_AVAILABLE_EVENT, onChange);
  return () => window.removeEventListener(WARD_EDIT_BAR_AVAILABLE_EVENT, onChange);
}

export function useWardEditBarAvailable(): boolean {
  return useSyncExternalStore(
    subscribeEditBarAvailable,
    () => editBarAvailable,
    () => false,
  );
}
