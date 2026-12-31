// Registers every reducer slice before the engine runs a command (see ward-flow-reducer-slice-registry.ts).
import { accessPlaceLabel } from "@/components/ward-management/shell/ward-access-labels";
import "../../src/components/ward-management/ward-flow-reducer-slices";
export { planWardDetails } from "./ward-details";
export { dropDanglingArchived } from "../../src/components/ward-management/ward-archive-links";
import { commandMetadata } from "../../src/components/ward-management/ward-command-metadata";
import { projectWardPartialView } from "../../src/components/ward-management/ward-partial-view-projector";
import { projectExecutiveReportingFoundation } from "../../src/components/ward-management/statistics/executive-statistics-projector";
import { teamReferralsToAnswer } from "../../src/components/ward-management/community/team-referral-count";
import { activeActNowItems } from "../../src/components/ward-management/ward-act-now-items";
import { acceptedReferralsAwaitingPull } from "../../src/components/ward-management/referrals/accepted-awaiting-pull";
import {
  communityAlerts,
  jobAlerts,
  pullNowSentAlerts,
  type RoleAlertKind,
} from "../../src/components/ward-management/ward-role-alerts";
import { wardAccessPlaces, wardPlaceLookup } from "../../src/components/ward-management/ward-access-places";
import {
  PUSH_ROLES,
  ACCESS_MAX_TERM_MINUTES as ACCESS_MAX_TERM_RULE_MINUTES,
  ACCESS_TOO_LONG as ACCESS_TOO_LONG_RULE,
  COVER_NEEDS_ROLE as COVER_NEEDS_ROLE_RULE,
  ACCESS_UNUSED_MINUTES as ACCESS_UNUSED_RULE_MINUTES,
  STEP_UP_MINUTES as STEP_UP_RULE_MINUTES,
  coverAccess as coverAccessRule,
  coverRefusal as coverRefusalRule,
  managesAccess as managesAccessRule,
  requestRefusal as requestRefusalRule,
  revokeRefusal as revokeRefusalRule,
  scopeNamesPlace,
  scopeWithinScope,
  withCover as withCoverRule,
  type AccessPlaces,
} from "../../src/components/ward-management/ward-access-admin";
import { commandScopeRefusal, scopeWardFlowState } from "../../src/components/ward-management/ward-access-state";
import { hasFullPatientAccess, officerJobInService } from "../../src/components/ward-management/ward-access-scope";
import { HEALTH_SERVICES, type HealthService } from "../../src/components/ward-management/ward-model";
import { uploadedFileTypeOf } from "../../src/components/ward-management/ward-uploaded-file";
import { CLINICAL_VALUES } from "../../src/components/ward-management/ward-clinical-values";
import { reconcileLateNotices } from "../../src/components/ward-management/ward-late-notices";
import { arrivalTiming } from "../../src/components/ward-management/ward-arrival-timing";
import { demoDayZero } from "../../src/components/ward-management/ward-clock";
import { INSTANT_FIELDS, shiftInstants } from "../../src/components/ward-management/ward-reanchor";
import {
  BREAK_GLASS_REASONS,
  COVER_REASONS,
  STATEWIDE_COORDINATOR,
  WARD_ACCESS_ROLES,
  accessIsValid,
  accessIsWholeNetwork,
  canBreakGlass,
  isTvAccess,
  type WardAccess,
  type WardAccessScope,
} from "../../src/components/ward-management/ward-role-access";
import { edStillHoldsPerson } from "../../src/components/ward-management/ward-referrals";
import { deskFor } from "../../src/components/ward-management/ward-desk";
import { NOT_YOUR_ROLE, UNKNOWN_CHANGE, permit } from "../../src/components/ward-management/ward-permit";
import { EVENT_ROLE, type WardFlowEvent } from "../../src/components/ward-management/ward-flow-events";
import { validSharedCommand } from "./command-schemas";
import { scenarioNetwork } from "../../src/components/ward-management/ward-scenarios";
import { NOW_ANCHOR, STANDARD_WARD_SITES } from "../../src/components/ward-management/ward-sites";
import {
  seedWardFlowStateAt,
  wardFlowReducer,
  type WardFlowState,
} from "../../src/components/ward-management/ward-flow-reducer";
import { isValidSharedWardFlowState } from "../../src/components/ward-management/ward-shared-state-validation";
import { checkSyntheticPayload } from "../../src/lib/synthetic-data-guard";
import { SITE_FEATURE_SWITCH_ROLE } from "../../src/components/ward-management/ward-site-feature-switches";
import { boundAudit, PERSISTED_AUDIT_EVENTS } from "../../src/components/ward-management/ward-audit";
import {
  governanceSeedEnabled,
  syntheticGovernanceAuditEvents,
} from "../../src/components/ward-management/ward-governance-seed";
import { refusedLine } from "../../src/components/ward-management/ward-refused-lines";
import { stampDesk, stampedRole } from "../../src/components/ward-management/ward-desk-stamp";
import { withoutDeskStamp } from "../../src/components/ward-management/ward-desk-stamp-shape";
import { cleanReferralFields } from "../../src/components/ward-management/referrals/referral-text-clean";
import { wardActedOn } from "../../src/components/ward-management/ward-action-ward";
import { offlineEntryTime } from "../../src/components/ward-management/ward-offline-entry";

export { checkSyntheticPayload, governanceSeedEnabled, hasFullPatientAccess, syntheticGovernanceAuditEvents };

export { isOnBehalfReason } from "../../src/components/ward-management/ward-on-behalf-reason";

export type SharedWorld = { version: 1; state: WardFlowState; dayZero: string; startedAt: string };

/**
 * R2-15-04: a refused save for the coordinator's Governance list, stored with the audit row the
 * refusal already writes. It names the patient by record id and gives the app's own words; it is
 * never logged.
 */
export function refusedSave(
  world: SharedWorld,
  supplied: Record<string, unknown>,
  reason: string,
  outcome: string,
  access: WardAccess | null,
  at: Date,
) {
  if (!Object.hasOwn(EVENT_ROLE, supplied.type as string)) return null;
  const sent = { ...supplied, now: worldNow(world, at) } as WardFlowEvent;
  return refusedLine(
    world.state,
    access ? stampDesk(sent, deskFor(access)) : sent,
    reason,
    outcome === "stale" ? "stale" : "denied",
  );
}

/** The full world stays on the server; executive desks receive only its reporting contract. */
export function executiveReport(world: SharedWorld, access: WardAccess, at: Date) {
  return projectExecutiveReportingFoundation(world.state, access, {
    now: worldNow(world, at),
    dayZero: world.dayZero,
    startedAt: world.startedAt,
    places: getWardPlaceLookup(world.state.units),
  });
}
function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      const entry = value[i];
      value[i] = entry === undefined ? null : stripUndefined(entry);
    }
    return value;
  }
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    for (const key of Object.keys(record)) {
      const entry = record[key];
      if (entry === undefined) {
        delete record[key];
      } else if (entry && typeof entry === "object") {
        stripUndefined(entry);
      }
    }
  }
  return value;
}

/** Deep-clones via structuredClone and drops explicit `undefined` fields the shared-state validator rejects. */
const serialise = <T>(value: T): T => stripUndefined(structuredClone(value));

const placeLookupCache = new WeakMap<readonly WardFlowState["units"][number][], ReturnType<typeof wardPlaceLookup>>();

function getWardPlaceLookup(units: WardFlowState["units"]): ReturnType<typeof wardPlaceLookup> {
  let cached = placeLookupCache.get(units);
  if (!cached) {
    cached = wardPlaceLookup(units);
    placeLookupCache.set(units, cached);
  }
  return cached;
}
/** A known type, an explicit allowed role and well-formed fields: see command-schemas.ts. */
export function validCommand(value: unknown): value is Record<string, unknown> & { type: WardFlowEvent["type"] } {
  return validSharedCommand(value) && checkSyntheticPayload(value).safe;
}

