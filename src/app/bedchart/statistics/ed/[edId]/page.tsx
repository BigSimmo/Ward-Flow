import type { Metadata } from "next";

import { StatisticsScopeRedirect } from "@/components/ward-management/statistics/statistics-scope-redirect";
import { notFound } from "next/navigation";

import { StatisticsEdScreen } from "@/components/ward-management/statistics/statistics-ed-screen";
import { knownEmergencyDepartment } from "@/components/ward-management/ward-known-places";
import { safeDecodeURIComponent } from "@/components/ward-management/ward-safe-url";

// B2 (25 Oct 2026 design re-score): the tab names the place, so several open tabs can be told
// apart. An unknown id keeps the generic title; the typed address never reaches it (DR-20).
export async function generateMetadata({ params }: { params: Promise<{ edId: string }> }): Promise<Metadata> {
  const id = safeDecodeURIComponent((await params).edId);
  const name = knownEmergencyDepartment(id)?.name;
  return {
    title: name ? `${name} — Statistics — BedChart` : "Emergency department statistics — BedChart",
    description: "Synthetic single-department statistics section for the BedChart prototype.",
  };
}

/**
 * One route serving every emergency department, not a page per department.
 *
 * `params` is a Promise in this version of Next and is awaited here; `decodeURIComponent` undoes
 * the encoding `edStatisticsHref` applies on the way out. An id that resolves to no department is
 * the not-found page (DA-32) — never a fallback to a different department.
 */
export default async function WardStatisticsEdPage({ params }: { params: Promise<{ edId: string }> }) {
  const { edId } = await params;
  const id = safeDecodeURIComponent(edId);
  const ed = knownEmergencyDepartment(id);
  // DA-32: an address that names no emergency department shows "Page not found", not a page reporting success.
  if (!ed) notFound();
  return (
    <StatisticsScopeRedirect scope={{ kind: "ed", id: ed.id }}>
      <StatisticsEdScreen edId={ed.id} />
    </StatisticsScopeRedirect>
  );
}
