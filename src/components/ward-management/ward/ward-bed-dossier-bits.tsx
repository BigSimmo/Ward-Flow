"use client";

import { whyNotLeavingWord } from "@/components/ward-management/ward-why-not-leaving";
import { leaveTimeLabel, leaveTimeWords } from "@/components/ward-management/ward-model-leave";
import Link from "next/link";
import type { ReactNode, RefObject } from "react";
import { ChevronDown } from "lucide-react";

import { leaveStateWord, NOT_BACK_FROM_LEAVE, type BedItem } from "./ward-bed-tone";
import { Button, ChipGroup, FilterChip, Menu, StatusGlyph, buttonClass, cx, type WfTone } from "@/components/wf";

import { NEXT_FORM_TO_RECORD } from "@/components/ward-management/ward-legal-form-progression";
import styles from "./ward-bed-dossier-drawer.module.css";
import { useOptionalRouter } from "./ward-screen-helpers";

/** Shortens "Form 6A Involuntary inpatient" to "Form 6A" for the fact tile; the full label stays in Overview. */
export function shortLegal(label: string | undefined): string {
  if (!label) return "Not recorded";
  // WT-03, D-170 item 1: "Next form to record (On Form 1A at arrival)" keeps its prompt on the tile.
  if (label.startsWith(`${NEXT_FORM_TO_RECORD} (`)) return NEXT_FORM_TO_RECORD;
  // Redesign: the tile keeps one short line, so a community treatment order reads "CTO" (full words in Overview).
  if (label.startsWith("Community treatment order")) return "CTO";
  return label.startsWith("Form ") ? label.split(" ").slice(0, 2).join(" ") : label;
}

/** The patient page's "statuses differ" warning, under the Legal fact it qualifies (D-210 ruling 5). */
export function LegalDiffersLine({ bed }: { bed: BedItem | null | undefined }) {
  if (!bed?.legalDiffers) return null;
  return (
    <p className={styles.heroWhy} data-testid="bed-record-legal-differs">
      <StatusGlyph tone="warning" />
      <span>{bed.legalDiffers.words}</span>
    </p>
  );
}

export function Row({ label, children, wide = false }: { label: string; children: ReactNode; wide?: boolean }) {
  return (
    <>
      <dt className={styles.kvDt}>{label}</dt>
      <dd className={cx(styles.kvDd, wide && styles.kvWide)}>{children}</dd>
    </>
  );
}

export function FactTile({ label, value, tone }: { label: string; value: string; tone?: WfTone | null }) {
  return (
    <div className={styles.fact}>
      <span className={styles.factLabel}>{label}</span>
      <b className={styles.factValue} title={value}>
        {tone ? <StatusGlyph tone={tone} /> : null}
        <span className={styles.ell}>{value}</span>
      </b>
    </div>
  );
}

/**
 * WH1 (Josh, 3 Nov 2026): a pick one list drawn as kit chips in place of a browser drop-down. The
 * chosen chip is pressed; pressing it again keeps it, so there is always one answer. The group is
 * focused through `groupRef` when an editor opens on it.
 */
export function ChoiceChips<T extends string>({
  label,
  items,
  value,
  onChange,
  testId,
  groupRef,
  className,
  labelledBy,
}: {
  label: string;
  items: readonly { id: T; label: string }[];
  value: T | "";
  onChange: (id: T) => void;
  testId?: string;
  groupRef?: RefObject<HTMLDivElement | null>;
  className?: string;
  /** The id of a visible label that names the group; it wins over `label`. */
  labelledBy?: string;
}) {
  return (
    <div ref={groupRef} className={cx(styles.choice, className)} data-testid={testId} data-value={value}>
      <ChipGroup label={label} labelledBy={labelledBy}>
        {items.map((item) => (
          <FilterChip
            key={item.id}
            pressed={item.id === value}
            onPressedChange={() => {
              if (item.id !== value) onChange(item.id);
            }}
          >
            {item.label}
          </FilterChip>
        ))}
      </ChipGroup>
    </div>
  );
}

/** Focuses the pressed chip in a `ChoiceChips` group, or its first chip when none is pressed. */
export function focusChoice(group: HTMLDivElement | null) {
  const target =
    group?.querySelector<HTMLButtonElement>('button[aria-pressed="true"]') ?? group?.querySelector("button");
  target?.focus();
}

/** One stay, as the hero's step track reads it: on the ward, a date set, confirmed, left. */
export function StaySteps({ steps, current }: { steps: readonly string[]; current: number }) {
  return (
    <ol className={styles.steps} aria-label="Plan to leave steps" data-testid="bed-record-steps">
      {steps.map((label, index) => (
        <li
          key={label}
          data-state={index < current ? "done" : index === current ? "now" : "next"}
          aria-current={index === current ? "step" : undefined}
        >
          <span className={styles.stepDot} aria-hidden="true" />
          <span className={styles.stepLabel}>{label}</span>
        </li>
      ))}
    </ol>
  );
}

