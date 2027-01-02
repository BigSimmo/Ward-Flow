"use client";

import { wardScrollBehavior } from "../ward-scroll";

import { useId, useRef, useState } from "react";

import {
  Button,
  Card,
  CardBody,
  CardHead,
  cx,
  Dialog,
  DisabledReason,
  Field,
  Hero,
  folderTabClasses,
  HeroFigures,
  HeroTop,
  Select,
  SrOnly,
  StatusGlyph,
  tableClasses,
  TextInput,
  TimePresets,
  type WfTone,
} from "@/components/wf";

import pageTop from "@/components/ward-management/page-top-title.module.css";

import { useEffectiveWardAccess } from "../shell/ward-access-store";
import { WardPrototypeFooter } from "../shell/ward-prototype-footer";
import { wardPlaceLookup } from "../ward-access-places";
import { formatInstantWithDay, MINUTES_PER_DAY, type Instant } from "../ward-clock";
import type { WardFlowRole } from "../ward-flow-roles";
import { useWardFlowSelect } from "../ward-flow-provider";
import { useWardRaise } from "../ward-flow-raise";
import type { Unit } from "../ward-model";
import { usePatientOf } from "../ward-patient-name";
import { unitInScope } from "../ward-role-access";
import { canDispatch } from "../ward-role-permissions";
import type { WardCommandDispatch } from "../ward-shared-client";
import { siteByCode } from "../ward-sites";
import { useWardFormSave, type WardFormSave } from "../use-ward-form-save";
import { useUndoableStep } from "../use-undoable-step";
import {
  RESTRICTIVE_PRACTICES,
  WARD_INCIDENT_CATEGORIES,
  recentIncidents,
  restrictivePracticeLabel,
  seclusionRoomView,
  wardIncidentLabel,
} from "./restrictive-practice-view";
import {
  openEpisodes,
  type RestrictivePractice,
  type RestrictivePracticeEpisode,
  type RestrictivePracticeLateEntryReason,
  type WardIncidentCategory,
} from "./ward-restrictive-practice";
import { overlapRefusal } from "./restrictive-practice-clash";
import { useSeclusionStartCheck } from "./use-seclusion-start-check";
import { RestrictivePracticeDateFields, useRestrictivePracticeTime } from "./restrictive-practice-time-fields";
import styles from "./seclusion-screen.module.css";

/** The room's four states, in the order the table lists them: what needs a look first. */
type RoomState = "in_use" | "out_of_service" | "not_recorded" | "available";

// Listed in the table's own order (ROOM_ORDER), so the phone hero's three figures are the three that
// need a look; the phone says the available count in the title line.
const ROOM_STATES: readonly { id: RoomState; label: string; tone: WfTone }[] = [
  { id: "in_use", label: "In use", tone: "warning" },
  { id: "out_of_service", label: "Out of service", tone: "danger" },
  { id: "not_recorded", label: "Not recorded", tone: "neutral" },
  { id: "available", label: "Available", tone: "success" },
];
const ROOM_ORDER: Record<RoomState, number> = { in_use: 0, out_of_service: 1, not_recorded: 2, available: 3 };

/**
 * How the page is drawn for this desk. `table`: the table of secure wards with the chosen ward's
 * record beside it. `ward`: a ward desk's own ward, its record alone. `site`: a site bed manager's one
 * secure ward, its record alone.
 */
type SeclusionView = "table" | "ward" | "site";

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/**
 * D-72 (21 Oct 2026): seclusion, restraint and incidents, OPERATIONAL VIEW ONLY. What is in use on
 * each ward now, whether its seclusion room can be used, and the incidents it recorded in the last
 * day. Times are typed and shown as typed; nothing here computes an order length, a review time or
 * any legal limit. The legal register stays in the health service's own system.
 *
 * Redesign (Josh, 31 Oct 2026): one table of every secure ward's room, with the header counting each
 * state, instead of one ward at a time from a picker. Choosing a ward opens its record beside the
 * table; it opens on the first ward that needs a look. A ward desk, and a site bed manager with one
 * secure ward, open straight on that ward's record.
 */
