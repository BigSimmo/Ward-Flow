import { voluntaryAbsence } from "@/components/ward-management/ward-absence-words";
import type { Patient } from "@/components/ward-management/ward-patients";
import type { Admission } from "@/components/ward-management/ward-admissions";
import { wardAdmissionRules } from "@/components/ward-management/ward-admission-rules";
import { bedStates, networkNamedHolds, type BedStateCounts } from "@/components/ward-management/ward-bed-states";
import type { Instant } from "@/components/ward-management/ward-clock";
import { onWardSessionEnd } from "@/components/ward-management/ward-browser-data";
import { isEdOriginJourney, recordedEdDeparture } from "@/components/ward-management/ward-ed-presence";
import { edWaitStart, minutesInEd, requestMadeAt } from "@/components/ward-management/ward-shared-figures";
import { isOpen, isStoppedTransportAwaitingRelease } from "@/components/ward-management/ward-derivations";
import { legalFormName } from "@/components/ward-management/ward-legal-forms";
import {
  ORIGIN_NOT_RECORDED,
  type BedRelease,
  type LeaveBed,
  type Movement,
  type Referral,
  type Unit,
} from "@/components/ward-management/ward-model";
import { unitHealthService } from "@/components/ward-management/ward-service-scope";
import { edById, edShortName, siteByCode } from "@/components/ward-management/ward-sites";
import {
  acceptedNotPulled,
  acceptedNotPulledInEd,
  acceptedReferralsAwaitingPull,
  startsAcceptedJourneyAtEd,
} from "@/components/ward-management/ward-accepted-awaiting-pull";
import { movementStatusLabel } from "@/components/ward-management/ward-stage-copy";
import { currentLegalPosition } from "@/components/ward-management/ward-legal-form-progression";
import { legalFormOrdered } from "@/components/ward-management/legal-forms/legal-forms-derivations";
import { communityOriginLabel } from "@/components/ward-management/ward-movement-origin";
import { edWardsAskedLine } from "@/components/ward-management/ed/ed-referral-status";
import { NOT_RECORDED_OBSERVATION, observationSummary } from "@/components/ward-management/ward-observation";
import { latestOutage, wardCaughtUp, type OutageWindowRecord } from "@/components/ward-management/ward-outage-records";
import type { BedListRow } from "@/components/ward-management/ward-bed-list-rows";

/**
 * DOWNTIME PACK — a frozen, printable snapshot of the network for when the system is unavailable:
 * beds by ward, the ED queue, moves under way and legal forms with their recorded times. Read-only.
 * Every count comes from the helpers the live screens use (`bedStates`, `isOpen`,
 * `legalFormOrdered`); every time is one the prototype recorded or a person typed.
 *
 * The person on each line is named by the caller's `identify`, so this module never reads the
 * patient link itself.
 */

export type DowntimeWard = {
  unitId: string;
  name: string;
  service: string;
  beds: number;
  /** "Closed to admissions · Staffing · Male only" (MR-19); left out when nothing applies. */
  admissionRules?: string;
  counts: BedStateCounts;
  /** When the ward last confirmed its bed count. */
  countedAt: Instant;
  /** Beside `counts.ready`, never inside it: released beds still being made ready (D-179 item 8). */
  pendingPreparation: number;
  /**
   * D-115 (audit 6): each person this ward holds a bed for who is absent without leave, named by the
   * pack's own `identify`, oldest absence first. Their bed stays held in `counts.occupied`
   * (D-38) and is never in `counts.onLeave` (D-332 item 10); this line is where the pack says who.
   */
  absentWithoutLeave?: { admissionId: string; person: string; since: Instant; voluntary?: true }[];
  /**
   * D-339 item 7: who is in each bed, as the ward's printed bed list shows it (`bedListRow`), so the
   * paper can say who is in each bed. Only the desk's own wards are in `wards` (issue #628); an ED
   * desk has none (R-FIGS-8). Kept with the pack, in tab memory only (D-72).
   */
  bedList?: BedListRow[];
};

type DowntimeEdLine = {
  movementId: string;
  person: string;
  ed: string;
  openedAt: Instant;
  /** Item 2c (D-296): undefined when no ED arrival time is recorded; show `ED_ARRIVAL_NOT_RECORDED`. */
  waitedMinutes: number | undefined;
  /** Item 2c (D-296): `openedAt` is then the raise time, not an ED arrival. */
  edArrivalNotRecorded?: true;
  urgency: number;
  legalStatus: string;
  stage: string;
  acceptedWard: string;
  observation: string;
  /** R2-50-08 (26 Dec 2026): the wards asked and what they said. */
  wardsAsked?: string;
  /** The referral's risks, in words, where this desk can see that referral. */
  risks?: string;
};