/**
 * Audit E-06: why the synthetic-data guard refuses a well-formed command, naming only the kind of
 * identifier it looks like, never the text itself; null when the guard has nothing to say.
 */
export function privacyRefusal(value: unknown): string | null {
  if (!validSharedCommand(value)) return null;
  const check = checkSyntheticPayload(value);
  return check.safe ? null : `${check.reason}. Ward Flow takes synthetic details only.`;
}

/** True for the demonstration controls (advance clock, reset or set scenario): role "demo" only. */
export function demoOnlyCommand(value: unknown): boolean {
  const type = (value as { type?: unknown } | null)?.type;
  if (typeof type !== "string" || !Object.hasOwn(EVENT_ROLE, type)) return false;
  const roles: readonly string[] = EVENT_ROLE[type as WardFlowEvent["type"]];
  return roles.length === 1 && roles[0] === "demo";
}

/**
 * The newest audit entries kept in the saved workspace: the same bound the reducer keeps
 * (`boundAudit`, `ward-audit.ts`, D-222). The database audit table is the full record.
 */
export { PERSISTED_AUDIT_EVENTS, boundAudit };
export { commandRecordReferences } from "../../src/components/ward-management/ward-access-state";

/**
 * Closed records older than this leave the live workspace for the archive table (Josh, 25 Oct
 * 2026). The live workspace has an 8 MB limit and every desk reads it whole; History still shows
 * archived records, which the browser reads from the archive and puts back beside the live ones.
 */
export const ARCHIVE_AFTER_MINUTES = 30 * 24 * 60;
/** The lists that are archived. Every other list stays whole in the live workspace. */
export const ARCHIVED_COLLECTIONS = ["movements", "referrals", "broadcastAlerts", "admissions", "bedReleases"] as const;
export type ArchivedCollection = (typeof ARCHIVED_COLLECTIONS)[number];
export type ArchivedRecord = { collection: ArchivedCollection; id: string; closedAt: number; body: unknown };

/**
 * Every text value anywhere in `value`, and every object key (a record can be named by a key, as
 * `carerCallbacks` names admissions), so a record named by any live record can be found.
 */
function textsIn(value: unknown, into: Set<string>): Set<string> {
  if (typeof value === "string") into.add(value);
  else if (Array.isArray(value)) for (const entry of value) textsIn(entry, into);
  else if (value && typeof value === "object")
    for (const [key, entry] of Object.entries(value)) {
      into.add(key);
      textsIn(entry, into);
    }
  return into;
}

/**
 * Splits off the closed records whose closing is older than `ARCHIVE_AFTER_MINUTES`: movements
 * that arrived or did not proceed, the referrals only those movements carry, alerts stood down
 * or expired, and (D-338) admissions that departed (closed at `leftAt`). Admissions are left alone
 * and their finished bed releases, until the database has migration 20 (`withAdmissions` false), as its archive table refuses them. A record any live record still names by id (an open movement, an admission, an undo
 * step, a recent audit entry) stays live, so the workspace never points at something it lacks;
 * it is archived on a later save once nothing names it. The result is checked as a whole: if the
 * smaller workspace would not pass the shared-state check, nothing is archived.
 */
export function archiveClosed(
  world: SharedWorld,
  at: Date,
  afterMinutes: number = ARCHIVE_AFTER_MINUTES,
  withAdmissions = true,
): { world: SharedWorld; archived: ArchivedRecord[] } {
  if (!validWorld(world)) return { world, archived: [] };
  const { state, archived } = archiveClosedState(world.state, worldNow(world, at), afterMinutes, withAdmissions);
  return { world: archived.length ? { ...world, state } : world, archived };
}

/**
 * `archiveClosed` on the state alone, at the workspace's own minute `now`. `afterMinutes` is the
 * age a closed record must reach; the server passes a shorter window once the live workspace is
 * near its size limit (audit PS-02). It is never shorter than a day.
 */
export function archiveClosedState(
  state: WardFlowState,
  now: number,
  afterMinutes: number = ARCHIVE_AFTER_MINUTES,
  withAdmissions = true,
): { state: WardFlowState; archived: ArchivedRecord[] } {
  const none = { state, archived: [] };
  const window = Number.isFinite(afterMinutes) ? Math.max(24 * 60, afterMinutes) : ARCHIVE_AFTER_MINUTES;
  const cutoff = now - window;
  const movements = new Map<string, number>();
  for (const movement of state.movements)
    if (movement.closure && movement.closure.at < cutoff) movements.set(movement.id, movement.closure.at);
  const alerts = new Map<string, number>();
  for (const alert of state.broadcastAlerts) {
    const closedAt =
      alert.status === "stood_down" ? alert.stoodDownAt : alert.status === "expired" ? alert.expiresAt : undefined;
    if (typeof closedAt === "number" && closedAt < cutoff) alerts.set(alert.id, closedAt);
  }
  const admissions = new Map<string, number>();
  if (withAdmissions)
    for (const admission of state.admissions)
      if (admission.state === "departed" && typeof admission.leftAt === "number" && admission.leftAt < cutoff)
        admissions.set(admission.id, admission.leftAt);
  if (!movements.size && !alerts.size && !admissions.size) return none;
  // A finished ("discharged") bed release goes with the departed stay it names. Releases are never
  // removed otherwise, and each names its admission, so they would keep it on the live board.
  const releases = new Map<string, number>();
  for (const release of state.bedReleases)
    if (release.state === "discharged" && admissions.has(release.admissionId))
      releases.set(release.id, admissions.get(release.admissionId)!);
  // A referral goes with its movements, only when every movement that carries it is going.
  const referrals = new Map<string, number>();
  for (const movement of state.movements) {
    if (!movement.referralId) continue;
    const closedAt = movements.get(movement.id);
    if (closedAt === undefined) referrals.set(movement.referralId, Number.NaN);
    else if (!Number.isNaN(referrals.get(movement.referralId) ?? 0))
      referrals.set(movement.referralId, Math.max(closedAt, referrals.get(movement.referralId) ?? closedAt));
  }
  for (const [id, closedAt] of referrals) if (Number.isNaN(closedAt)) referrals.delete(id);
  const going: Record<ArchivedCollection, Map<string, number>> = {
    movements,
    referrals,
    broadcastAlerts: alerts,
    admissions,
    bedReleases: releases,
  };
  // Keep anything a staying record names; keeping one can make another stay, so repeat until settled.
  for (;;) {
    const named = new Set<string>();
    for (const [key, value] of Object.entries(state)) {
      if (!(ARCHIVED_COLLECTIONS as readonly string[]).includes(key)) {
        textsIn(value, named);
        continue;
      }
      const leaving = going[key as ArchivedCollection];
      for (const record of value as { id: string }[]) if (!leaving.has(record.id)) textsIn(record, named);
    }
    let kept = false;
    for (const leaving of Object.values(going))
      for (const id of [...leaving.keys()])
        if (named.has(id)) {
          leaving.delete(id);
          kept = true;
        }
    // A stay that stays keeps its finished releases: a release is never left without its stay.
    for (const release of state.bedReleases)
      if (releases.has(release.id) && !admissions.has(release.admissionId)) {
        releases.delete(release.id);
        kept = true;
      }
    // A referral that stays keeps every movement that carries it: a referral is never left without one.
    for (const movement of state.movements)
      if (movement.referralId && movements.has(movement.id) && !referrals.has(movement.referralId)) {
        movements.delete(movement.id);
        kept = true;
      }
    if (!kept) break;
  }
  const archived: ArchivedRecord[] = [];
  const next = { ...state };
  for (const collection of ARCHIVED_COLLECTIONS) {
    const leaving = going[collection];
    if (!leaving.size) continue;
    const list = state[collection] as { id: string }[];
    for (const record of list)
      if (leaving.has(record.id))
        archived.push({ collection, id: record.id, closedAt: leaving.get(record.id)!, body: record });
    (next as Record<string, unknown>)[collection] = list.filter((record) => !leaving.has(record.id));
  }
  if (!archived.length || !isValidSharedWardFlowState(next)) return none;
  return { state: next, archived };
}

