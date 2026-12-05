import type { Metadata } from "next";

import { RedirectToCapacity } from "@/components/ward-management/wards/redirect-to-capacity";
import { WardIndex } from "@/components/ward-management/wards/ward-index";

export const metadata: Metadata = {
  title: "All wards — BedChart",
  description:
    "Synthetic ward index for the BedChart prototype — every ward grouped by health service, each linking to its own ward screen.",
};

/**
 * C-02 mock-up (5 Dec 2026): All wards and Capacity were one page drawn twice. A desk that may open
 * Capacity is sent there (its bed map has Cards and Table views); a desk that may not keeps this page.
 */
export default function WardIndexPage() {
  return (
    <RedirectToCapacity>
      <WardIndex />
    </RedirectToCapacity>
  );
}
