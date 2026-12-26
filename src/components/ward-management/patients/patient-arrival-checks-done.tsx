"use client";

import type { AdmissionChecklistItem } from "@/components/ward-management/ward-admission-checklist";
import { StatusGlyph } from "@/components/wf";
import styles from "./patient-arrival-checks-done.module.css";

/** R2-13-14: what the ED can mark done for the ward that is about to receive the person. */
const SHOWN_WHEN_DONE = ["contraband_search", "interpreter_booked", "aboriginal_liaison_offered"];

/**
 * R2-13-14: the ED's finished arrival tasks, on the patient page for the accepting ward, which
 * otherwise hears of them only while they are outstanding. The line names no language, so language
 * and identity never sit together (R-2026-09-04-A).
 */
export function PatientArrivalChecksDone({ checklist }: { checklist: readonly AdmissionChecklistItem[] }) {
  const done = checklist.filter((item) => item.state === "done" && SHOWN_WHEN_DONE.includes(item.key));
  if (done.length === 0) return null;
  return (
    <section className={styles.done} aria-label="Done by the ED" data-testid="ward-patient-arrival-checks-done">
      <h3 className={styles.title}>Done by the ED</h3>
      <ul className={styles.list}>
        {done.map((item) => (
          <li key={item.key} data-item={item.key}>
            <StatusGlyph tone="success" size={9} />
            {item.key === "contraband_search" ? "Contraband search done" : item.label}
          </li>
        ))}
      </ul>
    </section>
  );
}
