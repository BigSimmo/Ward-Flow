#!/usr/bin/env node
// Older-Safari floor check (D-372). Parses every client script in the production build
// (.next/static) as ES2022, the newest syntax Safari and iPhone Safari 16.4 fully support. Newer
// syntax, such as the RegExp `v` flag (Safari 17), fails the parse and so fails this check.
// Playwright's WebKit is always the current engine, so the nightly WebKit runs cannot catch this.
// Limit: it checks syntax only, not newer built-in functions (for example Object.groupBy).
// Run after `next build`. Exit 0 when every file parses, 1 otherwise. Nothing leaves the machine.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { parse } from "acorn";

const ECMA_VERSION = 2022;

export function listScripts(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...listScripts(full));
    else if (name.endsWith(".js")) out.push(full);
  }
  return out;
}

export function checkSource(source) {
  try {
    parse(source, { ecmaVersion: ECMA_VERSION, sourceType: "script", allowHashBang: true });
    return null;
  } catch (scriptError) {
    try {
      parse(source, { ecmaVersion: ECMA_VERSION, sourceType: "module", allowHashBang: true });
      return null;
    } catch {
      return scriptError instanceof Error ? scriptError.message : String(scriptError);
    }
  }
}

function main() {
  const root = process.argv[2] ?? join(process.cwd(), ".next", "static");
  let files;
  try {
    files = listScripts(root);
  } catch {
    console.error(`[browser-floor] no build output at ${root}; run next build first.`);
    return 1;
  }
  if (files.length === 0) {
    console.error(`[browser-floor] no scripts under ${root}.`);
    return 1;
  }
  const failures = [];
  for (const file of files) {
    const problem = checkSource(readFileSync(file, "utf8"));
    if (problem) failures.push(`${relative(process.cwd(), file)}: ${problem}`);
  }
  if (failures.length > 0) {
    console.error(
      `[browser-floor] ${failures.length} of ${files.length} scripts use syntax newer than ES${ECMA_VERSION} (Safari 16.4):`,
    );
    for (const line of failures) console.error(`  ${line}`);
    return 1;
  }
  console.log(`[browser-floor] ok: ${files.length} scripts parse as ES${ECMA_VERSION} (Safari 16.4 floor).`);
  return 0;
}

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = main();
