#!/usr/bin/env node
/**
 * Runs `tests/ward-shared-mode.spec.ts`: Ward Flow's shared mode in a real browser, against a real
 * local backend (`backend/ward-flow`) and a real local PostgreSQL, with nothing hosted.
 *
 *   WARD_E2E_DATABASE_URL=postgresql://postgres@127.0.0.1:5432/postgres node tests/support/ward-shared-mode-run.mjs
 *
 * WARD_E2E_DATABASE_URL is an ADMINISTRATOR URL for a throwaway loopback cluster (CI's postgres:16
 * service, or one started by hand). This creates its own database on it, migrates it with the
 * backend's own migration and runtime-role SQL, and drops it at the end. Extra arguments go to
 * `playwright test`; the full gate requires every registered desktop and phone case exactly once.
 *
 * What is real: the browser, `next build` / `next start`, the backend's HTTP handler, workspace store, engine and
 * runtime-role check, its Supabase token verifier (signatures checked against published keys), and
 * PostgreSQL. What is not: Supabase Auth itself. A small fake (below) signs ES256 tokens the verifier
 * accepts. The backend reaches it through the verifier's own `fetch` seam, and the browser through a
 * route the spec adds for the approved Supabase origin only (that origin is fixed in the client
 * code and its CSP, so a real request there must never leave this machine). Synthetic accounts only.
 *
 * `scripts/run-playwright.mjs` cannot run this: it builds the offline demo with shared mode off. A
 * production build uses an ephemeral HTTPS proxy for the loopback API; no TLS policy is weakened.
 */
import { spawn } from "node:child_process";
import { journeyRunVerdict } from "../../scripts/ward-flow/journey-run-verdict.mjs";
import { sharedModeCases } from "../../scripts/ward-flow/browser-run-contract.mjs";
import {
  createSharedApiTlsProxy,
  sharedModeEnvironment,
  sharedNextCommands,
  waitForChild,
} from "../../scripts/ward-flow/shared-mode-support.mjs";
import { generateKeyPairSync, randomBytes, randomUUID, sign, verify } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import http from "node:http";
import { createRequire } from "node:module";
import net from "node:net";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  appName,
  circularProjectPortRange,
  isReservedDevPort,
  localProjectId,
  stableProjectPort,
} from "../../src/lib/local-server-utils.mjs";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const backendRoot = path.join(projectRoot, "backend/ward-flow");
const backendRequire = createRequire(path.join(backendRoot, "package.json"));
const backend = (file) => import(pathToFileURL(path.join(backendRoot, file)).href);
const { Pool } = backendRequire("pg");

/** The one Supabase project the backend and the browser accept (backend/ward-flow/supabase-config.mjs). */
const SUPABASE_ORIGIN = "https://zakzoemeedfepxcstsou.supabase.co";
const PUBLISHABLE_KEY = "sb_publishable_wardflow_e2e_synthetic";
const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]"]);

const adminUrl = process.env.WARD_E2E_DATABASE_URL;
if (!adminUrl || !LOOPBACK.has(new URL(adminUrl).hostname)) {
  console.error("WARD_E2E_DATABASE_URL must name an administrator on a throwaway loopback PostgreSQL server.");
  process.exit(2);
}

/** Two synthetic coordinator desks. Both are bootstrap statewide coordinators (WARD_COORDINATOR_USER_IDS). */
const accounts = ["one", "two"].map((name) => ({
  id: randomUUID(),
  email: `e2e.coordinator.${name}@example.invalid`,
  password: randomBytes(18).toString("base64url"),
}));

/**
 * One synthetic desk per other role (audit R18). They are not bootstrap coordinators: each holds one
 * membership, granted below through the store's own `grantAccess` by the first coordinator, so the
 * server works out each desk's role and place exactly as it would for a real grant.
 */
