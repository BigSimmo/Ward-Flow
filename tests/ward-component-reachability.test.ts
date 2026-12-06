import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * 🔴 **79 TEST CASES REPORT GREEN ABOUT WARD SCREENS NO COORDINATOR CAN OPEN.**
 *
 * Measured 2026-09-06 (`docs/ward-flow/unreachable-ward-screens-2026-09-06.md`): eleven ward
 * components sit outside the import graph of all 33 ward routes. Five were replaced by merges whose
 * old routes now redirect, three are orphaned with their parent, one is referenced by nothing at
 * all. **The components are not the finding. The coverage is.** A reader counting green ticks
 * concludes the ED home screen, the morning handover and the escalation board are covered. They are
 * covered; they are simply not reachable.
 *
 * **This is `ward-mode-workspace-reachability` one level down.** That guard watches
 * `WardModeWorkspace` MODES and caught 42 tests standing over dead surfaces. Nothing watched
 * COMPONENTS, and the component-level version is nearly twice the size.
 *
 * ⚠️ **WHY THIS IS A GUARD AND NOT A DOCBLOCK IN EACH TEST FILE.** "This tests an unreachable
 * screen" written in a comment is satisfied by the comment existing. It stays exactly as
 * true-looking on the day the screen comes back, and the person who re-points the route has no
 * reason to open thirteen test files to find out. **The property below fails in BOTH directions**,
 * which a comment cannot do:
 *
 * - a test starts rendering a NEWLY orphaned component → `declares every orphan` goes red;
 * - an orphaned screen becomes REACHABLE again → `holds no stale declaration` goes red, naming the
 *   entry to delete.
 *
 * **The second is the one that matters and the one a comment gets wrong.** Nothing has to remember.
 *
 * ⚠️ **THIS FILE DECLARES; IT DOES NOT RETIRE.** Nothing here deletes a test, skips a case, or
 * touches a screen. The owner has not said whether these screens are finished with or parked, and
 * `docs/agents/dead-code-deletion.md` governs any removal. The declaration is honest under either
 * answer, which is the whole reason it could be written before he answers.
 */

const ROOT = process.cwd();
const WARD_ROUTES = join(ROOT, "src", "app", "bedchart");
/** Ward Flow's front door page (D-88): a sibling of /bedchart so it carries none of the shell. */
const WARD_SIBLING_ROUTES = [join(ROOT, "src", "app", "sign-in")];
const WARD_COMPONENTS = join(ROOT, "src", "components", "ward-management");

function walk(dir: string, keep: (path: string) => boolean): string[] {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    if (entry === "node_modules" || entry === ".next" || entry === ".git") continue;
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) out.push(...walk(path, keep));
    else if (keep(path)) out.push(path);
  }
  return out;
}

const isSource = (path: string) => /\.tsx?$/u.test(path) && !/\.d\.ts$/u.test(path);

/**
 * ⚠️ **COMMENTS ARE STRIPPED, FOR THE REASON `ward-mode-workspace-reachability` RECORDS AT LENGTH:
 * a file that documents this problem accurately would otherwise be named as causing it.** Several
 * ward files mention `morning-page.tsx` in prose while importing nothing from it. **A mention is not
 * an import**, and a guard that invents violations gets widened until the real ones fall out.
 */
function withoutComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//gu, " ").replace(/\/\/[^\n]*/gu, " ");
}

/** `@/x` resolves to `src/x`; `./x` and `../x` resolve against the importing file. */
function resolveSpecifier(fromFile: string, specifier: string): string | null {
  let base: string;
  if (specifier.startsWith("@/")) base = join(ROOT, "src", specifier.slice(2));
  else if (specifier.startsWith(".")) base = resolve(join(fromFile, ".."), specifier);
  else return null; // a package, not our tree

  const candidates = [`${base}.tsx`, `${base}.ts`, join(base, "index.tsx"), join(base, "index.ts")];
  for (const candidate of candidates) {
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate;
  }
  return null;
}

const IMPORT_SPECIFIER = /(?:import|export)[^;]*?from\s*["']([^"']+)["']|\bimport\(\s*["']([^"']+)["']\s*\)/gu;

function importsOf(file: string): string[] {
  const source = withoutComments(readFileSync(file, "utf8"));
  const out: string[] = [];
  for (const match of source.matchAll(IMPORT_SPECIFIER)) {
    const specifier = match[1] ?? match[2];
    if (!specifier) continue;
    const resolved = resolveSpecifier(file, specifier);
    if (resolved) out.push(resolved);
  }
  return out;
}

