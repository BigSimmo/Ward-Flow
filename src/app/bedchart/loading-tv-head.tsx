"use client";

import { usePathname } from "next/navigation";

import styles from "./bed-meeting/loading.module.css";

/**
 * The TV hides the app's top bar and side menu (DA-23). Both loading boundaries draw this, so the
 * marker that hides them, and the heading, are there from the first paint and no computer menu
 * flashes first (H-0182, R-FIGS-21, DA-051).
 */
export function WardLoadingTvHead({ path }: { path: string }) {
  if ((usePathname() ?? "").replace(/\/+$/u, "") !== path) return null;
  return (
    <>
      <div hidden data-wf-tv-clean="" />
      <div className={styles.head}>
        <h1 className={styles.title}>Bed meeting</h1>
      </div>
    </>
  );
}
