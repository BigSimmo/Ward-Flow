// @ts-check
import { createServer } from "node:http";
import { randomUUID, timingSafeEqual } from "node:crypto";
import { Readable } from "node:stream";
import { pathToFileURL } from "node:url";
import { gzip } from "node:zlib";
import { promisify } from "node:util";
import { readConfig } from "./config.mjs";
import { VerifierRateLimitedError, VerifierUnavailableError } from "./auth.mjs";
import { createBackend } from "./providers.mjs";
import { createSharedHandler, loggableRoute } from "./shared-http.mjs";
import { errorFields } from "./push.mjs";
import { logFailure, startErrorReporting } from "./error-report.mjs";
import { REPLY_SEGMENTS, gzipSegments, segmentLength } from "./reply-cache.mjs";

const gzipAsync = promisify(gzip);

const BODY_LIMIT = 1_048_576;
/**
 * Audit P174: every backend reply is JSON, never a page, so it may not be framed or load anything,
 * and browsers keep to HTTPS for a year. Live audit item 17 (hardening only): no referrer leaves a
 * reply, no browser feature is offered, and no other site may embed a reply without CORS (the
 * site's own CORS reads are unaffected, as CORP applies only to no-cors loads).
 */
export const BACKEND_SECURITY_HEADERS = Object.freeze({
  "strict-transport-security": "max-age=31536000; includeSubDomains",
  "content-security-policy": "default-src 'none'; frame-ancestors 'none'",
  "referrer-policy": "no-referrer",
  "permissions-policy": "camera=(), microphone=(), geolocation=(), payment=()",
  "cross-origin-resource-policy": "same-origin",
});
/** Audit P177: the uptime monitor sends this header to see the database answer on `/healthz`. */
export const UPTIME_TOKEN_HEADER = "x-ward-flow-uptime-token";

/**
 * True only when the server has an uptime token and the request carries the same one. Compared in
 * constant time; an unset or empty token never matches, so the database answer stays hidden.
 * @param {string | null | undefined} expected
 * @param {string | null | undefined} presented
 */
export function uptimeTokenMatches(expected, presented) {
  if (!expected || !presented) return false;
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(presented, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
/** `/healthz` asks the database at most this often, so an unauthenticated caller cannot load it. */
const DATABASE_CHECK_INTERVAL_MS = 30_000;
const DATABASE_CHECK_TIMEOUT_MS = 5_000;

/**
 * R3/R5: the schema level and the day-zero clock drift for the token-protected /healthz. Best effort:
 * a store without `health`, or a failing read, adds nothing and never fails the liveness answer.
 */
export async function healthDetail(store, databaseStatus, timeoutMs = DATABASE_CHECK_TIMEOUT_MS) {
  if (databaseStatus !== "ok" || !store || typeof store.health !== "function") return {};
  let timer;
  try {
    // Same 5-second bound as the reachability check, so a hung read never stalls the liveness answer.
    const timeout = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error("health detail timed out")), timeoutMs);
      timer.unref?.();
    });
    const { schemaLevel, dayZeroDriftMinutes } = await Promise.race([store.health(), timeout]);
    return { schemaLevel, dayZeroDriftMinutes };
  } catch {
    return {};
  } finally {
    clearTimeout(timer);
  }
}

/**
 * A cached database reachability answer for unauthenticated `/healthz`: "ok" or "unavailable",
 * never the reason. One check runs at a time and its result is reused for 30 seconds.
 */
export function databaseHealth(store, { now = () => Date.now(), timeoutMs = DATABASE_CHECK_TIMEOUT_MS } = {}) {
  let checkedAt = -Infinity;
  let status = "unavailable";
  let pending = null;
  return async () => {
    if (!store) return "not_configured";
    if (pending) return pending;
    if (now() - checkedAt < DATABASE_CHECK_INTERVAL_MS) return status;
    let timer;
    pending = Promise.race([
      Promise.resolve()
        .then(() => store.ready())
        .then(() => "ok"),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("timeout")), timeoutMs);
      }),
    ])
      .catch(() => "unavailable")
      .then((result) => {
        clearTimeout(timer);
        status = result;
        checkedAt = now();
        pending = null;
        return result;
      });
    return pending;
  };
}

