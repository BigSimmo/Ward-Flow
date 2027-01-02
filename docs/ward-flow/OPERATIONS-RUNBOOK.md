# Ward Flow operations runbook

<!-- last-checked: 2026-12-19 -->

Written 24 October 2026 from repository docs and config; not tested against the live services.

_Updated 2026-12-03 — re-checked against `main` at `30be6d0`: release blocks and build check, scheduled-failure issue, hosted schema 19 and Free plan (D-324); 2026-11-10 — checked-in local restore drill (audit M40); 2026-11-07 — weekly keep-alive for scheduled workflows; 2026-11-06 — one rollback route with a release pause switch (front-end audit CB-2); 2026-11-05 — health diagnostics and release identities reconciled against source; Documentation owns. No live service check was performed._

**Who this is for:** whoever looks after the hosted synthetic prototype. **Status:** current
guidance, pulled together from the dated records linked below. Those records hold the detail and
the evidence. This page adds no new gate and proves nothing about the live services. Where a claim
here has **not been tested end to end**, it says so.

Ward Flow holds synthetic data only. Nothing here authorises real patient data.

## What runs where

| Part                 | Where                                        | Name                | Notes                                                                                                                                                                                      |
| -------------------- | -------------------------------------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Public demo app      | Railway, project **Ward Flow**, `production` | `ward-flow`         | Local mode only. No database. Asks for a demo code (front door on, D-130). Health: `/api/health`                                                                                           |
| Signed-in site       | Same Railway project and environment         | `ward-flow-shared`  | Shared mode. Sleeps when idle. Health: `/api/health`                                                                                                                                       |
| Shared backend       | Same Railway project and environment         | `ward-flow-backend` | Node server. `/healthz` reports process liveness; database diagnostics need the monitor token or signed-in `/readyz`. Never sleeps                                                         |
| Database and sign-in | Supabase project **Ward Flow**, Sydney       | schema `ward_flow`  | Backend logs in as the restricted `wardflow_backend` role, never the administrator                                                                                                         |
| Uptime check         | GitHub Actions, `backend-uptime.yml`         | backend uptime      | Every 10 minutes asks `/healthz` and loads `/v1/workspace` signed in. Opens a `backend-down` issue that emails the owner; fails, too, when the last sweep failed or is over 15 minutes old |
| Source               | GitHub `BigSimmo/Ward-Flow`, branch `live`   | -                   | Railway follows `live`; the daily release moves it from CI-passed `main`                                                                                                                   |

Railway runs in Singapore, so this hosting is offshore and synthetic-only. Addresses and resource
IDs are in [hosting.md](../hosting.md). The Supabase project ID and how to pick the right connector
account are in [DATABASE.md](DATABASE.md). Settings names (never values) are in the
[Supabase settings template](../../backend/ward-flow/infra/supabase-settings.template.env) and the
[frontend template](../../backend/ward-flow/infra/frontend.env.example). Secrets live only in
Railway and Supabase. Never copy them into the repo, a log, a ticket or a chat.

**One backend replica.** The shared backend runs as one Railway replica. Its board, archive-count
and reply caches are held per process. A second replica stays correct, but it reads the whole
board until its caches warm up, and database traffic roughly doubles. From PR #870 the backend
logs `ward_backend_process_cache_notice` once at startup when `RAILWAY_REPLICA_ID` is set. Adding
replicas is a hosted change and needs Josh's yes.

There is no `supabase/` folder and no Railway config file in the repo. Build commands, start
commands, watch paths and the health-check path are Railway dashboard settings. The repo copy of
the backend watch list is [watch-paths.mjs](../../backend/ward-flow/watch-paths.mjs). The schema is
in [backend/ward-flow/migrations](../../backend/ward-flow/migrations), currently up to
<!-- fact:latest-migration -->020-archive-admissions<!-- /fact -->.

### Front door switch

Both sites can require sign-in before any page or API answers (Josh, 27 October 2026). Josh
approved switching it on (D-129). The public demo has asked for the demo code since 10 November
2026 (D-130; K30, Audit 15, 13 Nov 2026); the signed-in site has not been checked from the cloud. The settings are
server-only, read on each request, so changing them needs a restart, not a rebuild:

