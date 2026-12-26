"use client";

// My ward's Switch ward chip and its list (redesign approved 31 Oct 2026). It keeps today's rules:
// the wards it lists are the caller's (the same hospital, or the health service when the hospital has
// no other ward this desk can open), and choosing one goes to that ward's page. New: this ward sits at
// the top, ticked, and each ward shows its cohort, security and "n of N ready", from the Wards page's
// own figures. Desktop: a popover under the chip. Phone: a bottom sheet.

import { useMemo, type RefObject } from "react";
import dynamic from "next/dynamic";

import { withLoadRetry } from "@/components/ward-management/load-retry";
import { preloadWhenIdle } from "@/components/ward-management/preload-when-idle";
import type { Unit } from "@/components/ward-management/ward-model";
import { announceToWardShell } from "@/components/ward-management/shell/ward-live-region";

const loadPanel = () => import("./ward-switch-panel");
const WardSwitchPanel = dynamic(
  withLoadRetry(() => loadPanel().then((m) => m.WardSwitchPanel)),
  { ssr: false },
);
preloadWhenIdle(loadPanel);

/**
 * Page tops (Josh approved, 9 Nov 2026): the same list, opened from a hero chip the page draws (the
 * chip carries `anchorTestId`). The page owns `open`; the list sits under the chip and focus returns
 * to it on Escape.
 */
export function WardSwitchPopover({
  unit,
  switchUnits,
  onChoose,
  open,
  onClose,
  anchorTestId,
}: {
  unit: Unit;
  switchUnits: readonly Unit[];
  onChoose: (unitId: string) => void;
  open: boolean;
  onClose: () => void;
  anchorTestId: string;
}) {
  // Opted out of the React Compiler, as the ward's top bar is (ward-screen-top-bar.tsx): it renders on
  // the ward page's first load, where memoising it only added to the phone download.
  "use no memo";
  // The chip is drawn by the shared hero parts, so it is found by its test id when the list opens.
  const triggerRef = useMemo<RefObject<HTMLButtonElement | null>>(
    () => ({
      get current() {
        return typeof document === "undefined"
          ? null
          : document.querySelector<HTMLButtonElement>(`[data-testid="${anchorTestId}"]`);
      },
    }),
    [anchorTestId],
  );
  if (!open) return null;
  return (
    <WardSwitchPanel
      unit={unit}
      switchUnits={switchUnits}
      triggerRef={triggerRef}
      onClose={(returnFocus) => {
        onClose();
        if (returnFocus) triggerRef.current?.focus({ preventScroll: true });
      }}
      onChoose={(id, name) => {
        onClose();
        announceToWardShell(`${name}.`);
        onChoose(id);
      }}
    />
  );
}
