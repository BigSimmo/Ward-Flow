// Ward home's constants and lazy pieces, split out of `ward-home-tab.tsx` to keep it under the line cap.
import dynamic from "next/dynamic";
import { withLoadRetry } from "@/components/ward-management/load-retry";
import { StateLine } from "@/components/wf";
import type { AlsoOnWardFigure } from "../board/ward-board-also-on-ward";

// The arrival identity check loads on first use, so it adds nothing to the ward page's first load.
/** One column below this width (`.homeTop` in the CSS module repeats it). */
export const WARD_HOME_STACKED_QUERY = "(max-width: 70rem)";

// Fold the Bed board into Ward (Josh's approved version, item 13): the board's dense grid is Every
// bed's Grid view, loaded when first chosen.
export const WardBoardGrid = dynamic(
  withLoadRetry(() => import("@/components/ward-management/board/ward-board").then((m) => m.WardBoard)),
  { ssr: false, loading: () => <StateLine kind="empty" compact title="Loading the grid" /> },
);

/** Every bed's views: the bed picture (default) and the Bed board's dense grid ("Full bed list" covers a list). */
export const BED_VIEWS = ["picture", "grid"] as const;
export type BedView = (typeof BED_VIEWS)[number];
/** The "Also on this ward" chips under the bed picture's key, each lighting its beds. */
export type AlsoKey = Extract<AlsoOnWardFigure["key"], "awayAtEd" | "onLeave" | "overThreeMonths">;
export const ALSO_CHIPS: readonly AlsoKey[] = ["awayAtEd", "onLeave", "overThreeMonths"];

export const WardArrivalCheck = dynamic(
  withLoadRetry(() => import("./ward-arrival-check").then((m) => m.WardArrivalCheck)),
  { ssr: false },
);
