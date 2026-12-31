import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

import { WF_ICON_SIZES } from "@/components/wf/icon";

function readCss(relPath: string): string {
  return readFileSync(resolve(process.cwd(), relPath), "utf8");
}

describe("Mobile 16px input floor, 44x44px touch targets, 320px DOB overflow & v9 CSS contract", () => {
  it("enforces a 16px (1rem) mobile/coarse-pointer font-size floor across all 14 form and screen CSS modules and 2.75rem min-height on .choice", () => {
    const formCss = readCss("src/components/wf/form.module.css");
    expect(formCss).toMatch(/\.control\s*\{[^}]*font-size:\s*max\(1rem,\s*16px\)/);
    expect(formCss).toMatch(/\.choice\s*\{[^}]*min-height:\s*2\.75rem/);

    const mobileInputModules = [
      "src/components/wf/form.module.css",
      "src/components/ward-management/ward/ward-bed-dossier-drawer.module.css",
      "src/components/ward-management/delays/delays-board.module.css",
      "src/components/ward-management/movements/movement-horizon.module.css",
      "src/components/ward-management/movements/movement-drawer.module.css",
      "src/components/ward-management/movements/movement-workspace-cockpit.module.css",
      "src/components/ward-management/referrals/ward-referral-drawer.module.css",
      // ward-answer-view.module.css left this list on 26 Dec 2026 (F69): its bed count box went, and it has no text box.
      "src/components/ward-management/ward-global-search.module.css",
      // census.module.css left this list with the Patients redesign (D-91): its search and date of birth
      // boxes are the kit's SearchField and DateField, whose `.control` carries the floor above.
      // statistics-nav.module.css left this list on 3 Nov 2026: its phone section select became the kit Menu,
      // so it has no text box to zoom.
      "src/components/ward-management/community/community-team-phone.module.css",
      "src/components/ward-management/ed/ed-board-controls.module.css",
      "src/components/ward-management/ed/ed.module.css",
      "src/components/ward-management/tools/ward-tools-sheet.module.css",
      "src/components/ward-management/referrals/arrival-time-modal.module.css",
    ];
    for (const modPath of mobileInputModules) {
      expect(readCss(modPath), `${modPath} must include max(1rem, 16px)`).toContain("max(1rem, 16px)");
    }
  });

  it("replaces opacity dimming on .row[data-dim='true'] with v9 token colours and adds reduced-motion and tabular-nums in portrait.module.css", () => {
    const portraitCss = readCss("src/components/wf/portrait.module.css");
    const dimBlockMatch = portraitCss.match(/\.row\[data-dim="true"\]\s*\{([^}]*)\}/);
    expect(dimBlockMatch).not.toBeNull();
    expect(dimBlockMatch?.[1]).not.toMatch(/opacity\s*:/);
    expect(portraitCss).toMatch(/prefers-reduced-motion:\s*reduce/);
    expect(portraitCss).toMatch(/\.groupCount\s*\{[^}]*font-variant-numeric:\s*tabular-nums/);
    expect(portraitCss).toMatch(/\.triggerSummary\s*\{[^}]*font-variant-numeric:\s*tabular-nums/);
  });

  it("raises .shortlistOverrideButton and .allocationButtonTouch min-height to at least 2.75rem (44px) and raises --wf-phone-pill-gap to 8px", () => {
    const shortlistCss = readCss("src/components/ward-management/coordinator/shortlist-panel.module.css");
    const overrideMinHeight = shortlistCss.match(/\.shortlistOverrideButton[^{]*\{[^}]*min-height:\s*([\d.]+)rem/);
    expect(Number(overrideMinHeight?.[1])).toBeGreaterThanOrEqual(2.75);
    expect(shortlistCss).not.toMatch(/min-height:\s*2\.125rem/);

    const wfTokens = readCss("src/app/ward-flow-v9-tokens.css");
    expect(wfTokens).toMatch(/--wf-phone-pill-gap:\s*8px/);
  });

  it("prevents 320px horizontal overflow when DOB filter is open in census.module.css", () => {
    const censusCss = readCss("src/components/ward-management/search/census.module.css");
    // The Patients redesign (D-91): with the date of birth open the form grows to at most 560px and
    // never sets a fixed minimum width, so a 320px phone never scrolls sideways.
    const dobOpen = /\.searchForm:has\(\.dobField\)\s*\{([^}]*)\}/u.exec(censusCss)?.[1];
    expect(dobOpen).toBeDefined();
    expect(dobOpen).not.toMatch(/min-width:\s*\d+px/u);
  });

  // out-of-area-third-edition.module.css left this case on 15 Oct 2026: nothing imported it, so it
  // was deleted (fix list 2.4). The live out-of-area sheets are in tests/ward-table-min-width.test.ts.
  it("eliminates 11px font-size fallbacks in referrals.module.css and expands collapsed rail controls to 2.75rem", () => {
    const referralsCss = readCss("src/components/ward-management/referrals/referrals.module.css");
    expect(referralsCss).not.toMatch(/font-size:\s*var\(--t-0,\s*11px\)/);

    const railCss = readCss("src/components/ward-management/shell/ward-rail.module.css");
    // Note 3 (8 Nov 2026): the Bed alerts ring and its place name stand 3.5rem tall, above the 44px floor.
    expect(railCss).toMatch(/\.rail\[data-rail="closed"\]\s+\.compactAlertPip\s*\{[^}]*min-height:\s*3\.5rem/);
    expect(railCss).toMatch(/\.rail\[data-rail="closed"\]\s+\.utilityLink\s*\{[^}]*width:\s*2\.75rem/);
    expect(railCss).toMatch(/\.rail\[data-rail="closed"\]\s+\.userProfileCard\s*\{[^}]*min-height:\s*2\.75rem/);
  });

  // P151: a CSS rule can't be rendered in jsdom (no pseudo-element content), so this one stays a CSS
  // contract here rather than in the drawer's DOM wording test.
  it("P151: the referral drawer's CSS asterisk has empty alt text, so screen readers do not read '* * *'", () => {
    const css = readCss("src/components/ward-management/referrals/ward-referral-drawer.module.css");
    const rule = /\.required::after\s*\{([^}]*)\}/u.exec(css)?.[1] ?? "";
    expect(rule).toMatch(/content:\s*"\*"\s*\/\s*""/u);
  });

  // WF-41 (5 Nov 2026): at ~610px of card width the ED pressure table clipped inside redesign
  // halves, and on a short phone the sticky segment and dock left roughly half the viewport.
  it("WF-41: pressure tables stack and scroll inside their card, and the phone segment unsticks when short", () => {
    const redesign = readCss("src/components/ward-management/statistics/redesign/statistics-redesign.module.css");
    expect(redesign).toMatch(
      /@media\s*\(\s*max-width:\s*80rem\s*\)\s*\{[\s\S]*?\.halves:has\(table\[id="edPressureTable"\]\)[\s\S]*?grid-template-columns:\s*minmax\(0,\s*1fr\)/u,
    );
    expect(redesign).toMatch(
      /@media\s*\(\s*max-width:\s*80rem\s*\)\s*\{[\s\S]*?\.tableWrap:has\(>\s*table\[id="edPressureTable"\]\)[\s\S]*?overflow-x:\s*auto/u,
    );
    const phone = readCss("src/components/ward-management/statistics/statistics-phone.module.css");
    expect(phone).toMatch(
      /@media\s*\(\s*max-height:\s*44rem\s*\)\s*\{[\s\S]*?\.segPinned\s*\{[\s\S]*?position:\s*static/u,
    );
    const v6 = readCss("src/components/ward-management/statistics/statistics-v6.module.css");
    expect(v6).toMatch(/\.tableWrap\s*\{[\s\S]*?overflow-x:\s*auto/u);
  });

  // WF-46 (5 Nov 2026): the access admin's Audit trail read as half-drawn, in small text.
  it("WF-46: the governance event list keeps readable sizes and drops its scroll edge when empty", () => {
    const css = readCss("src/components/ward-management/governance-third-edition.module.css");
    expect(css).toMatch(/\.capturedList\[data-empty\]\s*\{[^}]*animation:\s*none/u);
    expect(css.match(/\n\.eventHeader \{[^}]*\}/u)?.[0] ?? "").toContain("var(--wf-fs-13)");
    expect(css.match(/\n\.eventRow \{\n  width: 100%;[^}]*\}/u)?.[0] ?? "").toContain("var(--wf-fs-14)");
  });

  // WF-44 (5 Nov 2026) styled the live rail's bed card; the card left on 26 Dec 2026 (Josh).
  it("WF-44: the live rail's stylesheet keeps no bed card rules and no empty rule", () => {
    const css = readCss("src/components/ward-management/shell-next/next-rail.module.css");
    expect(css).not.toMatch(/\.(readyStack|readyMetro|capacityCard|occupancyRing|compactAlertCaption)\b/u);
    expect(css, "no empty rule").not.toMatch(/\{\s*\}/u);
  });
});

// Design audit PR 3 (5 Nov 2026): kit, focus and states. These read stylesheets on purpose, since
// jsdom computes no layout, so they live in this listed contract file (CQ-10 ratchet).
const read = readCss;

/** One CSS rule block, from its selector to its closing brace. */
function block(css: string, selector: string): string {
  const start = css.indexOf(`\n${selector} {`);
  expect(start, selector).toBeGreaterThan(-1);
  return css.slice(start, css.indexOf("}", start));
}

describe("offline note: one pinned note at a time", () => {
  it("hides the drawn offline note while a higher note is pinned in the banner holder", () => {
    const css = read("src/app/bedchart/ward-flow-layout.module.css");
    expect(css).toMatch(/\.bannerHolder > \* \+ \[data-wf-offline-slot\]\) > :global\(\[data-wf-offline-note\]\)/u);
  });
});

