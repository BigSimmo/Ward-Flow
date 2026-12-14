import type { Instant } from "./ward-clock";
import type { WardFlowRole } from "./ward-flow-roles";

/**
 * FLOW-17 (D-441 item 5, Josh, 14 Dec 2026, mock-up first): a person added with the UMRN "to
 * allocate later" gets it once it is allocated, from their record. Only a blank UMRN is filled;
 * a recorded one is never changed here. The UMRN is typed text.
 */
export type RecordPatientUmrnEvent = {
  type: "RECORD_PATIENT_UMRN";
  role: WardFlowRole;
  now: Instant;
  patientId: string;
  umrn: string;
};