async function readBody(request) {
  if (Number(request.headers.get("content-length")) > BODY_LIMIT) throw new Error("too_large");
  if (!request.body) throw new Error("invalid");
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > BODY_LIMIT) {
        await reader.cancel();
        throw new Error("too_large");
      }
      chunks.push(value);
    }
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } finally {
    reader.releaseLock();
  }
}

/**
 * Item 12 (30 Nov 2026 rulings, reliability R1): the commit this process was built from, as Railway
 * sets it, so the release check can read it off `/healthz` with no key. A full commit id or nothing.
 * @param {string | undefined} value
 * @returns {string | undefined}
 */
export function releaseBuildId(value) {
  const id = value?.trim().toLowerCase();
  return id && /^[0-9a-f]{40}$/.test(id) ? id : undefined;
}

export function createHandler({
  config,
  authenticate,
  sharedStore,
  log = (event) => console.info(JSON.stringify(event)),
  uptimeToken = process.env.WARD_FLOW_UPTIME_TOKEN,
  buildId = releaseBuildId(process.env.RAILWAY_GIT_COMMIT_SHA),
}) {
  const sharedHandler = sharedStore
    ? createSharedHandler({
        config,
        store: sharedStore,
        authenticate,
        readBody,
        verifierUnavailable: VerifierUnavailableError,
        verifierRateLimited: /** @type {any} */ (VerifierRateLimitedError),
        log,
      })
    : null;
  const database = databaseHealth(sharedStore);
  /** `meta.clientAddress` comes from `listen()`; it keys the sign-in check limit. */
  return async (request, meta = {}) => {
    const path = new URL(request.url).pathname;
    if (path.startsWith("/v1/workspace") && sharedHandler) return sharedHandler(request, meta);
    const requestId = randomUUID();
    const startedAt = performance.now();
    const route = path.startsWith("/v1/workspace")
      ? "workspace"
      : path === "/readyz"
        ? "readiness"
        : path === "/healthz"
          ? "liveness"
          : "unknown";
    const origin = request.headers.get("origin");
    const headers = { "cache-control": "no-store", "x-content-type-options": "nosniff", "x-request-id": requestId };
    const respond = (status, value, outcome = "completed", extraHeaders = {}) => {
      try {
        // Closed metadata vocabulary only: never log tokens, owner IDs, URL query strings,
        // request payloads, error messages or an arbitrary exception object.
        log({
          event: "ward_backend_request",
          requestId,
          route,
          method: ["GET", "HEAD", "POST", "OPTIONS"].includes(request.method) ? request.method : "OTHER",
          status,
          outcome,
          durationMs: Math.round(performance.now() - startedAt),
        });
      } catch {
        // Optional diagnostics must not alter the API result.
      }
      if (status === 204) return new Response(null, { status, headers: { ...headers, ...extraHeaders } });
      if (request.method === "HEAD") {
        const length = Buffer.byteLength(JSON.stringify(value));
        return new Response(null, {
          status,
          headers: {
            "content-type": "application/json",
            "content-length": String(length),
            ...headers,
            ...extraHeaders,
          },
        });
      }
      return Response.json(value, { status, headers: { ...headers, ...extraHeaders } });
    };
    if (origin && origin !== config.origin) return respond(403, { error: "Origin not allowed" }, "origin_denied");
    if (origin) {
      headers["access-control-allow-origin"] = origin;
      headers["access-control-expose-headers"] = "X-Request-ID";
      headers.vary = "Origin";
    }
    // Shared routes with the shared workspace switched off: still logged, with a request ID.
    if (route === "workspace") return respond(503, { error: "Shared workspace is not configured" }, "not_configured");
    // Always 200 while the process runs, so a database outage does not fail Railway's health check
    // and restart a healthy server; the uptime workflow reads `database` instead.
    // Audit P177: only the uptime monitor, holding the shared token, sees the database answer.
    if (path === "/healthz") {
      if (request.method !== "GET" && request.method !== "HEAD")
        return respond(405, { error: "Method not allowed" }, "refused", { allow: "GET, HEAD" });
      const tokenOk = uptimeTokenMatches(uptimeToken, request.headers.get(UPTIME_TOKEN_HEADER));
      const databaseStatus = tokenOk ? await database() : undefined;
      return respond(
        200,
        uptimeTokenMatches(uptimeToken, request.headers.get(UPTIME_TOKEN_HEADER))
          ? {
              service: "ward-flow-backend",
              database: databaseStatus,
              ...(await healthDetail(sharedStore, databaseStatus)),
              // D-338: when the overnight sweep last ran and whether it succeeded, so the uptime
              // workflow can fail when it fails or goes quiet. Before the first run: the start time.
              sweep: { lastSweepAt: sweepHeartbeat.lastSweepAt, lastSweepOk: sweepHeartbeat.lastSweepOk },
              ...(buildId ? { build: buildId } : {}),
            }
          : { service: "ward-flow-backend", status: "ok", ...(buildId ? { build: buildId } : {}) },
      );
    }
    if (path !== "/readyz") return respond(404, { error: "Not found" });
    if (request.method === "OPTIONS" && origin)
      return respond(204, null, "preflight", {
        "access-control-allow-methods": "GET, OPTIONS",
        "access-control-allow-headers": "Authorization, Content-Type",
        "access-control-max-age": "600",
      });
    // L9: refuse unsupported methods (including HEAD) on /readyz before sign-in verification.
    if (request.method !== "GET")
      return respond(405, { error: "Method not allowed" }, "refused", { allow: "GET, OPTIONS" });
    try {
      await authenticate(request.headers.get("authorization"), { clientAddress: meta.clientAddress });
    } catch (error) {
      if (error instanceof VerifierRateLimitedError)
        return respond(429, { error: "Too many sign-in checks; try again shortly" }, "rate_limited", {
          "retry-after": "60",
        });
      if (error instanceof VerifierUnavailableError)
        return respond(503, { error: "Sign-in verification unavailable; try again shortly" }, "verifier_unavailable");
      return respond(401, { code: "auth-denied", error: "Sign in with the authorised account" }, "auth_denied");
    }
    try {
      if (sharedStore) await sharedStore.ready();
      return respond(200, sharedStore ? { database: "ready" } : {});
    } catch {
      return respond(503, { error: "Database unavailable" }, "storage_unavailable");
    }
  };
}

