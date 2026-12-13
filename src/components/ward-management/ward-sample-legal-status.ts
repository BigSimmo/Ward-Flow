import type { LegalStatus, Movement } from "@/components/ward-management/ward-model";

/**
 * D-170 item 4 (Josh, 13 Nov 2026), as a rule for every sample ED stay rather than an edit to each
 * record: a sample person whose current form is a Form 4A and who has no examination recorded is
 * "Referred for psychiatric examination", not "Involuntary inpatient". Only sample data changes.
 *
 * Narrow on purpose. It touches only that one pairing and leaves every other legal status rule
 * alone, including the generator's 9 Oct 2026 rule that an arrived person is an involuntary
 * inpatient (`routineMovements`, `ward-movements.ts`): which status goes with which form is Josh's
 * clinical call (A16-15), and this applies only the pairing he ruled on.
 */
export function withSampleLegalStatusFromForm<T extends Movement>(movement: T): T {
  if (
    movement.legalForm?.code === "4A" &&
    movement.examination === undefined &&
    movement.legalStatus === "Involuntary inpatient"
  ) {
    return { ...movement, legalStatus: "Referred for psychiatric examination" };
  }
  return movement;
}

/**
 * D-439 (MIND-8, Josh 13 Dec 2026): the synthetic sample shows a realistic spread of voluntary and
 * involuntary legal status, so legal-status chips and the transport pre-fill (D-436 item 4) can be
 * seen behaving both ways. Before it, every generated bed occupant's record held no status.
 *
 * Deterministic: the occupant's own generated index steps through a fixed five-place cycle (two
 * involuntary, three voluntary). Only a ward whose hospital the register lists for its service takes
 * an involuntary occupant, so no generated stay sits on a ward not set up for its status. Synthetic
 * sample data only; the cycle is not a clinical rate.
 */
const OCCUPANT_INVOLUNTARY_CYCLE: readonly boolean[] = [true, false, false, true, false];

export function sampleOccupantLegalStatus(index: number, wardAuthorised: boolean): LegalStatus {
  const involuntary = OCCUPANT_INVOLUNTARY_CYCLE[index % OCCUPANT_INVOLUNTARY_CYCLE.length]!;
  return wardAuthorised && involuntary ? "Involuntary inpatient" : "Voluntary";
}
