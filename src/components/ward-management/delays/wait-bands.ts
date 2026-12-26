import { causeTitle } from "./delays-board-parts";
import { originLabel } from "./delays-board-rows";
import type { DelayCause, DelayGroup } from "./delays-derivations";
import type { BoardRow } from "./delays-board-model";
import type { Movement } from "@/components/ward-management/ward-model";
import { allEmergencyDepartments, edShortName } from "@/components/ward-management/ward-sites";
import { isEdInTransit, notWaitingParts, waitingSplit } from "@/components/ward-management/ward-shared-figures";
import {
  ED_SEVERE_PRESSURE_WAIT_MINUTES,
  LONG_WAIT_MINUTES,
  LONG_WAIT_TEXT,
} from "@/components/ward-management/ward-operational-defaults";

export type WaitBandId = "no_arrival" | "over24" | "over8" | "under8" | "transit";
/**
 * Longest wait, grouped. People in transit from ED have their own group, with the same
 * definition as the headline count. The remaining bands keep their existing order and limits.
 */
export const WAIT_BANDS: readonly {
  id: WaitBandId;
  title: string;
  /** Audit two #51 (P14): empty, as the list head already says "Longest wait first". */
  note: string;
  tone: "danger" | "warning" | undefined;
  limit: number;
  test: (row: Pick<BoardRow, "movement" | "waited" | "arrivalNotRecorded">) => boolean;
}[] = [
  {
    // R2-10-04 (Josh, 26 Dec 2026): an unknown wait goes at the top, never folded with the shortest waits.
    id: "no_arrival",
    title: "Arrival time not recorded",
    note: "",
    tone: undefined,
    limit: Number.POSITIVE_INFINITY,
    test: (row) => !isEdInTransit(row.movement) && row.arrivalNotRecorded === true,
  },
  {
    id: "over24",
    // Time audit T8: from the long-wait value and its words, never a typed 24 * 60.
    title: LONG_WAIT_TEXT.charAt(0).toUpperCase() + LONG_WAIT_TEXT.slice(1),
    // D-122 (Josh, 10 Nov 2026): no "past the access target" here, as that target is a setting and this band is fixed.
    note: "",
    // D-24, restored by D-194 (Josh, 13 Nov 2026): a wait past 24 hours is plain, like the other groups.
    tone: undefined,
    limit: Number.POSITIVE_INFINITY,
    test: (row) => !isEdInTransit(row.movement) && row.waited >= LONG_WAIT_MINUTES,
  },
  {
    id: "over8",
    title: `${ED_SEVERE_PRESSURE_WAIT_MINUTES / 60} to ${LONG_WAIT_MINUTES / 60} hours`,
    note: "",
    // Q15 (26 Dec 2026): waits have no colour, this band's included.
    tone: undefined,
    limit: 4,
    test: (row) =>
      !isEdInTransit(row.movement) && row.waited >= ED_SEVERE_PRESSURE_WAIT_MINUTES && row.waited < LONG_WAIT_MINUTES,
  },
  {
    id: "under8",
    title: `Under ${ED_SEVERE_PRESSURE_WAIT_MINUTES / 60} hours`,
    note: "",
    tone: undefined,
    limit: 0,
    test: (row) =>
      !isEdInTransit(row.movement) && row.arrivalNotRecorded !== true && row.waited < ED_SEVERE_PRESSURE_WAIT_MINUTES,
  },
  {
    id: "transit",
    title: "In transit",
    note: "",
    tone: undefined,
    limit: Number.POSITIVE_INFINITY,
    test: (row) => isEdInTransit(row.movement),
  },
];

/** REG-87: a whole list this short opens every group, so nobody is left behind a folded heading. */
export const SHORT_LIST_PEOPLE = 10;

/** "ARM ED" rather than the department's full name, which pushed each row to three lines. */
export function originCode(movement: Movement): string {
  const ed = movement.originEdId
    ? allEmergencyDepartments().find((candidate) => candidate.id === movement.originEdId)
    : undefined;
  return ed ? edShortName(ed) || originLabel(movement) : originLabel(movement);
}

/** "1 h": item 47 (30 Nov 2026 rulings) puts one duration format in sentences, replacing the closed-up
 *  "1h" of 30 Oct 2026. */
export function windowText(minutes: number): string {
  return minutes % 60 === 0 ? `${minutes / 60} h` : `${minutes} min`;
}

/**
 * The blocker titles on this page. The "due soon" form group's real title reads "Form due time (as
 * written) running out"; Josh (30 Oct 2026) renamed it here, keeping "as typed" beside legal times.
 * Its people are those whose typed time falls within the urgent window (a setting, so the title names
 * no hours); a passed time moves the person to the "Form time passed" group above it.
 */
export function waitingCauseTitle(cause: DelayCause): string {
  return cause === "legal_expiring" ? "Form ending soon" : causeTitle(cause);
}

/** The groups with this page's titles. */
export function retitledGroups(groups: DelayGroup[]): DelayGroup[] {
  return groups.map((group) =>
    group.cause === "legal_expiring" ? { ...group, title: waitingCauseTitle(group.cause) } : group,
  );
}

/**
 * Time bands also hold ward and community rows. Name these separately from people in ED.
 */
export function bandIncludes(list: readonly BoardRow[]): string | undefined {
  const notInEd = notWaitingParts(waitingSplit(list.map((row) => row.movement)));
  return notInEd.length > 0 ? `includes ${notInEd.join(", ")}` : undefined;
}