/**
 * The address sign-in checks are limited by. Proxy headers are read only when the socket peer is a
 * listed trusted proxy, or "*" is explicitly listed after verifying proxy-only ingress that
 * overwrites forwarded client headers and prevents direct access. Then X-Real-IP is used, else the last
 * X-Forwarded-For entry (the one a proxy appends). Otherwise the socket's own address, so a direct
 * client cannot choose its limit address.
 */
export function clientAddress(incoming, trustedProxyAddresses = []) {
  const socketAddress = (incoming.socket?.remoteAddress || "unknown").replace(/^::ffff:/i, "");
  if (!trustedProxyAddresses.includes("*") && !trustedProxyAddresses.includes(socketAddress))
    return socketAddress.slice(0, 64);
  const realIp = incoming.headers["x-real-ip"];
  const forwarded = incoming.headers["x-forwarded-for"];
  const last = typeof forwarded === "string" ? (forwarded.split(",").at(-1)?.trim() ?? "") : "";
  return ((typeof realIp === "string" && realIp.trim()) || last || socketAddress).slice(0, 64);
}

/**
 * Up to 256 open connections. A client must finish its headers within 5 seconds and its whole
 * request within 15, so a handful of slow or idle connections cannot hold every slot.
 */
export const MAX_CONNECTIONS = 256;
/** Replies smaller than this are sent as they are; compressing them saves almost nothing. */
export const GZIP_MIN_BYTES = 1024;
export const HEADERS_TIMEOUT_MS = 5_000;
/**
 * Audit BE-01: one overall deadline for a handler, below the 15 second socket and browser limits.
 * A command that is still running then gets a "not confirmed saved" 503 the desk can retry, rather
 * than a dropped connection. Receipts make retrying the same command ID safe.
 */