const ROLE_DESKS = [
  { role: "ward", scope: { kind: "ward", unitIds: ["rph-adult-secure"] } },
  { role: "ed", scope: { kind: "ed", edId: "fsh-ed" } },
  { role: "bed_manager", scope: { kind: "site", siteCode: "RPH" } },
  { role: "officer", scope: { kind: "jobs", service: "North Metro" } },
  { role: "executive", scope: { kind: "statewide" } },
].map((desk) => ({
  ...desk,
  id: randomUUID(),
  email: `e2e.${desk.role.replace("_", "-")}@example.invalid`,
  password: randomBytes(18).toString("base64url"),
}));
/** Every synthetic sign-in the fake service knows. */
const everyAccount = [...accounts, ...ROLE_DESKS];

const cleanups = [];
async function cleanup() {
  for (const step of cleanups.reverse().splice(0)) {
    try {
      await step();
    } catch (error) {
      console.error(`[shared-mode] cleanup warning: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}
for (const signal of ["SIGINT", "SIGTERM"])
  process.once(signal, () => void cleanup().finally(() => process.exit(signal === "SIGINT" ? 130 : 143)));

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const { port } = /** @type {net.AddressInfo} */ (server.address());
      server.close(() => resolve(port));
    });
  });
}

/** A port in this checkout's managed range, so `/api/local-project-id` reports a safe local origin. */
async function freeProjectPort(excluded = []) {
  const taken = (port) =>
    new Promise((resolve) => {
      const socket = net.createConnection({ host: "127.0.0.1", port });
      socket.once("connect", () => (socket.destroy(), resolve(true)));
      socket.once("error", () => resolve(false));
    });
  for (const port of circularProjectPortRange(stableProjectPort(projectRoot)))
    if (!excluded.includes(port) && !isReservedDevPort(port) && !(await taken(port))) return port;
  throw new Error("No free port in this checkout's managed range.");
}

/**
 * The fake Supabase Auth: password sign-in, refresh, `/user`, logout and the published key list,
 * which is all `ward-supabase-auth.ts` and `supabase-auth.mjs` call. Tokens carry the claims the
 * backend verifier checks (issuer, audience, role, expiry, session id and sign-in time).
 */
function startFakeAuth() {
  const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const kid = `e2e-${randomUUID()}`;
  const jwk = { ...publicKey.export({ format: "jwk" }), kid, alg: "ES256", use: "sig" };
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const refreshTokens = new Map();
  // A refresh rotates tokens inside the same sign-in, as Supabase does. Changing its identity
  // here would falsely turn reload recovery into a different-session privacy refusal.
  const issue = (account, session = { id: randomUUID(), startedAt: Math.floor(Date.now() / 1000) }) => {
    const now = Math.floor(Date.now() / 1000);
    const head = `${encode({ alg: "ES256", kid, typ: "JWT" })}.${encode({
      iss: `${SUPABASE_ORIGIN}/auth/v1`,
      sub: account.id,
      aud: "authenticated",
      role: "authenticated",
      email: account.email,
      iat: now,
      exp: now + 3600,
      session_id: session.id,
      aal: "aal1",
      amr: [{ method: "password", timestamp: session.startedAt }],
    })}`;
    const signature = sign("sha256", Buffer.from(head), { key: privateKey, dsaEncoding: "ieee-p1363" });
    const refresh = randomBytes(24).toString("base64url");
    refreshTokens.set(refresh, { account, session });
    return {
      access_token: `${head}.${signature.toString("base64url")}`,
      token_type: "bearer",
      expires_in: 3600,
      refresh_token: refresh,
      user: { id: account.id, email: account.email },
    };
  };
  /** The account a bearer token names, when this fake signed it and it has not expired. */
  const bearer = (header) => {
    const [head, claims, signature] = (header ?? "").replace(/^Bearer /, "").split(".");
    if (!signature) return null;
    const signedHere = verify(
      "sha256",
      Buffer.from(`${head}.${claims}`),
      { key: publicKey, dsaEncoding: "ieee-p1363" },
      Buffer.from(signature, "base64url"),
    );
    const { sub, exp } = JSON.parse(Buffer.from(claims, "base64url").toString("utf8"));
    return signedHere && exp > Date.now() / 1000 ? (everyAccount.find((account) => account.id === sub) ?? null) : null;
  };
  const server = http.createServer(async (request, response) => {
    const url = new URL(request.url ?? "/", "http://fake-auth");
    let body = "";
    for await (const chunk of request) body += chunk;
    const send = (status, value) => {
      response.writeHead(status, {
        "access-control-allow-origin": "*",
        "access-control-allow-headers": "apikey, authorization, content-type",
        "access-control-allow-methods": "GET, POST, PUT, OPTIONS",
        "cache-control": "no-store",
        ...(value === undefined ? {} : { "content-type": "application/json" }),
      });
      response.end(value === undefined ? undefined : JSON.stringify(value));
    };
    if (request.method === "OPTIONS") return send(204);
    if (request.headers.apikey !== PUBLISHABLE_KEY && url.pathname !== "/auth/v1/.well-known/jwks.json")
      return send(401, { message: "Invalid API key" });
    const input = body ? JSON.parse(body) : {};
    if (url.pathname === "/auth/v1/.well-known/jwks.json") return send(200, { keys: [jwk] });
    if (url.pathname === "/auth/v1/token" && request.method === "POST") {
      const grant = url.searchParams.get("grant_type");
      const held = grant === "refresh_token" ? refreshTokens.get(input.refresh_token) : undefined;
      const account =
        grant === "password"
          ? everyAccount.find((candidate) => candidate.email === input.email && candidate.password === input.password)
          : grant === "refresh_token"
            ? held?.account
            : undefined;
      if (grant === "refresh_token") refreshTokens.delete(input.refresh_token);
      return account ? send(200, issue(account, held?.session)) : send(400, { error: "invalid_grant" });
    }
    const account = bearer(request.headers.authorization);
    if (url.pathname === "/auth/v1/user" && request.method === "GET")
      return account ? send(200, { id: account.id, email: account.email }) : send(401, { message: "Unauthorised" });
    if (url.pathname === "/auth/v1/logout" && request.method === "POST") return send(204);
    return send(404, { message: "Not found" });
  });
  return new Promise((resolve) =>
    server.listen(0, "127.0.0.1", () => {
      const { port } = /** @type {net.AddressInfo} */ (server.address());
      cleanups.push(() => new Promise((done) => server.close(() => done(undefined))));
      resolve(`http://127.0.0.1:${port}`);
    }),
  );
}

