# 3 Dec 2026: data engine audit fixes (D-334 to D-337)

- `/bedchart/ed`: 575.2 → 575.6 KB (measured 575.3 KB against main's 574.9 KB).
- `/bedchart/ward/rph-adult-secure`: 665.1 → 665.7 KB (measured 665.4 KB against main's 665.0 KB).
- `/bedchart/statistics`: 674.2 → 675.4 KB (measured 675.1 KB; main alone was already 674.8 KB, over its budget).

After merging `main` at `30be6d0d`, `/bedchart` (Home) measured 625.0 KB against 624.8 KB (main measured 624.5 KB), so it rises to 625.3 KB (+0.5 KB, the same shared engine code). Every raise is under the 5 KB a PR may add (D-82). `/bedchart/referrals` stays at 621.8 KB (measured 620.7 KB).

**Why it grew.** The new `WITHDRAW_REFERRAL_ACCEPTANCE` handler and the sending-ward closure on `RECORD_LEAVING` are engine code that every screen loads (about 0.4 KB).

**Trim.** The withdraw dialog first added 7.3 KB to the Referrals board; it now loads only when the button is pressed, which brought that screen back under its budget. The engine code is shared reducer logic and cannot be split per screen.
