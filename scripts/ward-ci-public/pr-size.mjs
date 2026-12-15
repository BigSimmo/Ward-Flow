#!/usr/bin/env node
/**
 * PR size check (audit M5, 15 December 2026): fails a pull request whose code change is too big to
 * review well, unless it carries the `large-pr` label.
 *
 * Code lines are additions plus deletions in files that are not exempt. A PR fails when they pass
 * MAX_CODE_LINES, or when more than MAX_CODE_FILES non-exempt files changed. Exempt (`isExempt`):
 * documentation (Markdown anywhere, and anything under `docs/` that is not a script), lockfiles,
 * generated files and test snapshots or visual baselines. The limits are a starting suggestion; the
 * owner decides the real numbers.
 *
 * The convention for the label matches `hold`: whoever adds `large-pr` says why in one PR comment,
 * for example a mechanical rename or a change that cannot be split. The check cannot read that
 * comment; review owns it.
 *
 * `.github/workflows/pr-size.yml` runs main's copy of this script (never the PR's own), reading the
 * PR's file list from the GitHub API with a read-only token. It is not a required check: making it
 * one is a branch protection setting for the owner.
 *
 *   GITHUB_TOKEN=... GITHUB_REPOSITORY=owner/repo WARD_PR_NUMBER=123 WARD_PR_LABELS='["large-pr"]' \
 *     node scripts/ward-ci-public/pr-size.mjs
 */
import { appendFileSync } from "node:fs";
import process from "node:process";
import { pathToFileURL } from "node:url";

export const MAX_CODE_LINES = 1500;
export const MAX_CODE_FILES = 50;
export const LARGE_PR_LABEL = "large-pr";
/** GitHub's pull request file listing stops at 3000 files. */
export const MAX_LISTED_FILES = 3000;

const LOCKFILES = new Set(["package-lock.json", "npm-shrinkwrap.json", "yarn.lock", "pnpm-lock.yaml"]);
// Files a script writes, never edited by hand.
const GENERATED = new Set(["scripts/ward-flow/unit-durations.json", "knip-baseline.json"]);
const SCRIPT_EXTENSION = /\.(?:[cm]?[jt]sx?|sh|py|ya?ml)$/u;

