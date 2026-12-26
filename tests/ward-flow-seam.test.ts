import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, posix, relative, resolve } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

import { isRedesignMockup } from "./helpers/redesign-design-copies";

/**
 * Ward Flow's seam with the rest of this repository.
 *
 * WHY THIS EXISTS. Ward Flow is a synthetic, offline prototype living inside a clinical knowledge
 * base that has nothing to do with bed flow. It stays here on purpose, because it gets the Next 16
 * setup, the design tokens, the test harness and the accumulated rules for free. The day it stops
 * being a prototype — a real address, real data, its own release cadence — it has to leave, and the
 * only thing deciding whether leaving costs an afternoon or a fortnight is how many places it
 * touches the host.
 *
 * Measured 2026-08-29 across `main`, `claude/ward-flow-ward-board` and
 * `claude/ward-flow-phases-6-7-design`, and identical on all three: SEVEN shared modules reached
 * outward across twelve import statements, ZERO imports reaching in, and FOUR hardcoded references
 * to the ward route outside Ward Flow's own folders. That is the entire bill for extraction.
 *
 * Nothing here protects correctness. It protects the exit door. A dependency added for convenience
 * is invisible at the time and expensive later — exactly the kind of cost nobody notices accruing —
 * so this test makes widening the seam a decision someone has to make out loud.
 *
 * THE TEST IS THE RULE. There is deliberately no prose copy in AGENTS.md or CLAUDE.md: a second
 * statement of the same fact drifts from the enforced one, and this project has already spent a day
 * discovering what happens when prose and code disagree about a number. The reasoning lives in this
 * header, where it travels with the assertions it explains.
 *
 * HOW TO READ A FAILURE. The three invariants below are exact and must never move. The
 * shared-module list is a CEILING, not a measurement: if it fires, the fix is a stated reason for
 * the new dependency, not a re-measurement. A ratchet that gets re-baselined whenever it fires is
 * not a ratchet — this repository has already produced several checks that could not fail, and
 * "somebody updated the expected number" is how the next one would arrive.
 */

/*
 * `src/app/sign-in` is Ward Flow's front door page (D-88, 27 October 2026). It is a sibling of
 * `/bedchart` for the same reason as `/bedchart-sign-in`: the ward layout mounts the provider, rail
 * and bar around every child, and the front door must load none of them. Unlike that screen it signs
 * a person in with Ward Flow's own Supabase hooks, so it IS ward code and moves with Ward Flow.
 */
const WARD_DIRS = [
  "src/components/ward-management",
  "src/app/bedchart",
  "src/app/sign-in",
  // The Ward Flow sign-in page (1 November 2026, Q164 to Q166) renders the front door's own sign-in
  // card, so like `src/app/sign-in` it IS ward code and moves with Ward Flow.
  "src/app/bedchart-sign-in",
  "src/components/ward-flow-sign-in",
];

/**
 * The shared modules Ward Flow may reach outward for, each with the reason it is not worth
 * duplicating. This is a ceiling. Any new entry is not a measurement error to be corrected; it is
 * a decision, and it needs its reason written beside it here before this list grows.
 */
