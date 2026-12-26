import { Info } from "lucide-react";
import styles from "./discharge-date-forecast-note.module.css";

/** F71 (26 Dec 2026): said on every form that sets an expected discharge date. No figure changes. */
export function DischargeDateForecastNote() {
  return (
    <p className={styles.note} data-testid="ward-discharge-date-forecast-note">
      <Info size={14} aria-hidden="true" />
      <span>This date counts as an expected bed. Changing it moves the bed in the forecast.</span>
    </p>
  );
}