/** A fresh database on the administrator's cluster, migrated by the backend's own SQL. */
async function createDatabase() {
  const name = `wardflow_e2e_${randomBytes(6).toString("hex")}`;
  const admin = new Pool({ connectionString: adminUrl, max: 1 });
  await admin.query(`CREATE DATABASE ${name}`);
  cleanups.push(async () => {
    await admin.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
    await admin.end();
  });
  const target = new URL(adminUrl);
  target.pathname = `/${name}`;
  const owner = new Pool({ connectionString: target.href, max: 1 });
  try {
    const { migratePortablePostgres } = await backend("migrate-postgres.mjs");
    await migratePortablePostgres(owner);
  } finally {
    await owner.end();
  }
  // The runtime role logs in through the cluster's own (trust) authentication; the URL still
  // needs a password to pass the backend's validator, so it gets a fresh meaningless one.
  const runtime = new URL(target.href);
  runtime.username = "wardflow_backend";
  Reflect.set(runtime, "password", `e2e-${randomBytes(12).toString("hex")}`);
  return runtime.href;
}

/** The shared engine, bundled into this run's folder exactly as build-engine.mjs bundles it. */
async function buildEngine(runRoot) {
  const outfile = path.join(runRoot, "engine.mjs");
  await backendRequire("esbuild").build({
    entryPoints: [path.join(backendRoot, "engine.ts")],
    outfile,
    bundle: true,
    platform: "node",
    format: "esm",
    target: "node22",
    tsconfig: path.join(projectRoot, "tsconfig.json"),
    logLevel: "warning",
  });
  return pathToFileURL(outfile).href;
}

/** The scripted demo hour (10:42, `NOW_ANCHOR`), in minutes after a Perth midnight. */
const SCRIPTED_MINUTE = 10 * 60 + 42;