- `WARD_FRONT_DOOR=required` turns it on and `WARD_FRONT_DOOR=off` turns it off. On Railway an
  unset or mistyped value keeps the site shut (Q372, 3 November 2026), so a lost variable never
  opens it. Off Railway, such as a local `next start`, anything but `required` leaves it open.
- `WARD_PASS_SECRET` signs the pass cookie. Use 32 or more random characters. Without it the site
  stays shut and `/sign-in` says sign-in is not set up. Changing it signs everyone out.
- `WARD_DEMO_CODE` (public demo only) is the code `/sign-in` asks for. Josh chose a demo code over
  the open demo of 28 September 2026 ([D-88](decisions.md)). Share it only with people meant to
  see the demo. It must be at least 12 characters, not counting spaces and dashes; a shorter code
  counts as no code and the demo stays shut (D-145).

With it on, a page without a pass goes to `/sign-in` and an API call gets 401. On the signed-in
site the pass lasts until the 12-hour sign-in limit and ends at sign-out. A demo code pass lasts 8
hours, and ends at once when `WARD_DEMO_CODE` changes. `/api/health`, the offline page and the alert worker stay open. To switch it off, set
`WARD_FRONT_DOOR=off` and restart. Code: `src/lib/front-door-pass.ts`, `src/proxy.ts`,
`src/app/api/session/route.ts`.

## Who may do what

- **Read-only looks** (dashboard status, deployment list, logs, a health URL) are fine for the
  maintainer, but agents still need Josh's go-ahead before calling any provider (AGENTS.md rule 3).
- **Any live change needs Josh's explicit yes first.** That covers deploys, rollbacks, restarts,
  Railway or Supabase settings, migrations, rollback scripts, Auth changes, restores and deleting
  anything.
- **Anything billable needs spending approval first**: a new Supabase project, PITR, bigger
  compute, a paid alert or monitor. See the spending section of
  [shared-context-and-memory.md](../agents/shared-context-and-memory.md).
- Merging to `main` no longer deploys. The daily release (6 am Perth) moves `live`, and that is the
  deploy (next section). A manual release run needs Josh's "release now"; never push to `live` by hand.
- Never use PsychSift's Supabase project, Railway service or credentials.

## Routine checks

Weekly, or before a demonstration. All read-only.

1. **Uptime issues.** Look for an open `backend-down` issue in the repo. GitHub turns scheduled
   workflows off after 60 days without repo activity, so check the workflow still runs.
   Look too for an open `release-blocked` issue (a 6 am release that did not finish, or a service
   that never reported the released build) and an open `scheduled-workflow-failure` issue (a failed
   scheduled CI, dependency audit or receipt clean-up, from `scheduled-ci-watch.yml`).
