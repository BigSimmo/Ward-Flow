# Desk guide: Keys and interactions

<!-- last-checked: 2026-12-19 -->

The keys BedChart answers to. Each line is copied from Help in the app, under Keyboard shortcuts.

| Key       | What it does                                                                                                                                                                                  | Where it is handled                                                                        |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `/`       | Search, from the box in the header. On Find, On-call and Settings it uses that page's own box.                                                                                                | `search/search-shortcut.ts`                                                                |
| `Ctrl+K`  | Search, even with single-key shortcuts off. Cmd+K on a Mac.                                                                                                                                   | `search/search-shortcut.ts`                                                                |
| `Shift+T` | Open Alerts.                                                                                                                                                                                  | `shell/ward-rail-preferences.ts`                                                           |
| `Shift+A` | Open Activity.                                                                                                                                                                                | `shell/ward-rail-preferences.ts`                                                           |
| `Shift+R` | Start a new referral.                                                                                                                                                                         | `shell/ward-rail-preferences.ts`                                                           |
| `[`       | Fold the side menu to icons, or open it again.                                                                                                                                                | `shell-next/next-rail-body.tsx`                                                            |
| `Alt+N`   | Jump to the newest notice's button, and back. Option+N on a Mac.                                                                                                                              | `../wf/toast-keyboard.ts`                                                                  |
| `G`       | Go to a page: press G, then H Home, E ED, W Waiting, B Wards (Capacity for a desk that has it), D Discharges, R Referrals, C Capacity, S Statistics. Pages your desk cannot open are skipped. | `shell/ward-goto-shortcuts.ts`                                                             |
| `Esc`     | Close what is open, or step back.                                                                                                                                                             | Each dialog and drawer                                                                     |
| `?`       | Show these shortcuts. On Handover and Referrals, list that page's own keys.                                                                                                                   | `help/ward-shortcuts-key.ts`, `handover/handover-page.tsx`, `referrals/referral-board.tsx` |

Paths are under `src/components/ward-management/`.
