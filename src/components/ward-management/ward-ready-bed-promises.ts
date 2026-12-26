import type { Movement, ReadyCounts, Referral, Unit } from "@/components/ward-management/ward-model";
import { boundedBedAvailability } from "@/components/ward-management/ward-ready-beds";

/*
 * Audit 2 E-07 (Josh, decision 3, 20 Oct 2026; built 24 Oct as a warning). Josh, 26 Oct 2026
 * (Part A 6, audit CS3-14): it stays a warning, never a refusal. A ward's yes uses up one of its
 * Ready beds. Ready (`min(allocatable, empty)`)
 * already nets out pulled beds, because `PULL_PATIENT` lowers `allocatable`. An acceptance changes
 * no figure, so this counts the yeses the ward's own numbers cannot see yet, and the accept screens
 * say so before a person says yes again. It reports a count; it never refuses, picks a ward or
 * ranks a patient.
 */

/** Stages at which the bed is already reserved and so already subtracted from `allocatable`. */
const RESERVED_STAGES = new Set<Movement["stage"]>(["pulled", "handover_ready", "moving", "arrived"]);

/**
 * `acceptedReferralIds` are the front-door referrals this ward has said yes to. A ward-only screen
 * passes them from its own inbox entries, never the full referral list (FD-23).
 */
type PromiseSources = {
  readonly movements: readonly Movement[];
  readonly acceptedReferralIds: readonly string[];
};

/** Referrals with a live yes from this ward, for screens allowed to read every referral. */
export function acceptedReferralIdsAt(referrals: readonly Referral[], unitId: string): string[] {
  return referrals
    .filter((referral) =>
      referral.destinations.some(
        (arm) => arm.state === "accepted" && arm.withdrawnAt === undefined && arm.acceptedUnitId === unitId,
      ),
    )
    .map((referral) => referral.id);
}

/** What is being accepted now, so it is not counted against itself. */
export type ReadyBedPromiseSubject = { referralId?: string; movementId?: string };

/**
 * Yeses this ward has given that have not yet reserved a bed: open movements accepted here and not
 * yet pulled (`pullExpiresAt` marks a pull that has since stepped back, still reserved), and
 * front-door referrals accepted here that no movement has started from.
 */
export function readyBedsPromised(sources: PromiseSources, unitId: string, subject: ReadyBedPromiseSubject): number {
  const movements = sources.movements.filter(
    (movement) =>
      movement.id !== subject.movementId &&
      movement.acceptedUnitId === unitId &&
      !movement.closure &&
      !RESERVED_STAGES.has(movement.stage) &&
      movement.pullExpiresAt === undefined,
  ).length;
  const referrals = sources.acceptedReferralIds.filter(
    (id) => id !== subject.referralId && !sources.movements.some((movement) => movement.referralId === id),
  ).length;
  return movements + referrals;
}

/** REG-292: everyone the ward this person is going to has said yes to and not yet pulled, this person included. */
export function acceptedAtSameWard(
  movement: Pick<Movement, "acceptedUnitId">,
  movements: readonly Movement[],
  referrals: readonly Referral[],
): number | undefined {
  const unitId = movement.acceptedUnitId;
  if (unitId === undefined) return undefined;
  return readyBedsPromised({ movements, acceptedReferralIds: acceptedReferralIdsAt(referrals, unitId) }, unitId, {});
}

/**
 * Ready beds and the yeses already counting on them, when the yeses use them all up. `undefined`
 * when a bed is still free for this acceptance, or when Ready is 0 (the screens already say there
 * is no bed then).
 *
 * R2-4-2, D-179 item 8: `shared` is the ward's Ready partition (`readyPartition`), so the sentence
 * prints the Ready every screen prints. A yes that already names a bed is off Ready and still in the
 * promised count, so that bed is added back before the two are compared. Left out, the ward's own two
 * figures are read: only for a caller that holds no bed records.
 */
export function readyBedsAllPromised(
  sources: PromiseSources,
  unit: Unit,
  subject: ReadyBedPromiseSubject,
  shared?: Pick<ReadyCounts, "ready" | "namedFromReady">,
): { ready: number; promised: number } | undefined {
  const { available } = boundedBedAvailability(unit);
  if (available === 0) return undefined;
  const { ready, namedFromReady } = shared ?? { ready: available, namedFromReady: 0 };
  const promised = readyBedsPromised(sources, unit.id, subject);
  return promised > 0 && promised >= ready + namedFromReady ? { ready, promised } : undefined;
}

/** The warning the accept screens show. */
export function readyBedsPromisedSentence(unitName: string, figures: { ready: number; promised: number }): string {
  const beds = `${figures.ready} Ready ${figures.ready === 1 ? "bed" : "beds"}`;
  const yeses = `${figures.promised} ${figures.promised === 1 ? "patient" : "patients"}`;
  return `${unitName} has ${beds} and has already said yes to ${yeses} waiting for one.`;
}
