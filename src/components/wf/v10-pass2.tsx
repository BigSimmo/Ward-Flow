"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { cx } from "./cx";
import { SrOnly } from "./primitives";
import { controlTone, StatusGlyph, type WfTone } from "./status-glyph";
import styles from "./v10-pass2.module.css";

/*
 * Design system v10 shared parts, pass 2 (10 Oct 2026): the parts page agents built locally in
 * pass 1 and asked to share. Tone stays in glyphs and edges, words stay neutral ink, 12px floor,
 * a dimmed part uses data-dim, never opacity or filter.
 */

/* ── HeroChip / HeroChips ─────────────────────────────────────────────────────────────────── */

export type HeroChipProps = {
  /** The figure, mono ("12", "2/7", "08:30"). */
  value: ReactNode;
  /** Neutral words after the figure. */
  label: ReactNode;
  /** Glyph between figure and words. Red only when the chip names something to act on now. */
  tone?: WfTone;
  /** A small signed change beside the figure ("+2"). */
  twin?: ReactNode;
  /** Words for the twin, read by screen readers ("2 more since the last pack"). */
  twinLabel?: string;
  /** Makes the chip a button that jumps or toggles. */
  onPress?: () => void;
  /** With `onPress`, a pressed highlight chip (`aria-pressed`). */
  pressed?: boolean;
  /** Makes the chip a link to the page that owns the figure. Wins over `onPress`. */
  href?: string;
  /** With `href`, the link's accessible name ("3 waiting in FSH ED, open Waiting"). */
  linkLabel?: string;
  testId?: string;
  className?: string;
};

/**
 * A count chip on the hero band (v10 hero chips, 15px figure): edged pill, mono figure, then its
 * words. With `href` it is a link, with `onPress` a button; without, a plain chip. At most five
 * per hero.
 */
export function HeroChip({
  value,
  label,
  tone,
  twin,
  twinLabel,
  onPress,
  pressed,
  href,
  linkLabel,
  testId,
  className,
}: HeroChipProps) {
  const body = (
    <>
      <span className={styles.chipValue}>{value}</span>
      {twin !== undefined ? (
        <span className={styles.chipTwin} aria-hidden={twinLabel ? true : undefined}>
          {twin}
        </span>
      ) : null}
      {tone ? <StatusGlyph tone={controlTone(tone)} size={9} /> : null}
      <span className={styles.chipLabel}>{label}</span>
      {twinLabel ? <SrOnly>, {twinLabel}</SrOnly> : null}
    </>
  );
  if (href !== undefined) {
    return (
      <Link
        href={href}
        className={cx(styles.chip, styles.chipButton, className)}
        aria-label={linkLabel}
        data-testid={testId}
      >
        {body}
      </Link>
    );
  }
  if (!onPress) {
    return (
      <span className={cx(styles.chip, className)} data-testid={testId}>
        {body}
      </span>
    );
  }
  return (
    <button
      type="button"
      className={cx(styles.chip, styles.chipButton, className)}
      aria-pressed={pressed}
      onClick={onPress}
      data-testid={testId}
    >
      {body}
    </button>
  );
}

/** The row of hero chips: one line; it scrolls sideways rather than wrapping. */
export function HeroChips({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={cx(styles.chips, className)} role="group" aria-label={label}>
      {children}
    </div>
  );
}

/* ── FactGrid ─────────────────────────────────────────────────────────────────────────────── */

export type Fact = { id: string; label: ReactNode; value: ReactNode };

