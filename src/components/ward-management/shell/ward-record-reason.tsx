"use client";

import { useState, type ReactNode } from "react";

import { OnBehalfReasonForm } from "../on-behalf-reason-form-lazy";
import type { OnBehalfReasonId } from "../ward-on-behalf-reason";
import { WardGround } from "../ward-shell";
import styles from "./ward-access.module.css";

/**
 * REG-35: a coordinator says why before a patient's record opens, however it was reached. Asked once
 * for each record: going between that person's patient and movement pages, or back to it, does not ask
 * again until another person's record is opened. Any other desk opens its own patients and gives no
 * reason (D-80 item 17), and a break glass opening already has one.
 */
export function RecordReasonGate({
  patientId,
  ask,
  children,
}: {
  patientId: string;
  /** False for an opening that gives no reason: another desk, or no log to keep it in. */
  ask: boolean;
  children: (reason: OnBehalfReasonId | undefined) => ReactNode;
}) {
  const [given, setGiven] = useState<{ record: string; reason: OnBehalfReasonId } | null>(null);
  const reason = given?.record === patientId ? given.reason : undefined;
  if (!ask || reason) return <>{children(reason)}</>;
  return (
    <WardGround>
      <main className={styles.closed} data-testid="ward-record-reason">
        <h1>Open this patient&apos;s record</h1>
        <OnBehalfReasonForm
          key={patientId}
          about="patient"
          testId="ward-record-reason-form"
          onOpen={(chosen) => setGiven({ record: patientId, reason: chosen })}
        />
      </main>
    </WardGround>
  );
}