export function SeclusionScreen() {
  const { units, admissions, now } = useWardFlowSelect("units", "admissions", "now");
  const access = useEffectiveWardAccess();
  const role: WardFlowRole =
    access.role === "ward" ? "ward" : access.role === "bed_manager" ? "bed_manager" : "coordinator";
  const patientOf = usePatientOf();
  const [chosen, setChosen] = useState<string>("");
  const recordRef = useRef<HTMLDivElement>(null);
  // Only the wards this desk may see: a ward or site desk never lists another ward's episodes.
  const places = wardPlaceLookup(units);
  const visible = units.filter((unit) => unitInScope(access.scope, unit.id, places));
  // Audit S-3 (26 Oct 2026): an episode whose patient has left the ward is not "in use now" and
  // does not hold the room; the ward still sees it on its own card to record when it ended.
  const isOnWard = (unitId: string) => (admissionId: string) =>
    admissions.some((stay) => stay.id === admissionId && stay.unitId === unitId && stay.state === "occupied");
  const roomRow = (unit: Unit, index: number) => {
    const room = seclusionRoomView(unit.restrictivePractice, isOnWard(unit.id));
    const recorded = room.kind === "recorded" ? room : room.kind === "in_use" ? room.recorded : undefined;
    const state: RoomState =
      room.kind === "in_use" ? "in_use" : room.kind === "recorded" ? room.status : "not_recorded";
    const inUse = openEpisodes(unit.restrictivePractice).filter((episode) => isOnWard(unit.id)(episode.admissionId));
    return { unit, index, state, recorded, inUse, incidents: recentIncidents(unit.restrictivePractice, now).length };
  };
  // A secure ward has locked beds. A ward with anything recorded stays listed, so no record hides.
  const rows = visible
    .filter(
      (unit) =>
        unit.lockedBeds > 0 ||
        (unit.restrictivePractice?.episodes.length ?? 0) > 0 ||
        (unit.restrictivePractice?.incidents.length ?? 0) > 0 ||
        unit.restrictivePractice?.seclusionRoom !== undefined,
    )
    .map(roomRow)
    .sort((a, b) => ROOM_ORDER[a.state] - ROOM_ORDER[b.state] || a.index - b.index);
  // ROLE BRANCH (bed_manager): the page is headed with its own site, and says how many of the site's
  // wards are listed, so one listed ward does not read as the whole network.
  const siteName =
    role === "bed_manager" && access.scope.kind === "site"
      ? (siteByCode(access.scope.siteCode)?.name ?? access.scope.siteCode)
      : undefined;
  // ROLE BRANCH (ward): a ward desk sees only its own ward, so the page is that ward's record, with or
  // without locked beds (today's desk records there either way). ROLE BRANCH (bed_manager): with one
  // secure ward at the site, the one-row table would repeat the record beside it, so it opens on that.
  const own =
    role === "ward" && visible.length === 1
      ? { view: "ward" as const, row: roomRow(visible[0]!, 0) }
      : siteName !== undefined && rows.length === 1
        ? { view: "site" as const, row: rows[0]! }
        : undefined;
  const view: SeclusionView = own?.view ?? "table";
  const listed = own ? [own.row] : rows;
  const counts = Object.fromEntries(
    ROOM_STATES.map((entry) => [entry.id, rows.filter((row) => row.state === entry.id).length]),
  ) as Record<RoomState, number>;
  const restraint = listed.reduce(
    (sum, row) => sum + row.inUse.filter((episode) => episode.practice !== "seclusion").length,
    0,
  );
  // Point 16: the record opens on the first ward that needs a look, never on an empty panel. Once
  // shown it stays chosen, so a row moving when its room is marked never swaps the record for
  // another ward's under the person's hands.
  const firstRow = rows[0]?.unit.id ?? "";
  const listedChoice = rows.some((row) => row.unit.id === chosen);
  if (!own && firstRow !== "" && !listedChoice) setChosen(firstRow);
  const wardId = own ? own.row.unit.id : listedChoice ? chosen : firstRow;
  const ward = own ? own.row.unit : rows.find((row) => row.unit.id === wardId)?.unit;
  const nameOf = (admissionId: string) => {
    const stay = admissions.find((admission) => admission.id === admissionId);
    if (!stay) return "No longer on this ward";
    // D-83: surname first.
    const name = patientOf(stay).formalName;
    return stay.state === "occupied" ? name : `${name} (left the ward, end not recorded)`;
  };
  const choose = (id: string) => {
    setChosen(id);
    // On a phone or narrow tablet the record sits under the table, so bring it into view.
    if (typeof window !== "undefined" && window.matchMedia?.("(max-width: 1099px)").matches)
      requestAnimationFrame(() =>
        recordRef.current?.scrollIntoView({ block: "start", behavior: wardScrollBehavior() }),
      );
  };
  return (
    <main id="main-content" className={styles.main} data-testid="seclusion-screen">
      {/* C3 (25 Oct 2026 design re-score): the shared header band every other screen opens with. */}
      <Hero
        level={1}
        className={cx(pageTop.hero, folderTabClasses.hero)}
        // Page tops (Josh, 9 Nov 2026): the coordinator's plain title and figure row, no eyebrow; the
        // site or ward is in the header's place chip.
        title={
          <>
            Seclusion <span className={pageTop.soft}>and restraint</span>
          </>
        }
      >
        <HeroTop
          figures={
            <HeroFigures
              label="Seclusion figures"
              items={
                own
                  ? // One ward: what is in use on it; the room's state opens the record.
                    [
                      {
                        id: "seclusion",
                        value: own.row.inUse.filter((episode) => episode.practice === "seclusion").length,
                        label: "Seclusion in use",
                        tone: own.row.inUse.some((episode) => episode.practice === "seclusion")
                          ? ("danger" as const)
                          : undefined,
                      },
                      {
                        id: "restraint",
                        value: restraint,
                        label: "Restraint in use",
                        tone: restraint > 0 ? ("danger" as const) : undefined,
                      },
                      { id: "incidents", value: own.row.incidents, label: "Incidents, last day" },
                    ]
                  : ROOM_STATES.map((entry) => ({
                      id: entry.id,
                      value: counts[entry.id],
                      // Short labels that stay on one line; "Seclusion rooms" is spoken before each.
                      label: (
                        <>
                          <SrOnly>Seclusion rooms </SrOnly>
                          {entry.label}
                        </>
                      ),
                      tone:
                        counts[entry.id] > 0 && entry.id !== "not_recorded"
                          ? entry.tone === "danger"
                            ? ("danger" as const)
                            : entry.tone === "warning"
                              ? ("warning" as const)
                              : entry.tone === "success"
                                ? ("ok" as const)
                                : undefined
                          : undefined,
                    }))
              }
            />
          }
        />
      </Hero>

      <div className={styles.layout} data-one-ward={own ? own.view : undefined}>
        {own ? null : (
          <WardTable
            rows={rows}
            wardId={wardId}
            now={now}
            restraint={restraint}
            siteName={siteName}
            onChoose={choose}
          />
        )}

        <div ref={recordRef} className={styles.record}>
          {ward ? (
            <WardCard
              key={ward.id}
              ward={ward}
              role={role}
              now={now}
              nameOf={nameOf}
              isOnWard={isOnWard(ward.id)}
              view={view}
            />
          ) : null}
        </div>
      </div>
      <WardPrototypeFooter testId="seclusion-footer" />
    </main>
  );
}

