import { COMMUNITY_TEAM_PAGES } from "./community/community-derivations";
import { COMMUNITY_TEAMS } from "./ward-teams";
import { referralIntakeError, type ReferralIntakeDetails } from "./referrals/referral-submission";
import { LEGAL_STATUS_NOT_YET_RECORDED } from "./referrals/referral-send-warnings";
import { isDischargeCriterion } from "./ward-discharge-criteria";
import { SELECTABLE_LEGAL_FORMS } from "./ward-legal-forms";
import { isOwnCode, isOwnFieldName } from "./ward-flow-own-words";
import { isSyntheticReferralTimelineBase } from "./ward-referral-seed-time";
import type { WardFlowEvent } from "./ward-flow-events";
import type { WardFlowState } from "./ward-flow-reducer";
import { isValidStoredWardFlowState, typedCriterionNotKept } from "./ward-flow-storage-validation";
import {
  normaliseTypedText,
  TYPED_TEXT_NOT_KEPT,
  type TypedTextLedger,
  typedTextOf,
} from "./ward-flow-typed-text-ledger";

/**
 * THE DEVICE COPY OF A SESSION THAT HOLDS TYPED TEXT (Josh, 21 Oct 2026, fix plan item 2, option A).
 *
 * D-18 still holds: typed text never reaches browser storage. What changed is what happens once a
 * session holds some. Until now the whole save stopped and was cleared, so a refresh lost every
 * other change too. Now the provider keeps saving a copy built here, in which every typed value is
 * replaced by `TYPED_TEXT_NOT_KEPT`, so a refresh keeps the rest of the board.
 *
 * Two independent passes do the replacing, and a final check decides whether the copy is written:
 *
 * 1. **Typed fields.** `HUMAN_ONLY_TEXT_FIELDS` (and, for a world loaded from a scenario file,
 *    `MIXED_TEXT_FIELDS`) name every record field a typed-text event writes. A value there that is not
 *    the fixture's own text is replaced. This pass needs no knowledge of the session, so it also
 *    covers a loaded world, whose typed text came from another session.
 * 2. **Typed values.** The ledger holds every typed value this session dispatched, in memory only
 *    (`ward-flow-typed-text-ledger.ts`). Any string anywhere in the world that equals one, or
 *    contains one of at least `MIN_CONTAINED_LENGTH` characters, is replaced: an audit summary or a
 *    nested record that quotes typed text is caught even if no field list names it.
 * 3. **Default deny.** The copy is refused if any object key still carries a typed value, or if the
 *    copy would not pass the same restore fence a refresh applies (`isValidStoredWardFlowState`).
 *    The caller then writes nothing more for that day and keeps its last safe save, marked as not
 *    the latest. Since A9-07 no typed-text event in `tests/ward-flow-typed-text-scrub.test.ts` reaches
 *    this (its `STOPS_SAVING` list is empty); it stays as the fail-safe.
 *
 * The fixture's own prose is kept where the fixture put it: it ships in the bundle, so it is not a
 * disclosure, and blanking it made every restored history read as missing (Opus finding F3,
 * 2026-09-17). In a typed field (pass 1), "where the fixture put it" means the same field of the
 * same record (by `id`): typed initials "JM" on a new booking say something about that booking even
 * though "JM" is seeded elsewhere (Codex review, 21 Oct 2026). Pass 2 leaves any fixture string alone,
 * because the default-deny ledger also holds values picked from a list (see `effectiveLedger`).
 *
 * **Adding a typed field.** A new typed-text event needs its reviewed keys in `NOT_TYPED_KEYS`
 * (`ward-flow-typed-text-ledger.ts`, whose test keeps it equal to the typed-text list), a fixture in
 * `tests/helpers/ward-typed-text-fixtures.ts`, and its stored path below. A new typed field on an
 * existing record needs the fixture marker and the path. `tests/ward-flow-typed-text-scrub.test.ts`
 * fails until no marker survives.
 */

