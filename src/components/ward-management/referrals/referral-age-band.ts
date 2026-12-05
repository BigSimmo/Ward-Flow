import type { Cohort } from "../ward-model";
import { patientAgeYears } from "../ward-patients";
import {
  OLDER_ADULT_AGE_BAND_FROM_YEARS,
  YOUTH_AGE_BAND_UNDER_YEARS,
  YOUTH_SERVICE_NOTE_UP_TO_YEARS,
} from "../ward-operational-defaults";

/** The soft note for an adult under 25. It never changes the band and never blocks. */
export const YOUTH_UP_TO_24_NOTE = "Youth service may accept up to 24";

/**
 * Finding 36 (Josh, 27 Oct 2026): the referral's age band, prefilled from the date of birth the
 * record holds, read against the demo day. Under 18 is Youth, 18 to 64 is Adult, 65 and over is
 * Older adult. From 18 to 24 the note says a youth service may still accept them. The prefill stays
 * editable and age never blocks. Null when the record holds no usable date of birth, so the band
 * then opens blank.
 *
 * Uses the same bands as `patientCohort` (`ward-patients.ts`).
 */
export function referralAgeBand(
  dateOfBirth: string | undefined,
  demoDay: Date,
): { band: Cohort; note?: typeof YOUTH_UP_TO_24_NOTE } | null {
  if (!dateOfBirth || !/^\d{4}-\d{2}-\d{2}/.test(dateOfBirth)) return null;
  const age = patientAgeYears({ dateOfBirth }, demoDay);
  if (!Number.isFinite(age) || age < 0) return null;
  if (age < YOUTH_AGE_BAND_UNDER_YEARS) return { band: "Youth" };
  if (age >= OLDER_ADULT_AGE_BAND_FROM_YEARS) return { band: "Older adult" };
  return age <= YOUTH_SERVICE_NOTE_UP_TO_YEARS ? { band: "Adult", note: YOUTH_UP_TO_24_NOTE } : { band: "Adult" };
}

/**
 * 24d (Josh approved 4 Dec 2026): the age beside the chosen band, and a plain warning when the
 * chosen band is not the one the date of birth gives. A prompt only: the band stays editable and
 * age never blocks. Null when the record holds no usable date of birth.
 */
export function ageBandCheck(
  dateOfBirth: string | undefined,
  demoDay: Date,
  chosen: Cohort | "",
): { age: number; recordBand: Cohort; mismatch: boolean } | null {
  const opening = referralAgeBand(dateOfBirth, demoDay);
  if (!opening) return null;
  const age = patientAgeYears({ dateOfBirth: dateOfBirth ?? "" }, demoDay);
  return { age, recordBand: opening.band, mismatch: chosen !== "" && chosen !== opening.band };
}
