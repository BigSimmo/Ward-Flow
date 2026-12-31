31 December 2026 (PR #1868, the held clinical update joined with PR #1882): limits raised on nine pages. Josh approved raising any page still over after a trim by the smallest amount needed, up to 5% per page (project chat, 31 December 2026, 9:23 pm AWST: "yes to both"; D-564 item 2).

- `/bedchart`: 655.7 to 670.8 KB (measured 670.3 KB, 14.6 KB over, 2.3% raise)
- `/bedchart/referrals`: 648.4 to 661.6 KB (measured 661.1 KB, 12.7 KB over, 2.0% raise)
- `/bedchart/ed`: 599.4 to 606.5 KB (measured 606.0 KB, 6.6 KB over, 1.2% raise)
- `/bedchart/ward/rph-adult-secure`: 700.6 to 718.9 KB (measured 718.4 KB, 17.8 KB over, 2.6% raise)
- `/bedchart/movements/WF-001`: 686.9 to 710.2 KB (measured 709.7 KB, 22.8 KB over, 3.4% raise)
- `/bedchart/capacity`: 673.3 to 684.1 KB (measured 683.6 KB, 10.3 KB over, 1.6% raise)
- `/bedchart/ed/arm-ed`: 740.6 to 747.7 KB (measured 747.2 KB, 6.6 KB over, 1.0% raise)
- `/bedchart/bed-meeting`: 632.8 to 643.6 KB (measured 643.1 KB, 10.3 KB over, 1.7% raise)
- `/bedchart/statistics`: 702.8 to 713.1 KB (measured 712.6 KB, 9.8 KB over, 1.5% raise)

The pages were trimmed first: the ED board's transport booking popup now loads with its other press-to-open forms. What is left is the signed clinical changes and the general leftovers themselves. Each new limit is the size measured on a local webpack build plus 0.5 KB. The largest raise is under 3.5%.
