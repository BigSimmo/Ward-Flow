"use client";

import { ignoreUnavailableActivation } from "@/components/ui-primitives";
import { buttonClass } from "@/components/wf";
import type { WardFlowRole } from "@/components/ward-management/ward-flow-events";
import type { useRoleGate } from "@/components/ward-management/ward-role-gate";
import { WardRangTick } from "@/components/ward-management/ward-rang-tick";
import styles from "@/components/ward-management/patients/patient-transit-operations.module.css";

/**
 * FE-26 and FE-66: under a ward already asked, the desk records that ward's yes. Its words never read
 * as asking the ward, and the coordinator can say the ward rang. A ward desk answers for itself.
 */
export function AskedWardAnswer({
  unit,
  role,
  fits,
  waitsForBed,
  gate,
  wardRang,
  onWardRang,
  onRecord,
}: {
  unit: { id: string; name: string };
  role: WardFlowRole;
  fits: boolean;
  /** D-328: only a bed is missing, so the ward can say yes and wait for one, as the engine allows. */
  waitsForBed: boolean;
  gate: ReturnType<ReturnType<typeof useRoleGate>>;
  wardRang: boolean;
  onWardRang: (rang: boolean) => void;
  onRecord: () => void;
}) {
  const available = (fits || waitsForBed) && gate.allowed;
  const words = role === "ward" ? `Accept at ${unit.name}` : `Record that ${unit.name} said yes`;
  return (
    <>
      {role === "coordinator" && available ? (
        <div className={styles.askedAnswer}>
          <WardRangTick
            wardName={unit.name}
            checked={wardRang}
            onChange={onWardRang}
            testId={`ward-ask-ward-rang-${unit.id}`}
          />
        </div>
      ) : null}
      <button
        type="button"
        className={buttonClass({ variant: "ghost", size: "sm" })}
        aria-disabled={available ? undefined : "true"}
        aria-describedby={gate.buttonProps["aria-describedby"]}
        onClick={available ? onRecord : ignoreUnavailableActivation}
      >
        {waitsForBed ? `${words}, wait for a bed` : words}
      </button>
      {gate.note}
    </>
  );
}
