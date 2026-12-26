"use client";

import dynamic from "next/dynamic";
import { Share2 } from "lucide-react";
import { Button } from "@/components/wf";
import { withLoadRetry } from "@/components/ward-management/load-retry";

/**
 * Referrals and the ED board draw Share on a larger screen only, so a phone's first load leaves the
 * menu out. The button holds its place while the menu arrives.
 */
export const ListShareMenu = dynamic(
  withLoadRetry(() => import("./ward-list-share-menu").then((m) => m.ListShareMenu)),
  {
    loading: () => (
      <Button variant="sec" icon={Share2} aria-disabled="true">
        Share
      </Button>
    ),
  },
);
