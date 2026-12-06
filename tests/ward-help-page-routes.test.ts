import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";

import { describe, expect, it } from "vitest";

import { PAGE_HELP } from "@/components/ward-management/help/ward-help-content";
import { MORE_PAGE_HELP } from "@/components/ward-management/help/ward-help-pages-more";
import { MORE_PAGES } from "@/components/ward-management/help/ward-help-screen-tours-pages";

/**
 * Help names a page by its address pattern. A pattern that matches no real page, or only a route that
 * redirects (the old Compare, Services, Wards, EDs and Teams statistics pages), can never show its help.
 */

const APP = join(process.cwd(), "src", "app", "bedchart");

function pages(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return pages(path);
    return name === "page.tsx" ? [path] : [];
  });
}

/** A real address for each page, with a stand-in for every dynamic part, and whether it redirects. */
const ROUTES = pages(APP).map((file) => {
  const segments = relative(APP, join(file, "..")).split(sep).filter(Boolean);
  const real = segments.filter((segment) => !/^\(.*\)$/.test(segment));
  const path = `/bedchart${real.length ? "/" : ""}${real
    .map((segment) => (/^\[\.\.\..+\]$/.test(segment) ? "a/b" : /^\[.+\]$/.test(segment) ? "sample-id" : segment))
    .join("/")}`;
  // A page that only redirects draws nothing. One that redirects an odd address but draws JSX otherwise is real.
  const source = readFileSync(file, "utf8");
  return { path, redirects: /\bredirect\(/.test(source) && !/<[A-Za-z]/.test(source.replace(/\/\*[\s\S]*?\*\//g, "")) };
});

const LIVE = ROUTES.filter((route) => !route.redirects).map((route) => route.path);

const PATTERNS: { id: string; path: RegExp }[] = [
  ...PAGE_HELP.map((help) => ({ id: `page help ${help.id}`, path: help.path })),
  ...MORE_PAGE_HELP.map((help) => ({ id: `page help ${help.id}`, path: help.path })),
  ...MORE_PAGES.flatMap((around) => (around.page ? [{ id: `tour ${around.screen}`, path: around.page.path }] : [])),
];

describe("Help page addresses", () => {
  it("finds the app's routes and some that redirect", () => {
    expect(LIVE.length).toBeGreaterThan(30);
    expect(ROUTES.some((route) => route.redirects)).toBe(true);
    expect(PATTERNS.length).toBeGreaterThan(20);
  });

  it("matches every page pattern to at least one real route that does not redirect", () => {
    const dead = PATTERNS.filter((pattern) => !LIVE.some((route) => pattern.path.test(route))).map(
      (pattern) => `${pattern.id}: ${pattern.path}`,
    );
    expect(dead).toEqual([]);
  });
});