/** A typed value shorter than this is replaced only where a whole string equals it. */
export const MIN_CONTAINED_LENGTH = 4;

/**
 * Typed fields, as path suffixes: `[]` stands for any array position, and a leading `^` anchors the
 * path at the root of the world. A suffix also matches the copies the engine keeps of a record, so
 * `secondSignOff.name` covers the movement's override, its audit event and its undo record alike.
 * Pinned by `tests/ward-flow-typed-text-scrub.test.ts`, which dispatches every typed-text event with
 * marker text and proves these fields remove every marker.
 *
 * `HUMAN_ONLY_TEXT_FIELDS` hold nothing but typed text, so they are always replaced.
 */
export const HUMAN_ONLY_TEXT_FIELDS: readonly string[] = [
  "^patients[].umrn",
  "^patients[].givenName",
  "^patients[].familyName",
  "^patients[].dateOfBirth",
  // R2-14-6: the identity details a correction replaced.
  "^patients[].identityCorrections[].umrn",
  "^patients[].identityCorrections[].givenName",
  "^patients[].identityCorrections[].familyName",
  "^patients[].identityCorrections[].dateOfBirth",
  "^patients[].suburb",
  "^patients[].preferredName",
  "^patients[].address",
  "^patients[].generalPractitioner",
  "^patients[].catchmentCommunityTeam",
  "^patients[].interpreterLanguage",
  // Note 3 (8 Nov 2026): the clerk's administrative details are typed or chosen as recorded.
  "^patients[].mobilePhone",
  "^patients[].otherPhone",
  "^patients[].email",
  "^patients[].postcode",
  "^patients[].nextOfKinName",
  "^patients[].nextOfKinRelationship",
  "^patients[].nextOfKinPhone",
  "^patients[].supportPersonRole",
  "^patients[].supportPersonName",
  "^patients[].supportPersonPhone",
  "^patients[].medicareNumber",
  "^patients[].medicareReference",
  "^patients[].medicareExpiry",
  "^patients[].dvaFileNumber",
  "^patients[].healthFund",
  "^patients[].concessionCard",
  "^patients[].gpPhone",
  "^patients[].countryOfBirth",
  "^patients[].interpreterRequired",
  "^patients[].maritalStatus",
  "^patients[].advanceHealthDirective",
  "^patients[].enduringGuardian",
  "^referrals[].history",
  "sendingTeamName",
  "intake.catchment.teamName",
  "intake.reasonForReferral",
  "intake.legalStatus",
  "intake.medicalClearance.expectedAt",
  "intake.medicalClearance.contactName",
  "intake.medicalClearance.contactPhone",
  "intake.charts[].name",
  "intake.charts[].base64",
  "intake.referrer.name",
  "intake.referrer.email",
  "intake.referrer.phone",
  "intake.referrer.role",
  "intake.referrer.location",
  "intake.arrival.transport",
  "intake.arrival.reference",
  "intake.arrival.estimatedAt",
  "intake.needs.expectedArrival",
  "corrections[].note",
  "reassessmentNote",
  "reassessmentHistory[].note",
  "escalation.contact",
  "escalations[].contact",
  "cadNumber",
  // FLOW-15 (D-441 item 4): the CAD number a correction replaced.
  "previousCadNumber",
  "trackingNumber",
  "uploadedForms[].formName",
  "uploadedForms[].fileName",
  "secondSignOff.name",
  // H-31 (5 Dec 2026): who sighted an uploaded transport order, as typed.
  "uploadedForms[].sighted.name",
  "initials",
  "who",
  "^supportNotifications[].reason",
  "dischargeCriteria.items[].criterion",
  // D-104 care plans and tribunal hearing (9 Nov 2026). The stored shape takes any text in these, so
  // the placeholder passes the restore fence.
  "^patients[].carePlans[].agreedBy",
  "^patients[].carePlans[].agreedOn",
  "^patients[].carePlans[].reviewOn",
  "^patients[].carePlans[].contactName",
  "^patients[].carePlans[].contactPhone",
  "^patients[].carePlans[].helpsExtra",
  "^patients[].tribunalHearing.date",
  "^patients[].tribunalHearing.time",
  // Item 22 (30 Nov 2026 rulings): the sender's one line on why a Critical broadcast is Critical.
  "^broadcastAlerts[].criticalReason",
];

