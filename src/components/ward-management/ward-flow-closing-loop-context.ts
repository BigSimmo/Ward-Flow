import type { DirectoryCheckRecord } from "./on-call/on-call-checks";
import type { HomeServiceReturnRecord } from "./out-of-area/home-service-return";
import type { ReturnEarlyFlagRecord, ReturnEarlyNotice } from "./out-of-area/return-early";
import type { DiversionReturnRecord } from "./community/diversion-return-review";
import type { SiteHandoverSignOffRecord } from "./site-sign-off/site-handover-sign-off";
import type { TriageSignedRecord } from "./triage/triage-record";
import type { StaffRequestRecord } from "./staffing/staff-requests";
import type { PilotControlState } from "./ward-flow-pilot-control-events";
import type { CarerCallbackRecord, HandedItemRecord } from "@/components/ward-management/handover-work-events";
import type { WardFlowState } from "./ward-flow-reducer";

/**
 * Closing-the-loop features (24 Oct 2026, package E): the records the provider hands to screens (and, since 31 Oct 2026, the site handover sign-offs),
 * kept here so the provider file stays under its line cap. Optional so hand-built test contexts
 * need not supply them.
 */
export type ClosingLoopContext = {
  /** Return requested vs home service agreed (`RECORD_HOME_SERVICE_RETURN`), the Out of area plan. */
  homeServiceReturns?: HomeServiceReturnRecord[];
  /** Recorded on-call directory checks (`RECORD_DIRECTORY_CHECK`), the On-call page. */
  directoryChecks?: DirectoryCheckRecord[];
  /**
   * Site handover sign-offs (`RECORD_SITE_HANDOVER_SIGN_OFF`, Josh's Q61, 31 Oct 2026), read by the
   * site bed manager's Handover page and History. A site bed manager is sent only its own site's.
   */
  siteHandoverSignOffs?: SiteHandoverSignOffRecord[];
  /** Out of area "Flag early" (`FLAG_RETURN_EARLY`, Josh, 3 Nov 2026): read by the plan and three desks' alerts. */
  returnEarlyFlags?: ReturnEarlyFlagRecord[];
  /** Shared mode nameless notices for a desk that cannot see the flagged stay (Josh, 4 Nov 2026). */
  returnEarlyNotices?: ReturnEarlyNotice[];
  /** Shared mode returns to ED for a community desk's own diversions (D-152): referral id and time only. */
  diversionReturns?: DiversionReturnRecord[];
  /** Shared mode, Transport's copy only: how many pulled beds have no transport booked (REG-285). */
  officerAwaitingBooking?: number;
  /** Signed triages (`RECORD_TRIAGE_SIGNED`, 7 Nov 2026): codes only, read by the triage form and the patient record. */
  triages?: TriageSignedRecord[];
  /** Staff needed (`REQUEST_WARD_STAFF`, feature 10): read through `openStaffRequests`. */
  staffRequests?: StaffRequestRecord[];
  /** Batch 3 item 21 (`HAND_OVER_ITEM`): hand-overs of own work, read by the handover page. */
  handedItems?: HandedItemRecord[];
  /** Batch 3 item 23 (`RECORD_CARER_CALLBACK`): carer callback promises, read by handover and the patient page. */
  carerCallbacks?: CarerCallbackRecord[];
} & PilotControlState; // Batch 4 (10 Nov 2026): site switches, pack print times and outage windows.

export const CLOSING_LOOP_CONTEXT_KEYS = {
  homeServiceReturns: true,
  directoryChecks: true,
  siteHandoverSignOffs: true,
  returnEarlyFlags: true,
  returnEarlyNotices: true,
  diversionReturns: true,
  officerAwaitingBooking: true,
  triages: true,
  staffRequests: true,
  siteFeatureSwitches: true,
  downtimePackPrints: true,
  outageWindows: true,
  outageEntries: true,
  handedItems: true,
  carerCallbacks: true,
} as const;

const NONE: never[] = [];

export function closingLoopContext(
  state: WardFlowState,
): Required<Omit<ClosingLoopContext, "officerAwaitingBooking">> & Pick<ClosingLoopContext, "officerAwaitingBooking"> {
  return {
    homeServiceReturns: Array.isArray(state.homeServiceReturns) ? state.homeServiceReturns : NONE,
    directoryChecks: Array.isArray(state.directoryChecks) ? state.directoryChecks : NONE,
    siteHandoverSignOffs: Array.isArray(state.siteHandoverSignOffs) ? state.siteHandoverSignOffs : NONE,
    returnEarlyFlags: Array.isArray(state.returnEarlyFlags) ? state.returnEarlyFlags : NONE,
    returnEarlyNotices: Array.isArray(state.returnEarlyNotices) ? state.returnEarlyNotices : NONE,
    diversionReturns: Array.isArray(state.diversionReturns) ? state.diversionReturns : NONE,
    officerAwaitingBooking: state.officerAwaitingBooking,
    triages: Array.isArray(state.triages) ? state.triages : NONE,
    staffRequests: Array.isArray(state.staffRequests) ? state.staffRequests : NONE,
    siteFeatureSwitches: Array.isArray(state.siteFeatureSwitches) ? state.siteFeatureSwitches : NONE,
    downtimePackPrints: Array.isArray(state.downtimePackPrints) ? state.downtimePackPrints : NONE,
    outageWindows: Array.isArray(state.outageWindows) ? state.outageWindows : NONE,
    outageEntries: Array.isArray(state.outageEntries) ? state.outageEntries : NONE,
    handedItems: Array.isArray(state.handedItems) ? state.handedItems : NONE,
    carerCallbacks: Array.isArray(state.carerCallbacks) ? state.carerCallbacks : NONE,
  };
}
