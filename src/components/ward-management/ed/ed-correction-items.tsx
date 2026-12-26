"use client";

import { CorrectEndTimeButton, CorrectExaminationButton } from "../corrections/correct-buttons";
import { useRecordedDeskRole } from "../use-recorded-desk-role";
import type { Movement } from "@/components/ward-management/ward-model";

/** Clinical sitting 26 Dec 2026, Q11: the row menu's corrections. */
export function EdCorrectionItems({
  movement,
  who,
  className,
}: {
  movement: Movement;
  who: string;
  className: string;
}) {
  // A correction made at the coordinator's desk is recorded as the coordinator's.
  const role = useRecordedDeskRole("ed");
  return (
    <>
      <CorrectExaminationButton movement={movement} role={role} who={who} className={className} />
      <CorrectEndTimeButton movement={movement} role={role} who={who} className={className} />
    </>
  );
}