const APPROVED_SHARED_MODULES = new Map([
  ["@/components/ui-primitives", "the repository's buttons and form controls"],
  [
    "@/lib/ward-time-zone",
    "The app's one time zone setting (D-213, Josh 14 Nov 2026: 'link it automatically to AWST'). In src/lib because " +
      "the wf kit's clock reads it and the kit imports no ward code; the backend engine bundles the same file.",
  ],
  ["@/components/wf/sheet", "the slide-over panel primitive"],
  [
    "@/lib/synthetic-data-guard",
    "the repository's synthetic-data check, so a scenario file is refused before it is saved or loaded if it holds anything that looks like real patient data",
  ],
  [
    "@/components/wf",
    "the approved v6 design system kit (Josh, 7 October 2026): tokens-only primitives every Ward Flow " +
      "screen builds from. Imported through this one barrel only, so it travels as one folder.",
  ],
  [
    "@/components/wf/sheet-focus",
    "Ward Lead UI decision, 2026-09-23: receipt/upload dialogs share the already-approved Sheet " +
      "singleton for topmost Escape, inert background and safe focus return; a separate stack " +
      "would conflict with nested Sheets. This exact lifecycle dependency travels with Sheet " +
      "when extracted; it does not approve the rest of components/ui.",
  ],
  [
    "@/components/wf/sheet-leave",
    "R2-25-05 (Josh, 26 Dec 2026, card 30): the one rule that asks before an unsaved form closes. Inside the " +
      "already-approved wf folder, so it travels with the kit. The page guard and the save path read it from its own " +
      "file because the barrel would pull the whole kit into the first load.",
  ],
  [
    "@/components/wf/synthetic-mark",
    "Shared design parts (D-192, 13 Nov 2026): the synthetic-data mark on the loading row, which every route shows at first paint. " +
      "Imported by its own file because the loading boundary is server-rendered on every route, and reaching the kit barrel there " +
      "put the whole kit's script and styles into every page's first load (about 50 KB, measured 13 Nov 2026).",
  ],
  [
    "@/components/wf/tooltip",
    "the existing portal, viewport positioning and focus/Escape lifecycle for the drawn closed-rail card; avoids clipping inside the required scrolling rail without duplicating overlay infrastructure (visual wave Task 1)",
  ],
  ["@/components/contextual-back-link", "shared back navigation"],
  [
    "@/lib/brand-mark",
    "the mark's one committed geometry (D-88, 27 October 2026; the BedChart mark since D-261), shared " +
      "with the app icons. Ward Flow's own BrandMark component draws it in the rail, front door and lock screens.",
  ],
  ["@/lib/form-register", "shared form registration"],
  [
    "@/lib/front-door-pass",
    "the front door pass (D-88, 27 October 2026). The app's proxy checks it on every request before " +
      "any Ward Flow code loads, so it cannot live inside Ward Flow; the sign-in page reads the same " +
      "switch and return-path check rather than keeping a second copy of a security rule.",
  ],
  ["@/lib/client-store-factory", "shared client-side store helper"],
  [
    "@/lib/theme-client",
    "the app's ONE theme switch, ported from the unmerged v8 branch on 10 October 2026. Before it the " +
      "ward kept its own appearance key, so a ward pin could paint the shell in one theme and other " +
      "pages in another. One owner is the fix, so the ward controls call it rather than keep a copy. " +
      "It also owns the Glare mode preference for the same reason.",
  ],
  [
    "@/components/wf/format",
    "the kit's leaf of time formats (no React, no styles). RC 2.5 (F-35, 13 Nov 2026): the clock's " +
      '"Start time is in the future" is one sentence the kit\'s Live timer also shows, so ward-clock.ts ' +
      "reads it from here rather than keep a second copy. It is inside the already-approved wf folder, " +
      "so extracting Ward Flow carries it anyway; the barrel would pull the whole kit into the clock.",
  ],
  [
    "@/components/wf/info-tip",
    "the one tap-to-open ⓘ for an explanatory tip (D-224, Josh, 14 Nov 2026: hover-only tips fail on phones and iPads). " +
      "Inside the already-approved wf folder, so extracting Ward Flow carries it anyway; read from its own file so its " +
      "styles stay off the kit barrel's first load. First reader: the rail's Ready rule (R-BEDS-5, PR #1679).",
  ],
  [
    "@/components/wf/missing-value",
    "the shared empty-value renderer, which distinguishes a field that CANNOT apply from one nobody filled in -- arrived with main and is a clinical-meaning distinction, not a convenience",
  ],
  [
    "@/components/wf/menu",
    "D-284 (Josh, 28 Nov 2026): inside the approved wf folder. menu-early.tsx loads the kit menu late from its leaf, " +
      "so the menu stays off a phone page's first load (r10 phone size trim).",
  ],
  [
    "@/components/wf/overlay.module.css",
    "D-284 (Josh, 28 Nov 2026): inside the approved wf folder. The overlay styles menu-early.tsx and the snooze " +
      "control draw before the late-loaded menu or popover arrives (r10 phone size trim).",
  ],
  [
    "@/components/wf/phone",
    "D-284 (Josh, 28 Nov 2026): inside the approved wf folder. The transport officer's needs list reads PhoneSheet " +
      "from its leaf so the officer phone page stays under its script budget (r10 phone size trim).",
  ],
]);

