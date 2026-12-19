import type { Instant } from "./ward-clock";
import type { WardFlowState } from "./ward-flow-reducer";
import { applyWaitlistDemoOverlay } from "./ward-demo-waitlist";
import { applyLoopChecksDemoOverlay } from "./ward-loop-checks-demo";
import { applyNewRecordsDemoOverlay } from "./ward-new-records-demo";

/**
 * The synthetic overlays the standard night's seed takes on top of its authored world (audit H4).
 * Moved out of `ward-flow-reducer.ts` to keep that file under its line cap
 * (`eslint-rules/max-lines-baseline.mjs`); the order and the conditions are unchanged.
 *
 * - An EMHS network scenario takes neither overlay; the reducer does not call this for one.
 * - A live shared build takes neither: the server owns every record there. The check reads
 *   `NEXT_PUBLIC_WARD_SHARED_ENABLED` at call time, so it holds even where the webpack module
 *   swap for the demo data (`next.config.ts`) has not run.
 * - The loop-checks overlay is also skipped when the seed holds no movements and no admissions,
 *   as it only decorates records that exist.
 */
export function applySeedDemoOverlays(state: WardFlowState, now: Instant): WardFlowState {
  if (process.env.NEXT_PUBLIC_WARD_SHARED_ENABLED === "true") return state;
  const hasRecords = state.movements.length > 0 || state.admissions.length > 0;
  const overlaid = applyWaitlistDemoOverlay(hasRecords ? applyLoopChecksDemoOverlay(state, now) : state, now);
  // Items 111, 116 and 119 (Josh, 14 Dec 2026 review): the new records, shown without clicking.
  return hasRecords ? applyNewRecordsDemoOverlay(overlaid, now) : overlaid;
}
