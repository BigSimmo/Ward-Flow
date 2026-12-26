import fs from "node:fs";
import path from "node:path";

import { parse } from "@babel/parser";
import { describe, expect, it } from "vitest";

import { isRedesignFork } from "./helpers/redesign-design-copies";
import { UNDO_STEP_TYPES } from "@/components/ward-management/ward-undo";

/**
 * WHAT THIS FILE CHECKS: for every `WardFlowEvent` union member whose body declares an
 * `overrideReason` field (derived from the AST of `ward-flow-events.ts`, never a hand-written
 * list of names), every FILE in `src/` that builds at least one object literal
 * `{ type: "<EVENT>", ... }` of that event also builds an `overrideReason` property on at least
 * one of its own construction sites for that same event type — or is named in
 * `ALLOWED_SURFACES_WITHOUT_OVERRIDE_REASON` below with a stated reason. Grouped by (file, event
 * type) rather than checked per individual call, deliberately: `shortlist-panel.tsx` has two
 * `REFER_TO_UNITS` sites, an ordinary refer (no override needed, so it rightly builds no
 * `overrideReason`) and an override submit (which does) — flagging the first as a gap would be
 * wrong, because this file demonstrably already has the capability.
 *
 * WHAT THIS DOES NOT CHECK, AND MUST NOT BE READ AS CHECKING: whether a person using the screen
 * can actually reach a working control that records a reason. A file could pass this guard while
 * building `overrideReason` from dead code — behind a disabled flag, on an unmounted branch, in a
 * function nothing calls — and this scan would not know. Conversely a real, reachable "record a
 * reason" control that assembles the event object somewhere this scan cannot see (a shared
 * builder function called from the dispatch site, a spread from another object, a value merged in
 * by a wrapper) would fail this guard even though a user genuinely can record a reason. This is a
 * source-literal proxy for "can this surface record an override reason", not that property
 * itself.
 *
 * ⚠️ AND THE DERIVED SET IS ONE OF DECLARED INTENTIONS, NOT ENGINE CAPABILITIES. This derives the
 * events whose union member DECLARES `overrideReason`. That a member declares it does not mean the
 * reducer honours it — the two are joined by convention only, and THEY HAVE ALREADY DRIFTED: on the
 * master line today `ACCEPT_REFERRAL` declares the field and no reducer code reads it, because the
 * declaration was landed alone to unblock another chat while the engine half was held. So the
 * premise "declared means overridable" is falsified by a live tree, not by a hypothetical.
 *
 * The failure direction is safe — the guard would demand a control for a capability the engine
 * lacks, which generates work rather than risk. But nobody may quote the derived set as "what the
 * engine will let you override". Found by Ward Verifier. Making it mechanical (every derived member
 * must appear in a reducer call that reads `overrideReason`) is cheap and deliberately NOT built
 * yet: it would go red on master today, and that red would be a merge artefact rather than a defect.
 *
 * DO NOT CONCLUDE FROM GREEN: that the allowlisted screens are missing a control, or that the
 * non-allowlisted screens have a working one. Green only means: at the exact dispatch call site
 * this scan could see, the object literal either carries the field or the file is on the
 * accepted-gap list below.
 *
 * TWO SEPARATE GUARDS, NOT ONE: the compliance guard above answers "does every site the scan CAN
 * see meet the rule"; the coverage guard further down (`DISPATCH_CALLS_WITHOUT_A_LITERAL_TYPE`)
 * answers "can the scan see every site there is". A `dispatch({ type: cond ? "A" : "B" })` with a
 * computed type is invisible to the compliance guard's literal match by construction, not merely
 * unrecognised — so compliance alone can go green while a genuinely new override-gated dispatch
 * sits behind a ternary neither guard can read into. The coverage guard forces every non-literal
 * `dispatch(...)` call under `src/components/ward-management` into a named, human-read exception
 * list instead.
 *
 * THE CHEAPEST CHECK OF THE REAL PROPERTY, NOT BUILT HERE: a rendered-DOM/component test per
 * allowlisted surface asserting that no override-reason input exists anywhere in the tree — that
 * would need to run against the live rendered screen, not against source text, to prove the
 * "cannot yet record one" claim rather than merely record it.
 */

type AstNode = Record<string, unknown>;

const REPO_ROOT = process.cwd();
const EVENTS_FILE_REL = "src/components/ward-management/ward-flow-events.ts";
const REDUCER_FILE_REL = "src/components/ward-management/ward-flow-reducer.ts";
const EVENTS_FILE = path.join(REPO_ROOT, EVENTS_FILE_REL);
const REDUCER_FILE = path.join(REPO_ROOT, REDUCER_FILE_REL);
const SRC_DIR = path.join(REPO_ROOT, "src");

function asNode(value: unknown): AstNode | null {
  return value && typeof value === "object" && typeof (value as AstNode).type === "string" ? (value as AstNode) : null;
}

/** Generic depth-first walk over every node in a Babel AST. No `@babel/traverse` in this repo's
 *  dependencies (only `@babel/parser`, per `package.json`), so this mirrors the hand-rolled
 *  walker `tests/route-reachability.test.ts` already uses for the same reason. */
function walk(node: AstNode | null, visit: (n: AstNode) => void) {
  if (!node) return;
  visit(node);
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) {
      for (const entry of value) walk(asNode(entry), visit);
    } else {
      walk(asNode(value), visit);
    }
  }
}

function findNode(root: AstNode | null, predicate: (n: AstNode) => boolean): AstNode | null {
  let found: AstNode | null = null;
  walk(root, (n) => {
    if (!found && predicate(n)) found = n;
  });
  return found;
}

type DerivedEventMember = { name: string; hasOverrideReason: boolean };

/**
 * Parses `ward-flow-events.ts` and returns every `WardFlowEvent` union member as a
 * `{ name, hasOverrideReason }` pair, straight from the TypeScript AST — never a hardcoded name
 * list. Fails OPEN to an empty array (rather than throwing) whenever the declaration cannot be
 * found or the file cannot be parsed, so that failure is visible through the anti-vacuity
 * assertions below (an empty derived set makes every one of them fail) rather than as an opaque
 * suite-load crash with no single failing test name.
 */
function deriveWardFlowEventMembers(): DerivedEventMember[] {
  let source: string;
  try {
    source = fs.readFileSync(EVENTS_FILE, "utf8");
  } catch {
    return [];
  }

  let ast: ReturnType<typeof parse>;
  try {
    ast = parse(source, { sourceType: "unambiguous", plugins: ["typescript"] });
  } catch {
    return [];
  }

  const decl = findNode(
    asNode(ast.program),
    (n) => n.type === "TSTypeAliasDeclaration" && asNode(n.id)?.name === "WardFlowEvent",
  );
  const union = decl ? asNode((decl as AstNode).typeAnnotation) : null;
  if (!union || union.type !== "TSUnionType" || !Array.isArray(union.types)) return [];

  const members: DerivedEventMember[] = [];
  for (const rawMember of union.types as unknown[]) {
    const member = asNode(rawMember);
    if (!member || member.type !== "TSTypeLiteral" || !Array.isArray(member.members)) continue;

    let name: string | null = null;
    let hasOverrideReason = false;
    for (const rawProp of member.members as unknown[]) {
      const prop = asNode(rawProp);
      if (!prop || prop.type !== "TSPropertySignature") continue;
      const key = asNode(prop.key);
      if (!key || key.type !== "Identifier") continue;

      if (key.name === "type") {
        const annotation = asNode(prop.typeAnnotation);
        const literalType = annotation ? asNode(annotation.typeAnnotation) : null;
        const literal = literalType && literalType.type === "TSLiteralType" ? asNode(literalType.literal) : null;
        if (literal && literal.type === "StringLiteral" && typeof literal.value === "string") {
          name = literal.value;
        }
      } else if (key.name === "overrideReason") {
        hasOverrideReason = true;
      }
    }
    if (name) members.push({ name, hasOverrideReason });
  }
  return members;
}

