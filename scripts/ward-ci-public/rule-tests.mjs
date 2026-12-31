#!/usr/bin/env node
/**
 * Runs the quick rule tests (scripts/ward-ci-public/rule-tests.json) as one Vitest run: the early-warning
 * job "Ward Flow quick rule tests" (Josh, 31 Dec 2026). Fails closed when a listed file is missing, so a
 * renamed rule test cannot drop out of the list unnoticed. The unit shards still run every file.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

const list = JSON.parse(readFileSync(new URL("./rule-tests.json", import.meta.url), "utf8"));
const files = Array.isArray(list.files) ? list.files : [];
if (files.length === 0) {
  console.error("rule-tests.json lists no files.");
  process.exit(1);
}
const missing = files.filter((file) => !existsSync(file));
if (missing.length > 0) {
  console.error(`rule-tests.json lists missing files; update the list:\n${missing.join("\n")}`);
  process.exit(1);
}
const result = spawnSync(process.execPath, ["scripts/run-vitest.mjs", "run", "--reporter=dot", ...files], {
  stdio: "inherit",
});
process.exit(result.status ?? 1);
