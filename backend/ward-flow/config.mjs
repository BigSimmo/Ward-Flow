// @ts-check
import { isIP } from "node:net";
import { readPushConfig } from "./push.mjs";
import { readSupabaseIdentityConfig, readSupabaseDatabaseConfig } from "./supabase-config.mjs";
import { readPortablePostgresConfig } from "./postgres-config.mjs";
import { DEPLOYED_MINIMUM_MIGRATION, MINIMUM_RUNTIME_MIGRATION } from "./migrations.mjs";

/**
 * Database and sign-in providers. Supabase is the current provider for both (decision D-55).
 * Each entry reads and validates that provider's own settings; providers.mjs maps the same names
 * to adapters. Changing provider later means one adapter plus one entry here and there, then the
 * WARD_DATABASE_PROVIDER / WARD_AUTH_PROVIDER settings. See docs/ward-flow/DATABASE.md.
 */
export const DEFAULT_DATABASE_PROVIDER = "supabase";
export const DEFAULT_AUTH_PROVIDER = "supabase";
export const DATABASE_PROVIDERS = Object.freeze({
  supabase: readSupabaseDatabaseConfig,
  postgres: readPortablePostgresConfig,
});
export const AUTH_PROVIDERS = Object.freeze({ supabase: readSupabaseIdentityConfig });

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PLACEHOLDER_IDS = new Set([
  "00000000-0000-0000-0000-000000000000",
  "00000000-0000-4000-8000-000000000000",
  "00000000-0000-4000-8000-000000000001",
]);
/**
 * The app's one time zone: a copy of `WARD_TIME_ZONE` in `src/lib/ward-time-zone.ts`, because this
 * file is plain JavaScript run with no build step. `day-zero-rebase.test.mjs` holds the two equal.
 */
export const WARD_TIME_ZONE = "Australia/Perth";
const zoneWall = new Intl.DateTimeFormat("en-US", {
  timeZone: WARD_TIME_ZONE,
  hourCycle: "h23",
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "numeric",
  minute: "numeric",
});
/** How far the zone is ahead of UTC at a moment, from the zone's own rules (8 hours for Perth). */
function zoneOffsetMs(at) {
  const minute = Math.floor(at / 60_000) * 60_000;
  const part = Object.fromEntries(zoneWall.formatToParts(new Date(minute)).map((p) => [p.type, Number(p.value)]));
  return Date.UTC(part.year, part.month - 1, part.day, part.hour, part.minute) - minute;
}
/** Midnight at the start of a calendar day in the zone, as epoch milliseconds. */
function zoneMidnight(year, monthIndex, day) {
  const asUtc = Date.UTC(year, monthIndex, day);
  return asUtc - zoneOffsetMs(asUtc - zoneOffsetMs(asUtc));
}
const COORDINATOR_UNTIL_MAX_MS = 366 * 24 * 60 * 60_000;

/**
 * Audit L5a: whether this process is a deployed backend. Railway gives every running replica its
 * own RAILWAY_REPLICA_ID (server.mjs `processCacheNotice` reads the same setting), and any other
 * production host is expected to set NODE_ENV=production. Local runs and tests set neither.
 */
export function deployedBackend(env = process.env) {
  return Boolean(env.RAILWAY_REPLICA_ID?.trim()) || env.NODE_ENV === "production";
}

/** The oldest shared schema this process accepts: 11 when deployed, so record access stays logged. */
export function minimumMigrationFor(env = process.env) {
  return deployedBackend(env) ? DEPLOYED_MINIMUM_MIGRATION : MINIMUM_RUNTIME_MIGRATION;
}

