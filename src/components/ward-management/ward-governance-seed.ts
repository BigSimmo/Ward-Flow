import type { AuditActor, AuditEvent } from "./ward-audit";
import { OVERRIDE_REASONS } from "./ward-change-reasons";
import type { WardFlowRole } from "./ward-flow-roles";
import type { WardFlowState } from "./ward-flow-reducer";
import type { OverrideEntry } from "./ward-derivations";
import type { Movement, Override } from "./ward-model";
import type { ReferralOverrideEntry } from "./ward-referral-overrides";

/**
 * **SYNTHETIC GOVERNANCE ENTRIES — v10 pass 2 (Josh, 10 Oct 2026).** The Governance page opened
 * empty on a fresh seed, because the audit log only ever holds what this session captured. These are
 * six clearly synthetic entries, timed earlier on the demonstration night (before capture started),
 * so the page has something to review from the first visit.
 *
 * ⚠️ **Derived, never stored.** They are computed from the seeded world each time they are read
 * (`governanceAuditEvents`, `ward-audit.ts`): never written to `auditEvents`, so the captured log,
 * its sequence numbers and every test pinned to a fresh, empty log are unchanged, and a reset brings
 * them back. Each carries `origin: "synthetic-seed"`, `sequence: 0` and an `audit-seed-` id, so no
 * screen can mistake one for something captured this session. A review of one is an ordinary
 * `REVIEW_AUDIT_EVENT`, stored like any other.
 *
 * The id names the entry and its subject (`audit-seed-legal-status:<movement id>`). A shared desk
 * derives these from its own part of the workspace, so two desks can show the same kind of entry
 * about different records. Each keeps its own review, and desks share one only when the entry is
 * about the same record.
 *
 * Subjects carry no patient link (`patientId: null`): archived D-14 keeps that link to its allowlisted
 * readers, and a synthetic entry has no reason to join a record to a person.
 *
 * Subjects are the first seeded records of each kind, so the same world always yields the same six
 * entries; an entry whose subject the scenario lacks is left out rather than invented.
 */
/**
 * Whether synthetic seeded governance entries (`audit-seed-*`) are enabled.
 * Disabled in live/shared mode (`NEXT_PUBLIC_WARD_SHARED_ENABLED === "true"`,
 * `WARD_SHARED_ENABLED === "true"`, or `WARD_DATA_MODE` set to anything other than `"prototype"`),
 * keeping client and backend (`backend/ward-flow/engine.ts`) synchronously aligned while
 * preserving prototype/demo tests.
 */
export function governanceSeedEnabled(env?: Record<string, string | undefined>): boolean {
  // Each name is read as a literal so the client build still inlines NEXT_PUBLIC_WARD_SHARED_ENABLED.
  const read = env ?? {
    NEXT_PUBLIC_WARD_SHARED_ENABLED: process.env.NEXT_PUBLIC_WARD_SHARED_ENABLED,
    WARD_SHARED_ENABLED: process.env.WARD_SHARED_ENABLED,
    WARD_DATA_MODE: process.env.WARD_DATA_MODE,
  };
  const dataMode = read.WARD_DATA_MODE?.trim();
  return (
    read.NEXT_PUBLIC_WARD_SHARED_ENABLED !== "true" &&
    read.WARD_SHARED_ENABLED !== "true" &&
    (!dataMode || dataMode === "prototype")
  );
}

