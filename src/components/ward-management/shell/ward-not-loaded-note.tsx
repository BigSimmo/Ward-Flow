"use client";

import { usePathname } from "next/navigation";

import { isTvPath } from "@/components/ward-management/bed-meeting/tv-lock-guard";
import { useWardsNotLoaded } from "@/components/ward-management/use-wards-not-loaded";
import { wardsNotLoadedText } from "@/components/ward-management/ward-not-loaded";
import { StatusGlyph } from "@/components/wf";

import styles from "./ward-offline-banner.module.css";

/**
 * BL-23 (D-715): when a ward did not load, every page says which, and that totals leave it out. It
 * stays until the ward loads. A TV says it in its own checking line instead.
 */
export function WardNotLoadedNote() {
  const missing = useWardsNotLoaded();
  const onTv = isTvPath(usePathname() ?? "");
  if (missing.length === 0 || onTv) return null;
  return (
    <p className={styles.quiet} role="status" data-testid="ward-not-loaded-note">
      <StatusGlyph tone="warning" size={8} /> {wardsNotLoadedText(missing)}
    </p>
  );
}
