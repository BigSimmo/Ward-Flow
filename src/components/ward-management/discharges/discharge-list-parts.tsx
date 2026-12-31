"use client";

import { kpiCardLabel, WORK_ORDER, type WorkStatus } from "./discharge-board-model";
import { HELD_UP } from "./discharge-release-actions";
import releaseList from "./discharge-release-list.module.css";
import pageStyles from "./discharges-third-edition.module.css";

type Population = "releases" | "records";

/*
 * Parts of the Discharges worklist, kept out of `discharge-board.tsx` so that file stays under its
 * line cap. Moved unchanged.
 */

/** The status chips over Now's list: Held up, Confirmed, Expected and Discharged, each with its count. */
export function DischargeStatusChips({
  counts,
  population,
  highlighted,
  onHighlight,
}: {
  counts: Readonly<Record<WorkStatus, number>>;
  population: Population;
  highlighted: WorkStatus | null;
  onHighlight: (next: { kind: "status"; status: WorkStatus } | null) => void;
}) {
  return (
    <div
      className={pageStyles.filterTabs}
      data-testid="ward-discharge-kpi-strip"
      role="group"
      aria-label="Discharge pipeline highlights"
    >
      {WORK_ORDER.map((key) => (
        <button
          key={key}
          type="button"
          data-testid={`ward-discharge-kpi-${key}`}
          className={pageStyles.filterTab}
          aria-pressed={highlighted === key}
          // P082: the name starts with what the button shows (label, then count).
          aria-label={`${key === "blocked" ? HELD_UP : kpiCardLabel(key, population)} ${counts[key]}${key === "blocked" ? ` (${kpiCardLabel(key, population)})` : ""}`}
          onClick={() => onHighlight(highlighted === key ? null : { kind: "status", status: key })}
        >
          {/* Josh, 30 Oct: one word for a release with a blocker, "Held up", at every width. */}
          <span>{key === "blocked" ? HELD_UP : kpiCardLabel(key, population)}</span>{" "}
          <span className={pageStyles.filterCount}>{counts[key]}</span>
        </button>
      ))}
    </div>
  );
}

/** What the worklist says in place of its rows, or null when it has rows to show. */
export function dischargeListEmptyWords(list: {
  population: Population;
  denied: boolean;
  recorded: number;
  recordedDays: number;
  shown: number;
  openTotal: number;
  filtersActive: boolean;
}): string | null {
  if (list.population === "records" && list.denied) return "Discharge records are unavailable for this role.";
  if (list.population === "records" && list.recorded === 0)
    return list.filtersActive
      ? "No recorded discharges match these filters."
      : `No discharges recorded in the last ${list.recordedDays} days.`;
  if (list.shown > 0) return null;
  // Q277 (pre-launch review E5, 2 Nov 2026): with every filter on All, nothing is filtered out, so the
  // line says plainly what is there. Open discharges due later than the worklist's window can leave it
  // empty while some are still open.
  if (list.population === "releases" && !list.filtersActive)
    return list.openTotal === 0 ? "No discharges open." : "No discharges to work now.";
  return `No ${list.population === "releases" ? "discharges" : "records"} match these filters.`;
}

/** The hero's next step in words (page tops, Josh approved, 9 Nov 2026: the act row's short words). */
export function nextStepWords(next: {
  nextKey: "blocked" | "confirmed" | null;
  counts: Readonly<Record<WorkStatus, number>>;
  population: Population;
  place: string;
}): string {
  const { counts, place } = next;
  if (next.nextKey === "blocked") return `${counts.blocked} held up · any date${place}`;
  if (next.nextKey === null) return `Nothing held up${place}`;
  const noun = next.population === "releases" ? "discharge" : "record";
  return `Nothing held up${place} · ${counts.confirmed} confirmed ${noun}${counts.confirmed === 1 ? "" : "s"} to see out`;
}

/** The worklist's column headings: Now's desktop columns, or the shorter set for a phone and Recorded. */
export function DischargeListHead({
  population,
  isPhone,
  ownWard,
}: {
  population: Population;
  isPhone: boolean;
  ownWard: boolean;
}) {
  return population === "releases" && !isPhone ? (
    <thead>
      <tr>
        <th scope="col" className={pageStyles.colPerson}>
          Person
        </th>
        <th scope="col" className={pageStyles.colOut}>
          Expected out
        </th>
        {/* DC2 (Josh, 3 Nov 2026): the group heading already names the stage, so the
                            Stage column is gone; a held up row says its stage under the hold-up. */}
        <th scope="col" className={pageStyles.colBlocker}>
          Held up by
        </th>
        <th scope="col" className={releaseList.actionHead}>
          <span className="sr-only">Next</span>
        </th>
      </tr>
    </thead>
  ) : (
    <thead>
      <tr>
        <th scope="col">{ownWard ? "Patient" : "Patient / ward"}</th>
        <th scope="col">{population === "releases" ? "Timing" : "Left"}</th>
        <th scope="col">{population === "releases" ? "Stage / hold-up" : "Going to"}</th>
        {population === "records" ? <th scope="col">7 day follow-up</th> : null}
        {population === "releases" ? (
          <th scope="col" className={releaseList.actionHead}>
            <span className="sr-only">Next</span>
          </th>
        ) : null}
      </tr>
    </thead>
  );
}
