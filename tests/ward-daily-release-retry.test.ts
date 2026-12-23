import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

const previous = "a".repeat(40);
const target = "b".repeat(40);
const newer = "c".repeat(40);
type Release = { id: number; tag_name: string; target_commitish: string; draft: boolean; body: string };
type State = {
  current: string;
  target: string;
  records: Release[];
  tags: Record<string, string>;
  calls: string[];
  createFailures: number;
  lostCreateAck: number;
  updateFailures: number;
  publishFailures: number;
  lostUpdateAck: number;
  lostPublishAck: number;
  listFailures: number;
  compare: string;
  compareFailures?: number;
  compareTotal?: number;
  commitTitles?: string[];
  tagLookupFailures: number;
  acceptance?: string;
  acceptanceAnswers?: string[];
  acceptanceFailures: number;
  publishTagCollision?: string;
  // Staff "What's new" lookups: an error for every contents read, or entry ids listed at the target.
  contentsError?: string;
  staffIds?: string[];
  staffEntryError?: string;
  backendDown?: boolean;
  // The pretend Perth clock (HHMM) the scheduled run reads; 6 am unless a test says otherwise.
  clock?: string;
};
const directories: string[] = [];
afterEach(() =>
  directories
    .splice(0)
    .forEach((directory) => rmSync(directory, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })),
);

