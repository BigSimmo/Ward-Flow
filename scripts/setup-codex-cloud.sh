#!/usr/bin/env bash

set -Eeuo pipefail

log() {
  printf '[ward-flow:codex-cloud:setup] %s\n' "$*"
}

fail() {
  printf '[ward-flow:codex-cloud:setup] ERROR: %s\n' "$*" >&2
  exit 1
}

repo_root="$(git rev-parse --show-toplevel 2>/dev/null)" || fail "Run this script from the Ward-Flow repository."
cd "$repo_root"
repo_root="$(pwd -P)"

expected_node_version="$(tr -d ' \t\r\n' < .node-version)"
expected_node_major="${expected_node_version%%.*}"
expected_npm_version="$(sed -n 's/.*"packageManager"[[:space:]]*:[[:space:]]*"npm@\([^"]*\)".*/\1/p' package.json | head -n 1)"
[[ -n "$expected_node_version" && -n "$expected_node_major" ]] || fail "Could not read Node version from .node-version."
[[ -n "$expected_npm_version" ]] || fail "Could not read npm version from package.json packageManager."

# Scrub deprecated lowercase npm proxy aliases before invoking npm in Cloud containers.
unset npm_config_http_proxy npm_config_https_proxy npm_config_proxy

node_satisfies_range() {
  local version="$1"
  local actual_major actual_minor actual_patch min_major min_minor min_patch
  [[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || return 1
  IFS=. read -r actual_major actual_minor actual_patch <<< "$version"
  IFS=. read -r min_major min_minor min_patch <<< "$expected_node_version"
  (( actual_major == expected_node_major )) || return 1
  (( actual_minor > min_minor )) && return 0
  (( actual_minor == min_minor )) || return 1
  (( actual_patch >= min_patch ))
}

select_node24() {
  local current_node=""
  if command -v node >/dev/null 2>&1; then
    current_node="$(node -p 'process.versions.node' 2>/dev/null || true)"
    if node_satisfies_range "$current_node"; then
      return 0
    fi
  fi

  if [[ -d "/opt/node24/bin" ]]; then
    export PATH="/opt/node24/bin:$PATH"
    hash -r
    current_node="$(node -p 'process.versions.node' 2>/dev/null || true)"
    if node_satisfies_range "$current_node"; then
      return 0
    fi
  fi

  export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
  if [[ -s "$NVM_DIR/nvm.sh" ]]; then
    # shellcheck source=/dev/null
    . "$NVM_DIR/nvm.sh"
    nvm use "$expected_node_version" >/dev/null 2>&1 || nvm install "$expected_node_version"
    nvm alias default "$expected_node_version" >/dev/null 2>&1 || true
    hash -r
    current_node="$(node -p 'process.versions.node' 2>/dev/null || true)"
    if node_satisfies_range "$current_node"; then
      return 0
    fi
  fi

  fail "Node >=${expected_node_version} <25 is required (found ${current_node:-none}); install Node 24 or configure nvm in the Cloud container."
}

select_node24

actual_npm_version="$(npm --version 2>/dev/null || true)"
if [[ "$actual_npm_version" != "$expected_npm_version" ]]; then
  log "Installing pinned npm@${expected_npm_version} (detected ${actual_npm_version:-none})."
  npm install --global "npm@${expected_npm_version}" --no-audit --no-fund
  hash -r
fi
actual_npm_version="$(npm --version 2>/dev/null || true)"
[[ "$actual_npm_version" == "$expected_npm_version" ]] ||
  fail "npm@${expected_npm_version} is required; detected ${actual_npm_version:-none}."

# Configure container-local WARD_SIGNOUT_FILE without bypassing ownership checks.
cloud_state_dir="$HOME/.ward-flow-cloud"
cloud_signout_file="$cloud_state_dir/sign-out.md"
mkdir -p "$cloud_state_dir/claims"
if [[ ! -f "$cloud_signout_file" ]]; then
  printf '# Ward Flow Cloud Container Sign-Out\n\n_Container-local isolated sign-out log._\n' > "$cloud_signout_file"
fi
export WARD_SIGNOUT_FILE="$cloud_signout_file"

node_bin_dir="$(dirname "$(command -v node)")"
profile_block_begin="# BEGIN:ward-flow-codex-cloud"
profile_block_end="# END:ward-flow-codex-cloud"
for shell_profile in "$HOME/.bashrc" "$HOME/.profile" "$HOME/.bash_profile"; do
  touch "$shell_profile"
  if command -v python3 >/dev/null 2>&1; then
    python3 - "$shell_profile" "$profile_block_begin" "$profile_block_end" "$node_bin_dir" "$cloud_signout_file" <<'PY'
import pathlib, re, sys
p = pathlib.Path(sys.argv[1])
begin, end, node_dir, signout = sys.argv[2:6]
text = p.read_text(encoding="utf-8")
block = f'{begin}\nexport PATH="{node_dir}:$PATH"\nexport WARD_SIGNOUT_FILE="{signout}"\n{end}'
pattern = re.compile(re.escape(begin) + r".*?" + re.escape(end), re.S)
if pattern.search(text):
    new_text = pattern.sub(block, text)
else:
    new_text = (text.rstrip() + "\n\n" if text.strip() else "") + block + "\n"
p.write_text(new_text, encoding="utf-8")
PY
  elif ! grep -Fq "$profile_block_begin" "$shell_profile"; then
    printf '\n%s\nexport PATH="%s:$PATH"\nexport WARD_SIGNOUT_FILE="%s"\n%s\n' \
      "$profile_block_begin" "$node_bin_dir" "$cloud_signout_file" "$profile_block_end" >> "$shell_profile"
  fi
done

log "Installing locked Node dependencies."
npm ci --include=dev --prefer-offline --no-audit --no-fund

if [[ -f "backend/ward-flow/package-lock.json" ]]; then
  log "Installing locked backend/ward-flow dependencies."
  npm --prefix backend/ward-flow ci --include=dev --prefer-offline --no-audit --no-fund
fi

node scripts/check-codex-cloud-setup.mjs
log "Ward Flow Codex Cloud setup complete (Node $(node -v), npm $(npm -v))."
