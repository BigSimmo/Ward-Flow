#!/usr/bin/env node

import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// Split foreign identifiers so static repository greps do not self-match the guard list.
const FORBIDDEN_FOREIGN_REFS = [
  "sjrfecxgysuk" + "kwxsowpy",
  "rail" + "way",
];

const FORBIDDEN_MCP_KEYS = new Set([
  "bearer_token_env_var",
  "command",
  "env",
  "env_http_headers",
  "env_vars",
  "headers",
  "http_headers",
]);

function readUtf8(relPath) {
  return readFileSync(path.join(repoRoot, relPath), "utf8");
}

function validateCodexConfig(errors) {
  const rel = ".codex/config.toml";
  if (!existsSync(path.join(repoRoot, rel))) {
    errors.push(`Missing ${rel}`);
    return;
  }
  const text = readUtf8(rel);
  let currentServer = null;
  const serverProps = {};
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const header = line.match(/^\[mcp_servers\.([A-Za-z0-9_-]+)\]$/);
    if (header) {
      currentServer = header[1];
      serverProps[currentServer] = {};
      continue;
    }
    if (line.startsWith("[")) {
      currentServer = null;
      continue;
    }
    if (!currentServer) continue;
    const kv = line.match(/^([A-Za-z0-9_.-]+)\s*=\s*(.+)$/);
    if (!kv) continue;
    const [, key, val] = kv;
    if (FORBIDDEN_MCP_KEYS.has(key)) {
      errors.push(`${rel} [mcp_servers.${currentServer}] must not declare secret/command key "${key}".`);
    }
    serverProps[currentServer][key] = val;
  }

  for (const [name, props] of Object.entries(serverProps)) {
    if (props.enabled !== "false") {
      errors.push(`${rel} [mcp_servers.${name}] must keep enabled = false.`);
    }
  }
  if (!serverProps.supabase_wardflow) {
    errors.push(`${rel} must declare [mcp_servers.supabase_wardflow].`);
  }
}

function validateIsolationAndLifecycle(errors) {
  const checkedFiles = [
    ".codex/config.toml",
    ".codex/hooks.json",
    "scripts/setup-codex-cloud.sh",
    "scripts/maintain-codex-cloud.sh",
    ".agents/skills/archive/SKILL.md",
    ".agents/skills/remember/SKILL.md",
  ];

  for (const rel of checkedFiles) {
    const abs = path.join(repoRoot, rel);
    if (!existsSync(abs)) {
      errors.push(`Missing required Cloud parity file: ${rel}`);
      continue;
    }
    const content = readUtf8(rel);
    const lower = content.toLowerCase();
    for (const token of FORBIDDEN_FOREIGN_REFS) {
      if (lower.includes(token)) {
        errors.push(`${rel} contains forbidden PsychSift reference (${token}).`);
      }
    }
  }

  const hooksPath = path.join(repoRoot, ".codex/hooks.json");
  if (existsSync(hooksPath)) {
    try {
      const parsed = JSON.parse(readUtf8(".codex/hooks.json"));
      if (!parsed || typeof parsed !== "object" || typeof parsed.hooks !== "object") {
        errors.push(".codex/hooks.json must export a top-level { hooks: {} } object.");
      }
    } catch (err) {
      errors.push(`.codex/hooks.json is invalid JSON: ${err.message}`);
    }
  }

  for (const sh of ["scripts/setup-codex-cloud.sh", "scripts/maintain-codex-cloud.sh"]) {
    const abs = path.join(repoRoot, sh);
    if (!existsSync(abs)) continue;
    const text = readUtf8(sh);
    if (text.includes("SKIP_SIGNOUT_GUARD")) {
      errors.push(`${sh} must never reference or enable SKIP_SIGNOUT_GUARD.`);
    }
    if (!text.includes("WARD_SIGNOUT_FILE")) {
      errors.push(`${sh} must configure container-local WARD_SIGNOUT_FILE.`);
    }
  }
}

const errors = [];
validateCodexConfig(errors);
validateIsolationAndLifecycle(errors);

if (errors.length > 0) {
  for (const err of errors) {
    console.error(`[Ward-Flow Codex Cloud Check] FAIL: ${err}`);
  }
  process.exitCode = 1;
} else {
  console.log("[Ward-Flow Codex Cloud Check] PASS: synthetic Cloud contracts match.");
}
