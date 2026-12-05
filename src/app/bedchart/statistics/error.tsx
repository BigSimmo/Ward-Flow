"use client";

import { WardFlowErrorPanel } from "../ward-flow-error-panel";

/**
 * THE STATISTICS BOUNDARY — nearer than `ward-flow/error.tsx`, because this is where the guards are.
 *
 * ⚠️ **EXACTLY WHAT THIS COVERS — read from the route tree.** An `error.tsx` does not wrap the
 * `layout.tsx` beside it, so `statistics/layout.tsx` (the Samples figures) sits outside this
 * boundary and inside the parent one. This boundary wraps every statistics page render below it
 * (twelve `page.tsx` files today: list `src/app/bedchart/statistics` rather than trusting this
 * count). Every other ward route goes to the parent boundary one level up.
 *
 * ⚠️ **WHY IT EXISTS WHEN THE PARENT WOULD ALSO HAVE CAUGHT THESE.** Six of the prototype's render
 * guards are here — five "the section is no longer defined" checks across four screens, plus
 * `admissionStagePosition`'s `default:` arm, which is reached only from `statistics-screen.tsx`.
 * A nearer boundary buys two real things and one thing it is tempting to claim and should not be:
 *   - `retry()` re-renders only the statistics segment rather than the whole ward subtree; and
 *   - the copy can name what failed, which "something went wrong" never can.
 *   - It keeps only a little more of the screen alive than the parent would. Both boundaries
 *     render inside `ward-flow/layout.tsx`, so both keep `WardFlowProvider`, the rail and the top
 *     bar, and both replace the page area. This one also keeps the statistics layout's own parts.
 */
export default function WardFlowStatisticsErrorBoundary({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return (
    <WardFlowErrorPanel
      error={error}
      retry={retry}
      title="This statistics screen could not be shown"
      description="Try again keeps what is on this screen. Reloading the page may lose anything you have not saved."
      logLabel="Unhandled runtime error captured by the BedChart statistics boundary:"
      testId="ward-flow-statistics-error-boundary"
    />
  );
}