/**
 * The archived records this desk may see: the same scoping rule as its live workspace, applied to
 * the live workspace with the archived records put back, keeping only the archived ones.
 */
export function scopeArchive(
  world: SharedWorld,
  archived: readonly ArchivedRecord[],
  access: WardAccess,
  at: Date,
  grants: readonly StoredGrant[] = [],
): ArchivedRecord[] {
  if (accessIsWholeNetwork(access) || !archived.length) return [...archived];
  const merged = { ...world.state };
  for (const collection of ARCHIVED_COLLECTIONS)
    (merged as Record<string, unknown>)[collection] = [
      ...archived.filter((record) => record.collection === collection).map((record) => record.body),
      ...(world.state[collection] as unknown[]),
    ];
  const scoped = scopeWorld({ ...world, state: merged as WardFlowState }, access, at, grants).state;
  // The desk's own copy of each record, as the rule shaped it (a decline reason it may not read is
  // replaced there), never the stored body.
  return archived.flatMap((record) => {
    const own = (scoped[record.collection] as { id: string }[]).find((kept) => kept.id === record.id);
    return own ? [{ ...record, body: own }] : [];
  });
}

// Audit E-01: Undo snapshots copy whole rows, a referral's contacts included, and stay private to
// the desk (`ward-command-metadata.ts`). The rows they restore are audited under their own keys.
const SKIP_FACT_KEYS = new Set(["auditEvents", "auditReviews", "rejections", "undoRecords"]);

/**
 * Audit F-01: a referral's chart files are never stored on the shared board. Older clients may
 * still send the file content; it is dropped here, before the command is fingerprinted or applied,
 * and the type and size are kept. H-0049: a file's own name is not kept either, because a real file
 * name can carry a patient's name. An older client's chart name becomes its file type, and an older
 * client's `UPLOAD_PATIENT_FORM` file name is read for its type and dropped.
 */
export function storableCommand(supplied: unknown): unknown {
  const fields = supplied as {
    type?: unknown;
    intake?: { charts?: unknown };
    fileName?: unknown;
    fileType?: unknown;
  } | null;
  if (fields?.type === "UPLOAD_PATIENT_FORM" && Object.hasOwn(fields, "fileName")) {
    const { fileName, ...kept } = fields;
    return kept.fileType === undefined ? { ...kept, fileType: uploadedFileTypeOf(fileName) } : kept;
  }
  if (fields?.type !== "RECEIVE_REFERRAL") return supplied;
  // P148: invisible characters and outer spaces are cleaned quietly from new referral text only.
  const cleaned = cleanReferralFields(fields);
  if (!Array.isArray(cleaned.intake?.charts)) return cleaned;
  return {
    ...cleaned,
    intake: {
      ...cleaned.intake,
      charts: cleaned.intake.charts.map((chart: unknown) => {
        if (!chart || typeof chart !== "object") return chart;
        const kept = { ...(chart as Record<string, unknown>) };
        delete kept.base64;
        if (typeof kept.name === "string") kept.name = uploadedFileTypeOf(kept.name, kept.mimeType);
        return kept;
      }),
    },
  };
}

/**
 * Audit F-01: the audit table can never be changed or purged, so a referral row copied into a
 * change record leaves out the referrer's and clearance contact's details and any file content.
 * The workspace record itself keeps them, where the workflow needs them and they can be removed.
 */
const WITHHELD = "withheld from the audit";
function auditableFact(key: string, row: unknown): unknown {
  if (key !== "referrals" || !row || typeof row !== "object") return row;
  const intake = (row as { intake?: Record<string, unknown> }).intake;
  if (!intake || typeof intake !== "object") return row;
  const clearance = intake.medicalClearance as Record<string, unknown> | undefined;
  return {
    ...row,
    intake: {
      ...intake,
      ...(intake.referrer === undefined ? {} : { referrer: WITHHELD }),
      ...(clearance && typeof clearance === "object"
        ? {
            medicalClearance: Object.fromEntries(
              Object.entries(clearance).map(([field, value]) =>
                field === "contactName" || field === "contactPhone" ? [field, WITHHELD] : [field, value],
              ),
            ),
          }
        : {}),
      ...(Array.isArray(intake.charts)
        ? {
            charts: intake.charts.map((chart: unknown) =>
              chart && typeof chart === "object" && Object.hasOwn(chart, "base64")
                ? { ...chart, base64: WITHHELD }
                : chart,
            ),
          }
        : {}),
    },
  };
}

function changedFacts(before: WardFlowState, after: WardFlowState, rawAfter?: WardFlowState) {
  const changes: Record<string, unknown> = {};
  for (const [key, nextValue] of Object.entries(after) as [keyof WardFlowState, WardFlowState[keyof WardFlowState]][]) {
    if (SKIP_FACT_KEYS.has(key as string)) continue;
    const previousValue = before[key];
    if (previousValue === nextValue || (rawAfter && previousValue === rawAfter[key])) continue;
    if (Array.isArray(previousValue) && Array.isArray(nextValue)) {
      const previousSerialized = previousValue.map((row) => JSON.stringify(row));
      const nextSerialized = nextValue.map((row) => JSON.stringify(row));
      if (
        previousSerialized.length === nextSerialized.length &&
        previousSerialized.every((val, index) => val === nextSerialized[index])
      ) {
        continue;
      }
      const previousRows = new Set(previousSerialized);
      const nextRows = new Set(nextSerialized);
      changes[key as string] = {
        before: previousValue
          .filter((_, index) => !nextRows.has(previousSerialized[index]!))
          .map((row) => auditableFact(key as string, row)),
        after: nextValue
          .filter((_, index) => !previousRows.has(nextSerialized[index]!))
          .map((row) => auditableFact(key as string, row)),
      };
    } else if (JSON.stringify(previousValue) !== JSON.stringify(nextValue)) {
      changes[key as string] = { before: previousValue, after: nextValue };
    }
  }
  return changes;
}

export function seedWorld(at: Date): SharedWorld {
  const dayZero = demoDayZero(at);
  return {
    version: 1,
    // D-150: the seed is re-anchored onto the real Perth time, as the public demo's provider does
    // (`ward-reanchor.ts`), so a new world's clock and its seeded times agree from the start. Its
    // sample days fall on the world's own day, not the day the server started (CC-5).
    state: serialise(seedWardFlowStateAt(minutesSince(dayZero, at) - NOW_ANCHOR, "standard", { dayZero })),
    // New worlds share the local demo's Perth calendar. A stored world keeps its own day zero; one
    // made before this (a UTC midnight) reads 8 hours behind until `proposals/019-perth-day-zero.sql`
    // rebases it (held for Josh's approval; Desks-R5-1).
    dayZero: dayZero.toISOString(),
    startedAt: at.toISOString(),
  };
}

/** Whole minutes from `from` to `at`, never negative. */
function minutesSince(from: Date | string, at: Date): number {
  return Math.max(
    0,
    Math.floor((at.getTime() - (typeof from === "string" ? Date.parse(from) : from.getTime())) / 60_000),
  );
}

/**
 * The shared world's clock. D-150 (Josh, 11 Nov 2026): the signed-in site shows real Perth time, so
 * an instant is the real minutes since the world's day zero (a Perth midnight). Before this the clock
 * started at the scripted 10:42 (`NOW_ANCHOR`) whenever the world was made and ran fast or slow by
 * that gap all day. The scripted clock stays on the public demo only. `clockOffsetMinutes` is still
 * added, though the advance-clock control is hidden in shared mode.
 */
export function worldNow(
  world: Pick<SharedWorld, "dayZero"> & { state: Pick<WardFlowState, "clockOffsetMinutes"> },
  at: Date,
): number {
  return minutesSince(world.dayZero, at) + world.state.clockOffsetMinutes;
}