/**
 * Fields the engine also writes its own words into. In a live session the ledger finds the typed
 * values in them, so the engine's words stay. A world loaded from a file has no ledger, so these are
 * replaced as well, and a loaded world's own engine wording here reads as not kept after a refresh.
 */
export const MIXED_TEXT_FIELDS: readonly string[] = [
  "^movements[].blocker",
  // FE-24: the same note, kept on the pull that cleared it.
  "^movements[].stageChanges[].clearedHoldUp",
  "^movements[].closure.reason",
  "^broadcastAlerts[].title",
  "^broadcastAlerts[].message",
  "^broadcastAlerts[].targetScopeLabel",
  "^broadcastAlerts[].dispatchedByName",
];

type PathRule = { anchored: boolean; segments: readonly string[] };

function parseRule(rule: string): PathRule {
  const anchored = rule.startsWith("^");
  const segments = (anchored ? rule.slice(1) : rule)
    .split(".")
    .flatMap((part) => (part.endsWith("[]") ? [part.slice(0, -2), "[]"] : [part]));
  return { anchored, segments };
}

const HUMAN_ONLY_RULES = HUMAN_ONLY_TEXT_FIELDS.map(parseRule);
const MIXED_RULES = MIXED_TEXT_FIELDS.map(parseRule);

function matchesRule(path: readonly string[], rule: PathRule): boolean {
  const { segments } = rule;
  if (rule.anchored ? path.length !== segments.length : path.length < segments.length) return false;
  const offset = path.length - segments.length;
  return segments.every((segment, index) => path[offset + index] === segment);
}

/**
 * Every scenario's seeded world, supplied by the caller (the provider passes its own seeds), so this
 * module imports neither the reducer nor the scenarios. With an offset, the same worlds seeded onto a
 * clock moved by that many minutes, through the caller's one safe door (`seedWardFlowStateAt`): this
 * module never shifts an instant itself.
 */
export type FixtureWorlds = (offsetMinutes?: number) => readonly WardFlowState[];

interface FixtureText {
  /** Every seeded string with where it sits: what pass 1 keeps. */
  places: ReadonlySet<string>;
  /** Every seeded string, wherever it sits: what pass 2 leaves alone (see `effectiveLedger`). */
  strings: ReadonlySet<string>;
  /** Every object key the seeded worlds use: code, never typed, so never a key leak. */
  keys: ReadonlySet<string>;
}

let fixtureText: { from: FixtureWorlds; text: FixtureText; worlds: readonly WardFlowState[] } | undefined;

/** An array entry's place: its record `id` where it has one, so an insertion cannot shift it. */
function entryPlace(entry: unknown, index: number): string {
  const id = entry && typeof entry === "object" ? (entry as { id?: unknown }).id : undefined;
  return typeof id === "string" ? `#${id}` : `[${index}]`;
}

/** A string and where it sits, normalised, as one set member. */
function placed(place: readonly string[], value: string): string {
  return `${place.join("\u0001")}\u0000${normaliseTypedText(value)}`;
}

/** Every string in every seeded world. Built once per source, on first use. */
function fixtureEntries(worlds: FixtureWorlds): FixtureText {
  if (fixtureText?.from === worlds) return fixtureText.text;
  const places = new Set<string>();
  const strings = new Set<string>();
  const keys = new Set<string>();
  const visit = (value: unknown, place: string[]): void => {
    if (typeof value === "string") {
      places.add(placed(place, value));
      strings.add(normaliseTypedText(value));
    } else if (Array.isArray(value))
      value.forEach((entry, index) => visit(entry, [...place, entryPlace(entry, index)]));
    else if (value && typeof value === "object")
      for (const [key, entry] of Object.entries(value)) {
        keys.add(key);
        visit(entry, [...place, key]);
      }
  };
  const seeded = worlds();
  for (const world of seeded) visit(world, []);
  const text = { places, strings, keys };
  fixtureText = { from: worlds, text, worlds: seeded };
  return text;
}

