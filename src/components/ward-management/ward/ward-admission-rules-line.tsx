import { wardAdmissionRules } from "@/components/ward-management/ward-admission-rules";
import type { Unit } from "@/components/ward-management/ward-model";
import { StatusGlyph } from "@/components/wf";

import styles from "./ward-admission-rules-line.module.css";

/** MR-19: the top of the ward page says the ward is closed to admissions, or takes one sex only. */
export function WardAdmissionRulesLine({ unit }: { unit: Unit }) {
  const words = wardAdmissionRules(unit);
  if (!words) return null;
  return (
    <p className={styles.line} data-testid="ward-admission-rules">
      <StatusGlyph tone={unit.isClosed ? "closed" : "info"} size={9} />
      {words}
    </p>
  );
}
