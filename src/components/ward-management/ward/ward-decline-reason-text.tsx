import type { DeclineReason } from "@/components/ward-management/ward-model";
import { DECLINE_REASON_WAITLIST_HINT, declineReasonWaitlists } from "./ward-decline-toast-text";
import styles from "./ward-decline-reason-text.module.css";

/**
 * D-271 (2): a decline reason's words, with a quiet second line on the reasons that waitlist the
 * referral rather than decline it. Shared by the ward Home form and both answer view lists.
 */
export function DeclineReasonText({
  reason,
  label,
  hintId,
}: {
  reason: DeclineReason;
  label: string;
  hintId: string | undefined;
}) {
  if (!declineReasonWaitlists(reason)) return <span>{label}</span>;
  // The hint is the radio's description, not part of its name, so the reason keeps its own name.
  return (
    <span className={styles.text}>
      {label}
      <span id={hintId} className={styles.hint} aria-hidden="true">
        {DECLINE_REASON_WAITLIST_HINT}
      </span>
    </span>
  );
}

/** The id of a waitlisting reason's hint, for its radio's aria-describedby; undefined for the rest. */
export function declineReasonHintId(movementId: string, reason: DeclineReason, place: string): string | undefined {
  return declineReasonWaitlists(reason) ? `decline-hint-${place}-${movementId}-${reason}` : undefined;
}
