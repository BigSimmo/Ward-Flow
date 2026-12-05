#!/usr/bin/env node
// M69 (master audit list, 10 Nov 2026): shift-change load. LOCAL ONLY, synthetic only.
// Starts the real store and HTTP handler (the `--serve` half of backend-memory-load.mjs) against a
// loopback PostgreSQL, then runs the D-111 peak: N desks polling the board the way the browser does
// (every 3 s with `since`), a few desks saving at the same time, and one "Wi-Fi came back" moment where
// every desk reads the whole board in the same second (the browser's `online` handler). It records
// read and save response times and errors, and checks that no confirmed save is lost: the board's
// revision rises by exactly the number of first-time accepted saves, and a resent command replays.
//
//   WARD_TEST_DATABASE_URL=postgresql://...@127.0.0.1:55432/db node scripts/ward-flow/shift-change-load.mjs
//     [--desks 100] [--savers 10] [--seconds 120] [--save-every 10] [--mib 1.5] [--incremental]
//     [--max-read-503s 20] [--warm-up 5] [--seed 1618] [--storms 3] [--out path.json]
//
// To compare two builds like with like, run both with the same flags, desks, seed and storm count, and
// compare the storm p50 and p95 (`reconnectStormMs`) and each storm's own figures (`reconnectStorms`):
// one storm is too noisy to compare, and a reconnect right after a save is warm or cold by timing.
//
// The database URL must be loopback (it is migrated and written to). Never point it at a hosted database.
import { fork } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const ORIGIN = "http://127.0.0.1";
const POLL_MS = 3000;
const server = fileURLToPath(new URL("./backend-memory-load.mjs", import.meta.url));

const { values } = parseArgs({
  options: {
    desks: { type: "string", default: "100" },
    savers: { type: "string", default: "10" },
    seconds: { type: "string", default: "120" },
    "save-every": { type: "string", default: "10" },
    mib: { type: "string", default: "1.5" },
    incremental: { type: "boolean", default: false },
    "max-read-503s": { type: "string", default: "20" },
    "warm-up": { type: "string", default: "0" },
    seed: { type: "string", default: "1618" },
    storms: { type: "string", default: "3" },
    out: { type: "string" },
  },
});
const url = process.env.WARD_TEST_DATABASE_URL;
if (!url || !["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname))
  throw new Error("Set WARD_TEST_DATABASE_URL to a loopback PostgreSQL reserved for synthetic data");
const desks = Number(values.desks);
const savers = Math.min(Number(values.savers), desks);
const seconds = Number(values.seconds);
const saveEveryMs = Number(values["save-every"]) * 1000;
const maxRead503s = Number(values["max-read-503s"]);
if (!Number.isSafeInteger(maxRead503s) || maxRead503s < 1) throw new Error("Invalid read 503 limit");
const warmUp = Number(values["warm-up"]);
const seed = Number(values.seed);
if (!Number.isFinite(warmUp) || warmUp < 0 || !Number.isSafeInteger(seed)) throw new Error("Invalid warm-up or seed");
const stormCount = Number(values.storms);
if (!Number.isSafeInteger(stormCount) || stormCount < 1 || stormCount > 20) throw new Error("Invalid storm count");

function seededRandom(index) {
  let state = (seed ^ Math.imul(index + 1, 0x9e3779b9)) >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

const percentile = (list, p) => {
  if (!list.length) return null;
  const sorted = [...list].sort((a, b) => a - b);
  return Math.round(sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))]);
};
const summary = (list) => ({
  n: list.length,
  p50: percentile(list, 50),
  p95: percentile(list, 95),
  p99: percentile(list, 99),
  max: percentile(list, 100),
});
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const child = fork(server, ["--serve"], {
  env: { ...process.env, WARD_MEMORY_LOAD: JSON.stringify({ desks, bytes: Number(values.mib) * 1048576 }) },
});
process.once("exit", () => {
  if (child.exitCode === null) child.kill();
});
const [first] = await once(child, "message");
const base = `http://127.0.0.1:${first.port}`;
const auth = (index) => ({ authorization: `Bearer desk-${index}`, "accept-encoding": "gzip" });

