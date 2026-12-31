import { AFTER_3E_REASONS, isAfter3EReason } from "@/components/ward-management/ward-legal-after-3e";
import type { Instant } from "@/components/ward-management/ward-clock";
import { formatInstantWithDay } from "@/components/ward-management/ward-clock";
import { staffRequestReasonText } from "@/components/ward-management/staffing/staff-requests";
import type { WardFlowEvent, WardFlowRole } from "@/components/ward-management/ward-flow-events";
import { WARD_FLOW_ROLE_LABELS } from "@/components/ward-management/ward-flow-roles";
import { enteredOfflineNote } from "@/components/ward-management/ward-event-log";
import { enteredLateNote, readHappenedAt, readLateReason } from "@/components/ward-management/ward-entered-late";

/**
 * "both": the event changes a bed (held, occupied or freed) AND the patient's stay or movement, so
 * it belongs in both histories. The one rule, applied to every event: holding, occupying or freeing
 * a bed for a named movement or admission is "both"; a bed fact with no patient is "bed"; a patient
 * fact with no bed change is "patient"; an event the engine records nothing for, or that only logs a
 * request, is "neither".
 */
type EventHistoryCategory = "bed" | "patient" | "both" | "neither";

export interface EventTypeHistoryConfig {
  category: EventHistoryCategory;
  plainWording: string;
}

export interface WardHistoryEntry {
  time: string;
  instant: Instant | "Not recorded";
  summary: string;
  who: string;
  role: WardFlowRole | "Not recorded";
  reason: string;
  /** Archived D-14: no patient link. History is joined to a record (movement, admission, referral), never
   *  to a person, so the patient link is deliberately never copied here. */
  relatedLinks: {
    movementId?: string;
    bedId?: string;
    unitId?: string;
    referralId?: string;
    admissionId?: string;
  };
}

/**
 * Classification table mapping every Ward Flow event type into bed, patient, or neither,
 * with standard Australian clinical English plain wording for each.
 */