type ReanchoredFixtureTarget = { value: string; base: string };
let reanchoredText:
  | {
      from: FixtureWorlds;
      scenario: string;
      offset: number;
      targets: ReadonlyMap<string, ReanchoredFixtureTarget>;
    }
  | undefined;

/** Exact shifted fixture targets, admitted only with each target's own bundled provenance. */
function reanchoredFixtureTargets(
  state: WardFlowState,
  worlds: FixtureWorlds,
): ReadonlyMap<string, ReanchoredFixtureTarget> {
  fixtureEntries(worlds);
  const world = fixtureText?.worlds.find((candidate) => candidate.scenario === state.scenario);
  if (!world) return NO_TARGETS;
  let offset: number | undefined;
  for (const referral of state.referrals) {
    const seeded = world.referrals.find((candidate) => candidate.id === referral.id);
    if (seeded && Number.isFinite(referral.raisedAt) && Number.isFinite(seeded.raisedAt)) {
      offset = referral.raisedAt - seeded.raisedAt;
      break;
    }
  }
  if (offset === undefined || offset === 0) return NO_TARGETS;
  if (reanchoredText?.from === worlds && reanchoredText.scenario === state.scenario && reanchoredText.offset === offset)
    return reanchoredText.targets;
  const moved = worlds(offset).find((candidate) => candidate.scenario === state.scenario);
  if (!moved) return NO_TARGETS;
  const targets = new Map<string, ReanchoredFixtureTarget>();
  for (const referral of moved.referrals) {
    for (const [group, field] of [
      ["medicalClearance", "expectedAt"],
      ["arrival", "estimatedAt"],
    ] as const) {
      const target = referral.intake?.[group] as
        { expectedAt?: string; estimatedAt?: string; syntheticTimelineBase?: string } | undefined;
      const value = target?.[field];
      if (
        typeof value !== "string" ||
        !Number.isFinite(Date.parse(value)) ||
        !isSyntheticReferralTimelineBase(target?.syntheticTimelineBase)
      )
        continue;
      targets.set(["referrals", "#" + referral.id, "intake", group, field].join("\u0001"), {
        value,
        base: target.syntheticTimelineBase,
      });
    }
  }
  reanchoredText = { from: worlds, scenario: state.scenario, offset, targets };
  return targets;
}

const NO_TARGETS: ReadonlyMap<string, ReanchoredFixtureTarget> = new Map();

/**
 * F-66 (RC 5.4, 13 Nov 2026): a new referral's legal status is picked from the drawer's list
 * (Voluntary, a form, or "Not yet recorded"), never typed, so it is kept. Replacing it made a
 * Voluntary referral read as not voluntary after a reload, because only the exact word "Voluntary"
 * clears the involuntary-capable bed rule (`involuntaryBedNeededForLegalStatus`). Anything else in
 * the field (a carried or tampered value) is still replaced.
 */
const PICKED_REFERRAL_LEGAL_STATUSES: ReadonlySet<string> = new Set([
  "Voluntary",
  LEGAL_STATUS_NOT_YET_RECORDED,
  ...SELECTABLE_LEGAL_FORMS.map((form) => `Form ${form.code}`),
]);
function isPickedReferralLegalStatus(value: string): boolean {
  return PICKED_REFERRAL_LEGAL_STATUSES.has(value);
}

/**
 * NEW-28: a community desk's own team name is pre-filled from the app's team list and is how its Sent
 * list finds the referral after a reload. An exact listed name is kept, like a picked legal status;
 * anything else typed in that box is still replaced.
 */
