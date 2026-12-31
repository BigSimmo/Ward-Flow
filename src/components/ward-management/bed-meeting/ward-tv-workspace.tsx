"use client";

import { useContext, useEffect } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { SharedSessionContext } from "@/components/ward-management/shell/ward-shared-session-context";
import { WardAccessibility } from "@/components/ward-management/shell/ward-accessibility";
import { tvHrefFor } from "@/components/ward-management/ward-role-access";
import { WardGround } from "@/components/ward-management/ward-shell";

import { BedMeetingTvScreen } from "./bed-meeting-tv";
import { isTvPath } from "./tv-lock-guard";
import styles from "./ward-tv-workspace.module.css";

/**
 * The whole app for a ward TV account (D-772): its own ward's TV boards and Sign out. It stands in for
 * every page and all of the shell (the workspace host never draws them for a TV), so there is no
 * menu, search, tool, alert or idle lock to reach, and whatever the address asks for, the ward shown
 * is the one the server gave this account. Any other address goes back to the ward's own.
 */
export function WardTvWorkspace({ unitId }: { unitId: string }) {
  const pathname = usePathname() ?? "";
  const params = useSearchParams();
  const router = useRouter();
  const session = useContext(SharedSessionContext);
  const elsewhere = !isTvPath(pathname) || params.get("ward") !== unitId || params.has("ed") || params.has("service");
  useEffect(() => {
    if (elsewhere) router.replace(tvHrefFor(unitId));
  }, [elsewhere, router, unitId]);
  return (
    <div className={styles.screen} data-testid="ward-tv-workspace">
      <WardAccessibility />
      <WardGround>
        <BedMeetingTvScreen
          ward={unitId}
          board={params.get("board") ?? undefined}
          onSignOut={() => session?.signOut()}
        />
      </WardGround>
    </div>
  );
}