type ConstructionSite = { file: string; line: number; eventType: string; hasOverrideReason: boolean };

function listSourceFiles(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      // The redesign fork copies (D-89, D-91) dispatch inside the mock-up viewer's synthetic world
      // only: blocked in production, and each deleted when its page is built. A built page lands in
      // ward-management, where this guard judges it; the real screens they copy are judged now.
      if (isRedesignFork(path.relative(REPO_ROOT, full) + "/")) continue;
      listSourceFiles(full, out);
    } else if (
      /\.(ts|tsx)$/.test(entry.name) &&
      !/\.(test|spec)\.(ts|tsx)$/.test(entry.name) &&
      !entry.name.endsWith(".d.ts")
    ) {
      out.push(full);
    }
  }
  return out;
}

/**
 * Finds every object-literal construction site `{ type: "<EVENT>", ... }` for the given event
 * type names across `src/`, via the AST rather than a brace-counting regex — this file's own
 * comments contain unbalanced-looking prose, and `ward-flow-events.ts` is nearly 900 lines of
 * doc comment around ~150 lines of type, so a text scanner would be trusting exactly the part of
 * the file least safe to trust. `ward-flow-events.ts` (the type declaration site, not a
 * construction site) and `ward-flow-reducer.ts` (whose `case "<EVENT>":` labels are not object
 * literals) are excluded by name, per the brief.
 */
function findConstructionSites(eventTypes: readonly string[]): ConstructionSite[] {
  if (eventTypes.length === 0) return [];
  const excluded = new Set([EVENTS_FILE, REDUCER_FILE]);
  const sites: ConstructionSite[] = [];

  for (const file of listSourceFiles(SRC_DIR)) {
    if (excluded.has(file)) continue;
    const source = fs.readFileSync(file, "utf8");
    // Cheap pre-filter before paying for a parse: skip files that cannot possibly contain a
    // construction site of any candidate event type.
    if (!eventTypes.some((t) => source.includes(`"${t}"`) || source.includes(`'${t}'`))) continue;

    let ast: ReturnType<typeof parse>;
    try {
      ast = parse(source, { sourceType: "unambiguous", plugins: ["jsx", "typescript"] });
    } catch (error) {
      throw new Error(`ward-override-surfaces: could not parse ${file}`, { cause: error });
    }

    const relFile = path.relative(REPO_ROOT, file).split(path.sep).join("/");
    walk(asNode(ast.program), (node) => {
      // Fix list 1.5: a named `raise("TYPE", { ...fields })` from `useWardRaise(role)` is a
      // construction site too. The type is its first argument, the fields its second.
      if (node.type === "CallExpression") {
        const callee = asNode(node.callee);
        if (!callee || callee.type !== "Identifier" || callee.name !== "raise") return;
        const args = Array.isArray(node.arguments) ? (node.arguments as unknown[]).map((a) => asNode(a)) : [];
        const typeArg = args[0];
        if (!typeArg || typeArg.type !== "StringLiteral" || typeof typeArg.value !== "string") return;
        if (!eventTypes.includes(typeArg.value)) return;
        const fields = args[1];
        const fieldProps =
          fields && fields.type === "ObjectExpression" && Array.isArray(fields.properties)
            ? (fields.properties as unknown[]).map((p) => asNode(p)).filter((p): p is AstNode => !!p)
            : [];
        const hasOverrideReason = fieldProps.some((p) => {
          const key = p.type === "ObjectProperty" ? asNode(p.key) : null;
          return !!key && key.type === "Identifier" && key.name === "overrideReason";
        });
        const loc = node.loc as { start?: { line?: number } } | undefined;
        sites.push({ file: relFile, line: loc?.start?.line ?? 0, eventType: typeArg.value, hasOverrideReason });
        return;
      }
      if (node.type !== "ObjectExpression" || !Array.isArray(node.properties)) return;
      const props = (node.properties as unknown[])
        .map((p) => asNode(p))
        .filter((p): p is AstNode => !!p && p.type === "ObjectProperty");

      const typeProp = props.find((p) => {
        const key = asNode(p.key);
        return !!key && key.type === "Identifier" && key.name === "type";
      });
      if (!typeProp) return;
      const valueNode = asNode(typeProp.value);
      if (!valueNode || valueNode.type !== "StringLiteral" || typeof valueNode.value !== "string") return;
      if (!eventTypes.includes(valueNode.value)) return;

      const hasOverrideReason = props.some((p) => {
        const key = asNode(p.key);
        return !!key && key.type === "Identifier" && key.name === "overrideReason";
      });
      const loc = node.loc as { start?: { line?: number } } | undefined;
      sites.push({
        file: relFile,
        line: loc?.start?.line ?? 0,
        eventType: valueNode.value,
        hasOverrideReason,
      });
    });
  }
  return sites;
}

// `deriveExportedComponentName`/`findImportersUnderSrc` (an AST-derived "is this component still
// imported anywhere under src/" pair, written for the now-retired Morning Tour) were removed here:
// the only case that called them was deleted along with Morning Tour, leaving both functions with
// zero call sites and no export. `asNode`/`walk`/`listSourceFiles` above are still load-bearing for
// `findConstructionSites` and stay.

/**
 * Surfaces that dispatch an overridable event without ever building an `overrideReason` field,
 * confirmed today by reading the file, not assumed. Each entry states what this scan cannot see
 * happening on that screen, and what would remove the entry. A file that has a working override
 * control for the event ELSEWHERE in the same file (`shortlist-panel.tsx` does, for
 * `REFER_TO_UNITS`) must not be added here just because one of its several dispatch sites is the
 * ordinary no-override-needed path — that is expected, not a gap.
 */