/**
 * Minutes from the Perth midnight on or before `dayZero` to `dayZero` (0 to 1439), or `null` when it
 * is not a date. Every board, referral, letter and legal clock reads an instant's clock face as its
 * minutes past day zero (`minuteOfDay`), so a day zero this far past a Perth midnight puts all of them
 * this far behind Perth time, while History, which prints the real moment, is right. 0 for every
 * world `seedWorld` makes; 480 for a stored world whose day zero is a UTC midnight (Desks-R5-1 and
 * Together-X1a-2, master stress test, 14 Nov 2026).
 */
export function dayZeroDriftMinutes(dayZero: string): number | null {
  const at = Date.parse(dayZero);
  if (!Number.isFinite(at)) return null;
  return (at - demoDayZero(new Date(at)).getTime()) / 60_000;
}

/**
 * The same world counted from another day zero. Every real moment stays where it was: day zero moves
 * back by N minutes and every instant moves forward by N (`shiftInstants`, the guard-tested list the
 * public demo's re-anchor uses, including its seeded intake target times, which are also read from
 * day zero), so durations, due times, ordering and History's printed times are unchanged and only
 * the clock face changes. Rebasing onto the old day zero undoes it exactly. Pure.
 *
 * This is the reference for `proposals/019-perth-day-zero.sql`, the held one-off data fix for a
 * stored world; `day-zero-rebase.test.mjs` checks the SQL against it on the real seed.
 */
export function rebaseWorldDayZero(world: SharedWorld, dayZero: Date): { world: SharedWorld; shiftMinutes: number } {
  const from = Date.parse(world.dayZero);
  const gap = from - dayZero.getTime();
  if (!Number.isFinite(gap) || gap % 60_000 !== 0) throw new Error("day-zero-not-whole-minutes");
  const shiftMinutes = gap / 60_000;
  return {
    world: { ...world, dayZero: dayZero.toISOString(), state: shiftInstants(world.state, shiftMinutes) },
    shiftMinutes,
  };
}

/** `rebaseWorldDayZero` onto the Perth midnight on or before the world's own day zero (D-150). */
export function rebaseOntoPerthMidnight(world: SharedWorld): { world: SharedWorld; shiftMinutes: number } {
  return rebaseWorldDayZero(world, demoDayZero(new Date(world.dayZero)));
}

/** An archived record's body moved by the same shift, read exactly as it sat in the live world. */
export function rebaseArchivedBody(collection: string, body: unknown, shiftMinutes: number): unknown {
  return (shiftInstants({ [collection]: [body] }, shiftMinutes) as Record<string, unknown[]>)[collection]![0];
}

/** The instant field names; the SQL rebase must list exactly these (`day-zero-rebase.test.mjs`). */
export { INSTANT_FIELDS };

/** The app's one time zone setting (`src/lib/ward-time-zone.ts`); `config.mjs` keeps a checked copy. */
export { WARD_TIME_ZONE } from "../../src/lib/ward-time-zone";

export function validWorld(value: unknown): value is SharedWorld {
  if (!value || typeof value !== "object") return false;
  const world = value as SharedWorld;
  return (
    world.version === 1 &&
    typeof world.dayZero === "string" &&
    typeof world.startedAt === "string" &&
    Number.isFinite(Date.parse(world.dayZero)) &&
    Number.isFinite(Date.parse(world.startedAt)) &&
    isValidSharedWardFlowState(world.state)
  );
}

/** A break glass grant as the server holds it: one patient, read only, until a wall-clock time. */
export type StoredGrant = { patientId: string; until: Date };

/** Grants in the workspace's own minutes, as the scoping rule reads them. */
function worldGrants(world: SharedWorld, grants: readonly StoredGrant[], at: Date) {
  const now = worldNow(world, at);
  return grants.map((grant) => ({
    patientId: grant.patientId,
    until: now + Math.max(0, Math.ceil((grant.until.getTime() - at.getTime()) / 60_000)),
  }));
}

const text = (value: unknown, max: number): value is string =>
  typeof value === "string" && value.length > 0 && value.length <= max;

/**
 * A role and place read from a membership row or a request, or `null` when it is not one the
 * access table allows. Every field is checked, so a hand-edited row can never widen a scope.
 */
export function parseAccess(role: unknown, scope: unknown): WardAccess | null {
  if (typeof role !== "string" || !(WARD_ACCESS_ROLES as readonly string[]).includes(role)) return null;
  if (!scope || typeof scope !== "object" || Array.isArray(scope)) return null;
  const fields = scope as Record<string, unknown>;
  const only = (...keys: string[]) => Object.keys(fields).every((key) => key === "kind" || keys.includes(key));
  let parsed: WardAccessScope | null = null;
  switch (fields.kind) {
    case "statewide":
      parsed = only() ? { kind: fields.kind } : null;
      break;
    case "jobs":
      // A granted officer holds its own service's jobs only (D-80 item 7). A row from before the
      // service was named fails closed until it is granted again.
      parsed =
        only("service") && (HEALTH_SERVICES as readonly unknown[]).includes(fields.service)
          ? { kind: "jobs", service: fields.service as HealthService }
          : null;
      break;
    case "service":
      parsed =
        only("service") && (HEALTH_SERVICES as readonly unknown[]).includes(fields.service)
          ? { kind: "service", service: fields.service as HealthService }
          : null;
      break;
    case "site":
      parsed = only("siteCode") && text(fields.siteCode, 40) ? { kind: "site", siteCode: fields.siteCode } : null;
      break;
    case "ward":
      parsed =
        only("unitIds") &&
        Array.isArray(fields.unitIds) &&
        fields.unitIds.length <= 20 &&
        fields.unitIds.every((id) => text(id, 100)) &&
        new Set(fields.unitIds).size === fields.unitIds.length
          ? { kind: "ward", unitIds: [...(fields.unitIds as string[])] }
          : null;
      break;
    case "tv":
      // D-772: one ward's wall TV. A server from before this kind gives such a role nothing.
      parsed = only("unitId") && text(fields.unitId, 100) ? { kind: "tv", unitId: fields.unitId } : null;
      break;
    case "ed":
      parsed = only("edId") && text(fields.edId, 100) ? { kind: "ed", edId: fields.edId } : null;
      break;
    case "team":
      parsed = only("teamName") && text(fields.teamName, 200) ? { kind: "team", teamName: fields.teamName } : null;
      break;
  }
  if (!parsed) return null;
  const access = { role: role as WardAccess["role"], scope: parsed };
  return accessIsValid(access) ? access : null;
}

/**
 * True for a stored role that `parseAccess` refuses only because it names no health service, such
 * as an officer granted before the service was required (D-80 item 7). It still gives nothing; it
 * lets the server say why, and an access admin find it to give it again with a service.
 */
export function accessNeedsService(role: unknown, scope: unknown): boolean {
  if (parseAccess(role, scope) || !scope || typeof scope !== "object" || Array.isArray(scope)) return false;
  const rest = { ...(scope as Record<string, unknown>) };
  delete rest.service;
  return HEALTH_SERVICES.some((service) => parseAccess(role, { ...rest, service }) !== null);
}

/** The bootstrap view: an account named in WARD_COORDINATOR_USER_IDS works as this. */
export const STATEWIDE: WardAccess = STATEWIDE_COORDINATOR;

/** True for the statewide coordinator: the whole network, every record. */
export function wholeNetwork(access: WardAccess): boolean {
  return accessIsWholeNetwork(access);
}

/**
 * The workspace this desk may be sent. A statewide coordinator gets the world itself. Every other
 * desk gets `scopeWardFlowState`, the same rule the screens use, plus any break glass grants.
 */
export function scopeWorld(
  world: SharedWorld,
  access: WardAccess,
  at: Date,
  grants: readonly StoredGrant[] = [],
  reviewableBreakGlassEventIds: readonly string[] = [],
) {
  if (accessIsWholeNetwork(access)) return world;
  const { state } = scopeWardFlowState(world.state, access, {
    now: worldNow(world, at),
    places: getWardPlaceLookup(world.state.units),
    grants: worldGrants(world, grants, at),
    reviewableBreakGlassEventIds: new Set(reviewableBreakGlassEventIds),
  });
  return { ...world, state };
}

