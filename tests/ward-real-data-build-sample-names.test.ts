/**
 * D-440 (SEC-1, Josh 13 Dec 2026): the demo bundle stays loadable before sign-in, and a real-data
 * build must never ship the synthetic sample people.
 *
 * A real-data build is the live shared one (`NEXT_PUBLIC_WARD_SHARED_ENABLED=true`): next.config's
 * webpack hook swaps every module `LIVE_BUILD_DEMO_DATA` matches for the stand-in
 * (live-build/ward-no-demo-data.ts), and the mock-up viewer for its stub. This test walks the module graph that build would bundle, from
 * every app route file, with the same swap, without running `next build`. It fails when any module
 * still reachable spells a sample person's name, so a new import of a demo file the swap does not
 * cover, or a sample name pasted into ordinary screen code, is caught at test time.
 *
 * The prototype (demo) build is the same walk with no swap: it must still reach the sample people,
 * so the demo keeps loading before sign-in.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { LIVE_BUILD_DEMO_DATA, LIVE_BUILD_MOCKUP_VIEWER } from "../next.config";
import { wardPatients } from "@/components/ward-management/ward-patients-seed";
import { generatedMovementPatients } from "@/components/ward-management/ward-movements";
import { generatedOccupantPatients } from "@/components/ward-management/ward-admissions-seed";
import { combineWardPatients } from "@/components/ward-management/ward-patients-seed";
import {
  CLIENTS,
  MIDLAND_SAMPLE_PEOPLE,
  REFERRALS,
} from "@/components/ward-management/community/team-2026/midland-demo";

const projectRoot = path.resolve(__dirname, "..");
const srcRoot = path.join(projectRoot, "src");
const appRoot = path.join(srcRoot, "app");
const standIn = path.join(srcRoot, "components/ward-management/live-build/ward-no-demo-data.ts");
// A production build draws a stub for the redesign mock-ups (next.config, `!dev`).
const mockupPreview = /[\\/]mockups[\\/]ward-flow-redesign[\\/]_preview[\\/]preview-screen\.tsx$/;
const mockupStub = path.join(srcRoot, "app/mockups/ward-flow-redesign/_preview/preview-screen-production.tsx");
const ENTRY_FILE =
  /^(?:page|layout|route|template|default|loading|error|global-error|not-found|forbidden|unauthorized|icon|apple-icon|opengraph-image|twitter-image|sitemap|robots|manifest)\.(?:tsx?|jsx?)$/;
const mockupViewerStub = path.join(srcRoot, "app/mockups/ward-flow-redesign/_preview/mockup-viewer-live.tsx");
const EXTENSIONS = [".ts", ".tsx", ".mts", ".js", ".mjs", ".jsx"];

/** App Router entry files: every route, layout and special file Next bundles. */
function appEntries(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return appEntries(full);
    return ENTRY_FILE.test(name) ? [full] : [];
  });
}

function resolveFile(base: string): string | null {
  if (existsSync(base) && statSync(base).isFile()) return base;
  for (const ext of EXTENSIONS) if (existsSync(base + ext)) return base + ext;
  for (const ext of EXTENSIONS) {
    const index = path.join(base, `index${ext}`);
    if (existsSync(index)) return index;
  }
  return null;
}

function resolveImport(fromFile: string, specifier: string): string | null {
  if (specifier.startsWith("@/")) return resolveFile(path.join(srcRoot, specifier.slice(2)));
  if (specifier.startsWith(".")) return resolveFile(path.resolve(path.dirname(fromFile), specifier));
  return null; // a package: not app source
}

/** Comments do not ship; strip them so a name in a note is not read as bundled text. */
function code(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:\\"'`])\/\/.*$/gm, "$1");
}

const IMPORT_SPECIFIERS =
  /(?:import|export)\s+(?!type\b)(?:[^"'`;]*?\sfrom\s+)?["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)/g;

/** Every app source file the build bundles, with or without the live build's demo-data swap. */
function bundledFiles(live: boolean): Map<string, string> {
  const seen = new Map<string, string>();
  const queue = appEntries(appRoot);
  while (queue.length > 0) {
    let file = queue.pop()!;
    if (live && LIVE_BUILD_DEMO_DATA.test(file)) file = standIn;
    if (live && LIVE_BUILD_MOCKUP_VIEWER.test(file)) file = mockupViewerStub;
    if (mockupPreview.test(file)) file = mockupStub;
    if (seen.has(file)) continue;
    const text = code(readFileSync(file, "utf8"));
    seen.set(file, text);
    for (const match of text.matchAll(IMPORT_SPECIFIERS)) {
      const specifier = match[1] ?? match[2];
      if (live && specifier.startsWith("@/") && LIVE_BUILD_DEMO_DATA.test(specifier)) {
        queue.push(standIn);
        continue;
      }
      const resolved = resolveImport(file, specifier);
      if (resolved) queue.push(resolved);
    }
  }
  return seen;
}

/**
 * The synthetic sample people, by their full "Family, Given" name as screens print it: the network's
 * patients and the Midland community team's clients and referrals. A family name alone is not
 * looked for: some are also suburbs ("Embleton").
 */
const samplePeople = combineWardPatients(wardPatients, generatedMovementPatients, generatedOccupantPatients);
const sampleNames = [
  ...new Set([
    ...samplePeople
      .filter((patient) => patient.familyName && patient.givenName)
      .map((patient) => `${patient.familyName}, ${patient.givenName}`),
    ...CLIENTS.map((client) => client.n),
    ...REFERRALS.map((referral) => referral.n),
    ...Object.values(MIDLAND_SAMPLE_PEOPLE),
  ]),
];

function filesNaming(files: Map<string, string>, names: readonly string[]) {
  const hits: string[] = [];
  for (const [file, text] of files) {
    for (const name of names) {
      if (text.includes(name)) {
        hits.push(`${path.relative(projectRoot, file)}: ${name}`);
      }
    }
  }
  return hits;
}

describe("a real-data build carries no synthetic sample names (D-440, SEC-1)", () => {
  it("has sample people to look for", () => {
    expect(sampleNames.length).toBeGreaterThan(50);
  });

  it("keeps the sample people in the demo build, so the demo still loads before sign-in", () => {
    const demo = bundledFiles(false);
    expect(demo.has(path.join(srcRoot, "components/ward-management/ward-patients-seed.ts"))).toBe(true);
    expect(filesNaming(demo, sampleNames).length).toBeGreaterThan(0);
  });

  it("finds no sample person's name in any module the live shared build bundles", () => {
    const live = bundledFiles(true);
    expect(live.has(standIn)).toBe(true);
    for (const file of live.keys()) expect(LIVE_BUILD_DEMO_DATA.test(file), file).toBe(false);
    expect(filesNaming(live, sampleNames)).toEqual([]);
  });
});
