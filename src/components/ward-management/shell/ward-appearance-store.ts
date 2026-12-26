import { createBrowserStore } from "@/lib/client-store-factory";
import {
  readStoredGlarePreference,
  readStoredThemePreference,
  setGlarePreference,
  setThemePreference,
  subscribeGlarePreference,
  subscribeThemePreference,
} from "@/lib/theme-client";
import type { WardAppearance } from "./ward-shell-types";

// Kept out of `ward-bar.tsx` so a page that only needs the theme does not download the old bar.

/*
 * The ward appearance controls (Tools, rail, Settings, Community) are views over the app's ONE theme
 * switch in `@/lib/theme-client`. Before that the ward kept its own key while the rest of the app
 * kept another, so a ward pin could render the shell in one theme and the page in the other. Now
 * there is one stored preference and one writer, `setThemePreference`, which applies `data-theme`,
 * `.dark` and `theme-color` together and notifies every subscriber, in this tab and others.
 *
 * The ward names the follow-the-OS choice "auto"; the app names it "system". These two functions are
 * the only translation between them.
 */
function getAppearanceSnapshot(): WardAppearance {
  const preference = readStoredThemePreference();
  return preference === "system" ? "auto" : preference;
}

export const useAppearanceStore = createBrowserStore(
  subscribeThemePreference,
  getAppearanceSnapshot,
  "auto" as WardAppearance,
);

export function applyAppearance(next: WardAppearance) {
  setThemePreference(next === "auto" ? "system" : next);
}

/** Glare mode, a separate on/off preference with its own single writer in `@/lib/theme-client`. */
export const useGlareStore = createBrowserStore(subscribeGlarePreference, readStoredGlarePreference, false);

export function applyGlare(on: boolean) {
  setGlarePreference(on);
}
