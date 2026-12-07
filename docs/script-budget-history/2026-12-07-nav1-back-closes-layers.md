# 7 December 2026: NAV-1, Back closes the top-most sheet or dialog (D-412)

The shared kit layers (`Sheet`, `Dialog`, `PhoneSheet`) now register one history entry each, through
`use-back-closes-layer.ts`, so Back closes the top-most one. The added code is about 0.7 KB gzipped on
the two screens that load it first. Measured on a local production build, this branch alone, with the
helper already trimmed to the smallest form that keeps the behaviour its tests cover. Each raise stays
well under the 5 KB per screen rule:

- `/bedchart` 645.0 to 645.7 KB (measured 645.2 KB)
- `/bedchart/ward/rph-adult-secure` 683.5 to 684.5 KB (measured 684.0 KB)
