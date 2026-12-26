"use client";

import Link from "next/link";
import { useState } from "react";

import { Card, RowChevron, ShowMoreRow, foldHidden, foldLimit } from "@/components/wf";

import type { BedSearchResult } from "./search-places";
import styles from "./census-beds.module.css";

/** Beds shown before "Show all": the people found below must stay in view. */
const BEDS_SHOWN = 4;

/** D-682: the beds a typed bed number names, each with its ward. Beds the desk may not open never reach here. */
export function CensusBeds({ beds }: { beds: readonly BedSearchResult[] }) {
  const [open, setOpen] = useState(false);
  const shown = open ? beds : beds.slice(0, foldLimit(beds.length, BEDS_SHOWN));
  return (
    <Card className={styles.card} role="region" aria-label="Matching beds" data-testid="ward-patient-search-beds">
      <ul className={styles.list}>
        {shown.map((bed) => (
          <li key={bed.unit.id}>
            <Link className={styles.row} href={bed.href}>
              <span>
                <b>
                  Bed {bed.bedNumber} · {bed.unit.name}
                </b>
                <span className={styles.meta}>
                  {bed.siteName}
                  {bed.occupied ? " · Occupied, opens the patient" : " · Opens the ward"}
                </span>
              </span>
              <RowChevron />
            </Link>
          </li>
        ))}
      </ul>
      {foldHidden(beds.length, BEDS_SHOWN) > 0 ? (
        <ShowMoreRow expanded={open} total={beds.length} onClick={() => setOpen((current) => !current)} />
      ) : null}
    </Card>
  );
}