/** Two-by-two facts for a phone sheet or a side panel: label over value, one line each. */
export function FactGrid({ facts, className }: { facts: Fact[]; className?: string }) {
  return (
    <dl className={cx(styles.factGrid, className)}>
      {facts.map((fact) => (
        <div key={fact.id} className={styles.fact}>
          <dt>{fact.label}</dt>
          <dd>{fact.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/* ── StatusPill ───────────────────────────────────────────────────────────────────────────── */

/**
 * A status as a small label (v10 review and state pills): the words stay neutral ink, the glyph
 * carries the tone. Never a tinted fill and never red or amber words.
 */
export function StatusPill({
  tone,
  children,
  size = "md",
  className,
  title,
}: {
  tone?: WfTone;
  children: ReactNode;
  size?: "sm" | "md";
  className?: string;
  title?: string;
}) {
  return (
    <span
      className={cx(styles.pill, size === "sm" && styles.pillSm, className)}
      data-testid="wf-status-pill"
      title={title}
    >
      {tone ? <StatusGlyph tone={tone} size={9} /> : null}
      <span className={styles.pillText}>{children}</span>
    </span>
  );
}

/* ── rowDim ───────────────────────────────────────────────────────────────────────────────── */

/**
 * Props that dim a legacy `<tr>` (or any element) by colour when a highlight does not match it:
 * `<tr {...rowDim(!matches)}>`. The global rule in ward-flow-v9-tokens.css reaches the row's
 * cells and their inline text, so a page needs no local copy. Rows stay in place and focusable.
 */
export function rowDim(dim: boolean): { "data-dim"?: "true" } {
  return dim ? { "data-dim": "true" } : {};
}

/* ── TimeRail ─────────────────────────────────────────────────────────────────────────────── */

/* ── JourneyStrip ─────────────────────────────────────────────────────────────────────────── */

export type JourneyStage = {
  id: string;
  /** Stage name ("ED triage", "Waiting for a bed"). */
  label: string;
  /** Minutes spent in the stage. Sizes the stage. */
  minutes: number;
  /** A waiting stage: hatched, not solid. */
  quiet?: boolean;
  /** The stage under way now: info edge and marker. At most one. */
  now?: boolean;
};

/**
 * One person's path with real durations (v10 JourneyRibbon): each stage's width is its share of
 * the time. Short stages drop their words on screen (they stay in the accessible name and the
 * optional note). Works on the hero (`surface="hero"`) and on a page card.
 */
export function JourneyStrip({
  stages,
  formatDuration,
  label = "Movement",
  surface = "page",
  note = true,
  className,
}: {
  stages: JourneyStage[];
  /** Duration text ("2h 10m"). */
  formatDuration: (minutes: number) => string;
  /** Leads the accessible name ("Movement since ED arrival"). */
  label?: string;
  surface?: "hero" | "page";
  /** Show the "Now … · Short stages …" line under the strip. */
  note?: boolean;
  className?: string;
}) {
  const total = Math.max(
    1,
    stages.reduce((sum, stage) => sum + Math.max(0, stage.minutes), 0),
  );
  const short = stages.filter((stage) => !stage.now && stage.minutes / total < 0.1);
  const current = stages.find((stage) => stage.now);
  const summary = `${label}: ${stages.map((stage) => `${stage.label} ${formatDuration(stage.minutes)}`).join(", ")}${current ? `. Now ${current.label.toLowerCase()}.` : "."}`;
  return (
    <div className={cx(styles.journey, surface === "hero" && styles.journeyHero, className)} data-testid="wf-journey">
      <div className={styles.journeyBar} role="img" aria-label={summary}>
        {stages.map((stage) => {
          const share = Math.max(0, stage.minutes) / total;
          return (
            <div
              key={stage.id}
              className={styles.journeySeg}
              data-quiet={stage.quiet ? "true" : undefined}
              data-now={stage.now ? "true" : undefined}
              style={{ flexGrow: Math.max(0, stage.minutes), flexShrink: 1, flexBasis: 0 }}
              title={`${stage.label}, ${formatDuration(stage.minutes)}`}
            >
              {share >= 0.06 || stage.now ? formatDuration(stage.minutes) : ""}
            </div>
          );
        })}
      </div>
      <div className={styles.journeyLabels} aria-hidden="true">
        {stages.map((stage) => (
          <span key={stage.id} style={{ flexGrow: Math.max(0, stage.minutes), flexShrink: 1, flexBasis: 0 }}>
            {Math.max(0, stage.minutes) / total >= 0.09 ? stage.label : ""}
          </span>
        ))}
      </div>
      {note && (current || short.length > 0) ? (
        <span className={styles.journeyNote} aria-hidden="true">
          {current ? `Now: ${current.label} ${formatDuration(current.minutes)}` : ""}
          {current && short.length > 0 ? " · " : ""}
          {short.length > 0
            ? `Short stages: ${short.map((stage) => `${stage.label} ${formatDuration(stage.minutes)}`).join(", ")}`
            : ""}
        </span>
      ) : null}
    </div>
  );
}
