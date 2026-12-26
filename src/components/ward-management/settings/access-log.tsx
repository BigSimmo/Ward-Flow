"use client";

/**
 * **THE ACCESS LOG — who opened which person's record (D-80 item 14, Josh's go 25 Oct 2026).**
 *
 * Part of the Access tab, for the access admin and the statewide coordinator: the two desks the
 * server answers. Each row is one opening of a patient record, a movement or a referral's full
 * detail, or the server sending a desk its whole list or the TV board, newest first. A record is shown by its id only: this desk sees no patient names, and the
 * filter runs here in the page, so nothing typed leaves it.
 *
 * The shared workspace reads the server's log (`useSharedRecordViews`). The local demo has no
 * server log, so it shows a few made-up openings by the demo staff, said so on the card.
 */
import { isOnBehalfReason, onBehalfReasonLabel } from "../ward-on-behalf-reason";
import { useContext, useMemo, useState } from "react";
import { History } from "lucide-react";

import { Card, CardBody, CardHead, Field, FilterChip, TextInput } from "@/components/wf";
import { ACCESS_ROLE_LABELS, BREAK_GLASS_REASONS } from "@/components/ward-management/ward-role-access";
import { formatDatedMoment, type Instant } from "@/components/ward-management/ward-clock";
import { agoText } from "@/components/ward-management/ward-ago-text";
import type { Unit } from "@/components/ward-management/ward-model";
import { useUnscopedWardFlow } from "@/components/ward-management/shell/ward-access";
import { accessPlaceLabel, accessRoleLabel } from "@/components/ward-management/shell/ward-access-labels";
import { demoStaffLabel } from "@/components/ward-management/shell/ward-access-admin-store";
import { SharedAccessContext } from "../shell/ward-shared-access-context";
import { useSharedRecordViews, type RecordOpening } from "./access-shared-source";

import styles from "./access-settings.module.css";

/** The screen each kind of opening happened on, in words. */
const OPENED_ON: Record<string, string> = {
  patient: "Patient record",
  movement: "Movement",
  referral: "Referral detail",
};
/**
 * H-0731: reads the server logs itself when it sends a desk its whole list or the TV board. They
 * name no single record (the server stores "*"), so the row says what was sent instead.
 */
const SENT_WHOLE: Record<string, string> = {
  list: "Whole list sent to this desk",
  tv: "TV board sent to this desk",
};

/**
 * R-FIGS-13 (Josh, 14 Nov 2026): why a record was opened. A routine opening is inside the desk's own
 * scope; a break glass opening names the reason picked from the list (the typed words for "Other"
 * are never sent or kept).
 */
function openingReason(opening: Pick<RecordOpening, "breakGlassReason" | "onBehalfReason">): string {
  const reason = opening.breakGlassReason;
  if (typeof reason !== "string" && isOnBehalfReason(opening.onBehalfReason))
    return onBehalfReasonLabel(opening.onBehalfReason);
  if (reason === undefined) return "Reason not sent by the server";
  if (reason === null) return "Within desk scope";
  const label = BREAK_GLASS_REASONS.find((option) => option.id === reason)?.label;
  if (!label) return "Break glass, no reason recorded";
  return reason === "other" ? "Break glass: Other (words not kept)" : `Break glass: ${label}`;
}

const isBreakGlass = (opening: RecordOpening) => typeof opening.breakGlassReason === "string";

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

/** The exact day and time (REG-303), then how long ago: the one shared ago helper (audit two #23). */
function openedWhen(at: Instant | null, now: Instant, dayZero: Date): string {
  if (at === null) return "Time not sent";
  return `${formatDatedMoment(at, dayZero)}, ${agoText(Math.max(0, now - at))}`;
}

