import { useMemo } from "react";

import { communityTeamSlug } from "@/components/ward-management/community/community-derivations";
import type { Instant } from "@/components/ward-management/ward-clock";
import { useOptionalWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { homeHrefFor, type WardAccess } from "@/components/ward-management/ward-role-access";
import type { Unit } from "@/components/ward-management/ward-model";

import { accessPlaceLabel } from "./ward-access-labels";
import { parseStoredAccess, sameDesk, useWardAccessSnapshot } from "./ward-access-store";

/** One cover the person holds now: a ward or ED they answer for until a set time (card 26). */
export type HeldCover = {
  id: string;
  /** The covered ward's id, or null for an ED. */
  unitId: string | null;
  place: string;
  href: string;
  until: Instant;
  /** The open desk already works it. Otherwise it opens from Switch desk. */
  joined: boolean;
};

const NO_UNITS: readonly Unit[] = [];

function heldCover(id: string, access: WardAccess, until: number, joined: boolean, units: readonly Unit[]): HeldCover {
  return {
    id,
    unitId: access.scope.kind === "ward" ? (access.scope.unitIds[0] ?? null) : null,
    place: accessPlaceLabel(access, units),
    href: homeHrefFor(access, communityTeamSlug),
    until: until as Instant,
    joined,
  };
}

/**
 * The cover this person holds now, soonest to end first, and who holds it. Signed in, the server
 * lists the account's own cover; in the demo it is the cover this tab gave the open desk. `holder`
 * is null while there is nobody to say it for (a preview, or the board not open yet).
 */
export function useHeldCovers(): { holder: string | null; covers: readonly HeldCover[] } {
  const flow = useOptionalWardFlowSelect("shared", "units", "dayZero");
  const { access, desk, covers: given, previewOf } = useWardAccessSnapshot();
  const shared = flow?.shared;
  const units = flow?.units ?? NO_UNITS;
  const dayZeroMs = flow?.dayZero?.getTime();
  return useMemo(() => {
    if (previewOf !== null) return { holder: null, covers: [] };
    if (shared?.enabled) {
      if (!shared.cover || dayZeroMs === undefined) return { holder: null, covers: [] };
      return {
        holder: shared.cover.actorId,
        covers: shared.cover.held
          .flatMap((cover) => {
            const place = parseStoredAccess(JSON.stringify({ role: cover.role, scope: cover.scope }), { shared: true });
            const until = Math.round((cover.until - dayZeroMs) / 60_000);
            return place ? [heldCover(cover.id, place, until, cover.joined, units)] : [];
          })
          .sort((a, b) => a.until - b.until),
      };
    }
    const joined = access.scope.kind === "ward" ? access.scope.unitIds : [];
    return {
      holder: `demo:${JSON.stringify(desk)}`,
      covers: given
        .filter((cover) => sameDesk(cover.recipient, desk))
        .map((cover) =>
          heldCover(
            String(cover.id),
            { role: cover.scope.kind === "ed" ? "ed" : "ward", scope: cover.scope },
            cover.until,
            cover.scope.kind === "ward" && cover.scope.unitIds.every((id) => joined.includes(id)),
            units,
          ),
        )
        .sort((a, b) => a.until - b.until),
    };
  }, [shared, units, dayZeroMs, access, desk, given, previewOf]);
}
