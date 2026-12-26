/**
 * The words for a transport booked with a check still open. On their own so a History line, which every
 * page loads, can name them without loading the transport checks (phone page size, 27 Dec 2026).
 */
import type { TransportExceptionGap, TransportExceptionReason } from "@/components/ward-management/ward-model";

/** The words every screen adds to the check while the table is not signed. */
export const TRANSPORT_PAPERWORK_STATUS_WORDS = "rule not signed";

export const TRANSPORT_EXCEPTION_GAP_LABELS: Record<TransportExceptionGap, string> = {
  legal_status_differs: "Transport status differs from Legal now",
  // D-170 item 5: no form number. D-189 item 8(b): the paperwork table is not signed, so the check
  // says so (`ward-transport-paperwork.ts`).
  transport_order_missing: `Transport or transfer order not uploaded · ${TRANSPORT_PAPERWORK_STATUS_WORDS}`,
  fit_to_travel_missing: "Fit to travel not recorded",
  // D-205: clearance recorded as not cleared is its own line, never "not recorded".
  fit_to_travel_not_cleared: "Fit to travel: not cleared",
};

export const TRANSPORT_EXCEPTION_REASON_LABELS: Record<TransportExceptionReason, string> = {
  paper_sighted: "Paper copy sighted",
  treating_team_confirmed: "Confirmed with the treating team",
  urgent_to_follow: "Urgent move, record to follow",
};
