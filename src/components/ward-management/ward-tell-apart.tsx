import type { Instant } from "@/components/ward-management/ward-clock";
import { patientAgeText, type Patient } from "@/components/ward-management/ward-patients";
import { SAME_NAME_WORDS } from "@/components/ward-management/ward-same-name";
import { Badge } from "@/components/wf";

/**
 * RR-03 (Josh, 26 Dec 2026): the age and sex that follow a UMRN on every patient list, so two
 * people can be told apart. " · 42y · Female", leaving out whatever is not recorded.
 */
export function ageSexText(patient: Patient | undefined, dayZero: Date | undefined, now: Instant): string {
  const recorded = patient?.gender ?? patient?.sex;
  return `${patientAgeText(patient, dayZero, now)}${recorded ? ` · ${recorded}` : ""}`;
}

/** DA-055: the small tag beside a name whose surname somebody else on this list shares. */
export function SameNameTag({ show, testId }: { show: boolean; testId?: string }) {
  if (!show) return null;
  return (
    <span data-testid={testId}>
      <Badge tone="neutral" size="sm">
        {SAME_NAME_WORDS}
      </Badge>
    </span>
  );
}
