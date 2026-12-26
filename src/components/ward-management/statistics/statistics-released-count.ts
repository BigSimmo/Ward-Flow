/**
 * A released count in words, with no screen parts, so the shared engine can word a report or an export
 * without building the page's components into the backend.
 */
import type { ReleasedCount } from "./executive-statistics-contract";
import { SMALL_NUMBER_NOT_SHOWN, smallNumberText } from "../ward-access-scope";

/** A released value already carries the server's complete-bundle protection decision. */
export function releasedCountText(count: ReleasedCount): number | string {
  return count.kind === "exact" ? count.value : count.kind === "small" ? smallNumberText(1) : SMALL_NUMBER_NOT_SHOWN;
}
