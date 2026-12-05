# 4 Dec 2026: approved audit findings (D-347, D-348)

- `/bedchart/ed`: 577.9 → 578.4 KB (measured 578.0 KB against main's 577.6 KB).

The raise is 0.5 KB, well within the 5 KB a PR may add (D-82). Every other route stays under its limit
unchanged.

**Why it grew.** The ED screen loads the shared delay-reason list, which gains the four 22e reasons
with their board words and owners, and the shared save path that now holds queued saves through a
gateway error (R15) and keeps an uncertain urgency save pending.

**Trim.** None found worth the risk: the growth is shared data and save handling every route needs, and
the ED screen sits only 0.1 KB over.
