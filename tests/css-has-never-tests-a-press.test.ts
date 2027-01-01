import { globSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * Speed review (1 Jan 2027). With `:hover` or `:active` anywhere inside a `:has(...)`, the browser
 * restyles the whole page on every press and every mouse move, on any page that loads that style:
 * about 0.2 s of a tap on a slow phone. Put the state outside instead: `.card:hover:has(> .link)`,
 * not `.card:has(> .link:hover)`.
 */
function pressInsideHas(css: string): string[] {
  const text = css.replace(/\/\*[\s\S]*?\*\//gu, "");
  const found: string[] = [];
  for (const match of text.matchAll(/:has\(/gu)) {
    const start = match.index + match[0].length;
    let depth = 1;
    let end = start;
    while (end < text.length && depth > 0) {
      if (text[end] === "(") depth++;
      if (text[end] === ")") depth--;
      end++;
    }
    const inside = text.slice(start, end - 1);
    if (/:(?:hover|active)\b/u.test(inside)) found.push(inside.trim());
  }
  return found;
}

describe("no style makes every press restyle the whole page", () => {
  it("recognises the slow form and not the quick one", () => {
    expect(pressInsideHas(".a:has(> .b:is(.c, .d):active)::before {}")).toHaveLength(1);
    expect(pressInsideHas(".a:active:has(> .b:not(.c))::before {} .b:hover {} /* :has(:hover) */")).toEqual([]);
  });

  it("holds for every stylesheet", () => {
    const sheets = globSync("src/**/*.css");
    expect(sheets.length).toBeGreaterThan(100);
    const slow = sheets.flatMap((file) =>
      pressInsideHas(readFileSync(file, "utf8")).map((inside) => `${file}: :has(${inside})`),
    );
    expect(slow).toEqual([]);
  });
});
