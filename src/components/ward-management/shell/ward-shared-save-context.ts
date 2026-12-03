"use client";

import { createContext, useContext } from "react";
import type { SharedView } from "../ward-shared-client";

/** Memory-only save recovery. An unconfirmed action must use its existing Retry, not a new submit. */
export type WardSharedSave = {
  unconfirmedSave: boolean;
  status: SharedView["status"];
  error: string | null;
  retry: () => void;
  /** D-151: `unitId:bedNumber` of each bed a save waiting on this page will change. */
  waitingBeds?: readonly string[];
  /** D-334 item 6: how many saves wait on this page (the one going plus those queued behind it). */
  pendingCount?: number;
};

export const WardSharedSaveContext = createContext<WardSharedSave | null>(null);

export function useWardSharedSave(): WardSharedSave | null {
  return useContext(WardSharedSaveContext);
}