/**
 * Single-pass scoping for `POST /v1/workspace/record-access`: returns the desk's scoped state
 * plus whether a patient holds full-access eligibility (rather than visibility resting solely on
 * a catchment `datesOnlyAdmission`).
 */
export function scopeWorldForRecordAccess(
  world: SharedWorld,
  access: WardAccess,
  at: Date,
  grants: readonly StoredGrant[] = [],
): { state: WardFlowState; hasFullPatientAccess: (patientId: string) => boolean } {
  if (accessIsWholeNetwork(access)) {
    return {
      state: world.state,
      hasFullPatientAccess: (patientId: string) => world.state.patients.some((patient) => patient.id === patientId),
    };
  }
  const { state, scoped } = scopeWardFlowState(world.state, access, {
    now: worldNow(world, at),
    places: getWardPlaceLookup(world.state.units),
    grants: worldGrants(world, grants, at),
  });
  const accessScope = { ...scoped, patients: state.patients };
  return {
    state,
    hasFullPatientAccess: (patientId: string) => hasFullPatientAccess(accessScope, patientId),
  };
}

/** Response-only sender display data, derived privately from the full stored world.
 * It is never put into scopeWorld, a saved world or a command-authorisation input. */
export function partialViewForWorld(
  world: SharedWorld,
  access: WardAccess,
  at: Date,
  grants: readonly StoredGrant[] = [],
) {
  return projectWardPartialView(world.state, access, {
    now: worldNow(world, at),
    places: getWardPlaceLookup(world.state.units),
    grants: worldGrants(world, grants, at),
  });
}

/**
 * The sender display data for the archived records this desk is shown in History. It is derived
 * here, privately, from the FULL workspace with the full archived records put back: never from the
 * masked copies a desk is sent, which no longer say who answered. Like `partialViewForWorld`, it
 * carries categories only (state, flags, times, progress) and never a unit or destination.
 *
 * It holds a row only for an archived record `scopeArchive` shows this desk, so a record the desk
 * may not read gets no row, and only for a record the live workspace does not already hold, so the
 * live row always wins. A desk that is not a ward or bed manager gets an empty view.
 */
export function archivePartialViewForWorld(
  world: SharedWorld,
  archived: readonly ArchivedRecord[],
  access: WardAccess,
  at: Date,
  grants: readonly StoredGrant[] = [],
) {
  const empty = { version: 1 as const, referrals: [], movements: [] };
  if (isTvAccess(access)) return empty;
  if ((access.role !== "ward" && access.role !== "bed_manager") || !archived.length) return empty;
  const shown = new Set(
    scopeArchive(world, archived, access, at, grants).map((record) => `${record.collection}\0${record.id}`),
  );
  const full = { ...world.state } as Record<string, unknown>;
  for (const collection of ARCHIVED_COLLECTIONS)
    full[collection] = [
      ...archived.filter((record) => record.collection === collection).map((record) => record.body),
      ...(world.state[collection] as unknown[]),
    ];
  const live = (collection: ArchivedCollection) =>
    new Set((world.state[collection] as { id: string }[]).map((row) => row.id));
  const liveReferrals = live("referrals");
  const liveMovements = live("movements");
  const projected = projectWardPartialView(full as unknown as WardFlowState, access, {
    now: worldNow(world, at),
    places: getWardPlaceLookup(world.state.units),
    grants: worldGrants(world, grants, at),
  });
  return {
    version: 1 as const,
    referrals: projected.referrals.filter((row) => shown.has(`referrals\0${row.id}`) && !liveReferrals.has(row.id)),
    movements: projected.movements.filter((row) => shown.has(`movements\0${row.id}`) && !liveMovements.has(row.id)),
  };
}

/**
 * H-0694, H-0179, D-222/D-223 (Josh, 14 Nov 2026): every desk's change is recorded under the role of
 * its membership (`stampedRole`, built on `recordedRole`: the same answer `permit()` and the demo's
 * routing point use), never the role its screen sent. A coordinator acting on a ward page is written
 * down as the Bed coordinator, not the ward, and a bed manager's Confirm sent as "ward" is the bed
 * manager's (R2-1). A demonstration control sent as `demo` keeps it (refused below for anyone but the
 * statewide coordinator) and is never turned into `demo` from another role; marking a notice read
 * keeps its role, which names the notice's addressee (`reduceInboxEvent`); the coordinator's
 * Delivered keeps the officer's step (`COORDINATOR_STEP_ROLES`). A desk stamp the browser sent is
 * dropped; the server stamps its own in `applyCommand`.
 */
export function deskCommand(access: WardAccess, supplied: unknown): unknown {
  supplied = withoutDeskStamp(supplied);
  // Q67 (Josh, 31 Oct 2026): a whole-network desk's handover sign-off that names no ward is recorded
  // as the whole network's, from the desk's membership, so History reads "Whole network". Sign-offs
  // saved before this carry no mark and keep "Ward not recorded"; nothing is guessed for them.
  const sent = supplied as Record<string, unknown> | null;
  const networkSignOff =
    sent?.type === "RECORD_HANDOVER_SIGN_OFF" && accessIsWholeNetwork(access) && sent.unitId === undefined;
  let fields = networkSignOff ? { ...sent, network: true } : sent;
  // D-142 (Josh, 11 Nov 2026): a site switch names the access admin from the membership, never from
  // the browser, so the record says who switched it. The access admin's switch goes under the
  // engine's coordinator role, the one role the action takes; `commandRefusal` still decides.
  if (fields?.type === "SET_SITE_FEATURE_SWITCH") {
    fields = { ...fields };
    delete fields.byAccessAdmin;
    if (access.role === "admin") return { ...fields, role: SITE_FEATURE_SWITCH_ROLE, byAccessAdmin: true };
  }
  if (typeof fields?.type !== "string" || !Object.hasOwn(EVENT_ROLE, fields.type)) return fields;
  const type = fields.type as WardFlowEvent["type"];
  const role = stampedRole(deskFor(access), fields as WardFlowEvent);
  // A role the change does not take is left as sent, so `commandRefusal` answers it with the plain
  // role refusal rather than the command failing validation.
  if (fields.role === role || !(EVENT_ROLE[type] as readonly string[]).includes(role)) return fields;
  return { ...fields, role };
}

/**
 * Why this desk may not send this command, or `null`. One answer with the screens (R-STRUCT-1,
 * D-223): `permit()` decides the role, from the membership and never the browser (`deskCommand`
 * stamps it), then `commandScopeRefusal` runs the same place-rule table and the record-reference
 * pass. A statewide coordinator may send any command the workflow allows; the demonstration controls
 * are the statewide coordinator's alone. The access admin and the executive change nothing.
 */
export function commandRefusal(
  world: SharedWorld,
  access: WardAccess,
  supplied: Record<string, unknown>,
  at: Date,
  grants: readonly StoredGrant[] = [],
  reviewableBreakGlassEventIds: readonly string[] = [],
): string | null {
  const type = supplied.type as WardFlowEvent["type"];
  if (!Object.hasOwn(EVENT_ROLE, type)) return UNKNOWN_CHANGE;
  // D-772: a ward TV changes nothing (`permit` says the same).
  if (isTvAccess(access)) return NOT_YOUR_ROLE;
  // The server's desk never switches, so every refusal is final. `permit` also answers, in the
  // server's order, the site feature switch (D-142), the access admin and executive, the
  // demonstration controls and the outage record (D-142) before the role. The whole network is asked
  // the role too: `deskCommand` keeps a typed role the coordinator does not hold, so it is refused
  // here rather than recorded under a role the desk never had.
  const desk = deskFor(access, { canSwitch: false });
  const answer = permit(desk, supplied as Parameters<typeof permit>[1]);
  if (answer.kind !== "allow") return answer.refusal;
  if (accessIsWholeNetwork(access)) return null;
  // Batch 4 item 20: the site switch asks nothing else.
  if (type === "SET_SITE_FEATURE_SWITCH") return null;
  // Marking a notice read keeps its addressee role (`deskCommand`): a desk marks only its own, and a
  // coordinator answers for every desk it oversees.
  if (type === "MARK_NOTICE_READ" && access.role !== "coordinator" && supplied.role !== desk.role) return NOT_YOUR_ROLE;
  return commandScopeRefusal(world.state, access, supplied, {
    now: worldNow(world, at),
    places: getWardPlaceLookup(world.state.units),
    grants: worldGrants(world, grants, at),
    reviewableBreakGlassEventIds: new Set(reviewableBreakGlassEventIds),
  });
}