const ALLOWED_SURFACES_WITHOUT_OVERRIDE_REASON: Record<string, string> = {
  // PJ-02 (D-732): not screens. The first names the bed for a referral already accepted, whose own
  // pull carries the reason. The second turns a bed already held for a transfer into its journey when
  // the patient leaves; a refusal there leaves the departure recorded as before, with no journey.
  "src/components/ward-management/ward-flow-pull-bed-number.ts": "HOLD_REFERRAL_BED",
  "src/components/ward-management/ward-transfer-journey.ts": "HOLD_REFERRAL_BED",
  // Approved recipient inbox accepts only through normal engine eligibility; refusals remain visible.
  // Exceptional placement continues in the existing coordinator review with its recorded reason.
  "src/components/ward-management/referrals/ward-referral-inbox.tsx": "ACCEPT_REFERRAL",
  // v10 pass 3 (Josh, 10 Oct 2026): the ward page's Bed board "place in a bed" is the same ordinary
  // ward acceptance as the inbox's Accept referral, with a bed number. It accepts through normal
  // engine eligibility, shows any refusal on the board, and leaves exceptional placement with the
  // coordinator review that records the reason.
  "src/components/ward-management/ward/ward-screen.tsx": "ACCEPT_REFERRAL",
  // D-273 (21 Nov 2026): Weekly's example journeys are a scripted walk through the reducer, not a
  // screen. Each one refers, accepts and pulls only at a ward the eligibility check passes, and a
  // refused step drops that journey, so there is never an override to record. Nobody presses it.
  "src/components/ward-management/reports/weekly-replayed-journeys.ts":
    "REFER_TO_UNITS, ACCEPT_IN_PRINCIPLE, PULL_PATIENT",
  // RB5 (item 16, 2026-09-17): community-screen.tsx's handleConfirmAccept is the community team's
  // OWN acceptance of a community_team destination. ward-flow-reducer.ts's ACCEPT_REFERRAL case
  // only reads overrideReason inside its psychiatric_ward branch -- a community acceptance holds
  // no bed and runs no eligibility gate, so there is no override to record. referral-match.tsx's
  // own community-accepting site (handleCommunityAccept, the coordinator-facing equivalent) needs
  // no entry here because that FILE already builds an overrideReason on its separate
  // psychiatric_ward site (handleAccept) -- this file has no such site at all.
  "src/components/ward-management/community/community-screen.tsx": "ACCEPT_REFERRAL",
  // Audit S-8 (13 Oct 2026): Placement's "Accept for this ward" accepts for a ward the coordinator
  // already offered to. That offer passed every gate or carried the coordinator's override reason
  // (REFER_TO_UNITS, which the reducer's eligibility check honours for that unit), so there is
  // nothing new to justify. A gate that has since failed is refused as usual, and this panel's own
  // Override control records the reason.
  "src/components/ward-management/coordinator/shortlist-panel.tsx": "ACCEPT_IN_PRINCIPLE",
  // Top 25 item 8 (15 Oct 2026): the Capacity step down board's Refer is offered only for a ward
  // that already passes the main eligibility rules with a Ready bed. At the referral limit it offers
  // a cap reason (overCapReason, not an eligibility override). An eligibility override is chosen
  // in Placement, where shortlist-panel.tsx's Override records one. So there is none to record here.
  "src/components/ward-management/capacity/step-down-board.tsx": "REFER_TO_UNITS",
  // WT-08 (26 Oct 2026): pull-accepted-referral.tsx no longer builds PULL_PATIENT. Its one tap is a
  // RAISE_REFERRAL with pullBed, which the engine runs through the ordinary pull with no override.
  // A refused pull starts nothing and offers the journey alone, where patient-transit-operations.tsx's
  // Pull records an override reason. So it left this list rather than becoming compliant.
  // Review P4-1 (PR #1659, 13 Nov 2026): its "pull again" path after an Undo dispatches PULL_PATIENT
  // on the journey the Undo left open. That journey's first pull already passed the same gates (or
  // carried a reason). A refused re-pull pulls nothing, shows the engine's reason with an "Open the
  // movement" link, and patient-transit-operations.tsx's Pull there records an override reason.
  "src/components/ward-management/referrals/pull-accepted-referral.tsx": "PULL_PATIENT",
  // Audit four item 13 (r10, 28 Nov 2026): the planned-arrival alert's Check in confirms through
  // the shared arrival identity dialog and dispatches the booking's own CONVERT_PLANNED_ADMISSION. It is
  // offered only when no bed-count reason is needed (usePlannedArrivalOffered returns false when
  // plannedArrivalNeedsBedCountReason holds), so Open bookings stays the step that asks for the reason
  // on the Planned panel. The reducer still refuses an arrival that needs one, and the alert shows the
  // refusal. An authorisation reason is recorded on the booking when it is made, not at arrival.
  "src/components/ward-management/alerts/alert-planned-arrival.tsx": "CONVERT_PLANNED_ADMISSION",
};

const derivedMembers = deriveWardFlowEventMembers();
const overridableEventTypes = Array.from(new Set(derivedMembers.filter((m) => m.hasOverrideReason).map((m) => m.name)));
const constructionSites = findConstructionSites(overridableEventTypes);

type SurfaceGroup = { file: string; eventType: string; lines: number[]; hasOverrideReason: boolean };

/** Groups construction sites by (file, event type) — see the file-level doc comment for why a
 *  surface, not each individual call, is the unit this guard judges. */
function groupConstructionSites(sites: ConstructionSite[]): SurfaceGroup[] {
  const groups = new Map<string, SurfaceGroup>();
  for (const site of sites) {
    const key = `${site.file}::${site.eventType}`;
    let group = groups.get(key);
    if (!group) {
      group = { file: site.file, eventType: site.eventType, lines: [], hasOverrideReason: false };
      groups.set(key, group);
    }
    group.lines.push(site.line);
    if (site.hasOverrideReason) group.hasOverrideReason = true;
  }
  return Array.from(groups.values());
}

const WARD_MANAGEMENT_DIR = path.join(REPO_ROOT, "src/components/ward-management");

type DispatchCallSite = { file: string; line: number; literalType: string | null; expression: string };

/**
 * COVERAGE, not compliance. Everything above answers "of the dispatch sites this scan can see,
 * does each one meet the rule" — it says nothing about whether the scan can see everything. A
 * `dispatch({ type: someExpression, ... })` with a COMPUTED `type` (e.g. a ternary) is invisible
 * to `findConstructionSites` above by construction, not merely unrecognised: that function only
 * ever matches a `StringLiteral` value. If a future edit made a computed dispatch choose between
 * an overridable event and a non-overridable one, the compliance guard above would simply never
 * see that call site, and would keep reporting green.
 *
 * This function enumerates EVERY `dispatch(...)` call under `src/components/ward-management` (the
 * only place in `src/` that references `WardFlowEvent`/`wardFlowReducer` at all — confirmed by a
 * repo-wide search) and classifies whether its `type` field is a plain string literal. Every call
 * that is NOT must be named, with a reason, in `DISPATCH_CALLS_WITHOUT_A_LITERAL_TYPE` below — so
 * a new computed or indirected dispatch call is forced into view for a human to read, rather than
 * silently passing through a hole the literal scan cannot see.
 */