type DowntimeMoveLine = {
  movementId: string;
  person: string;
  from: string;
  to: string;
  stage: string;
  plannedAt: Instant | null;
  transportEta: Instant | null;
  observation: string;
};

/** N-06: a pending movement's stage before its bed is pulled. */
export const BED_NOT_PULLED_STAGE = "Accepted, bed not pulled";

type DowntimeLegalLine = {
  movementId: string;
  person: string;
  form: string;
  legalStatus: string;
  madeAt: Instant | null;
  receivedAt: Instant | null;
  typedExpiryAt: Instant | null;
  /** A person recorded the form as ended: the pack shows FORM_RECORDED_ENDED for its expiry. */
  formEnded?: true;
};

export type DowntimePack = {
  generatedAt: Instant;
  wards: DowntimeWard[];
  totals: BedStateCounts & { beds: number; pendingPreparation: number };
  edQueue: DowntimeEdLine[];
  pendingMoves: DowntimeMoveLine[];
  /** N-06 (26 Dec 2026): of `pendingMoves`, those still in an ED with no bed pulled, so not in `edQueue`. */
  acceptedInEd?: number;
  legalForms: DowntimeLegalLine[];
  /** The shift change this pack was retaken for, when it is the handover copy (downtime-pack-schedule.ts). */
  shiftChangeAt?: Instant;
  /**
   * Open ED-origin journeys in transit or with a recorded departure. Together with the ED queue,
   * these partition open ED movements. Community journeys and ward transfers are excluded.
   */
  leftEd: number;
  /**
   * Set when the pack was taken while the browser was offline (owner, 22 Oct 2026): the records
   * may be stale, so the pack is labelled "taken offline" with the last sync time instead of reading
   * as fresh. `lastSyncAt` is null when this tab has not been online since it opened.
   */
  offline?: { lastSyncAt: Instant | null };
  /**
   * R2-50-05: the last recorded outage (typed by the coordinator, D-135) and the desk's own wards that
   * had not confirmed their beds since it when the pack was taken, so facts from before the outage are
   * never read as current. Absent when no outage is recorded or every ward has caught up.
   */
  outage?: { from: Instant; to: Instant; notCaughtUp: string[] };
  /**
   * Codex P2 on item 39: the shared board revision the pack was frozen at, so its print is logged
   * against what is on the paper. Absent on the demo board, which has no revision.
   */
  revision?: number;
};

export type DowntimePackInput = {
  /** Every ward, so a destination outside the desk's own wards still reads by name. */
  units: readonly Unit[];
  /** The wards whose beds the pack counts (issue #628). Required: no silent fallback to every ward. */
  bedUnits: readonly Unit[];
  admissions: readonly Admission[];
  bedReleases: BedRelease[];
  leaveBeds: readonly LeaveBed[];
  movements: Movement[];
  /** Referrals that may hold a named bed, so the pack's Ready is Capacity's (A16-25, 3.4). */
  referrals: readonly Referral[];
  /** For the recorded legal status behind an absence's words (D-493). */
  patients?: readonly Patient[];
  now: Instant;
  /** One identity line for a journey, an accepted referral, or a ward stay (an absence without leave names a stay). */
  identify: (subject: Movement | Admission | Referral) => string;
  /** D-339 item 7: the bed-by-bed rows for one of `bedUnits`, as its printed bed list reads them. */
  bedList?: (unit: Unit) => BedListRow[];
  /** R2-50-08 (26 Dec 2026): the referral's risks for a journey, in words. */
  risksOf?: (movement: Movement) => string | undefined;
  /** The recorded outages, so the pack can say which wards have not caught up (R2-50-05). */
  outageWindows?: readonly OutageWindowRecord[];
};

/** "Armadale ED", one line in a printed row; the full name only when no short name exists. */
function originLabel(movement: Movement, admissions: readonly Admission[], units: readonly Unit[]): string {
  if (movement.sourceAdmissionId !== undefined) {
    const source = admissions.find((admission) => admission.id === movement.sourceAdmissionId);
    return source
      ? (units.find((unit) => unit.id === source.unitId)?.name ?? "Sending ward not recorded")
      : "Sending ward not recorded";
  }
  if (movement.originEdId === undefined) return communityOriginLabel(movement.originCommunity);
  const ed = edById(movement.originEdId);
  return edShortName(ed) || ed?.name || movement.originEdId;
}

function finiteOrNull(value: Instant | undefined): Instant | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/**
 * R2-50-08 (26 Dec 2026): the wards asked and what they said, for paper. The shared line's time is
 * left off, because it is worded for a screen read today, and each ward that declined is named.
 */
