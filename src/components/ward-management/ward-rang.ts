import type { Movement } from "@/components/ward-management/ward-model";

/**
 * FE-66: the coordinator recorded a ward's answer because the ward rang with it. Optional and never
 * assumed: absent means nobody said how the answer came.
 */
export const WARD_RANG_LABEL = "Ward rang";

export function withWardRang(text: string, rang: boolean | undefined): string {
  return rang ? `${text} · ${WARD_RANG_LABEL}` : text;
}

/** True only for the acceptance that still stands (see `Movement.wardRangAt`). */
export function acceptedByPhone(movement: Pick<Movement, "acceptedAt" | "wardRangAt">): boolean {
  return movement.wardRangAt !== undefined && movement.wardRangAt === movement.acceptedAt;
}
