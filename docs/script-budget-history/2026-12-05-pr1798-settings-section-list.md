# 5 Dec 2026: Settings section list and header strip (D-386)

- `/bedchart/ward/rph-adult-secure`: 675.0 → 675.5 KB (measured 675.0 KB, a few dozen bytes over the old limit).

The raise is 0.5 KB, well within the 5 KB a PR may add (D-82). The other routes over their limits in
this PR's build (`/bedchart`, `/bedchart/ed`, `/bedchart/statistics`) are equally over on main alone,
so they are not this PR's growth.

**Why it grew.** The shared sidebar's Appearance pop-up gains a "More display settings" link to
Settings, Display, which every page carries.

**Trim.** None worth the risk for a few dozen bytes; the link is part of the approved design.