export const EVENT_HISTORY_TABLE: Record<WardFlowEvent["type"], EventTypeHistoryConfig> = {
  // 2.1 Discharge, admission records, audit access
  RECORD_ADMISSION_CARE: { category: "patient", plainWording: "Care journey fact recorded" },
  RECORD_ADMISSION_FOLLOW_UP: { category: "patient", plainWording: "Follow-up arrangement recorded" },
  RECORD_PATIENT_DISCHARGE: { category: "neither", plainWording: "Patient discharged from ward" },
  UPDATE_EXPECTED_DISCHARGE: { category: "patient", plainWording: "Expected discharge date updated" },
  OPEN_DISCHARGE_RECORD: { category: "neither", plainWording: "Discharge record viewed" },
  REVIEW_AUDIT_EVENT: { category: "neither", plainWording: "Governance audit review completed" },
  RECORD_LEAVING: { category: "both", plainWording: "Patient departed ward" },
  MARK_TRANSPORT_COLLECTED: { category: "patient", plainWording: "Collected by transport" },
  CLOSE_TRANSFER_ARRIVAL_CHECK: { category: "patient", plainWording: "No arrival recorded, cleared" },
  CORRECT_DEPARTURE: { category: "both", plainWording: "Departure corrected, still here" },
  RECORD_AWAY_AT_EMERGENCY_DEPARTMENT: {
    category: "patient",
    plainWording: "Patient temporarily away at Emergency Department",
  },
  RECORD_RETURNED_FROM_EMERGENCY_DEPARTMENT: {
    category: "patient",
    plainWording: "Patient returned from Emergency Department",
  },
  RECORD_STAY_DISCHARGE_BLOCKER: { category: "patient", plainWording: "Discharge blocker recorded" },
  CLEAR_STAY_DISCHARGE_BLOCKER: { category: "patient", plainWording: "Discharge blocker cleared" },
  RECORD_OBSERVATION_LEVEL: { category: "patient", plainWording: "Observation level changed" },
  SET_STEP_DOWN_CANDIDATE: { category: "patient", plainWording: "Step-down pathway candidate status updated" },
  RECORD_WARD_DIAGNOSIS: { category: "patient", plainWording: "Ward's tentative diagnosis recorded" },
  MARK_STAY_ESCALATED: { category: "patient", plainWording: "Delayed discharge escalated" },
  MARK_WEEKEND_DISCHARGE_REVIEWED: { category: "patient", plainWording: "Weekend discharge reviewed" },
  RECORD_CHIEF_PSYCHIATRIST_NOTIFIED: {
    category: "patient",
    plainWording: "Chief Psychiatrist notified time recorded",
  },
  SET_DISCHARGE_BARRIER: { category: "patient", plainWording: "Discharge hold-up recorded" },
  SET_CLINICALLY_READY: { category: "patient", plainWording: "Clinically ready date recorded" },
  SET_HOLD_UP_CHASE: { category: "patient", plainWording: "Who chases the hold-up recorded" },
  RECORD_HOLD_UP_CHASED: { category: "patient", plainWording: "Hold-up chased" },
  SET_DISCHARGE_CRITERIA: { category: "patient", plainWording: "Discharge criteria updated" },
  RECORD_REPATRIATION: { category: "patient", plainWording: "Repatriation transfer arrangements logged" },
  // Closing-the-loop (package E).
  RECORD_HOME_SERVICE_RETURN: { category: "patient", plainWording: "Return to home service requested or answered" },
  RECORD_DIRECTORY_CHECK: { category: "neither", plainWording: "On-call directory entry checked" },
  REQUEST_WARD_STAFF: { category: "neither", plainWording: "Extra ward staff requested" },
  CLOSE_WARD_STAFF_REQUEST: { category: "neither", plainWording: "Ward staff request closed" },
  // Batch 4 (10 Nov 2026): settings and records with no bed or patient change.
  SET_SITE_FEATURE_SWITCH: { category: "neither", plainWording: "Feature switched off or on at a site" },
  RECORD_DOWNTIME_PACK_PRINTED: { category: "neither", plainWording: "Downtime pack printed or saved" },
  RECORD_OUTAGE_WINDOW: { category: "neither", plainWording: "Outage window recorded" },
  RECORD_OUTAGE_ENTRIES: { category: "neither", plainWording: "Paper changes answered after an outage" },
  // Batch 3 items 21 and 23 (10 Nov 2026).
  HAND_OVER_ITEM: { category: "neither", plainWording: "Open work handed to another desk" },
  ACCEPT_HANDED_ITEM: { category: "neither", plainWording: "Handed work accepted" },
  RECORD_CARER_CALLBACK: { category: "patient", plainWording: "Carer asked for a call back" },
  MARK_CARER_CALLBACK_MADE: { category: "patient", plainWording: "Carer called back" },
  // Out of area "Flag early" (Josh, 3 Nov 2026).
  RECORD_OUT_OF_AREA_REASON: { category: "patient", plainWording: "Reason for the out of area bed recorded" },
  FLAG_RETURN_EARLY: { category: "patient", plainWording: "Out of area return flagged early" },

  // 2.2 Front-door referrals
  ADD_PATIENT: { category: "patient", plainWording: "Patient registered in system" },
  RECORD_PATIENT_UMRN: { category: "patient", plainWording: "UMRN added to the record" },
  RECORD_PLACE_WISH: { category: "patient", plainWording: "Where they want to be recorded" },
  CORRECT_PATIENT_IDENTITY: { category: "patient", plainWording: "Identity details corrected" },
  ARCHIVE_PATIENT: { category: "patient", plainWording: "Patient record archived, added in error" },
  RECEIVE_REFERRAL: { category: "patient", plainWording: "New referral received" },
  ACCEPT_REFERRAL: { category: "patient", plainWording: "Referral accepted by destination service" },
  HOLD_REFERRAL_BED: { category: "both", plainWording: "Numbered bed pulled for accepted referral" },
  RELEASE_REFERRAL_BED: { category: "both", plainWording: "Bed held for accepted referral released" },
  DECLINE_REFERRAL: { category: "patient", plainWording: "Referral declined by destination service" },
  RAISE_REFERRAL_URGENCY: { category: "patient", plainWording: "Referral urgency raised by the sender" },
  RECORD_REFERRER_WITHDRAWAL: { category: "patient", plainWording: "Referral withdrawn by referrer" },
  ADD_REFERRAL_CORRECTION: { category: "patient", plainWording: "Referral details corrected" },
  RECORD_LOCAL_BED_SOUGHT: { category: "patient", plainWording: "Local bed search logged" },

  // 2.3 Movement and bed pipeline
  RAISE_REFERRAL: { category: "patient", plainWording: "Inpatient bed request raised" },
  RECORD_EXAMINATION: { category: "patient", plainWording: "Psychiatric examination outcome recorded" },
  CORRECT_EXAMINATION: { category: "patient", plainWording: "Psychiatric examination corrected" },
  RECORD_AFTER_EXAMINATION: { category: "patient", plainWording: "What happens after the examination recorded" },
  RECORD_MEDICAL_CLEARANCE: { category: "patient", plainWording: "Medical clearance status updated" },
  RECORD_ARRIVED_IN_DEPARTMENT: { category: "patient", plainWording: "Patient arrived in department" },
  RECORD_ED_ARRIVAL_TIME: { category: "patient", plainWording: "ED arrival time recorded" },
  RECORD_TRANSPORT_NEED: { category: "patient", plainWording: "Transport requirement recorded" },
  RECORD_NO_REFERRAL: { category: "patient", plainWording: "No external referral noted" },
  RECORD_ED_OUTCOME: { category: "patient", plainWording: "Emergency Department outcome recorded" },
  REFER_TO_UNITS: { category: "patient", plainWording: "Asked wards. Waiting for their answer" },
  ACCEPT_IN_PRINCIPLE: { category: "patient", plainWording: "Ward accepted request in principle" },
  PULL_PATIENT: { category: "both", plainWording: "Patient pulled and allocated to ward bed" },
  DECLINE: { category: "patient", plainWording: "Ward declined inpatient request" },
  HANDOVER_READY: { category: "patient", plainWording: "Patient marked ready for transfer handover" },
  PATIENT_ARRIVED: { category: "both", plainWording: "Patient arrived at ward bed" },
  RECORD_ESCALATION: { category: "patient", plainWording: "Bed placement escalated to coordinator" },
  RELEASE_PULL: { category: "both", plainWording: "Allocated bed released back to ward" },
  EXTEND_PULL: { category: "both", plainWording: "Pull time limit extended" },
  REFER_TO_COMMUNITY_TEAM: { category: "patient", plainWording: "Patient diverted to Community Mental Health" },
  RECORD_LEFT_DEPARTMENT: { category: "patient", plainWording: "Patient departed Emergency Department" },
  RECORD_CREW_TIMES: { category: "patient", plainWording: "Police or ambulance crew times recorded" },
  RECORD_ARRIVAL_MODE: { category: "patient", plainWording: "Brought by police or ambulance recorded" },
  STEP_BACK_STAGE: { category: "patient", plainWording: "Movement stepped back to earlier stage" },
  WITHDRAW_ACCEPTANCE: { category: "patient", plainWording: "Ward acceptance withdrawn" },
  WITHDRAW_REFERRAL_ACCEPTANCE: { category: "patient", plainWording: "Ward acceptance withdrawn" },
  WITHDRAW_WARD_REQUEST: { category: "patient", plainWording: "Ward shortlist request withdrawn" },
  SET_ARRIVAL_DETAILS: { category: "patient", plainWording: "Estimated arrival time updated" },
  RECORD_ED_MEDICAL_DETERIORATION: {
    category: "both",
    plainWording: "Medical deterioration — allocation cancelled; referral paused",
  },
  RECORD_MOVEMENT_MEDICAL_CLEARANCE: { category: "patient", plainWording: "Movement medical clearance recorded" },
  EVALUATE_ARRIVAL_LATENESS: { category: "patient", plainWording: "Arrival lateness evaluated" },
  RELEASE_AND_REOPEN_SEARCH: { category: "both", plainWording: "Bed released and placement search reopened" },
  WITHDRAW_REFERRAL: { category: "patient", plainWording: "Bed request withdrawn" },
  RECORD_MOVEMENT_BLOCKER: { category: "patient", plainWording: "Placement obstruction noted" },
  CLEAR_MOVEMENT_BLOCKER: { category: "patient", plainWording: "Placement obstruction cleared" },

  // 2.4 Legal status and forms
  CHANGE_LEGAL_STATUS: { category: "patient", plainWording: "Mental Health Act legal status changed" },
  RECORD_LEGAL_FORM_RECEIVED: { category: "patient", plainWording: "Statutory mental health form received" },
  CORRECT_LEGAL_FORM_RECEIPT: { category: "patient", plainWording: "Statutory form receipt record corrected" },
  RECORD_LEGAL_FORM_EXPIRY: { category: "patient", plainWording: "Statutory form end time recorded" },
  RECORD_LEGAL_FORM_WRITTEN: { category: "patient", plainWording: "Statutory form completion recorded" },
  RECORD_LEGAL_FORM_CODE: { category: "patient", plainWording: "Statutory form recorded, written time not entered" },
  RECORD_ED_PRESENTATION: { category: "patient", plainWording: "ED presentation recorded" },
  RECORD_LEGAL_FORM_DETAILS: { category: "patient", plainWording: "Statutory form details recorded" },
  RECORD_COUNTRY_EXTENSION: { category: "patient", plainWording: "Country extension recorded" },
  RECORD_LEGAL_FORM_CONTINUATION: { category: "patient", plainWording: "Statutory form continuation recorded" },
  CLEAR_EXPECT_FLAG: { category: "patient", plainWording: "Expected patient flag cleared" },
  RAISE_EXPECT_FLAG: { category: "patient", plainWording: "Expected patient flag raised" },
  REQUEST_PSYCH_REVIEW: { category: "patient", plainWording: "Psychiatric review asked for" },
  RECORD_PSYCH_REVIEW_SEEN: { category: "patient", plainWording: "Psychiatric review seen" },
  RECORD_ESCALATION_CALL: { category: "patient", plainWording: "Escalation call recorded" },
  FLAG_LEGAL_MISMATCH: { category: "patient", plainWording: "Statutory placement mismatch flagged" },

  // 2.5 Capacity and bed release
  CONFIRM_CAPACITY: { category: "bed", plainWording: "Ward bed capacity confirmed" },
  RECORD_WARD_INTAKE_CONSTRAINTS: { category: "bed", plainWording: "Ward intake constraints updated" },
  SET_INTAKE_WINDOW: { category: "bed", plainWording: "Tonight's intake hours updated" },
  FLAG_BED_RELEASE: { category: "bed", plainWording: "Upcoming bed release flagged" },
  CONFIRM_BED_RELEASE: { category: "bed", plainWording: "Bed release confirmed" },
  REVERT_BED_RELEASE: { category: "bed", plainWording: "Bed release reverted to expected" },
  BLOCK_BED_RELEASE: { category: "bed", plainWording: "Bed release blocked" },
  CLEAR_BED_RELEASE_BLOCK: { category: "bed", plainWording: "Bed release block cleared" },
  SET_BED_PREPARATION: { category: "bed", plainWording: "Bed cleaning and preparation status updated" },
  RECORD_LEAVE_BED: { category: "bed", plainWording: "Patient leave of absence bed hold recorded" },
  END_LEAVE_BED: { category: "bed", plainWording: "Leave of absence bed hold concluded" },
  CHANGE_LEAVE_RETURN_TIME: { category: "bed", plainWording: "Leave return time changed" },
  RECORD_LEAVE_AUTHORITY: { category: "bed", plainWording: "Psychiatrist's authority for leave recorded" },
  // D-493: the line does not know the legal status, so it says neither "absent without leave" nor "not back".
  RECORD_ABSENT_WITHOUT_LEAVE: { category: "patient", plainWording: "Absence recorded, bed held" },
  RECORD_ABSENCE_STEP: { category: "patient", plainWording: "Missing person step recorded" },
  RECORD_COMMUNITY_TREATMENT_ORDER: { category: "patient", plainWording: "Community treatment order recorded" },
  END_COMMUNITY_TREATMENT_ORDER: { category: "patient", plainWording: "Community treatment order ended" },
  RECORD_CARE_PLAN: { category: "patient", plainWording: "Care plan recorded" },
  RECORD_TRIBUNAL_HEARING: { category: "patient", plainWording: "Tribunal hearing date recorded" },
  RECORD_TRIBUNAL_OUTCOME: { category: "patient", plainWording: "Tribunal hearing outcome recorded" },
  SET_CULTURAL_SUPPORT_REQUEST: { category: "patient", plainWording: "Cultural support request set or cleared" },
  REQUEST_CAPACITY_REFRESH: { category: "neither", plainWording: "Ward capacity update requested" },
  EVALUATE_LEAVE_BED_WARNINGS: { category: "bed", plainWording: "Leave bed warning thresholds evaluated" },
  CONFIRM_MORNING_ROLLUP: { category: "bed", plainWording: "Morning bed numbers confirmed" },
  SEND_WARD_BUZZ: { category: "neither", plainWording: "Direct ward capacity inquiry sent" },

  // 2.6 Transport
  TRANSPORT_ACCEPTED: { category: "patient", plainWording: "Transport job accepted by crew" },
  TRANSPORT_EN_ROUTE: { category: "patient", plainWording: "Transport on the way to collect the patient" },
  PATIENT_COLLECTED: { category: "patient", plainWording: "Patient collected by transport crew" },
  BOOK_TRANSPORT: { category: "patient", plainWording: "Patient transport booking requested" },
  CANCEL_TRANSPORT: { category: "patient", plainWording: "Patient transport booking cancelled" },
  STOP_TRANSPORT: { category: "patient", plainWording: "Patient transport stopped in transit" },
  RECORD_TRANSPORT_CAD: { category: "patient", plainWording: "Transport CAD number added" },
  // FLOW-15 (D-441 item 4): the from and to values are typed, so they stay on the record, not here.
  AMEND_TRANSPORT_BOOKING: { category: "patient", plainWording: "Transport provider, CAD number or ETA changed" },
  RELEASE_HELD_BED: { category: "both", plainWording: "Pulled bed released after stopped transport" },
  RECORD_FOUND_AFTER_TRANSPORT: { category: "patient", plainWording: "Person lost on the way was found" },
  RECORD_DIVERSION: { category: "patient", plainWording: "Transport diversion recorded" },
  RELEASE_DIVERTED_BED: { category: "both", plainWording: "Pulled bed released after transport diversion" },

  // 2.7 Urgency and gender flags
  CHANGE_URGENCY: { category: "patient", plainWording: "Clinical urgency priority changed" },
  FLAG_MOVEMENT_TURNAROUND_PRIORITY: { category: "patient", plainWording: "Movement turnaround preference recorded" },
  FLAG_REFERRAL_TURNAROUND_PRIORITY: { category: "patient", plainWording: "Referral turnaround preference recorded" },
  MARK_REFERRAL_OPENED: { category: "patient", plainWording: "Referral opened by the ward" },
  REQUEST_REFERRAL_INFORMATION: { category: "patient", plainWording: "Ward asked for more information on a referral" },
  MARK_REFERRAL_INFORMATION_MET: { category: "patient", plainWording: "Information a ward asked for was provided" },
  ASSIGN_REFERRAL: { category: "patient", plainWording: "Referral assigned to a desk" },
  LOG_REFERRAL_CONTACT: { category: "patient", plainWording: "Call about a referral logged" },
  RECORD_REFERRAL_COMMITMENT: { category: "patient", plainWording: "Response commitment on a referral recorded" },
  ASK_MORE_WARDS: { category: "patient", plainWording: "More wards asked about a referral" },
  CLOSE_WARD_TO_ADMISSIONS: { category: "bed", plainWording: "Ward closed to admissions" },
  MARK_WARD_READY_FOR_NEXT: { category: "bed", plainWording: "Ward ready for next patient marked" },
  REOPEN_WARD_TO_ADMISSIONS: { category: "bed", plainWording: "Ward reopened to admissions" },
  SET_BED_CLOSED: { category: "bed", plainWording: "Bed closed or reopened" },
  RECORD_BED_MEETING_ACTION: { category: "both", plainWording: "Bed meeting action recorded" },
  COMPLETE_BED_MEETING_ACTION: { category: "both", plainWording: "Bed meeting action done" },
  RECORD_RESTRICTIVE_PRACTICE_START: { category: "both", plainWording: "Seclusion or restraint started" },
  RECORD_RESTRICTIVE_PRACTICE_END: { category: "both", plainWording: "Seclusion or restraint ended" },
  RECORD_RESTRICTIVE_PRACTICE_FOLLOW_UP: {
    category: "both",
    plainWording: "Seclusion or restraint follow-up marked",
  },
  RECORD_WARD_INCIDENT: { category: "bed", plainWording: "Ward incident recorded" },
  CORRECT_RESTRICTIVE_PRACTICE: { category: "both", plainWording: "Seclusion or restraint entry corrected" },
  CORRECT_WARD_INCIDENT: { category: "bed", plainWording: "Ward incident corrected" },
  SET_SECLUSION_ROOM_STATUS: { category: "bed", plainWording: "Seclusion room status recorded" },
  // Closing the loop, package D (24 Oct 2026).
  MARK_CANCELLED_MOVE_CHECK: { category: "patient", plainWording: "Cancelled move check marked" },
  RECORD_ACCEPTANCE_CONDITION: { category: "patient", plainWording: "Acceptance condition recorded" },
  RECORD_EXPECTED_BED_TIME: { category: "patient", plainWording: "Ward said when the bed is expected" },
  RECORD_REFERRED_BY: { category: "patient", plainWording: "Referred by recorded" },
  MARK_ACCEPTANCE_CONDITION_MET: { category: "patient", plainWording: "Acceptance condition met" },
  RECORD_RESTRICTION_REVIEW: { category: "bed", plainWording: "Ward restriction review set" },
  MARK_CLOSURE_TRANSITION_ITEM: { category: "bed", plainWording: "Closed ward item dealt with" },
  FLAG_MOVEMENT_URGENT: { category: "patient", plainWording: "Movement flagged as clinically urgent" },
  CLEAR_MOVEMENT_URGENT_FLAG: { category: "patient", plainWording: "Clinical urgency flag cleared" },
  RECORD_MOVEMENT_GENDER: { category: "patient", plainWording: "Patient gender placement guidance recorded" },

  // 2.8 Inbox, notices, handover, broadcast, uploads
  MARK_NOTICE_READ: { category: "neither", plainWording: "Operational notice marked as read" },
  ACKNOWLEDGE_INBOX_ITEM: { category: "neither", plainWording: "Action item acknowledged" },
  COMPLETE_INBOX_ITEM: { category: "neither", plainWording: "Action item completed" },
  REOPEN_INBOX_ITEM: { category: "neither", plainWording: "Action item reopened" },
  TAKE_INBOX_ITEM_OWNERSHIP: { category: "neither", plainWording: "Action item ownership taken" },
  RELEASE_INBOX_ITEM_OWNERSHIP: { category: "neither", plainWording: "Action item ownership released" },
  SNOOZE_INBOX_ITEM: { category: "neither", plainWording: "Action item snoozed" },
  UNSNOOZE_INBOX_ITEM: { category: "neither", plainWording: "Snoozed action item returned" },
  UPLOAD_PATIENT_FORM: { category: "patient", plainWording: "Clinical document uploaded" },
  RECORD_ORDER_SIGHTED: { category: "patient", plainWording: "Transport order sighted" },
  RECORD_HANDOVER_SIGN_OFF: { category: "patient", plainWording: "Ward transfer handover signed off" },
  // Q61 (31 Oct 2026): a site's handover, signed by its site bed manager. About no one patient.
  RECORD_SITE_HANDOVER_SIGN_OFF: { category: "neither", plainWording: "Site handover signed off" },
  // Triage and risk (7 Nov 2026): a signed triage on one person.
  RECORD_TRIAGE_SIGNED: { category: "patient", plainWording: "Triage and risk assessment signed" },
  RECORD_CLINICAL_CONTACT: { category: "patient", plainWording: "Clinical liaison contact recorded" },
  DISPATCH_BROADCAST_ALERT: { category: "neither", plainWording: "Statewide broadcast directive dispatched" },
  ACKNOWLEDGE_BROADCAST_ALERT: { category: "neither", plainWording: "Broadcast directive acknowledged" },
  STAND_DOWN_BROADCAST_ALERT: { category: "neither", plainWording: "Broadcast directive stood down" },
  EXTEND_BROADCAST_ALERT: { category: "neither", plainWording: "Broadcast alert extended" },
  ADD_BROADCAST_ALERT_UNITS: { category: "neither", plainWording: "Units added to a broadcast alert" },
  RAISE_PULL_NOW: { category: "neither", plainWording: "Pull now alert raised" },
  REPLY_BROADCAST_ALERT: { category: "neither", plainWording: "Alert answered" },
  // Bed history finds a booking's events by its ward; patient history finds the change, cancel and
  // arrival by the booking's own id (a booking event carries no id yet, so it is bed history only).
  BOOK_PLANNED_ADMISSION: { category: "bed", plainWording: "Planned admission booked" },
  CHANGE_PLANNED_ADMISSION: { category: "both", plainWording: "Planned admission changed" },
  CANCEL_PLANNED_ADMISSION: { category: "both", plainWording: "Planned admission cancelled" },
  CONVERT_PLANNED_ADMISSION: { category: "both", plainWording: "Planned admission arrived on ward" },
  RECORD_SUPPORT_NOTIFICATION: { category: "patient", plainWording: "Carer, PSP or MHAS notification recorded" },
  SEND_RELEASE_SUPPORT_NOTICE: { category: "bed", plainWording: "Discharge support notice sent" },
  // Closing-the-loop package B (24 Oct 2026).
  RECORD_DISCHARGE_DEPENDENCY: { category: "bed", plainWording: "Discharge dependency recorded" },
  RECORD_DISCHARGE_PLAN_CHANGE: { category: "bed", plainWording: "Discharge plan changed" },
  // Features 37 and 13 (9 Nov 2026).
  RECORD_DISCHARGE_CHECK: { category: "patient", plainWording: "Discharge checklist item recorded" },
  RECORD_FOLLOW_UP_REPLY: { category: "patient", plainWording: "Community team follow-up reply recorded" },
  RECORD_ARRIVAL_CHECK: { category: "patient", plainWording: "Arrival checklist item recorded" },
  // v10 pass 2 (10 Oct 2026): Undo and the ward Bed board.
  UNDO_REFERRAL_DECISION: { category: "patient", plainWording: "Referral decision undone" },
  UNDO_AUDIT_REVIEW: { category: "neither", plainWording: "Governance audit review undone" },
  PLACE_IN_BED: { category: "both", plainWording: "Patient moved to another bed on the ward" },
  UNDO_PLACE_IN_BED: { category: "both", plainWording: "Bed move undone" },
  // v10 pass 3 (10 Oct 2026): the undoable steps.
  UNDO_REFER_TO_UNITS: { category: "patient", plainWording: "Referral to wards undone" },
  UNDO_ASK_MORE_WARDS: { category: "patient", plainWording: "Ask to more wards undone" },
  UNDO_ACCEPT_IN_PRINCIPLE: { category: "both", plainWording: "Acceptance undone" },
  UNDO_WARD_DECLINE: { category: "both", plainWording: "Ward decline undone" },
  UNDO_LEGAL_FORM_RECORD: { category: "patient", plainWording: "Legal form record undone" },
  UNDO_SUPPORT_NOTIFICATION: { category: "patient", plainWording: "Carer, PSP or MHAS record undone" },
  UNDO_REPATRIATION: { category: "patient", plainWording: "Repatriation record undone" },
  UNDO_FLAG_RETURN_EARLY: { category: "patient", plainWording: "Early return flag undone" },
  UNDO_HANDOVER_SIGN_OFF: { category: "neither", plainWording: "Handover sign-off undone" },
  UNDO_SITE_HANDOVER_SIGN_OFF: { category: "neither", plainWording: "Site handover sign-off undone" },
  UNDO_ED_STEP: { category: "patient", plainWording: "Emergency department step undone" },
  UNDO_TRANSPORT_STEP: { category: "both", plainWording: "Transport step undone" },
  UNDO_DEPARTURE: { category: "neither", plainWording: "Departure undone" },
  UNDO_ABSENT_WITHOUT_LEAVE: { category: "patient", plainWording: "Absence record undone" },
  UNDO_BED_MEETING_ACTION: { category: "both", plainWording: "Bed meeting action done undone" },
  UNDO_BED_STEP: {
    category: "bed",
    plainWording: "Bed, leave, hold-up, discharge date, seclusion, weekend review or escalation step undone",
  },
  UNDO_RELEASE_STEP: { category: "both", plainWording: "Release, cancellation or planned arrival undone" },
  UNDO_PATIENT_RECORD: { category: "patient", plainWording: "Order or archive undone" },

  // 2.9 World and admin
  ADVANCE_CLOCK: { category: "neither", plainWording: "Operational demonstration clock advanced" },
  RESET_SCENARIO: { category: "neither", plainWording: "Demonstration scenario reset" },
  SET_SCENARIO: { category: "neither", plainWording: "Demonstration scenario selected" },
  SET_CONFIGURATION: { category: "neither", plainWording: "Operational configuration parameters updated" },
};