/** One step the bed record offers, in the order the More list shows them. */
export type BedAction = {
  id: "leave" | "start-leave" | "record-return" | "plan" | "blocker" | "ed" | "move" | "referral" | "full-referral";
  label: string;
  onAction?: () => void;
  href?: string;
  disabledReason?: string;
  describedBy?: string;
  expanded?: boolean;
  testId?: string;
  /** One bed record (batch 3, A): kept out of More beside the main step ("Mark them back" while away). */
  out?: boolean;
};

/**
 * Redesign (review notes): which step is the filled one follows the stay, as the phone sheet
 * already did (A1-13). Held up means Update blocker; away at an ED means Mark them back; due out or
 * past the ward's own date means Record that they have left. A settled stay has no filled step.
 */
export function mainActionId(bedItem: BedItem | undefined, isOccupied: boolean): BedAction["id"] | null {
  if (!isOccupied || !bedItem?.admissionId) return null;
  if (bedItem.blockReason) return "blocker";
  if (bedItem.awayAtEdHours != null) return "ed";
  const leaving = bedItem.dischargeConfirmed === true || (bedItem.expectedDays != null && bedItem.expectedDays <= 0);
  if (leaving || bedItem.pastDate) return "leave";
  // WH1 appraisal: a stay with no plan to leave has one obvious next step, setting the date.
  return hasNoLeavingDate(bedItem) ? "plan" : null;
}

/** No expected discharge recorded for this stay. */
export function hasNoLeavingDate(bedItem: BedItem): boolean {
  return bedItem.expectedDays == null && !bedItem.expectedDischargeLabel;
}

/**
 * Redesign: one filled step, one plain step, and the rest under More. Every step does what it does
 * today. Patient page moves up beside the name.
 */
export function BedActions({
  actions,
  mainId,
  phone = false,
  band = false,
  link,
  compact = false,
  linkItem,
}: {
  actions: BedAction[];
  mainId: BedAction["id"] | null;
  phone?: boolean;
  /** Audit four #31: the record's quiet Patient page link, on the band's second line before More. */
  link?: ReactNode;
  /** WH1: in the drawer's foot band, the filled step full width above the others (light kit foot, 6 Nov 2026). */
  band?: boolean;
  /** D-443 (V5-14): the phone sheet's foot is one row, the main step and More; every other step is in More. */
  compact?: boolean;
  /** With `compact`, the Patient page entry in More (the roomy foot draws it as `link`). */
  linkItem?: { label: string; href: string };
}) {
  const router = useOptionalRouter();
  // D-443: with no step marked for this stay, the first step on offer leads (plain, not filled).
  const found = actions.find((action) => action.id === mainId);
  const lead = compact ? (actions.find((action) => !action.href && !action.disabledReason) ?? actions[0]) : undefined;
  const main = found ?? lead;
  const rest = actions.filter((action) => action !== main);
  // One bed record (batch 3, A): the plain step is "Record hold-up" whenever the stay has one, so the
  // row reads main step, hold-up, More; a step marked `out` ("Mark them back") also stays in the row.
  const second = compact
    ? undefined
    : (rest.find((action) => action.id === "blocker") ?? rest.find((action) => !action.href));
  const outs = compact ? [] : rest.filter((action) => action !== second && action.out === true && !action.href);
  const more: Array<Pick<BedAction, "id" | "label" | "onAction" | "href" | "disabledReason">> = rest.filter(
    (action) => action !== second && !outs.includes(action),
  );
  if (compact && linkItem)
    more.push({ id: "patient-page" as BedAction["id"], label: linkItem.label, href: linkItem.href });
  const size = band ? "md" : "lg";
  const plain = "sec";
  const draw = (action: BedAction, variant: "pri" | "sec" | "onHero", className?: string) =>
    action.href ? (
      <Link
        key={action.id}
        className={buttonClass({ variant, size, className: cx(styles.pill, className) })}
        href={action.href}
        data-testid={action.testId}
      >
        {action.label}
      </Link>
    ) : (
      <Button
        key={action.id}
        variant={variant}
        size={size}
        className={cx(styles.pill, className)}
        disabledReason={action.disabledReason}
        aria-describedby={action.describedBy}
        aria-expanded={action.expanded}
        data-testid={action.testId}
        onClick={action.onAction}
      >
        {action.label}
      </Button>
    );
  const menu =
    more.length > 0 ? (
      <Menu
        label="More bed steps"
        align={phone || band ? "end" : "start"}
        items={more.map((action) => ({
          id: action.id,
          label: action.label,
          disabled: action.disabledReason !== undefined,
          meta: action.disabledReason,
          onSelect: () => {
            if (action.href) {
              if (router) router.push(action.href);
              else window.location.assign(action.href);
            } else action.onAction?.();
          },
        }))}
        trigger={(props) => (
          <Button {...props} variant={plain} size={size} iconEnd={ChevronDown} className={styles.pill}>
            More
          </Button>
        )}
      />
    ) : null;
  if (band && compact) {
    return (
      <div className={styles.bandActions} data-testid="bed-record-actions">
        <div className={styles.bandRow}>
          {main ? draw(main, "pri", styles.bandLead) : null}
          {menu}
        </div>
      </div>
    );
  }
  if (band) {
    return (
      <div className={styles.bandActions} data-testid="bed-record-actions">
        {main ? draw(main, "pri", styles.bandMain) : null}
        {second || menu || link ? (
          <div className={styles.bandRow}>
            {/* Gate r10 (2 upgrade 8): with no filled step above, the hold-up step leads the row and
                takes the spare width. */}
            {second ? draw(second, plain, main ? undefined : styles.bandLead) : null}
            {outs.map((action) => draw(action, plain))}
            {link}
            {menu}
          </div>
        ) : null}
      </div>
    );
  }
  return (
    <div className={cx(styles.actions, phone && styles.actionsPhone)} data-testid="bed-record-actions">
      {main ? draw(main, "pri") : null}
      {second ? draw(second, plain) : null}
      {outs.map((action) => draw(action, plain))}
      {menu}
    </div>
  );
}

