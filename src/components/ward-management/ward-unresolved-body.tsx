"use client";

import { useWardsNotLoaded } from "@/components/ward-management/use-wards-not-loaded";
import { WardNotFoundBody } from "@/components/ward-management/shell/ward-not-found";
import { useEffectiveWardAccess } from "@/components/ward-management/shell/ward-access-store";
import type { WardAccess } from "@/components/ward-management/ward-role-access";
import styles from "./shell/ward-not-found.module.css";

/** True when the desk's own role names this ward, so a missing ward is the account's gap, not a bad link. */
function deskNamesWard(access: WardAccess, unitId: string): boolean {
  return access.scope.kind === "ward" && access.scope.unitIds.includes(unitId);
}

/**
 * A ward the page cannot resolve. For a link someone mistyped it is the
 * usual "Ward not found". For a desk whose own role names this ward, the ward is missing from the
 * workspace, which only an access admin can fix, so it says that and never echoes the ward id.
 */
export function WardUnresolvedBody({ unitId, testId }: { unitId: string; testId?: string }) {
  const access = useEffectiveWardAccess();
  // BL-23 (D-715): a ward on the network's list that did not load is not a bad link.
  const missing = useWardsNotLoaded().find((unit) => unit.id === unitId);
  if (missing) {
    return (
      <WardNotFoundBody title="Beds unknown" testId={testId} list={{ href: "/bedchart/wards", label: "All wards" }}>
        {missing.name} did not load. Refresh the page to try again.
      </WardNotFoundBody>
    );
  }
  if (deskNamesWard(access, unitId)) {
    return (
      <div className={styles.body} data-testid="ward-not-set-up">
        <h1 className={styles.title}>Your ward isn&apos;t set up</h1>
        <p className={styles.sentence} data-testid={testId}>
          This account isn&apos;t linked to a ward yet. Ask your access admin to add you.
        </p>
      </div>
    );
  }
  return (
    <WardNotFoundBody title="Ward not found" testId={testId} list={{ href: "/bedchart/wards", label: "All wards" }}>
      No ward matches this link.
    </WardNotFoundBody>
  );
}
