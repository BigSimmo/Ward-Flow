/**
 * Which bookings, notices and stay links a desk is shown: the rules the server copy
 * (`ward-access-state.ts`) and the browser's own scoping (`ward-access.tsx`) share. Kept apart so
 * a page loads these few rules, not the whole server copy.
 */
import type { PlannedAdmission } from "@/components/ward-management/ward-admissions";
import { countsOnlyPlannedAdmission } from "@/components/ward-management/ward-access-scope";
import { EVENT_ROLE } from "@/components/ward-management/ward-flow-event-roles";
import type { WardAccess } from "@/components/ward-management/ward-role-access";

type DeskRecordScope = { readonly coordinator: boolean; readonly unitIn: (unitId: string) => boolean };

/** The desks that may book a planned admission (`BOOK_PLANNED_ADMISSION`), and so see whom they booked. */
export function bookingDesk(role: WardAccess["role"]): boolean {
  return (EVENT_ROLE.BOOK_PLANNED_ADMISSION as readonly string[]).includes(role);
}

/**
 * The planned bookings a desk is sent, read by the server copy and the browser's own projection
 * alike (Josh, 27 Oct 2026). A desk that books gets those for its own wards, with whom they name, so
 * its Capacity forecast counts the same arrivals the coordinator's does. The executive gets only the
 * open ones, as counts: an arrived booking would name its admission's person, and the forecast reads
 * only those still booked. Every other desk gets none.
 */
export function plannedAdmissionsForDesk(
  bookings: readonly PlannedAdmission[],
  role: WardAccess["role"],
  unitIn: (unitId: string) => boolean,
): PlannedAdmission[] {
  if (bookingDesk(role)) return bookings.filter((booking) => unitIn(booking.unitId));
  if (role !== "executive") return [];
  return bookings
    .filter((booking) => booking.state === "booked" && unitIn(booking.unitId))
    .map(countsOnlyPlannedAdmission);
}

/**
 * An admission or transfer notification belongs to the ward the person arrived on. A sending ward
 * still sees its outbound move, but never the receiving ward's notes about it (review on PR #365).
 */
function notifiesOnArrival(
  context: Pick<DeskRecordScope, "unitIn"> & { readonly wholeNetwork: boolean },
  movement: { acceptedUnitId?: string | null },
): boolean {
  // A service coordinator sees notes only from wards in its own service, as a ward desk does. With
  // no receiving ward recorded the notes belong to no service, so only the statewide desk sees them.
  return typeof movement.acceptedUnitId === "string" ? context.unitIn(movement.acceptedUnitId) : context.wholeNetwork;
}

/**
 * The support notifications one desk sees: a discharge note only for a stay it is sent in full, an
 * arrival note only from a ward it covers. The scoped state and the browser shell share this rule.
 * An emergency department sees only the advocacy notice on a move it can see that has not yet
 * arrived, the one record it may make (item 15, D-134), so its checklist shows it as done.
 */
export function supportNotificationsForDesk<R extends { occasion: string; subjectId: string; party: string }>(
  records: readonly R[] | undefined,
  desk: DeskRecordScope & {
    readonly wholeNetwork: boolean;
    readonly role: WardAccess["role"];
    readonly movements: readonly { id: string; acceptedUnitId?: string | null; closure?: unknown }[];
    readonly wholeStay: (admissionId: string) => boolean;
  },
): R[] {
  if (desk.role === "ed")
    return (records ?? []).filter(
      (record) =>
        record.occasion === "admission" &&
        record.party === "mhas" &&
        desk.movements.some((movement) => movement.id === record.subjectId && movement.closure === undefined),
    );
  if (!desk.coordinator && desk.role !== "ward") return [];
  return (records ?? []).filter((record) =>
    record.occasion === "discharge"
      ? desk.wholeStay(record.subjectId)
      : desk.movements.some((movement) => movement.id === record.subjectId && notifiesOnArrival(desk, movement)),
  );
}

/**
 * Bug list row 28: a stay whose referral this desk is not sent keeps its person, not a link it
 * cannot follow. The patient resolver rightly treats an unresolved referral link as broken and
 * names nobody, so a ward's own bed read "Name not recorded". The server copy already cuts the
 * link (`closeReferences`); the browser's own scoping now does the same. Only the link goes: the
 * stay's `patientId` still names the person, and a referral missing from the WHOLE workspace is
 * left alone, so a truly broken link still reads as broken.
 */
export function withStayReferralsInView<A extends { referralId: string | null }>(
  admissions: readonly A[],
  shownReferralIds: ReadonlySet<string>,
  allReferralIds: ReadonlySet<string>,
): A[] {
  return admissions.map((admission) =>
    admission.referralId !== null &&
    !shownReferralIds.has(admission.referralId) &&
    allReferralIds.has(admission.referralId)
      ? { ...admission, referralId: null }
      : admission,
  );
}
