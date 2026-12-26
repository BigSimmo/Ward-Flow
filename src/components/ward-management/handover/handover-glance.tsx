"use client";

import { Check, ChevronDown, Users } from "lucide-react";

import { formatInstantWithDay, type Instant } from "@/components/ward-management/ward-clock";
import { Quiet, Icon, Menu, SrOnly, cx, heroChipClassName, type SinceItem } from "@/components/wf";

import { useWardFigures } from "./handover-desk";
import { HANDOVER_SHIFTS, handoverAt, type HandoverShiftId } from "./handover-model";
import { HandoverMeetingTimer } from "./handover-sheet-parts";
import styles from "./handover-refined.module.css";

/**
 * The Act now figure's words. Audit 24-4 decision 5 (Josh, 24 Oct 2026): Act now counts people (one
 * row per journey), Alerts counts alerts; one person can carry two, and some alerts have no journey.
 * The spoken name gives both, so the two screens are never read as disagreeing (NA2-01). An alert
 * with no journey counts only on the whole network, where nothing is scoped out.
 */
export function actNowLabel(
  people: number,
  items: readonly { movementId?: string }[],
  rows: readonly { movement: { id: string } }[],
  network: boolean,
) {
  const inScope = new Set(rows.map((row) => row.movement.id));
  const alerts = items.filter((item) => (item.movementId ? inScope.has(item.movementId) : network)).length;
  return (
    <>
      act now
      <SrOnly>{` (${people} ${people === 1 ? "person" : "people"}, ${alerts} ${alerts === 1 ? "alert" : "alerts"})`}</SrOnly>
    </>
  );
}

/**
 * Page tops (Josh, 9 Nov 2026): the handover's one quiet "Since 07:00" line at the foot of the top,
 * the admitted and discharged figures the phone shows. An ED desk holds no ward, so it reads who
 * signs off instead. Replaces the at-a-glance strip and the five count pills (round 5, 1 Nov 2026).
 */
export function HandoverSinceLine({
  since,
  items,
  signOffNote,
  onOpen,
}: {
  /** The previous handover's clock ("07:00"). */
  since: string;
  items: readonly SinceItem[];
  /** For a desk that does not sign off, who does (or when it was signed). */
  signOffNote?: string | null;
  /** Phone: the line opens everything that changed since, in a sheet. */
  onOpen?: () => void;
}) {
  // A one-ward desk's own figures come before the line.
  const ward = useWardFigures();
  const shown = items.filter((item) => item.id === "admitted" || item.id === "discharged");
  if (shown.length === 0 && !signOffNote) return null;
  const Tag = onOpen ? "button" : "p";
  const line = (
    <Tag
      className={styles.sinceLine}
      data-testid={onOpen ? "ward-handover-phone-since" : "ward-handover-since-line"}
      {...(onOpen ? { type: "button" as const, "aria-haspopup": "dialog" as const, onClick: onOpen } : {})}
    >
      {shown.length > 0 ? (
        <>
          Since {since}:{" "}
          {shown.map((item, index) => (
            <span key={item.id}>
              {index ? " · " : ""}
              <b>
                <Quiet>{item.value}</Quiet>
              </b>{" "}
              {item.word}
            </span>
          ))}
        </>
      ) : (
        <span data-testid="ward-handover-sign-off-note">{signOffNote}</span>
      )}
    </Tag>
  );
  if (!ward) return line;
  return (
    <div className={styles.wardLines}>
      <p className={styles.sinceLine} data-testid="ward-handover-ward-figures">
        On the ward: <b>{ward.pastDate}</b> past date · <b>{ward.onLeave}</b> on leave
      </p>
      {line}
    </div>
  );
}

export function HandoverShiftMenu({
  shift,
  now,
  label,
  onChange,
}: {
  shift: HandoverShiftId;
  now: Instant;
  /** The handover's clock and words ("15:00", "Day to evening"): the clock in mono, the words in sans. */
  label: { clock: string; words: string };
  onChange: (shift: HandoverShiftId) => void;
}) {
  return (
    <span className={styles.shiftWrap}>
      <span className={styles.shiftFor} aria-hidden="true">
        Handover for
      </span>
      <Menu
        label="Which handover"
        align="end"
        items={HANDOVER_SHIFTS.map((option) => ({
          id: option.id,
          label: `${formatInstantWithDay(handoverAt(option.id, now), now)} ${option.label}`,
          checked: shift === option.id,
          checkable: "radio" as const,
          onSelect: () => onChange(option.id),
        }))}
        trigger={(props) => (
          // Page tops (Josh, 9 Nov 2026): the hero's pill, as the Live pill sits on other pages.
          <button {...props} type="button" className={styles.shiftPill} data-testid="ward-handover-shift">
            {/* The visible "Handover for" sits outside the pill; screen readers hear it here, so the name keeps the visible text. */}
            <SrOnly>Handover for </SrOnly>
            <span className={styles.shiftClock}>{label.clock}</span>
            <span>{label.words}</span>
            <Icon icon={ChevronDown} size={14} />
          </button>
        )}
      />
    </span>
  );
}

/** The top's Sign off chip. CB-3: the spoken name starts with the face ("Sign off 1/5") and says what it counts. */
export function HandoverSignOffChip({
  done,
  total,
  signed,
  main = false,
  onClick,
}: {
  done: number;
  total: number;
  /** "10:42" once signed, or null. */
  signed: string | null;
  /** The top's one bright button. Off while an overdue reply holds that place. */
  main?: boolean;
  onClick: () => void;
}) {
  const open = Math.max(0, total - done);
  return (
    <button
      type="button"
      className={cx(heroChipClassName, main && signed === null && styles.signMain)}
      onClick={onClick}
      data-testid="ward-handover-hero-sign-off"
      // Audit four item 20: "Sign off · 4 open", never "1/5", which read like a gate. Signing is never
      // blocked by an open check; the count only says how many are left to look at. The name keeps the
      // visible "4 open" in one run (axe label-content-name-mismatch).
      aria-label={
        signed === null
          ? open > 0
            ? `Sign off, ${open} open ${open === 1 ? "check" : "checks"}`
            : "Sign off"
          : undefined
      }
    >
      <Check size={16} strokeWidth={1.75} aria-hidden="true" />
      {signed === null ? "Sign off" : `Signed ${signed}`}{" "}
      {signed === null && open > 0 ? <b className={styles.signCount}>{`${open} open`}</b> : null}
    </button>
  );
}

/**
 * The top's meeting chip. While running it reads the board-clock length History will record ("Stop
 * 3 min", CC-6), so it moves with the board clock and never runs a real-seconds timer of its own.
 */
export function HandoverMeetingChip({
  startedAt,
  now,
  onClick,
}: {
  startedAt: Instant | null;
  now: Instant;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={heroChipClassName}
      aria-pressed={startedAt !== null}
      onClick={onClick}
      data-testid="ward-handover-meeting"
    >
      <Users size={16} strokeWidth={1.75} aria-hidden="true" />
      {startedAt !== null ? <HandoverMeetingTimer startedAt={startedAt} now={now} /> : "Meeting timer"}
    </button>
  );
}