// Every GitHub request is intercepted by this executable; an unknown call fails instead of
// reaching a provider. The real workflow shell, jq, files and failure propagation still execute.
const github = `#!/usr/bin/env node
const fs = require('node:fs');
const path = process.env.RELEASE_TEST_STATE;
const state = JSON.parse(fs.readFileSync(path, 'utf8'));
const args = process.argv.slice(2);
const endpoint = args.find(value => value.startsWith('repos/')) || '';
const fields = {};
for (let i = 0; i < args.length; i++) if (['-f', '-F'].includes(args[i])) {
  const at = args[++i].indexOf('=');
  const key = args[i].slice(0, at), value = args[i].slice(at + 1);
  fields[key] = value.startsWith('@') ? fs.readFileSync(value.slice(1), 'utf8') : value;
}
const method = args.includes('-X') ? args[args.indexOf('-X') + 1] : Object.keys(fields).length ? 'POST' : 'GET';
const root = 'repos/BigSimmo/Ward-Flow/';
state.calls.push(method + ' ' + endpoint);
const save = () => fs.writeFileSync(path, JSON.stringify(state));
function finish(value) { save(); if (value !== undefined) console.log(typeof value === 'string' ? value : JSON.stringify(value)); }
function fail(message) { save(); console.error(message); process.exit(1); }
function inject(key) { if (state[key] > 0) { state[key]--; fail('synthetic ' + key); } }
// Real gh refuses --slurp with --jq/-q or --template/-t before any request (gh 2.89.0).
if (args.includes('--slurp') && args.some(value => ['--jq', '-q', '--template', '-t'].includes(value)))
  fail('the --slurp option is not supported with --jq or --template');
if (!endpoint.startsWith(root)) fail('Unexpected repository or command');
const route = endpoint.slice(root.length);
if (route.startsWith('actions/workflows/')) {
  if (route.includes('head_sha=')) {
    if (!args.includes('--paginate') || !args.includes('--slurp')) fail('Acceptance history must include every page');
    inject('acceptanceFailures');
    // Answer with slurped run pages so the workflow's real jq query decides the verdict.
    const answer = state.acceptanceAnswers?.shift() || state.acceptance || 'success';
    const run = (conclusion, at, status = 'completed') =>
      ({ event: 'push', status, conclusion, updated_at: '2026-11-04T1' + at + ':00:00Z' });
    // 'rerunning': a failed run was re-run, so GitHub reports it in progress beside an older green.
    let runs = answer === 'missing' ? []
      : answer === 'ambiguous' ? [run('success', 1), run('failure', 1)]
      : answer === 'rerunning' ? [run('success', 0), run(null, 1, 'in_progress')]
      : [run('failure', 0), run(answer, 1)];
    // Honour GitHub's status filter, as the real API does.
    if (endpoint.includes('status=completed')) runs = runs.filter(item => item.status === 'completed');
    finish(runs.length ? runs.map(item => ({ workflow_runs: [item] })) : [{ workflow_runs: [] }]);
  } else finish(state.target);
}
else if (route === 'git/ref/heads/live') finish(state.current);
else if (route.startsWith('compare/')) {
  if (args.includes('.status')) finish(state.compare);
  else {
    inject('compareFailures');
    const titles = state.commitTitles || ['Merge pull request #42'];
    finish({ total_commits: state.compareTotal ?? titles.length, commits: titles.map(message => ({ commit: { message } })) });
  }
}
else if (route === 'pulls/42') finish('fix: Synthetic release entry');
else if (route.startsWith('contents/')) {
  if (state.contentsError) fail(state.contentsError);
  const entry = /whats-new\\/([^/?]+)\\.json\\?ref=/.exec(route);
  if (entry) {
    if (state.staffEntryError) fail(state.staffEntryError);
    finish({ line: 'Synthetic staff line ' + entry[1] });
  } else if (route.includes('whats-new?ref=' + state.target) && state.staffIds) finish(state.staffIds.join('\\n'));
  else finish('[]');
}
else if (route.startsWith('git/ref/tags/')) {
  inject('tagLookupFailures');
  const sha = state.tags[route.slice('git/ref/tags/'.length)];
  if (!sha) fail('gh: Not Found (HTTP 404)');
  finish(sha);
} else if (route.startsWith('commits/')) {
  const sha = state.tags[route.slice('commits/'.length)];
  if (!sha) fail('gh: No commit found for SHA (HTTP 422)');
  finish(sha);
} else if (route.startsWith('releases?') && method === 'GET') {
  inject('listFailures'); finish(args.includes('--slurp') ? [state.records] : state.records);
} else if (route.startsWith('issues?')) {
  const items = state.backendDown ? [{ number: 999 }] : [];
  finish(args.includes('length') ? String(items.length) : items);
} else if (route === 'git/refs/heads/live' && method === 'PATCH') {
  if (fields.force !== 'false') fail('Ref rewrite was requested');
  inject('updateFailures'); state.current = fields.sha; inject('lostUpdateAck'); finish({});
} else if (route === 'releases' && method === 'POST') {
  inject('createFailures');
  const record = { id: Math.max(0, ...state.records.map(item => item.id)) + 1,
    tag_name: fields.tag_name, target_commitish: fields.target_commitish,
    draft: fields.draft === 'true', body: fields.body, name: fields.name };
  state.records.push(record);
  // GitHub ignores target_commitish when the named tag already exists.
  if (!record.draft && !state.tags[record.tag_name]) state.tags[record.tag_name] = record.target_commitish;
  inject('lostCreateAck');
  finish(record);
} else if (/^releases\\/\\d+$/.test(route) && method === 'PATCH') {
  const record = state.records.find(item => item.id === Number(route.split('/')[1]));
  if (!record || fields.draft !== 'false') fail('Unexpected release publication');
  inject('publishFailures');
  if (state.publishTagCollision) state.tags[record.tag_name] = state.publishTagCollision;
  record.draft = false;
  if (!state.tags[record.tag_name]) state.tags[record.tag_name] = record.target_commitish;
  inject('lostPublishAck'); finish(record);
} else fail('Unexpected mock API route: ' + method + ' ' + route);
`;

// The shell of one named step: its `run: |` block up to the next line that is not part of it.
function runBlock(workflow: string, step: string) {
  const after = workflow.split(`      - name: ${step}\n`)[1]?.split("        run: |\n")[1];
  if (!after) throw new Error(`${step} run block not found`);
  const lines = after.split("\n");
  const end = lines.findIndex((line) => line.trim() !== "" && !line.startsWith(" ".repeat(10)));
  return (end === -1 ? lines : lines.slice(0, end)).map((line) => line.slice(10)).join("\n");
}

