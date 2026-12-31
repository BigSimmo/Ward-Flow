"use client";

import { useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { StatusGlyph } from "@/components/wf";
import { bedWords, staysWithoutBed } from "./ward-bed-at-check-in";
import type { BedItem } from "./ward-bed-tone";
import styles from "./ward-stays-without-bed.module.css";

/** MR-21: a row of their own for each person checked in here whom no bed shows. */
export function WardStaysWithoutBed({ unitId, beds }: { unitId: string; beds: readonly BedItem[] }) {
  const { admissions, resolvePatientIdentity } = useWardFlowSelect("admissions", "resolvePatientIdentity");
  const stays = beds.length === 0 ? [] : staysWithoutBed(admissions, unitId, beds);
  if (stays.length === 0) return null;
  return (
    <section aria-label="On the ward without a bed" className={styles.wrap} data-testid="ward-stays-without-bed">
      <h3 className={styles.title}>On the ward without a bed</h3>
      <ul className={styles.list}>
        {stays.map((stay) => {
          const who = resolvePatientIdentity(stay);
          return (
            <li key={stay.id} className={styles.row} data-testid={`ward-stay-without-bed-${stay.id}`}>
              <StatusGlyph tone="warning" size={9} />
              <span>
                <b>{who.patient ? who.formalName : "Name not recorded"}</b>
                {stay.bedNumber === undefined
                  ? " · No bed recorded"
                  : ` · Recorded in ${bedWords(stay.bedNumber)}, which is not ready`}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
