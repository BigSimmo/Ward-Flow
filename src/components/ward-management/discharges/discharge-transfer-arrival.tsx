"use client";

import { Button } from "@/components/wf";
import type { DischargeRecord, WardRecordActor } from "../ward-discharge-records";
import { useWardFlowClock, useWardFlowSelect } from "../ward-flow-provider";
import { useWardFormSave } from "../use-ward-form-save";
import styles from "./discharges-third-edition.module.css";

/** R2-3-6: a move to another ward with no arrival recorded. It stays listed until this is cleared or they arrive. */
export function DischargeTransferArrival({ record, actor }: { record: DischargeRecord; actor: WardRecordActor }) {
  const { dispatch } = useWardFlowSelect("dispatch");
  const now = useWardFlowClock();
  const save = useWardFormSave(record.admissionId);
  if (record.stillOpen !== "transfer_arrival") return null;
  const role =
    actor.role === "coordinator" || (actor.role === "ward" && actor.actingUnitId === record.unitId) ? actor.role : null;
  return (
    <section aria-label="Arrival at the next ward" className={styles.drawerSection}>
      <h4>Arrival at the next ward</h4>
      <p>No arrival recorded. This stays listed until an arrival is recorded or someone clears it.</p>
      {save.error ? <p role="alert">{save.error}</p> : null}
      {role ? (
        <Button
          onClick={() =>
            save.submit(
              () =>
                dispatch({
                  type: "CLOSE_TRANSFER_ARRIVAL_CHECK",
                  role,
                  now,
                  admissionId: record.admissionId,
                  actingUnitId: record.unitId,
                }),
              () => {},
            )
          }
        >
          Clear
        </Button>
      ) : null}
    </section>
  );
}
