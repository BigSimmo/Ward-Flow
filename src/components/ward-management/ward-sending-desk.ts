import { communityTeamSlug } from "@/components/ward-management/community/community-derivations";
import type { Addressee, Movement } from "@/components/ward-management/ward-model";

/**
 * The desk that sent the person, for a notice about their journey: the ward of the stay they are
 * leaving, else the referring community team (D-76), else the origin ED. `undefined` when none
 * resolves to a place, so no notice is addressed to nobody.
 */
export function sendingDeskOf(
  movement: Pick<Movement, "originUnitId" | "sourceAdmissionId" | "originCommunity" | "originEdId">,
  sourceUnitId: string | undefined,
): Addressee | undefined {
  const team = movement.originCommunity?.teamName;
  const desk: Addressee =
    movement.originUnitId !== undefined || movement.sourceAdmissionId !== undefined
      ? { role: "ward", placeId: movement.originUnitId ?? sourceUnitId }
      : team
        ? { role: "community", placeId: communityTeamSlug(team) }
        : { role: "ed", placeId: movement.originEdId };
  return desk.placeId === undefined ? undefined : desk;
}
