"use client";

// The Alerts screen's parts beside the queue. AL2 (Josh, 3 Nov 2026): the notices sit in Open, what
// this desk acted on and the notices already read sit in Cleared, and the live and past broadcasts
// sit in Broadcasts. Moved out of `alerts-screen.tsx` to keep it under the line cap; the screen keeps
// the state and the acts they call.
import { CheckCheck, Radio } from "lucide-react";
import { useState, type ReactNode } from "react";

import { EmptyState, StatusGlyph, TabPanel, cx } from "@/components/wf";
import { formatInstantWithDay, type Instant } from "@/components/ward-management/ward-clock";
import { WARD_FLOW_ROLE_LABELS } from "@/components/ward-management/ward-flow-roles";
import type { useWardRaise } from "@/components/ward-management/ward-flow-raise";
import type { TrackAlertCommand } from "./use-alert-command-feedback";
import type { WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { withUmrnInPlaceOfMovementIds } from "@/components/ward-management/ward-patient-resolver";

import { groupNotices } from "./alerts-model";
import { type BroadcastAlert, type getActiveBroadcastAlert } from "./ward-broadcast-model";
import { directiveAcknowledgeDesk, isAlertLive } from "./global-alert-view";
import { useRoleGate } from "@/components/ward-management/ward-role-gate";
import { usePermitFor } from "@/components/ward-management/shell/use-permit";
import type { Change } from "@/components/ward-management/ward-permit";
import { useEffectiveWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { PullNowCard } from "./global-alert-panels";
import { GroupHead } from "./alerts-queue";
import { AlertsRemindersGroup } from "./alerts-reminders-group";
import { AlertsWeeklyReportGroup } from "./alerts-weekly-report-group";
export { useDueReminderCount } from "./alerts-reminders-group";
import type { HistoryEntry } from "./alerts-history";
import { AddUnitsDialog, addableGroups } from "./broadcast-add-units";
import { BroadcastLiveCard, EarlierBroadcasts } from "./broadcast-live-card";
import styles from "./alerts.module.css";
import tab from "./broadcast-tab.module.css";

/** Broadcasts, at the top: Pull now and the live broadcast with its action bar; nothing when none is live. */
export function AlertsLiveBroadcasts({
  livePullNows,
  handleStandDown,
  activeBroadcast,
  broadcastAcks,
  units,
  now,
  track,
  raise,
  deskRole,
  onCopyAnswers,
}: {
  livePullNows: BroadcastAlert[];
  handleStandDown: (alertId: string) => void;
  activeBroadcast: ReturnType<typeof getActiveBroadcastAlert>;
  broadcastAcks: { acknowledged: number; of: number } | undefined;
  units: WardFlowState["units"];
  now: Instant;
  track: TrackAlertCommand;
  raise: ReturnType<typeof useWardRaise>;
  deskRole: string;
  onCopyAnswers: (text: string) => void;
}) {
  // Alerts redesign (1 Nov 2026): each live broadcast is a card with an action bar. Broadcast alert
  // itself is under the hero's More (Q184), so no empty state offers it here.
  // The broadcast Add units opened on: if another broadcast replaces it, the dialog closes rather than retarget.
  const [addingUnits, setAddingUnits] = useState<string | null>(null);
  // Together-X2-6: Extend, Add desks and Stand down only for a desk whose role may take them (the
  // coordinator and the site bed manager); a ward or ED asked to acknowledge a directive can do it
  // here, even while a Pull now holds the banner.
  // D-223: permit() also asks each alert's place, so a desk outside it is not offered the step.
  const gate = useRoleGate();
  const permitFor = usePermitFor();
  const may = (
    type: "EXTEND_BROADCAST_ALERT" | "ADD_BROADCAST_ALERT_UNITS" | "STAND_DOWN_BROADCAST_ALERT",
    alertId: string,
  ) => gate(type).allowed && permitFor({ type, alertId } as Change).kind !== "never";
  const access = useEffectiveWardAccess();
  const { movements } = useWardFlowSelect("movements");
  const ackDesk = activeBroadcast ? directiveAcknowledgeDesk(activeBroadcast, access, movements, now, units) : null;
  if (livePullNows.length === 0 && !activeBroadcast) return null;
  return (
    <div id="alerts-live-broadcast" className={cx(styles.tabBody, tab.tabBody)} data-testid="ward-alerts-live">
      {livePullNows.length > 0 ? (
        <section className={styles.group} aria-label="Pull now">
          <GroupHead label="Pull now" count={livePullNows.length} />
          {livePullNows.map((alert) => (
            <PullNowCard
              key={alert.id}
              alert={alert}
              onStandDown={may("STAND_DOWN_BROADCAST_ALERT", alert.id) ? handleStandDown : undefined}
            />
          ))}
        </section>
      ) : null}
      {activeBroadcast ? (
        <BroadcastLiveCard
          alert={activeBroadcast}
          units={units}
          now={now}
          sentByYou={activeBroadcast.dispatchedByRole === deskRole}
          acknowledgements={broadcastAcks}
          onAcknowledge={
            ackDesk?.id
              ? () => {
                  const unitId = ackDesk.id as string;
                  track(
                    {
                      type: "ACKNOWLEDGE_BROADCAST_ALERT",
                      ok: `Acknowledged "${activeBroadcast.title}".`,
                      refused: `Acknowledging "${activeBroadcast.title}" was not accepted.`,
                    },
                    () => raise("ACKNOWLEDGE_BROADCAST_ALERT", { alertId: activeBroadcast.id, unitId }),
                  );
                }
              : undefined
          }
          onExtend={
            may("EXTEND_BROADCAST_ALERT", activeBroadcast.id)
              ? () => {
                  track(
                    {
                      type: "EXTEND_BROADCAST_ALERT",
                      ok: `Extended "${activeBroadcast.title}".`,
                      refused: `Extension of "${activeBroadcast.title}" was not accepted.`,
                    },
                    () => raise("EXTEND_BROADCAST_ALERT", { alertId: activeBroadcast.id }),
                  );
                }
              : undefined
          }
          onAddUnits={
            may("ADD_BROADCAST_ALERT_UNITS", activeBroadcast.id) ? () => setAddingUnits(activeBroadcast.id) : undefined
          }
          addUnitsDisabledReason={
            addableGroups(activeBroadcast, units).length === 0 ? "Every desk is already asked." : undefined
          }
          onCopyAnswers={onCopyAnswers}
          onStandDown={
            may("STAND_DOWN_BROADCAST_ALERT", activeBroadcast.id)
              ? () => handleStandDown(activeBroadcast.id)
              : undefined
          }
        />
      ) : null}
      {activeBroadcast && addingUnits === activeBroadcast.id ? (
        <AddUnitsDialog
          key={activeBroadcast.id}
          alert={activeBroadcast}
          units={units}
          onClose={() => setAddingUnits(null)}
          onAdd={(unitIds) => {
            return track(
              {
                type: "ADD_BROADCAST_ALERT_UNITS",
                ok: `Added ${unitIds.length === 1 ? "1 desk" : `${unitIds.length} desks`} to "${activeBroadcast.title}".`,
                refused: `Adding desks to "${activeBroadcast.title}" was not accepted.`,
              },
              () => raise("ADD_BROADCAST_ALERT_UNITS", { alertId: activeBroadcast.id, unitIds }),
            );
          }}
        />
      ) : null}
    </div>
  );
}

/** "ED clinician and nurse in charge": each desk once, a small letter after the first unless initials. */
function deskNames(group: WardFlowState["notices"]): string {
  const names = [...new Set(group.map((notice) => WARD_FLOW_ROLE_LABELS[notice.to.role]))];
  return names
    .map((name, index) => (index > 0 && /^[A-Z][a-z]/u.test(name) ? name[0]!.toLowerCase() + name.slice(1) : name))
    .join(" and ");
}

/** One notice line, as the old Notices tab drew it. */
function NoticeRows({
  notices,
  now,
  umrnLookup,
}: {
  notices: WardFlowState["notices"];
  now: Instant;
  umrnLookup: Parameters<typeof withUmrnInPlaceOfMovementIds>[1];
}) {
  return (
    <ul className={styles.historyList}>
      {groupNotices(notices).map((group) => {
        const notice = group[0]!;
        const isRead = notice.readAt !== undefined;
        return (
          <li key={notice.id}>
            <span className={styles.mono}>{formatInstantWithDay(notice.raisedAt, now)}</span>
            <StatusGlyph tone={isRead ? "neutral" : "info"} size={9} />
            <span className={styles.historyText}>
              <span className={styles.historyTitle}>{withUmrnInPlaceOfMovementIds(notice.sentence, umrnLookup)}</span>
              <span className={styles.quiet}>To {deskNames(group)}</span>
            </span>
            <span className={styles.quiet}>{isRead ? "Read" : "Unread"}</span>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Open, after Act now and Waiting: the person's due reminders from Tools, then the unread notices
 * (Q181). Nothing when there are neither, or when the Open filter leaves them out.
 */
export function AlertsNoticesGroup({
  notices,
  now,
  umrnLookup,
  showReminders = true,
  showNotices = true,
  weeklyReport = false,
}: {
  notices: WardFlowState["notices"];
  now: Instant;
  umrnLookup: Parameters<typeof withUmrnInPlaceOfMovementIds>[1];
  showReminders?: boolean;
  showNotices?: boolean;
  /** The weekly report reminder is due for this desk (`weeklyReportReminderDue`). */
  weeklyReport?: boolean;
}) {
  return (
    <>
      {showReminders && weeklyReport ? <AlertsWeeklyReportGroup /> : null}
      {showReminders ? <AlertsRemindersGroup now={now} /> : null}
      {notices.length === 0 || !showNotices ? null : (
        <section className={styles.group} aria-label="Notices" data-testid="ward-alerts-notices">
          <GroupHead tone="info" label="Notices" count={groupNotices(notices).length} aside="for information" />
          <NoticeRows notices={notices} now={now} umrnLookup={umrnLookup} />
        </section>
      )}
    </>
  );
}

/**
 * Cleared (AL2): what this desk acted on this session (acknowledged, taken, released, snoozed,
 * returned, beds released), newest first, then the notices already read. Broadcasts have their own
 * view. Each line reads as recorded; nothing here counts down.
 */
export function AlertsClearedPanel({
  history,
  readNotices,
  now,
  umrnLookup,
}: {
  history: HistoryEntry[];
  readNotices: WardFlowState["notices"];
  now: Instant;
  umrnLookup: Parameters<typeof withUmrnInPlaceOfMovementIds>[1];
}) {
  const acted = history.filter((entry) => entry.action);
  return (
    <TabPanel idPrefix="alerts" id="earlier" className={styles.tabBody}>
      {acted.length === 0 && readNotices.length === 0 ? (
        <EmptyState
          icon={CheckCheck}
          title="Nothing cleared this session"
          meta="Alerts you acknowledge, take, release or snooze are listed here, newest first."
        />
      ) : null}
      {acted.length > 0 ? (
        <section className={styles.group} aria-label="Acted on">
          <GroupHead label="Acted on" count={acted.length} aside="this session" order="newest first" />
          <ul className={styles.historyList} aria-label="Acted on this session">
            {acted.map((entry) => (
              <li key={entry.id}>
                <span className={styles.mono}>{formatInstantWithDay(entry.at, now)}</span>
                <StatusGlyph tone={entry.tone} size={9} />
                <span className={styles.historyText}>
                  <span className={styles.historyTitle}>{entry.title}</span>
                  <span className={styles.quiet}>{entry.sub}</span>
                </span>
                <span className={styles.quiet}>{entry.by}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {readNotices.length > 0 ? (
        <section className={styles.group} aria-label="Notices read">
          <GroupHead label="Notices read" count={groupNotices(readNotices).length} />
          <NoticeRows notices={readNotices} now={now} umrnLookup={umrnLookup} />
        </section>
      ) : null}
    </TabPanel>
  );
}

/**
 * Broadcasts (AL2): the live Pull now and broadcast cards, with their actions, then the broadcasts
 * that have ended or been stood down.
 */
export function AlertsBroadcastsPanel({
  live,
  anyLive,
  pastBroadcasts,
  units,
  movements,
  now,
}: {
  live: ReactNode;
  anyLive: boolean;
  pastBroadcasts: BroadcastAlert[];
  units: WardFlowState["units"];
  movements: WardFlowState["movements"];
  now: Instant;
}) {
  return (
    <TabPanel idPrefix="alerts" id="broadcasts" className={styles.tabBody}>
      {live}
      {!anyLive && pastBroadcasts.length === 0 ? (
        <EmptyState icon={Radio} title="No broadcasts this session" meta="Nothing is live." />
      ) : null}
      {pastBroadcasts.length === 0 ? null : (
        <div className={tab.tabBody}>
          <EarlierBroadcasts
            alerts={pastBroadcasts}
            units={units}
            now={now}
            status={(alert) =>
              alert.status === "stood_down"
                ? `stood down${alert.stoodDownAt !== undefined ? ` ${formatInstantWithDay(alert.stoodDownAt, now)}` : ""}`
                : isAlertLive(alert, movements, now)
                  ? "still live"
                  : "ended"
            }
          />
        </div>
      )}
    </TabPanel>
  );
}