/** Who may grant, approve and remove roles: the access admin, and the statewide coordinator. */
export function managesAccess(access: WardAccess): boolean {
  return managesAccessRule(access);
}

/** The place answers the access admin's rules need, read from this workspace's wards. */
export function accessPlaces(world: SharedWorld): AccessPlaces {
  return wardAccessPlaces(world.state.units);
}

/**
 * Whether a place names something in this workspace, so a grant never points at a ward, ED or
 * site that does not exist (`scopeNamesPlace`, shared with the Access admin screen).
 */
export function scopeExists(world: SharedWorld, scope: WardAccessScope): boolean {
  return scopeNamesPlace(scope, accessPlaces(world));
}

/**
 * Whether `inner` lies wholly inside `outer`, so an access admin never grants, approves or removes
 * a role wider than their own (`scopeWithinScope`, shared with the Access admin screen).
 */
export function scopeWithin(world: SharedWorld, inner: WardAccessScope, outer: WardAccessScope): boolean {
  return scopeWithinScope(inner, outer, accessPlaces(world));
}

/**
 * The health service an access request is for, or "statewide" when it spans services. Open
 * requests are capped per service, so a flood of requests for one place cannot block the others.
 */
export function requestPlace(world: SharedWorld, scope: WardAccessScope): string {
  if (scope.kind === "service") return scope.service;
  const service = HEALTH_SERVICES.find((candidate) =>
    scopeWithin(world, scope, { kind: "service", service: candidate }),
  );
  return service ?? "statewide";
}

/** Granting access, cover or breaking glass needs a sign-in this recent (synthetic). */
export const STEP_UP_MINUTES = STEP_UP_RULE_MINUTES;
/** A role not worked as for this long stops working by itself (synthetic). */
export const ACCESS_UNUSED_MINUTES = ACCESS_UNUSED_RULE_MINUTES;
/** The latest end date a role may be given (D-80), and what the server says past it. */
export const ACCESS_MAX_TERM_MINUTES = ACCESS_MAX_TERM_RULE_MINUTES;
export const ACCESS_TOO_LONG = ACCESS_TOO_LONG_RULE;
export const COVER_NEEDS_ROLE = COVER_NEEDS_ROLE_RULE;
/** A sign-in lasts at most this long, however busy the desk (ISM-0428, D-65). */
export const IDLE_LOCK_MINUTES = CLINICAL_VALUES.idleLock.value;
export const SESSION_LIMIT_MINUTES = CLINICAL_VALUES.sessionLimit.value * 60;

/**
 * Why this cover may not be given, or `null` (feature 2): the same rule the Access tab uses. The
 * role it carries comes from `coverAccess`: a ward's cover is a nurse in charge's, an ED's an ED
 * clinician's. `recipientRoles` is the roles the colleague holds now; D-80 needs a ward or ED one.
 */
export function coverRefusal(
  world: SharedWorld,
  giver: WardAccess,
  giverId: string,
  recipientId: string,
  scope: WardAccessScope,
  minutes: number,
  recipientRoles: readonly string[],
): string | null {
  return coverRefusalRule({
    giver,
    giverId,
    recipientId,
    scope,
    minutes,
    places: accessPlaces(world),
    recipientRoles: recipientRoles.filter((role): role is WardAccess["role"] =>
      (WARD_ACCESS_ROLES as readonly string[]).includes(role),
    ),
  });
}

export function coverAccess(scope: WardAccessScope): WardAccess | null {
  return coverAccessRule(scope);
}

/** A ward desk with cover of more wards works them as one desk. ED cover is never merged. */
export function withCover(access: WardAccess, covers: readonly WardAccessScope[]): WardAccess {
  return withCoverRule(access, covers);
}

/** Why a person with no role may not ask for this one, or `null` (feature 7). */
export function requestRefusal(world: SharedWorld, access: WardAccess, openRequests: number): string | null {
  return requestRefusalRule({ access, openRequests, places: accessPlaces(world) });
}

/** Why this person may not end this role or cover, or `null`. A cover's giver ends it too. */
export function revokeRefusal(
  world: SharedWorld,
  remover: WardAccess,
  removerId: string,
  membership: { kind: "role" | "cover"; grantedBy: string; access: WardAccess },
): string | null {
  return revokeRefusalRule({
    remover,
    removerId,
    membership: {
      id: "",
      actorId: "",
      grantedAt: 0,
      expiresAt: 0,
      approvedBy: null,
      lastUsedAt: null,
      revokedAt: null,
      ...membership,
    },
    places: accessPlaces(world),
  });
}

/** The place a desk works, in the words the screens use: a phone alert names the desk it is for (R2-24-4). */
export function deskPlace(world: SharedWorld, access: WardAccess): string {
  return accessPlaceLabel(access, validWorld(world) ? world.state.units : []);
}

/** Who hears phone alerts by role (feature 10). One list, in the access admin's rules. */
export { PUSH_ROLES };

/** The community team desk's "Referrals to answer" figure, as its page counts it (R2-24-5). */
export function teamDeskWaiting(world: SharedWorld, access: WardAccess, at: Date): number {
  if (!validWorld(world) || access.scope.kind !== "team") return 0;
  return teamReferralsToAnswer(scopeWorld(world, access, at).state.referrals, access.scope.teamName);
}

/**
 * What this desk may hear about: `actNowAlerts` on its own scoped workspace. An officer hears its
 * jobs and a community team its own updates, never act-now rows; every other desk hears act-now
 * rows only (D-80).
 */
