#!/usr/bin/env bash

set -Eeuo pipefail

log() {
  printf '[ward-flow:codex-cloud:maintenance] %s\n' "$*"
}

fail() {
  printf '[ward-flow:codex-cloud:maintenance] ERROR: %s\n' "$*" >&2
  exit 1
}

repo_root="$(git rev-parse --show-toplevel 2>/dev/null)" || fail "Run this script from the Ward-Flow repository."
cd "$repo_root"
repo_root="$(pwd -P)"

unset npm_config_http_proxy npm_config_https_proxy npm_config_proxy

# Ensure container-local WARD_SIGNOUT_FILE exists without skipping ownership checks.
cloud_state_dir="$HOME/.ward-flow-cloud"
cloud_signout_file="${WARD_SIGNOUT_FILE:-$cloud_state_dir/sign-out.md}"
mkdir -p "$(dirname "$cloud_signout_file")/claims"
if [[ ! -f "$cloud_signout_file" ]]; then
  printf '# Ward Flow Cloud Container Sign-Out\n\n_Container-local isolated sign-out log._\n' > "$cloud_signout_file"
fi
export WARD_SIGNOUT_FILE="$cloud_signout_file"

export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
if [[ -s "$NVM_DIR/nvm.sh" ]]; then
  # shellcheck source=/dev/null
  . "$NVM_DIR/nvm.sh"
  nvm use "$(tr -d ' \t\r\n' < .node-version)" >/dev/null 2>&1 || true
elif [[ -d "/opt/node24/bin" ]]; then
  export PATH="/opt/node24/bin:$PATH"
fi
hash -r

if ! command -v node >/dev/null 2>&1 || ! node scripts/check-node-engine.cjs >/dev/null 2>&1; then
  log "Active Node runtime does not satisfy package.json engines; running full setup."
  exec bash scripts/setup-codex-cloud.sh
fi

expected_npm_version="$(sed -n 's/.*"packageManager"[[:space:]]*:[[:space:]]*"npm@\([^"]*\)".*/\1/p' package.json | head -n 1)"
if [[ "$(npm --version 2>/dev/null || true)" != "$expected_npm_version" ]]; then
  log "npm version mismatch; running full setup."
  exec bash scripts/setup-codex-cloud.sh
fi

if [[ ! -d node_modules ]] || ! node scripts/check-installed-lock-parity.mjs >/dev/null 2>&1; then
  log "Refreshing locked Node dependencies."
  npm ci --include=dev --prefer-offline --no-audit --no-fund
fi

if [[ -f "backend/ward-flow/package-lock.json" ]]; then
  # Reuse a cached backend only after the locked install helper verifies its stamp and contents.
  WARD_INSTALL_RESTORED=true node scripts/install-locked-dependencies.mjs --root backend/ward-flow
fi

node scripts/check-codex-cloud-setup.mjs
log "Ward Flow Codex Cloud maintenance complete."