export function readConfig(env = process.env, dependencies = {}) {
  const log = dependencies.log ?? ((event) => console.error(JSON.stringify(event)));
  const databaseProvider = env.WARD_DATABASE_PROVIDER || DEFAULT_DATABASE_PROVIDER;
  const authProvider = env.WARD_AUTH_PROVIDER || DEFAULT_AUTH_PROVIDER;
  if (!Object.hasOwn(DATABASE_PROVIDERS, databaseProvider) || !Object.hasOwn(AUTH_PROVIDERS, authProvider))
    throw new Error("Invalid provider configuration");
  const origin = env.WARD_ALLOWED_ORIGIN || null;
  if (origin) {
    const url = new URL(origin);
    if (
      url.origin !== origin ||
      !["https:", "http:"].includes(url.protocol) ||
      (url.protocol === "http:" && !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))
    )
      throw new Error("Invalid origin configuration");
  }
  const port = Number(env.PORT || 8787);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid port configuration");
  const proxyEntries = (env.WARD_TRUSTED_PROXY_ADDRESSES || "")
    .split(",")
    .map((address) => address.trim().replace(/^::ffff:/i, ""))
    .filter(Boolean);
  // A socket address is always a literal IP, so a CIDR range or host name can never match. Such an
  // entry is ignored with one startup warning (setting name only) rather than stopping startup.
  const trustedProxyAddresses = proxyEntries.filter((address) => address === "*" || isIP(address));
  if (trustedProxyAddresses.length !== proxyEntries.length)
    log({ event: "ward_backend_config_warning", setting: "WARD_TRUSTED_PROXY_ADDRESSES", outcome: "entry_ignored" });
  const shared = env.WARD_SHARED_ENABLED === "true";
  // The demonstration controls (advance clock, reset or set scenario) on the shared workspace.
  const sharedDemoEvents = env.WARD_SHARED_DEMO_EVENTS === "true";
  // D-772: ward TV accounts. Off unless this says "on": no TV role is given and one already given
  // opens nothing.
  const tvSignIn = env.WARD_TV_SIGN_IN?.trim() === "on";
  // Drill 4: a new value after each database restore, sent with every workspace read, so open tabs
  // drop the board they hold and read the restored one. Not a secret; unset sends none.
  const restoreMarker = env.WARD_RESTORE_MARKER?.trim() || null;
  if (restoreMarker !== null && !/^[A-Za-z0-9._-]{1,64}$/.test(restoreMarker))
    throw new Error("Invalid restore marker configuration");
  const dataMode = env.WARD_DATA_MODE || "prototype";
  if (dataMode !== "prototype") throw new Error("Live data mode is not commissioned in this release");
  const coordinatorIds = (env.WARD_COORDINATOR_USER_IDS || "").split(",").map((id) => id.trim().toLowerCase());
  if (coordinatorIds.some((id) => !UUID.test(id) || PLACEHOLDER_IDS.has(id)))
    throw new Error("Invalid coordinator configuration");
  // H-0057: the bootstrap coordinators stop working after this Perth date (YYYY-MM-DD, through the
  // end of that day). At most a year ahead, as for a granted role (D-80 item 8). Unset keeps them
  // working with no end, so startup warns until it is set.
  let coordinatorUntil = null;
  if (env.WARD_COORDINATOR_UNTIL) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(env.WARD_COORDINATOR_UNTIL.trim());
    const end = match ? zoneMidnight(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + 1) : NaN;
    const day = match ? new Date(end - 1 + zoneOffsetMs(end - 1)).toISOString().slice(0, 10) : "";
    if (
      day !== env.WARD_COORDINATOR_UNTIL.trim() ||
      end > (dependencies.now?.() ?? Date.now()) + COORDINATOR_UNTIL_MAX_MS
    )
      throw new Error("Invalid coordinator end date configuration");
    coordinatorUntil = end;
  } else if (shared)
    log({ event: "ward_backend_config_warning", setting: "WARD_COORDINATOR_UNTIL", outcome: "unset_no_end" });
  let postgres = null;
  if (shared) {
    // Custom stores can inject their own configuration reader alongside their runtime adapter.
    // Normal startup always uses the built-in reader and its full URL validation.
    // Own properties only: an inherited key must never stand in for a built-in reader.
    const injected = dependencies.database;
    const readDatabase =
      injected && Object.hasOwn(injected, databaseProvider)
        ? injected[databaseProvider]
        : DATABASE_PROVIDERS[databaseProvider];
    postgres = readDatabase(env);
    if (!UUID.test(env.WARD_WORKSPACE_ID ?? "") || PLACEHOLDER_IDS.has((env.WARD_WORKSPACE_ID ?? "").toLowerCase()))
      throw new Error("Invalid workspace configuration");
  }
  return {
    databaseProvider,
    authProvider,
    shared,
    sharedDemoEvents,
    tvSignIn,
    dataMode,
    coordinatorIds,
    coordinatorUntil,
    workspaceId: env.WARD_WORKSPACE_ID?.toLowerCase(),
    restoreMarker,
    postgres,
    minimumMigration: minimumMigrationFor(env),
    // Sign-in settings sit under the provider's own name, for example `config.supabase`.
    [authProvider]: AUTH_PROVIDERS[authProvider](env),
    // Phone push needs the shared workspace (subscriptions and act-now state live in PostgreSQL).
    push: shared ? readPushConfig(env, log) : null,
    origin,
    trustedProxyAddresses,
    host: env.HOST || "127.0.0.1",
    port,
  };
}

/**
 * Live workspace size thresholds (audit PS-02, H-0950, approved by Josh 26 Oct 2026). The live
 * workspace refuses every save at 8 MiB. Once it passes `WORKSPACE_PRESSURE_BYTES`, every save
 * looks for closed records to archive with the shorter `ARCHIVE_PRESSURE_AFTER_MINUTES` window
 * instead of the usual 30 days, and the operator is alerted (error report, at most once per
 * `WORKSPACE_ALERT_EVERY_MS` per server). Synthetic prototype values, not clinical settings.
 */
export const WORKSPACE_PRESSURE_BYTES = 6_291_456;
export const ARCHIVE_PRESSURE_AFTER_MINUTES = 7 * 24 * 60;
export const WORKSPACE_ALERT_EVERY_MS = 3_600_000;
/**
 * Scoped full-read replies kept per server (audit PS-05), keyed by workspace revision, workspace
 * minute and the desk's access. Each holds one scoped board, so keep this small.
 */
export const SCOPED_REPLY_CACHE_ENTRIES = 16;