export const HANDLER_DEADLINE_MS = 12_000;
/** Audit BE-02: the Fetch standard cannot build a Request for TRACE, TRACK or CONNECT. */
const ALLOWED_METHODS = "GET, HEAD, POST, OPTIONS";

/** True when Accept-Encoding lists gzip without `q=0`, which means "not acceptable". */
export function acceptsGzip(header) {
  return String(header ?? "")
    .split(",")
    .some((part) => {
      const [name, ...params] = part
        .toLowerCase()
        .split(";")
        .map((piece) => piece.trim());
      const quality = params.find((param) => param.startsWith("q="));
      return name === "gzip" && (quality === undefined || Number(quality.slice(2)) > 0);
    });
}

/**
 * The reply when a handler passes its deadline. Closed fields only, and CORS headers for the
 * configured origin so the browser can read the message.
 * @param {import("node:http").IncomingMessage} incoming
 * @param {{ origin?: string | null }} config
 */
function deadlineResponse(incoming, config) {
  /** @type {Record<string, string>} */
  const headers = { "cache-control": "no-store", "x-content-type-options": "nosniff" };
  const origin = incoming.headers.origin;
  if (origin && config.origin && origin === config.origin) {
    headers["access-control-allow-origin"] = origin;
    headers.vary = "Origin";
  }
  const error =
    incoming.method === "POST"
      ? "Database unavailable; this change is not confirmed saved. Retry the same command ID."
      : "Database unavailable; try again shortly";
  return Response.json({ error }, { status: 503, headers });
}