function harness(overrides: Partial<State> = {}) {
  const directory = mkdtempSync(join(tmpdir(), "ward-release-retry-"));
  directories.push(directory);
  const statePath = join(directory, "state.json");
  const initial: State = {
    current: previous,
    target,
    records: [{ id: 1, tag_name: "live-previous", target_commitish: previous, draft: false, body: "Previous notes" }],
    tags: { "live-previous": previous },
    calls: [],
    createFailures: 0,
    lostCreateAck: 0,
    updateFailures: 0,
    publishFailures: 0,
    lostUpdateAck: 0,
    lostPublishAck: 0,
    listFailures: 0,
    compare: "ahead",
    tagLookupFailures: 0,
    acceptanceFailures: 0,
    ...overrides,
  };
  writeFileSync(statePath, JSON.stringify(initial));
  writeFileSync(join(directory, "gh"), github, { mode: 0o700 });
  // Only the window check's own format is faked; every other `date` call reaches the real one.
  writeFileSync(
    join(directory, "date"),
    `#!/bin/sh\nif [ "$TZ $1" = "Australia/Perth +%H%M" ]; then echo "\${PRETEND_PERTH:-0600}"; else PATH="${process.env.PATH}" exec date "$@"; fi\n`,
    { mode: 0o700 },
  );
  const workflow = readFileSync(".github/workflows/daily-release.yml", "utf8");
  writeFileSync(join(directory, "release.sh"), runBlock(workflow, "Release"));
  writeFileSync(join(directory, "summary.md"), "");
  const read = (): State => JSON.parse(readFileSync(statePath, "utf8"));
  return {
    directory,
    statePath,
    read,
    change(update: Partial<State>) {
      writeFileSync(statePath, JSON.stringify({ ...read(), ...update }));
    },
    run(repository = "BigSimmo/Ward-Flow", extra: Record<string, string> = {}) {
      return spawnSync("bash", [join(directory, "release.sh")], {
        cwd: directory,
        encoding: "utf8",
        timeout: 10_000,
        env: {
          ...process.env,
          PATH: `${directory}:${process.env.PATH}`,
          REPOSITORY: repository,
          RELEASE_TEST_STATE: statePath,
          PRETEND_PERTH: initial.clock ?? "0600",
          GITHUB_STEP_SUMMARY: join(directory, "summary.md"),
          GH_TOKEN: "synthetic-offline-only",
          GITHUB_REF: "refs/heads/main",
          ...extra,
        },
      });
    },
  };
}

