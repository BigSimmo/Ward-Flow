"use client";

// Audit V5-7 (13 Dec 2026): the ward's "Checks and ward details" card opened with one long grey
// sentence (authorisation, intake limits, constant observation staff and the sample-mix note). It is now
// aligned label and value rows, each with its status mark, then the Checking counts. "Past expected
// date" left the counts: the card's "Needs a look" list beside it names those beds (each fact once).
// Split out of ward-screen.tsx, which is at its line cap.

import { CheckingFoot, SrOnly, StatusGlyph, type WfTone } from "@/components/wf";
import { authorisationValue } from "@/components/ward-management/ward-authorisation";
import {
  wardIntakeConstraintLabels,
  type WardIntakeConstraint,
} from "@/components/ward-management/ward-change-reasons";
import { BED_RELEASE_BLOCKED_FIGURE_LABEL } from "@/components/ward-management/ward-derivations";
import { SAMPLE_OBSERVATION_MIX_LABEL } from "@/components/ward-management/ward-sample-choices";
import type { Unit } from "@/components/ward-management/ward-model";
import { ACCEPTED_CONSTANT_OBS_LABEL } from "./ward-accepted-constant-obs";
import styles from "./ward-checks-foot.module.css";

type Row = { id: string; label: string; value: string; tone: WfTone };

/** The rows, in order: who may be admitted, any intake limits, constant observation staff. */
export function wardCheckRows(
  unit: Pick<Unit, "id" | "intakeConstraints">,
  staffedSpecialling: number,
  acceptedOnConstant: number,
): Row[] {
  const limits = (unit.intakeConstraints ?? []).map(
    (constraint: WardIntakeConstraint) => wardIntakeConstraintLabels[constraint] ?? constraint,
  );
  return [
    { id: "legal", label: "Involuntary admissions", value: authorisationValue(unit), tone: "neutral" },
    ...(limits.length > 0
      ? [{ id: "intake", label: "Intake limits", value: limits.join(", "), tone: "warning" as const }]
      : []),
    {
      id: "obs",
      label: "Staff on constant observation, ward beds",
      value: String(staffedSpecialling),
      tone: "neutral",
    },
    { id: "obs-accepted", label: ACCEPTED_CONSTANT_OBS_LABEL, value: String(acceptedOnConstant), tone: "neutral" },
    // Item 195: the "Feeds: no feed" row is gone. There is no roster feed, so a row that only says so is noise;
    // add it back here when a feed exists.
  ];
}

/** The checks card's body: the ward's facts as rows, then the Checking counts. */
export function WardChecksFoot({
  unit,
  staffedSpecialling,
  acceptedOnConstant,
  heldUp,
  obsNotRecorded,
}: {
  unit: Pick<Unit, "id" | "intakeConstraints">;
  staffedSpecialling: number;
  acceptedOnConstant: number;
  heldUp: number;
  obsNotRecorded: number;
}) {
  const rows = wardCheckRows(unit, staffedSpecialling, acceptedOnConstant);
  return (
    <span className={styles.stack} data-testid="ward-checks-foot">
      <dl className={styles.rows}>
        {rows.map((row) => (
          <div key={row.id} className={styles.row} data-testid={`ward-check-row-${row.id}`}>
            <dt className={styles.label}>
              <StatusGlyph tone={row.tone} size={9} />
              {row.label}
            </dt>
            <dd className={styles.value}>
              {row.value}
              {/* D-189 item 2: the sample day's observation levels are a sample mix until Josh sets one. */}
              {row.id === "obs" ? (
                <span className={styles.note} data-testid="ward-hero-obs-sample">
                  {" "}
                  ({SAMPLE_OBSERVATION_MIX_LABEL})
                </span>
              ) : null}
            </dd>
          </div>
        ))}
      </dl>
      <CheckingFoot
        items={[
          // Audit two #11 (P52): count freshness is said once, by the confirmed time below.
          {
            id: "held",
            label: BED_RELEASE_BLOCKED_FIGURE_LABEL,
            value: heldUp,
            tone: heldUp > 0 ? "danger" : undefined,
          },
          // Ruling 10 (D-191), moved from the hero band (D-270): so 0 staff is not read as "nobody needs obs".
          // D-202: the count also takes in beds pulled for someone not yet here, and a screen reader is told.
          {
            id: "obs-not-recorded",
            label: (
              <>
                Obs not recorded<SrOnly>, including pulled beds</SrOnly>
              </>
            ),
            value: obsNotRecorded,
          },
        ]}
        // UX review (D-270): on every layout this line sits on the white checks card, not the dark hero.
        surface="page"
      />
    </span>
  );
}