/**
 * Every module a coordinator's browser can reach, closed transitively from the routes themselves.
 *
 * ⚠️ **THE CLOSURE MUST BE TRANSITIVE, AND A SHALLOWER MEASUREMENT HAS ALREADY BEEN WRONG HERE.**
 * `coordinator/flow-diagram.tsx` (deleted 20 Oct 2026) once had no direct app-route reference and
 * looked orphaned to an earlier pass while `CoordinatorScreen`, which has one, still rendered it.
 * **That reachability verdict went stale within a day** (recorded by Ward Builder Three in
 * `tests/ward-ready-figure-preparation-qualifier.test.ts`). A scan that cannot see such an edge
 * would declare live screens dead and its list would look tidy.
 *
 * ⚠️ **TYPE-ONLY IMPORTS ARE FOLLOWED, AND THAT IS THE SAFE DIRECTION.** `import type { X } from
 * "./y"` carries no runtime edge, so following it can only make the reachable set LARGER than the
 * browser's. **The consequence is worth stating because it is what a retirement rests on: this scan
 * can fail to notice an orphan, but it cannot invent one.** Anything it calls unreachable is
 * unreachable under the stricter runtime rule too. `morning-tour.tsx` reaches `morning-page.tsx`
 * by exactly such a type-only import, and both are still outside the closure.
 */
function reachableFromRoutes(): Set<string> {
  const seeds = [WARD_ROUTES, ...WARD_SIBLING_ROUTES].flatMap((root) =>
    // `loading.tsx` is a route file too: Next mounts it on every page change under its segment.
    walk(root, (path) => /(?:^|[\\/])(?:page|layout|template|default|loading)\.tsx?$/u.test(path)),
  );
  const seen = new Set<string>(seeds);
  const queue = [...seeds];
  while (queue.length > 0) {
    for (const next of importsOf(queue.pop()!)) {
      if (!seen.has(next)) {
        seen.add(next);
        queue.push(next);
      }
    }
  }
  return seen;
}

const rel = (path: string) => relative(ROOT, path).replaceAll("\\", "/");

/**
 * **The eleven, as measured on 2026-09-06.** Each entry says what happened, because the remedy
 * differs: a replaced screen wants its tests re-pointed at the replacement, a transitively-dead
 * child comes back with its parent, and an unused primitive is a different conversation entirely.
 *
 * ⚠️ **`morning/` LEFT THIS LIST ON 2026-09-17 (item 41, owner-approved), AND ITS EXIT IS A
 * DELETION, NOT A REWORD** — the same convention the third-edition shell entries below already
 * use. The two entries that named `morning-page.tsx` and
 * `morning-tour.tsx` are gone because the files themselves are gone: `docs/agents/dead-code-deletion.md`
 * governed that removal, not this guard, and a declaration naming a module that no longer exists on
 * disk fails "declares nothing it cannot point at" below rather than staying silently stale.
 */