export function listen(handler, config, { deadlineMs = HANDLER_DEADLINE_MS } = {}) {
  const server = createServer(
    { maxHeaderSize: 20_480, requestTimeout: 15_000, headersTimeout: HEADERS_TIMEOUT_MS },
    async (incoming, outgoing) => {
      if (!ALLOWED_METHODS.split(", ").includes(incoming.method ?? "")) {
        outgoing.writeHead(405, { ...BACKEND_SECURITY_HEADERS, allow: ALLOWED_METHODS, "cache-control": "no-store" });
        outgoing.end();
        return;
      }
      /** @type {ReturnType<typeof setTimeout> | undefined} */
      let timer;
      try {
        const request = new Request(`http://backend${incoming.url}`, {
          method: incoming.method,
          headers: /** @type {HeadersInit} */ (/** @type {unknown} */ (incoming.headers)),
          ...(["GET", "HEAD"].includes(incoming.method ?? "")
            ? {}
            : { body: /** @type {BodyInit} */ (/** @type {unknown} */ (Readable.toWeb(incoming))), duplex: "half" }),
        });
        // Whichever settles first is the only reply. The race keeps a handler that finishes or
        // fails later from writing a second response or raising an unhandled rejection.
        const response = await Promise.race([
          handler(request, {
            clientAddress: clientAddress(incoming, config.trustedProxyAddresses),
          }),
          new Promise((resolve) => {
            timer = setTimeout(() => {
              logFailure({
                event: "ward_backend_deadline_exceeded",
                method: incoming.method,
                route: loggableRoute(incoming.url),
              });
              resolve(deadlineResponse(incoming, config));
            }, deadlineMs);
          }),
        ]);
        clearTimeout(timer);
        const headers = Object.fromEntries(response.headers);
        if (incoming.method === "HEAD") {
          if (headers["content-length"] !== undefined) {
            await response.body?.cancel();
          } else {
            const body = Buffer.from(await response.arrayBuffer());
            if (body.length) headers["content-length"] = String(body.length);
          }
          outgoing.writeHead(response.status, { ...BACKEND_SECURITY_HEADERS, ...headers });
          outgoing.end();
          return;
        }
        const segments = /** @type {any} */ (response)[REPLY_SEGMENTS];
        const mayCompress =
          acceptsGzip(incoming.headers["accept-encoding"]) &&
          String(headers["content-type"] ?? "").startsWith("application/json");
        /** @type {Buffer} */
        let body;
        let compressed = false;
        if (mayCompress && segments && segmentLength(segments) >= GZIP_MIN_BYTES) {
          // Use the cached parts directly; consuming the full body first duplicates the board
          // for every reconnecting desk even though those uncompressed copies are never sent.
          await response.body?.cancel();
          body = await gzipSegments(segments);
          compressed = true;
        } else {
          body = Buffer.from(await response.arrayBuffer());
          if (mayCompress && body.length >= GZIP_MIN_BYTES) {
            body = await gzipAsync(body);
            compressed = true;
          }
        }
        if (compressed) {
          headers["content-encoding"] = "gzip";
          headers.vary = headers.vary ? `${headers.vary}, Accept-Encoding` : "Accept-Encoding";
        }
        if (body.length) headers["content-length"] = String(body.length);
        outgoing.writeHead(response.status, { ...BACKEND_SECURITY_HEADERS, ...headers });
        outgoing.end(body);
      } catch (error) {
        clearTimeout(timer);
        // Name and code only: a database or engine message can quote values from the request.
        const { errorName, errorCode } = errorFields(error);
        logFailure({
          event: "ward_backend_unhandled_failure",
          method: incoming.method,
          route: loggableRoute(incoming.url),
          errorName,
          errorCode,
        });
        if (!outgoing.headersSent)
          outgoing.writeHead(500, { ...BACKEND_SECURITY_HEADERS, "cache-control": "no-store" });
        outgoing.end();
      }
    },
  );
  server.maxConnections = MAX_CONNECTIONS;
  server.setTimeout(15_000, (socket) => socket.destroy());
  return server.listen(config.port, config.host);
}

/**
 * Audit PS-15: the store keeps the board, the archive count and the scoped replies in this process
 * only (postgres.mjs). A second replica stays correct, because every cache is checked against the
 * workspace row's revision before use, but it reads the whole board until it warms up and doubles
 * database traffic. Ward Flow is meant to run as one replica; on Railway, where each replica has
 * its own RAILWAY_REPLICA_ID, this says so once at startup. Closed fields only.
 */
export function processCacheNotice(env = process.env, log = (event) => console.info(JSON.stringify(event))) {
  if (!env.RAILWAY_REPLICA_ID) return false;
  log({ event: "ward_backend_process_cache_notice", caches: "per_process", expectedReplicas: 1 });
  return true;
}

/** D-338: the last sweep's time and outcome, in memory only; reported on the token-protected /healthz. */
export const sweepHeartbeat = {
  lastSweepAt: /** @type {string | null} */ (null),
  lastSweepOk: /** @type {boolean | null} */ (null),
};

/** One phone-push re-check. A failure is logged with closed diagnostic fields, never exception text. */
export async function sweepPush(sharedStore, log = logFailure) {
  try {
    await sharedStore.sweepPush();
  } catch (error) {
    log({ event: "ward_backend_push_sweep_failure", ...errorFields(error) });
  }
}

/** Re-entry lock so a slow sweep cannot pile up overlapping database work on the same store. */
const activeSweeps = new WeakSet();

/**
 * The five-minute sweep. X1b-5 (Josh, 14 Nov 2026, D-221 item 7): late notices that are due are
 * raised whether or not push is on; then, where push is on, the act-now list is re-checked, since
 * time alone can turn a row red. A failure in one never stops the other.
 */
