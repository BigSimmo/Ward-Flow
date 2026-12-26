import { formatInstantWithDay } from "@/components/ward-management/ward-clock";

import { lastCountedWords } from "@/components/ward-management/ward-bed-count-words";

import type { TvBedCountAge } from "./tv-derivations";

/**
 * CS-10 (Audit 1, Josh 20 Oct 2026): the ready figure's age, by Capacity's own freshness rule
 * (`bedCountAge`). A meeting allocates against it, so a late count says so rather than looking current.
 * Owner ruling 14 Nov 2026 (supersedes P025): every ward shares the one signed bed count time, so the
 * TV says that single time, never a range.
 */
export function bedCountText(
  { wards, notConfirmed, oldestAt, oldestLateWard, staleAfter, confirmedBy }: TvBedCountAge,
  now: number,
): string {
  if (oldestAt === undefined) return "";
  const at = formatInstantWithDay(oldestAt, now);
  const more = notConfirmed - 1;
  const late = more > 0 ? `, and ${more} more ${more === 1 ? "ward" : "wards"} out of date` : "";
  const said =
    notConfirmed > 0
      ? wards === 1
        ? `Not confirmed since ${at}`
        : oldestLateWard === undefined
          ? `${notConfirmed} ${notConfirmed === 1 ? "ward" : "wards"} not confirmed since ${at}`
          : `${lastCountedWords(oldestLateWard, oldestAt, now)}${late}`
      : wards === 1
        ? `Confirmed ${at}${confirmedBy === undefined ? "" : ` · ${confirmedBy}`}`
        : `Oldest count confirmed ${at}`;
  if (staleAfter === undefined) return said;
  return `${said} · late after ${staleAfter} min`;
}
