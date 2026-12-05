# 4 Dec 2026: twelve approved screen changes and the Ready to move rename (D-352)

- `/bedchart`: 625.2 → 626.5 KB (measured 626.0 KB).
- `/bedchart/ed`: 578.4 → 579.0 KB (measured 578.7 KB).
- `/bedchart/statistics`: 678.6 → 679.0 KB (measured 678.7 KB).

Each raise is under 1.5 KB, well within the 5 KB a PR may add (D-82). Every other route stays under its
limit unchanged.

**Why it grew.** Every BedChart page now checks once whether the browser is too old to run it and says
so plainly, and the transport and leave forms gain the escort picker and the carer question. Both are
in the shared shell or shared forms, so each route carries a few hundred bytes more.

**Trim.** None found worth the risk: the browser check must run before the page relies on newer
features, so it cannot load later, and the overages are under 1 KB.
