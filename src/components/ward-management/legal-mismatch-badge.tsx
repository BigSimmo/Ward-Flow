import { Badge } from "@/components/wf";
import type { Movement } from "@/components/ward-management/ward-model";
import type { Patient } from "@/components/ward-management/ward-patients";
import {
  hasCurrentLegalMismatch,
  LEGAL_STATUS_CHANGED_BED,
  LEGAL_STATUS_CHANGED_CHIP,
  LEGAL_STATUS_CHANGED_TRANSPORT,
  LEGAL_STATUSES_DIFFER,
  legalChangedSinceBooking,
  legalChangedSincePull,
  legalStatusesDifferBothRecorded,
  LEGAL_MISMATCH_CHIP,
  LEGAL_MISMATCH_WARNING,
} from "@/components/ward-management/ward-stay-legal";

/**
 * R-LEGAL-4 (Josh, 14 Nov 2026): the one legal-mismatch chip on lists (Search, Movements, the
 * Capacity ward drawer). Amber kit badge, neutral words; the full sentence is its title and is read
 * to screen readers. Display only: nothing is blocked by it (D-16). Renders nothing when the flag
 * no longer describes the journey (`hasCurrentLegalMismatch`).
 */
export function LegalMismatchBadge({
  movement,
}: {
  movement: Pick<Movement, "id" | "legalMismatch" | "acceptedUnitId" | "legalStatus" | "closure">;
}) {
  return hasCurrentLegalMismatch(movement) ? <LegalMismatchChip id={movement.id} /> : null;
}

/** The same chip for a list row that already knows the mismatch stands (Find's census rows, R2-46-12). */
export function LegalMismatchChip({ id }: { id: string }) {
  return (
    <span data-testid={`ward-legal-mismatch-chip-${id}`}>
      <Badge tone="warning" size="sm" title={LEGAL_MISMATCH_WARNING}>
        {LEGAL_MISMATCH_CHIP}
        <span className="sr-only">. {LEGAL_MISMATCH_WARNING}</span>
      </Badge>
    </span>
  );
}

/**
 * Clinical hazard H-32 (5 Dec 2026): the "Statuses differ" mark, shown wherever a legal status is
 * listed, not only on the patient page and the TV wall. The journey's status and the patient record's
 * status each hold a value; when they differ this mark replaces trust in a single value. On lists it
 * needs both recorded and different (`legalStatusesDifferBothRecorded`), so a patient record with no
 * status yet does not mark every row. Amber, display only; nothing blocks.
 */
export function StatusesDifferBadge({
  movement,
  patient,
}: {
  movement: Pick<Movement, "id" | "legalStatus" | "closure"> | undefined;
  patient: Pick<Patient, "legalStatus"> | undefined;
}) {
  if (!movement || movement.closure) return null;
  return <StatusesDifferChip id={movement.id} differs={legalStatusesDifferBothRecorded(movement, patient)} />;
}

/** The same mark from an already-decided yes/no (a stay's own journey against its patient record). */
export function StatusesDifferChip({ id, differs }: { id: string; differs: boolean }) {
  if (!differs) return null;
  return (
    <span data-testid={`ward-statuses-differ-chip-${id}`}>
      <Badge tone="warning" size="sm" title={LEGAL_STATUSES_DIFFER}>
        Statuses differ
        <span className="sr-only">. {LEGAL_STATUSES_DIFFER}</span>
      </Badge>
    </span>
  );
}

/**
 * Clinical hazard H-30 (5 Dec 2026): the same amber chip style, on a booked transport or a held bed
 * whose journey's legal status changed after the booking or the pull. Display only.
 */
export function LegalStatusChangedBadge({
  movement,
  on,
}: {
  movement: Parameters<typeof legalChangedSinceBooking>[0] &
    Parameters<typeof legalChangedSincePull>[0] &
    Pick<Movement, "id">;
  on: "transport" | "bed";
}) {
  const changed = on === "transport" ? legalChangedSinceBooking(movement) : legalChangedSincePull(movement);
  if (!changed) return null;
  const words = on === "transport" ? LEGAL_STATUS_CHANGED_TRANSPORT : LEGAL_STATUS_CHANGED_BED;
  return (
    <span data-testid={`ward-legal-changed-chip-${on}-${movement.id}`}>
      <Badge tone="warning" size="sm" title={words}>
        {LEGAL_STATUS_CHANGED_CHIP}
        <span className="sr-only">. {words}</span>
      </Badge>
    </span>
  );
}
