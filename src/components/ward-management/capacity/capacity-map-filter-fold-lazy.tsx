"use client";

import dynamic from "next/dynamic";
import { ListFilter } from "lucide-react";
import { Button } from "@/components/wf";
import { withLoadRetry } from "@/components/ward-management/load-retry";

import { preloadWhenIdle } from "../preload-when-idle";
import styles from "./capacity-page.module.css";

/**
 * Item 104 (19 Dec 2026): the phone Filter sheet for the bed map stays out of the Capacity page's
 * first load, which is at its hard script ceiling. Only a phone shows it, and it is fetched when the
 * browser is idle. Until it arrives, a disabled Filter button holds its place, so the row never moves.
 */
const loadFold = () => import("@/components/wf/phone");

export const CapacityMapFilterFold = dynamic(
  withLoadRetry(() => loadFold().then((m) => m.PhoneFilterFold)),
  {
    loading: () => (
      <Button
        variant="sec"
        icon={ListFilter}
        disabled
        className={`${styles.mapFilterFoldWaiting} ${styles.mapFilterFold}`}
      >
        Filter
      </Button>
    ),
  },
);

preloadWhenIdle(loadFold);