/**
 * Redesign (review notes): why the person has not left yet, from what the ward has recorded, with
 * one short word for the hero's pill. Nothing here is worked out from a legal time.
 */
export function stayStatus(
  bedItem: BedItem | undefined,
  /** FE-40 (D-763): the reason on the clinically ready record, shown read only. */
  readyDelayReason?: string | null,
): { tone: WfTone; word: string; text: string } | null {
  if (!bedItem?.admissionId) return null;
  // Item 161: a bed held for leave says so here, as its tile does, with when they are due back.
  if (bedItem.leaveBack)
    return bedItem.leaveBack.absentWithoutLeave
      ? {
          tone: "danger",
          word: "Absent",
          text: `${leaveStateWord(bedItem)}. ${
            bedItem.leaveBack.absentSince
              ? `Since ${bedItem.leaveBack.absentSince}`
              : `${leaveTimeLabel(bedItem.leaveBack)} ${bedItem.leaveBack.dueBack}`
          }.`,
        }
      : bedItem.leaveBack.returnPassed
        ? // Live ward desk review (20 Dec 2026): the Tools > Due back rule, words only (D-93).
          {
            tone: bedItem.leaveBack.onOrder ? "danger" : "warning",
            word: NOT_BACK_FROM_LEAVE,
            text: `Return time has passed. ${leaveTimeLabel(bedItem.leaveBack)} ${bedItem.leaveBack.dueBack}. No return recorded.`,
          }
        : {
            tone: "neutral",
            word: "On leave",
            text: `On leave, ${leaveTimeWords(bedItem.leaveBack, bedItem.leaveBack.dueBack)}.`,
          };
  if (bedItem.blockReason)
    return { tone: "danger", word: "Held up", text: `Held up: ${whyNotLeavingWord(bedItem.blockReason)}.` };
  if (bedItem.awayAtEdHours != null)
    return {
      tone: "warning",
      word: "At an ED",
      text: `Away at an ED for ${bedItem.awayAtEdHours} h.`,
    };
  // Redesign: the date is on the Going out fact and in Leaving; the line gives the reason only.
  // FE-40 (D-763): a recorded reason is read before this line may say that there is none.
  if (bedItem.pastDate)
    return {
      tone: "warning",
      word: "Past date",
      text: bedItem.dischargeBarrier
        ? `Long-stay reason: ${bedItem.dischargeBarrier}.`
        : readyDelayReason
          ? `Clinically ready, waiting on ${readyDelayReason}.`
          : "Nothing is recorded as holding them up.",
    };
  if (bedItem.dischargeBarrier)
    return { tone: "warning", word: "Long stay", text: `Long-stay reason: ${bedItem.dischargeBarrier}.` };
  if (bedItem.status === "incoming") return { tone: "neutral", word: "Arriving", text: "Not on the ward yet." };
  if (bedItem.dischargeConfirmed === true || (bedItem.expectedDays != null && bedItem.expectedDays <= 0))
    return { tone: "info", word: "Discharge due", text: "Due to leave." };
  if (bedItem.expectedDays != null)
    return {
      tone: "neutral",
      word: "On the ward",
      text: `Due to leave ${bedItem.expectedDays === 1 ? "tomorrow" : `in ${bedItem.expectedDays} days`}.`,
    };
  // A stay with no plan to leave says what to do, not that nothing is known.
  if (hasNoLeavingDate(bedItem)) return { tone: "neutral", word: "On the ward", text: "No leaving date yet." };
  return { tone: "neutral", word: "On the ward", text: "Not due to leave yet." };
}

/** The phone sheet's notice: why the person has not left yet, as the desktop hero's line says it. */
export function NotLeftNotice({
  bedItem,
  isOccupied,
  readyDelayReason,
}: {
  bedItem: BedItem | undefined;
  isOccupied: boolean;
  readyDelayReason?: string | null;
}) {
  const status = isOccupied ? stayStatus(bedItem, readyDelayReason) : null;
  if (!status) return null;
  return (
    <p className={styles.notLeft} data-tone={status.tone} data-testid="bed-record-not-left">
      <StatusGlyph tone={status.tone} />
      <span>
        <b>Held-up reason. </b>
        {status.text}
      </span>
    </p>
  );
}
