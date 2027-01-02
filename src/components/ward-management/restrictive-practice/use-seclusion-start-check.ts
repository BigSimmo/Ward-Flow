"use client";

import { voluntaryAbsence } from "../ward-absence-words";
import type { Instant } from "../ward-clock";
import { useWardFlowSelect } from "../ward-flow-provider";
import type { Unit } from "../ward-model";
import { formatInstantWithDay } from "../ward-clock";
import { leaveStateWords } from "../ward-model-leave";
import { overlapRefusal, startWhileAwayRefusal } from "./restrictive-practice-clash";
import type { RestrictivePractice } from "./ward-restrictive-practice";

/** For both start forms: who is out on leave or absent, and the engine's own refusal before saving. */
export function useSeclusionStartCheck(now: Instant) {
  const flow = useWardFlowSelect("leaveBeds", "admissions", "movements", "patients");
  const leaveOf = (admissionId: string) => flow.leaveBeds.find((leave) => leave.admissionId === admissionId);
  const atEdSince = (admissionId: string) =>
    flow.admissions.find((stay) => stay.id === admissionId)?.awayAtEmergencyDepartmentSince;
  return {
    awayWords(admissionId: string): string | undefined {
      const leave = leaveOf(admissionId);
      if (leave) return leaveStateWords(leave, now, voluntaryAbsence(leave, flow));
      const since = atEdSince(admissionId);
      return typeof since === "number" ? `Away at an ED since ${formatInstantWithDay(since, now)}` : undefined;
    },
    refusal(unit: Unit, admissionId: string, practice: RestrictivePractice, startedAt: Instant | undefined) {
      if (startedAt === undefined) return undefined;
      const start = { practice, startedAt };
      return (
        startWhileAwayRefusal(leaveOf(admissionId), start, atEdSince(admissionId)) ??
        overlapRefusal(unit.restrictivePractice?.episodes ?? [], admissionId, start, now)
      );
    },
  };
}
