import type { Metadata } from "next";

import { frontDoorRequired, safeNextPath } from "@/lib/front-door-pass";
import { FrontDoorPage } from "@/components/ward-management/front-door/front-door-page";
import { WardFlowSignInScreen } from "@/components/ward-flow-sign-in/ward-flow-sign-in-screen";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Sign in — BedChart",
  description: "Sign in to BedChart, a prototype with synthetic data.",
};

/**
 * A sibling of `/bedchart`, not a child of it. `src/app/bedchart/layout.tsx` mounts the rail and
 * top bar around every route beneath it with no per-route opt-out, and a sign-in page carries
 * neither: "a person who has not signed in has no rail to stand in and no bar to read" (owner
 * ruling, 10 September 2026). The card is the front door's own (see `ward-flow-sign-in-screen.tsx`).
 */
export default async function WardFlowSignInPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  // D3: a deep link returns to its page after sign-in. `safeNextPath` allows only a same-origin
  // relative /bedchart path, so the value can never become an open redirect.
  const { next } = await searchParams;
  const target = safeNextPath(typeof next === "string" ? next : null);
  if (frontDoorRequired() && process.env.NEXT_PUBLIC_WARD_SHARED_ENABLED !== "true") {
    return <FrontDoorPage next={target} mode="demo-code" tv={false} />;
  }
  return <WardFlowSignInScreen next={target} />;
}
