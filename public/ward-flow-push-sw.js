/*
 * Ward Flow service worker: phone alerts (feature 4) and the offline fallback (PWA plan, Oct 2026).
 * Registered on every Ward Flow load (shell/ward-pwa-registration.tsx) and by the phone alerts
 * switch (shell/ward-phone-push.ts), both with scope /bedchart, so Home is covered too.
 *
 * Push: shows the notification the Ward Flow server sent and opens Ward Flow when it is tapped. It
 * shows only the server's generic words (a count, a site and "Synthetic demo data"), checked against
 * the exact templates the server builds (PS-13), and opens only a Ward Flow path on this site.
 *
 * Caching (D-18): only static files, never pages or data. `wardFlowCacheRule` decides, and it is
 * unit-tested (tests/ward-pwa-worker.test.ts). Kept: the build's hashed files under /_next/static
 * (scripts, styles, fonts), the app icons and the manifest, and one static offline page with no
 * data. Never kept: a page (HTML), a React Server Components payload, anything under /api, or any
 * other request. A page is always fetched from the network; only when that fails is the offline
 * page shown in its place.
 *
 * The front door's own page, /sign-in, sits outside /bedchart, so it registers this file a second time
 * with its own scope (front-door/front-door-offline.tsx). There it keeps the offline page and nothing
 * else, in its own cache, so an update to one registration never empties the other's.
 */
const WARD_FLOW_PATH = "/bedchart";
// The sign-in page starts with the scope's own path, so this worker already answers for it. It gets the
// same offline page and, like every page, is never stored.
const SIGN_IN_PATH = "/bedchart-sign-in";
const FRONT_DOOR_PATH = "/sign-in";
/** True in the front door's own registration of this file. */
const AT_FRONT_DOOR = self.registration?.scope === `${self.location.origin}${FRONT_DOOR_PATH}`;
const ALERTS_PATH = `${WARD_FLOW_PATH}/alerts`;
const FALLBACK = { title: "BedChart: act now", body: "Open Alerts to review. Synthetic demo data." };
// The only words a push may show: the templates pushPayload builds in backend/ward-flow/push.mjs.
// The old "Ward Flow" prefix stays accepted until every server sends the BedChart one (D-250).
// Anything else, such as free text that could name a person, is replaced by FALLBACK (PS-13). A site
// is allowed only as a short plain label.
const PUSH_WHERE = "(?:BedChart network|Ward Flow network|\\d{1,5} sites|[A-Za-z0-9][A-Za-z0-9 '&.()-]{0,59})";
// Card 26 (R2-24-4): optional "For <desk>. " prefix built by pushPayload in backend/ward-flow/push.mjs.
const PUSH_FOR_DESK = "(?:For [A-Za-z0-9][A-Za-z0-9 '&.()\\-/,]{0,79}\\. )?";
const JOB_TITLE = /^(?:BedChart|Ward Flow): (\d{1,5}) new or changed transport jobs?$/;
const PUSH_TITLES = [
  /^(?:BedChart|Ward Flow): \d{1,5} new act now items?$/,
  // D-339 item 1: the desk's current total waiting, not the batch size.
  /^(?:BedChart|Ward Flow): \d{1,5} act now items? waiting$/,
  // D-329 item 3: a Pull now just sent.
  /^BedChart: Pull now\. A bed is needed\.$/,
  /^BedChart: \d{1,5} Pull now requests$/,
  JOB_TITLE,
  /^(?:BedChart|Ward Flow): \d{1,5} new, changed or cancelled transport jobs?$/,
  /^(?:BedChart|Ward Flow): \d{1,5} updates? for your team$/,
];
const PUSH_BODIES = [
  new RegExp(`^${PUSH_FOR_DESK}${PUSH_WHERE}\\. Open (?:Alerts|Transport jobs) to review\\. Synthetic demo data\\.$`),
  new RegExp(`^${PUSH_FOR_DESK}Open Alerts to answer\\. Synthetic demo data\\.$`),
  // Q72 (D-685): Referrals now; the older "Open Alerts" words stay accepted until every server is updated.
  new RegExp(
    `^${PUSH_FOR_DESK}A referral answered, or a client admitted or discharged\\. Open (?:Referrals|Alerts) to review\\. Synthetic demo data\\.$`,
  ),
];
// One notification slot per kind, as pushPayload tags them: act-now rows (the default), an
// officer's transport jobs and a community team's updates.
const PUSH_TAGS = ["ward-flow-act-now", "ward-flow-jobs", "ward-flow-team"];
// Must match WARD_PWA_OPEN_MESSAGE in shell/ward-pwa-registration.tsx.
const OPEN_MESSAGE = "ward-flow-open";
// Audit A8-07: act-now buzzes again while an earlier one of its kind is still showing. L17-3: so does
// a transport job, so a cancel that arrives while "new job" is still on screen is not silent.
const RENOTIFY_TAGS = ["ward-flow-act-now", "ward-flow-jobs"];
// Audit A8-07: when this device last received a push, for Settings > Alerts. Holds only the time and
// the kind (act-now, jobs or team), never the payload words. Its own cache, without CACHE_PREFIX, so
// activate never deletes it. Must match settings/settings-last-push.ts.
const LAST_PUSH_CACHE = "ward-flow-last-push";
const LAST_PUSH_KEY = "/bedchart/__last-push";
const PUSH_KINDS = { "ward-flow-act-now": "act-now", "ward-flow-jobs": "jobs", "ward-flow-team": "team" };

