"use client";

// Simplification 26 Nov 2026 (area 3, item 3, first slice): two of the Bed board's own tools,
// "Clinically ready since" and the ward's tentative diagnosis, in the Ward bed drawer. They reuse
// the Board's controls and send the same events (SET_CLINICALLY_READY, RECORD_WARD_DIAGNOSIS), so
// the two pages record one fact the same way until /board folds into Ward home.

import { useState, type ComponentProps } from "react";
import { Button } from "@/components/wf";
import type { WardRaise } from "@/components/ward-management/ward-flow-raise";
import type { WardCommandDispatch } from "@/components/ward-management/ward-shared-client";
import type { Unit } from "@/components/ward-management/ward-model";
import type { DelayedDischargeReason } from "@/components/ward-management/ward-admissions";
import { useWardFlowClock, useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { useRoleGate } from "@/components/ward-management/ward-role-gate";
import { usePermitFor } from "@/components/ward-management/shell/use-permit";
import type { Change } from "@/components/ward-management/ward-permit";
import { buildOccupants } from "../board/ward-board-model";
import { ClinicallyReadyControl } from "../board/ward-board-clinically-ready";
import { WardDiagnosisControl } from "../board/ward-board-ward-diagnosis";
import styles from "./ward-bed-dossier-drawer.module.css";

export type WardBedBoardTools = {
  raise: WardRaise;
  /** Sends the command and says the outcome on the ward page's toast. */
  record: (record: () => ReturnType<WardCommandDispatch>, success: string) => void;
  /** Clears the clinically ready record and offers its Undo on the ward page's toast (REG-95). */
  clearReady: ComponentProps<typeof ClinicallyReadyControl>["onClear"];
};

type Which = "ready" | "diagnosis";

export function WardBedBoardTool({
  which,
  unit,
  admissionId,
  tools,
  linkedReason,
  askingWhy,
  holdUp,
}: {
  which: Which;
  unit: Unit;
  admissionId: string;
  tools: WardBedBoardTools;
  /** A2 / CP 23a: the reason comes from the one "Why are they not leaving?" answer, shown read-only. */
  linkedReason?: DelayedDischargeReason | null;
  /** The picker is asking for the reason right now, so the read-only line does not say to record it first. */
  askingWhy?: boolean;
  /** MOCK-UP CARE-1: the recorded hold-up word, named when it is not on the delay list. */
  holdUp?: string;
}) {
  const { admissions, dayZero, leaveBeds, resolvePatientIdentity } = useWardFlowSelect(
    "admissions",
    "dayZero",
    "leaveBeds",
    "resolvePatientIdentity",
  );
  const now = useWardFlowClock();
  // Mock-up U37 (30 Nov 2026): the diagnosis picker folds behind its button, so the bed's own steps
  // are not pushed below an open list of blocks.
  const [diagnosisOpen, setDiagnosisOpen] = useState(false);
  const roleGate = useRoleGate();
  const permitFor = usePermitFor();
  const may = (eventType: "SET_CLINICALLY_READY" | "RECORD_WARD_DIAGNOSIS") =>
    roleGate(eventType).allowed && permitFor({ type: eventType, actingUnitId: unit.id } as Change).kind !== "never";
  const occupant = buildOccupants(unit, admissions, now, leaveBeds).find((entry) => entry.key === admissionId);
  if (!occupant) return null;
  const nameFor = (id: string) => {
    const resolved = resolvePatientIdentity(admissions.find((entry) => entry.id === id) ?? { id });
    return resolved.patient ? resolved.formalName : "the patient (name not recorded)";
  };
  const report = (record: () => ReturnType<WardCommandDispatch>, success: string) => tools.record(record, success);

  if (which === "diagnosis") {
    if (!may("RECORD_WARD_DIAGNOSIS")) return null;
    return (
      <div className={`${styles.cardInner} ${styles.boardTool}`} data-testid="ward-drawer-ward-diagnosis">
        {diagnosisOpen ? (
          <WardDiagnosisControl
            key={occupant.key}
            occupant={occupant}
            unitId={unit.id}
            raise={tools.raise}
            dispatchAndReport={report}
          />
        ) : (
          // Audit V5-12 (13 Dec 2026): a quiet inline step, as Change observation level is.
          <Button
            variant="ghost"
            size="sm"
            className={styles.inlineChange}
            aria-expanded={false}
            onClick={() => setDiagnosisOpen(true)}
            data-testid="ward-drawer-ward-diagnosis-open"
          >
            {occupant.wardDiagnosis ? "Change the ward's diagnosis" : "Record the ward's diagnosis"}
          </Button>
        )}
      </div>
    );
  }
  if (occupant.days === null || !may("SET_CLINICALLY_READY")) return null;
  return (
    <div className={`${styles.cardInner} ${styles.boardTool}`} data-testid="ward-drawer-clinically-ready">
      <ClinicallyReadyControl
        key={`${occupant.key}-${occupant.clinicallyReady?.since ?? ""}-${occupant.clinicallyReady?.reason ?? ""}`}
        occupant={occupant}
        arrivedAt={admissions.find((entry) => entry.id === occupant.key)?.arrivedAt ?? null}
        unitId={unit.id}
        now={now}
        dayZero={dayZero}
        raise={tools.raise}
        dispatchAndReport={report}
        onClear={tools.clearReady}
        nameFor={nameFor}
        linkedReason={linkedReason}
        askingWhy={askingWhy}
        holdUp={holdUp}
      />
    </div>
  );
}