/**
 * Josh, 13 Oct 2026 (A4-16): the transport officer's Delivered is raised as `PATIENT_ARRIVED` with
 * role `officer`, but the reducer then only records `transport.arrivedAt` and leaves the movement
 * open; the receiving ward confirms the arrival later. So an officer-raised `PATIENT_ARRIVED` is
 * worded as the officer recording arrival at the ward, never as the ward confirming the arrival.
 */
export function isTransportDelivery(type: string, role: string | null | undefined): boolean {
  return type === "PATIENT_ARRIVED" && role === "officer";
}

export function transportDeliveredWording(wardName?: string): string {
  return `Officer recorded arrival at ${wardName && wardName.length > 0 ? wardName : "the receiving ward"}`;
}

/** Event types the engine no longer accepts, so records saved before removal still read plainly. Audit 24-1 decision 4 removed RELEASE_BED (24 Oct 2026). */
const RETIRED_EVENT_HISTORY: Readonly<Record<string, EventTypeHistoryConfig>> = {
  RELEASE_BED: { category: "bed", plainWording: "Bed freed and returned to unit capacity" },
};

function historyConfig(type: string): EventTypeHistoryConfig | undefined {
  return EVENT_HISTORY_TABLE[type as WardFlowEvent["type"]] ?? RETIRED_EVENT_HISTORY[type];
}

