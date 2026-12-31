import type { Instant } from "./ward-clock";
import { wardIntakeConstraintLabels } from "./ward-change-reasons";
import { intakeWindowLine, tonightIntakeWindow } from "./ward-intake-window";
import type { Unit } from "./ward-model";

type NotedUnit = Pick<Unit, "id" | "intakeConstraints" | "intakeWindow">;

/**
 * R2-1-5 (card 23, Josh, 26 Dec 2026): the ward's own intake note, said on its row in every list of
 * wards to choose from: what is limiting intake, then tonight's hours. Information only (D-134 item 4):
 * it never moves, hides or blocks a ward.
 */
export function wardIntakeNote(unit: NotedUnit, now: Instant): string | undefined {
  const limits = unit.intakeConstraints ?? [];
  const tonight = tonightIntakeWindow(unit, now);
  const parts = [
    limits.length > 0
      ? `Limiting intake: ${limits.map((code) => wardIntakeConstraintLabels[code]).join(", ")}`
      : undefined,
    tonight ? intakeWindowLine(tonight) : undefined,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(" · ") : undefined;
}

export function WardIntakeNote({ unit, now, className }: { unit: NotedUnit; now?: Instant; className?: string }) {
  const note = now === undefined ? undefined : wardIntakeNote(unit, now);
  return note ? (
    <span className={className} data-testid={`ward-intake-note-${unit.id}`}>
      {note}
    </span>
  ) : null;
}
