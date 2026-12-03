# 3 Dec 2026: mental health safety fixes (D-332)

- `/bedchart/ward/rph-adult-secure`: 665.4 → 666.8 KB (measured 666.2 KB in a local production build before main's own +0.3 KB raise was merged in; 666.8 allows for both).
- `/bedchart/statistics`: 674.2 → 675.4 KB (measured 675.1 KB in a local production build).

Every raise is under the 5 KB a PR may add (D-82). Re-measure on hosted CI and lower to the measurement plus 0.2 KB if it reads lower.

**Why it grew.** The engine and shared selectors both screens load gained the amber and red pre-expiry rows for admitted patients, the "Change return time" event and its reducer and storage checks, the inbox snooze fail-safe for a blank legal status, and the "No known risks" answer in the shared risk words.

**Trim.** Most of the growth is engine, reducer and storage-check code that every page needs and cannot load later. No separate trim was tried on the screen parts; the overshoot is about 1 KB per screen.