type RoomRow = {
  unit: Unit;
  state: RoomState;
  recorded?: { status: string; at: Instant; by: string };
  inUse: RestrictivePracticeEpisode[];
  incidents: number;
};

/** Every secure ward's seclusion room in this desk's view, rows needing a look first. */
function WardTable({
  rows,
  wardId,
  now,
  restraint,
  siteName,
  onChoose,
}: {
  rows: readonly RoomRow[];
  wardId: string;
  now: Instant;
  restraint: number;
  siteName?: string;
  onChoose: (id: string) => void;
}) {
  return (
    <Card data-testid="seclusion-wards" className={styles.tableCard}>
      <CardHead
        title="Seclusion rooms by ward"
        meta={
          restraint > 0
            ? `${plural(restraint, "restraint episode", "restraint episodes")} in use`
            : "No restraint recorded as in use"
        }
        level={2}
      />
      {rows.length === 0 ? (
        <CardBody>
          <p className={styles.note}>No secure ward is in this desk&apos;s view.</p>
        </CardBody>
      ) : (
        <div className={styles.tableScroll}>
          <table className={cx(tableClasses.table, styles.table)} data-testid="seclusion-ward-table">
            <colgroup>
              <col className={styles.colWard} />
              <col className={styles.colRoom} />
              <col className={styles.inUseCol} />
              <col className={cx(styles.colIncidents, styles.wide)} />
              <col className={cx(styles.colMarked, styles.wide)} />
            </colgroup>
            <thead>
              <tr>
                <th scope="col">Ward</th>
                <th scope="col">Seclusion room</th>
                <th scope="col" className={styles.inUseCol}>
                  In use now
                </th>
                <th scope="col" className={cx(tableClasses.num, styles.wide)}>
                  Incidents, last day
                </th>
                <th scope="col" className={styles.wide}>
                  Room last marked
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const selected = row.unit.id === wardId;
                const state = ROOM_STATES.find((entry) => entry.id === row.state)!;
                return (
                  <tr
                    key={row.unit.id}
                    className={cx(styles.row, selected && tableClasses.selected)}
                    onClick={() => onChoose(row.unit.id)}
                    data-testid={`seclusion-ward-row-${row.unit.id}`}
                  >
                    <td>
                      <button
                        type="button"
                        className={styles.wardButton}
                        aria-pressed={selected}
                        onClick={(event) => {
                          event.stopPropagation();
                          onChoose(row.unit.id);
                        }}
                      >
                        <b>{row.unit.name}</b>
                        <span className={styles.detail}>
                          {/* ROLE BRANCH (bed_manager): the site is in the page's eyebrow, so only the beds here. */}
                          {siteName ? "" : `${row.unit.siteCode} · `}
                          {plural(row.unit.lockedBeds, "locked bed", "locked beds")}
                        </span>
                        {row.inUse.length > 0 ? (
                          <span className={styles.phoneInUse}>
                            {row.inUse.map((episode) => restrictivePracticeLabel(episode.practice)).join(", ")} in use
                          </span>
                        ) : null}
                      </button>
                    </td>
                    <td>
                      <span className={styles.state} data-state={row.state}>
                        <StatusGlyph tone={state.tone} size={8} /> {state.label}
                      </span>
                    </td>
                    <td className={styles.inUseCol}>
                      {row.inUse.length === 0 ? (
                        <span className={styles.detail}>None</span>
                      ) : (
                        <span className={styles.stack}>
                          {row.inUse.map((episode) => (
                            <span key={episode.id}>
                              {restrictivePracticeLabel(episode.practice)}, since{" "}
                              {formatInstantWithDay(episode.startedAt, now)}
                            </span>
                          ))}
                        </span>
                      )}
                    </td>
                    <td className={cx(tableClasses.num, styles.wide)}>{row.incidents}</td>
                    <td className={styles.wide}>
                      <span className={styles.detail}>
                        {/* Josh, 31 Oct 2026: "Not recorded" is the one wording, on every desk. */}
                        {row.recorded
                          ? `${row.recorded.by}, ${formatInstantWithDay(row.recorded.at, now)}`
                          : "Not recorded"}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

function WardCard({
  ward,
  role,
  now,
  nameOf,
  isOnWard,
  view,
}: {
  ward: Unit;
  role: WardFlowRole;
  now: Instant;
  nameOf: (admissionId: string) => string;
  isOnWard: (admissionId: string) => boolean;
  /** `ward` and `site` draw one ward alone, whose name the page's header already gives. */
  view: SeclusionView;
}) {
  const raise = useWardRaise(role);
  const { dispatch, rejections } = useWardFlowSelect("dispatch", "rejections");
  const { offer: offerStep } = useUndoableStep({ dispatch, rejections, now, routeRole: role });
  // D-80: a record about one patient on one ward is made by the ward that is present. The site's bed
  // manager keeps this view and the room status, so it is offered no recording form.
  const mayRecord = canDispatch(role, "RECORD_RESTRICTIVE_PRACTICE_START");
  const room = seclusionRoomView(ward.restrictivePractice, isOnWard);
  const open = openEpisodes(ward.restrictivePractice);
  const incidents = recentIncidents(ward.restrictivePractice, now);
  const acting = { unitId: ward.id, ...(role === "ward" ? { actingUnitId: ward.id } : {}) };
  const recorded = room.kind === "recorded" ? room : room.kind === "in_use" ? room.recorded : undefined;
  const roomStatus = recorded?.status;
  // Audit 24-3 SV-5: a refused room status is said beside these buttons, not only in the status line.
  const roomSave = useWardFormSave(ward.id);
  // P090 (Josh, 27 Oct 2026, option A): both room status buttons ask first.
  const [confirmRoom, setConfirmRoom] = useState<"available" | "out_of_service" | null>(null);
  const askRoom = (status: "available" | "out_of_service") => {
    if (roomStatus !== status) setConfirmRoom(status);
  };
  const markRoom = (status: "available" | "out_of_service") =>
    roomStatus !== status &&
    roomSave.submit(
      () => raise("SET_SECLUSION_ROOM_STATUS", { ...acting, status }),
      () => {},
    );
  const recordedLine = recorded
    ? `${recorded.status === "available" ? "Available" : "Out of service"} · recorded by ${recorded.by} ${formatInstantWithDay(recorded.at, now)}`
    : undefined;

  return (
    <Card data-testid="seclusion-ward-card">
      {view === "table" ? <CardHead title={ward.name} level={2} /> : null}
      <CardBody>
        <section className={styles.section} aria-labelledby={`${ward.id}-room`}>
          <h3 id={`${ward.id}-room`} className={styles.sectionTitle}>
            Seclusion room
          </h3>
          <p className={styles.line} data-testid="seclusion-room-status">
            {room.kind === "in_use"
              ? `In use since ${formatInstantWithDay(room.since, now)}${recordedLine ? `. Last marked ${recordedLine}` : ""}`
              : (recordedLine ?? "Not recorded")}
          </p>
          <div className={styles.controls}>
            <Button
              variant="sec"
              aria-disabled={roomStatus === "available" ? "true" : undefined}
              onClick={() => askRoom("available")}
              data-testid="seclusion-room-available"
            >
              Mark available
            </Button>
            <Button
              variant="sec"
              aria-disabled={roomStatus === "out_of_service" ? "true" : undefined}
              onClick={() => askRoom("out_of_service")}
              data-testid="seclusion-room-out-of-service"
            >
              Mark out of service
            </Button>
          </div>
          <SaveAnswer save={roomSave} testId="seclusion-room-failure" />
          <Dialog
            open={confirmRoom !== null}
            onClose={() => setConfirmRoom(null)}
            size="sm"
            title={
              confirmRoom === "out_of_service"
                ? "Mark seclusion room out of service?"
                : "Mark seclusion room available?"
            }
            description={
              confirmRoom === "out_of_service"
                ? `${ward.name}'s seclusion room will show as out of service to everyone until it is marked available again.`
                : `${ward.name}'s seclusion room will show as available to everyone.`
            }
            secondary={[{ label: "Cancel", onAction: () => setConfirmRoom(null) }]}
            primary={{
              label: confirmRoom === "out_of_service" ? "Mark out of service" : "Mark available",
              onAction: () => {
                const status = confirmRoom;
                setConfirmRoom(null);
                if (status) markRoom(status);
              },
            }}
            data-testid="seclusion-room-confirm"
          />
        </section>

        <section className={styles.section} aria-labelledby={`${ward.id}-use`}>
          <h3 id={`${ward.id}-use`} className={styles.sectionTitle}>
            Seclusion and restraint in use
          </h3>
          {open.length === 0 && !mayRecord ? (
            // D-80: one quiet line; this desk sees it, the ward records it.
            <p className={styles.note} data-testid="seclusion-recorded-by-ward">
              None in use · recorded by the ward
            </p>
          ) : open.length === 0 ? (
            // ROLE BRANCH (ward): the ward desk's own record says it shortly.
            <p className={styles.note}>{view === "ward" ? "None in use." : "None recorded"}</p>
          ) : (
            <ul className={styles.list}>
              {open.map((episode) => (
                <EpisodeRow
                  key={episode.id}
                  episode={episode}
                  episodes={ward.restrictivePractice?.episodes ?? []}
                  name={nameOf(episode.admissionId)}
                  now={now}
                  onEnd={
                    mayRecord
                      ? (endedAt, lateEntryReason) =>
                          raise("RECORD_RESTRICTIVE_PRACTICE_END", {
                            ...acting,
                            episodeId: episode.id,
                            endedAt,
                            lateEntryReason,
                          })
                      : undefined
                  }
                />
              ))}
            </ul>
          )}
          {mayRecord ? (
            <StartForm
              ward={ward}
              now={now}
              onStart={(admissionId, practice, startedAt, lateEntryReason) => {
                const completion = raise("RECORD_RESTRICTIVE_PRACTICE_START", {
                  ...acting,
                  admissionId,
                  practice,
                  startedAt,
                  lateEntryReason,
                });
                // Bug-hunt card 4 (Josh, 7 Dec 2026): a start recorded in error comes back from its toast.
                const who = nameOf(admissionId);
                offerStep(
                  {
                    success: `${restrictivePracticeLabel(practice)} started`,
                    who,
                    undo: (at) => ({
                      type: "UNDO_BED_STEP",
                      role,
                      now: at,
                      admissionId,
                      stayStep: "seclusion-start",
                      ...(role === "ward" ? { actingUnitId: ward.id } : {}),
                    }),
                    undone: `${restrictivePracticeLabel(practice)} start undone for ${who}`,
                  },
                  { completion },
                );
                return completion;
              }}
            />
          ) : open.length === 0 ? null : (
            <p className={styles.note} data-testid="seclusion-recorded-by-ward">
              Recorded by the ward.
            </p>
          )}
        </section>

        <section className={styles.section} aria-labelledby={`${ward.id}-incidents`}>
          <h3 id={`${ward.id}-incidents`} className={styles.sectionTitle}>
            {/* ROLE BRANCH (ward): "Incidents, last day", as the ward desk's header says it. */}
            {view === "ward" ? "Incidents, last day" : "Incidents in the last day"}
          </h3>
          {incidents.length === 0 ? (
            <p className={styles.note}>{view === "ward" ? "None recorded." : "None recorded"}</p>
          ) : (
            <ul className={styles.list} data-testid="seclusion-incidents">
              {incidents.map((incident) => (
                <li key={incident.id} className={styles.listRow}>
                  <span className={styles.rowText}>
                    <span className={styles.name}>{wardIncidentLabel(incident.category)}</span>
                    <span className={styles.detail}>
                      {formatInstantWithDay(incident.at, now)} · recorded by {incident.recordedBy}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
          {mayRecord ? (
            <IncidentForm
              now={now}
              onRecord={(category, at) => raise("RECORD_WARD_INCIDENT", { ...acting, category, at })}
            />
          ) : null}
        </section>
      </CardBody>
    </Card>
  );
}

/** Audit 24-3 SV-1: a save still out, or why it was not recorded. What was typed stays in the form. */
function SaveAnswer({ save, testId }: { save: WardFormSave; testId: string }) {
  if (save.pending && !save.error)
    return (
      <p className={`${styles.note} ${styles.formReason}`} role="status">
        Saving…
      </p>
    );
  return save.error ? (
    <p className={`${styles.note} ${styles.formReason}`} role="alert" data-testid={testId}>
      {save.error}
    </p>
  ) : null;
}

function TimeField({
  label,
  time,
  testId,
  now,
}: {
  label: string;
  time: ReturnType<typeof useRestrictivePracticeTime>;
  testId: string;
  /** Item 26 (30 Nov 2026 rulings): with the board clock, a one-tap Now beside the box (never prefilled). */
  now?: Instant;
}) {
  return (
    <Field label={label} hint="HH:MM or am/pm">
      <div className={now === undefined ? undefined : styles.timeRow}>
        <TextInput
          value={time.text}
          onChange={(event) => time.setText(event.target.value)}
          inputMode="text"
          autoComplete="off"
          placeholder="HH:MM or am/pm"
          data-testid={testId}
        />
        {now === undefined ? null : (
          <TimePresets label={label} boardMinuteOfDay={now % MINUTES_PER_DAY} onPick={time.setText} legal />
        )}
      </div>
    </Field>
  );
}

function EpisodeRow({
  episode,
  episodes,
  name,
  now,
  onEnd,
}: {
  episode: RestrictivePracticeEpisode;
  /** The ward's whole record, so an end that runs into a later period is said before saving. */
  episodes: readonly RestrictivePracticeEpisode[];
  name: string;
  now: Instant;
  /** Left out where this desk may not record the end (D-80). */
  onEnd?: (endedAt: Instant, lateEntryReason?: RestrictivePracticeLateEntryReason) => ReturnType<WardCommandDispatch>;
}) {
  const [ending, setEnding] = useState(false);
  const formId = useId();
  const time = useRestrictivePracticeTime(now, episode.startedAt, true);
  const save = useWardFormSave(episode.id);
  const refusal =
    time.refusal ??
    (time.at === undefined
      ? undefined
      : overlapRefusal(episodes, episode.admissionId, { ...episode, endedAt: time.at }, now, episode));
  return (
    <li className={styles.episode} data-testid="seclusion-episode">
      <div className={styles.listRow}>
        <span className={styles.rowText}>
          <span className={styles.name}>
            {restrictivePracticeLabel(episode.practice)} · {name}
          </span>
          <span className={styles.detail}>
            Since {formatInstantWithDay(episode.startedAt, now)} · recorded by {episode.recordedBy}
          </span>
        </span>
        {onEnd ? (
          <Button
            variant="light"
            aria-expanded={ending}
            aria-controls={formId}
            onClick={() => setEnding((value) => !value)}
            data-testid="seclusion-episode-end-open"
          >
            {ending ? "Cancel" : "Record end"}
          </Button>
        ) : null}
      </div>
      {ending && onEnd ? (
        <fieldset
          id={formId}
          className={styles.form}
          disabled={save.pending}
          style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}
        >
          <TimeField label="Ended at" time={time} testId="seclusion-episode-end-time" />
          <RestrictivePracticeDateFields label="Ended at" time={time} />
          <Button
            variant="pri"
            aria-disabled={refusal || save.pending ? "true" : undefined}
            aria-describedby={refusal ? `${formId}-reason` : undefined}
            onClick={() => {
              const endedAt = time.at;
              if (refusal || endedAt === undefined) return;
              save.submit(
                () => onEnd(endedAt, time.lateEntryReason),
                () => setEnding(false),
              );
            }}
            data-testid="seclusion-episode-end"
          >
            Save end time
          </Button>
          {refusal ? (
            <div className={styles.formReason}>
              <DisabledReason id={`${formId}-reason`}>{refusal}</DisabledReason>
            </div>
          ) : null}
          <SaveAnswer save={save} testId="seclusion-episode-end-failure" />
        </fieldset>
      ) : null}
    </li>
  );
}

function StartForm({
  ward,
  now,
  onStart,
}: {
  ward: Unit;
  now: Instant;
  onStart: (
    admissionId: string,
    practice: RestrictivePractice,
    startedAt: Instant,
    lateEntryReason?: RestrictivePracticeLateEntryReason,
  ) => ReturnType<WardCommandDispatch>;
}) {
  const { admissions } = useWardFlowSelect("admissions");
  const check = useSeclusionStartCheck(now);
  const patientOf = usePatientOf();
  const formId = useId();
  const [admissionId, setAdmissionId] = useState("");
  const [practice, setPractice] = useState<RestrictivePractice | "">("");
  const time = useRestrictivePracticeTime(now, undefined, true);
  const save = useWardFormSave(ward.id);
  const stays = admissions.filter((stay) => stay.unitId === ward.id && stay.state === "occupied");
  const refusal =
    admissionId === ""
      ? "Choose the patient first."
      : practice === ""
        ? "Choose what is in use."
        : (time.refusal ?? check.refusal(ward, admissionId, practice, time.at));
  return (
    <fieldset
      className={styles.form}
      data-testid="seclusion-start-form"
      disabled={save.pending}
      style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}
    >
      <Field label="Patient">
        <Select
          value={admissionId}
          onChange={(event) => setAdmissionId(event.target.value)}
          data-testid="seclusion-start-patient"
        >
          <option value="">Choose a patient</option>
          {stays.map((stay) => (
            <option key={stay.id} value={stay.id}>
              {[patientOf(stay).formalName, check.awayWords(stay.id)].filter(Boolean).join(", ")}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="In use">
        <Select
          value={practice}
          onChange={(event) => setPractice(event.target.value as RestrictivePractice | "")}
          data-testid="seclusion-start-practice"
        >
          <option value="">Choose one</option>
          {RESTRICTIVE_PRACTICES.map((entry) => (
            <option key={entry.id} value={entry.id}>
              {entry.label}
            </option>
          ))}
        </Select>
      </Field>
      <TimeField label="Started at" time={time} testId="seclusion-start-time" />
      <RestrictivePracticeDateFields label="Started at" time={time} />
      <Button
        variant="pri"
        aria-disabled={refusal || save.pending ? "true" : undefined}
        aria-describedby={refusal ? `${formId}-reason` : undefined}
        onClick={() => {
          const startedAt = time.at;
          if (refusal || practice === "" || startedAt === undefined) return;
          // Cleared only once the record is accepted, so a refused or unconfirmed start keeps its answers.
          save.submit(
            () => onStart(admissionId, practice, startedAt, time.lateEntryReason),
            () => {
              setAdmissionId("");
              setPractice("");
              time.clear();
            },
          );
        }}
        data-testid="seclusion-start"
      >
        Record start
      </Button>
      {refusal ? (
        <div className={styles.formReason}>
          <DisabledReason id={`${formId}-reason`}>{refusal}</DisabledReason>
        </div>
      ) : null}
      <SaveAnswer save={save} testId="seclusion-start-failure" />
    </fieldset>
  );
}

function IncidentForm({
  now,
  onRecord,
}: {
  now: Instant;
  onRecord: (category: WardIncidentCategory, at: Instant) => ReturnType<WardCommandDispatch>;
}) {
  const formId = useId();
  const [category, setCategory] = useState<WardIncidentCategory | "">("");
  const time = useRestrictivePracticeTime(now);
  const save = useWardFormSave("incident");
  const refusal = category === "" ? "Choose the kind of incident first." : time.refusal;
  return (
    <fieldset
      className={styles.form}
      data-testid="seclusion-incident-form"
      disabled={save.pending}
      style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}
    >
      <Field label="Incident">
        <Select
          value={category}
          onChange={(event) => setCategory(event.target.value as WardIncidentCategory | "")}
          data-testid="seclusion-incident-category"
        >
          <option value="">Choose one</option>
          {WARD_INCIDENT_CATEGORIES.map((entry) => (
            <option key={entry.id} value={entry.id}>
              {entry.label}
            </option>
          ))}
        </Select>
      </Field>
      {/* Item 26: the incident time gets a one-tap Now; seclusion and restraint start and end
          times stay a deliberate typed entry. */}
      <TimeField label="Happened at" time={time} testId="seclusion-incident-time" now={now} />
      <RestrictivePracticeDateFields label="Happened at" time={time} />
      <Button
        variant="pri"
        aria-disabled={refusal || save.pending ? "true" : undefined}
        aria-describedby={refusal ? `${formId}-reason` : undefined}
        onClick={() => {
          const at = time.at;
          if (refusal || category === "" || at === undefined) return;
          save.submit(
            () => onRecord(category, at),
            () => {
              setCategory("");
              time.setText("");
            },
          );
        }}
        data-testid="seclusion-incident-record"
      >
        Record incident
      </Button>
      {refusal ? (
        <div className={styles.formReason}>
          <DisabledReason id={`${formId}-reason`}>{refusal}</DisabledReason>
        </div>
      ) : null}
      <SaveAnswer save={save} testId="seclusion-incident-failure" />
    </fieldset>
  );
}