/**
 * Files outside Ward Flow that hardcode its route. Not imports, so there is no code coupling — but
 * every one needs editing on the day Ward Flow leaves, so a guard counting only imports would
 * report a seam of seven when it is seven plus these. Named individually rather than counted,
 * because a count of four tells the next reader nothing about which four are legitimate.
 */
const APPROVED_ROUTE_REFERENCES = new Map([
  ["src/lib/developer-area/headers.ts", "route list for the developer-area header"],
  [
    "src/proxy.ts",
    "the constellation-to-network redirect kept for historical deep links, and the front door gate (D-88)",
  ],
  [
    "src/lib/front-door-pass.ts",
    "the front door pass: after sign-in a person returns only to a Ward Flow page, and goes home to " +
      "it when the requested page is unsafe (D-88, 27 October 2026)",
  ],
  [
    "src/app/mockups/ward-flow-digest/route.ts",
    "Ward Flow's own digest GET route — a sibling document that deliberately does not inherit the interactive shell",
  ],
  [
    "src/app/page.tsx",
    'the front page: Ward Flow is the only app left, so "/" redirects to its Coordinator view (Josh, 26 September 2026)',
  ],
  ["src/app/not-found.tsx", "the standalone app's not-found fallback returns visitors to its only product, Ward Flow"],
  [
    "src/lib/client-error-receiver.ts",
    "browser error reports name the screen by its route template, and only listed templates are logged (TE-04, 10 Nov 2026)",
  ],
  [
    "src/app/manifest.ts",
    "the installed app opens Ward Flow directly and its home-screen shortcuts name Ward Flow pages (phone PWA plan, 15 October 2026)",
  ],
]);

/**
 * Ward Flow's route, `/bedchart` (or its route folder, `app/bedchart`), followed by a path, quote,
 * query or the `-sign-in` sibling. Since the route left `/mockups` (19 October 2026) a bare
 * `ward-flow` substring also matches unrelated names such as `ward-flow-v9-tokens.css` or
 * `docs/ward-flow/`, so this matches the route only.
 */
const WARD_ROUTE_PATTERN = /(?:\bapp\/bedchart|(?<![\w./-])\/bedchart)(?=[/"'`?#)\s]|-sign-in|$)/mu;

function walk(dir: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      found.push(...walk(full));
    } else {
      found.push(full);
    }
  }
  return found;
}

function toPosix(path: string): string {
  return path.split("\\").join("/");
}

function sourceFiles(dir: string): string[] {
  return walk(dir)
    .map(toPosix)
    .filter((file) => /\.tsx?$/.test(file));
}

function isWardPath(path: string): boolean {
  return WARD_DIRS.some((dir) => path === dir || path.startsWith(dir + "/"));
}

/**
 * Every static module specifier in a file: `import ... from`, bare `import "..."`, and
 * `export ... from`. Parsed with the TypeScript compiler rather than matched with a regex, so a
 * path named in a comment or a string is not mistaken for a dependency — several files here discuss
 * the ward route in prose, and one of them is on the approved list for an unrelated reason.
 */
const specifierCache = new Map<string, string[]>();

