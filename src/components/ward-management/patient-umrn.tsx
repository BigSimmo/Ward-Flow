import type { ReactNode } from "react";
import { StatusGlyph } from "@/components/wf";
import { UMRN_TO_ALLOCATE } from "@/components/ward-management/ward-patients";
import styles from "./patient-umrn.module.css";

/**
 * FLOW-17 (D-441 item 5, Josh, 14 Dec 2026): a person's UMRN, or the gap a UMRN "to allocate later"
 * leaves, in the app's missing-value pattern (a warning glyph and plain words, as "CAD to follow").
 */
export function PatientUmrn({ umrn, className }: { umrn: string; className?: string }) {
  return umrn.trim() ? (
    <strong className={className}>{umrn}</strong>
  ) : (
    <span className={styles.toAllocate} data-testid="ward-patient-umrn-to-allocate">
      <StatusGlyph tone="warning" size={9} />
      {UMRN_TO_ALLOCATE}
    </span>
  );
}

/** The UMRN in the caller's own span (its children, such as a search highlight), or the gap. */
export function UmrnOrGap({ umrn, className, children }: { umrn: string; className?: string; children?: ReactNode }) {
  return umrn.trim() ? <span className={className}>{children ?? umrn}</span> : <PatientUmrn umrn="" />;
}
