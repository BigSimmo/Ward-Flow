import dynamic from "next/dynamic";
import { withLoadRetry } from "@/components/ward-management/load-retry";
import { preloadWhenIdle } from "@/components/ward-management/preload-when-idle";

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

// Phone script budget (28 Nov 2026): the detail drawer opens only once a referral is chosen, and the
// Decisions by hour chart sits in the History tab, so their kit code loads on its own and is fetched
// when the browser is idle. The server still draws either one when it shows.
const loadDrawer = () => import("@/components/wf/drawer");
const loadChart = () => import("@/components/wf/chart");
// Cast back to the generic drawer, which `next/dynamic` loses, so the tab ids keep their own type.
// Item 144 (18 Dec 2026): `loading` gives the drawer its own Suspense boundary. Without one, its first
// open suspended the whole page, which hid it for a moment and threw the list back to the top.
export const PanelDrawer = dynamic(
  withLoadRetry(() => loadDrawer().then((m) => m.PanelDrawer)),
  { loading: () => null },
) as unknown as typeof import("@/components/wf/drawer").PanelDrawer;
export const DrawerFootRow = dynamic(withLoadRetry(() => loadDrawer().then((m) => m.DrawerFootRow)));
export const ColumnChart = dynamic(withLoadRetry(() => loadChart().then((m) => m.ColumnChart)));
preloadWhenIdle(loadDrawer, loadChart);

const loadDecidedSection = () => import("./referral-board-sections").then((module) => module.DecidedSection);
export const DecidedSection = dynamic(withLoadRetry(loadDecidedSection, "Referral History did not load"));
preloadWhenIdle(loadDecidedSection);
