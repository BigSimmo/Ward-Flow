/**
 * ACT-NOW BROWSER NOTIFICATIONS — stream A, 9 Oct 2026.
 *
 * Opt-in, off by default, set in Settings. Uses the browser Notification API only while this tab
 * is open: no service worker, no server, no push. A notification carries the alert's title and
 * never a patient name, record number or typed text, because the operating system may show it on
 * a lock screen. When the browser has denied permission, nothing is sent and Settings says so.
 * Phone alerts with the tab closed are separate: `ward-phone-push.ts` and the shared backend.
 */
import { useCallback } from "react";

import { createBrowserStore } from "@/lib/client-store-factory";

import type { InboxItem } from "@/components/ward-management/ward-derivations";

export const ACT_NOW_NOTIFICATIONS_STORAGE_KEY = "ward-flow-act-now-notifications";
const CHANGE_EVENT = "ward-flow-act-now-notifications-change";

export type NotificationSupport = "unsupported" | NotificationPermission;

let inMemoryFallback: boolean | undefined;

/** What this browser allows right now: unsupported, or the Notification API's own permission. */
export function notificationSupport(): NotificationSupport {
  if (typeof window === "undefined" || typeof window.Notification === "undefined") return "unsupported";
  return window.Notification.permission;
}

export function getActNowNotificationPreference(): boolean {
  try {
    if (typeof window === "undefined" || !window.localStorage) return inMemoryFallback ?? false;
    const stored = window.localStorage.getItem(ACT_NOW_NOTIFICATIONS_STORAGE_KEY);
    return stored === null ? (inMemoryFallback ?? false) : stored === "true";
  } catch {
    return inMemoryFallback ?? false;
  }
}

export function setActNowNotificationPreference(enabled: boolean): void {
  inMemoryFallback = enabled;
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      window.localStorage.setItem(ACT_NOW_NOTIFICATIONS_STORAGE_KEY, String(enabled));
    }
  } catch {
    // Storage can be blocked; the in-memory value still applies to this tab.
  }
  if (typeof window !== "undefined") window.dispatchEvent(new Event(CHANGE_EVENT));
}

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

const usePreferenceStore = createBrowserStore(subscribe, getActNowNotificationPreference, false);

export function useActNowNotificationPreference(): [boolean, (enabled: boolean) => void] {
  const enabled = usePreferenceStore();
  const setEnabled = useCallback((next: boolean) => {
    setActNowNotificationPreference(next);
  }, []);
  return [enabled, setEnabled];
}

/**
 * Turns notifications on: asks the browser once if it has not been asked, and stores "on" only
 * when permission is granted. Returns what the browser answered so Settings can say it.
 */
export async function enableActNowNotifications(): Promise<NotificationSupport> {
  const support = notificationSupport();
  if (support === "unsupported" || support === "denied") {
    setActNowNotificationPreference(false);
    return support;
  }
  let permission: NotificationPermission = support;
  if (permission === "default") {
    try {
      permission = await window.Notification.requestPermission();
    } catch {
      permission = "denied";
    }
  }
  setActNowNotificationPreference(permission === "granted");
  return permission;
}

/** Act-now rows in `current` that were not on the active list last time. Shared with phone push. */
export { newActNowItems } from "@/components/ward-management/ward-act-now-items";

/** The words a notification shows: the alert title only, never who it is about. */
export function actNowNotificationText(
  items: readonly InboxItem[],
  kind: "act-now" | "due-soon" = "act-now",
): { title: string; body: string } {
  // B9-8 (D-339 smalls): a count only, never the alert's own title, because a lock screen can show it.
  const one = kind === "act-now" ? "1 new act-now alert" : "1 alert due soon";
  const many = kind === "act-now" ? "new act-now alerts" : "alerts due soon";
  const body = items.length === 1 ? one : `${items.length} ${many}`;
  return {
    title: kind === "act-now" ? "BedChart: act now" : "BedChart: due soon",
    body: `${body}. Synthetic demo data.`,
  };
}

/**
 * Shows one notification for a batch of new rows. Never throws. Item 20 (9 Nov 2026): a tap opens
 * the one row's own page when the batch has one row, so `onOpen` gets that row.
 */
export function showActNowNotification(
  items: readonly InboxItem[],
  onOpen: (only: InboxItem | undefined) => void,
  kind: "act-now" | "due-soon" = "act-now",
): boolean {
  if (items.length === 0 || notificationSupport() !== "granted") return false;
  try {
    const { title, body } = actNowNotificationText(items, kind);
    // B9-9: an act-now notice stays until someone acts on it; a due-soon notice may go by itself.
    const notification = new window.Notification(title, {
      body,
      tag: `ward-flow-${kind}`,
      ...(kind === "act-now" ? { requireInteraction: true } : {}),
    });
    notification.onclick = () => {
      window.focus();
      onOpen(items.length === 1 ? items[0] : undefined);
      notification.close();
    };
    return true;
  } catch {
    return false;
  }
}

type BadgingNavigator = Navigator & {
  setAppBadge?: (count?: number) => Promise<void>;
  clearAppBadge?: () => Promise<void>;
};

/**
 * PWA plan item 8 (Oct 2026): the act-now count on the installed app's icon, where the browser
 * supports app badges (Android, and iOS 16.4+ once notifications are allowed). A number only,
 * never a name or an alert's words. Zero clears it. Never throws.
 */
export function setActNowAppBadge(count: number): void {
  if (typeof navigator === "undefined") return;
  const badging = navigator as BadgingNavigator;
  try {
    const pending = count > 0 ? badging.setAppBadge?.(count) : badging.clearAppBadge?.();
    void pending?.catch(() => undefined);
  } catch {
    // Not allowed here (a browser tab, or notifications not granted): no badge, nothing else changes.
  }
}
