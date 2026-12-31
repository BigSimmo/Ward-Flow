import { formatInstantWithDay, type Instant, isTimePassed } from "@/components/ward-management/ward-clock";
import { groupOf, handoverSignedBefore, wardIsStale, type HandoverRow, type HandoverWard } from "./handover-model";
import type { WardFlowRole } from "@/components/ward-management/ward-flow-roles";
import type { SignOffCheck } from "./handover-panels";
import { isBedCountStale } from "@/components/ward-management/ward-clinical-values";

/**
 * The sign-off checklist, shared by the side panel and the sign-off bar so the two never disagree.
 * `onCheckBeds` is left out on the phone, which keeps its own Beds tab and has no print sheet.
 */
export function handoverSignOffChecks({
  rows,
  watching = 0,
  watchedActNow = 0,
  wards,
  now,
  cutoff,
  dueCount,
  preparedAt,
  meetings,
  onCheckBeds,
  onPrint,
  onStartMeeting,
  printable = true,
}: {
  rows: readonly HandoverRow[];
  /** Q7 (26 Dec 2026): how many people the sheet lists under Needs watching. */
  watching?: number;
  /** MR-07: people in red under Needs watching who have no Act now row. */
  watchedActNow?: number;
  wards: readonly HandoverWard[];
  now: Instant;
  cutoff: Instant;
  dueCount: number;
  preparedAt: Instant | null;
  meetings: readonly { at: Instant; minutes: number }[];
  onCheckBeds?: () => void;
  /** Audit three #29: the unmet print and meeting items carry their own step. */
  onPrint?: () => void;
  onStartMeeting?: () => void;
  /** Gate r10 (call 12): false on the phone, which has no print step, so the unmet print row is left off. */
  printable?: boolean;
}): SignOffCheck[] {
  // Audit S-31: a ward is stale on the sign-off when either its feed or its ward-confirmed count is
  // past that figure's own limit, the rule the Wards page counts by (allocatable), so sign-off can
  // never say every feed is current while Wards shows a stale ward.
  const staleWards = wards.filter(
    (ward) => wardIsStale(ward, now) || isBedCountStale(ward.unit.empty.confirmedAt, now),
  );
  const actRows = rows.filter((row) => groupOf(row, now, cutoff) === "act");
  // Flagged urgent rows need an owner too; they are counted on their own line.
  const urgentRows = rows.filter((row) => groupOf(row, now, cutoff) === "urg");
  const actOwnedRows = [...actRows, ...urgentRows];
  const actOwned = actOwnedRows.every((row) => row.owner !== "No owner recorded");
  // A flagged urgent row left off Alerts' act-now list (snoozed there) can still be past its time.
  const actPassed = actOwnedRows.filter(
    (row) => isTimePassed(row.pullExpiresAt, now) || isTimePassed(row.formDueAt, now),
  ).length;
  return [
    {
      id: "act",
      // A4-27 (audit round 2): an act-now row whose bed pull or form time has passed is not settled,
      // whoever owns it, so the tick stays open until that time is dealt with.
      done: actOwned && actPassed === 0,
      text: `${actRows.length + watchedActNow} act now${urgentRows.length > 0 ? ` and ${urgentRows.length} flagged urgent` : ""}, ${actPassed > 0 ? `${actPassed} past ${actPassed === 1 ? "its" : "their"} time` : !actOwned ? "some have no owner" : watchedActNow > 0 ? `${watchedActNow} under Needs watching` : actOwnedRows.length === 0 ? "nothing to act on now" : "each has an owner"}`,
    },
    ...(watching > 0
      ? [{ id: "watch", done: true, text: `${watching} ${watching === 1 ? "needs" : "need"} watching, listed first` }]
      : []),
    { id: "due", done: true, text: `${dueCount} due by ${formatInstantWithDay(cutoff, now)} listed` },
    staleWards.length
      ? {
          id: "feeds",
          done: false,
          text:
            staleWards.length === 1
              ? `${staleWards[0]!.name} counts are stale`
              : `${staleWards.length} wards with stale counts: ${staleWards.map((ward) => ward.name).join(", ")}`,
          // Audit four item 102: the coordinator asking wards is "Check counts" (glossary).
          action: onCheckBeds ? { label: "Check counts", onClick: onCheckBeds } : undefined,
        }
      : { id: "feeds", done: true, text: "Every ward feed is current" },
    ...(preparedAt !== null
      ? [{ id: "print", done: true, text: `Copy prepared for printing ${formatInstantWithDay(preparedAt, now)}` }]
      : printable
        ? [
            {
              id: "print",
              done: false,
              optional: true as const,
              text: "No copy prepared for printing yet",
              action: onPrint ? { label: "Print handover", onClick: onPrint } : undefined,
            },
          ]
        : []),
    meetings.length
      ? { id: "meet", done: true, text: `Meeting timed, ${meetings[0]!.minutes} min` }
      : {
          id: "meet",
          done: false,
          optional: true as const,
          text: "Meeting not timed",
          action: onStartMeeting ? { label: "Start meeting timer", onClick: onStartMeeting } : undefined,
        },
  ];
}

/**
 * Decision 41 (Josh, 31 Oct 2026): this sheet's sign-off. Given a ward, only that ward's sign-off
 * counts; a wider sheet counts only sign-offs that name no ward, so one ward's sign-off never marks
 * another sheet signed. Returns the time and role of the latest one before the handover at `shiftAt`.
 */
export function sheetSignOff(
  signOffs: readonly { at: Instant; by: WardFlowRole; unitId?: string }[],
  shiftAt: Instant,
  unitId: string | undefined,
): { signedAt: Instant | null; signedBy: WardFlowRole | null } {
  const own = signOffs.filter((record) => record.unitId === unitId);
  const signedAt = handoverSignedBefore(own, shiftAt);
  const signedBy = signedAt === null ? null : ([...own].reverse().find((record) => record.at === signedAt)?.by ?? null);
  return { signedAt, signedBy };
}
