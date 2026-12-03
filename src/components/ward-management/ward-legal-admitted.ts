import { admittedStayForArrival, type Admission } from "@/components/ward-management/ward-admissions";
import {
  clockState,
  isClockBreached,
  type DueSoonThresholds,
  type Instant,
} from "@/components/ward-management/ward-clock";
import { activeCommunityTreatmentOrder, type Patient } from "@/components/ward-management/ward-patients";
import { resolveSubjectPatient } from "@/components/ward-management/ward-patient-resolver";
import {
  currentLegalDueAt,
  currentLegalPosition,
  currentLegalStanding,
} from "@/components/ward-management/ward-legal-form-progression";
import type { Movement } from "@/components/ward-management/ward-model";

/**
 * Journeys whose person arrived on a form and is still in the bed (walk-through WT-03, Josh's yes
 * 26 Oct 2026). Arrival closes the journey, so these are not open movements, but the person stays
 * on a legal form and the ward records the next one from the paper.
 *
 * At the ward root (moved from `legal-forms/legal-forms-admitted.tsx`, 14 Nov 2026) so the ward
 * desk, the coordinator's alerts and the Forms page read the one list without importing each other.
 */
export function admittedOnAForm(movements: readonly Movement[], admissions: readonly Admission[]): Movement[] {
  return movements
    .filter((movement) => movement.legalForm !== undefined && admittedStayForArrival(movement, admissions))
    .sort((a, b) => (a.closure?.at ?? a.openedAt) - (b.closure?.at ?? b.openedAt));
}

/**
 * A PASSED TYPED EXPIRY FOR SOMEONE ALREADY ADMITTED ON A FORM (mechanics and clock audit M1;
 * D-210 (Josh, 14 Nov 2026), ruling 2). The typed expiry still in force (`currentLegalDueAt`, so a
 * form a person recorded as ended raises nothing) has gone by while the person is in the bed. The
 * ward desk's Act now, the coordinator's alerts and the Forms page's counts all read this one list.
 * Passed means the clock is after the typed minute, as for an open journey (`isClockBreached`).
 */
export function admittedLegalExpiryPassed(
  movements: readonly Movement[],
  admissions: readonly Admission[],
  now: Instant,
): Movement[] {
  return admittedOnAForm(movements, admissions).filter((movement) => {
    const dueAt = currentLegalDueAt(movement);
    return dueAt !== undefined && isClockBreached(dueAt, now);
  });
}

/**
 * WHERE AN ADMITTED PERSON'S FORM STANDS BEFORE ITS TYPED END (D-331 (Josh, 2 Dec 2026), items 1
 * and 6). The same Settings bands an open journey gets (`currentLegalStanding`): "urgent" within the
 * urgent warning (red), "soon" within the soon warning (amber). "not_recorded" is a form still in
 * force with no end time typed (amber, "No end time recorded", D-329 item 2). A passed end time is
 * `admittedLegalExpiryPassed`'s, so it is left out here; so is a typed time beyond the soon warning.
 * Typed times only: nothing is calculated or counted down (D-70, D-93).
 */
export type AdmittedLegalUpcoming = { movement: Movement; standing: "urgent" | "soon" | "not_recorded" };

export function admittedLegalUpcoming(
  movements: readonly Movement[],
  admissions: readonly Admission[],
  now: Instant,
  thresholds: DueSoonThresholds,
): AdmittedLegalUpcoming[] {
  return admittedOnAForm(movements, admissions).flatMap((movement): AdmittedLegalUpcoming[] => {
    const standing = currentLegalStanding(movement, now, thresholds);
    if (standing === "urgent" || standing === "soon") return [{ movement, standing }];
    if (standing === "none" && currentLegalPosition(movement).inForce) return [{ movement, standing: "not_recorded" }];
    return [];
  });
}

/**
 * A COMMUNITY TREATMENT ORDER'S TYPED END, FLAGGED LIKE A FORM (D-332 (Josh, 2 Dec 2026), item 13).
 * For each person in a bed (`occupied`) whose patient record holds an order in force with an end
 * time typed from the form: "passed" once the clock is after it, "urgent" and "soon" within the
 * Settings bands, as `currentLegalStanding` reads a form. Beyond the soon warning, or with no end
 * time typed, nothing. Typed times only; nothing is calculated (D-70, D-93).
 */
export type CommunityOrderEndStanding = {
  admission: Admission;
  dueAt: Instant;
  standing: "passed" | "urgent" | "soon";
};

export function communityOrderEndStandings(
  admissions: readonly Admission[],
  patients: readonly Patient[],
  now: Instant,
  thresholds: DueSoonThresholds,
): CommunityOrderEndStanding[] {
  return admissions.flatMap((admission): CommunityOrderEndStanding[] => {
    if (admission.state !== "occupied") return [];
    // The person through the one resolver (D-14), never the stay's link read here.
    const order = activeCommunityTreatmentOrder(resolveSubjectPatient(admission, { patients }).patient);
    const dueAt = order?.dueAt;
    if (typeof dueAt !== "number" || !Number.isFinite(dueAt)) return [];
    const state = clockState(dueAt, now, thresholds);
    if (state === "breached") return [{ admission, dueAt, standing: "passed" }];
    if (state === "critical") return [{ admission, dueAt, standing: "urgent" }];
    if (state === "due") return [{ admission, dueAt, standing: "soon" }];
    return [];
  });
}
