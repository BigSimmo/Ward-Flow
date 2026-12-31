"use client";

import { Badge } from "@/components/wf";
import { formatInstantWithDay, type Instant } from "../ward-clock";
import { correctionReasonLabel } from "../ward-correction-lines";
import type { WardFlowRole } from "../ward-flow-roles";
import type { LegalFormExpiryCorrectionReason } from "../ward-model-vocabulary";
import styles from "../ward-real-time-field.module.css";

const DESK: Record<WardFlowRole, string> = {
  coordinator: "the coordinator",
  ed: "the ED",
  ward: "the ward",
  officer: "the transport officer",
  community: "the community team",
  bed_manager: "the site bed manager",
  executive: "the executive desk",
  demo: "the demonstration control",
};

/** One earlier version of an entry, already in words. */
export type EarlierEntry = {
  text: string;
  at: Instant;
  by?: WardFlowRole;
  reason?: LegalFormExpiryCorrectionReason | null;
};

/** Q11: the old entry stays on view, struck through and marked Corrected, with when, who and why. */
export function CorrectedEntry({ entry, now }: { entry: EarlierEntry; now: Instant }) {
  const when = formatInstantWithDay(entry.at, now);
  return (
    <span className={styles.earlier} data-testid="ward-corrected-entry">
      <del className={styles.old}>{entry.text}</del>
      <Badge size="sm">Corrected</Badge>
      <span className={styles.note}>
        {when}
        {entry.by ? `, by ${DESK[entry.by]}` : ""}
        {entry.reason ? `. ${correctionReasonLabel(entry.reason)}` : ""}
      </span>
    </span>
  );
}