describe("K1 and K3: kit controls grow with large text in every engine", () => {
  it("buttons, options and fields use a floor (min-height) with an auto height, calc-size only as an extra", () => {
    const button = read("src/components/wf/button.module.css");
    for (const selector of [".b", ".sm", ".lg"]) {
      const rule = block(button, selector);
      expect(rule, selector).toMatch(/min-height: var\(--wf-h-(md|sm|lg)\);\s*height: auto;\s*height: calc-size/u);
      expect(rule, selector).not.toMatch(/\n\s*height: var\(/u);
    }
    const choice = read("src/components/wf/choice.module.css");
    expect(block(choice, ".segItem")).toMatch(/min-height: var\(--wf-target\);\s*height: auto;/u);
    expect(block(choice, ".tab")).toContain("min-height: 34px");
    expect(choice).not.toMatch(/html\) \.segItem\.segItem,\s*:global\(html\) \.ptItem\.ptItem \{\s*height: 30px/u);
    const form = read("src/components/wf/form.module.css");
    expect(block(form, ".in")).toMatch(/min-height: max\(var\(--wf-h-md\), var\(--wf-tablet-tap, 0px\)\);/u);
    expect(block(form, ".in")).not.toMatch(/\n\s*height: var\(--wf-h-md\)/u);
    expect(block(form, ".control")).toContain("align-self: stretch");
    for (const [file, selector] of [
      ["src/components/wf/badge.module.css", ".bd"],
      ["src/components/wf/v10-pass2.module.css", ".pill"],
      ["src/components/wf/live.module.css", ".lv"],
      ["src/components/wf/show-more-row.module.css", ".row"],
      ["src/components/wf/time-presets.module.css", ".preset"],
      ["src/components/wf/feed.module.css", ".upToDate"],
    ] as const) {
      expect(block(read(file), selector), `${file} ${selector}`).toMatch(/\n\s*min-height: /u);
      expect(block(read(file), selector), `${file} ${selector}`).not.toMatch(/\n\s*height: \d/u);
    }
  });
});

describe("chip strip edge fade", () => {
  it("writes the scroll-driven fade as longhands, so the CSS build cannot fold it into a shorthand Chrome drops", () => {
    for (const file of ["src/components/wf/choice.module.css", "src/components/wf/v10-pass2.module.css"]) {
      const css = read(file);
      expect(css, file).not.toMatch(/animation: wfRowFade/u);
      expect(css, file).toMatch(/animation-name: wfRowFade;\s*animation-duration: 1ms;/u);
    }
  });
});

/*
 * F-61 (PR E review, 13 Nov 2026): a kit strip that scrolls sideways fades at its start too once it
 * has scrolled away from the start (never before), and its scroll padding keeps a focused or snapped
 * chip clear of the fades, as the hero and the phone scroll track already did at the right.
 */

const kitCss = (file: string) => readCss(`src/components/wf/${file}`).replace(/\/\*[\s\S]*?\*\//g, "");

/** The keyframe stops of a named animation, as `{ "0%": body, ... }`. */
function keyframes(source: string, name: string): Record<string, string> {
  const start = source.indexOf(`@keyframes ${name} {`);
  expect(start, name).toBeGreaterThan(-1);
  const body = source.slice(start, source.indexOf("\n}", start));
  const stops: Record<string, string> = {};
  for (const match of body.matchAll(/\n\s*([\d%,\s]+?)\s*\{([^}]*)\}/gu)) {
    for (const stop of match[1].split(",")) stops[stop.trim()] = match[2];
  }
  return stops;
}

const startFadeProperty = /@property --wf-row-fade-start \{[^}]*syntax: "<length>";[^}]*initial-value: 0px;/u;
const twoSidedMask =
  /mask-image: linear-gradient\(\s*(?:to right|90deg),\s*transparent 0,\s*(?:black|#000) var\(--wf-row-fade-start\),/u;

describe("kit chip strips fade at the start once scrolled", () => {
  it("adds a start fade to the scroll-driven tab, segment and chip rows, 0 at the start", () => {
    for (const file of ["choice.module.css", "v10-pass2.module.css"]) {
      const source = kitCss(file);
      expect(source, file).toMatch(startFadeProperty);
      const stops = keyframes(source, "wfRowFade");
      expect(stops["0%"], file).toMatch(/--wf-row-fade-start: 0px;/u);
      expect(stops["0%"], file).toMatch(/--wf-row-fade: 24px;/u);
      expect(stops["100%"], file).toMatch(/--wf-row-fade-start: 24px;/u);
      expect(stops["100%"], file).toMatch(/--wf-row-fade: 0px;/u);
    }
    const choice = kitCss("choice.module.css");
    const tabs = choice.match(/\n {2}\.tabs \{([^}]*)\}/u)?.[1] ?? "";
    expect(tabs).toMatch(twoSidedMask);
    expect(tabs).toMatch(/scroll-padding-inline: 24px;/u);
    const tracks = choice.match(/\.seg,\s*\.trk \{([^}]*mask-image[^}]*)\}/u)?.[1] ?? "";
    expect(tracks).toMatch(twoSidedMask);
    expect(tracks).toMatch(/scroll-padding-inline: 24px;/u);

    const pass2 = kitCss("v10-pass2.module.css");
    const chips = pass2.match(/\.chips \{([^}]*animation-name: wfRowFade;[^}]*)\}/u)?.[1] ?? "";
    expect(chips).toMatch(twoSidedMask);
    expect(chips).toMatch(/scroll-padding-inline: 24px;/u);
  });

  it("F54: a kit chip row that slides on a phone fades at its edges, like tabs and segments", () => {
    const choice = kitCss("choice.module.css");
    const rows = choice.match(/\.seg,\s*\.tabs,\s*\.chips \{([^}]*)\}/u)?.[1] ?? "";
    expect(rows).toMatch(/mask-image: linear-gradient\(/u);
    expect(rows).toMatch(/animation-name: wfSegFadeStart, wfSegFadeEnd;/u);
    expect(rows).toMatch(/animation-timeline: scroll\(self inline\);/u);
  });

  it("adds a start fade to the hero chips and cells, with the snap stop clear of it", () => {
    const hero = kitCss("hero-top.module.css");
    expect(hero).toMatch(startFadeProperty);
    const stops = keyframes(hero, "wfRowFadeStart");
    expect(stops["0%"]).toMatch(/--wf-row-fade-start: 0px;/u);
    expect(stops["100%"]).toMatch(/--wf-row-fade-start: 36px;/u);
    const strip = hero.match(/\.chips,\s*\.cells \{([^}]*overflow-x: auto;[^}]*)\}/u)?.[1] ?? "";
    expect(strip).toMatch(twoSidedMask);
    expect(strip).toMatch(/black calc\(100% - var\(--wf-row-fade-end\)\)/u);
    expect(strip).toMatch(/scroll-padding-right: 48px;/u);
    const scrolled =
      hero.match(/@supports \(animation-timeline: scroll\(\)\) \{\s*\.chips,\s*\.cells \{([^}]*)\}/u)?.[1] ?? "";
    expect(scrolled).toMatch(/scroll-padding-left: 48px;/u);
    expect(scrolled).toMatch(/animation-name: wfRowFadeStart, wfRowFadeEnd;\s*animation-duration: 1ms;/u);
    expect(scrolled).toMatch(/animation-timeline: scroll\(self inline\);/u);
  });

  it("adds a start fade to the shared phone chip row, with focus clear of both fades", () => {
    const rows = kitCss("phone-rows.module.css");
    expect(rows).toMatch(startFadeProperty);
    const stops = keyframes(rows, "wfRowFadeStart");
    expect(stops["0%"]).toMatch(/--wf-row-fade-start: 0px;/u);
    expect(stops["100%"]).toMatch(/--wf-row-fade-start: 28px;/u);
    const row = rows.match(/\.chipRow\.chipRow \{([^}]*overflow-x: auto;[^}]*)\}/u)?.[1] ?? "";
    expect(row).toMatch(twoSidedMask);
    expect(row).toMatch(/scroll-padding-inline: 28px;/u);
    const scrolled =
      rows.match(/@supports \(animation-timeline: scroll\(\)\) \{\s*\.chipRow\.chipRow \{([^}]*)\}/u)?.[1] ?? "";
    expect(scrolled).toMatch(/animation-name: wfRowFadeStart;\s*animation-duration: 1ms;/u);
    expect(scrolled).toMatch(/animation-timeline: scroll\(self inline\);/u);
  });
});

