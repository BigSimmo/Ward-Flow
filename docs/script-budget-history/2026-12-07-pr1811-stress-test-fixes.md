# 7 December 2026: the stress-test bug fixes (PR 1811)

PR 1811 fixes twelve bugs found in the 7 December end-to-end bug hunt. Most of the growth is shared code
every screen loads: the dismissing-tap and repeat-tap guards in the shared Sheet, Dialog and Menu, the
page-title focus fallback and the idle preload of the New menu (so it works offline). A first build also
pulled the lazy referral match panel's state hook into the Referrals page (about 3 KB) through one constant
import; that was trimmed by moving the constant to its own module. Nothing else removable was found. Each
raise is under the 5 KB per screen rule and sits about 0.5 KB above the CI measurement of this PR merged
with main 8d7b13ed8:

- `/bedchart` 641.6 to 643.4 KB (measured 642.9 KB; main alone 641.6 KB)
- `/bedchart/referrals` 628.3 to 629.0 KB (measured 628.5 KB; main alone 627.2 KB)
- `/bedchart/ed` 584.0 to 585.3 KB (measured 584.8 KB; main alone 583.6 KB)
- `/bedchart/ward/rph-adult-secure` 680.8 to 682.4 KB (measured 681.9 KB; main alone 680.3 KB)
- `/bedchart/movements/WF-001` 663.1 to 664.4 KB (measured 663.9 KB; main alone 662.7 KB)
- `/bedchart/ed/arm-ed` 723.8 to 724.6 KB (measured 724.1 KB; main alone 722.8 KB)
- `/bedchart/statistics` 687.3 to 688.5 KB (measured 688.0 KB; main alone 686.8 KB)