// Bump CACHE_VERSION when the precache list or the caching rules change; activate deletes the rest.
// OFFLINE_PAGE_REVISION is the first 12 hex digits of the SHA-256 of public/ward-flow-offline.html
// (LF line endings), so a changed offline page gets a new cache on installed devices (H-0308).
// tests/ward-pwa-worker.test.ts recomputes it and fails when the page changes without it.
const CACHE_PREFIX = AT_FRONT_DOOR ? "ward-flow-door-" : "ward-flow-static-";
const CACHE_VERSION = "v2";
const OFFLINE_PAGE_REVISION = "ca0ccb3b06b2";
const STATIC_CACHE = `${CACHE_PREFIX}${CACHE_VERSION}-${OFFLINE_PAGE_REVISION}`;
const OFFLINE_URL = "/ward-flow-offline.html";
// Best effort: a missing icon must not stop the worker installing, or phone alerts would stop too.
const PRECACHE_OPTIONAL = ["/icon.svg", "/icons/icon-192", "/icons/maskable-192"];
// Old build files pile up across deploys; keep the newest few hundred.
const STATIC_CACHE_LIMIT = 300;
// A connection can stall without rejecting. Share one deadline across preload and fetch so the
// static recovery page remains reachable; this is a response-header budget, not a body deadline.
const NAVIGATION_TIMEOUT_MS = 15_000;

/** Ward Flow itself or a page under it; not a sibling such as /mockups/ward-flow-digest. */
function insideWardFlow(pathname) {
  return pathname === WARD_FLOW_PATH || pathname.startsWith(`${WARD_FLOW_PATH}/`);
}

/** Static files whose path is not hashed: icons and the manifest. Refreshed in the background. */
function staticAssetPath(pathname) {
  return (
    pathname === "/icon.svg" ||
    pathname.startsWith("/icons/") ||
    pathname === "/apple-icon" ||
    pathname.startsWith("/apple-icon.") ||
    pathname === "/manifest.webmanifest" ||
    pathname === OFFLINE_URL
  );
}

/**
 * What this worker may do with a request: "navigate" (network first, offline page only on a
 * network failure, never stored), "immutable" (hashed build file: cache first), "asset" (icon or
 * manifest: cached copy first, refreshed in the background) or null (left to the browser, never
 * stored). `request` needs `method`, `url`, `mode` and `headers.get`.
 */
function wardFlowCacheRule(request, origin) {
  if (!request || request.method !== "GET") return null;
  let url;
  try {
    url = new URL(request.url);
  } catch {
    return null;
  }
  if (url.origin !== origin) return null;
  if (AT_FRONT_DOOR) return request.mode === "navigate" && url.pathname === FRONT_DOOR_PATH ? "navigate" : null;
  if (request.mode === "navigate")
    return insideWardFlow(url.pathname) || url.pathname === SIGN_IN_PATH ? "navigate" : null;
  // React Server Components payloads carry page data: never cached, whatever the path.
  const header = (name) =>
    request.headers && typeof request.headers.get === "function" ? request.headers.get(name) : null;
  if (header("RSC") !== null || header("Next-Router-Prefetch") !== null || url.searchParams.has("_rsc")) return null;
  if (url.pathname === "/api" || url.pathname.startsWith("/api/")) return null;
  if (url.pathname.startsWith("/_next/static/")) return "immutable";
  if (staticAssetPath(url.pathname)) return "asset";
  return null;
}