/** The plain history wording for an event, with the officer's delivery told apart from arrival. */
export function eventHistoryWording(
  type: string,
  role: string | null | undefined,
  wardName?: string,
): string | undefined {
  if (isTransportDelivery(type, role)) return transportDeliveredWording(wardName);
  return historyConfig(type)?.plainWording;
}

function eventFieldString<K extends string>(event: WardFlowEvent, field: K): string | undefined {
  if (typeof event === "object" && event !== null && field in event) {
    const val = Reflect.get(event, field);
    return typeof val === "string" ? val : undefined;
  }
  return undefined;
}

/**
 * Helper to extract any recorded reason string from an event.
 */
function extractEventReason(event: WardFlowEvent): string {
  if (event.type === "RECORD_ED_MEDICAL_DETERIORATION") return "Medical Deterioration - ED Resuscitation Required";
  if (event.type === "REQUEST_WARD_STAFF" && event.reasons.length > 0) return staffRequestReasonText(event);
  for (const field of ["reason", "declineReason", "overrideReason", "stopReason", "blocker"]) {
    const val = eventFieldString(event, field);
    if (val && val.trim().length > 0) return val.trim();
  }
  // D-226: a form recorded after a Form 3E names the coordinator's listed reason.
  const after3E = eventFieldString(event, "after3EReason");
  if (isAfter3EReason(after3E)) return AFTER_3E_REASONS[after3E];
  const leavingDestination = eventFieldString(event, "leavingDestination");
  if (leavingDestination && leavingDestination.trim().length > 0) return `Destination: ${leavingDestination.trim()}`;
  const outcome = eventFieldString(event, "outcome");
  if (outcome && outcome.trim().length > 0) return `Outcome: ${outcome.trim()}`;
  return "Not recorded";
}

