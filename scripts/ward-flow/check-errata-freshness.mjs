#!/usr/bin/env node
/**
 * Re-measures every factual claim in `docs/history/plans-2026-09/2026-09-10-master-plan-errata.md`
 * against the CURRENT tree, and says which are still true.
 *
 * WHY THIS EXISTS. The errata sheet expired once within an hour of being written: §B told every
 * lane to split a guard that had, in the meantime, been fixed — so a lane obeying the errata would
 * have damaged a working check and cited Ward Lead while doing it. An errata sheet that has itself
 * expired is a guard that fires on correct work, which is the exact class §B was written to prevent.
 *
 * A document cannot promise not to go stale. So each claim carries the command that re-measures it,
 * and the READER finds out rather than the writer.
 *
 * ⚠️ An EXPIRED line is NOT a fault in whoever found it. Every claim here was true when measured.
 * The tree moves; the claim does not. Expired means "go and look", never "somebody was careless".
 *
 * ⚠️ AND A `STILL TRUE` LINE IS NOT A GUARANTEE THE ENTRY IS RIGHT. It says the specific thing this
 * script measures still holds. A claim whose check is weaker than the claim can pass here and be
 * wrong — which is why each check prints what it actually measured.
 */

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const repo = execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" }).trim();
const p = (rel) => join(repo, rel);
const read = (rel) => (existsSync(p(rel)) ? readFileSync(p(rel), "utf8") : null);

/** Count files under a directory matching a predicate on their contents. */
function filesContaining(dir, pattern, filter = () => true) {
  if (!existsSync(p(dir))) return [];
  return readdirSync(p(dir))
    .filter(filter)
    .filter((f) => {
      const body = read(join(dir, f));
      return body !== null && pattern.test(body);
    });
}

const isDrawing = (f) => f.endsWith("-third-edition.html");
const MOCKUPS = "design/third-edition-mockups";

/**
 * Each entry: what the errata claims, and a check that RE-DERIVES it.
 * `status` is "live" (must still hold) or "closed" (recorded as already resolved — we verify it
 * has STAYED resolved, because a closed entry that silently reopens is the worse surprise).
 */