const DECLARED_UNREACHABLE: readonly { module: string; why: string }[] = [
  {
    module: "src/components/ward-management/statistics/statistics-compare-screen.tsx",
    why: "G-01 (Josh, 5 Dec 2026, D-375): Statistics is one page with a scope picker; Compare was the Wards table sorted by one measure, so /bedchart/statistics/compare opens Browse, Wards. Kept with its tests until Josh decides whether to delete it",
  },
  {
    module: "src/components/ward-management/hub/hub-screen.tsx",
    why: "audit four r10 (Josh, 28 Nov 2026): /bedchart/hub now renders FindScreen (hub/find-screen.tsx), the four-tab Find page, so HubScreen is reached by no route. Kept with its tests until Josh decides whether to delete it",
  },
  {
    module: "src/components/ward-management/ward-role-switcher.tsx",
    why: "audit four r10 (Josh, 28 Nov 2026): the tools sheet no longer mounts the role switcher (ward-public-role-switcher.tsx, its only importer, was removed), so it is reached by no route. Kept with its tests until Josh decides whether to delete it",
  },
  {
    module: "src/components/ward-management/statistics/statistics-unit-finder.tsx",
    why: "audit four r10 (Josh, 28 Nov 2026): Statistics opens units from the shared browse slot (statistics-browse-slot.tsx) and no longer mounts the Open a unit card. Kept with its tests until Josh decides whether to delete it",
  },
  {
    module: "src/components/ward-management/capacity/capacity-shift-checks.tsx",
    why: "wave 4 redesign (D-191 item 8, Josh 13 Nov 2026): the shorter Capacity Overview keeps one rail (Held up · by tomorrow, then Forecast), so the shift checks card is no longer on the page. Kept with its tests until Josh decides whether to delete it",
  },
  {
    module: "src/components/ward-management/capacity/capacity-closed-beds-review.tsx",
    why: "wave 4 redesign (D-191 items 7 and 8, Josh 13 Nov 2026): closed beds are shown in the bed squares and the shorter Overview drops the separate review card. Kept with its tests until Josh decides whether to delete it",
  },
  {
    module: "src/components/ward-management/capacity/capacity-intake-windows-card.tsx",
    why: "wave 4 redesign (D-191 item 8, Josh 13 Nov 2026): the shorter Capacity Overview drops the intake windows card. Kept with its tests until Josh decides whether to delete it",
  },
  {
    module: "src/components/ward-management/ward-management-console.tsx",
    why: "the movement page renders PatientNowScreen and only imported this module for its WardMovementNotFound re-export, which pulled the movement cockpit into every movement page's first load. #1467 (5 Nov 2026) imports the not-found view directly, so WardPatientWorkspace is reached by no route, as it already was in practice. Kept with its tests until Josh decides whether to delete it",
  },
  {
    module: "src/components/ward-management/shell/ward-rail.tsx",
    why: "the master design's sidebar (ward-management/shell-next/next-rail-body.tsx, a fork of this rail with Josh's 30 Oct fixes) now mounts in the Ward Flow layout (Josh, 2 Nov 2026). Kept with its tests until Josh decides whether to delete it",
  },
  {
    module: "src/components/ward-management/shell/ward-account-actions.tsx",
    why: "DK1 (Josh, 3 Nov 2026): Sign out and Switch desk moved into the account menu (shell-next/next-account-menu.tsx) in the live rail and the executive chrome. Only the retired shell/ward-rail.tsx still renders these rows. Kept with its tests until Josh decides whether to delete it",
  },
  {
    module: "src/components/ward-management/help-content/ward-help-glossary-view.tsx",
    why: "the Help redesign round 2 (1 Nov 2026, #1242) replaced it with the one smart search and the Reference tab (ward-help-find.tsx, ward-help-reference-tabs.tsx). Kept with its tests until Josh decides whether to delete it",
  },
  {
    module: "src/components/ward-management/help-content/ward-help-reference-view.tsx",
    why: "the Help redesign round 2 (1 Nov 2026, #1242) replaced it with the one smart search and the Reference tab (ward-help-find.tsx, ward-help-reference-tabs.tsx). Kept with its tests until Josh decides whether to delete it",
  },
  {
    module: "src/components/ward-management/search/patient-typeahead.tsx",
    why: "the Patients redesign (31 Oct 2026, 091fed75e) replaced it in patient-search.tsx with the page's own search, and the New referral drawer (#1175) keeps its keys in its own list (audit A-4). Kept with its tests until Josh decides whether to delete it",
  },
  {
    module: "src/components/ward-management/board/ward-board-toast.tsx",
    why: "notices part A (Phase 2, 31 Oct 2026) moved every screen to the shared action-toast hooks; the wrapper is kept, with its own test, until notices part B (#1124) decides whether to delete it",
  },
  {
    module: "src/components/ward-management/ward/ward-page-action-toast.tsx",
    why: "notices part A (Phase 2, 31 Oct 2026) moved every screen to the shared action-toast hooks; the wrapper is kept, with its own test, until notices part B (#1124) decides whether to delete it",
  },
  {
    module: "src/components/ward-management/statistics/statistics-overview-screen.tsx",
    why: "its route became a redirect on 21 Oct 2026 (D-77, change 9): Summary and Overview are one Network page, and Overview's unique cards moved to statistics-network-cards.tsx. Deleting the screen and its tests needs Josh's yes on the dead-code check",
  },
  {
    module: "src/components/ward-management/statistics/hospital-capacity-matrix.tsx",
    why: "Beds by ward, whose one route use was the Overview page; Network leaves it out because Where the pressure is already lists every ward (D-77, change 9, 21 Oct 2026). Goes with the Overview screen if Josh approves its deletion",
  },
  {
    module: "src/components/ward-management/coordinator/coordinator-cockpit.tsx",
    why: "added by #269 but unmounted on 13 Oct 2026: the coordinator page renders CoordinatorScreen; whether the cockpit returns (and forces the coordinator role) is an open owner question",
  },
  {
    module: "src/components/ward-management/patients/person-by-umrn.tsx",
    why: "a UMRN in /people/ is no longer resolved (D-39, PR #280); patient links use the person id and an unknown id gets the plain not-found",
  },
  /*
   * 🔴 **THE SECOND-EDITION CHROME — RETIRED, 2026-09-11, IN THE SAME CHANGE THAT MOUNTED THE
   * THIRD-EDITION SHELL.** These three entries are the honest record of a retirement, not of a
   * neglect, and the distinction matters because the two look identical from here.
   *
   * `src/app/bedchart/layout.tsx` used to mount `WardChromeHeader` (which renders
   * `WardChromeSearch` and `WardStatsToggle`/`WardStatsPanel`) alongside `shell/ward-bar.tsx`. Both
   * render `WardGlobalSearch`, so every one of the thirty-six ward routes carried two search boxes
   * and two task controls — measured by rendering all thirty-six, not inferred. That fold was
   * reverted (`fbfc2bb00f`) and re-landed as a PAIR: the shell mounts and the chrome it replaces
   * stops mounting. Master plan §1.3 item 1.2 asks for exactly that ("in place of
   * `WardChromeHeader` + `WardShellHeader`"), and owner question Q-6 answered Yes.
   *
   * ⚠️ **DECLARED, NOT DELETED — and this file's own header says why it is allowed to do that.**
   * `ward-chrome-header-actions.dom.test.tsx`, `ward-standing-strip.dom.test.tsx` and
   * `ward-facade-agrees-with-screens.test.ts` still render these components and still pass. Nothing
   * of theirs was removed to make the retirement land; `docs/agents/dead-code-deletion.md` governs
   * whether the modules themselves go, and that is a different decision with a different owner.
   *
   * ⚠️ **`ward-facade-agrees-with-screens.test.ts` IS THE ONE TO READ TWICE.** Its `tasks` reader
   * and its tasks-noun assertion both read `WardChromeHeader`'s markup, and that markup is now
   * painted on no screen — so those two cases prove the facade agrees with a surface a coordinator
   * cannot open. They were left pointing there deliberately rather than re-pointed at
   * `shell/ward-bar.tsx`: the bar renders a bare digit in a badge and no noun at all, so
   * `TASKS_NOUN` would have had no renderer to be checked against and the re-point would have
   * quietly become a deletion of the noun contract. This entry is what keeps that visible.
   *
   * ✅ **`ward-chrome-header.tsx` and `ward-chrome-search.tsx` were deleted on 16 Oct 2026** with
   * their retired tests, so their entries are gone.
   */
  /*
   * ✅ **Deleted 1 Nov 2026 (owner approval Q96)** with their tests: `shell/ward-dynamic-island.tsx`,
   * `movements/traffic-diagram.tsx`, `statistics/statistics-primitives.tsx`,
   * `shell/ward-reconciliation-line.tsx`, `forecast/forecast-week-panel.tsx`,
   * `forecast/forecast-network-extras.tsx` and `ward-controls.tsx`. Their entries are gone.
   */
  /*
   * ✅ **`ward-standing-strip.tsx` CAME BACK AS FLOATING DYNAMIC ISLAND HUD — 2026-09-30.**
   * Mounted in `src/app/bedchart/layout.tsx` so the Dynamic Island HUD floats site-wide.
   */
  /*
   * ✅ **`ward-service-scope-bar.tsx` — its entry was deleted when Delays (screens D1) became the
   * first route-rendered screen to mount `WardServiceScopeBar`; Capacity (C1) and Movements (D2)
   * mount it too.**
   */
  /*
   * ✅ **THE THIRD-EDITION SHELL — REMOVED, Task 8, 2026-09-11.** `WardRail`, `WardBar` and
   * `WardLiveRegion` mounted in `src/app/bedchart/layout.tsx`, exactly as the paragraph
   * this replaces predicted: "the moment plan §1.3 item 1.2 lands... `layout.tsx` becomes the
   * route-reachable seed... and the 'holds no stale declaration' assertion below will find them
   * reachable on its own and name these exact three lines to delete." It did, and this is that
   * deletion — not a reword, per this file's own established convention.
   */
];