export function scopedActNowAlerts(world: SharedWorld, access: WardAccess, at: Date): PushAlert[] {
  if (!validWorld(world) || !PUSH_ROLES.includes(access.role) || isTvAccess(access)) return [];
  const heard: PushAlert["kind"] =
    access.role === "officer" ? "job" : access.role === "community" ? "community" : "act-now";
  let alertWorld = accessIsWholeNetwork(access) ? world : scopeWorld(world, access, at);
  if (access.role === "ward" || access.role === "bed_manager") {
    // Masking a sender's foreign requests must not erase its existing alert conditions. Derive
    // privately from the two original condition inputs only while the server's current sender
    // READ classifier permits them. Other scoped fields/links stay intact, receiving-only rows
    // stay masked, and no restored input is sent.
    const senderIds = new Set(
      partialViewForWorld(world, access, at)
        .movements.filter((row) => row.kind === "sender")
        .map((row) => row.id),
    );
    if (senderIds.size > 0) {
      const full = new Map(world.state.movements.map((movement) => [movement.id, movement]));
      alertWorld = {
        ...alertWorld,
        state: {
          ...alertWorld.state,
          movements: alertWorld.state.movements.map((movement) => {
            const source = senderIds.has(movement.id) ? full.get(movement.id) : undefined;
            return source
              ? { ...movement, declines: source.declines, referredUnitIds: source.referredUnitIds }
              : movement;
          }),
        },
      };
    }
  }
  const alerts = actNowAlerts(alertWorld, at).filter((alert) => access.role !== "officer" || !alert.ended);
  // L17-1: an accepted bed waiting to be pulled is the coordinator's, or the accepting ward's own, as
  // the Alerts screen lists it (Q111, D-197 item 7). Other desks never hear it.
  const pullUnits =
    access.role === "ward" && access.scope.kind === "ward" ? new Set<string>(access.scope.unitIds) : undefined;
  if (access.role !== "coordinator") {
    const ownPulls = new Set(
      pullUnits === undefined
        ? []
        : acceptedReferralsAwaitingPull(alertWorld.state.referrals, alertWorld.state.units, alertWorld.state.movements)
            .filter((entry) => pullUnits.has(entry.unitId))
            .map(({ referral }) => `${ACCEPTED_PULL_ID_PREFIX}${referral.id}`),
    );
    for (let index = alerts.length - 1; index >= 0; index -= 1)
      if (alerts[index].id.startsWith(ACCEPTED_PULL_ID_PREFIX) && !ownPulls.has(alerts[index].id))
        alerts.splice(index, 1);
  }
  if (access.role === "officer") {
    // L17-3: the officer's copy follows the current job, so derive ended jobs from the whole
    // record using each cancellation's own destination.
    const inService = officerJobInService(world.state, access.scope, getWardPlaceLookup(world.state.units));
    const movements = new Map<string, (typeof world.state.movements)[number]>(
      world.state.movements.map((movement) => [movement.id, movement]),
    );
    for (const alert of jobAlerts(world.state, worldNow(world, at))) {
      const movement = alert.movementId === undefined ? undefined : movements.get(alert.movementId);
      if (alert.ended && movement !== undefined && inService(movement, alert))
        alerts.push({ id: alert.id, site: null, kind: alert.kind, ended: alert.ended });
    }
  }
  // A ward desk also hears a Pull now that asks it (D-329 item 3); no other desk does.
  return alerts.filter((alert) => alert.kind === heard || (access.role === "ward" && alert.kind === "pull-now"));
}

export const BREAK_GLASS_REASON_IDS: readonly string[] = BREAK_GLASS_REASONS.map((reason) => reason.id);
/** M58: cover is given with one of these reasons; the store refuses any other before the database. */
export const COVER_REASON_IDS: readonly string[] = COVER_REASONS.map((reason) => reason.id);
export const BREAK_GLASS_MINUTES = CLINICAL_VALUES.breakGlassWindow.value;
export const BREAK_GLASS_PER_SHIFT = CLINICAL_VALUES.breakGlassPerShift.value;
export const BREAK_GLASS_SHIFT_HOURS = CLINICAL_VALUES.breakGlassShift.value;

/**
 * Whether this desk may open this patient's record outside its care, or why not. Only clinical
 * roles break glass, only for a patient who exists, and never for one already in its own care.
 * An unknown id and a patient already in care get the same reply, so the form cannot be used to
 * learn which ids name a patient (role access plan v2, D-80).
 */
export const BREAK_GLASS_NOT_OPENED = "That record cannot be opened outside your care from here.";

export function breakGlassRefusal(world: SharedWorld, access: WardAccess, patientId: unknown, at: Date): string | null {
  if (!canBreakGlass(access.role) || isTvAccess(access))
    return "Opening a record outside your care is not part of your role.";
  if (typeof patientId !== "string" || !world.state.patients.some((patient) => patient.id === patientId))
    return BREAK_GLASS_NOT_OPENED;
  const { state, scoped } = scopeWardFlowState(world.state, access, {
    now: worldNow(world, at),
    places: getWardPlaceLookup(world.state.units),
  });
  // In care means a live record the desk sees in full. A finished move, an answered referral or a
  // past stay kept only for the hand-off window is history, so break glass stays open for that
  // person's current care elsewhere (review on PR #365).
  const inFullCare =
    state.movements.some((movement) => movement.patientId === patientId && movement.closure === undefined) ||
    state.referrals.some(
      (referral) =>
        referral.patientId === patientId &&
        (referral.destinations.some((line) => line.state === "queued" && line.withdrawnAt === undefined) ||
          edStillHoldsPerson(referral, state.movements)),
    ) ||
    state.admissions.some(
      (admission) =>
        admission.patientId === patientId &&
        admission.state !== "departed" &&
        !scoped.datesOnlyAdmissionIds.has(admission.id),
    );
  if (inFullCare) return BREAK_GLASS_NOT_OPENED;
  return null;
}

/**
 * `options.actedAt`: the board minute the person pressed the save at, sent beside the command (H1,
 * D-210 (Josh, 14 Nov 2026), ruling 1; `ward-offline-entry.ts`). Absent (an older app), or within a
 * minute of the server's time, the command is stamped with the server's own time as before. A save
 * that waited keeps the time the person acted within bounds, or is refused.
 */
export function applyCommand(
  world: SharedWorld,
  supplied: unknown,
  at: Date,
  options: { actedAt?: unknown; access?: WardAccess | null; account?: string | null } = {},
) {
  // D-222: only the server names the desk. A stamp the browser sent never reaches the reducer.
  supplied = withoutDeskStamp(storableCommand(supplied));
  if (!validWorld(world) || !validCommand(supplied)) throw new Error("invalid-command");
  const fields = supplied as Record<string, unknown>;
  if (typeof fields.type !== "string" || !Object.hasOwn(EVENT_ROLE, fields.type)) throw new Error("invalid-command");
  const type = fields.type as WardFlowEvent["type"];
  const roles = EVENT_ROLE[type];
  // A workflow perspective is not an access grant. The API authorises the named coordinator
  // before this function runs. Preserve existing ward/ED/officer guards and audit facts. The role
  // is always the sender's own: it is never defaulted to the first allowed role.
  const role = fields.role;
  if (!roles.includes(role as WardFlowEvent["role"])) throw new Error("invalid-command");
  const serverNow = worldNow(world, at);
  const entered = offlineEntryTime(
    world.state,
    { ...fields, type, role, now: serverNow } as WardFlowEvent,
    options.actedAt,
    serverNow,
  );
  if ("refusal" in entered)
    return { world, outcome: "denied" as const, changes: {}, reason: refusalReason(entered.refusal) };
  // D-222: the membership names the desk on the History line (and the account, once memberships
  // hold a display name). After the fingerprint, so a retried save still matches its receipt.
  const sent = { ...fields, type, role, now: entered.now } as WardFlowEvent;
  const event = options.access ? stampDesk(sent, deskFor(options.access), options.account) : sent;
  // H1: an accepted save that waited says so in its reply, receipt and audit row.
  const enteredOffline = entered.offline ? { actedAt: entered.now, sentAt: entered.sentAt } : null;
  let rawNext: WardFlowState;
  try {
    rawNext = wardFlowReducer(world.state, event);
  } catch (error) {
    if (error instanceof TypeError || error instanceof RangeError) throw new Error("invalid-command");
    throw error;
  }
  // Audit E-05: why a partly refused "Refer to wards" held a ward back, for the sender to be told.
  let partly: string | null = null;
  if (rawNext.rejections.length > world.state.rejections.length) {
    // Referral suitability is deliberately decided per ward. Commit the permitted subset only
    // when this command's fresh audit records both outcomes; an earlier partial is no authority.
    const partialReferral =
      event.type === "REFER_TO_UNITS" &&
      rawNext.auditEvents
        .filter((audit) => audit.sequence > world.state.auditSequence)
        .some(
          (audit) =>
            (audit.category === "referral" || audit.category === "override") &&
            audit.action === "REFER_TO_UNITS" &&
            audit.outcome === "partial" &&
            audit.sequence > world.state.auditSequence &&
            audit.subject.kind === "movement" &&
            audit.subject.movementId === event.movementId &&
            audit.details.targets.some((target) => target.outcome === "accepted") &&
            audit.details.targets.some((target) => target.outcome === "denied"),
        );
    if (!partialReferral)
      return {
        world,
        outcome: "denied" as const,
        changes: {},
        // Audit F-08: the engine's own reason, as the local board shows it. Refusals name records
        // by UMRN at most, never typed text, and only a desk allowed to act on the record gets here.
        reason: refusalReason(rawNext.rejections.at(-1)?.reason),
      };
    // Every ward this command held back, not just the last, so none is silently left out.
    partly = rawNext.rejections
      .slice(world.state.rejections.length)
      .map((rejection) => endSentence(refusalReason(rejection.reason)))
      .join(" ");
  }
  // Refusal messages are transient (D-18). A partial referral's coded denied targets remain in audit.
  const next = serialise({ ...rawNext, rejections: [] });
  if (!isValidSharedWardFlowState(next)) throw new Error("invalid-command");
  const reset = next.worldGeneration !== world.state.worldGeneration;
  // By sequence, not position: the day keeps only its newest entries, so a full day's length stays put.
  const domainAudit = reset
    ? next.auditEvents
    : next.auditEvents.filter((entry) => entry.sequence > world.state.auditSequence);
  const saved = boundAudit(next);
  if (saved !== next && !isValidSharedWardFlowState(saved)) throw new Error("invalid-command");
  return {
    world: { ...world, state: saved },
    outcome: "accepted" as const,
    completion: {
      ...commandMetadata(world.state, next, event),
      ...(enteredOffline ? { enteredOffline } : {}),
    },
    changes: {
      domainAudit,
      reset,
      facts: changedFacts(world.state, next, rawNext),
      // A plain key (undefined when not offline) keeps every `changes` shape one object literal, so
      // `changes.facts` stays readable on the shared result; JSON storage drops the undefined key.
      enteredOffline: enteredOffline ?? undefined,
      // D-706: the ward this action was for, read by that ward's Activity (`desk-audit.mjs`).
      wardUnitId: wardActedOn(world.state, event),
    },
    reason: null,
    partly,
  };
}

