# 7 December 2026: Back closes an open sheet (PR 1813)

PR 1813 adds one shared rule to the kit's Sheet and PhoneSheet so the phone or browser Back closes an open
sheet first (D-425). It is shared code every screen loads (about 1 KB gzipped). Nothing removable was
found: the rule is one small module with no new dependencies.

Main had already passed five budgets on its own when this PR was merged with it (main 9d2330b59), so each
budget is set at the CI measurement of this PR merged with main plus 0.5 KB, under the 5 KB per screen
rule (main alone in brackets):

- `/bedchart` 645.0 to 647.2 KB (measured 646.7 KB; main alone 646.2 KB)
- `/bedchart/ed` 588.8 to 589.4 KB (measured 588.9 KB; main alone 587.8 KB)
- `/bedchart/ward/rph-adult-secure` 683.5 to 685.8 KB (measured 685.3 KB; main alone 684.4 KB)
- `/bedchart/movements/WF-001` 667.9 to 668.5 KB (measured 668.0 KB; main alone 668.0 KB)
- `/bedchart/statistics` 691.4 to 692.0 KB (measured 691.5 KB; main alone 691.0 KB)
