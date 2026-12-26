/**
 * WHO IS IN THAT BED (Josh, card 27, 26 Dec 2026): Find's answer to a typed bed number.
 *
 * "4B bed 4" lists the person recorded in that bed, or says nobody is; on a ward desk "bed 4" alone
 * means the desk's own ward, or each of them when it holds two. Only wards the desk may open are
 * read. A bed pulled for somebody on their way has nobody in it yet, so the note offers the bed's
 * own page rather than calling the bed free.
 */
import Link from "next/link";
import { buttonClass } from "@/components/wf";
import type { Admission } from "@/components/ward-management/ward-admissions";
import type { Unit } from "@/components/ward-management/ward-model";
import { ownUnits } from "@/components/ward-management/ward-own-units";
import type { WardAccess } from "@/components/ward-management/ward-role-access";
import { wardStaySeats } from "@/components/ward-management/ward/ward-bed-layout";
import type { CensusRow } from "./patient-census";
import { isBedNumberQuery, parseBedQuery, searchBeds, type BedSearchResult } from "./search-places";
import styles from "./census.module.css";

export type BedAnswer = {
  rows: CensusRow[];
  /** The beds asked about with nobody recorded in them. */
  empty: BedSearchResult[];
  /** Set when no bed could be read: the ward was not named, or it is not one this desk may open. */
  problem?: string;
  /** A bed number with no ward, on a desk with no ward of its own: Find lists that bed on each ward instead (D-682). */
  wardMissing?: boolean;
};

/** `undefined` when the text asks about no numbered bed. */
export function findBedOccupants(
  text: string,
  access: WardAccess,
  units: readonly Unit[],
  admissions: readonly Admission[],
  rows: readonly CensusRow[],
  /** The stay's own person, through the shared resolver. */
  personIdOf: (stay: Admission) => string | undefined,
): BedAnswer | undefined {
  if (!isBedNumberQuery(text)) return undefined;
  const beds = searchBeds(
    text,
    ownUnits(access, units),
    access.scope.kind === "ward" ? access.scope.unitIds : undefined,
  );
  if (beds.length === 0) {
    const wardMissing = parseBedQuery(text) === undefined && access.scope.kind !== "ward";
    return {
      rows: [],
      empty: [],
      wardMissing,
      problem: wardMissing ? "Type the ward as well as the bed number." : "No ward you can open has that bed.",
    };
  }
  const found: CensusRow[] = [];
  const empty: BedSearchResult[] = [];
  for (const bed of beds) {
    const seats = wardStaySeats(bed.unit, admissions);
    const stay = admissions.find(
      (entry) =>
        entry.unitId === bed.unit.id &&
        entry.state === "occupied" &&
        (entry.bedNumber ?? seats.get(entry.id)) === bed.bedNumber,
    );
    // Somebody with an open movement has that row instead of a ward row, so the person links them.
    const row =
      stay &&
      (rows.find((entry) => entry.key === `adm:${stay.id}`) ??
        rows.find((entry) => entry.patientRecordId !== null && entry.patientRecordId === personIdOf(stay)));
    if (row) found.push(row);
    else if (!stay) empty.push(bed);
  }
  return { rows: found, empty };
}

/** The line above the list: each asked bed with nobody recorded in it, or why no bed was read. */
export function CensusBedNote({ answer }: { answer: BedAnswer }) {
  if (answer.problem === undefined && answer.empty.length === 0) return null;
  return (
    <div className={styles.notice} role="status" data-testid="ward-patient-search-bed-note">
      {answer.problem}
      {answer.empty.map((bed) => (
        <p key={bed.unit.id}>
          {`Nobody is recorded in bed ${bed.bedNumber}, ${bed.unit.name}. `}
          <Link className={buttonClass({ size: "sm" })} href={bed.href}>
            {`Open bed ${bed.bedNumber}`}
          </Link>
        </p>
      ))}
    </div>
  );
}
