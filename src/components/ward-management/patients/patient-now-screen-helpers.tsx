"use client";

// The patient page's small shared pieces: the stage detail and transport legal-status readings, the
// record tab keys. Split out of `patient-now-screen.tsx` so
// the screen and its section files share them without importing one another.
import type { Movement } from "@/components/ward-management/ward-model";
import type { Patient } from "@/components/ward-management/ward-patients";
import { recordedByWords } from "@/components/ward-management/ward-flow-roles";
import type { LateEntry } from "@/components/ward-management/ward-entered-late";
import type { PatientMode } from "./patient-mode";
import { type PatientStatusContext, buildPatientStatus } from "./patient-status-card";
import { STAGES, clockOn } from "./patient-now-records";

export interface PatientNowScreenProps {
  patientId?: string;
  movementId?: string;
  initialTaskAction?: "refer" | "contact";
  initialExampleId?: "WF-009" | "WF-004";
  /** DR-11: the tab title. The movement route passes "Movement record — Ward Flow"; never a name. */
  documentTitle?: string;
}

export type LateStep = {
  title: string;
  description: string;
  confirmLabel: string;
  required?: boolean;
  onSave: (late: LateEntry) => void;
};

/**
 * Ward, site and emergency-department names read from the one data layer (`ward-sites.ts`) that
 * owns them, rather than typed a second time here — `tests/ward-flow-data-boundary.test.ts` fails
 * closed on any file outside that layer stating one of these names as its own string literal.
 */
export interface StagePresentationDetail {
  statusText: string;
  badgeTone: "good" | "danger" | "warn" | "neutral" | "accent";
  summary: string;
  milestones: Array<{ time?: string; label: string; detail: string }>;
}

export function getStageBedflowDetail(stageId: string, liveMovement?: Movement, now?: number): StagePresentationDetail {
  if (!liveMovement)
    return {
      statusText: "Not recorded",
      badgeTone: "neutral",
      summary: "No linked movement displayed.",
      milestones: [],
    };
  const changes = liveMovement.stageChanges.filter((change) => change.to === stageId);
  const current = liveMovement.stage === stageId;
  const stageIndex = STAGES.findIndex((stage) => stage.id === stageId);
  const currentIndex = STAGES.findIndex((stage) => stage.id === liveMovement.stage);
  // A stage before the current one with no recorded change is placed, never marked complete: no
  // transition or time is inferred.
  const earlier = !current && stageIndex >= 0 && currentIndex >= 0 && stageIndex < currentIndex;
  return {
    statusText: current
      ? "Current stage"
      : changes.length
        ? "Recorded"
        : earlier
          ? "No time recorded"
          : "Not reached yet",
    badgeTone: current ? "accent" : "neutral",
    summary: current
      ? `Current movement stage: ${STAGES.find((stage) => stage.id === stageId)?.label ?? stageId}.`
      : changes.length
        ? "Recorded stage changes for this stage."
        : earlier
          ? "Before the current stage."
          : "Not reached yet.",
    milestones: changes.map((change) => ({
      time: clockOn(change.at, now),
      label: "Stage recorded",
      detail: `Recorded by ${recordedByWords(change.by)}${change.reason ? `: ${change.reason}` : ""}.`,
    })),
  };
}

export function formatTransportLegalStatus(status?: string): string {
  if (!status) return "Not recorded";
  if (status === "involuntary") return "Involuntary";
  if (status === "voluntary") return "Voluntary";
  return status;
}

export type TabKey = "now" | "history" | "community" | "details" | "documents";

/**
 * R-MOVE-8 (REG2-6): the header's one movement figure after the wait. The stage rail is the page's
 * one progress count, so this says the ward ETA (or else the booking estimate) and the next step, never a count
 * that changes meaning between "clear to move" and "steps done".
 */
export function etaAndNext(
  mode: PatientMode,
  context: PatientStatusContext,
): { value: string; label: string; next: string } {
  const movement = context.movement;
  const job = movement?.transport && movement.transport.cancelledAt === undefined ? movement.transport : undefined;
  const wardEtaAt = movement?.arrivalDetails?.estimatedArrivalAt;
  const etaAt = wardEtaAt ?? job?.estimatedAt;
  // D-221 item 1: until the ward has its own ETA the figure is the booking estimate, and says so.
  const etaName = wardEtaAt !== undefined ? "ward ETA" : "booking estimate";
  let next: string;
  if (job?.diversion !== undefined) {
    next = "review the bed";
  } else if (mode === "find") {
    next = "bed agreed";
  } else if (mode === "held") {
    const gate = buildPatientStatus(mode, context).cells.find((cell) => !cell.clear);
    next =
      gate === undefined
        ? "handover"
        : gate.key === "bed"
          ? "pull bed"
          : gate.key === "clearance"
            ? "clearance"
            : "transport booked";
  } else {
    next = job?.collectedAt === undefined ? "collection" : "arrival";
  }
  if (job?.diversion !== undefined || etaAt === undefined) return { value: next, label: "next step", next };
  return { value: clockOn(etaAt, context.now), label: `${etaName} · next: ${next}`, next };
}

/**
 * The Legal status figure: the status's first word ("Voluntary"), but "Not recorded" stays whole
 * rather than shrinking to "Not" or "Legal".
 */
export function legalStatusFigure(status: string | undefined): string {
  const words = status?.trim();
  if (!words || /^(?:legal status )?not recorded$/i.test(words)) return "Not recorded";
  return words.split(" ")[0] ?? "Not recorded";
}

const NO_CARER_ANSWERS = ["No carer or support person", "Not asked yet"];

/**
 * R2-13-11: a carer or support person recorded on the patient's own record. "No carer or support
 * person" and "Not asked yet" are answers to the same question and name nobody.
 */
export function carerRecorded(patient: Pick<Patient, "supportPersonName" | "supportPersonRole"> | undefined): boolean {
  const role = patient?.supportPersonRole?.trim() ?? "";
  if (NO_CARER_ANSWERS.includes(role)) return false;
  return role !== "" || Boolean(patient?.supportPersonName?.trim());
}
