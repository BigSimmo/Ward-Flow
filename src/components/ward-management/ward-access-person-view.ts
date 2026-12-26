// Who a desk may open, worked out from an already scoped workspace: the people its bookings name, the
// people it sees only through break glass, and the people it holds in full. Split out of
// `ward-access-scope.ts` unchanged (27 December 2026).
import type { ScopableWorkspace, ScopedWorkspace } from "./ward-access-scope";

/**
 * D-59: the people a coordinator's own bookings name, added to its view, so a booking for one of its
 * wards keeps its person even when nothing else links them there. Nobody else is added.
 */
export function withBookedPatients<P extends { id: string }>(
  shown: readonly P[],
  all: readonly P[],
  bookings: readonly { patientId: string | null }[],
): P[] {
  const present = new Set(shown.map((patient) => patient.id));
  const booked = new Set(
    bookings.map((booking) => booking.patientId).filter((id): id is string => id !== null && !present.has(id)),
  );
  return booked.size === 0 ? [...shown] : [...shown, ...all.filter((patient) => booked.has(patient.id))];
}

/** Whether a booking's person is in view. An initials-only booking names nobody, so it always is. */
export function bookingPersonShown(booking: { patientId: string | null }, patients: ReadonlySet<string>): boolean {
  return booking.patientId === null || patients.has(booking.patientId);
}

/** Whether a record belongs to a person this desk sees only through break glass, so it stays read only. */
export function seenThroughBreakGlass(
  record: { patientId?: string | null },
  breakGlassPatientIds: ReadonlySet<string>,
): boolean {
  return typeof record.patientId === "string" && breakGlassPatientIds.has(record.patientId);
}

export type FullPatientAccessScope = Pick<
  ScopedWorkspace<ScopableWorkspace>,
  "patients" | "movements" | "referrals" | "admissions" | "datesOnlyAdmissionIds" | "breakGlassPatientIds"
>;

/**
 * Whether a scoped workspace holds full-access eligibility for `patientId`, as opposed to
 * visibility resting solely on a `datesOnlyAdmission`.
 *
 * Mirrors `scopeWorkspace`'s `ownPatientIds` + active break-glass grant rule: true when
 * `patientId` is in `scoped.patients` and either has no `datesOnlyAdmission`, or concurrently
 * holds a full admission (not in `datesOnlyAdmissionIds`), a visible movement, a visible
 * referral, or an active break-glass grant (`breakGlassPatientIds`).
 */
export function hasFullPatientAccess(scoped: FullPatientAccessScope, patientId: string): boolean {
  if (!scoped.patients.some((patient) => patient.id === patientId)) return false;
  if (scoped.breakGlassPatientIds.has(patientId)) return true;
  let hasDatesOnlyAdmission = false;
  for (const admission of scoped.admissions) {
    if (admission.patientId !== patientId) continue;
    if (!scoped.datesOnlyAdmissionIds.has(admission.id)) return true;
    hasDatesOnlyAdmission = true;
  }
  if (!hasDatesOnlyAdmission) return true;
  return (
    scoped.movements.some((movement) => movement.patientId === patientId) ||
    scoped.referrals.some((referral) => referral.patientId === patientId)
  );
}
