/** The name and profile line inside a Waiting row's name control (a button on phones, a link elsewhere). */
import { FormalName } from "@/components/wf";
import type { DueSoonThresholds, Instant } from "@/components/ward-management/ward-clock";
import type { ResolvedPatientInfo } from "@/components/ward-management/ward-patient-resolver";
import { patientAgeText } from "@/components/ward-management/ward-patients";
import { SameNameTag } from "@/components/ward-management/ed/ed-standing-groups";
import { originCode } from "./wait-bands";
import type { BoardRow } from "./delays-board-model";
import { phonePrefix } from "./delays-board-rows";
import { transitNote } from "./delays-board-stores";
import styles from "./delays-board.module.css";
import waitingKeys from "./waiting.module.css";

export function WhoLabel({
  row,
  patient,
  isPhone,
  formLine,
  edDesk,
  sameName,
  now,
  thresholds,
  dayZero,
}: {
  row: BoardRow;
  patient: ResolvedPatientInfo;
  isPhone: boolean;
  formLine: unknown;
  edDesk: boolean;
  sameName: boolean;
  now: Instant;
  thresholds: DueSoonThresholds;
  dayZero: Date | undefined;
}) {
  const { movement } = row;
  const umrnAge = `${patient.umrn}${patientAgeText(patient.patient, dayZero, now)}`;
  return (
    <>
      <b className={`${styles.ellBlock} ${waitingKeys.phWrapLine}`}>
        <FormalName name={patient.formalName} />
      </b>
      <SameNameTag show={sameName} />
      <span className={`${styles.ellBlock} ${waitingKeys.phWrapLine}`} data-ward-type-floor="delays-profile">
        {isPhone && !formLine ? phonePrefix(row, now, thresholds, dayZero) : null}
        {/* Josh, 30 Oct 2026: on a phone the ED leads, so a form shown first never cuts it off.
            Role view (as ED clinician): every row is this ED's, so its code is left off. */}
        {(isPhone
          ? [edDesk ? undefined : originCode(movement), transitNote(movement, now), umrnAge]
          : [umrnAge, edDesk ? undefined : originCode(movement)]
        )
          .filter(Boolean)
          .join(" · ")}
      </span>
    </>
  );
}
