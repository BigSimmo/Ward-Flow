"use client";

// The summary's Emergency departments card (D-220: open ED movements, and the waits of people still in ED): every ED as a sortable table, or, for a site bed manager with
// one ED, that ED's five figures as one row of tiles.

import { Badge, CardBody, cx, durMinutes, tableClasses, Units } from "@/components/wf";
import { useCanOpenHref } from "../shell/ward-access";
import {
  Foot,
  MoreLink,
  Name,
  StatCardR,
  Z,
  redesignStyles as redesign,
} from "@/components/ward-management/statistics/redesign/statistics-redesign-parts";
import { EdName } from "./statistics-ed-name";
import { STATISTICS_EDS_HREF } from "./statistics-sections";
import type { SummaryEd } from "./statistics-network-cards";
import { exactStatisticsCount, statisticsCountText, type StatisticsCount } from "./statistics-small-numbers";
import { SortTh, waitText, type EdSortKey } from "./statistics-screen-parts";
import styles from "./statistics-v6.module.css";

/** A wait in a table cell: "None" when nobody waits, like every other table (table polish, Nov 2026). */
const waitCell = (minutes: number | null) => (minutes === null ? "None" : waitText(minutes));

export function StatisticsEdJourneysCard({
  siteName,
  longestEd,
  edSortCol,
  edSortAsc,
  handleEdSort,
  filteredAndSortedEds,
  departmentCount,
  small,
  totalEdWaiting,
  networkMedianWait,
  totalEdOver8,
  totalEdOver24,
}: {
  /** Set for a site bed manager: its own site's ED only. */
  siteName: string | undefined;
  longestEd: SummaryEd | null;
  edSortCol: EdSortKey;
  edSortAsc: boolean;
  handleEdSort: (col: EdSortKey) => void;
  filteredAndSortedEds: SummaryEd[];
  departmentCount: number;
  small: (count: StatisticsCount) => ReturnType<typeof statisticsCountText>;
  totalEdWaiting: StatisticsCount;
  networkMedianWait: number | null;
  totalEdOver8: StatisticsCount;
  totalEdOver24: StatisticsCount;
}) {
  const canOpen = useCanOpenHref();
  // Bed manager: one ED, its own site's. Its five figures read as one row of tiles (the family's
  // card figures), not a one-row table with a chip repeating the row and a sentence about a rail
  // this desk does not have.
  // A wait is never coloured (clinical sitting 26 Dec 2026, Q15): the figures are plain, longest first.
  const only = siteName !== undefined && filteredAndSortedEds.length === 1 ? filteredAndSortedEds[0]! : null;
  if (only) {
    const figures = [
      { id: "waiting", label: "Open ED movements", value: small(only.waiting) },
      { id: "longest", label: "Longest", value: waitText(only.longest) },
      { id: "median", label: "Median", value: waitText(only.median) },
      { id: "over8", label: "8 h+", value: small(only.over8) },
      { id: "over24", label: "24 h+", value: small(only.over24) },
    ];
    return (
      <StatCardR id="eds" title="Emergency departments" data-testid="ward-statistics-emergency-departments">
        <CardBody>
          <dl className={styles.tiles} id="edPressureTable">
            {figures.map((figure) => (
              <div key={figure.id} className={styles.tile}>
                <dt className={styles.tileLabel}>{figure.label}</dt>
                <dd className={styles.tileValue}>{figure.value}</dd>
              </div>
            ))}
          </dl>
        </CardBody>
      </StatCardR>
    );
  }
  const zero = (count: StatisticsCount) => (exactStatisticsCount(count) === 0 ? 0 : small(count));
  return (
    <StatCardR
      id="eds"
      title="Emergency departments"
      meta={`${small(totalEdWaiting)} open ED movements`}
      data-testid="ward-statistics-emergency-departments"
      aside={
        longestEd && longestEd.longest !== null ? (
          <Badge size="sm">{`${durMinutes(Math.round(longestEd.longest))} longest, ${longestEd.site}`}</Badge>
        ) : undefined
      }
      foot={
        // The ED table's typed filter went in the search and forms review (D-91, Josh, 30 Oct 2026):
        // 15 EDs need none, and the header search finds one by name.
        <Foot
          link={canOpen(STATISTICS_EDS_HREF) ? <MoreLink href={STATISTICS_EDS_HREF}>Open EDs</MoreLink> : undefined}
        >
          <span id="edFilterCount">{`Counts every open movement, including people whose bed is already given, so it can be higher than Waiting.`}</span>
        </Foot>
      }
    >
      <div
        className={redesign.tableWrap}
        tabIndex={0}
        role="region"
        aria-label="Emergency department waits for a mental health bed, scrollable table"
      >
        <table className={cx(tableClasses.table, redesign.table, redesign.tableFit)} id="edPressureTable">
          <caption className="sr-only">Emergency department waits for a mental health bed</caption>
          <thead>
            <tr>
              <SortTh id="name" label="ED" sort={edSortCol} asc={edSortAsc} onSort={handleEdSort} />
              <SortTh
                id="waiting"
                label="Open movements"
                sort={edSortCol}
                asc={edSortAsc}
                onSort={handleEdSort}
                numeric
              />
              <SortTh id="longest" label="Longest" sort={edSortCol} asc={edSortAsc} onSort={handleEdSort} numeric />
              <SortTh id="over8" label="8 h+" sort={edSortCol} asc={edSortAsc} onSort={handleEdSort} numeric />
              <SortTh id="over24" label="24 h+" sort={edSortCol} asc={edSortAsc} onSort={handleEdSort} numeric />
              <SortTh id="median" label="Median" sort={edSortCol} asc={edSortAsc} onSort={handleEdSort} numeric />
            </tr>
          </thead>
          <tbody>
            {filteredAndSortedEds.map((d) => (
              <tr key={d.id}>
                <th scope="row">
                  <Name name={<EdName ed={d} />} sub={d.site} />
                </th>
                <td className={cx(redesign.r, tableClasses.num)}>
                  <Z v={zero(d.waiting)} />
                </td>
                <td className={cx(redesign.r, tableClasses.num)}>
                  <Z v={waitCell(d.longest)} />
                </td>
                <td className={cx(redesign.r, tableClasses.num)}>
                  <Z v={zero(d.over8)} />
                </td>
                <td className={cx(redesign.r, tableClasses.num)}>
                  <Z v={zero(d.over24)} />
                </td>
                <td className={cx(redesign.r, tableClasses.num)}>
                  <Z v={waitCell(d.median)} />
                </td>
              </tr>
            ))}
          </tbody>
          {/* Bed manager: one ED row, so no total row repeating it. */}
          <tfoot hidden={siteName !== undefined}>
            <tr className={redesign.total}>
              <th scope="row">All {departmentCount} EDs</th>
              <td className={cx(redesign.r, tableClasses.num)}>{small(totalEdWaiting)}</td>
              <td className={cx(redesign.r, tableClasses.num)}>
                <Units>{waitText(longestEd?.longest ?? null)}</Units>
              </td>
              <td className={cx(redesign.r, tableClasses.num)}>{small(totalEdOver8)}</td>
              <td className={cx(redesign.r, tableClasses.num)}>{small(totalEdOver24)}</td>
              <td className={cx(redesign.r, tableClasses.num)}>
                <Units>{waitText(networkMedianWait)}</Units>
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </StatCardR>
  );
}
