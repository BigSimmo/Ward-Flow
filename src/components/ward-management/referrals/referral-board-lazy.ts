import dynamic from "next/dynamic";
import { withLoadRetry } from "@/components/ward-management/load-retry";

// The pull panel, ISBAR and shortcut sheets open only on request, so they load after first render.
export const IsbarSheet = dynamic(
  withLoadRetry(() => import("./referral-summary-sheet").then((m) => m.ReferralSummarySheet)),
  { ssr: false },
);
export const ShortcutsSheet = dynamic(
  withLoadRetry(() => import("./referral-board-sheets").then((m) => m.ShortcutsSheet)),
  { ssr: false },
);
export const PullAcceptedReferral = dynamic(
  withLoadRetry(() => import("./pull-accepted-referral").then((m) => m.PullAcceptedReferral)),
  { ssr: false },
);
