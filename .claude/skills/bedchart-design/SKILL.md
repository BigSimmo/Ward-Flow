---
name: bedchart-design
description: Use when building, mocking up or reviewing any BedChart (Ward Flow) screen, so it follows the locked BedChart design system and Josh's design rules.
---

# BedChart design

BedChart (this repository) is a psychiatric bed-flow prototype on synthetic data. Its look is locked. Your job is to make each screen simpler, clearer and more polished, never plainer or worse.

## Sources of truth (read before designing)

1. The master design artifact (https://claude.ai/artifact/91BETDiimnJVbyeCb2sxcK) and its newest screens. Copy the shell (sidebar, header, kit, tokens) from there, never from the running app on main, which can lag.
2. `docs/design/DESIGN-SYSTEM.md`: tokens, kit, variation zone and the pre-PR checklist.
3. `docs/ward-flow/decisions.md` before removing or restyling anything an owner ruling protects.

## Guiding statement

"BedChart should feel effortless to use and beautiful to look at. Every screen shows each fact once, has the fewest controls it needs, and works the same way everywhere."

## House rules

- Answer first: the hero title answers the page's question in five seconds.
- Calm and dense, never empty or flat. Simplifying must not strip visual richness.
- Tokens only (`--wf-*`): no raw hex, px sizes, radii, shadows or timings in a screen. Type scale 12/13/14/15/16/20/28px; 12px is the floor. Space 4/8/12/16/24/32. Motion from `--wf-t-*` and `--wf-ease-*`.
- Colour means state. Red means act now and nothing else. Words stay neutral ink.
- No coloured side edges or stripes on any row, card or tile.
- Kit parts only (buttons, badges, choices, tabs, empty state, sheets). No one-off pills or chips.
- One filled button per panel; at most one on-hero button plus one quick-link chip row.
- Icons: Lucide at 1.75 stroke; status marks from `StatusGlyph`, never typed symbols or emoji.
- Phone controls 40px with a 48px tap cover; Accept, Pull and Decline stay a full 48px (D-94); desktop tabs 30px.
- One signature part per page, inside the variation-zone limits.
- No clinical choice pre-selected. Referring to a full ward must always work.
- Words: plain Australian English, sentence case, one to three word labels; on-screen times am/pm, printed legal times 24-hour (D-219, D-254).
- The footer keeps its synthetic-data notice, and the TV view and printouts keep a small mark (DESIGN-SYSTEM.md, App bar).

## Process

1. New layouts and anything clinical: mock-up first, built as a real page, with before and after shots. Small low-risk fixes that copy the master exactly may be built directly and shown afterwards.
2. Compare side by side with the master's current Home and Ward at 390, 820, 1280 and 1440, light and dark (plus 200% text on phone).
3. An independent reviewer who did not build it passes it against the master before Josh sees it. It must clearly look better than before.
4. Check tall full-page screenshots in a real viewport too: they make sticky bars look wrong.
5. Questions for Josh: numbered, one recommendation each, as decision cards.

## Never

- Real patient data, names or typed text in URLs, screenshots, logs or memory.
- A look that is plainer, emptier or more generic than before.
- Building with Fable: Fable judges design; Opus or Sonnet build (Josh, 19 Nov 2026, on cost).
