"use client";

import { openWardHelp } from "./ward-help-events";
import { useHelpOpened } from "./ward-help-opened";
import { useTourRole, useTourSeen } from "./ward-help-store";

/**
 * Help's name and state for a header or phone-menu row. It always opens How do I… (Josh, 30 Oct 2026),
 * never the tour. Until this desk has opened Help, or seen its tour, it says "New". The side rail has no Help row
 * (D-342); the header button is the one entry on every width.
 */
export function useWardHelpRow(): { label: string; isNew: boolean; open: () => void } {
  const role = useTourRole();
  const toured = useTourSeen(role);
  const opened = useHelpOpened(role);
  const seen = toured || opened;
  return {
    label: seen ? "Help" : "Help, new",
    isNew: !seen,
    open: () => openWardHelp("tasks"),
  };
}