const LISTED_TEAM_NAMES: ReadonlySet<string> = new Set([
  ...COMMUNITY_TEAM_PAGES.map((team) => team.name),
  ...Object.values(COMMUNITY_TEAMS),
]);
function isListedSendingTeam(field: string | undefined, value: string): boolean {
  return field === "sendingTeamName" && LISTED_TEAM_NAMES.has(value);
}

/**
 * Pass 1 alone: every typed field that is not fixture text becomes the placeholder. `loadedWorld`
 * adds the mixed fields, for a world whose typed values this session never saw.
 */
export function scrubTypedTextFields(state: WardFlowState, worlds: FixtureWorlds, loadedWorld = false): WardFlowState {
  const rules = loadedWorld ? [...HUMAN_ONLY_RULES, ...MIXED_RULES] : HUMAN_ONLY_RULES;
  const fixture = fixtureEntries(worlds).places;
  const reanchored = reanchoredFixtureTargets(state, worlds);
  // Fixture text where the fixture put it ships in the bundle, and a fixed-list discharge criterion
  // is chosen, not typed.
  const keptAsIs = (
    value: string,
    path: readonly string[],
    place: readonly string[],
    parent?: Record<string, unknown>,
  ): boolean => {
    const target = reanchored.get(place.join("\u0001"));
    return (
      value.trim() === "" ||
      fixture.has(placed(place, value)) ||
      (target?.value === value && target.base === parent?.syntheticTimelineBase) ||
      (path.at(-1) === "criterion" && isDischargeCriterion(value)) ||
      (path.at(-1) === "legalStatus" && isPickedReferralLegalStatus(value)) ||
      isListedSendingTeam(path.at(-1), value)
    );
  };
  // `path` matches the field rules (`[]` for any array position); `place` finds the fixture's own text.
  const visit = (value: unknown, path: string[], place: string[], parent?: Record<string, unknown>): unknown => {
    if (typeof value === "string")
      return keptAsIs(value, path, place, parent) || !rules.some((rule) => matchesRule(path, rule))
        ? value
        : TYPED_TEXT_NOT_KEPT;
    if (Array.isArray(value))
      return value.map((entry, index) => visit(entry, [...path, "[]"], [...place, entryPlace(entry, index)]));
    if (value && typeof value === "object") {
      // Undo copies retain the live record path for scrub rules and its identity for fixture text.
      const rebased = genericUndoPaths(path, value, state);
      const referralCopies = referralUndoPlaces(path, value);
      const transformed = Object.fromEntries(
        Object.entries(value).map(([key, entry]) => [
          key,
          visit(
            entry,
            referralCopies?.[key] ? ["referrals", "[]"] : (rebased?.[key] ?? [...path, key]),
            referralCopies?.[key] ??
              (rebased?.[key]
                ? rebased[key].map((part) => (part === "[]" ? entryPlace(entry, 0) : part))
                : [...place, key]),
            value as Record<string, unknown>,
          ),
        ]),
      );
      return path.length === 2 && path[0] === "referrals" && path[1] === "[]"
        ? keepHoldableIntake(transformed)
        : transformed;
    }
    return value;
  };
  return keepHoldableIntakes(visit(state, [], []) as WardFlowState);
}

/** Generic Undo snapshots follow the same rules and exact fixture identities as live rows. */
const UNDO_CHANGE = { anchored: true, segments: ["undoRecords", "[]", "changes", "[]"] };

function genericUndoPaths(
  path: readonly string[],
  value: object,
  state: WardFlowState,
): Readonly<Record<string, string[]>> | undefined {
  const change = value as { slice?: unknown; mode?: unknown };
  if (
    typeof change.slice !== "string" ||
    change.slice === "undoRecords" ||
    !Object.hasOwn(state, change.slice) ||
    !matchesRule(path, UNDO_CHANGE)
  )
    return undefined;
  const root = [change.slice];
  if (change.mode === "whole") return { before: root, after: root };
  if (change.mode === "append") return { rows: root };
  if (change.mode === "id") return { before: [...root, "[]"], after: [...root, "[]"] };
  return undefined;
}

