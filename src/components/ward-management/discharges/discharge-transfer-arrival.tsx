"use client";

import { Button } from "@/components/wf";
import type { DischargeRecord, WardRecordActor } from "../ward-discharge-records";
import { useWardRaise } from "../ward-flow-raise";
import { SaveFailedLine } from "../ward-save-failed-line";
import { useWardFormSave } from "../use-ward-form-save";
import styles from "./discharges-third-edition.module.css";

/** R2-3-6: a move to another ward with no arrival recorded. It stays listed until this is cleared or they arrive. */
export function DischargeTransferArrival({ record, actor }: { record: DischargeRecord; actor: WardRecordActor }) {
  const save = useWardFormSave(record.admissionId);
  const raise = useWardRaise(actor.role === "coordinator" ? "coordinator" : "ward");
  if (record.stillOpen !== "transfer_arrival") return null;
  const mayClear = actor.role === "coordinator" || (actor.role === "ward" && actor.actingUnitId === record.unitId);
  return (
    <section aria-label="Arrival at the next ward" className={styles.drawerSection}>
      <h4>Arrival at the next ward</h4>
      <p>No arrival recorded. This stays listed until an arrival is recorded or someone clears it.</p>
      <SaveFailedLine save={save} />
      {mayClear ? (
        <Button
          onClick={() =>
            save.submit(
              () =>
                raise("CLOSE_TRANSFER_ARRIVAL_CHECK", {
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
