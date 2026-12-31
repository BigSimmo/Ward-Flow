import { Info } from "lucide-react";
import { StatusGlyph } from "@/components/wf";
import { gateMark, type EligibilityVerdict } from "../ward-eligibility";
import styles from "./patient-transit-operations.module.css";

/** The receiving ward's safety checks, each marked met, not met or for information. */
export function TransitSafetyChecks({ gates }: { gates: EligibilityVerdict["gates"] }) {
  return (
    <ul className={styles.gates}>
      {gates.map((g) => (
        <li key={g.gate} data-pass={g.pass} data-mark={gateMark(g)}>
          <span aria-hidden="true">
            {gateMark(g) === "info" ? (
              <Info size={12} strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <StatusGlyph tone={g.pass ? "success" : "closed"} />
            )}
          </span>
          <span className="sr-only">
            {gateMark(g) === "info" ? "For information: " : g.pass ? "Met: " : "Not met: "}
          </span>
          <p>{g.detail}</p>
        </li>
      ))}
    </ul>
  );
}