/** Why a changed file does not count toward the size, or null when it counts. */
export function exemptReason(file) {
  const path = String(file ?? "").replace(/\\/gu, "/");
  const name = path.slice(path.lastIndexOf("/") + 1);
  if (LOCKFILES.has(name)) return "lockfile";
  if (GENERATED.has(path)) return "generated";
  if (/(?:^|\/)__snapshots__\//u.test(path) || /\.snap$/u.test(path)) return "snapshot";
  if (/(?:^|\/)[^/]+-snapshots\//u.test(path) || /^tests\/visual-baselines\//u.test(path)) return "snapshot";
  if (/\.mdx?$/iu.test(path)) return "documentation";
  if (path.startsWith("docs/") && !SCRIPT_EXTENSION.test(path)) return "documentation";
  return null;
}

/**
 * Totals from the API's file entries ({ filename, additions, deletions }). A rename counts once, at
 * its new path.
 */
export function measure(entries) {
  let lines = 0;
  let files = 0;
  const exempt = { documentation: 0, lockfile: 0, generated: 0, snapshot: 0 };
  for (const entry of entries ?? []) {
    const reason = exemptReason(entry?.filename);
    if (reason) {
      exempt[reason] += 1;
      continue;
    }
    files += 1;
    lines += (Number(entry?.additions) || 0) + (Number(entry?.deletions) || 0);
  }
  return { lines, files, exempt };
}

/**
 * The verdict. `truncated` means GitHub listed fewer files than the PR changed, which only happens
 * past MAX_LISTED_FILES, so the PR is oversize whatever the listed files add up to.
 *
 * @param {{ entries: Array<{ filename: string, additions?: number, deletions?: number }>, labels?: string[], truncated?: boolean }} input
 */
export function judgeSize({ entries, labels = [], truncated = false }) {
  const size = measure(entries);
  const reasons = [];
  if (truncated) reasons.push(`more than ${MAX_LISTED_FILES} files changed, past what GitHub lists`);
  if (size.lines > MAX_CODE_LINES) reasons.push(`${size.lines} changed code lines (limit ${MAX_CODE_LINES})`);
  if (size.files > MAX_CODE_FILES) reasons.push(`${size.files} changed code files (limit ${MAX_CODE_FILES})`);
  const labelled = labels.includes(LARGE_PR_LABEL);
  return { ...size, reasons, oversize: reasons.length > 0, labelled, ok: reasons.length === 0 || labelled };
}

/** Reads the PR's labels from the workflow's JSON list. Anything unreadable counts as no labels. */
export function parseLabels(text) {
  try {
    const labels = JSON.parse(text ?? "[]");
    return Array.isArray(labels) ? labels.filter((label) => typeof label === "string") : [];
  } catch {
    return [];
  }
}

async function listFiles({ repository, prNumber, token, api = "https://api.github.com" }) {
  const entries = [];
  for (let page = 1; ; page += 1) {
    const response = await fetch(`${api}/repos/${repository}/pulls/${prNumber}/files?per_page=100&page=${page}`, {
      headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json" },
    });
    if (!response.ok) throw new Error(`${response.status} ${response.statusText} listing PR files`);
    const batch = await response.json();
    entries.push(...batch);
    if (batch.length < 100 || entries.length >= MAX_LISTED_FILES) break;
  }
  return entries;
}

function summary(verdict) {
  const { lines, files, exempt } = verdict;
  const exemptText = Object.entries(exempt)
    .filter(([, count]) => count > 0)
    .map(([kind, count]) => `${count} ${kind}`)
    .join(", ");
  return `${lines} changed code lines in ${files} code files${exemptText ? ` (not counted: ${exemptText})` : ""}`;
}

async function main() {
  const {
    GITHUB_TOKEN: token,
    GITHUB_REPOSITORY: repository,
    WARD_PR_NUMBER: prNumber,
    WARD_PR_LABELS: labelText,
    WARD_PR_CHANGED_FILES: changedText,
  } = process.env;
  if (!token || !repository || !/^\d+$/u.test(prNumber ?? "")) {
    console.error("pr-size: GITHUB_TOKEN, GITHUB_REPOSITORY and WARD_PR_NUMBER are required.");
    process.exitCode = 1;
    return;
  }
  const entries = await listFiles({ repository, prNumber, token });
  const changed = Number(changedText);
  const truncated = Number.isFinite(changed) && changed > entries.length;
  const verdict = judgeSize({ entries, labels: parseLabels(labelText), truncated });
  const line = summary(verdict);
  const stepSummary = process.env.GITHUB_STEP_SUMMARY;
  if (stepSummary) {
    try {
      appendFileSync(stepSummary, `## PR size\n\n${line}.\n\n${verdict.reasons.map((r) => `- ${r}\n`).join("")}`);
    } catch (error) {
      console.warn(`pr-size: could not write the step summary: ${error.message}`);
    }
  }
  if (!verdict.oversize) {
    console.log(`pr-size: ${line}. Within ${MAX_CODE_LINES} lines and ${MAX_CODE_FILES} files.`);
    return;
  }
  if (verdict.labelled) {
    console.log(
      `::warning title=Large PR::${line}: ${verdict.reasons.join("; ")}. Passing because it is labelled ${LARGE_PR_LABEL}; the PR should say why in one comment.`,
    );
    return;
  }
  console.error(
    `::error title=PR too big to review::${line}: ${verdict.reasons.join("; ")}. Split it into smaller PRs, ` +
      `or add the ${LARGE_PR_LABEL} label and say why in one PR comment.`,
  );
  process.exitCode = 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main().catch((error) => {
    console.error(`::error title=PR size check failed::${error.message}`);
    process.exitCode = 1;
  });
}
