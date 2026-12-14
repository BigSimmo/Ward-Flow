"use client";

import { WardNotFoundBody } from "@/components/ward-management/shell/ward-not-found";
import { useEffectiveWardAccess } from "@/components/ward-management/shell/ward-access-store";
import type { WardAccess } from "@/components/ward-management/ward-role-access";
import styles from "./ward-not-found.module.css";

/** True when the desk's own role names this ward, so a missing ward is the account's gap, not a bad link. */
export function deskNamesWard(access: WardAccess, unitId: string): boolean {
  return access.scope.kind === "ward" && access.scope.unitIds.includes(unitId);
}

/**
 * MOCK-UP (not for merging): a ward the page cannot resolve. For a link someone mistyped it is the
 * usual "Ward not found". For a desk whose own role names this ward, the ward is missing from the
 * workspace, which only an access admin can fix, so it says that and never echoes the ward id.
 */
export function WardUnresolvedBody({ unitId, testId }: { unitId: string; testId?: string }) {
  const access = useEffectiveWardAccess();
  if (deskNamesWard(access, unitId)) {
    return (
      <div className={styles.body} data-testid="ward-not-set-up">
        <h1 className={styles.title}>Your ward isn&apos;t set up</h1>
        <p className={styles.sentence} data-testid={testId}>
          Your ward isn&apos;t set up for this account. Ask your access admin.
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
