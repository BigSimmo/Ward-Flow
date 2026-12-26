26 December 2026 (PR #1865, the approved visual changes, D-522): limits and ceilings raised on nine pages, approved by Josh in the visual build thread at 9:14 pm AWST ("Yes, up to 16 KB a page").

- `/bedchart`: 651.0 to 654.5 KB (measured 654.0 KB, up 3.5 KB)
- `/bedchart/referrals`: 637.5 to 641.5 KB (measured 641.0 KB, up 4.0 KB)
- `/bedchart/ed`: 594.0 to 596.4 KB (measured 595.9 KB, up 2.4 KB)
- `/bedchart/ward/rph-adult-secure`: 687.0 to 692.7 KB (measured 692.2 KB, up 5.7 KB)
- `/bedchart/movements/WF-001`: 674.0 to 681.6 KB (measured 681.1 KB, up 7.6 KB)
- `/bedchart/capacity`: 663.2 to 669.2 KB (measured 668.7 KB, up 6.0 KB)
- `/bedchart/ed/arm-ed`: 732.0 to 738.5 KB (measured 738.0 KB, up 6.5 KB)
- `/bedchart/bed-meeting`: 623.9 to 632.4 KB (measured 631.9 KB, up 8.5 KB)
- `/bedchart/statistics`: 696.0 to 702.3 KB (measured 701.8 KB, up 6.3 KB)

The pages were trimmed first: two menus, the sample figures and the officer's screen no longer load with pages that do not need them. What is left is the approved pictures themselves. Each new limit is the size measured on a local webpack build plus about 0.5 KB. The 16 KB is one allowance for that evening's updates together, counted from main's limits before them; the largest rise here is 8.5 KB.