/**
 * Whether a response for a cacheable request may be stored: a plain same-origin 200 that is not a
 * page or a Server Components payload and does not forbid storing. A hashed build file must also
 * say it is immutable, which only a production build does, so the dev server is never cached.
 */
function wardFlowResponseMayBeCached(response, rule) {
  if (!response || response.status !== 200 || response.type !== "basic") return false;
  const type = (response.headers.get("Content-Type") || "").toLowerCase();
  if (type.includes("text/x-component")) return false;
  if (type.includes("text/html")) return false;
  const control = (response.headers.get("Cache-Control") || "").toLowerCase();
  if (control.includes("no-store") || control.includes("private")) return false;
  if (rule === "immutable" && !control.includes("immutable")) return false;
  return true;
}

function wardFlowPath(value) {
  if (typeof value !== "string") return ALERTS_PATH;
  try {
    const url = new URL(value, self.location.origin);
    if (url.origin === self.location.origin && insideWardFlow(url.pathname)) return url.pathname;
  } catch {
    // Not a URL: use Alerts.
  }
  return ALERTS_PATH;
}

function shortText(value, fallback, limit) {
  return typeof value === "string" && value.trim() && value.length <= limit ? value : fallback;
}

/** Push words only when they are short and match one of the server's templates; else the fallback. */
function pushText(value, fallback, limit, templates) {
  const text = shortText(value, fallback, limit);
  return templates.some((template) => template.test(text)) ? text : fallback;
}

// Only hashed build files are trimmed: the offline page and icons were added first at install, so
// trimming oldest-first across every entry would evict them before any old build file.
async function trimStaticCache(cache) {
  const keys = (await cache.keys()).filter((key) => new URL(key.url).pathname.startsWith("/_next/static/"));
  const extra = keys.length - STATIC_CACHE_LIMIT;
  if (extra > 0) await Promise.all(keys.slice(0, extra).map((key) => cache.delete(key)));
}

async function store(request, response, rule) {
  if (!wardFlowResponseMayBeCached(response, rule)) return;
  const cache = await caches.open(STATIC_CACHE);
  await cache.put(request, response);
  if (rule === "immutable") await trimStaticCache(cache);
}

async function fromNetworkFirst(event) {
  const controller = new AbortController();
  // Supplying a deadline signal must preserve cancellation by the original navigation, including
  // after headers arrive. Both signals belong to this request; abort removes the listener.
  const sourceSignal = event.request.signal;
  if (sourceSignal?.aborted) controller.abort();
  else sourceSignal?.addEventListener("abort", () => controller.abort(), { once: true, signal: controller.signal });
  let expired = false;
  let timer;
  const deadline = new Promise((resolve) => {
    timer = setTimeout(() => {
      expired = true;
      controller.abort();
      resolve(null);
    }, NAVIGATION_TIMEOUT_MS);
  });
  const network = (async () => {
    const preloaded = await event.preloadResponse;
    // Navigation preload is browser-owned and cannot be aborted with this controller. If its
    // headers arrive after the deadline, release its body and never start a duplicate fetch.
    const response = expired ? preloaded : preloaded || (await fetch(event.request, { signal: controller.signal }));
    if (expired) {
      void response?.body?.cancel().catch(() => undefined);
      return null;
    }
    return response;
  })();
  try {
    const response = await Promise.race([network, deadline]);
    if (response) return response;
  } catch {
    // A rejection or the deadline opens recovery; HTTP error pages still pass through unchanged.
  } finally {
    clearTimeout(timer);
  }
  const offline = await caches.match(OFFLINE_URL, { cacheName: STATIC_CACHE });
  return offline || Response.error();
}

async function fromCacheFirst(event) {
  const hit = await caches.match(event.request, { cacheName: STATIC_CACHE });
  if (hit) return hit;
  const response = await fetch(event.request);
  event.waitUntil(store(event.request, response.clone(), "immutable").catch(() => undefined));
  return response;
}

async function fromCacheThenRefresh(event) {
  const hit = await caches.match(event.request, { cacheName: STATIC_CACHE });
  const refresh = fetch(event.request).then((response) => {
    event.waitUntil(store(event.request, response.clone(), "asset").catch(() => undefined));
    return response;
  });
  if (!hit) return refresh;
  event.waitUntil(refresh.catch(() => undefined));
  return hit;
}

