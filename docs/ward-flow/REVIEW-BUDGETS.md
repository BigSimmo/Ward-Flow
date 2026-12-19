# Review-time budgets: ease and first screen

Two checks run by hand at review time. Neither is a CI gate. Both need a running offline build (the one the journeys use; see `scripts/ward-flow/shots.mjs` for how to start it). Synthetic data only.

## Ease budget (taps for five everyday jobs)

`node scripts/ward-flow/ease-budget.mjs --url <base> [--phone]`

Counts real taps (trusted pointer presses) for: accept a referral, set a leaving date, record an arrival, ask wards, add a patient. A count above `scripts/ward-flow/ease-budget.json` fails the run. A job whose control has moved is printed `NOT RUN` with the step, and does not fail. Record or lower the budget with `--update-baseline`, once for desktop and once with `--phone`. Steps live in `JOBS` at the top of the script. Each job names its start page and the desk it opens as (`access`, the ward desk for the ward jobs). Baselines are recorded for desktop and phone (18 Dec 2026).

## First-screen budget

`node scripts/ward-flow/first-screen-budget.mjs --url <base>`

For each main screen at 1280x720 and 390x844, measures the distance from the top of the page to the first patient row and the number of visible controls above it. A value above `scripts/ward-flow/first-screen-budget.json` fails the run. Record today's values with `--update-baseline`, then commit the file. The row selectors are `ROW_SELECTORS` in the script.

## When to run

Before a review that touches a page header, a sheet, or a form's steps. Raising a budget needs the reason in the commit.
