import type { Metadata } from "next";

import { redirect } from "next/navigation";

export const metadata: Metadata = {
  title: "All emergency departments — Statistics — BedChart",
  description: "Synthetic statistics for every emergency department in the BedChart prototype.",
};

/**
 * The EDs index: everyone waiting in every emergency department, then each department in a table
 * that leads to its own statistics page. It has no params and supplies nothing.
 */
export default function WardStatisticsEdsPage() {
  // G-01 mock-up (5 Dec 2026): the index is the network page's Browse card on this list.
  redirect("/bedchart/statistics?browse=eds");
}
