"use client";

// Wave 4 H10 (notes item 5, A5-21(c)): the phone act-now row for an accepted referral. Tapping the
// name opens the patient; Pull the bed is a kit small button at the end of the name line (V3-42, 13 Dec
// 2026). Tags and lines wrap, never "…"; the age follows the place line.

import Link from "next/link";

import alertStyles from "@/components/ward-management/alerts/alerts.module.css";
import { patientHref } from "@/components/ward-management/shell/ward-patient-href";
import { Badge, Button, StatusGlyph, buttonClass, Units } from "@/components/wf";

import { ACCEPTED_PULL_TONE } from "@/components/ward-management/accepted-pull-tone";
import styles from "./accepted-pull-phone-row.module.css";

export function AcceptedPullPhoneRow({
  data,
  selected,
  name,
  umrn,
  patientId,
  line,
  age,
  ageNote,
  openLabel,
  onPull,
  holdHref,
  holdTitle,
  waitingHref,
  filled = true,
  tag = true,
}: {
  data: Record<string, string | undefined>;
  selected: boolean;
  name: string;
  umrn: string;
  /** The person's record; absent when the referral names no patient yet (the name is then plain). */
  patientId: string | undefined;
  line: string;
  age: string | undefined;
  ageNote: string;
  openLabel: string;
  onPull: () => void;
  /** Q1: a referral no journey can start from links to the accepting ward's bed board instead of opening the pull. */
  holdHref?: string;
  holdTitle?: string;
  /** D-809: no bed ready on that ward. The name opens this record and the row offers no job. */
  waitingHref?: string;
  /** P22: filled only when the row is past a limit; an accepted row never is, so callers pass false. */
  filled?: boolean;
  /** V1-1 (D-436 item 2): false under Home's group header, which carries the tag once. */
  tag?: boolean;
}) {
  return (
    <li className={styles.row} data-selected={selected ? "true" : undefined} {...data}>
      <span className={styles.glyph}>
        {/* D-437 (MIND-10): a routine accepted row is neutral; no pull limit runs before the pull. */}
        <StatusGlyph tone={ACCEPTED_PULL_TONE} />
      </span>
      <span className={styles.main}>
        {/* Visual review (13 Dec 2026): the Act now row's anatomy, so grouped rows match the rows above:
            name and wait on the first line, then the ward line, then the one small button. */}
        <span className={styles.head}>
          <span className={styles.who}>
            {waitingHref ? (
              <Link href={waitingHref} className={styles.name} aria-label={openLabel}>
                {name}
              </Link>
            ) : patientId === undefined ? (
              <strong className={styles.name}>{name}</strong>
            ) : (
              <Link href={patientHref(patientId)} className={styles.name}>
                {name}
              </Link>
            )}{" "}
            <span className={alertStyles.umrn}>{umrn}</span>
          </span>
          <span className={styles.age}>
            {age === undefined ? null : (
              <b className={styles.mono}>
                <Units>{age}</Units>
              </b>
            )}{" "}
            {ageNote}
          </span>
        </span>
        {tag ? (
          <Badge size="sm" className={styles.tag}>
            Accepted, bed not pulled
          </Badge>
        ) : null}
        <span className={styles.line}>{line}</span>
        {waitingHref ? null : (
          <span className={styles.action}>
            {holdHref ? (
              <Link
                href={holdHref}
                className={buttonClass({ variant: filled ? "pri" : "sec", size: "sm" })}
                title={holdTitle}
                data-placement-action
                // Label in name (WCAG 2.5.3): the spoken name starts with the visible words.
                aria-label={`Open ward to pull for ${name}`}
              >
                {/* REG-272: a link that opens the ward's board says so; the button pulls here. */}
                Open ward to pull
              </Link>
            ) : (
              <Button
                size="sm"
                variant={filled ? "pri" : "sec"}
                data-placement-action
                aria-current={selected ? "true" : undefined}
                aria-label={openLabel}
                onClick={onPull}
              >
                Pull the bed
              </Button>
            )}
          </span>
        )}
      </span>
    </li>
  );
}
