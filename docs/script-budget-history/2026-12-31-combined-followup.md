31 December 2026 (combined follow-up after PR #1868: MR-21 bed choice in Tools, REG-141 compact ED header, REG-175): limits raised on nine pages by the measured size plus 0.5 KB. Covered by D-564 item 2 (Josh, 31 December 2026, 9:23 pm AWST, "yes to both": raise a page still over after a trim by the smallest amount needed, up to 5% per page).

Diagnosed first: every page grows by 0.1 to 1.1 KB because the Tools sheet loads the hospital feed tool eagerly, and MR-21 adds the bed-choice step there; the ED pages also carry the compact header. A trim would mean splitting the feed module so the tool loads when opened; that is noted as the next trim. Every page stays under 4% above its limit before PR #1868.

- `/bedchart`: to 671.8 KB (measured 671.3 KB; 2.5% above the pre-1868 limit 655.7 KB)
- `/bedchart/referrals`: to 663.2 KB (measured 662.7 KB; 2.3% above the pre-1868 limit 648.4 KB)
- `/bedchart/ed`: to 607.6 KB (measured 607.1 KB; 1.4% above the pre-1868 limit 599.4 KB)
- `/bedchart/ward/rph-adult-secure`: to 719.5 KB (measured 719.0 KB; 2.7% above the pre-1868 limit 700.6 KB)
- `/bedchart/movements/WF-001`: to 711.8 KB (measured 711.3 KB; 3.6% above the pre-1868 limit 686.9 KB)
- `/bedchart/capacity`: to 685.1 KB (measured 684.6 KB; 1.8% above the pre-1868 limit 673.3 KB)
- `/bedchart/ed/arm-ed`: to 749.1 KB (measured 748.6 KB; 1.1% above the pre-1868 limit 740.6 KB)
- `/bedchart/bed-meeting`: to 644.6 KB (measured 644.1 KB; 1.9% above the pre-1868 limit 632.8 KB)
- `/bedchart/statistics`: to 714.0 KB (measured 713.5 KB; 1.6% above the pre-1868 limit 702.8 KB)