function wardsAskedForPaper(movement: Movement, units: readonly Unit[], now: Instant): string | undefined {
  const unitName = (id: string) => units.find((unit) => unit.id === id)?.name;
  const asked = edWardsAskedLine(
    { ...movement, referralDecisionOpenedAt: undefined, referredAt: undefined },
    { now, unitName },
  );
  if (!asked) return undefined;
  const declined = [...new Set(movement.declines.map((decline) => unitName(decline.unitId) ?? decline.unitId))];
  return declined.length > 0 ? `${asked}; declined: ${declined.join(", ")}` : asked;
}

export function downtimePack(input: DowntimePackInput): DowntimePack {
  const { units, bedUnits, admissions, bedReleases, leaveBeds, movements, referrals, now, identify, bedList } = input;
  if (!Array.isArray(bedUnits)) throw new Error("downtimePack needs an explicit bedUnits ward list");
  const namedHolds = networkNamedHolds(movements, referrals);
  const unitName = (id: string | undefined) => (id ? (units.find((unit) => unit.id === id)?.name ?? id) : "");

  const wards = bedUnits
    .map((unit) => {
      const counts = bedStates(unit, admissions, bedReleases, leaveBeds, namedHolds);
      return {
        unitId: unit.id,
        name: unit.name,
        service: unitHealthService(unit) ?? "Service not recorded",
        beds: unit.beds,
        ...(wardAdmissionRules(unit) ? { admissionRules: wardAdmissionRules(unit)! } : {}),
        counts,
        countedAt: unit.allocatable.confirmedAt,
        pendingPreparation: counts.beingMadeReady,
        absentWithoutLeave: leaveBeds
          .filter((bed) => bed.unitId === unit.id && bed.absentWithoutLeave !== undefined)
          .flatMap((bed) => {
            const stay = admissions.find((admission) => admission.id === bed.admissionId);
            if (!stay || stay.state === "departed") return [];
            return [
              {
                admissionId: stay.id,
                person: identify(stay),
                since: bed.absentWithoutLeave!.since,
                // D-493: a voluntary patient reads "Not back from leave" on paper too.
                ...(voluntaryAbsence(bed, input) ? { voluntary: true as const } : {}),
              },
            ];
          })
          .sort((a, b) => a.since - b.since),
        ...(bedList ? { bedList: bedList(unit) } : {}),
      };
    })
    .sort((a, b) => a.service.localeCompare(b.service) || a.name.localeCompare(b.name));

  const totals = wards.reduce(
    (sum, ward) => ({
      beds: sum.beds + ward.beds,
      ready: sum.ready + ward.counts.ready,
      pulled: sum.pulled + ward.counts.pulled,
      closed: sum.closed + ward.counts.closed,
      occupied: sum.occupied + ward.counts.occupied,
      beingMadeReady: sum.beingMadeReady + ward.counts.beingMadeReady,
      pendingPreparation: sum.pendingPreparation + ward.pendingPreparation,
      onLeave: sum.onLeave + ward.counts.onLeave,
    }),
    { beds: 0, ready: 0, pulled: 0, closed: 0, occupied: 0, beingMadeReady: 0, pendingPreparation: 0, onLeave: 0 },
  );

  const outage = latestOutage(input.outageWindows, now);
  const notCaughtUp = outage
    ? bedUnits
        .filter((unit) => !wardCaughtUp(unit, outage))
        .map((unit) => unit.name)
        .sort()
    : [];

  const open = movements.filter(isOpen);
  const edJourneys = open.filter(isEdOriginJourney);
  // Physical presence includes recorded ED outcomes, unlike inpatient-bed waiting.
  const stillInEd = edJourneys.filter(
    (movement) => movement.stage !== "moving" && recordedEdDeparture(movement) === undefined,
  );

  // Longest wait first within each ED. Item 2c (D-296): an unknown arrival sorts by when the
  // request was made, never last.
  const waitFrom = new Map<string, Instant>(
    stillInEd.map((movement) => [movement.id, edWaitStart(movement) ?? requestMadeAt(movement)]),
  );
  const edQueue = stillInEd
    .map((movement): DowntimeEdLine => ({
      movementId: movement.id,
      person: identify(movement),
      ed: originLabel(movement, admissions, units),
      openedAt: movement.openedAt,
      waitedMinutes: minutesInEd(movement, now),
      ...(movement.edArrivalNotRecorded ? { edArrivalNotRecorded: true as const } : {}),
      urgency: movement.urgency,
      legalStatus: movement.legalStatus,
      stage: isStoppedTransportAwaitingRelease(movement)
        ? "Transport stopped, release pulled bed"
        : movementStatusLabel(movement),
      acceptedWard: unitName(movement.acceptedUnitId),
      observation: observationSummary(movement.observation),
      wardsAsked: wardsAskedForPaper(movement, units, now),
      risks: input.risksOf?.(movement),
    }))
    .sort((a, b) => a.ed.localeCompare(b.ed) || waitFrom.get(a.movementId)! - waitFrom.get(b.movementId)!);

  // N-06 (26 Dec 2026): a person accepted with no bed pulled has no movement yet, so they were on no
  // list. They come first, marked "bed not pulled"; the ED queue says how many of them it leaves out.
  const accepted = acceptedNotPulled(acceptedReferralsAwaitingPull(referrals, units, movements));
  const notPulled: DowntimeMoveLine[] = accepted.map((item) => {
    const site = siteByCode(item.referral.originSiteCode);
    const ed = startsAcceptedJourneyAtEd(item.referral.source) ? site?.emergencyDepartment : undefined;
    return {
      movementId: item.referral.id,
      person: identify(item.referral),
      from: ed ? edShortName(ed) || ed.name : (site?.name ?? ORIGIN_NOT_RECORDED),
      to: item.unitName,
      stage: BED_NOT_PULLED_STAGE,
      plannedAt: null,
      transportEta: null,
      observation: observationSummary(NOT_RECORDED_OBSERVATION),
    };
  });

  const movesWithBed = open
    .filter((movement) => movement.acceptedUnitId !== undefined)
    .map((movement) => ({
      movementId: movement.id,
      person: identify(movement),
      from: originLabel(movement, admissions, units),
      to: unitName(movement.acceptedUnitId),
      stage: isStoppedTransportAwaitingRelease(movement)
        ? "Transport stopped, release pulled bed"
        : movementStatusLabel(movement),
      plannedAt: finiteOrNull(movement.plannedMoveAt),
      transportEta: finiteOrNull(movement.transport?.estimatedAt),
      observation: observationSummary(movement.observation),
    }))
    .sort((a, b) => (a.plannedAt ?? Infinity) - (b.plannedAt ?? Infinity) || a.to.localeCompare(b.to));

  const legalForms = legalFormOrdered(movements, now).map((movement) => {
    // 1.1 (K1) and A1: the paper fallback reads the one current legal position, as every screen does.
    const legal = currentLegalPosition(movement);
    return {
      movementId: movement.id,
      person: identify(movement),
      form: legal.form ? legalFormName(legal.form) : "",
      legalStatus: movement.legalStatus,
      madeAt: finiteOrNull(movement.formedAt),
      receivedAt: finiteOrNull(movement.legalFormReceivedAt),
      // M17 (10 Nov 2026): a form recorded as ended shows "Recorded as ended", never its old typed end.
      typedExpiryAt: legal.ended ? null : finiteOrNull(legal.dueAt),
      ...(legal.ended ? { formEnded: true as const } : {}),
    };
  });

  return {
    generatedAt: now,
    wards,
    totals,
    edQueue,
    pendingMoves: [...notPulled, ...movesWithBed],
    acceptedInEd: acceptedNotPulledInEd(accepted).length,
    legalForms,
    leftEd: edJourneys.length - stillInEd.length,
    ...(outage && notCaughtUp.length > 0 ? { outage: { from: outage.from, to: outage.to, notCaughtUp } } : {}),
  };
}