/**
 * The real engine, except a new world's clock starts at the scripted 10:42 and runs in real time from
 * there, as it did before D-150. D-150 puts the signed-in site on real Perth time, so the seeded
 * board would otherwise depend on the hour CI runs: from five hours into each shift until it ends,
 * every seeded ward has already confirmed its beds this shift, and the journeys that ask a ward to
 * confirm find no ward to ask. This changes only this run's throwaway world; production is unchanged.
 */
function pinnedClockEngine(engine) {
  return {
    ...engine,
    seedWorld(at) {
      // A Perth midnight is a multiple of a whole day after 16:00 UTC (Perth is UTC+8 all year).
      const perthDay = Math.floor((at.getTime() + 8 * 3_600_000) / 86_400_000) * 86_400_000 - 8 * 3_600_000;
      const world = engine.seedWorld(new Date(perthDay + SCRIPTED_MINUTE * 60_000));
      return {
        ...world,
        dayZero: new Date(at.getTime() - SCRIPTED_MINUTE * 60_000).toISOString(),
        startedAt: at.toISOString(),
      };
    },
  };
}

/** backend/ward-flow/server.mjs's own startup, with the local seams its tests use. */
async function startBackend({ databaseUrl, authOrigin, appOrigin, engineUrl }) {
  const [{ readConfig }, { createBackend }, { createHandler, listen }, { createSupabaseAuthenticator }] =
    await Promise.all([
      backend("config.mjs"),
      backend("providers.mjs"),
      backend("server.mjs"),
      backend("supabase-auth.mjs"),
    ]);
  const { verifyPortableRuntimeRole } = await backend("portable-postgres.mjs");
  const port = await freePort();
  const config = readConfig({
    PORT: String(port),
    HOST: "127.0.0.1",
    WARD_ALLOWED_ORIGIN: appOrigin,
    WARD_SHARED_ENABLED: "true",
    WARD_WORKSPACE_ID: randomUUID(),
    WARD_DATABASE_PROVIDER: "postgres",
    WARD_POSTGRES_DATABASE_URL: databaseUrl,
    WARD_COORDINATOR_USER_IDS: accounts.map((account) => account.id).join(","),
    WARD_SUPABASE_PROJECT_REF: "zakzoemeedfepxcstsou",
    WARD_SUPABASE_URL: SUPABASE_ORIGIN,
    WARD_SUPABASE_PUBLISHABLE_KEY: PUBLISHABLE_KEY,
  });
  const backendParts = await createBackend(config, {
    // The portable pool insists on TLS; a throwaway loopback cluster has none. The runtime-role
    // check is the real one.
    database: {
      postgres: async () => ({
        createPool: ({ connectionString }) => new Pool({ connectionString, max: 4 }),
        verifyPool: verifyPortableRuntimeRole,
      }),
    },
    // The real verifier, whose calls to the approved Supabase origin reach the fake instead.
    auth: {
      supabase: async () => (authConfig, dependencies) =>
        createSupabaseAuthenticator(authConfig, {
          ...dependencies,
          fetch: (url, init) => fetch(String(url).replace(SUPABASE_ORIGIN, authOrigin), init),
        }),
    },
    engine: () => import(engineUrl).then(pinnedClockEngine),
  });
  const store = backendParts;
  const shared = backendParts.sharedStore;
  // Give each role desk its one membership, as the first bootstrap coordinator would.
  const lead = await shared.viewer(accounts[0].id, { bootstrap: true });
  // The first read creates the workspace the memberships belong to.
  await shared.read(accounts[0].id, lead);
  for (const desk of ROLE_DESKS) {
    const granted = await shared.grantAccess(lead, {
      actorId: desk.id,
      role: desk.role,
      scope: desk.scope,
      expiresAt: new Date(Date.now() + 7 * 24 * 3_600_000),
    });
    if (granted.status !== 200)
      throw new Error(`Could not grant the ${desk.role} desk: ${granted.status} ${JSON.stringify(granted.body)}`);
  }
  const server = listen(createHandler({ ...store, log: () => {} }), config);
  cleanups.push(async () => {
    await new Promise((done) => server.close(() => done(undefined)));
    await store.pool?.end();
  });
  await new Promise((resolve) => (server.listening ? resolve(undefined) : server.once("listening", resolve)));
  return `http://127.0.0.1:${port}`;
}

