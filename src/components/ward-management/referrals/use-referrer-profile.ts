import { useContext } from "react";

import { profileForChromeRole, signedInProfile } from "@/components/ward-management/settings/settings-profile";
import { SharedSessionContext } from "@/components/ward-management/shell/ward-shared-session-context";
import type { WardChromeRole } from "@/components/ward-management/ward-chrome-role";

/** The referrer a desk fills for itself: its demo person, or only its role when signed in (REG-208). */
export function useReferrerProfile(role: WardChromeRole) {
  const signedIn = useContext(SharedSessionContext) !== null;
  return signedIn ? signedInProfile(role) : profileForChromeRole(role);
}
