# 6 December 2026, PR 1805: the ten approved friction items (D-396)

CI measured this PR over three limits by 0.1 to 0.5 KB. The growth is the friction items in shared code that
these screens load (D12's direct link from a ready-bed figure in the count breakdown, and the D3 to D17 wording
and control changes). The changes already reuse existing components; nothing removable was found. Each raise is
well under the 5 KB per screen rule and sits about 0.5 KB above the CI measurement:

- `/bedchart/referrals` 627.8 to 628.3 KB (0.5 KB; measured 627.8 KB)
- `/bedchart/ed/arm-ed` 722.8 to 723.8 KB (1.0 KB; measured 723.3 KB)
- `/bedchart/statistics` 685.9 to 686.5 KB (0.6 KB; measured 686.0 KB)
