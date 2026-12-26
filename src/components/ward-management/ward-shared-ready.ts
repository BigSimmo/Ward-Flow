import type { Admission } from "@/components/ward-management/ward-admissions";
import { bedsPendingPreparation } from "@/components/ward-management/ward-bed-availability";
import { lockedBedsFree, openBedsFree } from "@/components/ward-management/ward-bed-designation";
import type { BedRelease, Movement, ReadyCounts, Unit } from "@/components/ward-management/ward-model";
import {
  numberedReservationBeds,
  type ReservationReferral as BaseReservationReferral,
} from "@/components/ward-management/ward-movement-bed-hold";
import { pulledBedAvailability } from "@/components/ward-management/ward-ready-beds";

/**
 * H7 (mechanics and clock audit, 14 Nov 2026; D-210 (Josh, 14 Nov 2026)): THE ONE READY COUNT.
 *
 * Capacity, Home, the nav and the pull gate already shared one Ready: the ward's own figures, less
 * pulls made since the last count, named holds and beds still being made ready. The fit check
 * (`referralEligibility`) kept a private figure, `min(allocatable, empty)` alone, so the Place tab
 * read "Fits, bed ready" while Capacity showed 0 Ready and the pull was refused. This module holds
 * the partition `bedStates` prints, in a file that imports nothing from the derivations or the
 * reducer, so the engine, the bed boxes and every fit list read the same arithmetic.
 *
 * Matching itself never imports this file (spec D15: no code reachable from `ward-eligibility.ts`
 * or `ward-referrals.ts` reads the release model). A caller builds a lookup here and hands matching
 * a plain number per ward (`ReadyBedsLookup`).
 */

/** A named hold as the bed counts read it: a journey, a referral, or one ward's inbox entry. */
export type ReadyHold = BaseReservationReferral | Movement;

/**
 * The Ready partition: Ready (offered, empty, not pulled, not named for anyone, not being made
 * ready); runtime pulls taken out of the ward's raw unoffered remainder (`pulledFromEmpty`) and out
 * of the offered figure (`pulledFromAvailable`); seeded pulled stays, which sit in occupancy
 * (`seededPulled`); named holds and how many came off the offered figure; and released beds still
 * being made ready, taken off what was left (D-179 item 8).
 */
export type ReadyPartition = ReadyCounts;

/** What `except` leaves out: the journey or referral about to use its own hold. */
export type ReadyExcept = { movementId?: string; referralId?: string };

/**
 * The Ready partition for one ward. `bedStates` builds its five boxes from this, and
 * `sharedReadyLookup` hands its `ready` to the fit checks, so the two can never disagree.
 */
export function readyPartition(
  unit: Unit,
  admissions: readonly Admission[],
  bedReleases: readonly BedRelease[],
  holds: readonly ReadyHold[],
  except: ReadyExcept = {},
): ReadyPartition {
  // Josh, 14 Nov 2026 (RV2-17): a ward outside this desk's records carries its partition, worked
  // out from the whole workspace by the same arithmetic below, so every desk reads the same Ready.
  // A caller that passes no holds (occupancy) reads the stays-only partition, as it would in view.
  if (unit.readyOutOfView) {
    const cached =
      holds.length === 0 && unit.readyOutOfViewStaysOnly ? unit.readyOutOfViewStaysOnly : unit.readyOutOfView;
    return { ...cached };
  }
  let livePulled = 0;
  let seededPulled = 0;
  for (const admission of admissions) {
    if (admission.unitId !== unit.id || admission.state !== "pulled") continue;
    if (admission.movementId === null) seededPulled += 1;
    else livePulled += 1;
  }
  const { ready, pulledFromEmpty, pulledFromAvailable } = pulledBedAvailability(unit, livePulled);
  const movements = holds.filter((row): row is Movement => "stage" in row);
  const others = holds.filter((row): row is BaseReservationReferral => !("stage" in row));
  const named = numberedReservationBeds(unit, admissions, movements, others, except).size;
  const namedFromReady = Math.min(named, ready);
  // D-179 item 8: a bed still being made ready is not Ready. Named holds and pulls are taken off
  // the clean beds first, so a bed already pulled is never also counted as being made ready.
  const offered = ready - namedFromReady;
  const beingMadeReady = Math.min(bedsPendingPreparation(unit.id, [...bedReleases]), offered);
  return {
    ready: offered - beingMadeReady,
    pulledFromEmpty,
    pulledFromAvailable,
    seededPulled,
    named,
    namedFromReady,
    beingMadeReady,
  };
}