/**
 * X1b-5 (D-221 item 7): whether the sweep has anything to raise for this journey now: it reads late
 * and one of its addressees has not been told. A journey whose notices were scheduled at the save
 * is already told, so the sweep writes nothing for it.
 */
function lateNoticesDue(
  movement: WardFlowState["movements"][number],
  notices: WardFlowState["notices"],
  now: number,
): boolean {
  if (arrivalTiming(movement, now).state !== "late") return false;
  return reconcileLateNotices({ before: undefined, after: movement, notices, now }).schedule.length > 0;
}

/**
 * X1b-5 (Josh, 14 Nov 2026, D-221 item 7): the five-minute sweep's late notices. Every open journey
 * that now reads late and has an addressee not yet told gets its notices raised, through the
 * ordinary backfill event marked `automatic`, so History reads "Raised automatically". A journey
 * whose notices were scheduled when its time was saved is already told, so nothing is written for
 * it: `raised` is empty and `world` is returned as it was.
 */
export function raiseDueLateNotices(
  world: SharedWorld,
  at: Date,
): { world: SharedWorld; raised: string[]; domainAudit: WardFlowState["auditEvents"] } {
  const unchanged = { world, raised: [], domainAudit: [] };
  if (!validWorld(world)) return unchanged;
  const now = worldNow(world, at);
  let state = world.state;
  const raised: string[] = [];
  for (const movement of world.state.movements) {
    if (movement.closure !== undefined || !lateNoticesDue(movement, state.notices, now)) continue;
    const next = wardFlowReducer(state, {
      type: "EVALUATE_ARRIVAL_LATENESS",
      role: "coordinator",
      now,
      movementId: movement.id,
      automatic: true,
    });
    if (next.notices === state.notices) continue;
    state = next;
    raised.push(movement.id);
  }
  if (raised.length === 0) return unchanged;
  const next = serialise({ ...state, rejections: [] });
  if (!isValidSharedWardFlowState(next)) return unchanged;
  const saved = boundAudit(next);
  if (saved !== next && !isValidSharedWardFlowState(saved)) return unchanged;
  return {
    world: { ...world, state: saved },
    raised,
    // By sequence, not position: a full day's audit keeps its length, as in `applyCommand`.
    domainAudit: next.auditEvents.filter((entry) => entry.sequence > world.state.auditSequence),
  };
}

const REFUSAL_FALLBACK = "The workflow rules did not permit this action.";
const REFUSAL_MAX = 500;
const endSentence = (text: string) => (/[.!?…]$/u.test(text) ? text : `${text}.`);
function refusalReason(reason: unknown): string {
  if (typeof reason !== "string" || !reason.trim()) return REFUSAL_FALLBACK;
  const trimmed = reason.trim();
  return trimmed.length > REFUSAL_MAX ? `${trimmed.slice(0, REFUSAL_MAX - 1)}…` : trimmed;
}

/**
 * Phone push: the coordinator's active act-now (red) rows at `at`, reduced to what a lock screen
 * may carry. Only the row's inbox id (for deduplication, never sent) and the hospital site the
 * movement started at. No title, detail, movement id, name, UMRN or typed text leaves here.
 */
/**
 * Everything a phone may be told about, each with its kind: act-now rows for the coordinator and
 * place desks, and the officer and community updates (`ward-role-alerts.ts`). The push service keeps
 * one baseline of these ids and gives each desk the kind it hears.
 */
/** Must match the bell's row id (`acceptedPullTaskRows`, `ward-alerts-figures.ts`). */
const ACCEPTED_PULL_ID_PREFIX = "accepted-pull-";

export type PushAlert = { id: string; site: string | null; kind: "act-now" | RoleAlertKind; ended?: true };

export function actNowAlerts(world: SharedWorld, at: Date): PushAlert[] {
  if (!validWorld(world)) return [];
  const state = world.state;
  const now = worldNow(world, at);
  const sites = scenarioNetwork(state.scenario)?.sites ?? STANDARD_WARD_SITES;
  const siteByOrigin = new Map<string, string>();
  for (const candidate of sites) {
    if (candidate.emergencyDepartment?.id && !siteByOrigin.has(candidate.emergencyDepartment.id)) {
      siteByOrigin.set(candidate.emergencyDepartment.id, candidate.name);
    }
    if (!siteByOrigin.has(candidate.code)) {
      siteByOrigin.set(candidate.code, candidate.name);
    }
  }
  // D-76: a community journey has no ED, so its referring location names the site.
  const origins = new Map<string, string | undefined>(
    state.movements.map((movement) => [
      movement.id,
      movement.originEdId ??
        movement.originCommunity?.siteCode ??
        state.units.find((unit) => unit.id === movement.originUnitId)?.siteCode,
    ]),
  );
  const siteOf = (movementId: string | undefined) => {
    const origin = movementId === undefined ? undefined : origins.get(movementId);
    return (origin ? siteByOrigin.get(origin) : undefined) ?? null;
  };
  return [
    ...activeActNowItems(state, now).map((item) => ({
      id: item.id,
      site: siteOf(item.movementId),
      kind: "act-now" as const,
    })),
    // L17-1 (approved 1 Dec 2026): a ward's acceptance with no bed pulled is red on Home, Alerts and
    // the bell, so it reaches a locked phone too, under the same id the bell uses (Q260).
    ...acceptedReferralsAwaitingPull(state.referrals, state.units, state.movements).map(({ referral }) => ({
      id: `${ACCEPTED_PULL_ID_PREFIX}${referral.id}`,
      site: (referral.originSiteCode ? siteByOrigin.get(referral.originSiteCode) : undefined) ?? null,
      kind: "act-now" as const,
    })),
    ...jobAlerts(state, now).map((alert) => ({
      id: alert.id,
      site: siteOf(alert.movementId),
      kind: alert.kind,
      ...(alert.ended && { ended: alert.ended }),
    })),
    ...communityAlerts(state, now).map((alert) => ({ id: alert.id, site: null, kind: alert.kind })),
    // D-329 item 3: a Pull now is on the asked ward's phone as soon as it is sent. Push only.
    ...pullNowSentAlerts(state, now).map((alert) => ({
      id: alert.id,
      site: siteOf(alert.movementId),
      kind: alert.kind,
    })),
  ];
}
