import { byServiceThenName } from "../ward-derivations-shortlist";
import type { Unit } from "../ward-model";
import { activeClosedBeds } from "../ward-ready-beds";

/** One ward with beds that exist but are closed because there are not the staff for them (FR-11). */
export type StaffingClosure = {
  unitId: string;
  wardName: string;
  /** The whole ward is closed to admissions for staffing. */
  wholeWard: boolean;
  /** The beds closed one by one for staffing, by number. */
  bedNumbers: readonly number[];
};

/** Display only: nothing here changes a count, a rule or what a ward can offer. */
export function staffingClosure(unit: Unit): StaffingClosure | null {
  const wholeWard = unit.isClosed === true && unit.admissionsClosure?.reason === "staffing";
  const bedNumbers = activeClosedBeds(unit)
    .filter((mark) => mark.reason === "staffing")
    .map((mark) => mark.bedNumber)
    .sort((a, b) => a - b);
  return wholeWard || bedNumbers.length > 0 ? { unitId: unit.id, wardName: unit.name, wholeWard, bedNumbers } : null;
}

/** Every ward closed, or with beds closed, for staffing, in the one neutral ward order. */
export function staffingClosures(units: readonly Unit[]): StaffingClosure[] {
  return [...units].sort(byServiceThenName).flatMap((unit) => staffingClosure(unit) ?? []);
}

/** "Ward closed to admissions for staffing · Beds 3 and 7 closed for staffing". */
export function staffingClosureText({ wholeWard, bedNumbers }: StaffingClosure): string {
  const beds =
    bedNumbers.length === 0
      ? ""
      : bedNumbers.length === 1
        ? `Bed ${bedNumbers[0]} closed for staffing`
        : `Beds ${bedNumbers.slice(0, -1).join(", ")} and ${bedNumbers.at(-1)} closed for staffing`;
  return [wholeWard ? "Ward closed to admissions for staffing" : "", beds].filter(Boolean).join(" · ");
}