2. **Railway.** For each of the three services, find the current successful deployment and its
   commit. Do not mistake a WAITING or SKIPPED entry for the live one. Method:
   [RAILWAY-OPERATIONS.md, read the four states](RAILWAY-OPERATIONS.md#read-the-four-states-separately).
3. **Health.** `/api/health` on the two sites should give HTTP 200 and `{"status":"ok"}`.

   Anonymous backend `/healthz` returns HTTP 200 with `service: ward-flow-backend` and
   `status: ok`; it reports process liveness without a database check. The uptime monitor
   supplies `x-ward-flow-uptime-token` through the configured `WARD_FLOW_UPTIME_TOKEN` binding
   and receives `database: ok`, `unavailable` or `not_configured`. The result is cached for up
   to 30 seconds; `/healthz` still returns HTTP 200 during a database outage. Inspect the
   executed workflow step: **Database not checked** means monitor configuration is missing or
   mismatched, even if the run is green. Signed-in `/readyz` reports `database: ready` on success
   or HTTP 503 when the database is unavailable. Follow the
   [backend health contract](../../backend/ward-flow/README.md#health-and-monitor-configuration)
   for names-only provisioning; never copy secret values into logs or tickets. Neither check
   proves shared saving, reload or conflict handling works.

4. **Supabase.** In the dashboard (right project, checked against DATABASE.md): project healthy,
   database size and usage against the plan limit, newest backup date.
5. **Receipts.** Command receipts older than 7 days are pruned every Monday at 03:00 Perth by
   `.github/workflows/prune-receipts.yml`. Until the owner adds the repository secret
   `WARD_SUPABASE_PRUNE_DATABASE_URL`, the weekly run fails on purpose; check it succeeded. To prune by hand, run
   `npm --prefix backend/ward-flow run prune:receipts:supabase`. It needs the private administrator
   environment, so it is a live change. The audit history is never pruned.
6. **Quiet periods.** Two things stop by themselves when nobody is working on Ward Flow:
   - GitHub turns off every scheduled workflow after 60 days without repository activity:
     backend uptime, the daily release, receipt pruning, the weekly dependency audit, the docs
     freshness reminder and the scheduled CI runs. `.github/workflows/workflow-keepalive.yml` re-enables them every Monday at 7 am Perth to reset
     that clock, and leaves alone any you switched off by hand. If its own weekly run stops, check
     each workflow's Actions page for recent scheduled runs. Turn back on only a workflow GitHub
     disabled for inactivity; leave one that was switched off on purpose alone. (To hold releases,
     use `WARD_RELEASE_PAUSED` below, not disabling.) A manual run alone does not re-enable the
     schedule.
   - A Supabase project on the Free plan pauses after about a week without activity. The backend
     token-authorised `/healthz` diagnostics should then report `database: unavailable`, or signed-in
     `/readyz` should fail. An ordinary `/healthz` call still reports process liveness. Shared saves
     cannot complete while the database is unavailable. Restoring it is done in
     the Supabase dashboard and is a live change, so it needs Josh's yes. The project was on the
     Free plan on 1 December 2026 (D-324); on a paid plan this does not happen.

   Before a quiet spell (a holiday, or a paused pilot), note the date, and check both on return.

## How a deploy happens

- Since 24 October 2026, a move of the `live` branch (by the
  [daily release workflow](../../.github/workflows/daily-release.yml)) triggers Railway's GitHub integration for each service whose **watch paths**
  include a changed file. Documentation-only changes are SKIPPED on purpose.
- **Wait for CI** is on: the deploy waits for the GitHub checks on that exact commit and only
  goes ahead if they pass. Recorded as turned on for `ward-flow` on 4 October and for
  `ward-flow-backend` and `ward-flow-shared` on 19 October 2026. Current settings were not
  re-read for this page.
- The release refuses to move `live` while a `backend-down` uptime issue is open. A 6 am run that
  does not finish opens (or comments on) one `release-blocked` issue for the owner. A scheduled run
  that GitHub starts outside 5:30-7:30 am Perth stops the same way (`D-495`); "release now" still works.
  Pre-pilot operations checks (`live` ruleset lock, Supabase AI setting, DR drill, Sentry choice and
  `CODEOWNERS`) are tracked in [decisions.md](decisions.md) (`D-780..D-787`).
- After `live` moves, the release's check-live job reads each service's public health check until
  all three report the released commit as their build, and raises the same `release-blocked` issue
  if one never does (item 12, 30 November 2026 rulings). It reads health checks only.
- While a new deploy builds or waits, the previous successful deploy keeps serving.
- **Database migrations never run on deploy.** The backend refuses to migrate at startup. A
  migration is a separate, approved administrator step
  ([SETUP-SUPABASE.md](../../backend/ward-flow/SETUP-SUPABASE.md)).
- **Take a database copy before any migration (BK 2).** The hosted project has no automatic backup
  (Free plan, D-324), so the copy is the only way back for data. Before the approved step, take a
  read-only `pg_dump -Fc` of the `ward_flow` schema as in the restore drill below, keep the dump and its
  checksum outside the repo, and note the schema version it was taken at. Only then run the migration.
- Browser settings for the signed-in site are baked in at build time. Changing one needs a rebuild.

After a deploy, check the health URL and the affected page. Then, for shared-mode changes, the
signed-in save, reload and conflict sequence in
[operations-readiness.md](operations-readiness.md#hosted-browser-acceptance). **Not yet done in a
browser on the hosted site.**

### Rolling back the app

There is one route (front-end audit CB-2, Josh's card 4, 5 November 2026). Railway deploys the
site from `live`, so a rollback moves `live` back to an earlier release. It does not redeploy an old
Railway deployment, and it never touches the database.

1. Get Josh's yes. Write down the current `live` commit, the earlier `live-*` release to go back
   to, and each service's current deployment.
2. **Pause the daily release first.** In the repository's Actions variables, set
   `WARD_RELEASE_PAUSED` to `true` (a repository setting, so Josh's yes). While it is set, the 6 am
   run does nothing and a "release now" run fails, so neither can ship the bad commit again
   (`.github/workflows/daily-release.yml`, tested in `tests/ward-daily-release-retry.test.ts`).
   A run reads the switch once, when it starts, so a run already going when it is set can still
   move `live`. Before step 4, open the "Ward Flow daily release" runs list and cancel any queued or
   running release, or wait for it to finish. A cancel can take a minute, so carry on only when every
   such run shows as finished, then read `live` again and note where it is.
3. Check that the earlier release still works with the current database schema and settings. Pair
   the site and backend versions. An older build may lack a later fix. An older backend refuses a
   database newer than it knows, so shared mode goes down: the rollback workflow refuses a target
   that knows fewer migrations than `live` unless the database was rolled back first and the operator
   types `DATABASE_MATCHES_TARGET` (audit L3-1, 1 December 2026).
4. Move `live` back to the commit of that `live-*` release (either via `.github/workflows/rollback-live.yml` after setting `WARD_RELEASE_PAUSED=true` and typing `ROLLBACK_LIVE`, or directly with Josh's yes):
   `gh api -X PATCH repos/BigSimmo/Ward-Flow/git/refs/heads/live -f sha=<that commit> -F force=true`.
   The "Live protections" ruleset blocks this force move (D-121 status, 13 November 2026), so Josh
   first switches that ruleset off in the repository's Rules settings, the move is made, and Josh
   switches it back on straight away, even if the move fails or is cancelled. Check it shows as active again before step 5. Railway then
   deploys the moved commit.
5. Confirm Railway has deployed it: each service's newest deployment has succeeded and its source
   commit is the one `live` now points at. Moving `live` is not a rollback until this is true. Then
   check the health URL and the affected page, then the shared-mode checks above.
6. Fix the source on `main` with a reviewed revert or fix pull request. Never reset shared history.
   Once that fix has passed CI on `main`, clear `WARD_RELEASE_PAUSED` (delete it or set `false`)
   with Josh's yes, then wait for 6 am or run "release now". The release starts from the earlier
   release's record, so no special input is needed.

Earlier Railway deployments are listed in
[operations-readiness.md](operations-readiness.md#application-rollback) as a record only. **No live
rollback has been run or proven.** The rehearsal below touches live, so it needs Josh's yes on the
day.

### During a pilot

The daily release changes the app under staff who are using it. Josh agreed on 26 October 2026
(Part A item 42) that during a pilot:

- the scheduled release is turned off, and releases are run by hand once a week at an agreed
  time, outside bed meetings and handover, with sites told the day before;
- an urgent safety fix may still be released at once, with Josh's yes, and sites are told the
  same day;
- no release goes out while a merged change to a hazard control is waiting for the clinical
  safety owner's review; and
- one rollback is rehearsed on synthetic data before the pilot starts: record the current `live`
  commit and each service's deployment, roll back to the previous `live-*` tag with Josh's yes,
  run the health and signed-in save, reload and conflict checks, then roll forward the same way.
  Record the times and results. The database is never restored as part of an app rollback.

## Common incidents: first steps

Start every incident by writing down the time, the service and what users see. Read before you
change anything. Do not paste tokens, passwords or record contents anywhere.

| What you see                    | First steps                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **App down**                    | Check `/api/health` (site) or `/healthz` (backend). The signed-in site sleeps, so a slow first load is normal. In Railway, read the latest deployment's state and logs. FAILED or CRASHED: read the failed stage. Use the state table in [RAILWAY-OPERATIONS.md](RAILWAY-OPERATIONS.md#act-on-the-actual-state).                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| **Sign-in failing**             | Check Supabase Auth status and backend process liveness; a successful anonymous `/healthz` does not verify Auth or the database. Then check the site's build settings point at the right backend and Supabase project, and the backend's allowed origin names the site. A user with no membership row is refused by design (backend README, roles and places).                                                                                                                                                                                                                                                                                                                                                                                                 |
| **Saves failing, Retry banner** | Read the connection, last-update and waiting-change messages. Keep the page open: waiting changes may send when the connection returns. A "Slow connection" line is only a hint (three slow replies in a row), not an outage; it clears itself. Retry retains the command identity. Reload checks sent receipts, but cannot restore unsent content. Review every missing, expired, partial or conflicting outcome before repeating an action. Inspect the protected uptime result, not anonymous liveness: `database: unavailable` points at the database connection; a missing database field means the monitor did not authenticate; use the backend health contract to distinguish it from a database outage. HTTP 409 is a normal conflict, not an outage. |
| **Database at limit**           | In Supabase, check database size and usage against the plan. Prune old command receipts (routine check 5, needs approval). Moving to a bigger plan or compute is billable and needs spending approval. The plan's exact limits are **not recorded in the repo**.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| **Board size alert**            | From PR #870 the backend logs `ward_backend_workspace_size_alert` at most once an hour once the live board passes 6 MiB. Past that point, closed records archive after 7 days instead of 30. Check the board size and that archiving is working (the History archive count rises). Then follow **Database at limit**. Saves fail at the 8 MiB limit.                                                                                                                                                                                                                                                                                                                                                                                                           |
| **Bad migration**               | Stop further migrations. The deployed backend accepts schema versions 11 up to the latest, so the app may keep running after a rollback to 11 or later, and refuses every read below 11 so record access is never silently unlogged. With Josh's yes, run the matching rollback script in one stop-on-error transaction, newest first, from `backend/ward-flow/infra/` (order in [SETUP-SUPABASE.md](../../backend/ward-flow/SETUP-SUPABASE.md)). Then re-run the runtime role grants. Migration 020 (archive) cannot be rolled back once anything is archived; do not run its rollback then.                                                                                                                                                                  |

The backend logs carry only request IDs, route categories, status and timings. They never carry
tokens, user IDs or payloads ([observability.md](../observability.md)). Sentry error reporting
was switched on on 26 October 2026 (organisation `clinibase-xz`, US region, synthetic data only,
per project notes). It receives error types and stack frames, never messages, URLs or users
([operations-readiness.md](operations-readiness.md#server-error-reporting-sentry)). Its settings
were not re-read for this page and **no event has been seen arriving**.

## Local tier improvements and acceptance

The [tier operations draft](plans/2026-11-04-tier-operations.md) records downtime reconciliation,
release and reviewed-revert checks, environment meanings and Josh's email alert ownership.
It is a prototype exercise draft; hospital escalation wording needs local approval.

The browser error relay, Sentry frame scrubbing and request log from that draft are not part of
this change; they wait for separate review. The [implementation evidence](evidence/2026-11-04-tier-improvements.md) records local proof
and remaining acceptance. This document does not activate monitoring or authorise provider use.

## Phone alert secret

`WARD_FLOW_ALERT_PUSH_URL` (repository secret, D-338) is an ntfy.sh topic URL or any webhook that reaches Josh's phone only. The uptime check and the 6 am release notice POST one short, patient-free message to it when an outage, a stalled overnight sweep or a blocked release opens an issue; unset, the step skips quietly. A named backup person is added before any pilot.

`WARD_FLOW_DEADMAN_PING_URL` (repository secret, D-391) is the ping address of an outside dead-man check (for example a free Healthchecks.io check, expecting a ping every 10 minutes with 30 minutes' grace). The uptime check pings it at the end of every run, with no data; if the pings stop, that service tells Josh, so a monitor that GitHub has switched off is still noticed. Unset, the step skips quietly. The same check also opens a `live-behind` issue when `live` is more than 2 days behind `main` (R7).

## Backup and restore

What the repo knows, from [RETENTION-AND-BACKUP.md](RETENTION-AND-BACKUP.md#backups):

- Backups are set in the Supabase dashboard, not in code. The repo cannot turn them on.
- **The project was on the Free plan on 1 December 2026, with backups off and deferred** (D-324).
  On the Free plan there are no automatic backups. On Pro, daily backups are kept 7 days. PITR is a paid add-on.
- **Never use "restore in place" on the live project.** It replaces the live database and takes
  it offline.
- After any restore, the `wardflow_backend` password must be reset and the backend setting
  updated. Daily backups do not keep custom role passwords.
- In the same backend settings, set `WARD_RESTORE_MARKER` to a new value (for example the restore
  date and a number, `2026-11-10-1`; letters, digits, `.`, `_` and `-` only). Open tabs then drop
  the board they hold and load the restored one. Without it a tab keeps showing saves the restore
  lost as current. Saves still waiting in a tab are refused as out of date and must be checked.
- Tell staff: phone alerts sent between the backup and the restore may be sent again. Check the
  board before acting on an alert.
- A manual backup schema, `ward_flow_backup_20261019`, exists in the live database (reported by
  the owner, not recorded elsewhere in the repo). **Keep it until the shared pilot has run for a
  week.** Deleting it needs Josh's explicit yes.

Tested so far: one **local** `pg_dump` and `pg_restore` drill on 18 October 2026 against a
throwaway PostgreSQL server with synthetic data. It did not touch Supabase. Its migration row
count has an unresolved discrepancy. On 26 October 2026 a read-only `pg_dump -Fc` of the hosted
`ward_flow` data was restored into a local copy and passed (sign-in over HTTP not tested; see
[RETENTION-AND-BACKUP.md](RETENTION-AND-BACKUP.md#hosted-pg_dump-restore-drill-26-october-2026-second-run)).
**No Supabase backup has been observed and no Supabase restore has been tested.** The owner has not set a data-loss window (RPO) or recovery time (RTO).

## Backup-restore drill

**Run twice on 26 October 2026.** The first run failed (record in
[RETENTION-AND-BACKUP.md](RETENTION-AND-BACKUP.md#hosted-copy-restore-drill-26-october-2026)): the
data came back complete, but the copy had been made by a script that copies tables and rows through
Supabase's management service, so the audit locks were lost. The second run, with `pg_dump -Fc`,
passed every check except a sign-in through the restored backend, which it did not test (record in
[RETENTION-AND-BACKUP.md](RETENTION-AND-BACKUP.md#hosted-pg_dump-restore-drill-26-october-2026-second-run)). **Only a `pg_dump -Fc` counts as a
backup for this drill.** Running it touches the hosted Supabase project and needs Josh's explicit
yes first. Steps that create a new Supabase project are billable and need spending approval too.

Aim: prove a copy of the live `ward_flow` data can be brought back somewhere safe, and time it.
It never writes to the live database.

**Repeatable local drill (10 November 2026, audit M40).** `backend/ward-flow/restore-drill.test.mjs`
runs the same `pg_dump -Fc` and `pg_restore --exit-on-error` on synthetic data against a loopback
PostgreSQL (CI's backend job runs it too), and holds the queries for step 3's counts, the pass
checks below and a replay and duplicate-audit check. Run it before a hosted drill. Dated results and
the other drills are in [OPERATIONS-DRILLS.md](OPERATIONS-DRILLS.md).

**Before starting**

1. Josh says yes to this run, names the target (local PostgreSQL, or a new scratch Supabase
   project) and approves any cost with a hard cap.
2. Check the connector or dashboard shows the right project name and ID (DATABASE.md). Stop if
   anything differs.
3. Write down the live schema version (the versions in `ward_flow.migrations`, not Supabase's
   own migration history), the row count of each `ward_flow` table, the number of triggers,
   functions and check constraints in the `ward_flow` schema, and the time. Metadata only, no
   record contents.

**Option A: local PostgreSQL (preferred, no hosted spend)**

4. With an approved administrator connection, take a read-only `pg_dump -Fc` of the `ward_flow`
   schema. Keep the dump and its checksum outside the repo. Josh copies the connection string
   from the Supabase dashboard (Connect, Session pooler) into a private file on the machine
   running the drill; the agent reads it without printing it and deletes it afterwards. Agents
   never fetch or type the password. The project's safety hook will ask Josh to approve the dump
   and the clean-up commands one at a time. Copies made through Supabase's management service or
   table-by-table scripts do not count: they drop triggers, functions, check constraints and
   grants.
5. Start a throwaway local PostgreSQL that matches the live major version (17 as of October 2026).
   Loopback only, or no network at all.
6. Roles are not in a `ward_flow` dump. Create the `wardflow_backend` login role first (`NOINHERIT`,
   or the backend refuses to start), then restore with `pg_restore --exit-on-error` into an empty
   database. Afterwards run `backend/ward-flow/infra/postgres-runtime-role.sql` (or
   `supabase-runtime-role.sql` on Supabase) as administrator to put back the grants and timeouts,
   and set the role's password privately. A local target also needs TLS, because the backend
   insists on a verified encrypted connection; a throwaway local certificate is enough.
7. Run the backend locally with the `postgres` adapter against the restored copy, as described in
   [operations-readiness.md](operations-readiness.md#backup-and-recovery-acceptance) step 5.

**Option B: new scratch Supabase project (tests Supabase's own backups)**

4. In the dashboard, Database, Backups, use "Restore to a New Project" from the newest backup.
   Check the cost shown before confirming.
5. In the new project, reset the `wardflow_backend` password. Do not point any Railway service at
   it. The current adapters only accept the live project ID, so the app cannot run against it
   without separately approved changes.

**Pass criteria**

- Restore finishes with no errors ignored.
- Every `ward_flow` table has the same row count as step 3.
- The migration ledger matches the live schema version.
- The triggers, functions and check constraints in `ward_flow` match the counts from step 3.
- `audit`, `record_access` and `break_glass` still refuse UPDATE, DELETE and TRUNCATE.
- Row-level security is on for every table.
- Option A: a local backend reads the same workspace revision and board, and a synthetic save,
  reload and stale-revision 409 behave as normal. Option B: `wardflow_backend` can log in.
- Time from start to usable copy is recorded, with the backup's capture time.

**Afterwards**

- Stop local services. Keep the dump private until Josh says otherwise.
- Record date, backup used, timings and each pass or fail in
  [RETENTION-AND-BACKUP.md](RETENTION-AND-BACKUP.md), with no credentials or record contents.
- Deleting a scratch project or dump is Josh's call.

## Contacts

| Role                             | Covers                                                                   |
| -------------------------------- | ------------------------------------------------------------------------ |
| Repository owner                 | Every live change, spending, deleting anything, RPO and RTO choices      |
| Hosting and database maintainer  | Railway and Supabase checks, approved migrations, backups and drills     |
| Application maintainer           | Code fixes, CI failures, revert pull requests, hosted browser acceptance |
| Synthetic test-account owner     | Test accounts, their roles and passwords                                 |
| Records manager, privacy officer | Required before any real data (see RETENTION-AND-BACKUP.md)              |

## Known gaps

- Supabase plan and schema: Free plan, backups off, schema version 19, recorded when migration 019
  was applied on 1 December 2026 (D-324). No Supabase backup has been observed.
- Hosted browser sign-in, save, reload and conflict: **pending**.
- Hosted restore and app rollback: **never run**.
- Supabase "Allow new users to sign up": **off** since 14 November 2026 (D-173).
- The repository secret `WARD_SUPABASE_PRUNE_DATABASE_URL` is still missing (checked 14 November 2026),
  so the weekly receipt prune fails on purpose. Adding it waits until after the demo.
- `NEXT_PUBLIC_MOCKUPS_ENABLED` has no effect on the live site (checked 14 November 2026).
- The backend trusts all forwarded proxy addresses; recheck before relying on per-address
  sign-in limits ([hosting.md](../hosting.md#shared-backend-and-signed-in-site--16-october-2026)).