/** The note beside the ED queue for open ED movements that have left the department, or null. */
export function leftEdNote(leftEd: number): string | null {
  if (leftEd <= 0) return null;
  return `${leftEd} more open ED ${leftEd === 1 ? "movement is" : "movements are"} in transit or ${leftEd === 1 ? "has" : "have"} a recorded departure.`;
}

/** N-06: the note beside the ED queue for people accepted with no bed pulled, or null. */
export function acceptedInEdNote(count = 0): string | null {
  if (count <= 0) return null;
  return `${count} more ${count === 1 ? "person is" : "people are"} accepted, bed not pulled. See Pending movements.`;
}

/**
 * The last pack taken in this tab, held in memory only (D-18): it survives moving between screens
 * and is gone on reload. Nothing is written to browser storage.
 */
let lastPack: DowntimePack | null = null;
/** The world generation the pack was taken in. A reset or scenario switch makes any pack stale. */
let packGeneration: number | null = null;
/** An opaque, in-memory session/access boundary. Revoked owners cannot write late snapshots. */
export type DowntimePackOwner = { active: boolean; ready?: boolean };
let packOwner: DowntimePackOwner | null = null;
/**
 * The pack whose print window was last opened, or whose "ready" prompt was put aside. Compared by
 * identity, so a new pack prompts again. Memory only, like the pack (D-18).
 */