describe("daily release record and live-ref recovery", () => {
  it("never pairs --slurp with --jq or --template, which real gh refuses", () => {
    const h = harness();
    const fake = spawnSync(
      join(h.directory, "gh"),
      ["api", "--paginate", "--slurp", "repos/BigSimmo/Ward-Flow/releases?per_page=100", "--jq", "."],
      { encoding: "utf8", env: { ...process.env, RELEASE_TEST_STATE: h.statePath } },
    );
    expect(fake.status).not.toBe(0);
    expect(fake.stderr).toContain("--slurp option is not supported");
    const workflow = readFileSync(".github/workflows/daily-release.yml", "utf8");
    for (const line of workflow.split("\n").filter((value) => value.includes("--slurp"))) {
      expect(line).not.toMatch(/\s(--jq|-q|--template|-t)\s/u);
    }
  });

  it("evaluates the real same-SHA query across paginated attempts and events", () => {
    const workflow = readFileSync(".github/workflows/daily-release.yml", "utf8");
    const query = /acceptance="\$\(gh api [\s\S]*?\| jq -r '([\s\S]*?)'\)"/u.exec(workflow)?.[1];
    expect(query).toBeDefined();
    if (!query) throw new Error("Same-SHA acceptance query is missing");
    const green = { event: "push", status: "completed", conclusion: "success", updated_at: "2026-11-04T10:00:00Z" };
    const failed = {
      event: "schedule",
      status: "completed",
      conclusion: "failure",
      updated_at: "2026-11-04T11:00:00Z",
    };
    const judge = (pages: object[][]) => {
      const result = spawnSync("jq", ["-r", query], {
        input: JSON.stringify(pages.map((runs) => ({ workflow_runs: runs }))),
        encoding: "utf8",
      });
      expect(result.status, result.stderr).toBe(0);
      return result.stdout.trim();
    };
    expect(judge([[green], [failed]])).toBe("failure");
    expect(
      judge([[failed], [green, { ...green, event: "workflow_dispatch", updated_at: "2026-11-04T12:00:00Z" }]]),
    ).toBe("success");
    expect(judge([[green, { ...failed, conclusion: "cancelled" }]])).toBe("success");
    expect(judge([[green, { ...failed, conclusion: "action_required" }]])).toBe("action_required");
    expect(judge([[failed], [{ ...green, event: "pull_request", updated_at: "2026-11-04T12:00:00Z" }]])).toBe(
      "failure",
    );
    expect(judge([[green], [{ ...failed, updated_at: green.updated_at }]])).toBe("ambiguous");
    expect(judge([[green, { ...failed, updated_at: undefined }]])).toBe("ambiguous");
    expect(judge([[green, { ...failed, updated_at: "invalid" }]])).toBe("ambiguous");
    expect(judge([[]])).toBe("missing");
    // DP-01/R1: a re-run takes the failed run out of "completed"; an older green must not qualify.
    for (const status of ["queued", "in_progress", "waiting", "requested", "pending", undefined]) {
      expect(judge([[green], [{ ...failed, status, conclusion: null }]])).toBe("running");
    }
    expect(judge([[green, { ...failed, event: "pull_request", status: "in_progress", conclusion: null }]])).toBe(
      "success",
    );
  });

  it.each(["failure", "timed_out", "startup_failure", "missing", "ambiguous", "action_required", "rerunning"])(
    "vetoes release after %s acceptance on the same SHA",
    (acceptance) => {
      const h = harness({ acceptance });
      expect(h.run().status).not.toBe(0);
      expect(h.read().current).toBe(previous);
      expect(h.read().calls).not.toContain("PATCH repos/BigSimmo/Ward-Flow/git/refs/heads/live");
      h.change({ acceptance: "success" });
      expect(h.run().status).toBe(0);
      expect(h.read().current).toBe(target);
    },
  );

  it("fails closed when the acceptance API is unavailable", () => {
    const h = harness({ acceptanceFailures: 1 });
    expect(h.run().status).not.toBe(0);
    expect(h.read().current).toBe(previous);
    expect(h.read().calls).not.toContain("PATCH repos/BigSimmo/Ward-Flow/git/refs/heads/live");
  });

  it("checks acceptance again immediately before advancing live", () => {
    const h = harness({ acceptanceAnswers: ["success", "failure"] });
    expect(h.run().status).not.toBe(0);
    expect(h.read().current).toBe(previous);
    expect(h.read().calls).not.toContain("PATCH repos/BigSimmo/Ward-Flow/git/refs/heads/live");
  });

  it("vetoes retained draft publication after acceptance fails without replacing its notes", () => {
    const h = harness({ publishFailures: 1 });
    expect(h.run().status).not.toBe(0);
    const saved = h.read().records.find((record) => record.target_commitish === target)!;
    expect(saved.draft).toBe(true);
    h.change({ acceptance: "failure", calls: [] });
    expect(h.run().status).not.toBe(0);
    expect(h.read().records.find((record) => record.id === saved.id)).toEqual(saved);
    expect(h.read().calls).not.toContain(`PATCH repos/BigSimmo/Ward-Flow/releases/${saved.id}`);
    h.change({ acceptance: "success" });
    expect(h.run().status).toBe(0);
    expect(h.read().records.find((record) => record.id === saved.id)).toMatchObject({ body: saved.body, draft: false });
  });

  it("does not advance live when preparing its durable record fails", () => {
    const h = harness({ createFailures: 1 });
    expect(h.run().status).not.toBe(0);
    expect(h.read().current).toBe(previous);
    expect(h.run().status).toBe(0);
    expect(h.read().current).toBe(target);
    expect(h.read().records.filter((record) => record.target_commitish === target && !record.draft)).toHaveLength(1);
  });

  it("retains an unpublished draft when the fast-forward fails and reuses it on retry", () => {
    const h = harness({ updateFailures: 1 });
    expect(h.run().status).not.toBe(0);
    const draft = h.read().records.find((record) => record.target_commitish === target);
    expect(draft?.draft).toBe(true);
    expect(h.read().current).toBe(previous);
    expect(h.run().status).toBe(0);
    expect(h.read().records.find((record) => record.id === draft?.id)?.draft).toBe(false);
  });

  it("reuses the retained draft after losing its create acknowledgement", () => {
    const h = harness({ lostCreateAck: 1 });
    expect(h.run().status).not.toBe(0);
    expect(h.read().current).toBe(previous);
    const saved = h.read().records.find((record) => record.target_commitish === target)!;
    expect(saved.draft).toBe(true);
    expect(h.run().status).toBe(0);
    const records = h.read().records.filter((record) => record.target_commitish === target);
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ id: saved.id, body: saved.body, draft: false });
  });

  it("fails visibly if another writer creates a conflicting tag at publication", () => {
    const h = harness({ publishTagCollision: previous });
    const result = h.run();
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("Release tag points at another commit");
    expect(result.stdout).not.toContain("Published the retained release record");
    expect(h.read().current).toBe(target);
    expect(h.read().tags[`live-${target}`]).toBe(previous);
    expect(h.read().records.find((record) => record.target_commitish === target)?.draft).toBe(false);
  });

  it.each(["publishFailures", "lostUpdateAck", "lostPublishAck"] as const)(
    "repairs %s without replacing notes or creating another record",
    (failure) => {
      const h = harness({ [failure]: 1 });
      expect(h.run().status).not.toBe(0);
      expect(h.read().current).toBe(target);
      const saved = h.read().records.find((record) => record.target_commitish === target)!;
      expect(saved).toBeDefined();
      expect(h.run().status).toBe(0);
      const records = h.read().records.filter((record) => record.target_commitish === target);
      expect(records).toHaveLength(1);
      expect(records[0]).toMatchObject({ id: saved.id, body: saved.body, draft: false });
      const moves = h.read().calls.filter((call) => call === "PATCH repos/BigSimmo/Ward-Flow/git/refs/heads/live");
      expect(moves).toHaveLength(1);
    },
  );

  it("finishes the current live record before considering a newer CI target", () => {
    const h = harness({ publishFailures: 1 });
    expect(h.run().status).not.toBe(0);
    h.change({ target: newer, calls: [] });
    expect(h.run().status).toBe(0);
    const calls = h.read().calls;
    const publication = calls.indexOf("PATCH repos/BigSimmo/Ward-Flow/releases/2");
    const selection = calls.findIndex((call) => call.includes("event=push"));
    expect(publication).toBeGreaterThanOrEqual(0);
    expect(publication).toBeLessThan(selection);
    expect(h.read().records.filter((record) => !record.draft)).toHaveLength(3);
  });

  it("fails visibly for a legacy missing record instead of claiming nothing needs releasing", () => {
    const h = harness({ current: target });
    const result = h.run();
    expect(result.status).not.toBe(0);
    expect(result.stderr).toMatch(/record|notes|recover/i);
    expect(h.read().records).toHaveLength(1);
  });

  it("releases from an unrecorded live commit only when a person asks for it", () => {
    const h = harness({ current: previous, records: [], tags: {} });
    expect(h.run().status).not.toBe(0);
    expect(h.read().current).toBe(previous);
    expect(h.run("BigSimmo/Ward-Flow", { ACCEPT_UNRECORDED_LIVE: "true" }).status).toBe(0);
    expect(h.read().current).toBe(target);
    expect(h.read().records.filter((record) => record.target_commitish === target && !record.draft)).toHaveLength(1);
  });

  it("does not treat an API listing failure as an absent record", () => {
    const h = harness({ listFailures: 1 });
    expect(h.run().status).not.toBe(0);
    expect(h.read().current).toBe(previous);
    expect(h.read().records).toHaveLength(1);
  });

  it.each(["wrong-target", "wrong-tag"])("validates a retained %s before moving live", (kind) => {
    const h = harness();
    const state = h.read();
    h.change({
      records: [
        ...state.records,
        {
          id: 2,
          tag_name: `live-${target}`,
          target_commitish: kind === "wrong-target" ? previous : target,
          draft: true,
          body: `Saved notes\n<!-- ward-flow-release-base: ${previous} -->`,
        },
      ],
      tags: kind === "wrong-tag" ? { ...state.tags, [`live-${target}`]: previous } : state.tags,
    });
    expect(h.run().status).not.toBe(0);
    expect(h.read().current).toBe(previous);
    expect(h.read().calls).not.toContain("PATCH repos/BigSimmo/Ward-Flow/git/refs/heads/live");
  });

  it("refuses a retained draft prepared from another live base", () => {
    const h = harness();
    const state = h.read();
    h.change({
      records: [
        ...state.records,
        {
          id: 2,
          tag_name: `live-${target}`,
          target_commitish: target,
          draft: true,
          body: `Saved notes\n<!-- ward-flow-release-base: ${newer} -->`,
        },
      ],
    });
    const result = h.run();
    expect(result.status).not.toBe(0);
    expect(result.stderr).toMatch(/different base/);
    expect(h.read().current).toBe(previous);
    expect(h.read().calls).not.toContain("PATCH repos/BigSimmo/Ward-Flow/git/refs/heads/live");
  });

  it("fails closed on a tag lookup error instead of treating it as a new tag", () => {
    const h = harness({ tagLookupFailures: 1 });
    expect(h.run().status).not.toBe(0);
    expect(h.read().current).toBe(previous);
    expect(h.read().records).toHaveLength(1);
  });

  it("refuses a tag pointing elsewhere and a target that is not ahead", () => {
    const h = harness({ tags: { "live-previous": previous, [`live-${target}`]: previous } });
    expect(h.run().status).not.toBe(0);
    expect(h.read().current).toBe(previous);
    h.change({ tags: { "live-previous": previous }, compare: "behind" });
    expect(h.run().status).not.toBe(0);
    expect(h.read().current).toBe(previous);
  });

  it("keeps a completed existing release unchanged and refuses another repository", () => {
    const h = harness({ current: previous, target: previous });
    expect(h.run().status).toBe(0);
    expect(h.read().records).toHaveLength(1);
    h.change({ calls: [] });
    expect(h.run("BigSimmo/Other").status).not.toBe(0);
    expect(h.read().calls).toEqual([]);
  });

  // Audit M80 (10 Nov 2026): GitHub can start the 6 am schedule twice, or a "release now" can follow
  // it. The second run must find live already released and change nothing.
  it("changes nothing when a second run follows a finished release", () => {
    const h = harness({ current: previous, target });
    expect(h.run().status).toBe(0);
    const after = h.read();
    expect(after.current).toBe(target);
    h.change({ calls: [] });
    const again = h.run();
    expect(again.status).toBe(0);
    expect(again.stdout).toContain(`Live and its published record are already at ${target}.`);
    expect(h.read().records).toEqual(after.records);
    expect(h.read().calls.filter((call) => !call.startsWith("GET "))).toEqual([]);
  });

  // CB-2 (front-end audit, 5 Nov 2026): after a rollback live sits behind main, and main still holds
  // the bad commit. While WARD_RELEASE_PAUSED is set, no run may move live forward again.
  it("holds a rolled-back live while releases are paused, on the schedule and by hand", () => {
    const h = harness({ current: previous, target });
    const scheduled = h.run("BigSimmo/Ward-Flow", { RELEASE_PAUSED: "true", EVENT_NAME: "schedule" });
    expect(scheduled.status).toBe(0);
    expect(scheduled.stdout).toContain("Releases are paused");
    expect(h.read().calls).toEqual([]);
    expect(h.read().current).toBe(previous);

    const byHand = h.run("BigSimmo/Ward-Flow", { RELEASE_PAUSED: "yes", EVENT_NAME: "workflow_dispatch" });
    expect(byHand.status).not.toBe(0);
    expect(byHand.stderr).toContain("Releases are paused");
    expect(h.read().calls).toEqual([]);
    expect(h.read().current).toBe(previous);
  });

  // Audit L3-6 (Josh's yes, 1 Dec 2026): a paused 6 am run says so, for the daily reminder job.
  it("marks a paused 6 am run so the owner is reminded that day", () => {
    const h = harness({ current: previous, target });
    const output = join(h.directory, "paused-out");
    const scheduled = h.run("BigSimmo/Ward-Flow", {
      RELEASE_PAUSED: "true",
      EVENT_NAME: "schedule",
      GITHUB_OUTPUT: output,
    });
    expect(scheduled.status).toBe(0);
    expect(readFileSync(output, "utf8")).toContain("paused=true");
    expect(readFileSync(".github/workflows/daily-release.yml", "utf8")).toMatch(
      /remind-paused:[\s\S]*needs\.release\.outputs\.paused == 'true'/u,
    );
  });

  // Audit L3-3 (Josh's yes, 1 Dec 2026): only main's own workflow file may move live.
  it.each(["0530", "0600", "0730"])("lets a scheduled release run at %s Perth", (clock) => {
    const h = harness({ clock });
    expect(h.run(undefined, { EVENT_NAME: "schedule" }).status).toBe(0);
    expect(h.read().current).toBe(target);
  });

  it.each(["0529", "0731", "0809", "1740", "0005"])(
    "stops a scheduled release at %s Perth and says so, while release now still works",
    (clock) => {
      const h = harness({ clock });
      const late = h.run(undefined, { EVENT_NAME: "schedule" });
      expect(late.status).not.toBe(0);
      expect(late.stderr).toContain(`started at ${clock.slice(0, 2)}:${clock.slice(2)} Perth, outside 5:30-7:30 am`);
      expect(h.read().current).toBe(previous);
      expect(h.read().calls).toEqual([]);
      expect(h.run(undefined, { EVENT_NAME: "workflow_dispatch" }).status).toBe(0);
      expect(h.read().current).toBe(target);
    },
  );

  it("refuses a release dispatched from any branch but main", () => {
    const h = harness({ current: previous, target });
    const elsewhere = h.run("BigSimmo/Ward-Flow", { EVENT_NAME: "workflow_dispatch", GITHUB_REF: "refs/heads/other" });
    expect(elsewhere.status).not.toBe(0);
    expect(elsewhere.stderr).toContain("Releases run only from main");
    expect(h.read().calls).toEqual([]);
    expect(h.read().current).toBe(previous);
  });

  it("releases as usual once the pause is cleared", () => {
    const h = harness({ current: previous, target });
    expect(h.run("BigSimmo/Ward-Flow", { RELEASE_PAUSED: "false", EVENT_NAME: "schedule" }).status).toBe(0);
    expect(h.read().current).toBe(target);
    const h2 = harness({ current: previous, target });
    expect(h2.run("BigSimmo/Ward-Flow", { RELEASE_PAUSED: "", EVENT_NAME: "schedule" }).status).toBe(0);
    expect(h2.read().current).toBe(target);
  });

  // Release notes are best effort: a gap in them warns on the run and never blocks the release.
  it("releases with full notes and no warning when every commit and PR is read", () => {
    const h = harness();
    const result = h.run();
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).not.toContain("::warning::");
    expect(h.read().records.at(-1)?.body).toContain("- fix: Synthetic release entry (#42)");
  });

  it("warns when the compare API truncated the commit list, and still releases", () => {
    const h = harness({ compareTotal: 400 });
    const result = h.run();
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain("::warning::Release notes read only 1 of 400 commits since live");
    expect(h.read().current).toBe(target);
    expect(h.read().records.at(-1)?.body).toContain("(#42)");
  });

  it("warns for a PR number whose lookup fails, keeps the rest, and still releases", () => {
    const h = harness({ commitTitles: ["Merge pull request #42", "Synthetic tidy (#43)"] });
    const result = h.run();
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain("::warning::#43 is left out of the release notes");
    expect(result.stdout).not.toContain("::warning::#42");
    expect(h.read().current).toBe(target);
    expect(h.read().records.at(-1)?.body).toContain("(#42)");
  });

  // F-50 (D-121): the staff "What's new" lookups treat only a 404 as absence.
  it("releases quietly when the staff entries folder is absent (HTTP 404)", () => {
    const h = harness({ contentsError: "gh: Not Found (HTTP 404)" });
    const result = h.run();
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).not.toContain("::warning::");
    expect(h.read().current).toBe(target);
  });

  it("fails before moving live when a staff entries lookup hits a real GitHub error", () => {
    const h = harness({ contentsError: "gh: Server Error (HTTP 502)" });
    const result = h.run();
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("HTTP 502");
    expect(h.read().current).toBe(previous);
  });

  it("adds new staff lines, and fails before moving live when one cannot be read", () => {
    const ok = harness({ staffIds: ["entry-a"] });
    const okResult = ok.run();
    expect(okResult.status, okResult.stderr).toBe(0);
    expect(ok.read().records.at(-1)?.body).toContain("- Synthetic staff line entry-a");

    const h = harness({ staffIds: ["entry-a"], staffEntryError: "gh: Server Error (HTTP 500)" });
    const result = h.run();
    expect(result.status).not.toBe(0);
    expect(h.read().current).toBe(previous);
  });

  it("warns when the commit list cannot be read, and still releases", () => {
    const h = harness({ compareFailures: 1 });
    const result = h.run();
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain("::warning::Could not read the commits since live");
    expect(h.read().current).toBe(target);
  });

  it("leaves the reason for a refusal where the notice can quote it, and keeps the exit code", () => {
    const refused = harness({ acceptance: "failure" });
    const output = join(refused.directory, "output.txt");
    const failed = refused.run(undefined, { EVENT_NAME: "schedule", GITHUB_OUTPUT: output });
    expect(failed.status).toBe(1);
    expect(failed.stderr).toContain("release vetoed");
    expect(readFileSync(output, "utf8")).toMatch(
      /^reason<<WARD_RELEASE_REASON\n[\s\S]*is failure; release vetoed\.\n[\s\S]*WARD_RELEASE_REASON\n$/u,
    );
    expect(refused.read().current).toBe(previous);

    const released = harness();
    const done = released.run(undefined, { EVENT_NAME: "schedule", GITHUB_OUTPUT: join(released.directory, "out") });
    expect(done.status).toBe(0);
    expect(released.read().current).toBe(target);
  });
});

