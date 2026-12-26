"use client";

/**
 * D-689: where a site's own answer about involuntary patients differs from the Chief Psychiatrist's
 * register. Shown to the access admin only (Staff access), and only while there is a difference.
 * BedChart keeps showing the register everywhere; this card changes no value and no placement.
 */
import { Scale } from "lucide-react";

import { Card, CardBody, CardHead } from "@/components/wf";
import type { Unit } from "@/components/ward-management/ward-model";
import { authorisationDifferences, authorisationValue } from "@/components/ward-management/ward-authorisation";

import styles from "@/components/ward-management/settings/access-settings.module.css";

export function SiteAuthorisationCard({
  units,
  answers,
}: {
  units: readonly Unit[];
  /** The sites' answers; the recorded ones unless a test passes its own. */
  answers?: Readonly<Record<string, boolean>>;
}) {
  const differences = authorisationDifferences(units, answers);
  if (differences.length === 0) return null;
  return (
    <Card data-testid="ward-site-authorisation">
      <CardHead title="Site answers that differ" icon={Scale} meta="Involuntary admissions" />
      <CardBody flush>
        <ul className={styles.list}>
          {differences.map(({ unit, siteSaysAuthorised }) => (
            <li key={unit.id} className={styles.row}>
              <span className={styles.who}>
                <span className={styles.name}>{unit.name}</span>
                <span className={styles.meta}>
                  Site says {siteSaysAuthorised ? "authorised" : "not authorised"}. BedChart shows the register:{" "}
                  {authorisationValue(unit)}.
                </span>
              </span>
            </li>
          ))}
        </ul>
      </CardBody>
    </Card>
  );
}
