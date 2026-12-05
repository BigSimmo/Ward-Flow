import type { Metadata } from "next";

import { redirect } from "next/navigation";

export const metadata: Metadata = {
  title: "Community teams — Statistics — BedChart",
  description: "Synthetic statistics for every community team in the BedChart prototype.",
};

/**
 * The Teams index: every community team, grouped by health service, each the way into its own
 * statistics page. It has no params and supplies nothing.
 */
export default function WardStatisticsTeamsPage() {
  // G-01 mock-up (5 Dec 2026): the index is the network page's Browse card on this list.
  redirect("/bedchart/statistics?browse=teams");
}