self.addEventListener("install", (event) => {
  // No skipWaiting here: a new version waits until the person taps Reload on the page's notice,
  // which posts SKIP_WAITING, so code never changes under them mid-task.
  event.waitUntil(
    (async () => {
      const cache = await caches.open(STATIC_CACHE);
      await cache.add(new Request(OFFLINE_URL, { cache: "reload" }));
      if (AT_FRONT_DOOR) return;
      await Promise.all(
        PRECACHE_OPTIONAL.map((path) => cache.add(new Request(path, { cache: "reload" })).catch(() => undefined)),
      );
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names
          .filter((name) => name.startsWith(CACHE_PREFIX) && name !== STATIC_CACHE)
          .map((name) => caches.delete(name)),
      );
      // Starts the page request while the worker wakes, so pages load no slower with it.
      if (self.registration.navigationPreload) await self.registration.navigationPreload.enable();
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (event) => {
  if (!event.data || event.data.type !== "SKIP_WAITING") return;
  if (!event.source || typeof event.source.url !== "string") return;
  try {
    if (new URL(event.source.url).origin !== self.location.origin) return;
  } catch {
    return;
  }
  self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
  const rule = wardFlowCacheRule(event.request, self.location.origin);
  if (rule === "navigate") event.respondWith(fromNetworkFirst(event));
  else if (rule === "immutable") event.respondWith(fromCacheFirst(event));
  else if (rule === "asset") event.respondWith(fromCacheThenRefresh(event));
  // Anything else: no respondWith, so the browser fetches it as if there were no worker.
});

/** Best effort: a failed write must never stop the notification showing. */
async function recordPushReceived(tag) {
  try {
    if (typeof caches === "undefined") return;
    const cache = await caches.open(LAST_PUSH_CACHE);
    const record = JSON.stringify({ at: new Date().toISOString(), kind: PUSH_KINDS[tag] });
    await cache.put(LAST_PUSH_KEY, new Response(record, { headers: { "Content-Type": "application/json" } }));
  } catch {
    // Settings then shows the previous time, or none.
  }
}

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = {};
  }
  let title = pushText(data.title, FALLBACK.title, 120, PUSH_TITLES);
  const body = pushText(data.body, FALLBACK.body, 240, PUSH_BODIES);
  // Audit M158: each kind keeps its own slot, so a transport job never replaces a red alert still
  // showing. Only the server's known tags are used; anything else is the act-now slot.
  const tag = PUSH_TAGS.includes(data.tag) ? data.tag : PUSH_TAGS[0];
  if (tag === "ward-flow-jobs" && Number.isInteger(data.endedJobs) && data.endedJobs > 0) {
    const count = Number(JOB_TITLE.exec(title)?.[1]);
    const jobs = count === 1 ? "job" : "jobs";
    if (data.endedJobs === count) title = `BedChart: ${count} transport ${jobs} cancelled or stopped`;
    else if (data.endedJobs < count)
      title = `BedChart: ${count} transport job updates (${data.endedJobs} cancelled or stopped)`;
  }
  event.waitUntil(
    Promise.all([
      self.registration.showNotification(title, {
        body,
        icon: "/icons/icon-192",
        badge: "/icons/monochrome-192",
        tag,
        // Act-now and job notifications buzz again when replacing their slot. A team update is quiet.
        renotify: RENOTIFY_TAGS.includes(tag),
        // B9-9: an act-now notice stays on a desktop until it is dealt with, as the in-app one does
        // (shell/ward-act-now-notifications.ts). A job or team update still goes on its own.
        requireInteraction: tag === "ward-flow-act-now",
        data: { url: wardFlowPath(data.url) },
      }),
      recordPushReceived(tag),
    ]),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = wardFlowPath(event.notification.data && event.notification.data.url);
  event.waitUntil(
    (async () => {
      // Every open Ward Flow window, including one this worker does not control yet (F-11), so a tap
      // reuses it rather than opening a second Ward Flow window.
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of windows) {
        if (!insideWardFlow(new URL(client.url).pathname)) continue;
        let focused;
        try {
          focused = await client.focus();
        } catch {
          continue; // A window that cannot be focused: try the next, or open a new one below.
        }
        try {
          if (!("navigate" in focused)) throw new Error("No navigate");
          await focused.navigate(target);
        } catch {
          // navigate() refuses a window this worker does not control: ask the page to go there
          // itself (shell/ward-pwa-registration.tsx listens for this message).
          focused.postMessage({ type: OPEN_MESSAGE, url: target });
        }
        return;
      }
      await self.clients.openWindow(target);
    })(),
  );
});
