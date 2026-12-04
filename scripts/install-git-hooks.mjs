#!/usr/bin/env node
/**
 * install-git-hooks — point git at the committed .githooks/ directory.
 *
 * Runs automatically from the package.json `postinstall` script, so every
 * `npm install` / `npm ci` (local, CI, and Claude web containers) self-installs
 * the pre-commit documentation sync and pre-push guards. The repo's SessionStart hook only runs on remote web
 * containers, so postinstall is the reliable cross-surface install point.
 *
 * Contract: this must NEVER fail an install. Every failure path swallows the
 * error and exits 0. It is idempotent — a no-op when the repository-local
 * core.hooksPath is already `.githooks`. It never changes global or system config.
 *
 * If a local, global or system core.hooksPath is already set to something other
 * than `.githooks`, and that directory's pre-commit and pre-push hooks already
 * run `.githooks` (or WARDFLOW_KEEP_HOOKSPATH is a truthy opt-out), the existing
 * path is left alone and a one-line notice is printed. Otherwise this still sets
 * the repository-local path to `.githooks` so the secret and patient-identifier
 * scans are guaranteed, and warns when that shadows a machine-wide hooks path.
 * A non-zero exit is not used for the unchained case, because that would break
 * `npm install`.
 */
import { execFileSync } from "node:child_process";
import { chmodSync, existsSync, readFileSync } from "node:fs";
import path from "node:path";

const HOOKS_DIR = ".githooks";
const KEEP_ENV = "WARDFLOW_KEEP_HOOKSPATH";

function git(args) {
  return execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
}

function gitConfigGet([scope, key]) {
  try {
    return git(["config", scope, "--get", key]);
  } catch {
    return "";
  }
}

function keepHooksPathRequested() {
  const value = (process.env[KEEP_ENV] ?? "").trim().toLowerCase();
  return value !== "" && value !== "0" && value !== "false" && value !== "no";
}

function resolveHooksPath(hooksPath, toplevel, gitCommonDir) {
  if (!hooksPath) return "";
  if (path.isAbsolute(hooksPath)) return hooksPath;
  const fromTop = path.resolve(toplevel, hooksPath);
  if (existsSync(fromTop)) return fromTop;
  return path.resolve(gitCommonDir, hooksPath);
}

function hookChainsToGithooks(text) {
  // A comment or stray mention of ".githooks" is not enough: require a
  // non-comment line that would actually invoke .githooks/<hook>.
  const invocation = /\.githooks\/(?:pre-commit|pre-push|\$n\b|\$\{n\}|\$\(basename)/;
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    if (invocation.test(line)) return true;
  }
  return false;
}

function dirChainsToGithooks(resolvedDir) {
  if (!resolvedDir || !existsSync(resolvedDir)) return false;
  for (const hookName of ["pre-commit", "pre-push"]) {
    const hook = path.join(resolvedDir, hookName);
    if (!existsSync(hook)) return false;
    let text;
    try {
      text = readFileSync(hook, "utf8");
    } catch {
      return false;
    }
    if (!hookChainsToGithooks(text)) return false;
  }
  return true;
}

try {
  // Only act inside a git work tree.
  let insideRepo = false;
  try {
    insideRepo = git(["rev-parse", "--is-inside-work-tree"]) === "true";
  } catch {
    insideRepo = false;
  }
  if (!insideRepo) process.exit(0);

  let toplevel = process.cwd();
  try {
    toplevel = git(["rev-parse", "--show-toplevel"]);
  } catch {
    /* keep cwd */
  }
  let gitCommonDir = path.join(toplevel, ".git");
  try {
    const raw = git(["rev-parse", "--git-common-dir"]);
    gitCommonDir = path.isAbsolute(raw) ? raw : path.resolve(toplevel, raw);
  } catch {
    /* keep default */
  }

  const local = gitConfigGet(["--local", "core.hooksPath"]);
  const global = gitConfigGet(["--global", "core.hooksPath"]);
  const system = gitConfigGet(["--system", "core.hooksPath"]);
  const existing = local || global || system;
  const existingScope = local ? "local" : global ? "global" : system ? "system" : "";
  const keepRequested = keepHooksPathRequested();
  const resolvedExisting = existing && existing !== HOOKS_DIR ? resolveHooksPath(existing, toplevel, gitCommonDir) : "";
  const chains = Boolean(resolvedExisting) && dirChainsToGithooks(resolvedExisting);
  const leaveExisting = Boolean(existing) && existing !== HOOKS_DIR && (chains || keepRequested);

  if (leaveExisting) {
    const reason = keepRequested && !chains ? `${KEEP_ENV}=${process.env[KEEP_ENV]}` : `it already runs ${HOOKS_DIR}`;
    console.log(`[install-git-hooks] leaving ${existingScope} core.hooksPath (${existing}) in place because ${reason}`);
    if (keepRequested && !chains) {
      console.warn(
        `[install-git-hooks] warning: ${existing} does not obviously run ${HOOKS_DIR}; secret and patient-identifier scans may not run`,
      );
    }
  } else if (local !== HOOKS_DIR) {
    // Set the repository-local value only. A machine-wide hooks folder that does not
    // already run .githooks is left in place, but it stops running in this repository,
    // so say so rather than overriding it silently. This keeps the scans guaranteed
    // without failing `npm install`.
    git(["config", "--local", "core.hooksPath", HOOKS_DIR]);
    console.log(`[install-git-hooks] core.hooksPath set to ${HOOKS_DIR} for this repository`);
  }

  if (!leaveExisting) {
    for (const scope of ["--global", "--system"]) {
      const outer = gitConfigGet([scope, "core.hooksPath"]);
      if (outer && outer !== HOOKS_DIR) {
        console.warn(
          `[install-git-hooks] warning: your ${scope.slice(2)} core.hooksPath (${outer}) does not run in this ` +
            `repository, because it uses ${HOOKS_DIR}. Call those hooks from ${HOOKS_DIR} if you need both.`,
        );
      }
    }
  }

  // Best-effort: ensure committed hooks are executable on POSIX (harmless on Windows),
  // including when a chaining hooks path is left in place so it can invoke them.
  for (const hookName of ["pre-commit", "pre-push"]) {
    const hook = path.join(process.cwd(), HOOKS_DIR, hookName);
    if (!existsSync(hook)) continue;
    try {
      chmodSync(hook, 0o755);
    } catch {
      /* non-fatal */
    }
  }
} catch (error) {
  // Never break `npm install` over hook setup.
  console.warn(`[install-git-hooks] skipped: ${error?.message ?? error}`);
}

process.exit(0);