async function read(index, since, context, basis) {
  const started = performance.now();
  const query = since ? `?since=${since}${context ? `&context=${context}` : ""}${basis ? `&basis=${basis}` : ""}` : "";
  const reply = await fetch(`${base}/v1/workspace${query}`, {
    headers: { ...auth(index), ...(values.incremental ? { accept: "application/json; ward-workspace-delta=1" } : {}) },
  });
  const text = await reply.text();
  const ms = performance.now() - started;
  if (!reply.ok) throw Object.assign(new Error(`read ${reply.status}`), { ms, status: reply.status });
  const value = JSON.parse(text);
  return {
    ms,
    bytes: Buffer.byteLength(text),
    delta: Boolean(value.delta),
    basis: value.basis ?? null,
    notModified: Boolean(value.notModified),
    revision: value.snapshot?.revision ?? value.revision,
    context: value.snapshot?.accessContext ?? null,
  };
}

async function send(index, commandId, expectedRevision, unitId) {
  const started = performance.now();
  const reply = await fetch(`${base}/v1/workspace/commands`, {
    method: "POST",
    headers: { ...auth(index), "content-type": "application/json", origin: ORIGIN },
    body: JSON.stringify({
      classification: "synthetic",
      commandId,
      expectedRevision,
      reply: "revision",
      event: { type: "REQUEST_CAPACITY_REFRESH", role: "coordinator", unitId },
    }),
  });
  const body = await reply.json().catch(() => ({}));
  return { ms: performance.now() - started, status: reply.status, body };
}

const stats = {
  polls: [],
  changedPolls: [],
  changedBytes: [],
  deltas: [],
  fullReads: [],
  storm: [],
  stormEach: Array.from({ length: stormCount }, () => []),
  saves: [],
  readErrors: 0,
  read503s: 0,
  saveErrors: 0,
  conflicts: 0,
  accepted: 0,
  replays: 0,
  replayMismatches: 0,
  lastError: null,
};
const start = await read(0);
const startRevision = start.revision;
const warmed =
  warmUp > 0
    ? await Promise.all(
        Array.from({ length: desks }, async (_, index) => {
          await pause(index * 20);
          return read(index);
        }),
      )
    : [];
if (warmUp > 0) await pause(warmUp * 1000);
const units = ["rph-adult-secure"];
const until = Date.now() + seconds * 1000;
// Several reconnect storms, evenly spread, so the figure is a spread and not one noisy sample.
const startedAt = Date.now();
const stormTimes = Array.from(
  { length: stormCount },
  (_, i) => startedAt + ((i + 1) * seconds * 1000) / (stormCount + 1),
);
const endedEarly = () => stats.read503s >= maxRead503s;

async function poller(index) {
  await pause((index * POLL_MS) / desks);
  let { revision = null, context = null, basis = null } = warmed[index] ?? {};
  let fullAt = warmed[index] ? Date.now() : 0;
  let stormsDone = 0;
  while (Date.now() < until && !endedEarly()) {
    try {
      // At each storm time, every desk does what the browser's `online` handler does: read at once.
      if (stormsDone < stormCount && Date.now() >= stormTimes[stormsDone]) {
        const result = await read(index);
        stats.storm.push(result.ms);
        stats.stormEach[stormsDone].push(result.ms);
        stormsDone += 1;
        ({ revision, context, basis } = result);
        fullAt = Date.now();
      } else {
        // As the browser does: `since` every 3 s, and a whole read at least once a minute.
        const poll = revision !== null && Date.now() - fullAt < 60_000;
        const result = await read(index, poll ? revision : null, poll ? context : null, poll ? basis : null);
        (result.notModified ? stats.polls : result.delta ? stats.deltas : stats.fullReads).push(result.ms);
        if (poll && !result.notModified) {
          stats.changedPolls.push(result.ms);
          stats.changedBytes.push(result.bytes);
        }
        if (!result.notModified) {
          ({ revision, context, basis } = result);
          if (!result.delta) fullAt = Date.now();
        }
      }
    } catch (error) {
      stats.readErrors += 1;
      if (error.status === 503) stats.read503s += 1;
      stats.lastError = String(error);
    }
    await pause(POLL_MS);
  }
}