/** Decision snapshots keep the same referral identity, so only its own exact fixture text stays. */
function referralUndoPlaces(path: readonly string[], value: object): Readonly<Record<string, string[]>> | undefined {
  if (path.length !== 2 || path[0] !== "undoRecords" || path[1] !== "[]") return undefined;
  const undo = value as { kind?: unknown; before?: { id?: unknown }; after?: { id?: unknown } };
  if (undo.kind !== "referral-decision" || typeof undo.before?.id !== "string" || typeof undo.after?.id !== "string")
    return undefined;
  return {
    before: ["referrals", `#${undo.before.id}`],
    after: ["referrals", `#${undo.after.id}`],
  };
}

/** Optional intake times and file contents: a placeholder cannot stand in for these, so they go. */
const OPTIONAL_PATTERNED_INTAKE = [
  ["medicalClearance", "expectedAt"],
  ["arrival", "estimatedAt"],
  ["needs", "expectedArrival"],
] as const;

/**
 * A referral intake whose typed values cannot all become the placeholder (a referrer's email and phone
 * are pattern checked, as is a clearance time) is left out of the device copy whole, so the referral
 * itself is kept. Its fixed-list facts go with it until the restore fence accepts the placeholder.
 */
function keepHoldableIntakes(state: WardFlowState): WardFlowState {
  const referrals = state.referrals.map(keepHoldableIntake);
  const undoRecords = state.undoRecords?.map((undo) =>
    undo.kind === "referral-decision"
      ? { ...undo, before: keepHoldableIntake(undo.before), after: keepHoldableIntake(undo.after) }
      : undo,
  );
  return { ...state, referrals, ...(undoRecords === undefined ? {} : { undoRecords }) };
}

function keepHoldableIntake<T extends { intake?: ReferralIntakeDetails }>(referral: T): T {
  const intake = (referral as { intake?: Record<string, unknown> }).intake;
  if (!intake || referralIntakeError(intake as unknown as ReferralIntakeDetails) === null) return referral;
  const trimmed: Record<string, unknown> = { ...intake };
  for (const [group, field] of OPTIONAL_PATTERNED_INTAKE) {
    const inner = trimmed[group] as Record<string, unknown> | undefined;
    if (inner?.[field] !== TYPED_TEXT_NOT_KEPT) continue;
    const { [field]: _dropped, ...rest } = inner;
    void _dropped;
    trimmed[group] = rest;
  }
  if (Array.isArray(trimmed.charts))
    trimmed.charts = trimmed.charts.map((chart: Record<string, unknown>) => {
      if (chart.base64 !== TYPED_TEXT_NOT_KEPT) return chart;
      const { base64: _content, ...rest } = chart;
      void _content;
      return rest;
    });
  if (referralIntakeError(trimmed as unknown as ReferralIntakeDetails) === null)
    return { ...referral, intake: trimmed } as T;
  const { intake: _intake, ...rest } = referral as T & { intake?: unknown };
  void _intake;
  return rest as T;
}

/**
 * Whether a string carries a typed value: it equals one, or contains one of at least
 * `MIN_CONTAINED_LENGTH` characters (both normalised). Exact matches are a set lookup, and each
 * string's answer is remembered for as long as the ledger is unchanged, so a save that repeats most
 * of the world's strings checks only the new ones (fresh audit P-1, 26 Oct 2026).
 */
type LedgerMatcher = (value: string) => boolean;

/** A matcher's memory is dropped past this many strings, so it cannot grow without bound. */
const MATCH_MEMO_LIMIT = 50_000;

