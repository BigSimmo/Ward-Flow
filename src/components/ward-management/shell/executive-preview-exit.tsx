"use client";

import { useRouter } from "next/navigation";
import { Button } from "@/components/wf";
import { WARD_HOME_HREF } from "../ward-nav";
import { endAccessPreview, useEffectiveWardAccess, useWardAccessSnapshot } from "./ward-access-store";
import styles from "./ward-access.module.css";

export function ExecutivePreviewExit() {
  const router = useRouter();
  const access = useEffectiveWardAccess();
  const { previewOf } = useWardAccessSnapshot();
  if (access.role !== "executive" || previewOf?.role !== "coordinator") return null;
  return (
    <div className={styles.banner} role="status" data-testid="ward-access-banner">
      <span>
        Previewing as <b>Executive</b>
      </span>
      <Button
        size="sm"
        variant="sec"
        data-testid="ward-access-end-preview"
        onClick={() => {
          endAccessPreview();
          // Leave the loaded route in place so the restored desk can work offline.
          if (navigator.onLine) router.replace(WARD_HOME_HREF);
        }}
      >
        Back to coordinator
      </Button>
    </div>
  );
}
