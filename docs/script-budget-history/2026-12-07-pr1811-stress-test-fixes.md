# 7 December 2026: the stress-test bug fixes (PR 1811)

PR 1811 fixes twelve bugs found in the 7 December end-to-end bug hunt. Most of the growth is shared code
every screen loads: the dismissing-tap and repeat-tap guards in the shared Sheet, Dialog and Menu, the
page-title focus fallback and the idle preload of the New menu (so it works offline). A first build also
pulled the lazy referral match panel's state hook into the Referrals page (about 3 KB) through one constant
import; that was trimmed by moving the constant to its own module. A later seam fix routed the shell's
tap guard through the menu leaf, which pulled the late-loaded menu into the first download; that was
trimmed by routing it through the Sheet leaf the shell already loads. Nothing else removable was found.

Webpack's chunk splitting moved these figures by up to about 3 KB between builds of near-identical
code (the same split chunk landing whole or in two pieces), so each budget is set at the highest CI
measurement seen on this PR plus 0.3 KB. Each raise stays under the 5 KB per screen rule (CI, PR merged
with main 8d7b13ed8; main alone in brackets):

- `/bedchart` 641.6 to 645.0 KB (highest 644.5 KB, a local build; main alone 641.6 KB)
- `/bedchart/referrals` 628.3 to 633.2 KB (highest 632.9 KB; main alone 627.2 KB)
- `/bedchart/ed` 584.0 to 588.8 KB (highest 588.5 KB; main alone 583.6 KB)
- `/bedchart/ward/rph-adult-secure` 680.8 to 683.5 KB (highest 683.2 KB; main alone 680.3 KB)
- `/bedchart/movements/WF-001` 663.1 to 667.9 KB (highest 667.6 KB; main alone 662.7 KB)
- `/bedchart/ed/arm-ed` 723.8 to 727.8 KB (highest 727.5 KB; main alone 722.8 KB)
- `/bedchart/statistics` 687.3 to 691.4 KB (highest 691.1 KB; main alone 686.8 KB)
