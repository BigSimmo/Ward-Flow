# 1 Dec 2026: mechanism review top 10 (D-329)

- `/bedchart/ward/rph-adult-secure`: 664.6 → 665.1 KB (measured 664.8 KB).
- `/bedchart/statistics`: 672.6 → 674.2 KB (measured 673.9 KB).
- `/bedchart/ed`: 574.7 → 575.2 KB (measured 574.7 KB against main's 574.3 KB, a rounding-edge breach after the shared Ready count moved into the provider hook for FD-23).

Every raise is under the 5 KB a PR may add (D-82).

**Why it grew.** The six ED outcome labels and their Undo step, the shared "Longest in ED" and "Beds promised" figures, and the "Accept and pull bed" offer are shared code that both screens now load.

**Trim.** Checked for duplicate imports and dead branches in the new modules; none worth the risk of splitting shared helpers that keep counts identical across screens.
