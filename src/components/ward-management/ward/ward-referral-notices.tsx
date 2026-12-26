import { StatusGlyph } from "@/components/wf";
import { wardChoiceReasonLines, type WardChoiceReasons } from "@/components/ward-management/ward-choice-checks";
import { restrictionNotice } from "@/components/ward-management/ward-derivations";
import type { Movement, Unit } from "@/components/ward-management/ward-model";
import styles from "./ward-referral-notices.module.css";

/**
 * The top of the full referral panel (clinical sitting 26 Dec 2026, Q27b and Q27d): the locked ward
 * reminder the referral card already shows, and why the sender chose a ward that warned.
 */
export function WardReferralNotices({
  movement,
  unit,
  choiceReasons,
}: {
  movement: Movement;
  unit: Unit;
  choiceReasons?: WardChoiceReasons;
}) {
  const notice = restrictionNotice(movement, unit);
  const reasons = wardChoiceReasonLines(choiceReasons);
  if (!notice && reasons.length === 0) return null;
  return (
    <div className={styles.notices} data-testid={`ward-referral-notices-${movement.id}`}>
      {notice ? (
        <p data-level={notice.level}>
          <StatusGlyph tone="warning" size={9} /> {notice.text}
        </p>
      ) : null}
      {reasons.map(({ label, reason }) => (
        <p key={label}>
          {label}: {reason}
        </p>
      ))}
    </div>
  );
}
