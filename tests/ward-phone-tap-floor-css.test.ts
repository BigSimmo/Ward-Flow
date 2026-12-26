import { readFileSync } from "node:fs";
import postcss from "postcss";
import { describe, expect, it } from "vitest";

/**
 * 152 (friction, 18 Dec 2026): on a phone no tap target is under 40px. jsdom has no layout, so this pins
 * the source contract: each link below has a phone block that adds its height as padding and takes it
 * back with a negative margin (the drawn size does not move), or sets a 40px floor outright.
 */
const HOME = "src/components/ward-management/coordinator/";
const CASES: Array<{ file: string; selectors: string[] }> = [
  { file: "src/components/ward-management/movements/movement-flow.module.css", selectors: [":is(a, button).name"] },
  { file: `${HOME}home-cards.module.css`, selectors: [".headLink", ".leverToggle"] },
  { file: `${HOME}home-list.module.css`, selectors: [".headLink"] },
  { file: `${HOME}home-later-today.module.css`, selectors: [".name", ".link"] },
  { file: `${HOME}home-pinned.module.css`, selectors: [".name"] },
  { file: `${HOME}home-activity.module.css`, selectors: [".textButton"] },
  { file: "src/components/ward-management/shell/ward-bar.module.css", selectors: [".tallyDepartments a"] },
  { file: `${HOME}since-last-look-links.module.css`, selectors: [".wardRow"] },
];

function phoneDecls(css: string, selector: string): Map<string, string> {
  const found = new Map<string, string>();
  postcss.parse(css).walkAtRules("media", (media) => {
    if (!/max-width:\s*46\.4375rem/.test(media.params)) return;
    media.walkRules((rule) => {
      if (!rule.selectors.map((s) => s.trim().replace(/\s+/g, " ")).includes(selector)) return;
      rule.each((child) => {
        if (child.type === "decl") found.set(child.prop, child.value);
      });
    });
  });
  return found;
}

describe("phone tap floor (152)", () => {
  for (const { file, selectors } of CASES) {
    const css = readFileSync(file, "utf8");
    for (const selector of selectors) {
      it(`${file.split("/").pop()} ${selector} reaches 40px high at phone width`, () => {
        const decls = phoneDecls(css, selector);
        const floor = decls.get("min-block-size");
        const padding = decls.get("padding-block");
        const margin = decls.get("margin-block");
        const paddedBack = padding !== undefined && margin !== undefined && margin === `-${padding.replace(/^-/, "")}`;
        const viaFloor = floor === "40px";
        expect(paddedBack || viaFloor, `${selector}: ${JSON.stringify([...decls])}`).toBe(true);
        if (paddedBack && !viaFloor) expect(parseInt(padding!, 10) * 2).toBeGreaterThanOrEqual(24);
      });
    }
  }
});
