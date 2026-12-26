import { useContext } from "react";

import { SEED_UNITS, accessPlaceLabel } from "@/components/ward-management/shell/ward-access-labels";
import { useEffectiveWardAccess } from "@/components/ward-management/shell/ward-access-store";
import {
  ACCESS_ADMIN_PERSONA,
  DEMO_DESK_ROLE,
  DESK_PERSONAS,
  deskPersonaFor,
} from "@/components/ward-management/shell/ward-desk-personas";
import { SharedSessionContext } from "@/components/ward-management/shell/ward-shared-session-context";
import { ACCESS_ROLE_LABELS, accessIsWholeNetwork } from "@/components/ward-management/ward-role-access";
import { useWardShellPublic } from "@/components/ward-management/shell/ward-shell-public-context";

import { SETTINGS_DEMO_PROFILE, type WorkspaceProfile } from "./settings-profile";

export type DeskProfile = Pick<WorkspaceProfile, "name" | "initials" | "role" | "location">;

/**
 * The person and desk Settings names in its profile band. The statewide coordinator keeps the demo
 * profile. Every other desk is named as the rail and the access banner name it (#788: Settings said
 * "Bed coordinator, Perth Central Desk, Dr S. Chen" to every role).
 */
export function useSettingsDeskProfile(): DeskProfile {
  const access = useEffectiveWardAccess();
  const publicModel = useWardShellPublic();
  const session = useContext(SharedSessionContext);
  const persona = access.role === "admin" ? ACCESS_ADMIN_PERSONA : DESK_PERSONAS[access.role];
  if (session) {
    // REG-208: a signed-in desk is its account and role, never a demo person or the demo's desk name.
    const { name, initials, role } = deskPersonaFor(persona, true, session.accountEmail);
    const location = publicModel?.placeLabel ?? accessPlaceLabel(access, SEED_UNITS);
    return { name, initials, role, location: accessIsWholeNetwork(access) ? "Whole network" : location };
  }
  if (accessIsWholeNetwork(access)) return SETTINGS_DEMO_PROFILE;
  const role = ACCESS_ROLE_LABELS[access.role];
  const named = persona.name !== role && persona.role !== DEMO_DESK_ROLE;
  return {
    // Q226 (design review, 2 Nov 2026): named as written ("Dr S. Chen"), like the demo profile.
    name: named ? persona.name : role,
    initials: persona.initials,
    role,
    location: publicModel?.placeLabel ?? accessPlaceLabel(access, SEED_UNITS),
  };
}
