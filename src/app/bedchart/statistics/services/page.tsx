import type { Metadata } from "next";

import { redirect } from "next/navigation";

export const metadata: Metadata = {
  title: "Health services — Statistics — BedChart",
  description: "Synthetic statistics for every health service in the BedChart prototype.",
};

/**
 * The Services index: every health service on one page, each card the way into its own statistics
 * page. It has no params and supplies nothing; the screen reads live state.
 */
export default function WardStatisticsServicesPage() {
  // G-01 mock-up (5 Dec 2026): the index is the network page's Browse card on this list.
  redirect("/bedchart/statistics?browse=services");
}
