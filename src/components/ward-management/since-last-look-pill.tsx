"use client";

import { type ReactNode, useContext, useMemo, useState } from "react";
import { Sheet } from "@/components/wf";
import { formatInstantWithDay, type Instant } from "./ward-clock";
import { useWardFlowClock, useWardFlowSelect } from "./ward-flow-provider";
import { SharedAccessContext } from "./shell/ward-shared-access-context";
import { sinceLastLookCount, useSinceLastLook } from "./coordinator/since-last-look-panel";
import { loadEarly } from "./load-early";
import { preloadWhenIdle } from "./preload-when-idle";
import type { ChangesSinceLastLook } from "./coordinator/since-last-look";

// Phone script budget (PR #1742): the sheet's lines draw only once the Updates sheet opens, so their
// code stays off the first load. It is fetched when the browser is idle and draws in the same render
// once there (`loadEarly`), so an opened sheet does not wait a frame for it.
const sheetBody = loadEarly(() =>
  import("./coordinator/since-last-look-sheet-body").then((m) => m.SinceLastLookSheetBody),
);
const SinceLastLookSheetBody = sheetBody.Card;
preloadWhenIdle(async () => sheetBody.start());

/**
 * Audit two #36 (O23): the one "since you looked" sheet, titled "Since HH:MM" wherever it opens
 * (Ward and ED pill, Ward chip, Home banner, Handover phone). The body is the shared review; a
 * screen may pass a note ("now marked seen"), its own lines `after` the
 * review (the Ward page's Since yesterday) and the sheet's body semantics.
 */
export function SinceLastLookSheet({
  open,
  onClose,
  changes,
  since,
  now,
  note,
  after,
  bodyTabIndex,
  bodyLabel,
  resolveReturnFocusTarget,
}: {
  open: boolean;
  onClose: () => void;
  /** The review captured when the sheet opened; `undefined` while closed. */
  changes: ChangesSinceLastLook | undefined;
  /** The time the review runs from; it names the sheet. */
  since: Instant;
  now: Instant;
  /** A note for the sheet's description. */
  note?: string;
  /** A screen's own lines under the review. */
  after?: ReactNode;
  bodyTabIndex?: number;
  bodyLabel?: string;
  resolveReturnFocusTarget?: () => HTMLElement | null;
}) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={`Since ${formatInstantWithDay(since, now)}`}
      description={note}
      bodyTabIndex={bodyTabIndex}
      bodyLabel={bodyLabel}
      resolveReturnFocusTarget={resolveReturnFocusTarget}
    >
      <SinceLastLookSheetBody changes={changes} />
      {after}
    </Sheet>
  );
}

/**
 * Page tops (Josh approved, 9 Nov 2026): the same review as `SinceLastLookPill`, for a page that shows
 * it as a hero chip ("Updates 1"). The page draws the chip from `count` and `open`, and renders
 * `sheet` once. The review resets when the scope, user, world or scenario changes, as the pill's does.
 */
export function useSinceLastLookReview(
  scopeKey: string,
  /** A screen's own lines under the review (the Ward page's Since yesterday, 26 Nov 2026 mock-up). */
  after?: ReactNode,
): {
  count: number;
  since: Instant;
  open: () => void;
  sheet: ReactNode;
} {
  // Opted out of the React Compiler, as the ward's top bar that calls it is (ward-screen-top-bar.tsx);
  // `world` keeps its own useMemo, so the review sees the same changes.
  "use no memo";
  const { scenario, referrals, movements, units, bedReleases, worldGeneration } = useWardFlowSelect(
    "scenario",
    "referrals",
    "movements",
    "units",
    "bedReleases",
    "worldGeneration",
  );
  const userId = useContext(SharedAccessContext)?.actorId ?? "local-demo";
  const now = useWardFlowClock();
  const world = useMemo(
    () => ({ scenario, referrals, movements, units, bedReleases, worldGeneration }),
    [scenario, referrals, movements, units, bedReleases, worldGeneration],
  );
  const { changes, markSeen } = useSinceLastLook(world, now, { scopeKey });
  const boundary = `${scopeKey}:${userId}:${worldGeneration}:${scenario}`;
  const [opened, setOpened] = useState<{ boundary: string; review: ChangesSinceLastLook } | null>(null);
  const review = opened?.boundary === boundary ? opened.review : null;
  return {
    count: sinceLastLookCount(changes),
    since: changes.since,
    open: () => {
      // Capture before acknowledgement. Updates after this click remain unread.
      setOpened({ boundary, review: changes });
      markSeen();
    },
    sheet: (
      <SinceLastLookSheet
        open={review !== null}
        onClose={() => setOpened(null)}
        changes={review ?? undefined}
        since={review?.since ?? changes.since}
        now={now}
        after={after}
      />
    ),
  };
}