function findWardManagementDispatchCalls(): DispatchCallSite[] {
  const calls: DispatchCallSite[] = [];
  for (const file of listSourceFiles(WARD_MANAGEMENT_DIR)) {
    const source = fs.readFileSync(file, "utf8");
    if (!source.includes("dispatch(") && !source.includes("raise(")) continue;

    let ast: ReturnType<typeof parse>;
    try {
      ast = parse(source, { sourceType: "unambiguous", plugins: ["jsx", "typescript"] });
    } catch (error) {
      throw new Error(`ward-override-surfaces: could not parse ${file}`, { cause: error });
    }

    const relFile = path.relative(REPO_ROOT, file).split(path.sep).join("/");
    walk(asNode(ast.program), (node) => {
      if (node.type !== "CallExpression") return;
      const callee = asNode(node.callee);
      if (!callee || callee.type !== "Identifier" || (callee.name !== "dispatch" && callee.name !== "raise")) return;

      const args = Array.isArray(node.arguments) ? (node.arguments as unknown[]) : [];
      const arg0 = asNode(args[0]);
      const loc = node.loc as { start?: { line?: number } } | undefined;
      const line = loc?.start?.line ?? 0;

      let literalType: string | null = null;
      // A named `raise("TYPE", ...)` (fix list 1.5) carries its type as the first argument.
      if (callee.name === "raise" && arg0 && arg0.type === "StringLiteral" && typeof arg0.value === "string") {
        literalType = arg0.value;
      }
      if (arg0 && arg0.type === "ObjectExpression" && Array.isArray(arg0.properties)) {
        const props = (arg0.properties as unknown[])
          .map((p) => asNode(p))
          .filter((p): p is AstNode => !!p && p.type === "ObjectProperty");
        const typeProp = props.find((p) => {
          const key = asNode(p.key);
          return !!key && key.type === "Identifier" && key.name === "type";
        });
        const valueNode = typeProp ? asNode(typeProp.value) : null;
        if (valueNode && valueNode.type === "StringLiteral" && typeof valueNode.value === "string") {
          literalType = valueNode.value;
        }
      }
      // The argument's own source text, comments removed and whitespace collapsed. This is what
      // the coverage guard below keys on instead of the line number — see its comment for why.
      const start = typeof arg0?.start === "number" ? (arg0.start as number) : -1;
      const end = typeof arg0?.end === "number" ? (arg0.end as number) : -1;
      const expression =
        start >= 0 && end > start ? withoutComments(source.slice(start, end)).replace(/\s+/gu, " ").trim() : "";
      calls.push({ file: relFile, line, literalType, expression });
    });
  }
  return calls;
}

/**
 * Blanks comments out of a source fragment — a space per character, newlines kept — so the
 * whitespace collapse that follows erases them without moving anything else.
 *
 * ⚠️ WHY THIS EXISTS: the coverage guard below keys on a dispatch call's own source text so that
 * the key survives the call moving. A comment INSIDE the call defeats that: rewording the comment
 * changes the key and the guard goes red over prose. The first version of this rekey shipped
 * without the strip and was immediately churned by exactly that.
 *
 * ⚠️ KNOWN NARROWING, pinned as a test rather than described in prose: a `//` that does not begin
 * a line — `movementId: id, // why` — is left in place, because stripping it would need to know
 * whether the `//` is inside a string. Nothing in the scanned tree has that shape today. The
 * characterisation test below going red means somebody closed the hole and should delete it.
 */
