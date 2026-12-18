"use client";

// After a ward declines (item 15, 18 Dec 2026): the coordinator's desk is told, with one tap to open
// that person's peek, where Ask wards is. There is no shared way to open the Ask wards sheet itself,
// so the button says what it does ("Open <person>"). It never opens by itself
// and nothing is ticked or ranked (D-71); D-445 item 5 (pre-ticking fitting wards) is a held mock-up
// and is not built here. It speaks only for a decline that arrives while the desk is open, never for
// declines already on the record when the page loads, and only while the person has no live request.
import { useEffect, useRef } from "react";
import { useOptionalToast } from "@/components/wf";
import { useOptionalWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { useRouteRole } from "@/components/ward-management/ward-role-gate";
import { refusalDeclines } from "@/components/ward-management/ward-waitlist";
import { resolveSubjectPatient } from "@/components/ward-management/ward-patient-resolver";
import { openPatientPeek } from "@/components/ward-management/shell/patient-peek-bus";

export function DeclineAskWardsPrompt() {
  const world = useOptionalWardFlowSelect("movements", "patients", "referrals", "units", "sessionAdopted");
  const { movements, patients, referrals, units, sessionAdopted } = world ?? {
    movements: [],
    patients: [],
    referrals: [],
    units: [],
    sessionAdopted: false,
  };
  const role = useRouteRole();
  const toast = useOptionalToast();
  // Declines seen so far, per person. Null until the saved session has been read.
  const seen = useRef<Map<string, number> | null>(null);
  useEffect(() => {
    if (!sessionAdopted) return;
    const known = seen.current;
    const next = new Map<string, number>();
    for (const movement of movements) {
      const count = refusalDeclines(movement).length;
      next.set(movement.id, count);
      if (known === null || role !== "coordinator" || !toast) continue;
      if (count <= (known.get(movement.id) ?? count) || movement.referredUnitIds.length > 0) continue;
      const last = refusalDeclines(movement).at(-1);
      const ward = units.find((unit) => unit.id === last?.unitId)?.name ?? "A ward";
      const person = resolveSubjectPatient(movement, { patients, referrals, movements }).formalName;
      toast.push({
        tone: "info",
        title: `${ward} declined ${person}`,
        body: "No ward is asked now. You can ask other wards.",
        action: { label: `Open ${person}`, onAction: () => openPatientPeek(movement.id) },
        testId: "decline-ask-wards-toast",
      });
    }
    seen.current = next;
  }, [movements, patients, referrals, units, sessionAdopted, role, toast]);
  return null;
}