/** `next build` / `next start` in shared mode, from its own build folder so it never touches the checkout's `.next`. */
async function startNext({ runId, runRoot, port, apiBaseUrl }) {
  const relativeRoot = `.next-playwright/${runId}`;
  // Same isolated tsconfig as scripts/run-playwright.mjs, so Next never edits tsconfig.json.
  writeFileSync(
    path.join(runRoot, "tsconfig.json"),
    `${JSON.stringify({ extends: "../../tsconfig.json", compilerOptions: { ignoreDeprecations: "6.0", baseUrl: "../..", paths: { "@/*": ["src/*"] } }, include: ["../../next-env.d.ts", "../../src/**/*.ts", "../../src/**/*.tsx", "dist/types/**/*.ts", "dist/dev/types/**/*.ts"] }, null, 2)}\n`,
  );
  const environment = sharedModeEnvironment(process.env, {
    relativeRoot,
    apiBaseUrl,
    authOrigin: SUPABASE_ORIGIN,
    publishableKey: PUBLISHABLE_KEY,
  });
  const commands = sharedNextCommands(path.join(projectRoot, "node_modules/next/dist/bin/next"), port);
  // Keep the event loop free: the fake auth and backend already run in this process.
  const ownProcess = (child) => {
    // Stop the whole process group (Next may fork workers), and wait until every member is gone:
    // a worker still running would write into the build folder after the cleanup below removes it.
    cleanups.push(async () => {
      if (!child.pid) return;
      const group = -(/** @type {number} */ (child.pid));
      const alive = () => {
        try {
          process.kill(group, 0);
          return true;
        } catch {
          return false;
        }
      };
      const gone = async (ms) => {
        for (const end = Date.now() + ms; alive() && Date.now() < end;)
          await new Promise((done) => setTimeout(done, 200));
        return !alive();
      };
      if (!alive()) return;
      process.kill(group, "SIGTERM");
      if (await gone(10_000)) return;
      process.kill(group, "SIGKILL");
      await gone(5_000);
    });
  };
  const build = spawn(process.execPath, commands.build, {
    cwd: projectRoot,
    env: environment,
    stdio: "inherit",
    detached: true,
    timeout: 600_000,
  });
  ownProcess(build);
  await waitForChild(build, "Shared-mode production next build");
  const child = spawn(process.execPath, commands.start, {
    cwd: projectRoot,
    detached: true,
    stdio: ["ignore", "inherit", "inherit"],
    env: environment,
  });
  ownProcess(child);
  let startupError;
  child.once("error", (error) => {
    startupError = error;
  });
  const baseUrl = `http://localhost:${port}`;
  const deadline = Date.now() + 240_000;
  while (Date.now() < deadline) {
    if (startupError) throw startupError;
    if (child.exitCode !== null || child.signalCode !== null)
      throw new Error(`next start exited early (code ${child.exitCode}).`);
    try {
      const identity = await (await fetch(`${baseUrl}/api/local-project-id`)).json();
      // Probe the compiled page as well as the checkout identity before starting the spec.
      if (
        identity.appName === appName &&
        identity.projectId === localProjectId(projectRoot) &&
        identity.localServer?.safeLocalOrigin === true &&
        (await fetch(`${baseUrl}/bedchart`)).ok
      )
        return baseUrl;
    } catch {
      // Not listening yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error("next start did not become ready within four minutes.");
}

let exitCode = 1;
try {
  const runId = `shared-mode-${process.pid}-${Date.now()}`;
  const runRoot = path.join(projectRoot, ".next-playwright", runId);
  const resultsRoot = path.join(projectRoot, "test-results", runId);
  mkdirSync(resultsRoot, { recursive: true });
  const reportFile = path.join(resultsRoot, "journeys.json");
  mkdirSync(runRoot, { recursive: true });
  cleanups.push(async () => {
    const { rmSync } = await import("node:fs");
    rmSync(runRoot, { recursive: true, force: true, maxRetries: 3 });
  });
  const nextPort = await freeProjectPort();
  // WebKit upgrades HTTP page assets under the unchanged production CSP. Serve the app over
  // TLS too, on a managed project port, so its scripts/styles and local-origin guard both work.
  const appTls = await createSharedApiTlsProxy({
    target: `http://127.0.0.1:${nextPort}`,
    runRoot,
    port: await freeProjectPort([nextPort]),
  });
  cleanups.push(
    () =>
      new Promise((done) => {
        appTls.server.closeAllConnections();
        appTls.server.close(() => done(undefined));
      }),
  );
  const appOrigin = appTls.origin;
  const [authOrigin, databaseUrl, engineUrl] = await Promise.all([
    startFakeAuth(),
    createDatabase(),
    buildEngine(runRoot),
  ]);
  const backendUrl = await startBackend({ databaseUrl, authOrigin, appOrigin, engineUrl });
  const tls = await createSharedApiTlsProxy({ target: backendUrl, runRoot });
  cleanups.push(
    () =>
      new Promise((done) => {
        tls.server.closeAllConnections();
        tls.server.close(() => done(undefined));
      }),
  );
  const apiBaseUrl = tls.origin;
  console.log(
    `[shared-mode] production HTTPS API ${apiBaseUrl}, fake auth ${authOrigin}; building and starting Next on ${appOrigin}`,
  );
  await startNext({ runId, runRoot, port: nextPort, apiBaseUrl });
  const baseUrl = appOrigin;
  // Asynchronous on purpose: the fake sign-in service and the backend live in this process, so a
  // synchronous spawn would stop them answering the browser.
  const playwright = spawn(
    process.execPath,
    [
      path.join(projectRoot, "node_modules/playwright/cli.js"),
      "test",
      "--project=ward-shared-mode",
      "--project=ward-shared-phone",
      ...process.argv.slice(2),
      "--reporter=list,json",
      `--output=${resultsRoot}/artifacts`,
    ],
    {
      cwd: projectRoot,
      stdio: "inherit",
      env: {
        ...sharedModeEnvironment(process.env, {
          relativeRoot: `.next-playwright/${runId}`,
          apiBaseUrl,
          authOrigin: SUPABASE_ORIGIN,
          publishableKey: PUBLISHABLE_KEY,
        }),
        PLAYWRIGHT_JSON_OUTPUT_FILE: reportFile,
        PLAYWRIGHT_JSON_OUTPUT_DIR: "",
        PLAYWRIGHT_BASE_URL: baseUrl,
        PLAYWRIGHT_LOCAL_CA_CERT: appTls.certificatePath,
        WARD_E2E_SUPABASE_ORIGIN: SUPABASE_ORIGIN,
        WARD_E2E_AUTH_ORIGIN: authOrigin,
        WARD_E2E_ACCOUNTS: JSON.stringify(accounts.map(({ email, password }) => ({ email, password }))),
        WARD_E2E_ROLE_ACCOUNTS: JSON.stringify(
          ROLE_DESKS.map(({ role, email, password }) => ({ role, email, password })),
        ),
      },
    },
  );
  exitCode = await new Promise((resolve) => {
    playwright.once("error", () => resolve(1));
    playwright.once("exit", (code) => resolve(code ?? 1));
  });
  let report = null;
  try {
    report = JSON.parse(readFileSync(reportFile, "utf8"));
  } catch {
    /* verdict fails closed */
  }
  const verdict = journeyRunVerdict(
    [{ label: "shared production", code: exitCode, report }],
    ["ward-shared-mode", "ward-shared-phone"],
    {
      requiredCases: sharedModeCases(),
    },
  );
  for (const problem of verdict.problems) console.error(`[shared-mode] ${problem}`);
  if (!verdict.ok) exitCode = exitCode || 1;
} catch (error) {
  console.error(`[shared-mode] ${error instanceof Error ? error.message : String(error)}`);
} finally {
  await cleanup();
}
process.exit(exitCode);
