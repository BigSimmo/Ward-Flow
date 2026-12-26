"use client";

// C9 (5 Dec 2026 mock-up): the site bed manager's Home is Capacity, which had no "what needs me"
// and no "who has waited longest" above the fold. Two cards in Home's own pattern: the rows the
// desk owns (`activeTaskItems` through `inboxItemsForRole`, the same list as the header's Tasks
// badge) and the one person who has waited longest in the site's own ED. Nothing is counted again:
// every row opens the page that owns it.

import Link from "next/link";
import { useMemo } from "react";
import { ChevronRight } from "lucide-react";

import { Card, CardHead, StatusGlyph } from "@/components/wf";
import type { InboxItem } from "@/components/ward-management/ward-derivations";
import { activeTaskItems, inboxItemsForRole } from "@/components/ward-management/ward-act-now-items";
import { legalTypedEnd } from "@/components/ward-management/alerts/alerts-model";
import { admissionIdOfInboxId } from "@/components/ward-management/alerts/inbox-row-admission";
import { edArrivalElapsedMinutes, edHomeSummaries } from "@/components/ward-management/ed/ed-home-derivations";
import { useCanOpenHref } from "@/components/ward-management/shell/ward-access";
import { splitDuration, type Instant } from "@/components/ward-management/ward-clock";
import { useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { usePatientOf } from "@/components/ward-management/ward-patient-name";
import { waitingHref } from "../delays/waiting-href";
import type { SiteEdWaiting } from "./capacity-site-ed";
import styles from "./capacity-page.module.css";

const NEEDS_ROWS = 3;
const ALERTS_HREF = "/bedchart/alerts";

export function CapacityNeedsMe({ now, edWaiting }: { now: Instant; edWaiting: SiteEdWaiting | null }) {
  const state = useWardFlowSelect(
    "movements",
    "units",
    "configuration",
    "inboxSnoozes",
    "admissions",
    "patients",
    "referrals",
    "supportNotifications",
    "plannedAdmissions",
    "broadcastAlerts",
    "leaveBeds",
  );
  const patientOf = usePatientOf();
  const canOpen = useCanOpenHref();
  const { movements, configuration } = state;

  const mine = useMemo(
    () =>
      inboxItemsForRole(
        activeTaskItems({ ...state, stuckHandoverMinutes: configuration.transportBookedTargetMinutes }, now),
        "bed_manager",
      ),
    [state, configuration.transportBookedTargetMinutes, now],
  );
  // REG-85 (Josh, 26 Dec 2026): act now (red) first, then the most overdue; a row with no due time keeps its place last.
  const ranked = useMemo(
    () =>
      [...mine].sort(
        (a, b) =>
          Number(b.tone === "danger") - Number(a.tone === "danger") ||
          (a.dueAt ?? Number.MAX_SAFE_INTEGER) - (b.dueAt ?? Number.MAX_SAFE_INTEGER),
      ),
    [mine],
  );
  const shown = ranked.slice(0, NEEDS_ROWS);
  const longest = useMemo(() => {
    if (edWaiting?.edId === undefined) return undefined;
    const summary = edHomeSummaries(movements, now, configuration.edAccessTargetMinutes).find(
      (candidate) => candidate.ed.id === edWaiting.edId,
    );
    let best: { movementId: string; minutes: number } | undefined;
    for (const movement of summary?.open ?? []) {
      const minutes = edArrivalElapsedMinutes(movement, now);
      if (minutes !== undefined && (best === undefined || minutes > best.minutes)) {
        best = { movementId: movement.id, minutes };
      }
    }
    return best;
  }, [edWaiting, movements, now, configuration.edAccessTargetMinutes]);
  const longestMovement = longest ? movements.find((m) => m.id === longest.movementId) : undefined;
  const longestHref = longest ? `/bedchart/movements/${longest.movementId}` : undefined;
  const waitingLink = waitingHref(undefined, edWaiting?.edId);

  return (
    <div className={styles.needsMe} data-testid="capacity-needs-me">
      <Card aria-labelledby="capacity-needs-me-title" data-testid="capacity-needs-you-card">
        <CardHead
          id="capacity-needs-me-title"
          title={
            <span className={styles.countTitle}>
              <b className={styles.countN}>{ranked.length}</b> Needs you
            </span>
          }
        />
        {shown.length === 0 ? (
          <p className={styles.railEmpty}>Nothing is waiting on this desk.</p>
        ) : (
          <ul className={styles.railRows}>
            {shown.map((item) => {
              const href = item.href ?? (item.movementId ? `/bedchart/movements/${item.movementId}` : undefined);
              // REG-84: an absence or leave row names a ward stay, not a bed move, as Alerts and Home read it.
              const stayId = item.admissionId ?? admissionIdOfInboxId(item.id);
              const stay = stayId ? state.admissions.find((row) => row.id === stayId) : undefined;
              const person = item.movementId
                ? patientOf({ movementId: item.movementId })
                : stay
                  ? patientOf(stay)
                  : undefined;
              const body = (
                <>
                  <span className={styles.railRowMain}>
                    <span className={styles.railName}>
                      {item.tone === "danger" ? <StatusGlyph tone="danger" /> : null}
                      {item.title}
                    </span>
                    <span className={styles.railSub}>
                      {person?.patient ? `${person.formalName} · ` : ""}
                      {detailWithoutLate(item)}
                    </span>
                  </span>
                  <span className={styles.railRowEnd}>
                    {/* A legal time stays as typed in the line, never counted (D-93). */}
                    {item.dueAt !== undefined && item.dueAt < now && legalTypedEnd(item) === undefined ? (
                      <span className={styles.railDue} data-late="">
                        {splitDuration(now - item.dueAt)} overdue
                      </span>
                    ) : null}
                    {href ? <ChevronRight size={14} strokeWidth={1.75} aria-hidden="true" /> : null}
                  </span>
                </>
              );
              return (
                <li key={item.id} data-testid="capacity-needs-you-row">
                  {href && canOpen(href) ? (
                    <Link href={href} className={styles.railRow}>
                      {body}
                    </Link>
                  ) : (
                    <span className={styles.railRow}>{body}</span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {canOpen(ALERTS_HREF) ? (
          <Link href={ALERTS_HREF} className={styles.railFoot}>
            {ranked.length > shown.length ? `${ranked.length - shown.length} more · Alerts` : "All alerts"}
            <ChevronRight size={14} strokeWidth={1.75} aria-hidden="true" />
          </Link>
        ) : null}
      </Card>

      <Card aria-labelledby="capacity-longest-title" data-testid="capacity-longest-card">
        <CardHead
          id="capacity-longest-title"
          title={<span className={styles.countTitle}>Waited longest</span>}
          meta={edWaiting ? `in ${edWaiting.short}` : undefined}
        />
        {longest && longestMovement && longestHref ? (
          <>
            <ul className={styles.railRows}>
              <li data-testid="capacity-longest-row">
                {canOpen(longestHref) ? (
                  <Link href={longestHref} className={styles.railRow}>
                    <LongestBody
                      name={patientOf(longestMovement).formalName}
                      ed={edWaiting?.short}
                      minutes={longest.minutes}
                    />
                  </Link>
                ) : (
                  <span className={styles.railRow}>
                    <LongestBody
                      name={patientOf(longestMovement).formalName}
                      ed={edWaiting?.short}
                      minutes={longest.minutes}
                    />
                  </span>
                )}
              </li>
            </ul>
            {canOpen(waitingLink) ? (
              <Link href={waitingLink} className={styles.railFoot}>
                {edWaiting && edWaiting.waiting > 1 ? `${edWaiting.waiting - 1} more waiting · Waiting` : "Waiting"}
                <ChevronRight size={14} strokeWidth={1.75} aria-hidden="true" />
              </Link>
            ) : null}
          </>
        ) : (
          <p className={styles.railEmpty}>Nobody is waiting in the site&apos;s ED for a bed.</p>
        )}
      </Card>
    </div>
  );
}

/** REG-85: the overdue time is said once, at the end of the row, and a row names its person, never a journey id. */
function detailWithoutLate(item: InboxItem): string {
  return item.detail
    .split(" · ")
    .filter((part) => part !== item.movementId && !/^\d[^·]* overdue$/u.test(part))
    .join(" · ");
}

function LongestBody({ name, ed, minutes }: { name: string; ed?: string; minutes: number }) {
  return (
    <>
      <span className={styles.railRowMain}>
        <span className={styles.railName}>{name}</span>
        <span className={styles.railSub}>Waiting in {ed} for an inpatient bed</span>
      </span>
      <span className={styles.railRowEnd}>
        {/* Clinical sitting 26 Dec 2026, Q15: a wait carries no colour. */}
        <span className={styles.railDue}>{splitDuration(minutes)} in ED</span>
        <ChevronRight size={14} strokeWidth={1.75} aria-hidden="true" />
      </span>
    </>
  );
}
