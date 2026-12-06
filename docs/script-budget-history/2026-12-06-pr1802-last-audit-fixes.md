# 6 December 2026, PR 1802: last audit fixes and the two approved mock-ups (D-394, D-395)

CI measured this PR over four limits. The growth is the approved Sighted control for the sending ED and ward
and the delay-reason ask in "Why are they not leaving?" (D-395), plus K2's "Undo until" toast (D-394). A trim
came first: this PR also deletes 19 unused files (D-395), and the Sighted control loads lazily. The rest is new
behaviour. Each raise is under the 5 KB per screen rule and sits about 0.5 KB above the CI measurement:

- `/bedchart` 638.6 to 641.6 KB (3.0 KB; measured 641.1 KB)
- `/bedchart/ed` 583.4 to 584.0 KB (0.6 KB; measured 583.5 KB)
- `/bedchart/ward/rph-adult-secure` 679.6 to 680.8 KB (1.2 KB; measured 680.3 KB)
- `/bedchart/movements/WF-001` 662.3 to 663.1 KB (0.8 KB; measured 662.6 KB)