function moduleSpecifiers(file: string): string[] {
  // Parsed once per file: several checks below walk the same files, and on a busy CI runner the
  // repeated full parses pushed the first check past the 30 s default timeout.
  const cached = specifierCache.get(file);
  if (cached) return cached;
  const source = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, false);
  const specifiers: string[] = [];
  const visit = (node: ts.Node): void => {
    if (
      (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
      node.moduleSpecifier &&
      ts.isStringLiteral(node.moduleSpecifier)
    ) {
      specifiers.push(node.moduleSpecifier.text);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  specifierCache.set(file, specifiers);
  return specifiers;
}

/** Resolve a specifier to a repo-relative path, or null when it is a bare package (react, next). */
function resolveSpecifier(fromFile: string, specifier: string): string | null {
  if (specifier.startsWith("@/")) return "src/" + specifier.slice(2);
  if (specifier.startsWith(".")) {
    return toPosix(relative(resolve("."), resolve(posix.dirname(fromFile), specifier)));
  }
  return null;
}

// Parsing every Ward Flow file takes about 3 s alone but can pass 30 s in a crowded CI shard.
describe("ward flow keeps its seam with the rest of the repository", { timeout: 120_000 }, () => {
  const wardFiles = WARD_DIRS.flatMap(sourceFiles);
  const allSourceFiles = sourceFiles("src");

  it("reaches outward for no shared module beyond the approved list", () => {
    const reached = new Map<string, string[]>();
    for (const file of wardFiles) {
      for (const specifier of moduleSpecifiers(file)) {
        if (!specifier.startsWith("@/")) continue;
        const target = resolveSpecifier(file, specifier);
        if (target && isWardPath(target)) continue;
        if (APPROVED_SHARED_MODULES.has(specifier)) continue;
        reached.set(specifier, [...(reached.get(specifier) ?? []), file]);
      }
    }

    expect(
      [...reached].map(([specifier, files]) => specifier + " <- " + files.join(", ")),
      "Ward Flow reached outward for a shared module that is not on the approved list. This is a " +
        "ceiling, not a measurement: do not add the module to APPROVED_SHARED_MODULES merely to " +
        "make this pass. Every entry is a line item in the cost of ever extracting Ward Flow, so " +
        "add it only with a stated reason beside it — or import nothing and leave the seam alone.",
    ).toEqual([]);
  });

  it("has nothing outside it importing ward code", () => {
    const inbound: string[] = [];
    for (const file of allSourceFiles) {
      if (isWardPath(file)) continue;
      // The redesign mock-ups (D-89, D-91) are Ward Flow's own design copies and their viewer, not
      // the host app depending on Ward Flow: blocked in production, deleted page by page as each is
      // built, and leaving with Ward Flow if it goes first. See the helper for the boundary.
      if (isRedesignMockup(file)) continue;
      for (const specifier of moduleSpecifiers(file)) {
        const target = resolveSpecifier(file, specifier);
        if (target && isWardPath(target)) inbound.push(file + " -> " + specifier);
      }
    }

    expect(
      inbound,
      "Something outside Ward Flow imported ward code. Invariant, not a budget: the prototype is a " +
        "leaf, and the moment the host app depends on it, extracting it stops being a folder move " +
        "and becomes a refactor of the host.",
    ).toEqual([]);
  });

  it("never reaches outward by relative path", () => {
    const escapes: string[] = [];
    for (const file of wardFiles) {
      for (const specifier of moduleSpecifiers(file)) {
        if (!specifier.startsWith(".")) continue;
        const target = resolveSpecifier(file, specifier);
        if (target && !isWardPath(target)) escapes.push(file + " -> " + specifier);
      }
    }

    expect(
      escapes,
      "Ward Flow reached outside its own folders with a relative import. Invariant: a relative " +
        "escape is a dependency the approved-module ceiling above cannot see, so it would widen the " +
        "seam without ever failing that check.",
    ).toEqual([]);
  });

  it("has its route hardcoded outside itself only in the explicitly approved places", () => {
    const unexpected = allSourceFiles
      .filter((file) => !isWardPath(file))
      // The redesign mock-ups name Ward Flow's routes because they are copies of its screens
      // (D-89, D-91), not host files that would need an edit on the day it leaves.
      .filter((file) => !isRedesignMockup(file))
      .filter((file) => !APPROVED_ROUTE_REFERENCES.has(file))
      .filter((file) => readFileSync(file, "utf8").match(WARD_ROUTE_PATTERN) !== null);

    expect(
      unexpected,
      "A file outside Ward Flow hardcoded its route. These are not imports, so nothing else catches " +
        "them, and each is a file needing an edit on the day Ward Flow leaves. Name it in " +
        "APPROVED_ROUTE_REFERENCES with its reason, or route around it.",
    ).toEqual([]);
  });

  it("still knows what the seam costs", () => {
    // A canary for the lists above being quietly emptied, and for the scan losing its place. A test
    // asserting only "no violations" passes exactly as cleanly when its allowlists have been
    // deleted, or when it scanned nothing at all, as when the code is right. An absent signal reads
    // exactly like a passing one.
    // 7 -> 8 on 2026-09-03, when main's `MissingValue` arrived with the discharge board and the
    // console. Raised deliberately rather than adjusted: this pin exists so that widening the
    // seam is a decision somebody makes, not a diff nobody reads.
    // 8 -> 9 on 2026-09-13: Task 1 deliberately reuses Tooltip's portal and focus lifecycle for
    // the drawing's closed-rail card; the specific extraction cost is documented beside its entry.
    // 9 → 10 on 2026-09-23: the same Sheet stack must coordinate custom Ward dialogs.
    // 10 -> 9 on 2026-09-28: the developer-key access gate was removed at Josh's request.
    // 9 -> 10 on 2026-10-07: the v6 design system kit, @/components/wf, approved by Josh.
    // Same 11 on 2026-10-15 (fix list 2.2, one component library): sheet, sheet-focus, tooltip and
    // missing-value moved from components/ui into components/wf. Each keeps its own approval under
    // its new path, so the seam is the same four primitives, not the whole old ui folder.
    // 10 -> 11 on 2026-10-10: @/lib/theme-client, the one theme switch. The ward's own appearance key
    // was the defect, so the ward now calls the owner.
    // 11 -> 12 on 2026-10-16: @/lib/synthetic-data-guard, so a scenario file is scanned before it is
    // saved or loaded (audit remediation, PR 355).
    // 12 -> 14 on 2026-10-27: @/lib/front-door-pass, the server-side front door shared with the proxy,
    // and @/lib/brand-mark, the mark's geometry for the front door's band (D-88). The front door
    // components themselves live inside Ward Flow.
    // 14 -> 13 on 2026-11-01: @/components/clinical-dashboard/brand was deleted (Q96); nothing in
    // Ward Flow imported it.
    // 13 -> 14 on 2026-11-13: @/components/wf/format, the future-start sentence the clock shares with
    // the kit's Live timer (RC 2.5, F-35), read from the kit's leaf rather than its barrel.
    // 14 -> 15 on 2026-11-13: @/components/wf/synthetic-mark, the loading row's mark, kept off the barrel
    // so the loading boundary does not carry the whole kit (D-192).
    // 15 -> 16 on 2026-11-14: @/lib/ward-time-zone, the app's one time zone setting (D-213), read by
    // the kit's clock as well as the ward code, so it sits outside both.
    // 16 -> 17 on 2026-11-14: @/components/wf/info-tip, the tap-to-open ⓘ Josh ruled for every
    // explanatory tip (D-224), first read by the rail's Ready rule (R-BEDS-5).
    // 17 -> 20 on 2026-11-28 (D-284, Josh): @/components/wf/menu, @/components/wf/overlay.module.css
    // and @/components/wf/phone, leaf paths inside the approved kit folder for the r10 phone size trim.
    // 20 -> 21 on 2026-12-27: @/components/wf/sheet-leave, the leave question's own file inside the
    // approved kit folder (R2-25-05), read by the page guard, the hand-built dialogs and the save path.
    expect(APPROVED_SHARED_MODULES.size).toBe(21);
    // ⚠️ AND THE MEMBERSHIP, NOT ONLY THE COUNT. A size pin cannot tell a widening from a SWAP:
    // remove one approved module, add another, and the count stays unchanged while Ward Flow's seam
    // has changed — which is the thing this list exists to control. The argument is already made
    // twelve lines above about APPROVED_ROUTE_REFERENCES: "named individually rather than counted,
    // because a count of four tells the next reader nothing about which four are legitimate." It
    // applies here word for word. Hand-written rather than derived from the map, because a list
    // computed from the thing it checks is a tautology that passes whatever the map says.
    expect([...APPROVED_SHARED_MODULES.keys()].sort()).toEqual([
      "@/components/contextual-back-link",
      "@/components/ui-primitives",
      "@/components/wf",
      "@/components/wf/format",
      "@/components/wf/info-tip",
      "@/components/wf/menu",
      "@/components/wf/missing-value",
      "@/components/wf/overlay.module.css",
      "@/components/wf/phone",
      "@/components/wf/sheet",
      "@/components/wf/sheet-focus",
      "@/components/wf/sheet-leave",
      "@/components/wf/synthetic-mark",
      "@/components/wf/tooltip",
      "@/lib/brand-mark",
      "@/lib/client-store-factory",
      "@/lib/form-register",
      "@/lib/front-door-pass",
      "@/lib/synthetic-data-guard",
      "@/lib/theme-client",
      "@/lib/ward-time-zone",
    ]);
    // 4 -> 6 on 2026-09-12, when the sign-in screen arrived as a SIBLING route
    // (`/bedchart-sign-in`) whose path contains this guard's literal as a prefix. Raised
    // deliberately, like the module pin above: the two new entries are Ward Flow's own files, and
    // the reasons beside them say so rather than letting a bare count imply four more couplings.
    // 6 -> 7 on 2026-09-13: the digest is another intentional Ward-owned sibling. It serves the
    // authoritative static document without mounting the interactive subtree's provider or chrome.
    // 7 -> 6 on 2026-09-25: the developer hub's panel list was retired with the hub itself (the
    // PsychSift removal, batch 3a), so the one entry that pointed there went with the file.
    // 6 -> 7 the same day: with the hub gone, the access gate's default destination became Ward Flow.
    // 7 -> 6 in the final PsychSift removal: the mockups layout no longer has a client wrapper that
    // skipped Ward Flow's routes by name, because there is no PsychSift shell left to skip.
    // 6 -> 7 on 2026-09-26: the front page "/" had no page after the PsychSift removal and showed
    // "not found"; Josh ruled it opens the Coordinator view, so src/app/page.tsx names the route.
    // 7 -> 8 in the standalone app: its not-found fallback names the only product route.
    // 8 -> 7 on 2026-09-28: the developer-key gate went, and with it link-access-shared.ts's
    // default destination.
    // 7 -> 8 on 2026-10-09: the pre-paint theme script read the ward appearance pin on ward routes.
    // 8 -> 7 on 2026-10-10: one theme key for the whole app, so the script no longer names the route.
    // 7 -> 8 on 2026-10-15: the web app manifest's start_url and shortcuts name Ward Flow pages, so the
    // installed app opens on Ward Flow rather than following the "/" redirect (phone PWA plan).
    // 8 -> 9 on 2026-10-27: the front door pass names the Ward Flow home it returns people to (D-88).
    // 9 -> 7 on 2026-11-01: the sign-in page became ward code (it renders the front door's card), so
    // its route and screen files moved inside WARD_DIRS and no longer count as outside references.
    // 7 -> 8 on 2026-11-10: browser error reports log a screen only by a listed route template (TE-04).
    expect(APPROVED_ROUTE_REFERENCES.size).toBe(8);
    expect(wardFiles.length).toBeGreaterThan(50);
    expect(allSourceFiles.length).toBeGreaterThan(wardFiles.length);
  });
});
