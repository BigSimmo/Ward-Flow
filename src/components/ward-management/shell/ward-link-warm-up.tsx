"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Fetches the next page ahead of the press (`link-warm-up.ts`, its own small file, loaded late). */
export function WardLinkWarmUp() {
  const router = useRouter();
  useEffect(() => {
    let stop: (() => void) | undefined;
    let live = true;
    void import("@/components/ward-management/shell/link-warm-up")
      .then((module) => {
        if (live) stop = module.startLinkWarmUp((href) => router.prefetch(href, { kind: "full" }));
      })
      .catch(() => undefined);
    return () => {
      live = false;
      stop?.();
    };
  }, [router]);
  return null;
}