export async function sweep(sharedStore, log = logFailure, now = () => Date.now()) {
  if (sharedStore && typeof sharedStore === "object") {
    if (activeSweeps.has(sharedStore)) return false;
    activeSweeps.add(sharedStore);
  }
  try {
    let ok = true;
    try {
      await sharedStore.sweepLateNotices();
    } catch (error) {
      ok = false;
      log({ event: "ward_backend_late_notice_sweep_failure", ...errorFields(error) });
    }
    if (sharedStore.pushEnabled) await sweepPush(sharedStore, (event) => ((ok = false), log(event)));
    sweepHeartbeat.lastSweepAt = new Date(now()).toISOString();
    sweepHeartbeat.lastSweepOk = ok;
    return true;
  } finally {
    if (sharedStore && typeof sharedStore === "object") activeSweeps.delete(sharedStore);
  }
}

/**
 * @param {any} server
 * @param {{ end(): Promise<unknown> } | undefined} pool
 * @param {Pick<NodeJS.EventEmitter, "once"> & Partial<Pick<NodeJS.EventEmitter, "on">> & { exitCode?: number | string | null; exit?: (code?: number) => unknown }} [signals] `process`, or an emitter in tests.
 */
export function registerShutdown(server, pool, signals = process) {
  let shutdown;
  const close = () => {
    shutdown ??= (async () => {
      try {
        await /** @type {Promise<void>} */ (
          new Promise((resolve, reject) => {
            server.close((error) => {
              if (error && error.code !== "ERR_SERVER_NOT_RUNNING") reject(error);
              else resolve();
            });
          })
        );
      } finally {
        await pool?.end();
      }
    })().catch(() => {
      console.error("Backend shutdown unavailable");
      signals.exitCode = 1;
    });
    return shutdown;
  };
  signals.once("SIGINT", close);
  signals.once("SIGTERM", close);
  signals.on?.("unhandledRejection", (error) => {
    const { errorName, errorCode } = errorFields(error);
    logFailure({ event: "ward_backend_unhandled_rejection", errorName, errorCode });
    signals.exitCode = 1;
    const forceExit = setTimeout(() => signals.exit?.(1), 5_000);
    forceExit.unref?.();
    void close().finally(() => clearTimeout(forceExit));
  });
  signals.on?.("uncaughtException", (error) => {
    const { errorName, errorCode } = errorFields(error);
    logFailure({ event: "ward_backend_uncaught_exception", errorName, errorCode });
    signals.exitCode = 1;
    const forceExit = setTimeout(() => signals.exit?.(1), 5_000);
    forceExit.unref?.();
    void close().finally(() => clearTimeout(forceExit));
  });
  server.on("error", () => {
    console.error("Backend listener unavailable");
    signals.exitCode = 1;
    void close();
  });
  return close;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let pool;
  try {
    // Optional Sentry error reporting, off unless SENTRY_DSN is set (see error-report.mjs).
    startErrorReporting();
    const config = readConfig();
    const backend = await createBackend(config);
    pool = backend.pool;
    const { sharedStore } = backend;
    if (sharedStore) processCacheNotice();
    const server = listen(createHandler(backend), config);
    registerShutdown(server, pool);
    // Every five minutes: due late notices are raised (X1b-5), and phone push re-checks the act-now
    // list where it is on, since time alone can turn a row red.
    if (sharedStore) {
      // Until the first run, the heartbeat holds the start time, so a sweep that never finishes
      // still reads as overdue.
      sweepHeartbeat.lastSweepAt = new Date().toISOString();
      setInterval(() => {
        void sweep(sharedStore);
      }, 300_000).unref();
      void sharedStore.warm?.().catch(() => {});
    }
    server.on("listening", () => console.log("Ward Flow backend listening; authenticated readiness check required"));
  } catch {
    console.error("Backend configuration or identity unavailable");
    process.exitCode = 1;
    try {
      await pool?.end();
    } catch {
      console.error("Backend shutdown unavailable");
    }
  }
}
