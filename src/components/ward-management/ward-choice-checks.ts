/**
 * What a sender is told when choosing a ward (clinical sitting 26 Dec 2026, Q27b, Q27d and P6).
 * One rule for the referral form, the engine and every list that names a ward.
 *
 * - A ward for the other sex: warn, and a reason is needed (Q27b). The ward's own rule is unchanged.
 * - A ward off the authorised register for an involuntary person: a reason is needed before real data
 *   (P6, D-313 item 1). The demo keeps only its label (D-209 item 9).
 * - A locked ward for a voluntary person: a reminder only, never a reason (Q27d, D-228).
 */
import { unitAuthorisation, authorisationValue } from "@/components/ward-management/ward-authorisation";
import {
  lockedForOpenBedNeed,
  unitHasLockedBeds,
  unitHasOpenBeds,
} from "@/components/ward-management/ward-bed-designation";
import {
  OTHER_SEX_WARD_REASONS,
  UNAUTHORISED_WARD_REASONS,
  type OtherSexWardReason,
  type UnauthorisedWardReason,
} from "@/components/ward-management/ward-clinical-reasons";
import type { Unit, WardReferralDestination } from "@/components/ward-management/ward-model";

/** The app holds made-up data only. Turning this on needs the pre-pilot sign-off (D-313). */
export const HOLDS_REAL_DATA: boolean = false;

/** The reasons kept on one ward's request. Each is absent when it was not needed. */
export type WardChoiceReasons = { otherSex?: OtherSexWardReason; notAuthorised?: UnauthorisedWardReason };

export type WardChoiceCheck = {
  kind: keyof WardChoiceReasons;
  title: string;
  reasons: readonly string[];
};

type Needs = Pick<WardReferralDestination, "sex" | "gender" | "involuntaryBedNeeded">;

/** Female or male as recorded: gender first, then sex only when no gender is recorded. */
function recordedBinary(needs: Pick<Needs, "sex" | "gender">): "Female" | "Male" | undefined {
  const word = needs.gender ?? needs.sex;
  return word === "Female" || word === "Male" ? word : undefined;
}

/** Q27b: a single-sex ward that names the other sex from the one recorded. */
export function wardIsForOtherSex(unit: Pick<Unit, "sexDesignation">, needs: Pick<Needs, "sex" | "gender">): boolean {
  const recorded = recordedBinary(needs);
  if (recorded === undefined || unit.sexDesignation === "Undesignated") return false;
  return unit.sexDesignation !== `${recorded} only`;
}

/** The checks on one chosen ward that need a reason before the referral can be sent. */
export function wardChoiceChecks(unit: Unit, needs: Needs, realData: boolean = HOLDS_REAL_DATA): WardChoiceCheck[] {
  const checks: WardChoiceCheck[] = [];
  if (wardIsForOtherSex(unit, needs))
    checks.push({
      kind: "otherSex",
      title: unit.sexDesignation === "Female only" ? "Female-only ward" : "Male-only ward",
      reasons: OTHER_SEX_WARD_REASONS,
    });
  if (realData && needs.involuntaryBedNeeded && unitAuthorisation(unit) === "not_on_register")
    checks.push({ kind: "notAuthorised", title: authorisationValue(unit), reasons: UNAUTHORISED_WARD_REASONS });
  return checks;
}

/** True when every check on this ward has a listed reason. */
export function wardChoiceAnswered(checks: readonly WardChoiceCheck[], given: WardChoiceReasons | undefined): boolean {
  return checks.every((check) => check.reasons.includes(given?.[check.kind] ?? ""));
}

/** Only the reasons this ward still needs, so an answer to an earlier need is never sent. */
export function neededWardChoiceReasons(
  checks: readonly WardChoiceCheck[],
  given: WardChoiceReasons | undefined,
): WardChoiceReasons | undefined {
  const entries = checks.flatMap(({ kind }) => (given?.[kind] ? [[kind, given[kind]] as const] : []));
  return entries.length ? (Object.fromEntries(entries) as WardChoiceReasons) : undefined;
}

/** A stored or sent value: listed reasons under known names only. Never typed text. */
export function isWardChoiceReasons(value: unknown): value is WardChoiceReasons {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  return Object.entries(value).every(
    ([key, reason]) =>
      (key === "otherSex" && (OTHER_SEX_WARD_REASONS as readonly unknown[]).includes(reason)) ||
      (key === "notAuthorised" && (UNAUTHORISED_WARD_REASONS as readonly unknown[]).includes(reason)),
  );
}

/** "Reason for a ward for the other sex: ...", for the desks that read the referral. */
export function wardChoiceReasonLines(given: WardChoiceReasons | undefined): { label: string; reason: string }[] {
  return [
    ...(given?.otherSex ? [{ label: "Reason, ward for the other sex", reason: given.otherSex }] : []),
    ...(given?.notAuthorised ? [{ label: "Reason, ward not on the register", reason: given.notAuthorised }] : []),
  ];
}

export function wardChoiceReasonNeeded(wardName: string): string {
  return `Give a reason for ${wardName} to send.`;
}

/** Q27d: the reminder beside a chosen ward. Any ward with a locked bed, as `restrictionNotice` reads it. */
export const LOCKED_VOLUNTARY_TITLE = "Locked ward, voluntary person.";
export const LOCKED_VOLUNTARY_NOTE = "Reminder only, no reason needed.";
export function lockedWardReminder(legalStatus: string | undefined, unit: Unit): boolean {
  return legalStatus === "Voluntary" && unitHasLockedBeds(unit);
}

/** Q27d: the one "Locked" label for every list of wards (D-228: only a ward whose every bed is locked). */
export const LOCKED_WARD_LABEL = "Locked";
export function readsLocked(person: { security?: string; legalStatus?: string }, unit: Unit): boolean {
  return lockedForOpenBedNeed(person, unit) || (person.legalStatus === "Voluntary" && !unitHasOpenBeds(unit));
}