/**
 * P-212, D-115: how many of a ward's `ready` beds are locked, and how many open. A bed named for an
 * incoming patient comes off its own kind first, so a promised locked bed is never "locked and ready".
 */
export function readyBedKinds(
  unit: Unit,
  admissions: readonly Admission[],
  holds: readonly ReadyHold[],
  ready: number,
): { locked: number; open: number } {
  const movements = holds.filter((row): row is Movement => "stage" in row);
  const others = holds.filter((row): row is BaseReservationReferral => !("stage" in row));
  const held = [...numberedReservationBeds(unit, admissions, movements, others).values()];
  const heldLocked = held.filter((kind) => kind === "locked").length;
  return {
    locked: Math.min(ready, Math.max(0, lockedBedsFree(unit) - heldLocked)),
    open: Math.min(ready, Math.max(0, openBedsFree(unit) - (held.length - heldLocked))),
  };
}

/** The Ready this ward would show if its offered count (`allocatable`) were `offered`. */
export function readyIfOffered(
  unit: Unit,
  admissions: readonly Admission[],
  bedReleases: readonly BedRelease[],
  holds: readonly ReadyHold[],
  offered: number,
): number {
  const next = { ...unit, allocatable: { ...unit.allocatable, value: offered } };
  return readyPartition(next, admissions, bedReleases, holds).ready;
}

/**
 * D-496 item 3 (Josh, 26 Dec 2026, "Ready right now"): a ward confirms its Ready figure, but the
 * record keeps the offered count, which also holds beds being made ready, named or closed by number.
 * This gives the offered count to save for a typed Ready, adding those beds back. The Ready already
 * shown gives back the count on record, so confirming it changes nothing. Read through
 * `readyPartition`, never its own sum: up to the first count that shows `ready`, down to the last.
 */
export function offeredForReady(
  unit: Unit,
  admissions: readonly Admission[],
  bedReleases: readonly BedRelease[],
  holds: readonly ReadyHold[],
  ready: number,
): number {
  const current = unit.allocatable.value;
  if (ready === readyIfOffered(unit, admissions, bedReleases, holds, current)) return current;
  // A ward closed to admissions shows 0 whatever it offers, so its count is read as if it were open.
  const open = { ...unit, isClosed: false };
  const readyAt = (offered: number) => readyIfOffered(open, admissions, bedReleases, holds, offered);
  const base = readyAt(current);
  let offered = current;
  if (ready > base) {
    while (offered < unit.beds && readyAt(offered) < ready) offered += 1;
    // More than the feed says are empty: the ward's word still stands, as it always has.
    return readyAt(offered) < ready ? Math.min(unit.beds, current + ready - base) : offered;
  }
  while (offered > 0 && readyAt(offered) > ready) offered -= 1;
  return offered;
}

/** The records the shared Ready reads, as the provider and the engine state both hold them. */
export type ReadyBedsSource = {
  readonly admissions: readonly Admission[];
  readonly bedReleases: readonly BedRelease[];
  readonly movements: readonly Movement[];
  readonly referrals: readonly BaseReservationReferral[];
};

/**
 * H7: the shared Ready per ward, for the fit checks. Every journey and referral counts as a named
 * hold (`networkNamedHolds`), except the one `except` names, so a referral being accepted again is
 * never counted against its own held bed.
 */
export function sharedReadyLookup(source: ReadyBedsSource, except: ReadyExcept = {}): (unit: Unit) => number {
  const holds: ReadyHold[] = [...source.movements, ...source.referrals];
  return (unit: Unit) => readyPartition(unit, source.admissions, source.bedReleases, holds, except).ready;
}