export function syntheticGovernanceAuditEvents(state: WardFlowState): AuditEvent[] {
  if (!governanceSeedEnabled()) return [];
  const start = state.auditCaptureStartedAt;
  if (typeof start !== "number" || !Number.isFinite(start)) return [];
  const [unitA, unitB] = state.units;
  const movements = state.movements.slice(0, 3);
  const referral = state.referrals[0];
  const admission = state.admissions[0];
  const actor = (role: WardFlowRole, unitId?: string): AuditActor => ({
    role,
    actingUnitId: role === "ward" && unitId ? unitId : null,
    attribution: "declared-prototype-role",
  });
  const movementSubject = (index: number) => {
    const movement = movements[index];
    return movement ? { kind: "movement" as const, movementId: movement.id, patientId: null } : undefined;
  };
  const entries: (AuditEvent | undefined)[] = [];
  const base = (name: string, subjectId: string, minutesBefore: number, role: WardFlowRole, unitId?: string) => ({
    id: `audit-seed-${name}:${subjectId}`,
    sequence: 0,
    generation: state.worldGeneration,
    at: start - minutesBefore,
    actor: actor(role, unitId),
    origin: "synthetic-seed" as const,
  });

  if (referral && unitA)
    entries.push({
      ...base("referral-override", referral.id, 190, "coordinator"),
      subject: { kind: "referral", referralId: referral.id, patientId: null },
      outcome: "accepted",
      reasonCode: "none",
      category: "override",
      action: "ACCEPT_REFERRAL",
      details: {
        reason: OVERRIDE_REASONS[1],
        overrideFactRecorded: true,
        targets: [{ unitId: unitA.id, outcome: "accepted", reasonCode: "none" }],
      },
    });
  const legalSubject = movementSubject(0);
  if (legalSubject && unitA)
    entries.push({
      ...base("legal-status", legalSubject.movementId, 160, "ward", unitA.id),
      subject: legalSubject,
      outcome: "accepted",
      reasonCode: "none",
      category: "legal-status",
      action: "CHANGE_LEGAL_STATUS",
      details: {
        before: "Referred for psychiatric examination",
        requested: "Involuntary inpatient",
        after: "Involuntary inpatient",
      },
    });
  const refusedSubject = movementSubject(1);
  if (refusedSubject && unitB)
    entries.push({
      ...base("pull-patient", refusedSubject.movementId, 120, "ward", unitB.id),
      subject: refusedSubject,
      outcome: "denied",
      reasonCode: "scope",
      category: "override",
      action: "PULL_PATIENT",
      details: {
        reason: null,
        overrideFactRecorded: false,
        targets: [{ unitId: unitB.id, outcome: "denied", reasonCode: "scope" }],
      },
    });
  if (admission)
    entries.push({
      ...base("admission-access", admission.id, 95, "coordinator"),
      subject: {
        kind: "admission",
        admissionId: admission.id,
        unitId: admission.unitId,
        patientId: null,
      },
      outcome: "accepted",
      reasonCode: "none",
      category: "record-access",
      action: "OPEN_DISCHARGE_RECORD",
      details: { requestId: null },
    });
  const referSubject = movementSubject(2);
  if (referSubject && unitA && unitB)
    entries.push({
      ...base("refer-to-units", referSubject.movementId, 70, "coordinator"),
      subject: referSubject,
      outcome: "accepted",
      reasonCode: "none",
      category: "override",
      action: "REFER_TO_UNITS",
      details: {
        reason: OVERRIDE_REASONS[0],
        overrideFactRecorded: true,
        targets: [
          { unitId: unitA.id, outcome: "accepted", reasonCode: "none" },
          { unitId: unitB.id, outcome: "accepted", reasonCode: "none" },
        ],
      },
    });
  if (legalSubject)
    entries.push({
      ...base("legal-status-stale", legalSubject.movementId, NEWEST_SEED_MINUTES_BEFORE, "coordinator"),
      subject: legalSubject,
      outcome: "stale",
      reasonCode: "revision",
      category: "legal-status",
      action: "CHANGE_LEGAL_STATUS",
      details: { before: "Involuntary inpatient", requested: "Voluntary", after: "Involuntary inpatient" },
    });
  return entries.filter((entry): entry is AuditEvent => entry !== undefined);
}

/**
 * NEW-42: the seeded entries that record an override, as the Overrides register reads one, so a
 * sample override Review shows is in the register too. Derived from the entries, never stored.
 */
