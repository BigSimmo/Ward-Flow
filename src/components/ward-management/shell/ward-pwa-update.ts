/**
 * The service worker half of `WardPwaRegistration` (`ward-pwa-registration.tsx`): registration, the
 * old /mockups clean-up and the "New version ready" offer. Loaded on demand once the page is up
 * (6 Nov 2026), so this code is not on every screen's first load. It runs after hydration either
 * way, so nothing happens any later than a moment's fetch. See that file's header for what each part
 * is for.
 */
import type { ToastInput } from "@/components/wf";

import { unsavedWorkHoldsReload } from "../ward-chunk-load-error";
import { PHONE_PUSH_SCOPE, PHONE_PUSH_WORKER_URL } from "./ward-phone-push";

/** The page's notices (its toast region), or null outside one. */
type Notices = { push: (toast: ToastInput) => string; dismiss: (id: string) => void } | null;

/** Scopes registered before Ward Flow left /mockups (19 October 2026), the slashed one pre-F-11, and
 *  /ward-flow before the move to /bedchart (D-250, 16 November 2026). */
export const LEGACY_PWA_SCOPES = ["/mockups/ward-flow", "/mockups/ward-flow/", "/ward-flow"] as const;

/** Shown instead of reloading while unsaved or unsent work would be lost (#1577). */
export const UPDATE_HELD_NOTICE = {
  title: "Finish your changes first",
  body: "Nothing was lost. Tap Reload once your changes are saved or sent.",
} as const;

/** The one-time notice when removing the old registration ended this phone's alerts. */
export const PHONE_ALERTS_MOVED_NOTICE = {
  title: "Turn phone alerts on again",
  body: "An update moved BedChart's alerts. Switch them on again in Settings, Alerts.",
} as const;

async function hadPushSubscription(registration: ServiceWorkerRegistration): Promise<boolean> {
  try {
    return Boolean(await registration.pushManager?.getSubscription());
  } catch {
    return false;
  }
}

/**
 * Registers the Ward Flow worker and drops the old registrations. Resolves null when unsupported.
 * `onAlertsEnded` runs when a dropped registration held a phone alerts subscription, which the
 * browser ends with it. The server forgets that endpoint once a send to it fails.
 */
async function registerWardPwaWorker(onAlertsEnded?: () => void): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return null;
  const legacyScopes = new Set<string>(LEGACY_PWA_SCOPES.map((scope) => new URL(scope, window.location.origin).href));
  const existing = await navigator.serviceWorker.getRegistrations();
  const ended = await Promise.all(
    existing
      .filter((registration) => legacyScopes.has(registration.scope))
      .map(async (registration) => {
        const subscribed = await hadPushSubscription(registration);
        await registration.unregister();
        return subscribed;
      }),
  );
  if (ended.some(Boolean)) onAlertsEnded?.();
  return navigator.serviceWorker.register(PHONE_PUSH_WORKER_URL, { scope: PHONE_PUSH_SCOPE, updateViaCache: "none" });
}

/** Registers the worker and offers its updates through the page's notices, read when used. Returns the clean-up. */
export function watchWardPwaWorker(container: ServiceWorkerContainer, notices: () => Notices): () => void {
  let cancelled = false;
  let reloadRequested = false;
  let offered: ServiceWorker | null = null;
  let noticeId: string | null = null;
  const lifecycle = new AbortController();

  const reloadIfRequested = () => {
    if (cancelled || !reloadRequested) return;
    // Consume the request even when unsaved work holds this reload. Later controller events must
    // never replay it.
    reloadRequested = false;
    // #1577: the same check the crash reload makes (`useReloadWhenOnline`). A form, an unsent or
    // queued change, or unwritten local work holds the reload and offers it again for later. A
    // half-filled transport booking counts too (Audit 4 A4-06): its form raises the same signal.
    if (offered && unsavedWorkHoldsReload()) {
      show(offered, true);
      return;
    }
    window.location.reload();
  };

  const show = (worker: ServiceWorker, held: boolean) => {
    const toasts = notices();
    if (!toasts) return;
    if (noticeId) toasts.dismiss(noticeId);
    noticeId = toasts.push({
      ...(held ? { tone: "warning", ...UPDATE_HELD_NOTICE } : { tone: "info", title: "New version of BedChart ready" }),
      skipOfflineNote: true,
      action: {
        label: "Reload",
        onAction: () => {
          if (cancelled) return;
          if (unsavedWorkHoldsReload()) {
            show(worker, true);
            return;
          }
          reloadRequested = true;
          // Another tab may already have activated this update. Its controllerchange has
          // happened, so this explicit tap must reload without waiting for another one.
          if (
            worker.state === "activated" ||
            container.controller === worker ||
            (worker.state === "redundant" && container.controller)
          )
            reloadIfRequested();
          else {
            worker.postMessage({ type: "SKIP_WAITING" });
            // Speed review (1 Jan 2027): soon after a page opens, Chrome can leave the new worker
            // waiting for good, so the tap did nothing. A plain reload brings the new version anyway
            // (pages always come from the network) and lets that worker take over.
            setTimeout(reloadIfRequested, 2_000);
          }
        },
      },
    });
  };

  const offer = (registration: ServiceWorkerRegistration, worker: ServiceWorker | null) => {
    // Only an update waits: a first install has no active worker yet and takes over at once.
    if (cancelled || !worker || !registration.active || registration.active === worker) return;
    if (offered === worker || !notices()) return;
    offered = worker;
    show(worker, false);
  };

  container.addEventListener("controllerchange", reloadIfRequested);

  void (async () => {
    try {
      const registration = await registerWardPwaWorker(() => {
        notices()?.push({ tone: "warning", duration: 0, ...PHONE_ALERTS_MOVED_NOTICE });
      });
      if (!registration || cancelled) return;
      const watchInstalling = () => {
        const installing = registration.installing;
        if (!installing) return;
        const onStateChange = () => {
          if (installing.state === "installed") offer(registration, registration.waiting ?? installing);
        };
        installing.addEventListener("statechange", onStateChange, { signal: lifecycle.signal });
        onStateChange();
      };
      registration.addEventListener("updatefound", watchInstalling, { signal: lifecycle.signal });
      // updatefound may have fired before register() resolved. Watch that update too.
      watchInstalling();
      offer(registration, registration.waiting);
      // D-276: an app left open across the morning release asks for the new worker when it comes
      // back on screen, at most every 30 minutes, so the "New version" notice can appear.
      let lastCheck = Date.now();
      document.addEventListener(
        "visibilitychange",
        () => {
          if (cancelled || document.visibilityState !== "visible" || Date.now() - lastCheck < 30 * 60_000) return;
          lastCheck = Date.now();
          registration.update().catch(() => {});
        },
        { signal: lifecycle.signal },
      );
      // D-338 item 4: a screen that stays on view all day (a ward TV, a desk) never fires the visibility
      // event, so it also asks every 30 minutes while it is visible. Holding the notice while someone
      // is editing is unchanged: this only fetches the worker; `offer` decides when it shows.
      const timer = setInterval(() => {
        if (cancelled || document.visibilityState !== "visible") return;
        lastCheck = Date.now();
        registration.update().catch(() => {});
      }, 30 * 60_000);
      lifecycle.signal.addEventListener("abort", () => clearInterval(timer), { once: true });
    } catch {
      // No worker (private mode, blocked, or offline at first load): Ward Flow works without one.
    }
  })();

  return () => {
    cancelled = true;
    lifecycle.abort();
    container.removeEventListener("controllerchange", reloadIfRequested);
  };
}
