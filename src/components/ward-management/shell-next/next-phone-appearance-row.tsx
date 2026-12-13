"use client";

import { SunMoon } from "lucide-react";

import { AppearanceRadioGroup, appearanceChoice } from "@/components/ward-management/shell/ward-appearance-choices";
import { useWardDocumentPreferences } from "@/components/ward-management/shell/ward-rail-preferences";
import styles from "@/components/ward-management/shell-next/next-phone-appearance-row.module.css";

/** The phone Menu's Appearance row: the same four themes as the desktop rail's Appearance pop-up. */
export function PhoneAppearanceRow() {
  const preferences = useWardDocumentPreferences();
  return (
    <li className={styles.wrap} data-testid="ward-phone-menu-appearance">
      <span className={styles.head} id="ward-phone-menu-theme-label">
        <SunMoon aria-hidden="true" className={styles.icon} strokeWidth={1.75} />
        Appearance
      </span>
      <AppearanceRadioGroup
        value={appearanceChoice(preferences)}
        className={styles.pills}
        buttonClassName={styles.pill}
        aria-labelledby="ward-phone-menu-theme-label"
      />
    </li>
  );
}
