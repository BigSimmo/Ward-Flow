#!/usr/bin/env node
// Keep the actual previous release's workspace client open while its backend is replaced.
// Build the current backend engine first, then use a dedicated loopback synthetic database:
// WARD_TEST_DATABASE_URL=postgresql://...@127.0.0.1/db node scripts/ward-flow/previous-release-compat.mjs <previous-release-sha>
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync, symlinkSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { setTimeout as pause } from "node:timers/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";
import * as engine from "../../backend/ward-flow/dist/engine.mjs";
import { migrate } from "../../backend/ward-flow/migrate.mjs";
import { createWorkspaceStore } from "../../backend/ward-flow/postgres.mjs";
import { createHandler } from "../../backend/ward-flow/server.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url));
const requested = process.argv[2];
assert.match(requested ?? "", /^[a-f0-9]{7,40}$/, "Provide the verified previous release commit");
const commit = execFileSync("git", ["rev-parse", "--verify", `${requested}^{commit}`], {
  cwd: root,
  encoding: "utf8",
}).trim();
const database = new URL(process.env.WARD_TEST_DATABASE_URL ?? "");
assert.equal(database.protocol, "postgresql:");
assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(database.hostname), "Use a loopback synthetic PostgreSQL");
const requireBackend = createRequire(new URL("../../backend/ward-flow/package.json", import.meta.url));
const { Pool } = requireBackend("pg");
const parent = resolve(tmpdir());
const scratch = mkdtempSync(join(parent, "ward-release-compat-"));
const pool = new Pool({ connectionString: database.href, max: 3 });
let client;

try {
  const archive = join(scratch, "previous.tar");
  execFileSync("git", ["archive", "--output", archive, commit, "src", "backend/ward-flow", "tsconfig.json"], {
    cwd: root,
  });
  execFileSync("tar", ["-xf", archive, "-C", scratch]);
  symlinkSync(join(root, "node_modules"), join(scratch, "node_modules"), "junction");
  symlinkSync(
    join(root, "backend/ward-flow/node_modules"),
    join(scratch, "backend/ward-flow/node_modules"),
    "junction",
  );
  const previousClient = join(scratch, "previous-client.mjs");
  await build({
    absWorkingDir: scratch,
    entryPoints: ["src/components/ward-management/ward-shared-client.ts"],
    outfile: previousClient,
    bundle: true,
    format: "esm",
    platform: "node",
    packages: "external",
    loader: { ".css": "empty" },
  });
  const { SharedWorkspaceClient } = await import(pathToFileURL(previousClient).href);
  const { createHandler: previousHandler } = await import(
    pathToFileURL(join(scratch, "backend/ward-flow/server.mjs")).href
  );

  await migrate(pool);
  const actorId = randomUUID();
  const sessionId = randomUUID();
  const workspaceId = randomUUID();
  const origin = "http://127.0.0.1";
  const startedAt = Date.now();
  const makeHandler = (make) =>
    make({
      config: { workspaceId, origin, coordinatorIds: [actorId], dataMode: "prototype" },
      sharedStore: createWorkspaceStore(pool, { workspaceId, engine }),
      authenticate: async (token, { session }) => {
        assert.equal(token, "Bearer synthetic-release-check");
        Object.assign(session, { startedAt, signedInAt: startedAt, sessionId });
        return actorId;
      },
      log: () => {},
    });
  let handle = makeHandler(previousHandler);
  let disconnected = false;
  let view;
  const issued = [];
  const delivered = [];
  client = new SharedWorkspaceClient({
    baseUrl: origin,
    token: async () => "synthetic-release-check",
    authenticatedActorId: () => actorId,
    commandId: () => {
      const id = randomUUID();
      issued.push(id);
      return id;
    },
    changed: (value) => {
      view = value;
    },
    fetch: async (url, options) => {
      const headers = new Headers(options.headers);
      const command = options.body && JSON.parse(options.body);
      assert.equal(headers.get("accept"), null, "The previous release still uses its original read contract");
      if (command) headers.set("origin", origin);
      if (disconnected) throw new TypeError("Synthetic loss of connection during release");
      const reply = await handle(new Request(url, { ...options, headers }));
      if (command && reply.ok) delivered.push(command.commandId);
      return reply;
    },
  });
  await client.refresh();
  assert.equal(view.status, "ready");
  const before = view.snapshot.revision;
  const units = ["rph-adult-secure", "scgh-older-adult"];
  assert.ok(units.every((unitId) => view.snapshot.payload.state.units.some(({ id }) => id === unitId)));
  disconnected = true;
  const outcomes = [];
  for (const unitId of units) {
    const result = await client.dispatch({
      type: "REQUEST_CAPACITY_REFRESH",
      role: "coordinator",
      unitId,
      now: view.snapshot.now,
    });
    assert.equal(result.status, "failed");
    assert.ok(result.confirmation, "The old app still owns a queued command");
    outcomes.push(result.confirmation);
  }
  assert.equal(view.waiting, 2);
  const queued = [...issued];
  assert.equal(queued.length, 2);
  handle = makeHandler(createHandler);
  disconnected = false;
  await client.refresh();
  const confirmed = await Promise.race([Promise.all(outcomes), pause(10_000, null, { ref: false })]);
  assert.deepEqual(
    confirmed?.map(({ status }) => status),
    ["accepted", "accepted"],
  );
  assert.deepEqual(delivered, queued, "Both pre-release command IDs are sent once and in order");
  const board = await handle(
    new Request(`${origin}/v1/workspace`, { headers: { authorization: "Bearer synthetic-release-check" } }),
  );
  assert.equal(board.status, 200);
  const { snapshot } = await board.json();
  assert.equal(snapshot.revision, before + 2, "Exactly the two pre-release queued commands were saved");
  assert.equal(view.waiting, 0);
  console.log(JSON.stringify({ previousRelease: commit, queued: 2, confirmed: 2, before, after: snapshot.revision }));
} finally {
  client?.dispose();
  await pool.end();
  if (dirname(scratch) === parent) rmSync(scratch, { recursive: true, force: true });
}
