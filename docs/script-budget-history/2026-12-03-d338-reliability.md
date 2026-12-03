# 3 Dec 2026: reliability audit fixes (D-338, PR #1766)

- `/bedchart/ward/rph-adult-secure`: 665.4 (main) → 665.6 KB (measured 665.4 KB, just over the limit, against main alone at 665.2 KB).
- `/bedchart/statistics`: 674.2 → 675.4 KB (measured 675.2 KB, just over the limit, against main alone at 674.9 KB).
- `/bedchart/ed`: 575.2 → 575.5 KB (measured 575.3 KB after the second merge with main; the shared
  working-day helpers and the Retry wording are loaded here too).

Every raise is under the 5 KB a PR may add (D-82).

**Why it grew.** The 7 am working day (`workingDayOf`) and calendar-day helpers that keep Ward,
Discharges, Movements and Statistics counting the same day, the "Needs a decision" check for
referrals unanswered after 72 hours, and the since-midnight "left" chart on Statistics. These are
shared helpers both screens load.

**Trim.** Dropped an unused export from `ward-clock.ts` and checked the new helpers for duplicate
imports and dead branches; splitting the shared day helpers would risk the screens disagreeing on
which day a stay belongs to, so nothing larger was worth it.

**After merging PR #1765 from main (3 Dec).** #1765 raised the same three screens from the same base, so
this PR keeps its own small raise on top: ED 577.5 → 577.8, Ward 670.4 → 670.6 and Statistics
677.4 → 678.6 KB.

After the same merge, CI measured two more screens just over: `/bedchart/referrals` 621.8 → 622.2 KB
(measured 622.1 rounded down, so 622.2 to clear it; the "Needs a decision" check and coordinator close) and `/bedchart/ed/arm-ed`
717.0 → 717.2 KB (measured 717.2, the shared working-day helpers).

**After merging PR #1762 from main (3 Dec).** This PR's small raises are kept on top of #1762's new
limits: Referrals 622.4 → 622.8, ED 577.9 → 578.2, Ward 671.8 → 672.0 and ED arm 718.1 → 718.3 KB.

**Combined audit build (4 Dec).** PR #1773 retains all nine phone budgets from main at
`72bb37eed`. The earlier measurements above describe the individual feature branch.

**After merging main again (3 Dec, evening).** CI measured `/bedchart` (Home) at 626.7 KB against main alone at
624.9 KB, so this PR's shared working-day and "Needs a decision" helpers add about 1.8 KB there. Raised
625.3 → 626.8 KB. The other screens now fit under main's limits.
