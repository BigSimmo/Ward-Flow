import { referralLegalWords } from "@/components/ward-management/accept-facts";
import { StatusGlyph } from "@/components/wf";

import styles from "./legal-not-recorded-note.module.css";

/** Beside Accept when the referral gave no legal status (REG-110). It says so and stops nothing. */
export function LegalNotRecordedNote({ legalStatus }: { legalStatus: string | undefined }) {
  if (referralLegalWords(legalStatus) !== undefined) return null;
  return (
    <p className={styles.note} data-foot-note data-testid="ward-referral-legal-not-recorded">
      <StatusGlyph tone="warning" size={9} />
      Legal status not recorded
    </p>
  );
}
