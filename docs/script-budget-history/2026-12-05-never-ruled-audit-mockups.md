# 5 Dec 2026: never-ruled audit mock-ups approved (D-375)

- `/bedchart`: 630.0 → 633.5 KB (measured 633.0 KB).
- `/bedchart/referrals`: 623.5 → 624.4 KB (measured 623.9 KB after main's own raise to 623.5, D-361).
- `/bedchart/ed`: 579.0 → 582.7 KB (measured 582.2 KB).
- `/bedchart/ward/rph-adult-secure`: 675.0 → 679.0 KB (measured 678.5 KB).
- `/bedchart/movements/WF-001`: 660.2 → 662.3 KB (measured 661.8 KB).
- `/bedchart/ed/arm-ed`: 719.6 → 721.0 KB (measured 720.5 KB).
- `/bedchart/statistics`: 679.0 → 683.6 KB (measured 683.1 KB).

Each raise is at most 4.6 KB, within the 5 KB a PR may add (D-82). Measured locally on main 51993fb20
plus this branch; the other routes stay under their limits unchanged.

**Why it grew.** About 2.3 KB is the shared shell every route loads: the largest shared chunk grew
1.4 KB from the approved hazard rules in shared modules (stay-legal leave wording, the first pulled
line on a held bed, the shift-end cap on snoozed reminders, the role-access checks behind the
Statistics scope fix). The rest is each screen's own approved change: the bed manager's "needs me"
panel on Capacity, Cancel move on a booked transfer, the out-of-area hazard chip, the Referrals
answer drawer and the merged Statistics scopes with their access check.

**Trim.** Statistics first measured 792.9 KB once the merged pages shared one route; its five scope
screens and the scope picker now load after the page (683.1 KB). The Referrals answer drawer loads
only when opened. The analyser showed no single module left worth splitting out of the shared shell.
