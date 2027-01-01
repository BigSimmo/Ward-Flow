1 January 2027 (PR #1892, own-ward forms through ward cover): limits and ceilings raised on nine pages by exactly what the hosted build measured. Josh approved this on a decision card (31 December 2026, 11:58 pm UTC, 7:58 am AWST on 1 January: "Yes, raise the limits"; D-808 item 2). Each page's limit is now 1.1% to 3.5% above its limit before the 31 December raises, inside D-564's 5%.

- `/bedchart`: 670.8 to 671.8 KB (CI measured 671.8 KB, 1.0 KB over; 2.5% above the limit before 31 December 9:23 pm AWST)
- `/bedchart/referrals`: 661.6 to 662.6 KB (CI measured 662.6 KB, 1.0 KB over; 2.2% above the limit before 31 December 9:23 pm AWST)
- `/bedchart/ed`: 606.5 to 607.5 KB (CI measured 607.5 KB, 1.0 KB over; 1.4% above the limit before 31 December 9:23 pm AWST)
- `/bedchart/ward/rph-adult-secure`: 718.9 to 719.9 KB (CI measured 719.9 KB, 1.0 KB over; 2.8% above the limit before 31 December 9:23 pm AWST)
- `/bedchart/movements/WF-001`: 710.2 to 711.1 KB (CI measured 711.1 KB, 0.9 KB over; 3.5% above the limit before 31 December 9:23 pm AWST)
- `/bedchart/capacity`: 684.1 to 685.1 KB (CI measured 685.1 KB, 1.0 KB over; 1.8% above the limit before 31 December 9:23 pm AWST)
- `/bedchart/ed/arm-ed`: 747.7 to 748.8 KB (CI measured 748.8 KB, 1.1 KB over; 1.1% above the limit before 31 December 9:23 pm AWST)
- `/bedchart/bed-meeting`: 643.6 to 644.6 KB (CI measured 644.6 KB, 1.0 KB over; 1.9% above the limit before 31 December 9:23 pm AWST)
- `/bedchart/statistics`: 713.1 to 714.2 KB (CI measured 714.2 KB, 1.1 KB over; 1.6% above the limit before 31 December 9:23 pm AWST)

No safe trim was found. The hosted build measured main alone (`299b94c9b`) as already over these limits, and slightly larger than this PR merged with it (for example `/bedchart` 672.3 KB against 671.8 KB), and the gate reported "Not this PR's growth". So the extra came in on main (most likely PR #1890), not from own-ward forms (R2-24-7). Josh's yes on the 1 January card covers the rise. Each new limit equals the size CI measured for this PR merged with main `299b94c9b`, with no extra room. Because the ceilings equalled the limits, `script-budget-ceiling.json` rises by the same amounts.

Follow-up (1 January 2027, after the merge): the limits above were set to CI's sizes rounded to 0.1 KB, and main's build measured six screens a few hundredths of a kilobyte above the rounded figure (for example `/bedchart` 671.83 KB against 671.8 KB). Those six limits and their ceilings rise by 0.1 KB each, rounding up: `/bedchart` 671.9, `/bedchart/ward/rph-adult-secure` 720.0, `/bedchart/movements/WF-001` 711.2, `/bedchart/ed/arm-ed` 748.9, `/bedchart/bed-meeting` 644.7, `/bedchart/statistics` 714.3. The total stays within the 1.5 KB Josh approved on the card.