function ledgerMatcher(typed: ReadonlySet<string>): LedgerMatcher {
  const contained = [...typed].filter((value) => value.length >= MIN_CONTAINED_LENGTH);
  const memo = new Map<string, boolean>();
  return (value) => {
    const known = memo.get(value);
    if (known !== undefined) return known;
    const normalised = normaliseTypedText(value);
    const matched = typed.has(normalised) || contained.some((entry) => normalised.includes(entry));
    if (memo.size >= MATCH_MEMO_LIMIT) memo.clear();
    memo.set(value, matched);
    return matched;
  };
}

/**
 * One typed value as pass 2 holds it, or `undefined` when it is blank, fixture text or a legal status
 * picked from the referral list (F-66: list words ship in the bundle, so they disclose nothing).
 */
function effectiveTyped(value: string, fixture: ReadonlySet<string>): string | undefined {
  const normalised = normaliseTypedText(value);
  return normalised === "" || fixture.has(normalised) || isPickedReferralLegalStatus(value) ? undefined : normalised;
}

/**
 * The ledger without blank values or fixture text, normalised: what pass 2 replaces. The ledger is
 * default deny, so it also holds values picked from a list (a unit id, a region, "Female"). Those
 * are fixture strings, and replacing them everywhere would break every record that names them and
 * stop every save. A typed field holding such a value on a new record is still replaced by pass 1,
 * which keeps fixture text only where the fixture put it.
 */
function effectiveLedger(ledger: TypedTextLedger, worlds: FixtureWorlds): Set<string> {
  const fixture = fixtureEntries(worlds).strings;
  const typed = new Set<string>();
  for (const value of ledger) {
    const kept = effectiveTyped(value, fixture);
    if (kept !== undefined) typed.add(kept);
  }
  return typed;
}

/**
 * The world as it may be written to this device, or `null` when it cannot be written safely. On
 * `null` the caller writes nothing more for this day and keeps the last safe save, only marking it as
 * not the latest (`keepLastSafeDemoSave`, SD-01 and SD-07); it never clears what is stored (F-114).
 */
export function redactTypedTextForDevice(
  state: WardFlowState,
  ledger: TypedTextLedger,
  worlds: FixtureWorlds,
  loadedWorld = false,
): WardFlowState | null {
  return redactWithMatcher(state, ledgerMatcher(effectiveLedger(ledger, worlds)), worlds, loadedWorld);
}

function redactWithMatcher(
  state: WardFlowState,
  matchesLedger: LedgerMatcher,
  worlds: FixtureWorlds,
  loadedWorld: boolean,
): WardFlowState | null {
  let keyLeak = false;
  // A9-07 (13 Nov 2026): a string that is exactly fixture text ships in the bundle, so it discloses
  // nothing typed and stays. Without this a typed value that is a common phrase ("Community team",
  // the referrer's prefilled role) replaced fixed-list fixture values that contain it, the copy
  // failed the restore fence and every later save on the device stopped. Likewise a key the seeded
  // worlds use is code ("syntheticTimelineBase" holds a typed "Synthetic"), not a typed key.
  const { strings: fixture, keys: fixtureKeys } = fixtureEntries(worlds);
  // REG-37: nor are the field names and codes a record gains only once somebody acts (`isOwnCode`).
  const replaceValues = (value: unknown, field?: string): unknown => {
    if (typeof value === "string")
      return matchesLedger(value) &&
        !fixture.has(normaliseTypedText(value)) &&
        !isOwnCode(field, value) &&
        !isListedSendingTeam(field, value)
        ? TYPED_TEXT_NOT_KEPT
        : value;
    if (Array.isArray(value)) return value.map((entry) => replaceValues(entry, field));
    if (value && typeof value === "object")
      return Object.fromEntries(
        Object.entries(value).map(([key, entry]) => {
          if (matchesLedger(key) && !fixtureKeys.has(key) && !isOwnFieldName(key)) keyLeak = true;
          return [key, replaceValues(entry, key)];
        }),
      );
    return value;
  };
  // Checked in its stored form (JSON drops `undefined`, and a `File` becomes `{}`), exactly as the
  // restore fence will read it after a refresh.
  const stored: unknown = JSON.parse(
    JSON.stringify({ ...scrubTypedTextFields(state, worlds, loadedWorld), rejections: [] }),
  );
  const redacted = numberCriterionStandIns(replaceValues(stored) as WardFlowState);
  if (keyLeak || !isValidStoredWardFlowState(redacted)) return null;
  return redacted;
}