export function seededOverrideEntries(
  events: readonly AuditEvent[],
  movements: readonly Movement[],
): (OverrideEntry | ReferralOverrideEntry)[] {
  return events.flatMap((event): (OverrideEntry | ReferralOverrideEntry)[] => {
    if (event.origin !== "synthetic-seed" || event.category !== "override") return [];
    const details = event.details as {
      reason?: Override["reason"] | null;
      overrideFactRecorded?: boolean;
      targets?: readonly { unitId: string }[];
    };
    const { at } = event;
    const by = event.actor.role;
    if (!details.overrideFactRecorded || !details.reason || at === null || by === null) return [];
    const override = {
      at,
      by,
      reason: details.reason,
      unitIds: (details.targets ?? []).map((target) => target.unitId),
    };
    const subject = event.subject;
    if (subject.kind === "referral") return [{ referralId: subject.referralId, override }];
    const movement =
      subject.kind === "movement" ? movements.find((candidate) => candidate.id === subject.movementId) : undefined;
    return movement ? [{ movement, override }] : [];
  });
}

/**
 * The newest seeded entry is this many minutes before capture started. The Governance screen times
 * the demo's synthetic break glass openings from it (`governance-access-review.ts`, D-80 item 14).
 */
export const NEWEST_SEED_MINUTES_BEFORE = 40;

/** How many records of each kind the seeded entries take their subjects from (see above). */
const SEEDED_SUBJECT_POSITIONS = 3;

/**
 * The list with one record moved to each position a seeded entry may take its subject from. A desk's
 * part keeps the whole workspace's order, so a record never sits further forward there than it does
 * in the whole workspace.
 */
function placements<T extends { readonly id: string }>(records: readonly T[], id: string): T[][] {
  const index = records.findIndex((candidate) => candidate.id === id);
  if (index < 0) return [];
  const record = records[index];
  const rest = records.filter((candidate) => candidate !== record);
  return Array.from({ length: Math.min(SEEDED_SUBJECT_POSITIONS, index + 1) }, (_, at) => [
    ...rest.slice(0, at),
    record,
    ...rest.slice(at),
  ]);
}

/**
 * The seeded entry with this id, about whichever record its id names. A shared desk derives seeded
 * entries from its own part of the workspace, so their subjects need not be the first records of the
 * whole one. The entry is rebuilt with that record in its subject's place, so the whole workspace
 * finds every entry a desk's screens show.
 */
export function seededGovernanceAuditEntry(state: WardFlowState, id: unknown): AuditEvent | undefined {
  if (!governanceSeedEnabled()) return undefined;
  if (typeof id !== "string" || !id.startsWith("audit-seed-") || !id.includes(":")) return undefined;
  const subjectId = id.slice(id.indexOf(":") + 1);
  const worlds: WardFlowState[] = [
    ...placements(state.referrals, subjectId).map((referrals) => ({ ...state, referrals })),
    ...placements(state.movements, subjectId).map((movements) => ({ ...state, movements })),
    ...placements(state.admissions, subjectId).map((admissions) => ({ ...state, admissions })),
  ];
  for (const world of worlds) {
    const entry = syntheticGovernanceAuditEvents(world).find((candidate) => candidate.id === id);
    if (entry) return entry;
  }
  return undefined;
}

/**
 * Seeded entries once had fixed ids (`audit-seed-legal-status`). They were derived from the first
 * records of this same state, so a review saved under one, and the audit rows recording that review
 * or its undo, move to the entry's current id (`audit-seed-legal-status:<movement id>`). The entry
 * then stays shown as reviewed, with its review history.
 */
export function withSeededReviewIds<T extends WardFlowState>(state: T): T {
  if (!governanceSeedEnabled()) return state;
  const legacy = (eventId: string) => /^audit-seed-[a-z-]+$/.test(eventId);
  if (
    !state.auditReviews.some((review) => legacy(review.eventId)) &&
    !state.auditEvents.some((event) => event.subject.kind === "audit-event" && legacy(event.subject.eventId))
  )
    return state;
  const seeded = syntheticGovernanceAuditEvents(state);
  const current = (eventId: string) =>
    legacy(eventId) ? (seeded.find((entry) => entry.id.startsWith(`${eventId}:`))?.id ?? eventId) : eventId;
  return {
    ...state,
    auditReviews: state.auditReviews.map((review) => ({ ...review, eventId: current(review.eventId) })),
    auditEvents: state.auditEvents.map((event) =>
      event.subject.kind === "audit-event"
        ? { ...event, subject: { ...event.subject, eventId: current(event.subject.eventId) } }
        : event,
    ),
  };
}
