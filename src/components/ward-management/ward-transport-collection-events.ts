import type { Instant } from "./ward-clock";
import type { TransportExceptionInput } from "./ward-flow-events";
import type { LateEntryReason } from "./ward-clinical-reasons";
import type { WardFlowRole } from "./ward-flow-roles";
import type { TransportProvider } from "./ward-model-movement-parts";

/*
 * Transport collection and late CAD events. They live beside `ward-flow-events.ts` so the event
 * union stays under its line cap.
 */

export type PatientCollectedEvent = {
  type: "PATIENT_COLLECTED";
  role: WardFlowRole;
  now: Instant;
  movementId: string;
  /** Audit fix (13 Oct 2026): collected with a check open (no Form 4A, no clearance), and why. */
  exception?: TransportExceptionInput;
  /**
   * Form friction audit #236 (Josh, 27 Oct 2026): the crew checked the name, UMRN and date of
   * birth with the sending team. Item 5 (30 Nov 2026 rulings): now required; absent is refused
   * with `COLLECTION_IDENTITY_REFUSAL`. Optional in the type so an older caller is refused, not
   * a type error.
   */
  identityChecked?: true;
  /** R2-50-01: when they were really collected, typed after a recorded outage. `now` stays the entry time. */
  happenedAt?: Instant;
};

export type PatientArrivedEvent = {
  type: "PATIENT_ARRIVED";
  role: WardFlowRole;
  now: Instant;
  movementId: string;
  actingUnitId?: string;
  /** Audit r1 item 4: arrived with no transport leg and fit to travel not recorded, and why. */
  exception?: TransportExceptionInput;
  /** MR-21: the bed the ward chose at check-in, only for someone with no bed pulled. */
  bedNumber?: number;
  /**
   * D-339 item 3, Q12: when they really arrived (an admission or a ward transfer). `now` stays
   * the entry time. See `ward-entered-late.ts`.
   */
  happenedAt?: Instant;
  lateReason?: LateEntryReason;
};

/** Item 5 (30 Nov 2026 rulings): the engine's refusal of a collection with no identity check. */
export const COLLECTION_IDENTITY_REFUSAL =
  "Check the person's name and date of birth with the sending team before collection";

/**
 * Form friction audit (Josh, 27 Oct 2026): a dispatched job booked with "CAD to follow" gets its
 * CAD number later, read off the provider's call. Typed, never derived, and the same placeholder
 * rule as `BOOK_TRANSPORT` (HAZ-03). Only a live job with no number yet.
 */
export type RecordTransportCadEvent = {
  type: "RECORD_TRANSPORT_CAD";
  role: WardFlowRole;
  now: Instant;
  movementId: string;
  cadNumber: string;
  /** Same claim as `BOOK_TRANSPORT.actingUnitId`: a ward names itself as the sending ward. */
  actingUnitId?: string;
};

/**
 * FLOW-15 (D-441 item 4, Josh, 14 Dec 2026, mock-up first): a booked transport's CAD number and ETA
 * are corrected in place, before collection, in place of cancel and rebook. Either or both may be
 * sent; each accepted change is kept on the job (`TransportJob.amendments`) with what it replaced,
 * so the record shows "CAD number changed from X to Y". Everything else stays cancel and rebook.
 */
export type AmendTransportBookingEvent = {
  type: "AMEND_TRANSPORT_BOOKING";
  role: WardFlowRole;
  now: Instant;
  movementId: string;
  /** The corrected CAD number, typed. Only on a job that already has one (a "to follow" job uses `RECORD_TRANSPORT_CAD`). */
  cadNumber?: string;
  /** The corrected estimated time, resolved from the typed HH:MM by the form, as the booking does. */
  estimatedAt?: Instant;
  /** Item 155: the corrected provider, chosen from the bookable list (never typed). */
  provider?: TransportProvider;
  /** Same claim as `BOOK_TRANSPORT.actingUnitId`: a ward names itself as the sending ward. */
  actingUnitId?: string;
};

/**
 * H-31 (Josh, 5 Dec 2026: "Yes, mock-up first"): a person records that they sighted an uploaded
 * transport or transfer order. The engine keeps the caller's role, the name or initials typed and the
 * time on that uploaded order, and the order check then reads "Sighted by <name> at <time>". The
 * name is typed text, so a session that records one is never saved to browser storage.
 */
export type RecordOrderSightedEvent = {
  type: "RECORD_ORDER_SIGHTED";
  role: WardFlowRole;
  now: Instant;
  movementId: string;
  /** The uploaded order's own id (`MovementUploadedForm.id`). */
  formId: string;
  /** The name or initials of the person who sighted the order, as typed. */
  name: string;
};