let handledPack: DowntimePack | null = null;
/**
 * Item 14 (30 Nov 2026 rulings, R9): the pack whose print window was opened. Unlike `handledPack`,
 * a silent opening pack or a put-aside prompt does not count. Memory only, like the pack (D-18).
 */
let printedPack: DowntimePack | null = null;
const listeners = new Set<() => void>();

function notify(): void {
  for (const listener of listeners) listener();
}

export function rememberDowntimePack(
  pack: DowntimePack,
  worldGeneration: number | null = null,
  owner: DowntimePackOwner | null = null,
): void {
  if (typeof window === "undefined") return; // never hold a pack in the server process
  if (owner?.active === false || owner?.ready === false) return;
  // A pack taken online is kept: an offline one never replaces it (owner, 22 Oct 2026).
  const held = lastDowntimePack(owner, worldGeneration ?? undefined);
  if (pack.offline && held !== null && held.offline === undefined) return;
  if (lastPack !== pack) handledPack = null;
  lastPack = pack;
  packGeneration = worldGeneration;
  packOwner = owner;
  notify();
}

/**
 * When this tab last saw the browser online, in world time, and in which world generation. Memory
 * only (D-18). Codex on #551: a sync belongs to its world and session, so a reset or scenario switch
 * (new generation) or a forgotten pack (session end, restore) leaves it unrecorded rather than
 * carrying an older, or after a clock reset a future, time onto the next offline pack.
 */
let lastSync: { at: Instant; worldGeneration: number | null } | null = null;
export function noteDowntimeSync(now: Instant, worldGeneration: number | null = null): void {
  lastSync = { at: now, worldGeneration };
}
export function lastDowntimeSyncAt(worldGeneration: number | null = null, now?: Instant): Instant | null {
  if (lastSync === null || lastSync.worldGeneration !== worldGeneration) return null;
  if (now !== undefined && lastSync.at > now) return null;
  return lastSync.at;
}

/** True when the remembered pack was taken in another world generation (a reset or scenario switch). */
function downtimePackIsStale(worldGeneration: number): boolean {
  return lastPack !== null && packGeneration !== null && packGeneration !== worldGeneration;
}

export function lastDowntimePack(owner?: DowntimePackOwner | null, worldGeneration?: number): DowntimePack | null {
  if (packOwner?.active === false || owner?.active === false) return null;
  if (owner !== undefined && owner !== packOwner) return null;
  if (worldGeneration !== undefined && downtimePackIsStale(worldGeneration)) return null;
  return lastPack;
}

/**
 * The print window was opened for this pack (to print it or save it as a PDF), or its prompt was
 * put aside, so the shell stops offering it until the next pack. Ignored for a pack no longer held.
 */
export function markDowntimePackHandled(pack: DowntimePack): void {
  if (pack !== lastPack || handledPack === pack) return;
  handledPack = pack;
  notify();
}

/** Item 14: the print window was opened for this pack (the Print button or the browser's own menu). */
export function markDowntimePackPrinted(pack: DowntimePack): void {
  if (pack !== lastPack || printedPack === pack) return;
  printedPack = pack;
  notify();
}

/** Item 14: whether a pack is held in this tab whose print window has never been opened. */
export function heldDowntimePackUnprinted(owner?: DowntimePackOwner | null, worldGeneration?: number): boolean {
  const pack = lastDowntimePack(owner, worldGeneration);
  return pack !== null && printedPack !== pack;
}

export function downtimePackHandled(pack: DowntimePack): boolean {
  return handledPack === pack;
}

/** For `useSyncExternalStore`: the screen re-renders when a pack is remembered or forgotten. */
export function subscribeDowntimePack(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Forget the remembered pack and tell any open screen, which then takes a fresh one. Called when a
 * saved session is restored (the seed's pack no longer describes the world) and by tests.
 */
export function forgetDowntimePack(owner?: DowntimePackOwner | null): void {
  // An exiting boundary must not erase a fresh snapshot already taken by its replacement.
  if (owner !== undefined && owner !== packOwner) return;
  lastPack = null;
  packGeneration = null;
  packOwner = null;
  handledPack = null;
  printedPack = null;
  // A session end or restore replaces the records, so their last sync no longer describes them.
  if (owner === undefined) lastSync = null;
  notify();
}
// The pack lists one account's patients, so a session ending forgets it (Codex review on PR #487).
onWardSessionEnd(() => forgetDowntimePack());
