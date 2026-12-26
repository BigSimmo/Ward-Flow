"use client";

import { ListShareMenu } from "@/components/ward-management/ward-list-share-menu";
import type { exportMovementsList } from "@/components/ward-management/ward-movements-export";
import { useClockZoneLabel } from "@/components/ward-management/use-clock-zone-label";

type ExportInput = Parameters<typeof exportMovementsList>[0];

/** The worklist's Share: loads its export builder on the click, so the screen carries none of it up front. */
export function MovementsListMenu({
  disabled,
  iconOnly,
  ...input
}: ExportInput & { disabled?: boolean; iconOnly?: boolean }) {
  const zone = useClockZoneLabel();
  // A failed fetch of the builder reaches the menu's own catch, which says so beside the button.
  const load = () =>
    import("@/components/ward-management/ward-movements-export").then(
      (builder) => builder.exportMovementsList({ ...input, zone }),
      (error: unknown) => {
        throw error;
      },
    );
  return <ListShareMenu load={load} disabled={disabled} iconOnly={iconOnly} testId="ward-movements-share" />;
}
