import { formatInstantWithDay, type Instant } from "@/components/ward-management/ward-clock";
import type { ReferralCorrection } from "@/components/ward-management/ward-model-referral-parts";
import { Badge } from "@/components/wf";

/**
 * R2-37-7 (clinical sitting 26 Dec 2026, Q1): the sender put the referral right after sending it. The
 * mark shows wherever a ward answers; give `now` to say what was put right and when.
 */
export function ReferralCorrected({
  corrections,
  now,
  className,
}: {
  corrections: readonly ReferralCorrection[] | undefined;
  now?: Instant;
  className?: string;
}) {
  if (!corrections?.length) return null;
  const mark = (
    <Badge size="sm" data-testid="ward-referral-corrected">
      Corrected
    </Badge>
  );
  if (now === undefined) return mark;
  return (
    <div data-testid="ward-referral-corrected-notes">
      {mark}
      {corrections.map((correction, index) => (
        <p key={`${correction.at}-${index}`} className={className}>
          {formatInstantWithDay(correction.at, now)}: {correction.note}
        </p>
      ))}
    </div>
  );
}