/**
 * Builds a single standardized history row from an event.
 * Follows the role-not-person rule and shows "Not recorded" for missing facts.
 */
export function buildHistoryEntry(event: WardFlowEvent, now: Instant): WardHistoryEntry {
  const wording = eventHistoryWording(event.type, event.role) ?? event.type;
  // H1 (D-210 (Josh, 14 Nov 2026), ruling 1): a step that waited shows the time it was done and when it was sent.
  const sentAt = Reflect.get(event, "sentAt");
  const offline = Number.isSafeInteger(sentAt) ? `${wording} (${enteredOfflineNote(sentAt as number, now)})` : wording;
  // D-339 item 3: a step typed in after an outage shows when it really happened beside its entry time.
  const happenedAt = readHappenedAt(event);
  const summary =
    happenedAt === null ? offline : `${offline}. ${enteredLateNote(happenedAt, now, readLateReason(event))}`;

  const time =
    event.now !== undefined && typeof event.now === "number" && Number.isFinite(event.now)
      ? // A history row can be from any day, so its time always says which day relative to `now`.
        formatInstantWithDay(event.now, now)
      : "Not recorded";

  const instant =
    event.now !== undefined && typeof event.now === "number" && Number.isFinite(event.now) ? event.now : "Not recorded";

  const role = event.role ?? "Not recorded";
  const who = event.role ? (WARD_FLOW_ROLE_LABELS[event.role] ?? event.role) : "Not recorded";

  const reason = extractEventReason(event);

  const relatedLinks: WardHistoryEntry["relatedLinks"] = {};

  const movementId = eventFieldString(event, "movementId");
  if (movementId && movementId.length > 0) relatedLinks.movementId = movementId;
  const bedId = eventFieldString(event, "bedId");
  if (bedId && bedId.length > 0) relatedLinks.bedId = bedId;
  const unitId = eventFieldString(event, "unitId");
  if (unitId && unitId.length > 0) relatedLinks.unitId = unitId;
  const actingUnitId = eventFieldString(event, "actingUnitId");
  if (actingUnitId && actingUnitId.length > 0) relatedLinks.unitId = actingUnitId;
  const referralId = eventFieldString(event, "referralId");
  if (referralId && referralId.length > 0) relatedLinks.referralId = referralId;
  const admissionId = eventFieldString(event, "admissionId");
  if (admissionId && admissionId.length > 0) relatedLinks.admissionId = admissionId;

  return {
    time,
    instant,
    summary,
    who,
    role,
    reason,
    relatedLinks,
  };
}