function withoutComments(fragment: string): string {
  const blockless = fragment.replace(/\/\*[\s\S]*?\*\//gu, (m) => " ".repeat(m.length));
  return blockless
    .split(/\n/u)
    .map((l) => (l.trimStart().startsWith("//") ? " ".repeat(l.length) : l))
    .join("\n");
}

/**
 * Every `dispatch(...)` call under `src/components/ward-management` whose `type` is NOT a plain
 * string literal, confirmed by reading each one on 2026-09-02 — not assumed, not estimated. A new
 * entry appearing in the scan without a matching key here means an unclassifiable dispatch call
 * has been added and a human must read it before this guard can go green again.
 */
const DISPATCH_CALLS_WITHOUT_A_LITERAL_TYPE: Record<string, string> = {
  // ⚠️ KEYED BY THE CALL'S OWN SOURCE TEXT, NOT BY ITS LINE NUMBER, AS OF 2026-09-04.
  // This entry's line moved twice in one evening — 482 -> 1367 -> 1567 — as the workspace was
  // redesigned, and each move turned this guard red for a reason that was not a defect. A guard
  // whose maintenance is a countdown stops being read: a red that is never a defect is how a real
  // one gets waved through. The dispatch's MEANING did not change through either move, which is
  // exactly why the line number was the wrong thing to pin.
  //
  // ⚠️ ITEM 41 (2026-09-17) deleted morning-tour.tsx (which held 3 indirected tourBeatEvents calls).
  // ⚠️ ITEM 37 (2026-09-17) split both console and drawer urgent-flag toggles into literal CLEAR
  // and FLAG dispatches, eliminating the 2 computed ternaries.
  // As a result, every dispatch(...) call under ward-management now declares a plain literal type.
  //
  // v10 pass 3 (10 Oct 2026): the shared Undo hook forwards events it is handed. Read on that date:
  // every caller builds its step and its undo as object literals with a literal `type` at the call
  // site, so the construction-site scan above still sees and counts each one.
  // R01 (16 Oct 2026): step and Undo now share submit(event, ...), whose one dispatch(event)
  // forwards the caller-built event. Their literal construction sites remain scanned above.
  // #631 (24 Oct 2026): the ED examination save keeps the event it dispatched so a same-command Retry can be
  // reconciled against the committed record. It builds that event as an object literal with a literal
  // `type: "RECORD_EXAMINATION"` in the same function, so the construction-site scan above still sees it.
  "src/components/ward-management/ed/use-ed-examination-save.ts :: recordedEvent":
    "useEdExaminationSave(): dispatches the RECORD_EXAMINATION event it built as a literal just above, so it can retain it for Retry",
  // M2 (24 Oct 2026): the correction controller forwards only the three literal-typed events
  // built by its own handlers below: CHANGE_URGENCY, CHANGE_LEGAL_STATUS and
  // CORRECT_LEGAL_FORM_RECEIPT. Those construction sites remain visible to the scan above.
  // Clinical-safety audit (1 Nov 2026): Home's urgency and legal status changes send their steps
  // in order through sendStepsInOrder(), whose one dispatch(step) forwards FLAG_MOVEMENT_URGENT,
  // CLEAR_MOVEMENT_URGENT_FLAG, CHANGE_URGENCY, CHANGE_LEGAL_STATUS or RECORD_LEGAL_FORM_WRITTEN,
  // each built as a literal in shortlist-panel.tsx's two submit handlers and scanned above.
  "src/components/ward-management/coordinator/send-steps-in-order.ts :: step":
    "sendStepsInOrder(): forwards the urgency and legal status steps built as literals in the panel's two submit handlers",
  "src/components/ward-management/ed/use-ed-record-save.ts :: event":
    "useEdRecordSave(): forwards only CHANGE_URGENCY, CHANGE_LEGAL_STATUS or CORRECT_LEGAL_FORM_RECEIPT literals built in this file's three submit handlers",
  "src/components/ward-management/use-undoable-step.ts :: event":
    "useUndoableStep's submit(): dispatches the caller-built step or Undo with a literal type",
  // Tier B2/E2 (4 Nov 2026): explicit own-command review forwards only an existing reversible
  // command's inverse. activityUndo binds its receipt to the current record's exact sequence,
  // role and time window. Its return type excludes every event declaring overrideReason, so a
  // future override-gated inverse fails compilation rather than silently acquiring this exception.
  "src/components/ward-management/coordinator/activity-own-command.tsx :: offer.event":
    "ActivityOwnCommandBody(): forwards only activityUndo's CommandUndoType inverse, narrowed to events without overrideReason; no placement or override step can enter this site",
  // P053 (27 Oct 2026): the referral inbox's three answer buttons share answer(), whose one
  // dispatch(event) forwards the event its caller built as a literal at the call site: ACCEPT_REFERRAL
  // for Accept and DECLINE_REFERRAL for Waiting list and Decline. Those construction sites remain
  // scanned above.
  "src/components/ward-management/referrals/ward-referral-inbox.tsx :: event":
    "answer(): forwards the ACCEPT_REFERRAL or DECLINE_REFERRAL event each inbox button builds as a literal",
  // r10 (28 Nov 2026): the movement drawer's urgent flag and clear are built once, as literal events, by
  // flagUrgentEvent and clearUrgentEvent, and forwarded by the two small functions below them. Neither
  // FLAG_MOVEMENT_URGENT nor CLEAR_MOVEMENT_URGENT_FLAG declares an overrideReason.
  "src/components/ward-management/movements/movement-drawer.tsx :: flagUrgentEvent(now, movementId, reason)":
    "flagUrgent(): forwards the FLAG_MOVEMENT_URGENT literal built in flagUrgentEvent just above; no override applies",
  "src/components/ward-management/movements/movement-drawer.tsx :: clearUrgentEvent(now, movementId)":
    "clearUrgentFlag(): forwards the CLEAR_MOVEMENT_URGENT_FLAG literal built in clearUrgentEvent just above; no override applies",
  // Fix list 1.5 (15 Oct 2026): the named raise helper adds the desk and the time to the type its
  // caller names. Every `raise("TYPE", ...)` call is scanned above with its literal type.
  "src/components/ward-management/ward-flow-raise.ts :: { ...fields, type, role, now } as WardFlowEvent":
    'wardRaise: dispatches the event its caller named with a literal type in raise("TYPE", ...)',
};

const wardManagementDispatchCalls = findWardManagementDispatchCalls();
const nonLiteralDispatchCalls = wardManagementDispatchCalls.filter((c) => c.literalType === null);

describe("ward override-surface guard", () => {
  // --- Anti-vacuity guards. Without these, a broken parse silently returning [] would make every
  //     assertion below pass trivially, and the guard would prove nothing while looking green. ---

  it("strips comments out of a dispatch key, and does not silently strip a trailing one", () => {
    // Fed synthetic input on purpose. Whether the real tree happens to contain a comment inside a
    // dispatch call today is not something this guard should depend on — it did on 2026-09-04 and
    // may not tomorrow, and a matcher proved only by the tree stops being proved the moment the
    // tree changes.
    const collapse = (s: string) => withoutComments(s).replace(/\s+/gu, " ").trim();

    expect(collapse("{ /* why this role */ type: X, role: 'coordinator' }")).toBe("{ type: X, role: 'coordinator' }");
    expect(collapse(["{", "  // why this role", "  type: X,", "}"].join("\n"))).toBe("{ type: X, }");

    // ⚠️ CHARACTERISATION, NOT A DESIRED PROPERTY. A `//` that does not begin a line survives,
    // because stripping it safely would need to know whether the `//` sits inside a string. This
    // going red means somebody closed the hole — delete this assertion rather than restore it.
    expect(collapse(["{", "  type: X, // why", "}"].join("\n"))).toBe("{ type: X, // why }");
  });

  it("derives a non-empty set of overridable event types from the WardFlowEvent union", () => {
    expect(overridableEventTypes.length).toBeGreaterThan(0);
  });

  it("derives at least 3 overridable event types from the WardFlowEvent union", () => {
    expect(overridableEventTypes.length).toBeGreaterThanOrEqual(3);
  });

  /**
   * A count alone is not enough: a parse that stops early can still return 3-or-more members and
   * pass the guard above with the WRONG three, silently dropping whichever member sits later in
   * the union. `ACCEPT_REFERRAL` is currently the last-declared overridable member (~line 613 of
   * 1051), so it is the one a premature stop would drop first — this is a single named regression
   * pin, not a rebuilt hand-written list of all four, and it must not be widened into one.
   */
  /**
   * ⚠️ TWO ASSERTIONS THAT ANSWER DIFFERENT QUESTIONS, AND THE SECOND EXISTS TO DIAGNOSE THE FIRST.
   *
   * The count guards above are the WEAKEST possible statement — the search is not empty. Proven,
   * not asserted: terminating the `WardFlowEvent` union early leaves three overridable members and
   * the "at least 3" guard passes while the parse has silently stopped following the union.
   *
   * `EXPECTED_OVERRIDABLE_EVENTS` is a snapshot, and it is deliberately NOT the hand-maintained
   * list this file exists to replace. The thing that made those lists dangerous was that they FAIL
   * SILENTLY WHEN THEY SHOULD GROW. A set equality cannot: adding a member reddens it, removing one
   * reddens it, and in BOTH directions the red is the decision point — is this event's gate a
   * judgement someone may override, or a fact they may not? Ward Lead's proposal, taken over my
   * single named pin, which protected against a fifth member and not against the existing four.
   */
  // Audit 24-1 decision 2 (Josh, 25 Oct 2026): a planned booking onto an unauthorised ward needs a reason.
  const EXPECTED_OVERRIDABLE_EVENTS = [
    "REFER_TO_UNITS",
    "ACCEPT_IN_PRINCIPLE",
    "PULL_PATIENT",
    "ACCEPT_REFERRAL",
    "BOOK_PLANNED_ADMISSION",
    "CHANGE_PLANNED_ADMISSION",
    // Audit CS3-12 (Josh, 26 Oct 2026, Part A 3): a bed move to an open bed for a stay that needs a
    // locked bed needs a recorded reason, as at admission.
    "PLACE_IN_BED",
    // D-223 (Josh, 14 Nov 2026, Together-X2-4): a planned arrival recorded on an old bed count names
    // a reason; only the bed-count check may be overridden (PLANNED_ARRIVAL_OVERRIDABLE_GATES).
    "CONVERT_PLANNED_ADMISSION",
    // PJ-02 (D-732, 26 Dec 2026): a transfer pull the ward cannot staff now asks for its reason.
    "HOLD_REFERRAL_BED",
  ];

  it("the derived overridable set equals its snapshot, so any change is a decision somebody takes", () => {
    expect([...overridableEventTypes].sort()).toEqual([...EXPECTED_OVERRIDABLE_EVENTS].sort());
  });

  /**
   * ⚠️ AND THIS ONE SAYS *WHY* THE ASSERTION ABOVE WENT RED, which the equality cannot.
   *
   * A red equality has two very different causes — the parse broke, or somebody changed the code —
   * and sending a reader to the wrong one wastes the hour the guard was meant to save. Counting the
   * declaration form independently discriminates them: parse broke and the counts DISAGREE; code
   * changed and they AGREE while both differ from the snapshot. Ward Verifier's cross-check.
   *
   * ⚠️ COUNT THE DECLARATION FORM, NEVER THE BARE NAME. Measured in this file today: `overrideReason`
   * appears 5 times and `overrideReason?: OverrideReason` 4 — the fifth is a COMMENT explaining why
   * the field is on all three placement events. A cross-check counting the bare name is red for
   * ever, and the repair somebody reaches for at 2am is loosening the guard. A mention is not a
   * declaration, inside the very file whose job is to declare it.
   */
  it("sees every overrideReason the events file declares, so a broken parse is told apart from a real change", () => {
    // Counted by scanning, never by splitting on an escape sequence: writing "backslash-n" through
    // a shell heredoc into this file silently became a REAL newline and broke the whole test file
    // into "no tests" — a doubled backslash is halved in every context, quoted or not. Avoiding the
    // escape entirely is cheaper than getting the quoting right.
    // ⚠️ A LINE THAT *STARTS* WITH THE DECLARATION, NOT A LINE THAT CONTAINS IT. The first version
    // counted occurrences anywhere, and went red the moment a doc comment in that file QUOTED the
    // declaration while explaining this very trap — six matches, four declarations, two prose.
    // "Count the declaration form, never the bare name" was not enough: a comment can contain the
    // declaration form too. A declaration is a line whose own content begins with it; a mention is
    // a line that begins with something else. That distinction is cheap and it is the real one.
    const source = fs.readFileSync(EVENTS_FILE, "utf8");
    const needle = "overrideReason?: OverrideReason";
    const declarations = source
      // Split on a COMPUTED newline. Writing the escape sequence through a shell heredoc turned
      // it into REAL control characters inside the regex literal, which broke this file into
      // "no tests" — the third time tonight. A doubled backslash is halved in every context,
      // quoted or not, so the fix is to stop writing escapes rather than to quote them better.
      .split(String.fromCharCode(10))
      .filter((line) => line.trim().startsWith(needle)).length;

    expect(overridableEventTypes.length).toBe(declarations);
    // Anti-vacuity: 0 === 0 would satisfy the equality above if the file moved or the read failed.
    expect(declarations).toBeGreaterThan(2);
  });

  it("the derived overridable set includes ACCEPT_REFERRAL", () => {
    expect(overridableEventTypes).toContain("ACCEPT_REFERRAL");
  });

  it("finds more than 3 construction sites of an overridable event across src/", () => {
    expect(constructionSites.length).toBeGreaterThan(3);
  });

  it("at least one construction site supplies an overrideReason field", () => {
    // Proves the detector can actually see the field at all (shortlist-panel.tsx's override
    // dialog supplies one today for REFER_TO_UNITS) — if this is ever false, the scan itself is
    // broken, not the code.
    expect(constructionSites.some((s) => s.hasOverrideReason)).toBe(true);
  });

  /**
   * ⚠️ THE ALLOWLIST ROTS SILENTLY, AND THE COMPLIANCE GUARD BELOW CANNOT NOTICE.
   *
   * It filters compliant groups out FIRST and consults the allowlist SECOND, so a file that GAINS
   * an overrideReason never reaches the allowlist at all. Its entry then sits there describing a
   * gap that has been closed, and nothing goes red — an accepted-gap note that has quietly become
   * a false statement about the code.
   *
   * ⚠️ THIS IS NOT HYPOTHETICAL AND IT IS HOURS AWAY: the moment `ward-screen.tsx` builds an
   * overrideReason, its entry is false. Found by Ward Verifier before the change that triggers it.
   *
   * A weak reason is visibly weak; a stale entry reads as current. That is reason 3 all over again
   * — an option offered for a situation that no longer exists — and this file already carries the
   * lesson in the entries themselves.
   *
   * ⚠️ FAIL-CLOSED IN THE ONLY SAFE DIRECTION: it can tell you to DELETE an accepted gap, never to
   * add one. It cannot be used to wave a real violation through.
   *
   * A file is "still in violation" if ANY of its event groups lacks the field — so a surface that
   * fixes one of its two events keeps its entry, correctly, until it fixes both.
   */
  it("no allowlist entry describes a gap that has already been closed", () => {
    const groups = groupConstructionSites(constructionSites);
    const stillInViolation = new Set(groups.filter((g) => !g.hasOverrideReason).map((g) => g.file));
    const stale = Object.keys(ALLOWED_SURFACES_WITHOUT_OVERRIDE_REASON).filter((file) => !stillInViolation.has(file));

    expect(
      stale,
      stale.length === 0
        ? ""
        : "These surfaces are allowlisted as unable to record an override reason, and they now " +
            "build one. The entry is no longer true. DELETE IT — do not update its wording, and do " +
            "not assume the surface is finished on this evidence alone: this guard sees a source " +
            "literal, not a working control. Entries to remove: " +
            stale.join(", "),
    ).toEqual([]);

    // Anti-vacuity, both directions: an empty allowlist or an empty violation set would satisfy
    // the assertion above while proving nothing about either — UNLESS both are known to be exactly
    // this size, pinned rather than floored, so either number moving in EITHER direction is still
    // caught. Item 41 (owner-approved 2026-09-17) made both zero. RB5 (item 16, 2026-09-17) added
    // one legitimate entry to each: community-screen.tsx's community-team acceptance never runs
    // the psychiatric-ward eligibility gate that overrideReason exists for (see that entry's own
    // comment above), so it is a real, still-open, correctly-allowlisted gap — one violation, one
    // matching allowlist entry, not a silently broken scan. The scan itself is proven live by the
    // anti-vacuity guards above this describe block ("finds a non-trivial number of dispatch(...)
    // call sites", "at least one construction site supplies an overrideReason field") and by the
    // compliance guard below actually passing against real, non-empty groups.
    // User-approved ward inbox offers normal acceptance only; coordinator review retains overrides.
    // v10 pass 3: the ward page's Bed board placement (3) and Home's Offer, plain fits only (4).
    // Top 25 item 8: the step down board's plain Refer (6).
    // 23 Oct 2026: Home's Offer went with the unreachable phone ward sheet (5).
    // WS-03 (26 Oct 2026) added the one-step Pull the bed (6); WT-08 took it off again (5).
    // Review P4-1 (PR #1659): the pull form's pull again after an Undo (6).
    // D-273 (21 Nov 2026): Weekly's scripted example journeys, which no one presses (7).
    // Audit four item 13 (r10, 28 Nov 2026): the planned-arrival alert's Check in (8).
    // PJ-02 (26 Dec 2026): the two engine steps that hold a referral's numbered bed (10).
    expect(Object.keys(ALLOWED_SURFACES_WITHOUT_OVERRIDE_REASON).length).toBe(10);
    expect(stillInViolation.size).toBe(10);
  });

  // --- The compliance guard: every site the scan CAN see meets the rule. ---

  it("every surface constructing an overridable event builds an overrideReason on at least one of its own sites for that event, or is allowlisted", () => {
    const groups = groupConstructionSites(constructionSites);
    const violations = groups
      .filter((g) => !g.hasOverrideReason)
      .filter((g) => !(g.file in ALLOWED_SURFACES_WITHOUT_OVERRIDE_REASON))
      .map(
        (g) =>
          `${g.file} dispatches ${g.eventType} at line(s) ${g.lines.join(", ")} and never builds an overrideReason field for it`,
      );
    expect(violations, violations.join("\n")).toEqual([]);
  });

  // --- The coverage guard: the scan CAN see (almost) everything, and every place it cannot is
  //     named. Without this, a computed `type:` on a dispatch call is invisible to every guard
  //     above by construction, and none of them would ever report it missing. ---

  it("finds a non-trivial number of dispatch(...) call sites under ward-management", () => {
    // Anti-vacuity: today's true count is 56. A near-zero result means the walker or the
    // `dispatch(` pre-filter is broken, not that ward-management stopped dispatching events.
    expect(wardManagementDispatchCalls.length).toBeGreaterThan(10);
  });

  it("exactly 0 dispatch(...) calls under ward-management have a non-literal type", () => {
    // 5, not 0, until:
    // 1) item 41 (owner-approved 2026-09-17) deleted morning-tour.tsx outright: three
    //    of the five non-literal calls (`pending.event`, `events[0]`, `event`) lived only in that file.
    // 2) item 37 (owner-approved 2026-09-17) split both console and drawer computed urgent-flag
    //    ternaries into explicit literal CLEAR and FLAG dispatches.
    // Re-derived by running this file, not by arithmetic.
    // 0 -> 2, v10 pass 3 (10 Oct 2026): the two forwarding calls in use-undoable-step.ts, each
    // named with its reason in DISPATCH_CALLS_WITHOUT_A_LITERAL_TYPE.
    // 2 -> 3, fix list 1.5 (15 Oct 2026): the named raise helper in ward-flow-raise.ts.
    // 3 -> 2, R01 (16 Oct 2026): Undo's dispatch(undoEvent) and run's dispatch(event) now
    // converge on submit(...), which retains the one direct dispatch(event) forwarding site.
    // 2 -> 3, #631 (24 Oct 2026): the ED examination save forwards the literal-typed event it built and retains.
    // 3 -> 4, M2 (24 Oct 2026): the correction controller forwards its three literal-typed events.
    // 4 -> 5, P053 (27 Oct 2026): the referral inbox's answer() forwards its three literal-typed events.
    // 5 -> 6, clinical-safety audit (1 Nov 2026): Home's sendStepsInOrder() forwards its literal-typed steps.
    // 6 -> 7, Tier B2/E2 (4 Nov 2026): Activity forwards its exact own-command inverse, with the
    // named exception above; the bounded inverse set is separately checked below.
    // 7 -> 9, r10 (28 Nov 2026): the movement drawer builds its urgent flag and clear events in two
    // named helpers and forwards them; both build literal types, and neither event can carry an override.
    expect(nonLiteralDispatchCalls.length).toBe(9);
  });

  it("Activity's supported Undo types contain no override-gated event", () => {
    const inverseTypes = [...UNDO_STEP_TYPES, "UNDO_REFERRAL_DECISION", "UNDO_PLACE_IN_BED"];
    expect(inverseTypes.length).toBeGreaterThan(2);
    expect(inverseTypes.filter((type) => overridableEventTypes.includes(type))).toEqual([]);
  });

  /**
   * ⚠️ THE COVERAGE GUARD ABOVE ONLY LOOKS INSIDE `src/components/ward-management`. A surface that
   * dispatched an overridable event from anywhere else would be invisible to it — not allowlisted,
   * not flagged, simply never looked at. That was the honest weak point of this file when it
   * landed, and it was true by luck rather than by enforcement.
   *
   * Measured when this was written: 62 `dispatch(` sites exist outside that directory and NONE of
   * them names an overridable event, against 125 mentions inside it. So the scope was correct —
   * and nothing was stopping it from silently ceasing to be.
   *
   * This asserts the scope is still honest. If an overridable event ever appears outside
   * ward-management, this goes red and somebody must either widen the scan or say why the new
   * surface is exempt. It fails toward "go and look", which is the only safe direction for a guard
   * whose whole job is knowing what it has not seen.
   */
  /**
   * ⚠️ THIS IS WHAT LETS ANYONE SAY "THE ALLOWLIST ENTRY CAME OFF, SO THAT SURFACE IS DONE."
   *
   * The compliance guard judges a SURFACE, passing if ANY site in a file carries the field for that
   * event. That is deliberate and correct: `shortlist-panel.tsx` has two `REFER_TO_UNITS` sites, a
   * plain refer that legitimately needs no reason and an override submit that supplies one, and a
   * per-site rule would flag the one surface already doing this properly.
   *
   * But "any" is weaker than "all" WHEREVER A FILE HAS SEVERAL SITES FOR ONE EVENT. Today no
   * override-gated surface does except `shortlist-panel.tsx`, so for every other file the two
   * statements are identical and removing its entry really does prove it finished. ⚠️ THAT IS A
   * FACT ABOUT TODAY'S CODE, NOT A PROPERTY OF THE GUARD — add a second Pull button to
   * `ward-screen.tsx` and one of them carrying a reason would let the entry come off while the
   * other could not record one, with everything green.
   *
   * So the counts are pinned. A new site for an already-overridable event on an already-known
   * surface turns this red, and the red is the question: does the claim "this surface is done"
   * still hold now there are two ways in?
   *
   * ⚠️ Two chats independently reported ten `PULL_PATIENT` sites in `ward-screen.tsx` and moved to
   * weaken the fold gate over it. There is ONE. The other nine are a doc comment, a label map, four
   * prose comments, a comparison and a testid — the bare NAME, counted as though it were the thing.
   * This pin counts construction sites from the AST, so it cannot make that mistake.
   */
  it("pins how many construction sites each surface has, so 'any site' and 'all sites' cannot quietly diverge", () => {
    const counts = Object.fromEntries(
      groupConstructionSites(constructionSites)
        .map((group) => [`${group.file}::${group.eventType}`, group.lines.length])
        .sort(([a], [b]) => String(a).localeCompare(String(b))),
    );

    // The two morning-tour.tsx lines this fixture once pinned (ACCEPT_IN_PRINCIPLE, REFER_TO_UNITS,
    // one construction site each) left with the file itself, deleted outright by item 41
    // (owner-approved 2026-09-17). Re-derived by running this file, not by arithmetic.
    expect(counts).toEqual({
      // PJ-02 (26 Dec 2026): the transfer pull with its reason, and the two engine steps above.
      "src/components/ward-management/ward-flow-pull-bed-number.ts::HOLD_REFERRAL_BED": 1,
      "src/components/ward-management/ward-transfer-journey.ts::HOLD_REFERRAL_BED": 1,
      "src/components/ward-management/ward/ward-screen.tsx::HOLD_REFERRAL_BED": 1,
      // Audit four item 13 (r10, 28 Nov 2026): the planned-arrival alert's Check in (allowlisted above).
      "src/components/ward-management/alerts/alert-planned-arrival.tsx::CONVERT_PLANNED_ADMISSION": 1,
      // Audit 24-1 decision 2: the booking form's Book and Save.
      "src/components/ward-management/capacity/planned-admissions-panel.tsx::BOOK_PLANNED_ADMISSION": 1,
      "src/components/ward-management/capacity/planned-admissions-panel.tsx::CHANGE_PLANNED_ADMISSION": 1,
      // D-223: Check in, with its reason when the bed count is old.
      "src/components/ward-management/capacity/planned-admissions-panel.tsx::CONVERT_PLANNED_ADMISSION": 1,
      // Top 25 item 8: the step down board's plain Refer (allowlisted above).
      "src/components/ward-management/capacity/step-down-board.tsx::REFER_TO_UNITS": 1,
      // RB5 (item 16, 2026-09-17): this team's own acceptance of its own referral -- see this
      // file's entry in ALLOWED_SURFACES_WITHOUT_OVERRIDE_REASON above for why it needs no reason.
      "src/components/ward-management/community/community-screen.tsx::ACCEPT_REFERRAL": 1,
      "src/components/ward-management/referrals/ward-referral-inbox.tsx::ACCEPT_REFERRAL": 1,
      // PR #675 (24 Oct 2026): HOLD_REFERRAL_BED rechecks an accepted referral's suitability with a
      // synthetic ACCEPT_REFERRAL that carries the override already recorded at acceptance
      // (`arm.acceptOverrideReason`); it is a check, not a new acceptance surface.
      "src/components/ward-management/ward-flow-referral-answer-events.ts::ACCEPT_REFERRAL": 1,
      // 2 -> 3, T12 (item 9, 2026-09-17): the non-binary placement form dispatches the same
      // REFER_TO_UNITS with genderPlacementReason and genderPlacementChecked. Verified by reading
      // shortlist-panel.tsx: an added site (the gender-placement submit), not a lost overrideReason
      // on the existing override site, which still carries one.
      // Audit S-8: Accept for this ward (allowlisted above).
      "src/components/ward-management/coordinator/shortlist-panel.tsx::ACCEPT_IN_PRINCIPLE": 1,
      "src/components/ward-management/coordinator/shortlist-panel.tsx::REFER_TO_UNITS": 3,
      // Patient transit deck (PR #69): ordinary first attempt plus override re-dispatch for each
      // overridable placement event, matching ward-screen / shortlist shape.
      "src/components/ward-management/patients/patient-transit-operations.tsx::ACCEPT_IN_PRINCIPLE": 2,
      "src/components/ward-management/patients/patient-transit-operations.tsx::PULL_PATIENT": 2,
      "src/components/ward-management/patients/patient-transit-operations.tsx::REFER_TO_UNITS": 2,
      // Review P4-1 (PR #1659): the pull form's pull again after an Undo (allowlisted above).
      "src/components/ward-management/referrals/pull-accepted-referral.tsx::PULL_PATIENT": 1,
      // RB5 (item 16): raised from 1 to 2 the same day -- handleAccept (psychiatric_ward, carries
      // overrideReason) is joined by handleCommunityAccept (community_team, needs none, the
      // coordinator-facing equivalent of community-screen.tsx's own handleConfirmAccept above).
      // The file already builds an overrideReason on the first site, so it needs no allowlist entry.
      "src/components/ward-management/referrals/referral-match.tsx::ACCEPT_REFERRAL": 3,
      // D-273: Weekly's scripted example journeys, one site each (allowlisted above).
      "src/components/ward-management/reports/weekly-replayed-journeys.ts::ACCEPT_IN_PRINCIPLE": 1,
      "src/components/ward-management/reports/weekly-replayed-journeys.ts::PULL_PATIENT": 1,
      "src/components/ward-management/reports/weekly-replayed-journeys.ts::REFER_TO_UNITS": 1,
      "src/components/ward-management/ward/ward-answer-view.tsx::ACCEPT_IN_PRINCIPLE": 2,
      "src/components/ward-management/ward/ward-answer-view.tsx::PULL_PATIENT": 1,
      // ⚠️ TWO EACH SINCE THE OVERRIDE CONTROL LANDED, and the divergence this pin exists to
      // surface is now REAL on this surface — deliberately. The first dispatch is the ordinary
      // press and carries no reason, because at that moment nobody has been refused anything. The
      // second is the override re-dispatch and carries one. Exactly the shape shortlist-panel.tsx
      // already had, which is why the (file, eventType) grouping is right: demanding a reason on
      // the first press would be demanding a justification before there is anything to justify.
      // 2 -> 3, v10 pass 3 (10 Oct 2026): the Bed board places a coordinator-sent person in a
      // numbered bed (ordinary acceptance with `bedNumber`, no reason before any refusal).
      "src/components/ward-management/ward/ward-screen.tsx::ACCEPT_IN_PRINCIPLE": 3,
      // v10 pass 3: the Bed board's place in a bed (ordinary acceptance with a bed number).
      "src/components/ward-management/ward/ward-screen.tsx::ACCEPT_REFERRAL": 1,
      // Audit CS3-12: the Bed board's move, one site; the reason form re-sends it with a reason.
      "src/components/ward-management/ward/ward-screen.tsx::PLACE_IN_BED": 1,
      "src/components/ward-management/ward/ward-screen.tsx::PULL_PATIENT": 2,
    });
  });

  it("no overridable event is constructed outside the directory this guard actually scans", () => {
    const outside: string[] = [];
    for (const file of listSourceFiles(SRC_DIR)) {
      if (file.startsWith(WARD_MANAGEMENT_DIR)) continue;
      const source = fs.readFileSync(file, "utf8");
      for (const eventType of overridableEventTypes) {
        if (source.includes(eventType)) {
          outside.push(`${path.relative(REPO_ROOT, file)} names ${eventType}`);
        }
      }
    }
    // ⚠️ THIS MATCHES THE NAME, NOT A CONSTRUCTION, AND THAT IS DELIBERATE — SO THE MESSAGE HAS TO
    // SAY SO. Matching `type: "X"` would be tidier and would go GREEN on a computed-type dispatch
    // outside this scan, which is the one thing this assertion exists to prevent. So it is
    // fail-safe and therefore noisy: a doc comment elsewhere mentioning an event name reddens it.
    // A guard people switch off is worse than none, so the failure must not read as an accusation —
    // it must say what to go and read, and name both possible causes, the way the model-claims
    // register does. That is the difference between a gate and a colleague.
    expect(
      outside,
      outside.length === 0
        ? ""
        : "An overridable event name appears outside src/components/ward-management, which this " +
            "guard does not scan. READ EACH ONE BEFORE CHANGING ANYTHING — two very different things " +
            "look identical here. If it is a real dispatch, the surface is unprotected and the scan " +
            "must widen. If it is only a mention (a doc comment, a string in prose), record it here " +
            'with a reason. Do NOT narrow this match to `type: "X"` to make it pass: that would go ' +
            "green on a computed-type dispatch, which is precisely what it exists to catch.",
    ).toEqual([]);

    // Anti-vacuity: an empty or failed file walk would satisfy the assertion above while proving
    // nothing. The same walk must be seeing a substantial tree.
    expect(listSourceFiles(SRC_DIR).length).toBeGreaterThan(100);
  });

  it("every dispatch(...) call with a non-literal type is named in DISPATCH_CALLS_WITHOUT_A_LITERAL_TYPE", () => {
    const keyOf = (c: { file: string; expression: string }) => `${c.file} :: ${c.expression}`;
    const found = Array.from(new Set(nonLiteralDispatchCalls.map(keyOf))).sort();
    const named = Object.keys(DISPATCH_CALLS_WITHOUT_A_LITERAL_TYPE).sort();

    // ⚠️ A LINE NUMBER IS UNIQUE BY CONSTRUCTION; A SOURCE EXPRESSION IS NOT. Keying by the call's
    // own text buys stability across every edit that moves it — this entry's line moved twice in
    // one evening — but it gives up the uniqueness the line number provided for free. Two identical
    // dispatch calls in one file would collapse to a single key, SHRINKING `found` and satisfying
    // the comparison below while one of them went unreviewed. Narrowing is the silent direction, so
    // it is asserted rather than assumed.
    expect(
      found.length,
      `two dispatch calls in one file share a source expression, so one of them is unreviewed: ${nonLiteralDispatchCalls
        .map(keyOf)
        .sort()
        .join(" | ")}`,
    ).toBe(nonLiteralDispatchCalls.length);

    expect(found).toEqual(named);
  });
});
