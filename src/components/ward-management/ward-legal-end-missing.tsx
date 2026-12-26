import { Badge } from "@/components/wf";
import { NO_END_TIME_RECORDED } from "@/components/ward-management/ward-legal-form-progression";

import styles from "./ward-legal-end-missing.module.css";

/**
 * P-251 (Josh, 26 Dec 2026): the one amber "No end time recorded" every list and pill shows for a
 * current form with none typed (`legalEndMissing` decides who). The kit's own amber mark, always
 * with the D-329 words. Nothing is worked out and nothing counts down (D-70, D-93).
 */
export function NoEndTimeRecorded() {
  return (
    <Badge tone="warning" variant="plain" size="sm" className={styles.missing}>
      {NO_END_TIME_RECORDED}
    </Badge>
  );
}
