"use client";

import { usePathname } from "next/navigation";

import {
  WARD_SHELL_ROLE,
  wardChromeRole,
  type NoticePlaces,
  type WardChromeRole,
} from "@/components/ward-management/ward-chrome-role";
import { communityTeamSlug } from "@/components/ward-management/community/community-derivations";
import { useAccessShellRole, useEffectiveWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { useShellPersonaRole } from "@/components/ward-management/settings/persona-sync";
import type { WardAccessScope } from "@/components/ward-management/ward-role-access";
import type { WardNavCounts } from "@/components/ward-management/ward-nav-counts";
import { useDeskNavCounts } from "@/components/ward-management/use-desk-nav-counts";
import { communityTeamIdFor, wardPlaceIdFor } from "@/components/ward-management/ward-place";

/**
 * PJ-17: a ward, ED or community team desk's own place, so its notices still match on a page that
 * names no place (Alerts, Handover, Tasks). A ward desk covering another ward follows the page while it
 * is on one of its own wards. Every other desk keeps the place the page names.
 */
function deskPlaceId(scope: WardAccessScope, pagePlaceId: string | undefined): string | undefined {
  if (scope.kind === "ward")
    return pagePlaceId !== undefined && scope.unitIds.includes(pagePlaceId) ? pagePlaceId : scope.unitIds[0];
  if (scope.kind === "team") return communityTeamSlug(scope.teamName);
  return scope.kind === "ed" ? scope.edId : pagePlaceId;
}

/** Whose notices to show: a ward desk's every ward, unless the page is one of them; else the one place. */
function noticePlacesOf(scope: WardAccessScope, pagePlaceId: string | undefined): NoticePlaces {
  if (scope.kind === "ward" && !(pagePlaceId !== undefined && scope.unitIds.includes(pagePlaceId)))
    return scope.unitIds;
  return deskPlaceId(scope, pagePlaceId);
}

/**
 * The sidebar's role and its counts, for whichever of the three shapes is asking.
 *
 * 🔴 **THE ICON RAIL AND THE LABELLED PANEL MUST NOT DISAGREE, AND A HOOK IS HOW THAT IS MADE
 * STRUCTURAL RATHER THAN CAREFUL.** They are separate component trees — the rail is rendered
 * hidden behind the panel rather than replaced by it — so an order or a figure wired into one and
 * not the other is invisible to anyone who only ever looks at their own preferred width. Both call
 * this; neither computes anything itself.
 *
 * ⚠️ **NO PROP, DELIBERATELY.** The shared navigation chrome (`WardBar`, formerly `ClinicalRail`)
 * is mounted across the application routes. Threading a `role` through every screen is many chances
 * to type the wrong thing, and the failure mode is a sidebar quietly ordered for somebody else.
 * `usePathname` is the same source the header's figures already read, so the two halves of the chrome
 * cannot drift apart.
 *
 * ⚠️ `wardNavCounts` is a pure function over state each caller already holds, so calling it from
 * both trees recomputes rather than shares. That is the cheap half of the trade; the expensive half
 * would be a context whose absence yields a plausible answer silently.
 *
 * ⚠️ **`placeId` IS ADDED HERE FOR THE SAME REASON `role` ALREADY IS.** `shell/ward-bar.tsx`
 * needs to scope its figures to the ward or emergency department the reader is on (the old
 * `WardSidebarAttention` list that first needed it was removed on 15 Oct 2026), and `usePathname` is the one source both the role and the id must read — computing
 * the id separately in the panel would be a second place for the two to disagree about which route
 * they are on. See `wardPlaceIdFor` in `ward-place.ts`: it is a bare id, `undefined` on any route
 * that does not name one, never a resolved or validated place.
 *
 * The counts come from `useDeskNavCounts`, which this hook and its `shell-next` fork both call, so
 * the two cannot drift (R-STRUCT-24, D-220). Every desk adjustment (Capacity over the desk's own
 * wards, a ward desk's offers, a team desk's referrals) lives in `wardNavCounts`.
 */
export function useWardNavCounts(): {
  role: WardChromeRole;
  /** The signed-in person's role (`WARD_SHELL_ROLE`): nav order and Tasks follow this, never the route. */
  shellRole: WardChromeRole;
  counts: WardNavCounts;
  placeId: string | undefined;
  /** The place or places whose notices this desk reads; `placeId` stays the one place it acts from. */
  noticePlaces: NoticePlaces;
} {
  const pathname = usePathname() ?? "";
  const routeRole = wardChromeRole(pathname);
  // Role access plan: a non-coordinator desk's nav and Tasks follow its own role.
  const deskRole = useAccessShellRole(WARD_SHELL_ROLE);
  // Q201 (Josh, 1 Nov 2026): the menu, phone dock and Tasks follow the desk chosen in "Go to a desk",
  // as the person card and the "Working as" note already do. Role access, when on, still decides.
  const personaRole = useShellPersonaRole();
  const access = useEffectiveWardAccess();
  const pagePlaceId = wardPlaceIdFor(pathname) ?? communityTeamIdFor(pathname);
  return {
    role: deskRole === WARD_SHELL_ROLE ? routeRole : deskRole,
    shellRole: personaRole,
    counts: useDeskNavCounts(),
    placeId: deskPlaceId(access.scope, pagePlaceId),
    noticePlaces: noticePlacesOf(access.scope, pagePlaceId),
  };
}
