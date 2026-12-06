# 7 December 2026: the X-loop and autofill fix (PR 1808 follow-up)

Main's build after PR 1808 measured `/bedchart/statistics` at 686.8 KB, 0.3 KB over its 686.5 KB limit, so
`main` went red and the release could not run. PR 1808 added the shell bar's drawer-close approval (shared code
every screen loads) and `autoComplete="off"` on two Statistics search boxes. The two Statistics attributes are
taken back out here (the global autofill rule covers those boxes), and nothing else removable was found. The
raise is well under the 5 KB per screen rule and sits 0.5 KB above the CI measurement:

- `/bedchart/statistics` 686.5 to 687.3 KB (0.8 KB; measured 686.8 KB)

Main's build after this raise merged (8d7b13ed8) then measured Home, `/bedchart`, at 641.604 KB against its
641.6 KB limit: 0.004 KB over, from the same shared shell-bar code every screen loads. Nothing removable was
found in that code (two small exported functions the three shell bars need). The raise is 0.6 KB:

- `/bedchart` 641.6 to 642.2 KB (0.6 KB; measured 641.6 KB)
