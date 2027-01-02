import { ABSCONDED_IN_TRANSIT } from "@/components/ward-management/ward-change-reasons";
import type { Movement } from "@/components/ward-management/ward-model";

/** One of the ward's own referral answers (`wardReferralInbox`), with the sex the caller knows. */
export type AcceptedInboxRow = {
  id: string;
  state: string;
  withdrawnAt?: number;
  sex?: Movement["sex"];
  homeRegion?: Movement["homeRegion"];
};

/**
 * D-420, D-546(2): people this ward accepted who have no stay on it yet (no bed pulled, or on the
 * way without one), so "Coming in" counts them on the ward board, the ward TV and the shift brief.
 * Reads the ward's own referral answers, never the full referrals (FD-23).
 */
export function acceptedWithoutStay(
  unitId: string,
  admissions: readonly {
    id: string;
    unitId: string;
    movementId: string | null;
    referralId: string | null;
  }[],
  movements: readonly Movement[],
  inbox: readonly AcceptedInboxRow[] = [],
): { id: string; sex: Movement["sex"]; homeRegion?: Movement["homeRegion"]; movement?: Movement }[] {
  const journeys = movements.filter(
    (movement) =>
      movement.closure === undefined &&
      movement.acceptedUnitId === unitId &&
      !admissions.some((stay) => stay.id === movement.admissionId || stay.movementId === movement.id),
  );
  const notStarted = inbox.filter(
    (row) =>
      row.state === "accepted" &&
      row.withdrawnAt === undefined &&
      !movements.some(
        (movement) =>
          movement.referralId === row.id &&
          // A released pull waits on its referral again; a person lost on the way is not coming in.
          (movement.closure?.outcome !== "did_not_proceed" ||
            (movement.transport?.stopReason === ABSCONDED_IN_TRANSIT && movement.transport.found === undefined)),
      ) &&
      !admissions.some((stay) => stay.referralId === row.id),
  );
  return [
    ...journeys.map((movement) => ({
      id: movement.id,
      sex: movement.sex,
      homeRegion: movement.homeRegion,
      movement,
    })),
    ...notStarted.map((row) => ({ id: row.id, sex: row.sex ?? "Not recorded", homeRegion: row.homeRegion })),
  ];
}