/**
 * The standard boundary notice indicating that events occurring prior to the current log
 * are not recorded.
 */
export const EARLIER_HISTORY_NOT_RECORDED_ENTRY: WardHistoryEntry = {
  time: "Not recorded",
  instant: "Not recorded",
  summary: "Earlier history not recorded",
  who: "Not recorded",
  role: "Not recorded",
  reason: "Not recorded",
  relatedLinks: {},
};

/**
 * Pure read-only selector returning one patient's record history (by movement, admission or
 * referral id; archived D-14 keeps the patient link out) over a plain array of events.
 * Agnostic of storage; prepends "Earlier history not recorded".
 */
export function selectPatientHistory(
  events: readonly WardFlowEvent[],
  recordId: string,
  now: Instant,
): readonly WardHistoryEntry[] {
  if (!recordId) {
    return [EARLIER_HISTORY_NOT_RECORDED_ENTRY];
  }

  const matchingEntries: WardHistoryEntry[] = [];

  for (const event of events) {
    const config = historyConfig(event.type);
    if (!config || (config.category !== "patient" && config.category !== "both")) continue;

    // Archived D-14 (patient link is default-deny): match on the record ids only, never the patient link.
    const matchesPatient =
      eventFieldString(event, "movementId") === recordId ||
      eventFieldString(event, "admissionId") === recordId ||
      eventFieldString(event, "referralId") === recordId ||
      eventFieldString(event, "plannedAdmissionId") === recordId ||
      // Bed meeting actions name their bed request or stay as `subject.id`.
      ("subject" in event && event.subject.id === recordId) ||
      // An observation level change names its movement or stay inside `target`.
      (event.type === "RECORD_OBSERVATION_LEVEL" &&
        (event.target.kind === "movement" ? event.target.movementId : event.target.admissionId) === recordId);

    if (matchesPatient) {
      matchingEntries.push(buildHistoryEntry(event, now));
    }
  }

  return [EARLIER_HISTORY_NOT_RECORDED_ENTRY, ...matchingEntries];
}

/**
 * Pure read-only selector returning bed/unit history over a plain array of events.
 * Agnostic of storage; prepends "Earlier history not recorded".
 */
export function selectBedHistory(
  events: readonly WardFlowEvent[],
  unitId: string,
  now: Instant,
  bedId?: string,
): readonly WardHistoryEntry[] {
  if (!unitId) {
    return [EARLIER_HISTORY_NOT_RECORDED_ENTRY];
  }

  const matchingEntries: WardHistoryEntry[] = [];

  for (const event of events) {
    const config = historyConfig(event.type);
    if (!config || (config.category !== "bed" && config.category !== "both")) continue;

    const unit = eventFieldString(event, "unitId");
    const actingUnit = eventFieldString(event, "actingUnitId");
    const bed = eventFieldString(event, "bedId");
    const release = eventFieldString(event, "releaseId");
    const matchesUnit = unit === unitId || actingUnit === unitId;
    const matchesBed = bedId ? bed === bedId || release === bedId : true;

    if (matchesUnit && matchesBed) {
      matchingEntries.push(buildHistoryEntry(event, now));
    }
  }

  return [EARLIER_HISTORY_NOT_RECORDED_ENTRY, ...matchingEntries];
}