describe("K2: fields outside the kit take the kit focus ring", () => {
  it("draws a 2px solid ring with a 2px gap, from the kit token", () => {
    const globals = read("src/app/globals.css");
    const start = globals.indexOf(':where(input:not([type="checkbox"])');
    const rule = globals.slice(start, globals.indexOf("}", start));
    expect(rule).toContain("outline: 2px solid var(--wf-focus-ring, var(--focus));");
    expect(rule).toContain("outline-offset: 2px;");
    expect(rule).not.toContain("outline: 1px");
  });
});

describe("K15: Ward Flow's own z-index tokens", () => {
  it("declares the scale in the v9 tokens with the legacy values, and the kit reads it", () => {
    const tokens = read("src/app/ward-flow-v9-tokens.css");
    for (const [name, value] of [
      ["base", 0],
      ["raised", 10],
      ["chrome", 60],
      ["overlay", 80],
      ["popover", 95],
      ["modal", 100],
      ["toast", 110],
    ] as const) {
      expect(tokens).toContain(`--wf-z-${name}: ${value};`);
      expect(read("src/app/ckb-v2-tokens.css")).toMatch(new RegExp(`--z-${name}: ${value};`, "u"));
    }
    for (const file of ["dialog.module.css", "list-picker.module.css", "overlay.module.css", "phone.module.css"]) {
      expect(read(`src/components/wf/${file}`), file).not.toMatch(/var\(--z-/u);
    }
    expect(read("src/components/ward-management/ed/ed-handover.module.css")).not.toContain("var(--z-overlay, 60)");
  });
});

describe("states", () => {
  it("ST4: the first-load note rests at the foot of the window at every width", () => {
    const note = block(read("src/app/bedchart/ward-flow-layout.module.css"), ".loadingNote");
    expect(note).toContain("bottom: 0.75rem");
    expect(note).not.toContain("top:");
  });

  it("ST8: the offline note rests at the foot of the window, above the dock on a phone", () => {
    const css = read("src/components/ward-management/shell/ward-offline-banner.module.css");
    const banner = block(css, ".banner");
    expect(banner).toContain("position: fixed");
    expect(banner).toContain("bottom: calc(0.75rem + var(--wf-foot-bar-lift, 0px))");
    expect(css).toMatch(/\.banner \{\s*bottom: calc\(\s*var\(--wf-dock-clear/u);
  });

  it("ST8 (PR #1474 review): on paper the offline note prints in the page's flow, not fixed", () => {
    const globals = read("src/app/globals.css");
    const print = globals.slice(globals.indexOf("@media print {\n  [data-wf-offline-note] {"));
    const rule = print.slice(0, print.indexOf("}"));
    expect(rule).toContain("position: static !important");
    expect(rule).toContain("transform: none !important");
    const layout = read("src/app/bedchart/ward-flow-layout.module.css");
    const paper = layout.slice(layout.lastIndexOf("@media print {"));
    expect(paper).toMatch(/\.bannerHolder > :not\(template\)\)::after \{\s*display: none;/u);
  });

  it("K11 (PR #1474 review): a refused select takes no taps", () => {
    const css = read("src/components/wf/form.module.css");
    expect(block(css, ".refusedSelect")).toContain("pointer-events: none");
  });

  it("ST8 (PR #1474 review): the offline note lets taps through and the page ends with room for it", () => {
    const css = read("src/components/ward-management/shell/ward-offline-banner.module.css");
    expect(block(css, ".banner")).toContain("pointer-events: none");
    expect(block(css, ".banner :is(a, button)")).toContain("pointer-events: auto");
    const layout = read("src/app/bedchart/ward-flow-layout.module.css");
    const room = block(layout, ".shellContent:has(> .bannerHolder > :not(template))::after");
    expect(room).toContain('content: ""');
    expect(room).toMatch(/block-size: \d/u);
  });

  it("ST6: the route error panel is drawn from kit tokens, not host classes", () => {
    const panel = read("src/app/bedchart/ward-flow-error-panel.tsx");
    expect(panel).not.toMatch(/--surface-lux|--text-heading|--danger-soft|primaryControl/u);
    expect(panel).toContain('from "@/components/wf"');
    expect(read("src/app/bedchart/ward-flow-error-panel.module.css")).not.toMatch(/#[0-9a-f]{3,6}\b|rgb\(/iu);
  });

  it("D7: the live rail has no Beds nearly full card to overflow (removed 26 Dec 2026)", () => {
    const css = read("src/components/ward-management/shell-next/next-rail.module.css");
    expect(css).toContain(".pinButton");
    expect(css).not.toContain(".capacityHead");
  });

  it("W34: a confirm whose dialog code fails to load keeps editing, never the browser box", () => {
    const confirm = read("src/components/wf/confirm-dialog.tsx");
    expect(confirm).toMatch(/function keepEditing\(current: Pending\) \{\s*settle\(current, false\);/u);
    // PR #1474 review: and says so (the toast provider passes `onUnavailable`).
    expect(confirm).toMatch(/keepEditing\(request\);\s*onUnavailable\?\.\(\);/u);
    // The only browser box left is the no-host fallback (a test or a page outside the app frame).
    expect(confirm.match(/window\.confirm\(/gu)).toHaveLength(1);
  });
});

describe("R-STYLE-3 glare hero ink (lane A)", () => {
  const css = readFileSync(new URL("../src/app/ward-flow-v9-tokens.css", import.meta.url), "utf8");

  /** R-STYLE-3: Bright light must remap the dark-band ink tokens to body ink, in the one glare block. */
  function glareBlock() {
    const start = css.indexOf(':root[data-mode="glare"] {');
    expect(start).toBeGreaterThan(-1);
    return css.slice(start, css.indexOf("\n  }", start));
  }

  it.each([
    ["--wf-hero-ink", "--wf-ink-1"],
    ["--wf-hero-ink-2", "--wf-ink-2"],
    ["--wf-hero-ink-3", "--wf-ink-3"],
    ["--wf-on-hero-ink", "--wf-ink-1"],
  ])("glare remaps %s to body ink %s", (token, ink) => {
    expect(glareBlock()).toMatch(new RegExp(`\\s${token}: var\\(${ink}\\);`));
  });

  it("glare lightens the hero surface so dark ink never sits on slate", () => {
    const block = glareBlock();
    for (const token of ["--wf-hero-1", "--wf-hero-2"]) {
      expect(block).toMatch(new RegExp(`\\s${token}: var\\(--wf-(?:surface-2|track|surface)\\);`));
    }
  });

  it("glare focus ring stays a dark accent, not the white hero ink", () => {
    expect(glareBlock()).toMatch(/--wf-focus-ring: var\(--wf-accent\);/);
  });
});

describe("R-STYLE-1 and R-STYLE-4 one type scale and icon rule (lane A)", () => {
  /** R-STYLE-1 (one type scale), R-STYLE-4 (one icon rule), R-STYLE-10 (typed text stays in its box). */

  const root = process.cwd();
  const read = (path: string) => readFileSync(join(root, path), "utf8");
  const SCALE = new Set([12, 13, 14, 15, 16, 20, 28]);

  const TOKEN_FILES = [
    "src/app/ckb-v2-tokens.css",
    "src/app/ward-flow-v9-tokens.css",
    "src/app/ward-flow-shell-tokens.module.css",
    "src/app/globals.css",
  ];
  const KIT_DIR = "src/components/wf";
  const KIT_CSS = readdirSync(join(root, KIT_DIR))
    .filter((name) => name.endsWith(".module.css"))
    .map((name) => `${KIT_DIR}/${name}`);

  /** Size tokens only: a name on the font scales. Colours such as --text-muted never resolve to a length. */
  const SIZE_TOKEN = /^--(wf-fs-\d+|t-\d+|text-[a-z0-9-]+)$/;

  function strip(css: string): string {
    return css.replace(/\/\*[\s\S]*?\*\//g, "");
  }

  function definitions(): Map<string, string> {
    const defs = new Map<string, string>();
    for (const file of TOKEN_FILES) {
      for (const match of strip(read(file)).matchAll(/(--[a-z0-9-]+)\s*:\s*([^;{}]+);/g)) {
        const [, name, value] = match;
        if (name && value && SIZE_TOKEN.test(name) && !name.endsWith("line-height") && !defs.has(name)) {
          defs.set(name, value.trim());
        }
      }
    }
    return defs;
  }

  /** A size in px, or null when it is not a plain length we can resolve (inherit, em, %, a colour). */
  function toPx(value: string, defs: Map<string, string>, depth = 0): number | null {
    const v = value.trim();
    if (depth > 6) return null;
    const length = /^(-?[\d.]+)(px|rem)$/.exec(v);
    if (length) return Number(length[1]) * (length[2] === "rem" ? 16 : 1);
    const variable = /^var\(\s*(--[a-z0-9-]+)\s*(?:,[^)]*)?\)$/.exec(v);
    if (variable) {
      const target = defs.get(variable[1]!);
      return target ? toPx(target, defs, depth + 1) : null;
    }
    // max(12px, 0.75rem) and similar: the first argument is the intended size.
    const fn = /^(?:max|min)\(\s*([^,]+),/.exec(v);
    if (fn) return toPx(fn[1]!, defs, depth + 1);
    return null;
  }

  /** The size inside a `font:` shorthand: the length or var() that sits before `/ line-height`. */
  function shorthandSize(value: string): string | null {
    const sized = /(var\(--[a-z0-9-]+\)|[\d.]+(?:px|rem))\s*\//.exec(value);
    return sized?.[1] ?? null;
  }

  describe("R-STYLE-1: one type scale", () => {
    const defs = definitions();

    it("every font size token resolves onto 12, 13, 14, 15, 16, 20 or 28 px", () => {
      const off: string[] = [];
      for (const [name, value] of defs) {
        const px = toPx(value, defs);
        if (px !== null && !SCALE.has(px)) off.push(`${name}: ${value} = ${px}px`);
      }
      expect(off).toEqual([]);
      expect(defs.size).toBeGreaterThan(15);
    });

    it("keeps every --t-* and --text-* step on the --wf-fs-* scale", () => {
      const pointed =
        /^--(t-\d+|text-(xs|sm|body|md|lg|xl|hero|3xs|2xs|sm-minus|base-minus|lg-minus|2xl-minus|3xl-minus))$/;
      let seen = 0;
      for (const [name, value] of defs) {
        if (!pointed.test(name)) continue;
        seen += 1;
        // Literal rem values stay, because the token contracts pin them; each must be a scale step.
        const px = toPx(value, defs);
        expect(px !== null && SCALE.has(px), `${name}: ${value}`).toBe(true);
      }
      expect(seen).toBeGreaterThan(15);
    });

    it("kit stylesheets set font sizes only on the scale", () => {
      const off: string[] = [];
      for (const file of KIT_CSS) {
        const css = strip(read(file));
        for (const match of css.matchAll(/(?:^|[;{\s])(font-size|font)\s*:\s*([^;}]+)/g)) {
          const [, prop, value] = match;
          if (!prop || !value) continue;
          const token = prop === "font" ? shorthandSize(value) : value.trim();
          if (!token) continue;
          const px = toPx(token, defs);
          if (px !== null && !SCALE.has(px)) off.push(`${file}: ${prop}: ${value.trim()} (${px}px)`);
        }
      }
      expect(off).toEqual([]);
    });

    it("the hero's figures are 20 in Geist Mono, labels 13, action titles 14", () => {
      const css = strip(read(`${KIT_DIR}/hero-top.module.css`));
      expect(css).toMatch(/\.figValue\s*\{[^}]*font:\s*600 var\(--wf-fs-20\)[^}]*var\(--wf-mono\)/);
      expect(css).toMatch(/\.figLabel\s*\{[^}]*font:\s*400 var\(--wf-fs-13\)/);
      expect(css).toMatch(/\.actTitle\s*\{[^}]*font:\s*600 var\(--wf-fs-14\)/);
    });
  });

  describe("R-STYLE-4: one icon rule", () => {
    it("one global rule sets every Lucide stroke to 1.75", () => {
      expect(strip(read("src/app/globals.css"))).toMatch(/svg\.lucide\s*\{\s*stroke-width:\s*1\.75;\s*\}/);
    });

    it("the kit icon sizes are 14, 16, 18 and 21", () => {
      expect([...WF_ICON_SIZES]).toEqual([14, 16, 18, 21]);
    });
  });

  describe("R-STYLE-10: typed text never leaves its box", () => {
    it("the global kit class breaks long strings anywhere", () => {
      expect(strip(read("src/app/globals.css"))).toMatch(/\.wf-typed\s*\{[^}]*overflow-wrap:\s*anywhere/);
    });

    it.each(["feed.tsx", "card.tsx", "formal-name.tsx", "table.tsx"])("%s applies it", (file) => {
      expect(read(`${KIT_DIR}/${file}`)).toContain('"wf-typed"');
    });
  });
});

describe("R-STYLE-5 toast place and clamp (lane A)", () => {
  it("REG-168: the toast also clears the icon rail from 1001px to 1200px", () => {
    expect(readCss("src/components/ward-management/shell/ward-rail.module.css")).toMatch(
      /@media \(min-width: 62\.5625rem\) and \(max-width: 75rem\) \{\s*:global\(html\):has\(\.rail\) \{\s*--wf-toast-rail-clear: 4rem;/u,
    );
  });

  const css = readCss("src/components/wf/overlay.module.css");

  describe("toast place and clamp styles", () => {
    it("clamps to two lines with no single-line ellipsis", () => {
      expect(css).toMatch(/\.toast\[data-clamp\] \.toastTitle,[\s\S]*?-webkit-line-clamp: 2;/);
      expect(css).toContain('.toast[data-clamp][data-expanded="true"]');
    });

    it("stacks bottom left at all times, so an open modal drawer never moves it or hides its foot", () => {
      expect(css).toMatch(
        /right: auto;[^}]*left: calc\(var\(--wf-toast-rail-clear, 0px\) \+ var\(--wf-s-3\)\);[^}]*align-items: flex-start/,
      );
      expect(css).not.toMatch(/right: calc\(min\(32rem, 100vw\) \+ var\(--wf-s-6\)\)/);
    });
  });
});

describe("Printed list contract (design lane A, 14 Nov 2026)", () => {
  it("keeps the global button hide but restores [data-print-show] as plain text", () => {
    const css = readCss("src/app/globals.css");
    expect(css).toMatch(/header,\s*nav,\s*button\s*\{\s*display:\s*none\s*!important/);
    expect(css).toMatch(/\[data-print-show\]\s*\{[^}]*display:\s*revert\s*!important/);
    expect(css).toMatch(/\[data-print-show\]\s*\{[^}]*border:\s*0\s*!important/);
    expect(css).toMatch(/\[data-print-show\]\s*\{[^}]*color:\s*#000\s*!important/);
  });

  it("prints Alerts titles and Patients group headings by test id, with no hero and no count line", () => {
    const css = readCss("src/app/ward-flow-print.css");
    expect(css).toContain('[data-testid="ward-alerts-page"] [data-testid="ward-alerts-open"]');
    expect(css).toContain('tbody[id^="ward-patient-search-group-"] th > button');
    expect(css).toMatch(
      /\[data-testid="ward-alerts-hero"\],\s*\[data-testid="ward-alerts-today"\],[^{]*\[data-testid="ward-patient-search-cockpit"\][^{]*\{\s*display:\s*none/,
    );
    expect(css).toContain('content: "Downtime"');
  });
});

/**
 * 16 Nov 2026 live demo walk, layout fixes: nothing cut at 1280 on the ED board tools, the officer
 * transport rows and Add patient's sex hint, and a tighter Referrals phone top. CSS contract only;
 * the look is checked in a browser.
 */
const readLaneB = readCss;

/** The first rule block for a selector, from the selector to its closing brace. */
function laneBBlock(css: string, selector: string): string {
  const start = css.indexOf(`${selector} {`);
  expect(start, selector).toBeGreaterThan(-1);
  return css.slice(start, css.indexOf("}", start));
}

describe("ED handover tools at 1280", () => {
  const css = readLaneB("src/components/ward-management/ed/ed-handover.module.css");

  it("wraps the tool row instead of squeezing Export and Enlarge", () => {
    const tools = laneBBlock(css, ".handoverTools");
    expect(tools).toContain("flex-wrap: wrap");
    expect(tools).toContain("justify-content: flex-end");
    expect(laneBBlock(css, ".handoverTools > *")).toContain("flex-shrink: 0");
    expect(laneBBlock(css, ".handoverHead")).toContain("flex-wrap: wrap");
  });

  it("lets only the search box give way", () => {
    expect(laneBBlock(css, ".handoverTools > .handoverSearch")).toContain("flex: 0 1 15rem");
  });
});

describe("officer transport rows above phone width", () => {
  const css = readLaneB("src/components/ward-management/officer/officer.module.css");

  it("wraps the ETA and forms words rather than cutting them", () => {
    const media = css.slice(css.indexOf("16 Nov live walk: at 1280 the ETA cell"));
    expect(laneBBlock(media, ".jobsTable .etaCell")).toContain("white-space: normal");
    expect(laneBBlock(media, ".jobsTable .etaCell")).toContain("flex-wrap: wrap");
    // Role audit 14 Dec 2026 (D-446): a long moment ("10:13 pm, 48 days ago") was cut off, so the
    // bold time may now wrap at its spaces instead of staying on one line.
    expect(laneBBlock(media, ".jobsTable .etaCell b")).toContain("white-space: normal");
    expect(laneBBlock(media, ".jobsTable .etaCell b")).not.toContain("ellipsis");
    expect(laneBBlock(media, ".jobsTable .formsCell > span:last-child")).toContain("white-space: normal");
  });

  it("gives the forms column 14% of the table", () => {
    expect(laneBBlock(css, ".jobsTable th:nth-child(4)")).toContain("width: 14%");
  });
});

describe("Add patient sex hint", () => {
  it("wraps the hint in full, never with an ellipsis", () => {
    const hint = laneBBlock(readLaneB("src/components/ward-management/patients/add-patient.module.css"), ".choiceHint");
    expect(hint).not.toContain("ellipsis");
    expect(hint).not.toContain("nowrap");
  });

  // D-341 / D-359 (5 Dec 2026): Gender joined Sex as a pair. Each takes a whole row on a phone
  // (grid-column 1 / -1) and they sit side by side on wider screens.
  it("puts Sex and Gender each on a row of their own on a phone, side by side when wider", () => {
    const source = readLaneB("src/components/ward-management/patients/add-patient.tsx");
    expect(source.split("cx(styles.choiceField, styles.choicePair)").length - 1).toBe(2);
    const css = readLaneB("src/components/ward-management/patients/add-patient.module.css");
    expect(laneBBlock(css, ".choicePair")).toContain("grid-column: 1 / -1");
  });
});

describe("Referrals phone top", () => {
  it("closes the gaps between the top's rows on a phone", () => {
    const css = readLaneB("src/components/ward-management/referrals/referral-board-top.module.css");
    const phone = css.slice(css.lastIndexOf("@media (max-width: 46.4375rem)"));
    expect(laneBBlock(phone, ".heroTop.heroTop")).toContain("gap: var(--wf-s-3)");
    expect(laneBBlock(phone, ".heroTop.heroTop")).toContain("margin-top: var(--wf-s-2)");
    expect(readLaneB("src/components/ward-management/referrals/referral-board-top.tsx")).toContain(
      "className={top.heroTop}",
    );
  });
});

describe("F14: short text links reach a 44px tap area on a phone without moving the layout", () => {
  const TOUCH = String.raw`@media \(max-width: 46\.4375rem\), \(pointer: coarse\) \{`;
  it.each([
    ["ward-management/delays/legal-forms-legend.module.css", ".fold > summary", "-13px 0"],
    ["ward-management/handover-own-work.module.css", ".link", "-2px 0"],
    ["ward-management/ed/ed-needs-you.module.css", ".linksFoot a", "-8px 0 -4px"],
    ["wf/hero-top.module.css", ".bandAsideLink", "-14px 0 0"],
  ])("%s %s", (file, selector, inset) => {
    const source = readFileSync(new URL(`../src/components/${file}`, import.meta.url), "utf8");
    const name = selector.replace(".", "\\.");
    expect(source).toMatch(
      new RegExp(
        `${TOUCH}\\s*${name} \\{\\s*position: relative;\\s*(?:z-index: 1;\\s*)?\\}\\s*${name}::after \\{\\s*content: "";\\s*position: absolute;\\s*inset: ${inset};`,
        "u",
      ),
    );
  });
});

describe("F14: the Movements ward link is 44px tall itself", () => {
  it("uses its own box, not an overlay a group's last row can clip", () => {
    const css = readLaneB("src/components/ward-management/movements/movement-flow.module.css");
    const phone = css.slice(css.lastIndexOf("@media (max-width: 46.4375rem), (pointer: coarse)"));
    expect(laneBBlock(phone, ".wardLink")).toContain("min-block-size: var(--ward-tap, 2.75rem)");
    expect(phone).not.toContain(".wardLink::after");
  });
});
