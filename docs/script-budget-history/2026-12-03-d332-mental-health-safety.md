# 3 Dec 2026: mental health safety fixes (D-332)

Raised on top of `main` at `a0b1357cc`, by this PR's own growth as measured on hosted CI and in local production builds:

- `/bedchart`: 624.8 → 625.2 KB (hosted CI 625.0 KB; main alone 624.5 KB).
- `/bedchart/ed`: 577.5 → 577.9 KB (this PR adds about 0.4 KB).
- `/bedchart/referrals`: 621.8 → 622.4 KB (hosted CI 622.2 KB; main alone 621.7 KB).
- `/bedchart/ward/rph-adult-secure`: 670.4 → 671.8 KB (hosted CI 671.6 KB; main alone 670.2 KB).
- `/bedchart/ed/arm-ed`: 717.0 → 718.1 KB (this PR adds about 1.1 KB).
- `/bedchart/statistics`: 677.4 → 678.6 KB (this PR adds about 1.2 KB).

Every raise is under the 5 KB a PR may add (D-82). Re-measure on hosted CI and lower to the measurement plus 0.2 KB if it reads lower.

**Why it grew.** The engine and shared selectors these screens load gained the amber and red pre-expiry rows for admitted patients, the "Change return time" event and its reducer and storage checks, the inbox snooze fail-safe for a blank legal status, the "No known risks" answer in the shared risk words, and the bed release check that a refund never promises a bed the bed numbers lack.

**Trim.** Most of the growth is engine, reducer and storage-check code that every page needs and cannot load later. No separate trim was tried on the screen parts; the overshoot is about 1 KB per screen.