describe("every ward component a test renders is one a coordinator can still reach", () => {
  const reachable = reachableFromRoutes();
  /*
   * ⚠️ **COMPONENTS ONLY — `.tsx`. THE FIRST VERSION WALKED EVERY WARD MODULE AND NAMED FIVE
   * FALSE ORPHANS.**
   *
   * `ward-contention.ts`, `tracker-derivations.ts`, `ed-home-derivations.ts`,
   * `ward-referral-visibility.ts` and `statistics-claims-register.ts` are all imported by tests and
   * reached by no route — and flagging them is wrong, because **a logic module tested directly is
   * not a test standing over a screen nobody can open.** That is the ordinary, good shape of a unit
   * test. Some of those five are genuinely dead code, which is a real question with a DIFFERENT
   * remedy (`docs/agents/dead-code-deletion.md`) and a different owner conversation — recorded in
   * `docs/ward-flow/unreachable-ward-screens-2026-09-06.md`, not enforced here.
   *
   * **The harm this guard exists for is a RENDERED SCREEN**: cases that paint a page, assert on its
   * text, and report green while no route reaches it. Narrowing to `.tsx` is what makes the failure
   * message mean one thing.
   */
  const isComponent = (path: string) => /\.tsx$/u.test(path);
  const wardModules = new Set(walk(WARD_COMPONENTS, isComponent).map(rel));
  const reachableWard = new Set([...reachable].map(rel).filter((path) => wardModules.has(path)));

  const testedWard = new Map<string, string[]>();
  for (const file of walk(join(ROOT, "tests"), isSource)) {
    for (const imported of importsOf(file).map(rel)) {
      if (!wardModules.has(imported)) continue;
      testedWard.set(imported, [...(testedWard.get(imported) ?? []), rel(file)]);
    }
  }

  it("finds the routes, the components and the tests, so nothing below can pass by measuring nothing", () => {
    /*
     * ⚠️ **THE FLOOR IS ON THE POPULATION, NEVER ON THE VIOLATIONS.** A floor on the findings goes
     * red the moment somebody does the right thing and fixes them all, which teaches the next person
     * to delete the guard. These three ask only whether the scan still sees what it scans.
     *
     * The middle one is the load-bearing case: an alias change or a moved route directory would make
     * `reachableWard` empty, at which point EVERY ward component reads as unreachable and the
     * declaration list would look like an under-count rather than a broken scan.
     */
    expect(wardModules.size, "no ward components found — WARD_COMPONENTS is wrong").toBeGreaterThan(50);
    expect(
      reachableWard.size,
      "no ward component is reachable from any route, which cannot be true while the app runs — " +
        "the import resolver or the route seed is broken, not the tree",
    ).toBeGreaterThan(20);
    expect(testedWard.size, "no test imports any ward component — the tests walk is wrong").toBeGreaterThan(50);
  });

  it("declares every orphan a test renders, so a newly dead screen cannot go unnoticed", () => {
    const declared = new Set(DECLARED_UNREACHABLE.map((entry) => entry.module));
    const undeclared = [...testedWard.entries()]
      .filter(([module]) => !reachableWard.has(module) && !declared.has(module))
      .map(([module, files]) => `${module} <- ${files.join(", ")}`);

    expect(
      undeclared,
      "these ward components are rendered by tests but reached by no route. That is not necessarily " +
        "wrong — a screen may have been replaced deliberately — but it must be SAID, because the " +
        "cases below it report green about a screen nobody can open. Add an entry to " +
        "DECLARED_UNREACHABLE with what happened, or re-point the tests at the replacement.",
    ).toEqual([]);
  });

  it("holds no stale declaration, so a screen coming back reddens its own marking", () => {
    /*
     * 🔴 **THIS IS THE ASSERTION A COMMENT CANNOT MAKE.** "This tests an unreachable screen" in a
     * docblock reads exactly as true on the day the screen becomes reachable again, and the person
     * re-pointing the route has no reason to open thirteen test files. Here the declaration itself
     * fails, names the line, and says to delete it.
     */
    const revived = DECLARED_UNREACHABLE.filter((entry) => reachableWard.has(entry.module)).map(
      (entry) => `${entry.module} (declared unreachable because: ${entry.why})`,
    );

    expect(
      revived,
      "these components ARE reachable from a route now, so declaring them unreachable is a false " +
        "statement about the tests that render them. Delete their DECLARED_UNREACHABLE entries — " +
        "and check whether those tests should now be counted as real coverage.",
    ).toEqual([]);
  });

  it("declares nothing it cannot point at, so a rename cannot leave a phantom entry standing", () => {
    // A declaration naming a module that no longer exists is not harmless: it reads as a live
    // marking while guarding nothing, and it makes the list look longer than the problem is.
    const missing = DECLARED_UNREACHABLE.filter((entry) => !wardModules.has(entry.module)).map((entry) => entry.module);
    expect(missing, "declared modules that do not exist — renamed, moved or already deleted").toEqual([]);
  });
});