const CLAIMS = [
  {
    id: "A1",
    status: "live",
    claim: "legalDeadlineMinutes HAS a reader (the plan said it had none)",
    check: () => {
      // Since the October 2026 board the Delays screen reads it through delays-board-model.ts.
      const readers = ["delays-screen.tsx", "delays-board-model.ts"].filter((file) =>
        (read(`src/components/ward-management/delays/${file}`) ?? "").includes("legalDeadlineMinutes"),
      );
      return {
        ok: readers.length > 0,
        saw: readers.length > 0 ? `referenced in ${readers.join(", ")}` : "no Delays reader found",
      };
    },
  },
  {
    id: "A2",
    status: "live",
    claim: "totalsReconciliation() exists (the plan said nothing reconciled the two figures)",
    check: () => {
      const body = read("src/components/ward-management/movements/movements-derivations.ts");
      return {
        ok: !!body && /export function totalsReconciliation/.test(body),
        saw: body ? "export present" : "file not found",
      };
    },
  },
  {
    id: "A3",
    status: "live",
    // 2026-09-12: this entry EXPIRED, and the repair is NOT "the plan was right after all".
    // The errata existed because a plan asserted fifteen when the tree held fourteen. The tree now
    // holds fifteen again for an unrelated reason: the owner's D9 ruling added
    // tests/ward-capacity-absorbed-morning-coverage.dom.test.tsx that day. The original correction
    // stays true of the moment it was made; only the arithmetic coincidence is new. Raising the
    // number without this note would read as a vindication of the figure it was written to correct.
    //
    // 2026-09-17: seventeen, again for an unrelated reason — the WF-27 audit fix added
    // tests/ward-capacity-controls.dom.test.tsx on 2026-09-16 and C1 added
    // tests/ward-capacity-service-scope.dom.test.tsx on 2026-09-17. Same rule: the count must match AND
    // each named addition must be the reason for it.
    //
    // 2026-10-01: PR12 adds tests/ward-capacity.dom.test.tsx for the Ward capacity-confirmation
    // form. Eighteen now; preserve the original correction and check this named addition too.
    //
    // 2026-10-06: nineteen. The capacity review pass adds tests/ward-capacity-review.dom.test.tsx.
    // Same rule: the count must match and the named file must be the reason.
    //
    // 2026-10-10: twenty. The v10 Capacity build adds tests/ward-capacity-table-view.dom.test.tsx
    // for the Table view (Capacity keeps Grid, Rows and Table). Same rule again.
    //
    // 2026-10-18: nineteen. Repository clean-up item 20 retired
    // tests/ward-capacity-network-row-de-emphasis.test.ts, a CSS-text pin. Same rule: the count must
    // match and every named addition must still be present.
    //
    // 2026-10-24: twenty. The scroll-performance regression adds
    // tests/ward-capacity-scroll-performance.dom.test.tsx; require that named addition too.
    //
    // 2026-10-27: twenty-one. P093 (Capacity bed-map squares link to their ward's bed board) adds
    // tests/ward-capacity-bed-map-links.dom.test.tsx; require that named addition too.
    //
    // 2026-11-02: twenty-three. The audited Capacity refresh receipt and reduced-motion
    // regression tests add two files; retain exact count and require both named additions.
    //
    // 2026-11-04: twenty-five. Capacity C3 (#1360) adds tests/ward-capacity-day-bars-focus.dom.test.tsx
    // and tests/ward-capacity-heat-map-roving.dom.test.tsx for keyboard and tap forecast detail;
    // require both named additions too.
    // 2026-11-05: twenty-six. The demo world-generation fix (#1463) adds
    // tests/ward-capacity-world-generation.dom.test.tsx; require it by name.
    // 2026-11-08: twenty-seven. The mismatch drawer figure (#1540) adds
    // tests/ward-capacity-mismatch-figure.dom.test.tsx; require it by name.
    // 2026-11-10: twenty-eight. D-126 (ranked lists, #1593) adds
    // tests/ward-capacity-mismatch-fit-order.test.ts; require it by name.
    // 2026-12-26: thirty. How old each count is (D-721) adds
    // tests/ward-capacity-count-age.dom.test.tsx; require it by name.
    // 2026-12-05: twenty-nine. Capacity filters (D-359, #1794) add
    // tests/ward-capacity-bed-map-filters.test.ts; require it by name.
    claim:
      "tests/ward-capacity-* was FOURTEEN files when the plan claimed fifteen; thirty now for unrelated " +
      "reasons (D9 added one on 2026-09-12, the WF-27 controls test one on 2026-09-16, C1 service-scope on 2026-09-17, Ward capacity-confirmation form on 2026-10-01, capacity review on 2026-10-06, v10 Capacity table view on 2026-10-10, one CSS-text pin retired on 2026-10-18, scroll-performance regression on 2026-10-24, bed-map links on 2026-10-27, refresh receipt and scroll-motion regressions on 2026-11-02, two forecast-detail tests on 2026-11-04, demo world-generation on 2026-11-05, mismatch drawer figure on 2026-11-08, mismatch fit order on 2026-11-10, bed-map filters on 2026-12-05, count age on 2026-12-26), which does not make the plan's figure right",
    check: () => {
      const n = existsSync(p("tests"))
        ? readdirSync(p("tests")).filter((f) => f.startsWith("ward-capacity")).length
        : -1;
      const absorbed = existsSync(p("tests/ward-capacity-absorbed-morning-coverage.dom.test.tsx"));
      const controls = existsSync(p("tests/ward-capacity-controls.dom.test.tsx"));
      const serviceScope = existsSync(p("tests/ward-capacity-service-scope.dom.test.tsx"));
      const capacityForm = existsSync(p("tests/ward-capacity.dom.test.tsx"));
      const review = existsSync(p("tests/ward-capacity-review.dom.test.tsx"));
      const tableView = existsSync(p("tests/ward-capacity-table-view.dom.test.tsx"));
      const scrollPerformance = existsSync(p("tests/ward-capacity-scroll-performance.dom.test.tsx"));
      const bedMapLinks = existsSync(p("tests/ward-capacity-bed-map-links.dom.test.tsx"));
      const refreshSave = existsSync(p("tests/ward-capacity-refresh-save.dom.test.tsx"));
      const scrollMotion = existsSync(p("tests/ward-capacity-scroll-motion.dom.test.tsx"));
      const dayBarsFocus = existsSync(p("tests/ward-capacity-day-bars-focus.dom.test.tsx"));
      const heatMapRoving = existsSync(p("tests/ward-capacity-heat-map-roving.dom.test.tsx"));
      const worldGeneration = existsSync(p("tests/ward-capacity-world-generation.dom.test.tsx"));
      const mismatchFigure = existsSync(p("tests/ward-capacity-mismatch-figure.dom.test.tsx"));
      const mismatchFitOrder = existsSync(p("tests/ward-capacity-mismatch-fit-order.test.ts"));
      const bedMapFilters = existsSync(p("tests/ward-capacity-bed-map-filters.test.ts"));
      const countAge = existsSync(p("tests/ward-capacity-count-age.dom.test.tsx"));
      // Every half, so this cannot pass by a DIFFERENT file arriving or a named one being renamed.
      return {
        ok:
          n === 30 &&
          absorbed &&
          controls &&
          serviceScope &&
          capacityForm &&
          review &&
          tableView &&
          scrollPerformance &&
          bedMapLinks &&
          refreshSave &&
          scrollMotion &&
          dayBarsFocus &&
          heatMapRoving &&
          worldGeneration &&
          mismatchFigure &&
          mismatchFitOrder &&
          bedMapFilters &&
          countAge,
        saw: `${n} files, D9 addition ${absorbed ? "present" : "ABSENT"}, WF-27 addition ${controls ? "present" : "ABSENT"}, C1 addition ${serviceScope ? "present" : "ABSENT"}, capacity-confirmation form addition ${capacityForm ? "present" : "ABSENT"}, review addition ${review ? "present" : "ABSENT"}, table-view addition ${tableView ? "present" : "ABSENT"}, scroll-performance addition ${scrollPerformance ? "present" : "ABSENT"}, bed-map links addition ${bedMapLinks ? "present" : "ABSENT"}, refresh receipt addition ${refreshSave ? "present" : "ABSENT"}, scroll-motion addition ${scrollMotion ? "present" : "ABSENT"}, day-bars focus addition ${dayBarsFocus ? "present" : "ABSENT"}, heat-map roving addition ${heatMapRoving ? "present" : "ABSENT"}, world-generation addition ${worldGeneration ? "present" : "ABSENT"}, mismatch-figure addition ${mismatchFigure ? "present" : "ABSENT"}, mismatch fit-order addition ${mismatchFitOrder ? "present" : "ABSENT"}, bed-map filters addition ${bedMapFilters ? "present" : "ABSENT"}, count-age addition ${countAge ? "present" : "ABSENT"}`,
      };
    },
  },
  {
    id: "A4",
    status: "live",
    claim: "eligibility() and candidateReason() are standalone exports — no facade export needed",
    check: () => {
      const body = read("src/components/ward-management/ward-eligibility.ts");
      const ok = !!body && /export function eligibility/.test(body) && /export function candidateReason/.test(body);
      return { ok, saw: body ? "both exports present" : "ward-eligibility.ts not found" };
    },
  },
  {
    id: "A5",
    status: "live",
    claim: "acceptedUnitId exists (a ward's identity attaches on ACCEPTANCE, not at addressing)",
    check: () => {
      const body = read("src/components/ward-management/ward-model.ts");
      return {
        ok: !!body && /acceptedUnitId\?:/.test(body),
        saw: body ? "acceptedUnitId declared" : "ward-model.ts not found",
      };
    },
  },
  {
    id: "A6",
    status: "closed",
    claim:
      "CLOSED by the facade fold 8f1fb1af8c: both href builders now live in the facade and are exported. personHref became patientHref there, matching D-1's ruling that the screen is called Patient. Neither remains in its old home.",
    check: () => {
      // A CLOSED entry still has to prove its resolution HOLDS. If somebody moves a builder back
      // out of the facade, or un-exports one, this goes red again rather than staying quiet -
      // which is the whole reason a closed entry keeps a check instead of being deleted.
      const facade = read("src/components/ward-management/shell/ward-facade.ts");
      if (!facade) return { ok: false, saw: "ward-facade.ts not found - the facade may have moved" };
      // 16 Oct 2026: the builder's body moved to shell/ward-patient-href.ts to break an import
      // cycle, and the facade re-exports it, so the facade is still the one place screens import from.
      const patientHome = read("src/components/ward-management/shell/ward-patient-href.ts") || "";
      const patientExported =
        !/function patientHref\s*\(/.test(facade) &&
        /export \{ patientHref \} from "@\/components\/ward-management\/shell\/ward-patient-href";/.test(facade) &&
        /export function patientHref\s*\(/.test(patientHome);
      const communityExported = /export function communityTeamHref\s*\(/.test(facade);
      const search = read("src/components/ward-management/ward-global-search.tsx") || "";
      const community = read("src/components/ward-management/community/community-screen.tsx") || "";
      // The old homes must be clear. A builder declared in BOTH places is two sources of truth
      // for one route, which is the defect the extraction existed to close.
      const leftBehind =
        /function (?:personHref|patientHref)\s*\(/.test(search) || /function communityTeamHref\s*\(/.test(community);
      return {
        ok: patientExported && communityExported && !leftBehind,
        saw:
          `facade exports patientHref ${patientExported ? "yes" : "NO"}, communityTeamHref ${communityExported ? "yes" : "NO"}` +
          (leftBehind ? "; A BUILDER IS STILL DECLARED IN ITS OLD HOME - two sources of truth" : "; old homes clear"),
      };
    },
  },
  {
    id: "B",
    status: "closed",
    claim: "CLOSED: the drawings' migration is complete and the kit checker enforces the CURRENT sentence",
    check: () => {
      const checker = read(join(MOCKUPS, "third-edition-kit/check-shell.mjs"));
      const old = filesContaining(MOCKUPS, /Synthetic snapshot/, isDrawing).length;
      const now = filesContaining(MOCKUPS, /Invented figures/, isDrawing).length;
      const guardOk =
        !!checker && /Invented figures, reconciled with each other/.test(checker) && /\!\/\^Live\//.test(checker);
      return {
        ok: old === 0 && now > 0 && guardOk,
        saw: `old sentence in ${old} drawings, new in ${now}, kit guard ${guardOk ? "enforces the current sentence" : "does NOT enforce it"}`,
      };
    },
  },
  {
    id: "C",
    status: "live",
    claim: "TWO fields named arrivedAt, absent in two different ways (| null vs | undefined)",
    check: () => {
      const adm = read("src/components/ward-management/ward-admissions.ts");
      // `TransportJob` moved into `ward-model-movement-parts.ts` unchanged (line cap, 18 Oct 2026).
      const mod = read("src/components/ward-management/ward-model-movement-parts.ts");
      const nullable = !!adm && /arrivedAt:\s*Instant \| null/.test(adm);
      const optional = !!mod && /arrivedAt\?:\s*Instant/.test(mod);
      return {
        ok: nullable && optional,
        saw: `Admission ${nullable ? "| null" : "NOT | null"}, TransportJob ${optional ? "optional" : "NOT optional"}`,
      };
    },
  },
  {
    id: "I",
    status: "live",
    claim: "Drawings use &rsquo; in headings — a literal grep cannot prove absence",
    check: () => {
      const n = filesContaining(MOCKUPS, /&rsquo;/, isDrawing).length;
      return { ok: n > 0, saw: `${n} drawings use the entity` };
    },
  },
  {
    id: "H1",
    status: "live",
    claim: "The community screen reads ONLY the 65-team catchment list — no Q-5 migration to do",
    check: () => {
      const a = read("src/components/ward-management/community/community-screen.tsx") || "";
      const b = read("src/components/ward-management/community/community-derivations.ts") || "";
      const uses65 = /COMMUNITY_TEAM_PAGES/.test(a + b);
      const importsTen = /import[^;]*COMMUNITY_TEAMS[^;]*from/.test(a + b);
      return {
        ok: uses65 && !importsTen,
        saw: `65-list ${uses65 ? "used" : "absent"}, 10-list ${importsTen ? "IMPORTED" : "not imported"}`,
      };
    },
  },
  {
    id: "H4",
    status: "live",
    claim: "The four routes §1.5 names do not exist (real ones are under /bedchart/)",
    check: () => {
      const bad = ["src/app/ward", "src/app/board", "src/app/ed", "src/app/community"].filter((d) => existsSync(p(d)));
      return { ok: bad.length === 0, saw: bad.length ? `now EXIST: ${bad.join(", ")}` : "all four still absent" };
    },
  },
  {
    id: "H5",
    status: "live",
    claim: "The two ward gate scripts are in scripts/, not scripts/ward-flow/",
    check: () => {
      const inScripts =
        existsSync(p("scripts/run-ward-tests.mjs")) && existsSync(p("scripts/check-ward-expected-reds.mjs"));
      const inSub = existsSync(p("scripts/ward-flow/run-ward-tests.mjs"));
      return {
        ok: inScripts && !inSub,
        saw: `scripts/ ${inScripts ? "yes" : "no"}, scripts/ward-flow/ ${inSub ? "ALSO present" : "absent"}`,
      };
    },
  },
];

let expired = 0;
console.log("Errata freshness — re-measured against the current tree\n");
console.log(`  repo   ${repo}`);
console.log(`  head   ${execFileSync("git", ["rev-parse", "--short=10", "HEAD"], { encoding: "utf8" }).trim()}\n`);

for (const c of CLAIMS) {
  let ok, saw;
  try {
    ({ ok, saw } = c.check());
  } catch (error) {
    ok = false;
    saw = `check threw: ${error.message}`;
  }
  const verdict = ok ? (c.status === "closed" ? "CLOSED, still resolved" : "STILL TRUE") : "🔴 EXPIRED";
  if (!ok) expired += 1;
  console.log(`  ${verdict.padEnd(24)} ${c.id}  ${c.claim}`);
  console.log(`  ${"".padEnd(24)}     measured: ${saw}\n`);
}

if (expired > 0) {
  console.log(
    `🔴 ${expired} entr${expired === 1 ? "y has" : "ies have"} EXPIRED. Go and look before acting on ${expired === 1 ? "it" : "them"}.`,
  );
  console.log("   An expired entry is not a fault in whoever found it — every one was true when measured.");
  console.log("   The tree moves; the claim does not.\n");
  process.exit(1);
}

console.log("All entries still hold as measured.\n");
console.log("⚠️  This does NOT mean the errata is right — only that what these checks measure still");
console.log("    holds. A claim whose check is weaker than the claim passes here and is still wrong.\n");
