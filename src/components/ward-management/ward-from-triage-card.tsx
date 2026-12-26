"use client";

/**
 * F45 (clinical sitting 26 Dec 2026, Q3): New referral shows what the person's last signed triage
 * recorded, with its date and a way to read it. Read only: it fills in nothing on the form.
 */
import dynamic from "next/dynamic";
import { useState } from "react";

import { withLoadRetry } from "@/components/ward-management/load-retry";
import { useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { recordedFactSource } from "@/components/ward-management/ward-recorded-facts";
import { triageFacts } from "@/components/ward-management/ward-triage-facts";

import styles from "./ward-from-triage-card.module.css";
import { triagesFor } from "@/components/ward-management/triage/triage-record";

const SignedTriageSheet = dynamic(
  withLoadRetry(() => import("./triage/signed-triage-sheet").then((m) => m.SignedTriageSheet)),
);

export function FromTriageCard({ patientId }: { patientId: string | undefined }) {
  const { triages, dayZero } = useWardFlowSelect("triages", "dayZero");
  const [open, setOpen] = useState(false);
  const latest = triagesFor(triages, patientId)[0];
  if (!latest) return null;
  const { risk, legal } = triageFacts(latest);
  return (
    <section className={styles.card} aria-labelledby="ward-from-triage-title" data-testid="ward-referral-from-triage">
      <div className={styles.head}>
        <h3 id="ward-from-triage-title" className={styles.title}>
          {recordedFactSource(risk, dayZero)}
        </h3>
        <button type="button" className={styles.open} onClick={() => setOpen(true)}>
          Open triage
        </button>
      </div>
      <dl className={styles.facts}>
        <dt>Risk</dt>
        <dd>{risk.words}</dd>
        <dt>Legal</dt>
        <dd>{legal.words}</dd>
      </dl>
      <p className={styles.note}>Read only. Nothing below is filled in from this.</p>
      {open ? <SignedTriageSheet record={latest} dayZero={dayZero} onClose={() => setOpen(false)} /> : null}
    </section>
  );
}
