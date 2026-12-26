"use client";

/**
 * SITE HANDOVER SIGN-OFF SCREEN (Josh, 31 Oct 2026 14:08 UTC, questions 40 and 61 to 63).
 *
 * The site bed manager signs off its own site's handover. Each ward's own sign-off is shown read
 * only, and this screen never signs for a ward. The four checks are information only (Q63), and an
 * unsigned ward never blocks the site's sign-off (Q62). The logic lives in
 * `site-sign-off/site-handover-sign-off.ts`; this file only shows it and sends the two events.
 */
import { placeDisplayName } from "@/components/ward-management/ward-place-names";
import Link from "next/link";
import { useId } from "react";
import { Check } from "lucide-react";
import { Button, Card, StatusGlyph, buttonClass, cx } from "@/components/wf";
import { formatInstantWithDay } from "@/components/ward-management/ward-clock";
import { CHROME_ROLE_LABELS } from "@/components/ward-management/ward-chrome-role";
import type { WardFlowRole } from "@/components/ward-management/ward-flow-roles";
import { useWardFlowClock, useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { useRouteRole } from "@/components/ward-management/ward-role-gate";
import { usePermit } from "@/components/ward-management/shell/use-permit";
import { GatedButton } from "@/components/ward-management/shell/gated-action";
import { useUndoableStep } from "@/components/ward-management/use-undoable-step";
import { announceToWardShell } from "@/components/ward-management/shell/ward-live-region";
import { WARD_ALERTS_HREF } from "@/components/ward-management/ward-nav";
import {
  BED_MEETING_AGENDA_HREF,
  bedMeetingActionLabel,
} from "@/components/ward-management/bed-meeting/bed-meeting-actions";
import {
  outstandingWardSignOffs,
  siteSignOffChecks,
  siteSignOffFor,
  siteWardSignOffs,
  siteWards,
  type SiteSignOffCheck,
} from "@/components/ward-management/site-sign-off/site-handover-sign-off";
import { defaultHandoverShift, handoverAt, handoverShift } from "./handover-model";
import styles from "./handover-site-sign-off.module.css";

const CAPACITY_HREF = "/bedchart/capacity";

function roleLabel(role: WardFlowRole): string {
  if (role === "coordinator") return "Bed coordinator";
  if (role === "demo") return "Demo";
  return CHROME_ROLE_LABELS[role];
}

/** "Ward 4B", "Ward 4B and Ward 5C", "Ward 3A, Ward 4B and Ward 5C". */
export function namesInProse(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

type CheckRow = {
  id: SiteSignOffCheck["id"];
  title: string;
  detail: string;
  open: boolean;
  href?: string;
  action?: string;
};

/** The four checks, in the helper's order, as the mock-up words them. */
function checkRows(checks: readonly SiteSignOffCheck[], blockedStays: number): CheckRow[] {
  return checks.map((check) => {
    const open = check.open > 0;
    switch (check.id) {
      case "bed_numbers": {
        const of = check.of ?? 0;
        return {
          id: check.id,
          title: "Bed numbers confirmed",
          detail: `${of - check.open} of ${of} ${of === 1 ? "ward" : "wards"}`,
          open,
          ...(open ? { href: CAPACITY_HREF, action: "Confirm beds" } : {}),
        };
      }
      case "discharge_blockers":
        return {
          id: check.id,
          title: "Discharge hold-ups reviewed",
          detail: open
            ? `${check.open} not reviewed today`
            : blockedStays > 0
              ? `${blockedStays} reviewed today`
              : "None to review",
          open,
        };
      case "bed_meeting_actions":
        return {
          id: check.id,
          title: "Bed meeting actions due today",
          detail: open ? `${check.open} open` : "None open",
          open,
          ...(open ? { href: BED_MEETING_AGENDA_HREF, action: "Open actions" } : {}),
        };
      case "bed_calls":
        return {
          id: check.id,
          title: "Bed calls answered",
          detail: open ? `${check.open} waiting` : "None waiting",
          open,
          ...(open ? { href: WARD_ALERTS_HREF, action: "Reply" } : {}),
        };
    }
  });
}

export function HandoverSiteSignOff({
  siteCode,
  phone,
  shownUnitId,
  onOpenWard,
}: {
  siteCode: string;
  phone: boolean;
  /** The one ward the sheet below shows now, when it shows one. */
  shownUnitId?: string;
  /** Shows one ward's patients on the sheet below, or everyone's again (`null`). */
  onOpenWard: (unitId: string | null) => void;
}) {
  const {
    units,
    admissions,
    bedReleases,
    broadcastAlerts,
    movements,
    handoverSignOffs,
    siteHandoverSignOffs,
    dispatch,
    rejections,
  } = useWardFlowSelect(
    "units",
    "admissions",
    "bedReleases",
    "broadcastAlerts",
    "movements",
    "handoverSignOffs",
    "siteHandoverSignOffs",
    "dispatch",
    "rejections",
  );
  const now = useWardFlowClock();
  const routeRole = useRouteRole();
  const headingId = useId();

  // The site signs the next handover only: the reducer refuses any other.
  const shiftId = defaultHandoverShift(now);
  const shiftAt = handoverAt(shiftId, now);
  const siteName = placeDisplayName(siteCode);
  const wardName = (unitId: string) => placeDisplayName(unitId, units);

  // The React compiler memoises this component, so the derivations below are plain.
  const wards = siteWardSignOffs(units, handoverSignOffs, siteCode, shiftAt);
  const checks = siteSignOffChecks({ admissions, bedReleases, broadcastAlerts, movements, units }, siteCode, now);
  const siteUnitIds = new Set(siteWards(units, siteCode).map((unit) => unit.id));
  const blockedStays = admissions.filter(
    (stay) => siteUnitIds.has(stay.unitId) && stay.state === "occupied" && stay.blockReason,
  ).length;
  const record = siteSignOffFor(siteHandoverSignOffs, siteCode, shiftAt);
  // D-223: permit() answers for this site, so a desk that can never sign or undo here is not offered
  // the button, and a desk that can switch sees it disabled with its reason.
  const signOffPermit = usePermit({ type: "RECORD_SITE_HANDOVER_SIGN_OFF", role: routeRole, now, siteCode, shiftAt });
  const undoPermit = usePermit({ type: "UNDO_SITE_HANDOVER_SIGN_OFF", role: routeRole, now, siteCode });
  const outstanding = new Set(record ? outstandingWardSignOffs(record, handoverSignOffs) : []);
  const rows = checkRows(checks, blockedStays);
  const openCount = rows.filter((row) => row.open).length;

  const { run: runStep } = useUndoableStep({ dispatch, rejections, now, routeRole, onMessage: announceToWardShell });
  const signOff = () => {
    runStep(
      { type: "RECORD_SITE_HANDOVER_SIGN_OFF", role: routeRole, now, siteCode, shiftAt },
      {
        success: "Site handover signed off",
        undo: (at) => ({ type: "UNDO_SITE_HANDOVER_SIGN_OFF", role: routeRole, now: at, siteCode }),
        undone: "Undone: Site handover signed off",
      },
    );
  };
  const undoSignOff = () =>
    runStep(
      { type: "UNDO_SITE_HANDOVER_SIGN_OFF", role: routeRole, now, siteCode },
      { success: "Undone: Site handover signed off" },
    );

  const unsignedNames = record ? record.unsignedUnitIds.map(wardName) : [];
  const bedCallTitles = (record?.unansweredBedCallIds ?? [])
    .map((id) => broadcastAlerts.find((alert) => alert.id === id)?.title)
    .filter((title): title is string => Boolean(title));
  // FE-69: the checks left open when the site signed, in the checks' own words. A hold-up names its ward, not the person.
  const left = record?.openItems;
  const unique = (values: readonly string[]) => namesInProse([...new Set(values)]);
  const leftOpen = [
    left?.unconfirmedBedUnitIds.length
      ? `Bed numbers not confirmed: ${unique(left.unconfirmedBedUnitIds.map(wardName))}.`
      : null,
    left?.unreviewedBlockers.length
      ? `Discharge hold-ups not reviewed: ${left.unreviewedBlockers.length} on ${unique(left.unreviewedBlockers.map((row) => wardName(row.unitId)))}.`
      : null,
    left?.meetingActions.length
      ? `Bed meeting actions open: ${unique(left.meetingActions.map((action) => bedMeetingActionLabel(action.kind)))}.`
      : null,
  ].filter((line): line is string => line !== null);

  return (
    <section
      className={cx(styles.site, phone && styles.phone)}
      aria-labelledby={headingId}
      data-testid="ward-handover-site-sign-off"
    >
      <div className={styles.head}>
        <h2 id={headingId} className={styles.title}>
          Site handover · {siteName}
        </h2>
        <p className={styles.sub}>
          Site bed manager · {handoverShift(shiftId).label} · {formatInstantWithDay(shiftAt, now)}
        </p>
      </div>
      <div className={styles.cols}>
        <Card className={styles.card} aria-label="Ward sign-offs">
          <header className={styles.cardHead}>
            <h3>Ward sign-offs</h3>
            <small>Read only · each ward signs its own</small>
          </header>
          <ul className={styles.list} data-testid="ward-handover-site-wards">
            {wards.map((ward) => {
              const signed = ward.signedAt !== null;
              const name = wardName(ward.unitId);
              return (
                <li key={ward.unitId} className={styles.row}>
                  <span className={styles.lead}>
                    <b>
                      <StatusGlyph tone={signed ? "success" : "neutral"} size={9} /> {name}
                    </b>
                    <span>
                      {ward.signedAt !== null && ward.signedBy !== null
                        ? `Signed ${formatInstantWithDay(ward.signedAt, now)} by ${roleLabel(ward.signedBy)}`
                        : outstanding.has(ward.unitId)
                          ? "Not signed yet · outstanding"
                          : "Not signed yet"}
                    </span>
                  </span>
                  {/* FE-51: the button says what it does, and the shown ward's own row is the way back. */}
                  <Button onClick={() => onOpenWard(ward.unitId === shownUnitId ? null : ward.unitId)}>
                    {ward.unitId === shownUnitId ? "Show all patients" : `Show ${name} patients`}
                  </Button>
                </li>
              );
            })}
          </ul>
        </Card>
        <Card className={styles.card} aria-label="Site sign-off">
          <header className={styles.cardHead}>
            <h3>Site sign-off</h3>
            <small>{siteName}</small>
          </header>
          <p className={styles.group}>Before you sign</p>
          <ul className={styles.list} data-testid="ward-handover-site-checks">
            {rows.map((row) => (
              <li key={row.id} className={styles.row} data-open={row.open ? "true" : "false"}>
                <span className={styles.lead}>
                  <b>
                    <StatusGlyph tone={row.open ? "neutral" : "success"} size={9} /> {row.title}
                  </b>
                  <span>{row.detail}</span>
                </span>
                {row.href && row.action ? (
                  <Link href={row.href} className={buttonClass({ variant: "sec" })}>
                    {row.action}
                  </Link>
                ) : null}
              </li>
            ))}
          </ul>
          <p className={styles.group}>Handed over by</p>
          <div className={styles.row}>
            <span className={styles.lead}>
              <b>Site bed manager</b>
              <span>you</span>
            </span>
          </div>
          {record ? (
            <p className={styles.status} role="status" data-testid="ward-handover-site-signed">
              <StatusGlyph tone="success" size={9} /> Signed off at {formatInstantWithDay(record.at, now)} as{" "}
              {roleLabel(record.by).toLowerCase()}.
              {unsignedNames.length > 0
                ? ` ${namesInProse(unsignedNames)} ${unsignedNames.length === 1 ? "was" : "were"} not signed yet.`
                : ""}
              {bedCallTitles.map((title) => ` Bed call “${title}” was not answered yet.`).join("")}
              {leftOpen.map((line) => ` ${line}`).join("")} Recorded in History.
            </p>
          ) : null}
          {/* FE-38 (D-717): no note box; the desk is told where a note goes instead. */}
          <p className={styles.status}>Keep notes for the next shift outside BedChart.</p>
          <div className={styles.foot}>
            {record ? (
              <GatedButton permit={undoPermit} onPress={undoSignOff} data-testid="ward-handover-site-undo">
                Undo sign-off
              </GatedButton>
            ) : (
              <GatedButton
                permit={signOffPermit}
                variant="pri"
                icon={Check}
                onPress={signOff}
                data-testid="ward-handover-site-sign-off-button"
              >
                {/* FE-69: what is still open is said on the button that signs. It never blocks (Q63). */}
                Sign off at {formatInstantWithDay(now, now)}
                {openCount > 0 ? ` · ${openCount} ${openCount === 1 ? "item" : "items"} open` : null}
              </GatedButton>
            )}
          </div>
        </Card>
      </div>
    </section>
  );
}
