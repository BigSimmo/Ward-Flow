# 7 December 2026: the X-loop and autofill fix (PR 1808 follow-up)

Main's build after PR 1808 measured `/bedchart/statistics` at 686.8 KB, 0.3 KB over its 686.5 KB limit, so
`main` went red and the release could not run. PR 1808 added the shell bar's drawer-close approval (shared code
every screen loads) and `autoComplete="off"` on two Statistics search boxes. The two Statistics attributes are
taken back out here (the global autofill rule covers those boxes), and nothing else removable was found. The
raise is well under the 5 KB per screen rule and sits 0.5 KB above the CI measurement:

- `/bedchart/statistics` 686.5 to 687.3 KB (0.8 KB; measured 686.8 KB)
