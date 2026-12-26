# BedChart human handover

<!-- last-checked: 2026-12-02 -->

For an engineer or manager looking after BedChart (the Ward Flow repository) if the builder is unavailable. It holds synthetic data only. Read it with [OPERATIONS-RUNBOOK.md](OPERATIONS-RUNBOOK.md). **The runbook was written from repository docs and config and has not been tested against the live services.** Treat its live steps as a checklist to verify, not a proven procedure.

## What runs where

A signed-in site and a shared backend run on Railway; the database and sign-in run on Supabase. Full detail: [What runs where](OPERATIONS-RUNBOOK.md#what-runs-where) and [RAILWAY-OPERATIONS.md](RAILWAY-OPERATIONS.md). The code is in `BigSimmo/Ward-Flow` only.

## Access needed and who holds it

| System       | Needed for                                 | Holder today |
| ------------ | ------------------------------------------ | ------------ |
| Railway      | Deployments, logs, settings                | Owner (Josh) |
| Supabase     | Database, sign-in, backups                 | Owner (Josh) |
| GitHub admin | Repository, branch rules, release workflow | Owner (Josh) |

**Open action: name a second holder for each.** Secrets live only in Railway and Supabase; never put them in the repository, chat or documents. Live changes need the owner's yes ([Who may do what](OPERATIONS-RUNBOOK.md#who-may-do-what)).

## Day 1

1. Clone `BigSimmo/Ward-Flow`; check the `origin` URL names it.
2. Install Node 24.22.1 (pinned in `.nvmrc`) and npm 11.
3. `npm ci`.
4. `npm run ensure`, then open the printed URL plus `/bedchart`.
5. Run the tests with `npm test`; see [LOCAL-FIRST-RUN.md](LOCAL-FIRST-RUN.md) for useful checks and port rules.

Working rules for contributors are in [AGENTS.md](../../AGENTS.md) and [HOW-WE-WORK.md](HOW-WE-WORK.md).

## Release and rollback in five steps

Merging to `main` does not change the live site. The live site follows the `live` branch, which only the daily release workflow moves (6 am Perth).

1. Merge a change to `main` once required checks pass.
2. The daily release workflow moves `live`; Railway deploys from it and waits for CI ([How a deploy happens](OPERATIONS-RUNBOOK.md#how-a-deploy-happens)).
3. Check the health URLs and the affected page.
4. To roll back, get the owner's yes, then pause the daily release first ([Rolling back the app](OPERATIONS-RUNBOOK.md#rolling-back-the-app)).
5. Move `live` back to an earlier release, then resume the release. Never push `live` by hand; a rollback never touches the database.

## Top failure modes

See [Common incidents](OPERATIONS-RUNBOOK.md#common-incidents-first-steps): app down, sign-in failing, saves failing, database at limit, board size alert, bad migration. Migrations never run on deploy. Known open gaps are in [Known gaps](OPERATIONS-RUNBOOK.md#known-gaps) (hosted restore and rollback never run).

## Add a ward today

There is no admin screen. A ward is code: edit `STANDARD_WARD_SITES` in `src/components/ward-management/ward-sites.ts`, then run every check (`npm test` and `npm run test:backend`), not a short list: which ones fail depends on the ward. Read each failure. Update a count that is only out of date; treat anything else as a real fault. Then release as above. Real bed counts need an agreed definition (commissioned, staffed, free) first.

## Quarterly guide-freshness check

Each quarter, open each guide in `docs/ward-flow/desk-guides/` and the runbook, compare labels and steps with the current app, and update its `last-checked` date. Run `npm run docs:facts` and the document link tests.
