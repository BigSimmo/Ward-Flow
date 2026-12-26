"use client";

import Link from "next/link";

import { BarChart2, BedSingle, FileText, Hourglass, LogIn } from "lucide-react";

import { Quiet, FactGrid, Icon, StatusGlyph, TierTile, buttonClass, useIsPhone, Units } from "@/components/wf";
import { legalStatusShort } from "@/components/ward-management/ward-legal-forms";
import { legalFormNowWords } from "@/components/ward-management/ward-legal-form-progression";
import { splitDuration } from "@/components/ward-management/ward-clock";
import { edHref, edStatisticsHref, raiseReferralHref } from "@/components/ward-management/shell/ward-facade";

import {
  CLOCK_TONE,
  personDim,
  trendSpanHours,
  trendStepHours,
  waitLine,
  type EdPerson,
  type EdRow,
  type Highlight,
} from "./ed-index-parts";
import styles from "./ed-index.module.css";
import { ED_ARRIVAL_NOT_RECORDED } from "@/components/ward-management/ward-shared-figures";

/** The ED preview's body: facts, the 12 hour trend and who is waiting, longest first. */
export function EdPreview({
  row,
  highlight,
  accessTarget,
}: {
  row: EdRow;
  highlight: Highlight | null;
  accessTarget: number;
}) {
  const isPhone = useIsPhone();
  return (
    <div className={styles.preview} data-testid="ed-index-preview-body">
      <section className={styles.previewSummary} aria-label={`${row.short} now`}>
        <div className={styles.previewHero}>
          <p className={styles.previewBig}>
            <b className={styles.previewBigNum}>{row.summary.waiting}</b>
            <span>waiting now</span>
          </p>
          <PreviewTrend values={row.trend} name={row.short} />
        </div>
        <ul className={styles.previewTiles}>
          {[
            {
              id: "past",
              tone: "danger",
              icon: Hourglass,
              label: `Over ${waitLine(accessTarget)}`,
              value: row.pastTarget,
            },
            { id: "no-bed", tone: "warning", icon: BedSingle, label: "No bed yet", value: row.noBed },
            { id: "form", tone: "info", icon: FileText, label: "On a form", value: row.forms },
          ].map((tile) => (
            <li
              key={tile.id}
              className={styles.previewTile}
              data-tone={tile.value > 0 ? tile.tone : "none"}
              data-testid={`ed-preview-${tile.id}`}
            >
              <span className={styles.previewTileIcon} aria-hidden="true">
                <Icon icon={tile.icon} size={16} />
              </span>
              <span className={styles.previewTileText}>
                <b>
                  <Quiet>{tile.value}</Quiet>
                </b>
                <span>{tile.label}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>
      <section className={styles.previewSection} aria-labelledby="ed-preview-people">
        <h3 id="ed-preview-people" className={styles.eyebrow}>
          Waiting, longest in ED first
        </h3>
        {row.people.length === 0 ? (
          <p className={styles.previewEmpty}>
            <StatusGlyph tone="success" size={9} /> Nobody waiting at {row.short}
          </p>
        ) : (
          <ul className={styles.previewList} data-phone={isPhone ? "true" : undefined}>
            {row.people.map((person) => (
              <li
                key={person.movement.id}
                className={styles.previewPerson}
                data-act-now={person.clock === "past" ? "true" : undefined}
                data-dim={personDim(person, highlight) ? "true" : undefined}
                data-clock={person.clock}
              >
                <span className={styles.previewBadge}>
                  <StatusGlyph tone={CLOCK_TONE[person.clock]} size={12} />
                </span>
                <span className={styles.previewText}>
                  <Link href={person.href} className={styles.previewName}>
                    {person.name}
                  </Link>
                  <span className={styles.meta}>
                    {isPhone ? (
                      <>
                        <span className={styles.previewUmrn}>{person.umrn}</span> ·{" "}
                      </>
                    ) : null}
                    {person.stage}
                    {legalFormNowWords(person.movement) ? ` · ${legalFormNowWords(person.movement)}` : ""}
                    {person.destination ? ` · ${person.destination}` : ""}
                  </span>
                </span>
                <EdWaitFigures person={person} />
                <span
                  className={styles.previewMeter}
                  aria-hidden="true"
                  style={{ width: `${Math.min(100, Math.max(4, (person.wait / accessTarget) * 100)).toFixed(1)}%` }}
                />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

/** The phone wait-lane sheet's facts for the picked person. */
export function EdLaneFacts({ person }: { person: EdPerson }) {
  return (
    <>
      <FactGrid
        className={styles.previewFacts}
        facts={[
          {
            id: "wait",
            label: "In ED",
            value: (
              <span className={styles.longest}>
                {person.clock !== "in" ? <StatusGlyph tone={CLOCK_TONE[person.clock]} size={9} /> : null}
                <b className={styles.num}>
                  <Units>{person.arrivalNotRecorded ? ED_ARRIVAL_NOT_RECORDED : splitDuration(person.wait)}</Units>
                </b>
              </span>
            ),
          },
          {
            id: "referral",
            label: "Since referral",
            value: (
              <b className={styles.num}>
                <Units>
                  {person.sinceReferral === undefined ? "Not recorded" : splitDuration(person.sinceReferral)}
                </Units>
              </b>
            ),
          },
          { id: "stage", label: "Stage", value: person.stage },
          {
            id: "form",
            label: "Form",
            // Audit 1 (CS-14, Josh 20 Oct): "None" only for a voluntary person.
            value: person.movement.legalForm
              ? legalStatusShort(person.movement)
              : person.movement.legalStatus === "Voluntary"
                ? "None"
                : "Not recorded",
          },
          {
            id: "tier",
            label: "Tier",
            value: <TierTile tier={person.movement.urgency} />,
          },
        ]}
      />
      <dl className={styles.laneFacts}>
        <div>
          <dt>Cohort</dt>
          <dd>
            {person.movement.cohort} · {person.movement.sex}
          </dd>
        </div>
        <div>
          <dt>Destination</dt>
          <dd>{person.destination ?? "Not yet found"}</dd>
        </div>
      </dl>
    </>
  );
}

/** The desktop wait lanes' picked person: tier, name, where they are, their wait and where to go next. */
export function EdLanePicked({ person, row }: { person: EdPerson; row: EdRow }) {
  return (
    <>
      <TierTile tier={person.movement.urgency} title={`Tier ${person.movement.urgency}`} />
      <b className={styles.pickedName}>{person.name}</b>
      <span className={styles.meta}>
        {row.short} · {person.stage}
        {legalFormNowWords(person.movement) ? ` · ${legalFormNowWords(person.movement)}` : ""}
        {person.destination ? ` · ${person.destination}` : ""}
      </span>
      <span className={styles.longest}>
        {person.clock !== "in" ? <StatusGlyph tone={CLOCK_TONE[person.clock]} size={9} /> : null}
        <EdWaitFigures person={person} />
      </span>
      <span className={styles.pickedActions}>
        <Link className={buttonClass({ variant: "sec", size: "sm" })} href={person.href}>
          Patient page
        </Link>
        <Link className={buttonClass({ variant: "pri", size: "sm" })} href={edHref(row.summary.ed.id)}>
          Open {row.short}
        </Link>
      </span>
    </>
  );
}

/** The ED preview's footer: raise a referral from this ED, or enter it. */
export function EdPreviewFoot({ row }: { row: EdRow }) {
  // Audit four #41: the one unit drawer foot. Filled Open <unit> first, then quiet Statistics and
  // New referral, all one size.
  return (
    <div className={styles.previewFoot}>
      <Link
        className={buttonClass({ variant: "pri" })}
        href={edHref(row.summary.ed.id)}
        data-testid="ed-index-preview-enter"
      >
        <Icon icon={LogIn} size={16} />
        Open {row.short}
      </Link>
      {/* Find: the old Places preview's "View statistics" link, for this ED. */}
      <Link
        className={buttonClass({ variant: "ghost" })}
        href={edStatisticsHref(row.summary.ed.id)}
        aria-label={`Statistics, ${row.short}`}
      >
        <Icon icon={BarChart2} size={16} />
        Statistics
      </Link>
      <Link
        className={buttonClass({ variant: "ghost" })}
        href={raiseReferralHref({ source: "ed_medical", originEdId: row.summary.ed.id })}
      >
        New referral
      </Link>
    </div>
  );
}

/**
 * WF-02: since referral is the main figure; time in ED sits beside it with its own label, so the
 * home preview and the Waiting list never print two different waits under one word. Note 9: the
 * figure leads in the body face, coloured by its clock, with its label in small type underneath.
 */
function EdWaitFigures({ person }: { person: EdPerson }) {
  // Item 2 (30 Nov 2026 rulings): with no recorded ED arrival the in-ED figure is never shown.
  if (person.arrivalNotRecorded && person.sinceReferral === undefined) {
    return (
      <span className={styles.previewWait}>
        <span className={styles.previewWaitLabel}>{ED_ARRIVAL_NOT_RECORDED}</span>
      </span>
    );
  }
  const main = person.sinceReferral ?? person.wait;
  return (
    <span className={styles.previewWait}>
      <b className={styles.previewWaitNum}>
        <Units>{splitDuration(main)}</Units>
      </b>
      <span className={styles.previewWaitLabel}>
        {person.sinceReferral === undefined
          ? "in ED"
          : person.arrivalNotRecorded
            ? `since referral · ${ED_ARRIVAL_NOT_RECORDED}`
            : `since referral · ${splitDuration(person.wait)} in ED`}
      </span>
    </span>
  );
}

/** The 12 hour trend, shaded, with its first and last values named under it. */
function PreviewTrend({ values, name }: { values: readonly number[]; name: string }) {
  if (values.length < 2) return null;
  const width = 120;
  const height = 40;
  const max = Math.max(4, ...values);
  const x = (index: number) => (index * width) / (values.length - 1);
  const y = (value: number) => (height - 3 - (value / max) * (height - 8)).toFixed(1);
  const points = values.map((value, index) => `${x(index).toFixed(1)},${y(value)}`).join(" ");
  const first = values[0];
  const last = values[values.length - 1];
  const change = last - first;
  return (
    <div className={styles.previewTrend}>
      <svg
        className={styles.previewSpark}
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        role="img"
        aria-label={`${name}, waiting over ${trendSpanHours} hours, every ${trendStepHours} h: ${values.join(", ")}`}
        focusable="false"
        data-testid="ed-row-spark"
      >
        <polygon className={styles.previewSparkArea} points={`0,${height} ${points} ${width},${height}`} />
        <polyline className={styles.previewSparkLine} points={points} vectorEffect="non-scaling-stroke" />
      </svg>
      <span className={styles.previewAxis}>
        <span>{`${trendSpanHours} h ago · ${first}`}</span>
        <span className={styles.previewDelta} data-tone={change > 0 ? "up" : change < 0 ? "down" : "level"}>
          {change === 0 ? "level" : `${change > 0 ? "up" : "down"} ${Math.abs(change)}`}
        </span>
        <span>{`now · ${last}`}</span>
      </span>
    </div>
  );
}
