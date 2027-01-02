"use client";

/**
 * Triage and risk on the patient record (built 7 Nov 2026): the person's signed triages, newest
 * first, as their codes in words, and the Triage action that opens a new, blank triage for them.
 * Shown on the record's Now tab for a desk that may triage or when a triage is on record. A signed
 * triage keeps codes only, so this never shows typed text. Synthetic data only.
 */
import { ClipboardList } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useState } from "react";

import { Icon, InfoTip, buttonClass } from "@/components/wf";
import { useCanOpenHref, useIsDatesOnlyStay } from "@/components/ward-management/shell/ward-access";
import { withLoadRetry } from "@/components/ward-management/load-retry";
import { useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { WARD_TRIAGE_NEW_HREF } from "@/components/ward-management/ward-nav";
import { triageLegalWords } from "@/components/ward-management/ward-triage-facts";
import { useRoleGate } from "@/components/ward-management/ward-role-gate";

import { triageHrefFor } from "@/components/ward-management/triage-href";
import { REVIEW, TIER_LONG, triagesFor, type TriageSignedRecord } from "./triage-record";
import { triageSignedLine } from "./triage-signed-line";
import styles from "./patient-triage-card.module.css";

const REVIEW_NAME: Readonly<Record<string, string>> = Object.fromEntries(REVIEW);

export { triageSignedLine };

// Q3 (clinical sitting 26 Dec 2026): the signed triage opens to read only. Loaded when opened.
const SignedTriageSheet = dynamic(
  withLoadRetry(() => import("./signed-triage-sheet").then((m) => m.SignedTriageSheet)),
);

/** One signed triage in words: urgency, outcome, legal status as chosen, the review and the flag count. */
export function triageRecordWords(record: TriageSignedRecord): string[] {
  const flags = record.riskFlags.length;
  return [
    `Urgency ${record.urgency}, ${TIER_LONG[record.urgency].toLowerCase()}`,
    record.outcome,
    record.legal === "nyr" ? "Legal status not recorded" : triageLegalWords(record),
    `Review risk by ${(REVIEW_NAME[record.review] ?? "not set").toLowerCase()}`,
    flags ? `${flags} risk ${flags === 1 ? "flag" : "flags"} present` : "No risk flags marked present",
  ];
}

export function PatientTriageCard({
  patientId,
  reading,
  onReadingChange,
}: {
  patientId: string | undefined;
  /** The page opens the signed triage from its Risk line too; without these the card keeps its own state. */
  reading?: boolean;
  onReadingChange?: (open: boolean) => void;
}) {
  const [ownReading, setOwnReading] = useState(false);
  const readOpen = reading ?? ownReading;
  const setReadOpen = onReadingChange ?? setOwnReading;
  const { triages, dayZero } = useWardFlowSelect("triages", "dayZero");
  const canOpen = useCanOpenHref();
  // Fix 20: this desk is not sent a dates-only person's triages, so it is never told that none is saved.
  const withheld = useIsDatesOnlyStay()(patientId);
  const gate = useRoleGate({ patientId })("RECORD_TRIAGE_SIGNED");
  if (!patientId) return null;
  const signed = triagesFor(triages, patientId);
  const canTriage = gate.allowed && canOpen(WARD_TRIAGE_NEW_HREF);
  if (!canTriage && signed.length === 0) return null;
  const latest = signed[0];
  const meta = withheld ? "" : signed.length ? `${signed.length} signed` : "SMHMR900 and SMHMR905";
  // Version 2 (12 Nov 2026): a row of the Now page's small card, in the status rows' own form: a
  // tinted icon, the title over what is on record, and the one action on the right edge.
  return (
    <section
      className={styles.row}
      aria-labelledby="patient-triage-title"
      data-testid="patient-triage-card"
      data-now-tile=""
    >
      <span className={styles.chip} aria-hidden="true">
        <Icon icon={ClipboardList} size={16} />
      </span>
      <div className={styles.text}>
        <div className={styles.top}>
          <h2 id="patient-triage-title" className={styles.title}>
            Triage and risk
          </h2>
          <span className={styles.meta}>{meta}</span>
        </div>
        {latest ? (
          <>
            <p className={styles.signed} data-testid="patient-triage-signed">
              {triageSignedLine(latest, dayZero)}
            </p>
            <ul className={styles.facts} aria-label="Last signed triage">
              {triageRecordWords(latest).map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
            <button
              type="button"
              className={styles.read}
              onClick={() => setReadOpen(true)}
              data-testid="patient-triage-read"
            >
              Open triage
            </button>
          </>
        ) : withheld ? (
          <p className={styles.quiet}>Withheld, dates only</p>
        ) : (
          // V3-22 (13 Dec 2026 audit): the short fact on the card; how the form opens is in the ⓘ.
          <p className={styles.quiet}>
            {/* R2-13-13 (Q2, 26 Dec 2026): the referral's tick is the sender's word; this is about this app. */}
            No triage form saved here{" "}
            <InfoTip about="the triage form">Triage opens a blank form, with nothing pre-selected.</InfoTip>
          </p>
        )}
      </div>
      {canTriage && !withheld ? (
        <Link
          href={triageHrefFor(patientId)}
          className={`${buttonClass({ size: "sm" })} ${styles.action}`}
          data-testid="patient-triage-start"
        >
          {/* A9-20(b): once a triage is signed, the action says it starts another one. */}
          {latest ? "Start another triage" : "Triage"}
        </Link>
      ) : null}
      {latest && readOpen ? (
        <SignedTriageSheet record={latest} dayZero={dayZero} onClose={() => setReadOpen(false)} />
      ) : null}
    </section>
  );
}
