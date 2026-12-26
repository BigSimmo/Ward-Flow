/**
 * Rows for a count breakdown (feature plan item 5), built from the very list a figure counts. Pure.
 * Each builder keeps every item it is given, in the order given, so the rows add up to the figure;
 * nothing here filters, ranks or reorders anybody (D-71).
 */
import { durMinutes } from "@/components/wf";
import { isBedCountStale } from "@/components/ward-management/ward-clinical-values";
import { formatInstantWithDay, type Instant } from "@/components/ward-management/ward-clock";
import type { BedRelease, LeaveBed, Movement, Unit } from "@/components/ward-management/ward-model";
import { ED_ARRIVAL_NOT_RECORDED, minutesInEd } from "@/components/ward-management/ward-shared-figures";
import { edById, siteByCode } from "@/components/ward-management/ward-sites";
import { movementHref, wardBoardHref } from "@/components/ward-management/shell/ward-facade";

import type { BreakdownRow } from "./count-breakdown-model";

/** A person's name as a list shows it (D-83: formal name), and their patient id when linked. */
/** The person a row names, and the address of their page when the caller may link to it. */
export type BreakdownPerson = { name: string; href?: string };

/** One row per movement, opening the movement's record. */
export function movementBreakdownRows(
  movements: readonly Movement[],
  personOf: (movement: Movement) => BreakdownPerson,
  now: Instant,
  canOpen: (href: string) => boolean = () => true,
): BreakdownRow[] {
  return movements.map((movement) => {
    const ed = edById(movement.originEdId);
    const href = movementHref(movement.id);
    const inEd = minutesInEd(movement, now);
    // Item 2 (30 Nov 2026 rulings): the row says so when no ED arrival time is recorded.
    const parts = [ed?.name, inEd === undefined ? ED_ARRIVAL_NOT_RECORDED : `open ${durMinutes(inEd)}`].filter(Boolean);
    return {
      id: movement.id,
      label: personOf(movement).name,
      detail: parts.join(" · "),
      href: canOpen(href) ? href : undefined,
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
 * the list, so the list still adds up to the figure on its own.
 */
export type BreakdownFact = { id: string; label: string; value: number };

/**
 * Audit two #91 (T11, P65): the split a first figure used to carry on the screen ("45 Waiting,
 * 8 In transit" on Home's ED band, "8 waiting, 1 in transit" on the ED board) moves into that
 * figure's breakdown, as two fact lines above its movement list. The counts are the caller's own;
 * nothing here counts again. Both lines always show, so the split reads the same at zero.
 */
export function waitingTransitFacts(counts: { waiting: number; inTransit: number }): BreakdownFact[] {
  return [
    { id: "waiting", label: "Waiting", value: counts.waiting },
    { id: "in-transit", label: "In transit", value: counts.inTransit },
  ];
}

/**
 * FLOW-1: a figure that counts accepted, bed-not-pulled patients (no movement yet) lists one fewer
 * row than its number; this fact line says how many, so the rows and the figure still add up.
 */
export function acceptedNotPulledFacts(count: number): BreakdownFact[] {
  return count > 0
    ? [{ id: "accepted-not-pulled", label: "Accepted, bed not pulled (pull from Home)", value: count }]
    : [];
}
