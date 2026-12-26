"use client";

/**
 * P9: the front door's page (/sign-in) sits outside /bedchart, so the app's offline worker never
 * answers for it and a lost connection showed the browser's own error. This registers the same worker
 * file for /sign-in alone, where it keeps only the static offline page. Renders nothing.
 */
import { useEffect } from "react";

import { PHONE_PUSH_WORKER_URL } from "@/components/ward-management/shell/ward-phone-push";
import { FRONT_DOOR_SIGN_IN_PATH } from "@/lib/front-door-pass";

export function FrontDoorOffline() {
  useEffect(() => {
    // Not on the dev server, as in `ward-pwa-registration.tsx`: it would hide a stopped server.
    if (process.env.NODE_ENV === "development" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker
      .register(PHONE_PUSH_WORKER_URL, { scope: FRONT_DOOR_SIGN_IN_PATH, updateViaCache: "none" })
      .catch(() => {
        // No worker (private mode, blocked or offline): sign-in works without one.
      });
  }, []);
  return null;
}