/** Made-up openings for the local demo, placed around `now`, by the demo staff in the roles list. */
function demoOpenings(now: Instant): RecordOpening[] {
  const desks: Pick<RecordOpening, "actorId" | "access" | "surface">[] = [
    {
      actorId: "demo-staff-a",
      access: { role: "ward", scope: { kind: "ward", unitIds: ["fsh-adult-secure"] } },
      surface: "referral",
    },
    { actorId: "demo-staff-b", access: { role: "ed", scope: { kind: "ed", edId: "fsh-ed" } }, surface: "patient" },
    {
      actorId: "demo-staff-c",
      access: { role: "bed_manager", scope: { kind: "site", siteCode: "FSH" } },
      surface: "movement",
    },
    {
      actorId: "demo-staff-d",
      access: { role: "coordinator", scope: { kind: "service", service: "South Metro" } },
      surface: "patient",
    },
  ];
  // Made-up record ids that name no record in the demo: no patient is joined to anyone (archived D-14).
  const ids = ["PT-DEMO-1", "PT-DEMO-2", "PT-DEMO-3"];
  return [12, 47, 95, 180, 410, 1500].map((minutesAgo, index) => ({
    ...desks[index % desks.length],
    id: `demo-opening-${index}`,
    recordId: ids[index % ids.length],
    at: now - minutesAgo,
    // R-FIGS-13: one made-up opening through break glass, so the Reason line and filter show.
    breakGlassReason: index === 1 ? "bed-search" : null,
  }));
}

/** The Access log card. */
export function AccessLog() {
  const { units, now, dayZero } = useUnscopedWardFlow();
  const shared = useSharedRecordViews(useContext(SharedAccessContext), now, true);
  const demo = useMemo(() => (shared ? [] : demoOpenings(now)), [shared, now]);
  const openings = shared ? shared.openings : demo;
  const label = shared ? shared.label : demoStaffLabel;
  const [filter, setFilter] = useState("");
  const [breakGlassOnly, setBreakGlassOnly] = useState(false);
  const wanted = filter.trim().toLowerCase();
  const breakGlassCount = openings.filter(isBreakGlass).length;
  const shown = openings.filter(
    (opening) =>
      (!breakGlassOnly || isBreakGlass(opening)) &&
      (!wanted ||
        opening.recordId.toLowerCase().includes(wanted) ||
        label(opening.actorId).toLowerCase().includes(wanted)),
  );

  return (
    <Card id="access-log" data-testid="ward-access-log">
      <CardHead title="Access log" icon={History} meta={plural(shown.length, "opening")} />
      <CardBody flush>
        <p className={styles.empty}>
          {shared
            ? "Record openings by desks in your place, newest 200 first. Records show by id only."
            : "Demo only: made-up openings by the demo staff, held for this tab only."}
        </p>
        <div className={styles.form}>
          <Field label="Find a record id or account">
            <TextInput
              maxLength={100}
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
              autoComplete="off"
              spellCheck={false}
            />
          </Field>
          <div>
            <FilterChip pressed={breakGlassOnly} onPressedChange={setBreakGlassOnly} count={breakGlassCount}>
              Break glass
            </FilterChip>
          </div>
        </div>
        {shared?.problem ? (
          <p className={styles.empty} role="alert">
            The access log could not be read from the server. Open this tab again to retry.
          </p>
        ) : null}
        {shared?.loading ? (
          <p className={styles.empty} role="status">
            Reading from the server.
          </p>
        ) : shown.length === 0 && !shared?.problem ? (
          <p className={styles.empty}>
            {wanted || breakGlassOnly ? "No opening matches." : "No record openings to show."}
          </p>
        ) : (
          <ul className={styles.list}>
            {shown.map((opening) => (
              <li key={opening.id} className={styles.row} data-testid="ward-access-log-row">
                <span className={styles.who}>
                  <span className={styles.name}>
                    {SENT_WHOLE[opening.surface] ?? `${opening.recordId}, ${OPENED_ON[opening.surface] ?? "Record"}`}
                  </span>
                  <span className={styles.meta}>
                    {label(opening.actorId)}
                    {opening.access ? `, ${deskText(opening.access, units)}` : ""}.{" "}
                    {openedWhen(opening.at, now, dayZero)}.
                  </span>
                  <span className={styles.meta} data-testid="ward-access-log-reason">
                    Reason: {openingReason(opening)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </CardBody>
    </Card>
  );
}

function deskText(access: NonNullable<RecordOpening["access"]>, units: readonly Unit[]): string {
  return `${accessRoleLabel(access)}, ${accessPlaceLabel(access, units)}`;
}
