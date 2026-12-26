27 December 2026 (PR #1867, the changes Josh decided on 26 December 2026, D-522): limits and ceilings raised on nine pages. Three are above the 5 KB a PR may add; Josh approved it (decision card, 26 December 2026, 9:14 pm AWST: "Yes, up to 16 KB a page", for PR #1864, PR #1865 and this joined PR together).

- `/bedchart`: 654.5 to 655.7 KB (measured 655.2 KB, 4.7 KB above the limit before tonight's updates)
- `/bedchart/referrals`: 641.5 to 648.4 KB (measured 647.9 KB, 10.9 KB above the limit before tonight's updates)
- `/bedchart/ed`: 596.4 to 599.4 KB (measured 598.9 KB, 5.4 KB above the limit before tonight's updates)
- `/bedchart/ward/rph-adult-secure`: 692.7 to 700.6 KB (measured 700.1 KB, 13.6 KB above the limit before tonight's updates)
- `/bedchart/movements/WF-001`: 681.6 to 686.9 KB (measured 686.4 KB, 12.9 KB above the limit before tonight's updates)
- `/bedchart/capacity`: 669.2 to 673.3 KB (measured 672.8 KB, 10.1 KB above the limit before tonight's updates)
- `/bedchart/ed/arm-ed`: 738.5 to 740.6 KB (measured 740.1 KB, 8.6 KB above the limit before tonight's updates)
- `/bedchart/bed-meeting`: 632.4 to 632.8 KB (measured 632.3 KB, 8.9 KB above the limit before tonight's updates)
- `/bedchart/statistics`: 702.3 to 702.8 KB (measured 702.3 KB, 6.8 KB above the limit before tonight's updates)

The pages were trimmed first, by about 15 KB each: the kit joins its class names without the class merger, its button and tooltip load once instead of two or three times, and a History line no longer loads the transport checks. What is left is the decided changes themselves. Each new limit is the size measured on a local webpack build plus 0.5 KB. The 16 KB is one allowance counted from the limits before that evening; the largest total here is 13.6 KB, on the ward page.