async function saver(index) {
  const random = seededRandom(index);
  await pause(random() * saveEveryMs);
  let count = 0;
  while (Date.now() < until && !endedEarly()) {
    const commandId = randomUUID();
    let revision = (await read(index).catch(() => ({ revision: null }))).revision;
    for (let attempt = 0; revision && attempt < 6 && !endedEarly(); attempt++) {
      const result = await send(index, commandId, revision, units[count % units.length]).catch((error) => ({
        ms: 0,
        status: 0,
        body: { error: String(error) },
      }));
      stats.saves.push(result.ms);
      if (result.status === 200) {
        stats.accepted += 1;
        // Every third save simulates a lost reply: the same command is resent and must replay.
        if (count % 3 === 0) {
          const again = await send(index, commandId, revision, units[count % units.length]);
          if (again.status === 200 && again.body.replayed) stats.replays += 1;
          else stats.replayMismatches += 1;
        }
        break;
      }
      if (result.status === 409) {
        stats.conflicts += 1;
        revision = (await read(index)).revision;
        continue;
      }
      stats.saveErrors += 1;
      stats.lastError = `save ${result.status} ${JSON.stringify(result.body).slice(0, 120)}`;
      // Retain the command identity and back off with a spread, as the browser does.
      await pause(500 * 2 ** attempt * (0.75 + random() / 2));
    }
    count += 1;
    await pause(saveEveryMs * (0.75 + random() / 2));
  }
}

const wall = performance.now();
await Promise.all([
  ...Array.from({ length: desks }, (_, index) => poller(index)),
  ...Array.from({ length: savers }, (_, index) => saver(index)),
]);
const elapsed = (performance.now() - wall) / 1000;
const endRevision = (await read(0)).revision;
child.send("stop");
await once(child, "exit");

const reads = stats.polls.length + stats.fullReads.length + stats.deltas.length + stats.storm.length;
const report = {
  at: new Date().toISOString(),
  desks,
  savers,
  seconds: Math.round(elapsed),
  boardTargetMiB: Number(values.mib),
  incremental: values.incremental,
  warmUp,
  seed,
  storms: stormCount,
  endedEarly: endedEarly(),
  readsPerSecond: Math.round((reads / elapsed) * 10) / 10,
  pollMs: summary(stats.polls),
  changedPollMs: summary(stats.changedPolls),
  changedPollBytes: summary(stats.changedBytes),
  deltaMs: summary(stats.deltas),
  fullReadMs: summary(stats.fullReads),
  reconnectStormMs: summary(stats.storm),
  reconnectStorms: stats.stormEach.map(summary),
  saveMs: summary(stats.saves),
  readErrors: stats.readErrors,
  read503s: stats.read503s,
  saveErrors: stats.saveErrors,
  conflictsRetried: stats.conflicts,
  acceptedSaves: stats.accepted,
  revisionRise: endRevision - startRevision,
  noSaveLost: endRevision - startRevision === stats.accepted,
  lostReplyResends: stats.replays,
  replayMismatches: stats.replayMismatches,
  lastError: stats.lastError,
};
console.log(JSON.stringify(report, null, 2));
if (values.out) writeFileSync(values.out, `${JSON.stringify(report, null, 2)}\n`);
process.exitCode = report.noSaveLost && !report.replayMismatches && !report.readErrors ? 0 : 1;
