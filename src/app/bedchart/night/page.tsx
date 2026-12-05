import { redirect } from "next/navigation";

/**
 * C-03 mock-up (5 Dec 2026): Night view is gone. Its figures were copies of Home, Waiting, Movements,
 * Capacity and On-call (its own comment said the counts "always match"), and each card linked to its
 * source page. An old address or bookmark opens Home, where the night coordinator works like the day one.
 */
export default function WardNightViewPage(): never {
  redirect("/bedchart");
}
