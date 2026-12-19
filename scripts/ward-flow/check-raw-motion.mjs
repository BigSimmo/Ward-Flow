/**
 * Raw-motion ratchet (item 40, 18 Dec 2026). Motion is set by role in src/app/ward-flow-v9-tokens.css:
 * --wf-t-press, --wf-t-micro, --wf-t-release, --wf-t-enter, --wf-t-exit, --wf-t-sheet, --wf-t-live and
 * --wf-ease-out, --wf-ease-in, --wf-ease-sheet. A hand-typed duration (`200ms`) or easing
 * (`cubic-bezier(...)`, `ease`, `ease-in-out`, `steps(...)`) in a transition or animation is a one-off,
 * so no file may gain one. Existing ones are baselined per file; they are not rewritten.
 *
 * Counts per file, so a file that drops its one-offs cannot donate headroom to another.
 * A new file starts at zero. A `var(--wf-t-*)` use is not counted.
 *
 *   node scripts/ward-flow/check-raw-motion.mjs                    check
 *   node scripts/ward-flow/check-raw-motion.mjs --update-baseline  lower the baseline to today (never raises)
 */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const baselinePath = join(scriptDir, "raw-motion-baseline.json");
const repo = execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" }).trim();

const SWEEP_GLOBS = ["src/components/**/*.css", "src/app/**/*.css"];
// The token layers are where motion is meant to be declared.
const TOKEN_FILES = new Set([
  "src/app/ward-flow-v9-tokens.css",
  "src/app/ckb-v2-tokens.css",
  "src/app/ward-flow-shell-tokens.module.css",
  "src/app/globals.css",
]);
const MINIMUM_FILES_SWEPT = 50;

// Only the motion properties, so a `width: 200ms`-shaped value elsewhere cannot count.
const DECLARATION =
  /(?:^|[;{\s])(transition(?:-duration|-timing-function|-delay)?|animation(?:-duration|-timing-function|-delay)?)\s*:\s*([^;{}]+)/gi;
const ONE_OFF = /(?<![\w.-])(?:\d*\.?\d+m?s)\b|cubic-bezier\(|steps\(|(?<![\w-])ease(?:-in-out|-in|-out)?(?![\w-])/gi;

function countRawMotion(css) {
  const stripped = css.replace(/\/\*[\s\S]*?\*\//g, "");
  if (stripped.includes("/*")) throw new Error("unterminated comment");
  let count = 0;
  for (const [, , value] of stripped.matchAll(DECLARATION)) {
    // A token with no fallback is the standard. A fallback or a bare value is a one-off.
    const rest = value.replace(/var\(\s*--[\w-]+\s*\)/g, " ");
    // 0s / 0ms mean "no motion" and need no token.
    const hits = (rest.match(ONE_OFF) ?? []).filter((hit) => !/^0+\.?0*m?s$/i.test(hit));
    count += hits.length;
  }
  return count;
}

const SPECIMEN =
  "/* 200ms ease */ .a { transition: opacity 200ms ease-out, transform var(--wf-t-enter) var(--wf-ease-out); } .b { animation: x var(--wf-t-live) cubic-bezier(0.2, 0, 0, 1); } .c { width: 20ms; transition: none; transition-delay: 0s; }";
// .a: 200ms + ease-out = 2; .b: cubic-bezier = 1; .c: 0.
if (countRawMotion(SPECIMEN) !== 3) {
  console.error("[raw-motion] REFUSED: the matcher failed its specimen. Fix the matcher, do not re-baseline.");
  process.exit(2);
}

const files = execFileSync("git", ["ls-files", "--", ...SWEEP_GLOBS.map((glob) => `:(glob)${glob}`)], {
  cwd: repo,
  encoding: "utf8",
})
  .split("\n")
  .filter((file) => file && !TOKEN_FILES.has(file) && !file.includes("mockup"))
  .sort();

if (files.length < MINIMUM_FILES_SWEPT) {
  console.error(`[raw-motion] REFUSED: swept only ${files.length} stylesheets; the globs are broken.`);
  process.exit(2);
}

const current = {};
for (const file of files) {
  const count = countRawMotion(readFileSync(join(repo, file), "utf8"));
  if (count > 0) current[file] = count;
}

const baseline = JSON.parse(readFileSync(baselinePath, "utf8"));
const ceilings = baseline.files ?? {};

if (process.argv.includes("--seed-baseline")) {
  writeFileSync(baselinePath, `${JSON.stringify({ ...baseline, files: current }, null, 2)}\n`);
  console.log(`[raw-motion] baseline seeded: ${Object.keys(current).length} files.`);
  process.exit(0);
}

if (process.argv.includes("--update-baseline")) {
  const next = {};
  // A file with no ceiling has a ceiling of zero, so updating can never legitimise a new one-off.
  for (const [file, count] of Object.entries(current)) {
    const ceiling = Math.min(count, ceilings[file] ?? 0);
    if (ceiling > 0) next[file] = ceiling;
  }
  writeFileSync(baselinePath, `${JSON.stringify({ ...baseline, files: next }, null, 2)}\n`);
  console.log(`[raw-motion] baseline written: ${Object.keys(next).length} files.`);
  process.exit(0);
}

const rises = Object.entries(current).filter(([file, count]) => count > (ceilings[file] ?? 0));
const total = Object.values(current).reduce((sum, count) => sum + count, 0);
if (rises.length > 0) {
  console.error(
    "[raw-motion] Hand-typed durations or easings rose. Use --wf-t-* and --wf-ease-* from src/app/ward-flow-v9-tokens.css:",
  );
  for (const [file, count] of rises) console.error(`  ${file}: ${ceilings[file] ?? 0} -> ${count}`);
  process.exit(1);
}
console.log(`[raw-motion] Swept ${files.length} stylesheets; ${total} hand-typed values left. Not risen in any file.`);
