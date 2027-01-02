"use client";

// The alert chosen in Home's My list, shown inside the placement drawer under the patient's name
// (H8, approved by Josh 3 Nov 2026). It replaced the separate "Chosen alert" card above Placement:
// one tinted block with the reason, the detail, how long ago and who owns it when that is not you.

import { alertDetail, legalTypedEnd, minutesText, namedWait } from "@/components/ward-management/alerts/alerts-model";
import { ownerShort, useQueueEntryTone, type QueueEntry } from "@/components/ward-management/alerts/alerts-queue";
import { typedTimeLine } from "@/components/ward-management/ward-legal-time-as-typed";
import type { Instant } from "@/components/ward-management/ward-clock";
import { useOptionalWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { StatusGlyph } from "@/components/wf";

import p from "./home-placement-drawer.module.css";

export function ChosenAlertCard({ entry, now }: { entry: QueueEntry; now: Instant }) {
  const dayZero = useOptionalWardFlowSelect("dayZero")?.dayZero;
  // A passed legal form shows its typed time, never an age since it (legal times only as typed).
  const legalEnded = legalTypedEnd(entry.item);
  const wait = namedWait(entry.item, now);
  const age =
    legalEnded !== undefined
      ? typedTimeLine(legalEnded, now, dayZero)
      : wait
        ? [wait.age, wait.note].filter(Boolean).join(" ")
        : entry.raised === undefined
          ? "Time not recorded"
          : `${minutesText(Math.max(0, now - entry.raised))} ago`;
  const owner = entry.mine || entry.owner === "Bed coordinator" ? undefined : `Owned by ${ownerShort(entry.owner)}`;
  // D-562 item 3: as the row in My list.
  const tone = useQueueEntryTone(entry, now);
  return (
    <section className={p.alert} data-tone={tone} aria-label="Chosen alert" data-testid="home-chosen-alert">
      <StatusGlyph tone={tone} size={9} />
      <div className={p.alertText}>
        <p className={p.alertTitle}>{entry.item.title}</p>
        {/* Appraisal, 3 Nov 2026: two lines, not three. The kind label only restated the title, so the
            detail, how long ago and the owner share one line. */}
        <p className={p.alertDetail}>
          {alertDetail(entry.item)}
          <span className={p.alertMeta}>{[age, owner].filter(Boolean).map((part) => ` · ${part}`)}</span>
        </p>
      </div>
    </section>
  );
}
