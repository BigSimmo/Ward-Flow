/**
 * Rows for a count breakdown (feature plan item 5), built from the very list a figure counts. Pure.
 * Each builder keeps every item it is given, so the rows add up to the figure. People in an ED are
 * listed by recorded wait, longest first (D-71: wait order only); every other list keeps its order.
 */
import type { AcceptedAwaitingPull } from "@/components/ward-management/ward-accepted-awaiting-pull";
import { isBedCountStale } from "@/components/ward-management/ward-clinical-values";
import { formatInstantWithDay, splitDuration, type Instant } from "@/components/ward-management/ward-clock";
import type { BedRelease, LeaveBed, Movement, Unit } from "@/components/ward-management/ward-model";
import { ED_ARRIVAL_NOT_RECORDED, minutesInEdToDeparture } from "@/components/ward-management/ward-shared-figures";
import { edById, siteByCode } from "@/components/ward-management/ward-sites";
import { movementHref, wardBoardHref } from "@/components/ward-management/shell/ward-facade";

import type { BreakdownRow } from "./count-breakdown-model";

/** A person's name as a list shows it (D-83: formal name), and their patient id when linked. */
/** The person a row names, and the address of their page when the caller may link to it. */
export type BreakdownPerson = { name: string; href?: string; umrn?: string };

/**
 * One row per movement, longest ED wait first (nobody's arrival recorded: last), opening the
 * movement's record. The ED is named only when the list holds more than one.
 */
export function movementBreakdownRows(
  movements: readonly Movement[],
  personOf: (movement: Movement) => BreakdownPerson,
  now: Instant,
  canOpen: (href: string) => boolean = () => true,
): BreakdownRow[] {
  const oneEd = new Set(movements.map((movement) => movement.originEdId)).size === 1;
  const waits = movements.map((movement) => ({ movement, inEd: minutesInEdToDeparture(movement, now) }));
  waits.sort((a, b) => (b.inEd ?? -1) - (a.inEd ?? -1));
  return waits.map(({ movement, inEd }) => {
    const person = personOf(movement);
    const href = movementHref(movement.id);
    // Item 2 (30 Nov 2026 rulings): the row says so when no ED arrival time is recorded.
    const parts = [
      person.umrn,
      oneEd ? undefined : edById(movement.originEdId)?.name,
      inEd === undefined ? ED_ARRIVAL_NOT_RECORDED : splitDuration(inEd),
    ].filter(Boolean);
    return {
      id: movement.id,
      label: person.name,
      detail: parts.join(" · "),
      href: canOpen(href) ? href : undefined,
    };
  });
}

/** FLOW-1: one row per person a ward accepted whose bed is not pulled, opening their page. */
export function acceptedNotPulledRows(
  accepted: readonly AcceptedAwaitingPull[],
  personOf: (item: AcceptedAwaitingPull) => BreakdownPerson,
  canOpen: (href: string) => boolean = () => true,
): BreakdownRow[] {
  return accepted.map((item) => {
    const { name, umrn, href } = personOf(item);
    return {
      id: item.referral.id,
      label: name,
      detail: [umrn, `accepted by ${item.unitName}`].filter(Boolean).join(" · "),
      href: href && canOpen(href) ? href : undefined,
    };
  });
}

/** One row per ward holding ready beds, with its count, opening the ward's bed board. */
export function wardReadyBreakdownRows(
  wards: readonly { unit: Unit; ready: number }[],
  canOpen: (href: string) => boolean = () => true,
): BreakdownRow[] {
  return wards
    .filter((ward) => ward.ready > 0)
    .map(({ unit, ready }) => {
      const href = wardBoardHref(unit.id);
      return {
        id: unit.id,
        label: unit.name,
        detail: siteByCode(unit.siteCode)?.name,
        href: canOpen(href) ? href : undefined,
        count: ready,
      };
    });
}

/** One row per ward with the time it last confirmed its bed count, opening the ward's bed board. */
export function wardConfirmedBreakdownRows(
  units: readonly Unit[],
  now: Instant,
  canOpen: (href: string) => boolean = () => true,
): BreakdownRow[] {
  return units.map((unit) => {
    const href = wardBoardHref(unit.id);
    return {
      id: unit.id,
      label: unit.name,
      detail: siteByCode(unit.siteCode)?.name,
      href: canOpen(href) ? href : undefined,
      time: {
        label: isBedCountStale(unit.allocatable.confirmedAt, now) ? "Out of date" : "Confirmed",
        at: formatInstantWithDay(unit.allocatable.confirmedAt, now),
      },
    };
  });
}

/**
 * One row per stay (an admission, a bed release or a leave bed, by its `admissionId`), naming the
 * person and opening their page when the stay is linked to one.
 */
export function stayBreakdownRows(
  stays: readonly { key: string; admissionId: string; detail?: string }[],
  personOf: (admissionId: string) => BreakdownPerson,
  canOpen: (href: string) => boolean = () => true,
): BreakdownRow[] {
  return stays.map((stay) => {
    const person = personOf(stay.admissionId);
    const href = person.href;
    return {
      id: stay.key,
      label: person.name,
      detail: stay.detail,
      href: href && canOpen(href) ? href : undefined,
    };
  });
}

/** Bed releases as stays. */
export function releaseStays(releases: readonly BedRelease[]) {
  return releases.map((release) => ({ key: release.id, admissionId: release.admissionId }));
}

/** Leave beds as stays. */
export function leaveStays(leave: readonly LeaveBed[]) {
  return leave.map((bed) => ({ key: bed.id, admissionId: bed.admissionId }));
}

/**
 * One fact line above a breakdown's list: a part of the figure and how many it holds. Not a row of
 * the list, so the list still adds up to the figure on its own. A fact with a `note` reads as that
 * sentence under the facts.
 */
export type BreakdownFact = { id: string; label: string; value: number; note?: string };

/**
 * Audit two #91 (T11, P65): the split a first figure used to carry on the screen ("45 Waiting,
 * 8 In transit" on Home's ED band, "8 waiting, 1 in transit" on the ED board) moves into that
 * figure's breakdown, as two fact lines above its movement list. The counts are the caller's own;
 * nothing here counts again. Both lines always show, so the split reads the same at zero.
 */
export function waitingTransitFacts(counts: {
  waiting: number;
  inTransit: number;
  /** FLOW-1: how many of `waiting` are accepted with no bed pulled. */
  acceptedNotPulled?: number;
}): BreakdownFact[] {
  return [
    { id: "waiting", label: "Waiting", value: counts.waiting },
    ...acceptedNotPulledFacts(counts.acceptedNotPulled ?? 0),
    { id: "in-transit", label: "In transit", value: counts.inTransit },
  ];
}

/**
 * FLOW-1: a figure that counts accepted, bed-not-pulled patients (no movement yet) says how many,
 * and where the bed is pulled. The people are listed by `acceptedNotPulledRows`.
 */
function acceptedNotPulledFacts(count: number): BreakdownFact[] {
  return count > 0
    ? [
        {
          id: "accepted-not-pulled",
          label: "Accepted, bed not pulled",
          value: count,
          note: `Includes ${count} accepted, bed not pulled; pull the bed from Home.`,
        },
      ]
    : [];
}

/** FE-14, MR-04: people in the department whose movement has not started. */
export function noMovementYetFacts(noRequest: number, asked: number): BreakdownFact[] {
  return [
    ...(noRequest > 0 ? [{ id: "no-request", label: "In this ED, no bed request yet", value: noRequest }] : []),
    ...(asked > 0 ? [{ id: "asked", label: "Asked for a ward bed, no movement yet", value: asked }] : []),
  ];
}