/**
 * A list can hold up to three typed criteria, and each must stay distinct to be ticked, so the
 * second and third placeholders are numbered (`typedCriterionNotKept`).
 */
function numberCriterionStandIns(state: WardFlowState): WardFlowState {
  const admissions = state.admissions.map((admission) => {
    const criteria = admission.dischargeCriteria;
    if (!criteria) return admission;
    let typed = 0;
    const items = criteria.items.map((item) =>
      "patientSpecific" in item && item.criterion.startsWith(TYPED_TEXT_NOT_KEPT)
        ? { ...item, criterion: typedCriterionNotKept(++typed) }
        : item,
    );
    return typed === 0 ? admission : { ...admission, dischargeCriteria: { ...criteria, items } };
  });
  return { ...state, admissions };
}

/**
 * The session's ledger, read one event at a time (fresh audit P-1, 26 Oct 2026). The provider only
 * ever appends to its list of typed events, or starts a new one on a reseed, so a list that starts
 * with the events already read needs only its new events read. Any other list is read from the
 * start. `unreadable` holds once one event cannot be read, and stays for every longer list.
 */
interface ReadLedger {
  events: readonly WardFlowEvent[];
  worlds: FixtureWorlds;
  typed: Set<string>;
  unreadable: boolean;
  matcher?: LedgerMatcher;
}

let readLedger: ReadLedger | undefined;

let typedTextEventsRead = 0;

/** How many events the ledger has read since this module loaded. For the cost test only. */
export function typedTextEventsReadSoFar(): number {
  return typedTextEventsRead;
}

function extendsReadLedger(read: ReadLedger | undefined, events: readonly WardFlowEvent[], worlds: FixtureWorlds) {
  if (!read || read.worlds !== worlds || read.events.length > events.length) return false;
  if (read.events === events) return true;
  // Reference checks only: no event is read again.
  for (let index = 0; index < read.events.length; index += 1) if (read.events[index] !== events[index]) return false;
  return true;
}

function ledgerFor(events: readonly WardFlowEvent[], worlds: FixtureWorlds): ReadLedger {
  const read: ReadLedger = extendsReadLedger(readLedger, events, worlds)
    ? readLedger!
    : { events: [], worlds, typed: new Set(), unreadable: false };
  if (read.events.length < events.length) {
    const fixture = fixtureEntries(worlds).strings;
    for (let index = read.events.length; index < events.length && !read.unreadable; index += 1) {
      typedTextEventsRead += 1;
      const values = typedTextOf(events[index]);
      if (values === null) {
        read.unreadable = true;
        break;
      }
      for (const value of values) {
        const kept = effectiveTyped(value, fixture);
        if (kept !== undefined && !read.typed.has(kept)) {
          read.typed.add(kept);
          read.matcher = undefined;
        }
      }
    }
    read.events = events;
  }
  readLedger = read;
  return read;
}

/**
 * The device copy for a session that dispatched `events` carrying typed text (memory only, held by the
 * provider). `null` when one of them cannot be read, so nothing typed is ever guessed at. The same
 * copy as `redactTypedTextForDevice` with every event's `typedTextOf` values as the ledger.
 */
export function deviceCopyFromEvents(
  state: WardFlowState,
  events: readonly WardFlowEvent[],
  worlds: FixtureWorlds,
  loadedWorld = false,
): WardFlowState | null {
  const read = ledgerFor(events, worlds);
  if (read.unreadable) return null;
  read.matcher ??= ledgerMatcher(read.typed);
  return redactWithMatcher(state, read.matcher, worlds, loadedWorld);
}
