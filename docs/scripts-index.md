# Ward Flow scripts inventory

_Updated 2026-12-05 - hooks installer leaves a chaining machine-wide hooks path in place; Documentation owns._

Curated map of `scripts/` (186 files) and the `package.json` script surface (90 entries),
grouped by what each part protects. `package.json` is the command surface; this page says why
each group exists. `npm run docs:check-inventory` compares the two counts above exactly,
and `npm run docs:check-scripts` checks that every `npm run` named in maintained docs
still exists. Neither check proves the descriptions are current, so read the script before
relying on it.

The journey build and serve commands execute tools under `docs/ward-flow/journey/`. They are
maintained executable documentation, rather than ordinary Markdown or runtime modules. The
generic lint command and executable coverage inventory target the source/scripts roots; they
do not by themselves certify these documentation tools. Keep their explicit build/proof checks
and relative inputs/outputs with them, following [organisation changes](DOCS-SYSTEM.md#organisation-changes-and-executable-inputs).

On 18 October 2026 the tooling layer was cut from 163 files and 99 commands to the set below.
One-off audits, PsychSift and Database leftovers, and multi-agent coordination helpers that no
gate used were retired: worktree reports, merge-loss and final-merge audits, gate receipts and
the gate arbiter, PR branch sync, the flake ledger, mutation runs, fold-gate selectors, run slots
and the review server. Their history is in Git.

## Build, run and test

| Command                                                        | Script                                                                                  | Purpose                                                                                                                       |
| -------------------------------------------------------------- | --------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`, `npm run start`                                 | `dev-free-port.mjs`, `local-server-startup.mjs`                                         | Start Next.js on a free port.                                                                                                 |
| `npm run ensure`                                               | `ensure-local-server.mjs`                                                               | Start or reuse the local server and print its verified URL.                                                                   |
| `npm run build`                                                | `run-heavy.mjs`, `guard-next-build.mjs`                                                 | Production build behind the heavy-run lock and the build guard.                                                               |
| `npm run lint`, `npm run typecheck`                            | `run-heavy.mjs`                                                                         | ESLint and TypeScript behind the heavy-run lock.                                                                              |
| `npm run test`, `npm run test:focused`, `npm run test:related` | `run-vitest.mjs`, `test-focused.mjs`, `ward-flow/related-tests.mjs`                     | Unit and DOM tests: the whole suite, a focused set, or the tests related to changed files.                                    |
| `npm run test:coverage`, `npm run check:coverage-inventory`    | `check-coverage-inventory.mjs`, `coverage-contract.mjs`                                 | Coverage run, and the check that every executable file is in the coverage inventory.                                          |
| `npm run check:ward-expected-reds`                             | `check-ward-expected-reds.mjs`, `run-ward-tests.mjs`, `ward-flow/full-gate-recheck.mjs` | The CI unit shards: run the suite and compare reds with `tests/ward-expected-reds.json`.                                      |
| `npm run test:e2e` and the `test:e2e:*` lanes                  | `run-playwright.mjs`, `playwright-base-url.ts`, `playwright-browser-preflight.mjs`      | Playwright journeys, including the CI journey and release-gate lanes.                                                         |
| `npm run test:backend`                                         | the `backend/ward-flow` package                                                         | Backend build and tests.                                                                                                      |
| `npm run verify:pr-local`                                      | `verify-pr-local.mjs`                                                                   | Local pre-push readiness selected from CI scope rules; inspect the dry run for the actual local stages.                       |
| `npm run verify:cheap`                                         | the `package.json` command chain                                                        | Unconditional broad offline documentation, static, lint, typecheck and unit checks.                                           |
| `npm run test:live`                                            | `run-live-tests.mjs`                                                                    | Provider-backed live tests; refuses unless `ALLOW_PROVIDER_TESTS=true` is set for an approved run. No live tests exist today. |

Shared helpers for these runners: `owned-child.mjs` (and its Windows companion), `test-run-lock.mjs`,
`test-environment.mjs` (offline, provider-free test environment), `test-run-selection.mjs`,
`unit-test-population.mjs`, `test-evidence-identity.mjs`, `test-cache-path.mjs`, `retryable-fs.mjs`,
`child-process-result.mjs`, `npm-script-invocation.mjs`, `sensitive-text.mjs`, `run-tsx.mjs`,
`resolve-tsx-cli.mjs`, `register-server-only.mjs` and `enable-server-only-stub.mjs`. The journey
lane also uses `ward-flow/journey-run-verdict.mjs`, `ward-flow/known-journey-failures.mjs`,
`ward-flow/keep-journey-failures.mjs`, `ward-flow/journey-durations.json` and the screenshot tool
`ward-flow/shots.mjs` (with `ward-flow/shot-routes.txt` and `ward-flow/local-audit-target.mjs`).
The unit shards use `ward-flow/unit-durations.mjs`, `ward-flow/test-module-dependencies.mjs` and
`ward-flow/gate-build-flag.mjs`.

## CI

`scripts/ward-ci-public/` holds what `.github/workflows/ward-flow.yml` runs: `plan.mjs` and
`verify-plan.mjs` (which jobs a change needs), `main-reuse.mjs` (reuse a pull request's proven
result on main), `changed-checks.mjs` (format, lint, the test-deletion guard and the protected safety tests on changed files),
`check-contracts.mjs` and `check-policy-contracts.mjs` (the workflow's own contracts),
`install-chromium.mjs`, `apt-archive-cache.mjs` (the release gate's cached WebKit system packages), and
`bot-author-policy.mjs` for the bot author workflow, `pr-size.mjs` for the PR size workflow (`pr-size.yml`, audit M5: fails a PR over 1,500 changed code lines or 50 code files unless it is labelled `large-pr`; not a required check), `merge-latest-main.mjs` (merges current main
before the production build measures the phone script budget),
`main-measured.mjs` (lets the budget gate reuse main's saved measurements instead of building main again),
`identifier-scan.mjs` (runs the pre-commit secret and patient-identifier scan on a pull request's added lines, D-122) and
`rule-tests.mjs` (runs the quick rule tests listed in `rule-tests.json` as the early-warning job "Ward Flow quick rule tests", failing closed on a missing listed file; Josh, 31 Dec 2026).
`budget-raise-cap.mjs` (fails a phone limit raised more than 5 KB unless the PR's budget history records Josh's approval, D-121, and fails any limit above its hard ceiling in `script-budget-ceiling.json` with no override, audit M4).
The other workflows need no script here: `release-tag.yml` tags each CI-passed main commit
`release-YYYY-MM-DD-<short sha>`, dated in UTC by the CI run's start, not Perth (the full commit id if a different same-day commit already holds the short one), and `backend-uptime.yml` checks the hosted backend's `/healthz` every
10 minutes, signs in as the synthetic monitor account to load `/v1/workspace`, and opens an issue
for the owner when either stays down. If the monitor secret is unset or the database check is hidden for
about a day (144 runs), it also opens one "Uptime monitor not set up" issue, which closes itself when
the check is complete again (M72). `ward-flow-nightly-browsers.yml` runs the nightly image
baselines and the 834px tablet checks through `run-playwright.mjs` (front-end audit TE-01, TE-02),
and a manual run with "update baselines" writes new baselines to commit; a failed scheduled run opens
or refreshes one issue through `ward-ci-public/nightly-browsers-issue.mjs`; it also writes the
`ward-flow/skip-inventory.mjs` report to the run summary. CI also runs
`ward-flow/check-browser-floor.mjs` (nightly older-Safari syntax check, D-372: parses the built client scripts as ES2022; `npm run check:browser-floor` after a build), `check-script-budget.mjs` (phone first-load script budgets in `script-budget.json`; `npm run check:phone-budget` builds, then runs it locally),
`ward-ci-public/unit-durations-latest.mjs` (picks main's newest unit timings to balance the unit shards),
`check-knip-baseline.mjs` (`npm run check:knip`), `ward-flow/related-tests.mjs`,
`ward-flow/gate-tsc.mjs` and `ward-flow/selected-baseline-verdict.mjs`. Beside the knip ratchet,
`npm run check:knip:production` lists app files that only tests reach (advisory, never fails; the
production patterns carry `!` in `knip.json`; front-end audit CB-13).

## Safety and data safeguards

| Command or hook                                    | Script                                                                                 | Protects                                                                                                                                  |
| -------------------------------------------------- | -------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| pre-commit hook                                    | `pre-commit-checks.mjs`, `staged-source-tree.mjs`, `check-staged-docs.mjs`             | Staged secret and patient-identifier admission, sign-out ownership, changed-line checks.                                                  |
| pre-push hook, `npm run guard:push`                | `guard-push.mjs`                                                                       | Push destination identity and auto-merge ownership (no override), then format and static.                                                 |
| `npm run check:client-bundle-secrets`              | `check-client-bundle-secrets.mjs`                                                      | No API key, token or credentialed database URL in tracked client source.                                                                  |
| `npm run ward:governance:check`                    | `ward-flow/check-clinical-governance-gate.mjs`                                         | Synthetic fixture identifiers and the disclaimer source (runs in CI).                                                                     |
| `npm run check:ward-reference`                     | `ward-flow/check-ward-reference.mjs`, `ward-flow/build-reference-*.mjs`                | The generated ward reference registry still matches its source pack (runs in CI).                                                         |
| `npm run check:ward-legal-language`                | `ward-flow/check-ward-legal-language.mjs`                                              | No screen wording claims legal authority the app does not have (runs in CI).                                                              |
| `npm run check:ward-source-control-chars`          | `ward-flow/check-source-control-chars.mjs`                                             | Hidden or bidirectional control characters in source.                                                                                     |
| `npm run check:installed-lock-parity`              | `check-installed-lock-parity.mjs`, `check-node-engine.cjs`                             | Installed packages and Node match the lockfile and engine range.                                                                          |
| `npm run check:diff-integrity`                     | `check-diff-integrity.mjs`, `diff-integrity.json`                                      | A change cannot silently delete test cases or write a truncation banner.                                                                  |
| CI changed-file checks                             | `ward-flow/check-protected-safety-tests.mjs`, `ward-flow/protected-safety-tests.json`  | Named safety tests cannot lose cases or assertions without Josh's approval line (D-123).                                                  |
| CI static job                                      | `ward-flow/check-patient-identifiers.mjs`                                              | The pre-commit patient-identifier rules on a pull request's added lines, except fixture and test paths and `precommit-scan: allow` lines. |
| `npm run check:dead-code-candidate`                | `check-dead-code-candidate.mjs`                                                        | Refuses an unsafe dead-code removal unless the owner approves that run.                                                                   |
| `node scripts/ward-flow/sign-out-check.mjs <file>` | `ward-flow/sign-out-check.mjs`, `ward-flow/claim-files.mjs`, `ward-flow/logs-root.mjs` | Sign-out log clashes before editing.                                                                                                      |

The dependency audit is the `npm audit` step in `.github/workflows/dependency-audit.yml`, and the
secret history scan is the gitleaks job in `.github/workflows/ward-flow.yml`. CodeQL code scanning
is `.github/workflows/codeql.yml`, which blocks a pull request only on findings it introduces (D-128 item 7).
None of these needs a script here.

## Documents and generated indexes

`node scripts/build-help-cheat-sheets.mjs --output public/help` generates nine Markdown and
A4 print desk guides from the same typed content as in-app Help, and one A4 screen guide per
Show me around walk round in `public/help/screens/`. Add `--check` to detect drift without
writing. The builder preserves unowned documents and hand-edited output. Help links to the HTML
guides; they load only when opened and add no script to a phone page.

`npm run docs:check-links` (`check-maintained-doc-links.mjs`, `ward-flow/check-doc-links.mjs`),
`npm run docs:check-scripts` (`check-docs-script-refs.mjs`), `npm run docs:facts` and
`npm run docs:facts:write` (`doc-facts.mjs`), `npm run docs:check-index`
(`check-codebase-index-coverage.mjs`), `npm run docs:check-inventory` and `npm run docs:update`
(`update-docs-inventory.mjs`), `npm run sitemap:check` (`generate-site-map.ts`),
`npm run docs:maintain` and `npm run docs:maintain:check`
(`ward-flow/maintain-docs-and-organisation.mjs`, which also runs `check-stale-docs.mjs`), and
`npm run ward:organise:check` (`ward-flow/organisation.mjs`, `ward-flow/organisation-core.mjs`).
The pre-commit hook selects generated-document checks from staged paths and checks the index
snapshot: Ward indexes block on failure; general index checks are advisory unless strict mode is
set. CI directly checks reference-pack integrity and scope-selected owner-rulings, rules and
organisation outputs. The full `docs:maintain:check` aggregate additionally runs
`ward-flow/screen-map.mjs`, `ward-flow/mockup-manifest.mjs` and
`ward-flow/screen-verification.mjs` (using `ward-flow/screen-pairs.mjs` and the verification library).
`check-stale-docs.mjs` is a separate advisory age-and-reference report (also run in the CI static job), not a generator drift check. `check-living-docs-freshness.mjs` (`npm run docs:freshness`) is the re-check reminder for living pages (blocking locally for the operations runbook and desk guides, advisory on pull requests): it reads each page's `<!-- last-checked: YYYY-MM-DD -->` marker. The status page has a 7-day limit, the rest 14; `--annotate` adds GitHub warnings in CI, `--today` measures age against the current date instead of the HEAD commit, and `.github/workflows/docs-freshness.yml` opens a weekly `docs-stale` reminder issue. `ward-flow/merged-since.mjs` lists the pull requests merged since a date or revision, for the status page's Now section.
`ward-flow/sync-lessons.mjs` is a retired stub that only refuses; a documentation test still
checks that refusal.

## Design and product checks

`npm run check:ward-text-size` (`ward-flow/check-text-size-floor.mjs` with its baselines and
`ward-flow/font-size-inventory.mjs`), `npm run check:type-scale`, `npm run check:icon-scale`,
`npm run check:explanatory-buttons`, `npm run check:design-system-contract`
(`token-layer-divergences.mjs`), `npm run check:mockups` (`check-mockup-retirement.mjs`),
`npm run ward:test:sync:check` (`ward-flow/design-test-sync.mjs`) and
`npm run check:ward-errata-freshness`. Most are also asserted by unit tests, so the CI shards run
them. `figma-tokens.mjs` syncs design tokens with Figma (see `docs/agents/figma-sync.md`).
`check-ward-data.mjs` explains problems in the editable ward data in plain words. It has no npm
command yet because it currently reports open data problems.

## Audit and support tools

Added by the 10 November 2026 audits. None runs a provider by default; the live ones need Josh's yes each time.

| Script                                                          | Purpose                                                                                                            |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `check-live-security-headers.mjs`                               | One read-only request: the live site sends the security headers and cookie flags the code builds (M52).            |
| `ward-flow/post-release-check.mjs`                              | The read-only check after a release: deployed commit, health, headers and a synthetic sign-in (M67; `--yes-live`). |
| `ward-flow/live-schema-diff.mjs`                                | Compares a saved read-only query result from the live database with the repo's migrations and grants (M81).        |
| `ward-flow/hotspots.mjs`                                        | Ranks source files by commits times lines, to pick split targets (M142).                                           |
| `ward-flow/import-map.ts`, `ward-flow/import-map-baseline.json` | The runtime import map, cycles and screen-to-screen imports, against a baseline that may only shrink (M139).       |
| `ward-flow/mutation-sample.mjs`                                 | A small hand-picked mutation run on eligibility rules and access scope, on a copy of the checkout (M87).           |
| `ward-flow/script-size-trend.mjs`                               | Turns one CI script-size measurement into a month's rows of the phone size trend file (M85).                       |
| `ward-flow/shift-change-load.mjs`                               | Local, synthetic shift-change load against a loopback database: read and save times and no lost save (M69).        |
| `ward-flow/skip-inventory.mjs`                                  | Lists every skipped, to-do, fixme or conditional test with its reason (M137, M91); `--check` fails on none.        |
| `ward-flow/stuck-work-check.ts`                                 | Flags ageing referrals and rising refusals in one saved synthetic state (M43, M73).                                |

## Setup and maintenance

`npm run hooks:install` (`install-git-hooks.mjs`, also run on install) sets this repository's
`core.hooksPath` to `.githooks`. If a local, global or system hooks path is already set to something
else whose `pre-commit` and `pre-push` hooks already run `.githooks`, or if `WARDFLOW_KEEP_HOOKSPATH=1`
is set, it leaves that path alone and prints a notice. It never changes global or system config.
`npm run setup:codex-worktree`
(`setup-codex-worktree.mjs`, Windows Codex Desktop), `npm run check:runtime` (`check-runtime.ts`),
`npm run check:playwright-browser-revision`, `npm run ward:reference:build`, `npm run ward:dev`
(`ward-flow/dev-with-organisation.mjs`), `npm run format` and `npm run format:changed`
(`check-format-changed.mjs`), and `export-task-receipt.py` for optional task receipts
(`docs/task-receipts.md`).
