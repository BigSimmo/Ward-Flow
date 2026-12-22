# Ward Flow — local first run

<!-- last-checked: 2026-12-22 -->

_Updated 2026-10-26 - signed-in desks and the first-run tour need the role access flag locally; Documentation owns._

**Audience:** anyone opening the Ward Flow UI on their own machine (Windows, macOS or Linux).
**Product/process entry:** [`README.md`](README.md). This page is only how to boot the UI.

## Preconditions

- A checkout of `BigSimmo/Ward-Flow` on a task branch (see [`AGENTS.md`](../../AGENTS.md) for the worktree rules).
- The Node.js release pinned in [`.nvmrc`](../../.nvmrc) and [`.node-version`](../../.node-version),
  and the npm version pinned by `packageManager` in [package.json](../../package.json). With nvm, fnm or Volta, run `nvm use` (or the equivalent) in the repository root.
- Dependencies once: `npm ci`. This also installs the Git hooks.

## Boot

The same commands work in PowerShell, bash and zsh:

```sh
git status -sb
npm run ensure
```

`npm run ensure` starts or reuses this checkout's dev server and **prints the URL**. Open
`<printed-origin>/bedchart`.

### Port rules

- **Never hardcode a port** in docs, scripts or chat.
- The launcher chooses a path-stable port for this checkout and moves on if that port is busy.
- Trust only the URL `npm run ensure` prints.

## Environment for the UI

1. Copy `.env.example` to `.env.local` if you need to change anything.
2. Follow the Ward Flow and mockup comments in `.env.example`.
3. Ward Flow uses synthetic browser-local state. No Supabase, database or OpenAI credentials are needed.

### Signed-in desks and the tour

A local dev build has role access switched off, so every page opens as the whole-network
coordinator and the first-run tour never starts by itself. To try a desk the way the live site
works, open `<printed-origin>/bedchart?flags=role-access:on` once. The flag stays on in that
browser until you open `?flags=role-access:off`. Then pick a desk with **Go to a desk**. Help's
**Take the tour** replays any desk's tour at any time.

## Useful checks

```sh
node scripts/run-vitest.mjs run tests/ward-model.test.ts    # one unit test file, offline defaults
npm run lint
npm run typecheck
npm run docs:check-links                   # links and anchors in tracked Markdown
```

## Audit scripts and base URL

One-off audit and capture scripts find the app origin from:

1. `WARD_FLOW_URL`, else
2. `WARD_URL`, else
3. `PLAYWRIGHT_BASE_URL`, else
4. `scripts/ensure-local-server.mjs --print-url`.

The shared resolver accepts only an explicit loopback HTTP origin with a port and verifies
`/api/local-project-id` identifies this checkout as a safe local Ward Flow server before auditing.

```sh
npm run ensure
# bash or zsh
WARD_FLOW_URL="<printed-origin>" node scripts/ward-flow/audit-all-screens-visual.mjs
# PowerShell
$env:WARD_FLOW_URL = "<printed-origin>"; node scripts/ward-flow/audit-all-screens-visual.mjs
```

## Sign-out log

Your branch and its open pull request are your claim, so you need no sign-out line of your own.
An optional shared sign-out log records other branches' holds, and the commit hook warns about a file
another branch holds there (it blocks only with `PRECOMMIT_SIGNOUT_STRICT=1`). `WARD_SIGNOUT_FILE` selects its exact path; otherwise
`WARD_FLOW_LOGS/sign-out.md`, then `D:/Repos/ward-flow-logs/sign-out.md` on Windows or
`~/ward-flow-logs/sign-out.md` elsewhere applies. A missing log means no logged holds; claim files in its sibling `claims/` folder still count. Follow [HOW-WE-WORK §2](HOW-WE-WORK.md#2-branches-and-worktrees)
for ownership, Cloud coordination and the limited single-user exception.

## Current checkout vs base

- **Base branch:** `main` on `BigSimmo/Ward-Flow`.
- Work on a dedicated task branch created from verified `main`. Check `git branch --show-current`.
- Before quoting the current state, confirm with `git log -1` and [`STATUS.md`](STATUS.md).

## Do not use for first run

- [`START-LOCAL-CHAT.md`](START-LOCAL-CHAT.md) — kept stub. The archived chat-control procedure it pointed to was removed in the 15 Oct 2026 docs trim
- Dated notes under [`archive/dated-notes/`](../history/archive/dated-notes/README.md) — historical only