// The notice step, run with a stand-in `gh` that only records its calls: no provider is reached.
describe("daily release notice when the 6 am run does not release", () => {
  const workflow = readFileSync(".github/workflows/daily-release.yml", "utf8");
  function notice(openIssue: string, extra: Record<string, string> = {}) {
    const directory = mkdtempSync(join(tmpdir(), "ward-release-notice-"));
    directories.push(directory);
    const log = join(directory, "gh.log");
    writeFileSync(log, "");
    writeFileSync(
      join(directory, "gh"),
      `#!/usr/bin/env bash
printf '%s\\n' "$*" >> "$GH_LOG"
if [ -n "\${GH_FAIL:-}" ] && [[ "$*" == "$GH_FAIL"* ]]; then echo "synthetic gh failure" >&2; exit 1; fi
if [ "$1 $2" = "issue list" ]; then printf '%s' "$OPEN_ISSUE"; fi
`,
      { mode: 0o700 },
    );
    writeFileSync(join(directory, "notice.sh"), runBlock(workflow, "Open or update the release-blocked issue"));
    const result = spawnSync("bash", [join(directory, "notice.sh")], {
      cwd: directory,
      encoding: "utf8",
      timeout: 10_000,
      env: {
        ...process.env,
        PATH: `${directory}:${process.env.PATH}`,
        GH_TOKEN: "synthetic-offline-only",
        GH_REPO: "BigSimmo/Ward-Flow",
        GH_LOG: log,
        LABEL: "release-blocked",
        OWNER: "BigSimmo",
        RESULT: "failure",
        REASON: "Latest completed acceptance on bbbb is failure; release vetoed.",
        RUN_URL: "https://github.com/BigSimmo/Ward-Flow/actions/runs/1",
        OPEN_ISSUE: openIssue,
        ...extra,
      },
    });
    return { ...result, gh: readFileSync(log, "utf8") };
  }

  it("runs only after a scheduled run whose release job did not succeed, with issue access alone", () => {
    const job = workflow.split("\n  notify:\n")[1];
    expect(job).toContain(
      "    if: ${{ always() && github.event_name == 'schedule' && needs.release.result != 'success' }}\n",
    );
    expect(job).toContain("    needs: release\n");
    expect(job).toMatch(/^ {4}permissions:\n {6}issues: write\n {4}steps:$/mu);
    // The release job itself gains no new scope.
    expect(workflow.split("\n  notify:\n")[0]).toMatch(/^ {4}permissions:\n {6}contents: write\n {4}outputs:$/mu);
  });

  it("opens one issue that @mentions the owner, with the reason and the run", () => {
    const result = notice("");
    expect(result.status).toBe(0);
    expect(result.gh.match(/^issue create/gmu)).toHaveLength(1);
    expect(result.gh).toMatch(/--title Daily release did not run: \d{4}-\d{2}-\d{2} /u);
    expect(result.gh).toContain("@BigSimmo The 6 am daily release did not move the live site");
    expect(result.gh).toContain("is failure; release vetoed.");
    expect(result.gh).toContain("https://github.com/BigSimmo/Ward-Flow/actions/runs/1");
  });

  it("adds a comment to the open issue on a later day instead of opening a second", () => {
    const result = notice("31");
    expect(result.status).toBe(0);
    expect(result.gh).toMatch(/^issue comment 31 /mu);
    expect(result.gh).not.toMatch(/issue create/u);
  });

  it("still raises a notice when the release job left no message, such as a timeout", () => {
    const result = notice("", { REASON: "", RESULT: "cancelled" });
    expect(result.status).toBe(0);
    expect(result.gh).toMatch(/^issue create/mu);
    expect(result.gh).toContain("ended as: cancelled");
    expect(result.gh).toContain("The release step left no message.");
  });

  it("fails visibly when the notice cannot be raised, and refuses another repository", () => {
    const failed = notice("", { GH_FAIL: "issue create" });
    expect(failed.status).not.toBe(0);
    expect(failed.stderr).toContain("synthetic gh failure");
    const other = notice("", { GH_REPO: "BigSimmo/Database" });
    expect(other.status).toBe(1);
    expect(other.gh).toBe("");
  });
});
