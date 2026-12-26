import { notFound, redirect } from "next/navigation";

import { knownWardUnit } from "@/components/ward-management/ward-known-places";
import { safeDecodeURIComponent } from "@/components/ward-management/ward-safe-url";
import { unitHref } from "@/components/ward-management/shell/ward-facade";

/**
 * F69 (26 Dec 2026): a bed request is answered on the ward page's Referrals tab. This old address
 * opens that tab and keeps the same request open. An unknown ward still shows "Page not found" (DA-32).
 */
export default async function WardAnswerRedirect({
  params,
  searchParams,
}: {
  params: Promise<{ unitId: string }>;
  searchParams: Promise<{ movement?: string | string[] }>;
}) {
  const unitId = safeDecodeURIComponent((await params).unitId);
  if (!knownWardUnit(unitId)) notFound();
  const { movement } = await searchParams;
  const named = typeof movement === "string" ? `&movement=${encodeURIComponent(movement)}` : "";
  redirect(`${unitHref(unitId)}?tab=referrals${named}`);
}
