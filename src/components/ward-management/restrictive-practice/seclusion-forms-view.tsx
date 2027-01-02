"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";

import {
  Button,
  buttonClass,
  Card,
  CardBody,
  CardHead,
  Dialog,
  Field,
  ListPicker,
  RadioGroup,
  SearchField,
  SrOnly,
  StatusGlyph,
  TextInput,
  TimePresets,
  type WfTone,
} from "@/components/wf";

import { useEffectiveWardAccess } from "../shell/ward-access-store";
import { formatInstantWithDay, MINUTES_PER_DAY, splitDuration, type Instant } from "../ward-clock";
import { useWardFlowSelect } from "../ward-flow-provider";
import { useWardRaise } from "../ward-flow-raise";
import type { Unit } from "../ward-model";
import { usePatientOf } from "../ward-patient-name";
import { wardScrollBehavior } from "../ward-scroll";
import { ROLE_SCREENS } from "../ward-role-access";
import { useWardFormSave, type WardFormSave } from "../use-ward-form-save";
import { useUndoableStep } from "../use-undoable-step";
import {
  RESTRICTIVE_PRACTICES,
  WARD_INCIDENT_CATEGORIES,
  restrictivePracticeLabel,
  wardIncidentLabel,
} from "./restrictive-practice-view";
import {
  type RestrictivePractice,
  type RestrictivePracticeLateEntryReason,
  type SeclusionRoomStatus,
  type WardIncident,
  type WardIncidentCategory,
} from "./ward-restrictive-practice";
import { overlapRefusal } from "./restrictive-practice-clash";
import { useSeclusionStartCheck } from "./use-seclusion-start-check";
import { RestrictivePracticeDateFields, useRestrictivePracticeTime } from "./restrictive-practice-time-fields";
import { SeclusionEndedToday } from "./seclusion-ended-today";
import { EarlierEpisodes, EarlierIncidents } from "./seclusion-corrected";
import { CorrectEpisodeDialog, CorrectIncidentDialog } from "../corrections/correction-dialogs-lazy";
import {
  correctingDeskFor,
  correctionDeskRefusal,
  episodeCorrectionRefusal,
  roleOfLabel,
} from "../ward-record-corrections";
import styles from "./seclusion-forms-view.module.css";
import { useSeclusionSummary, type SeclusionLiveRow, type SeclusionRoomState } from "./seclusion-summary";
import { fieldsMatchEveryWord } from "@/components/ward-management/search/search-text";

/**
 * FS3 (Josh, 3 Nov 2026, Q29): seclusion and restraint IN USE NOW, as a view of the Forms page.
 * Finished episodes and incidents are the after-the-fact record and live in Governance, Registers.
 *
 * Still D-72, operational only: every time is one a person typed and is shown as typed. Nothing here
 * works out an order length, a review time, a running total or any other legal limit (R5, D-93). The
 * legal register (Forms 10 and 11 series) stays in the health service's own system.
 */
export const SECLUSION_GOVERNANCE_HREF = "/bedchart/governance?tab=registers";

/** Who marked the room, as the last part of a dotted line: a role reads in lower case, a name as typed. */
function markedBy(by: string): string {
  return /^nurse in charge$/i.test(by) ? "nurse in charge" : by;
}

const ROOM_STATE: Record<SeclusionRoomState, { label: string; tone: WfTone }> = {
  in_use: { label: "In use", tone: "warning" },
  out_of_service: { label: "Out of service", tone: "danger" },
  not_recorded: { label: "Not recorded", tone: "neutral" },
  available: { label: "Available", tone: "success" },
};

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
/** The patient search shows this many matches; more asks for more of the name. */
const MATCHES_SHOWN = 6;

function TimeBox({
  label,
  time,
  now,
  testId,
}: {
  label: string;
  time: ReturnType<typeof useRestrictivePracticeTime>;
  now: Instant;
  testId: string;
}) {
  return (
    <Field label={label} hint="HH:MM or am/pm">
      <div className={styles.timeRow}>
        <TextInput
          value={time.text}
          onChange={(event) => time.setText(event.target.value)}
          inputMode="text"
          autoComplete="off"
          placeholder="HH:MM or am/pm"
          className={styles.timeInput}
          data-testid={testId}
        />
        <TimePresets label={label} boardMinuteOfDay={now % MINUTES_PER_DAY} onPick={time.setText} legal />
      </div>
    </Field>
  );
}

function SaveLine({ save, testId }: { save: WardFormSave; testId: string }) {
  if (save.pending && !save.error)
    return (
      <p className={styles.note} role="status">
        Saving…
      </p>
    );
  return save.error ? (
    <p className={styles.error} role="alert" data-testid={testId}>
      {save.error}
    </p>
  ) : null;
}

/** Kit choice chips as one radio group: nothing pre-selected. */
function ChoiceChips<T extends string>({
  label,
  items,
  value,
  onChange,
  testId,
}: {
  label: string;
  items: readonly { id: T; label: string }[];
  value: T | "";
  onChange: (id: T) => void;
  testId: string;
}) {
  const labelId = useId();
  return (
    <div className={styles.choice}>
      <span id={labelId} className={styles.choiceLabel}>
        {label}
      </span>
      <RadioGroup aria-labelledby={labelId} className={styles.chips} data-testid={testId}>
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            role="radio"
            aria-checked={value === item.id}
            className={styles.chip}
            onClick={() => onChange(item.id)}
          >
            {item.label}
          </button>
        ))}
      </RadioGroup>
    </div>
  );
}

/** A one-off ask from the page top: open Start or Record incident here. `n` changes per tap. */
export type SeclusionAsk = { kind: "start" | "incident" | "room"; n: number };

export function SeclusionFormsView({
  startFor,
  ask,
  onAskSeen,
}: { startFor?: string; ask?: SeclusionAsk; onAskSeen?: () => void } = {}) {
  const access = useEffectiveWardAccess();
  const { now, admissions, role, visible, mayRecord, mayRecordIncident, live, endedToday, rooms, lastDay } =
    useSeclusionSummary();
  const raise = useWardRaise(role);
  const acting = (unit: Unit) => ({ unitId: unit.id, ...(role === "ward" ? { actingUnitId: unit.id } : {}) });
  // Item 29 (30 Nov 2026 rulings, friction challenge Q6): a marked room changes to its other state in
  // one tap with Undo, which marks it back. Room availability only: an episode's start and end stay
  // deliberate entries in their own dialogs. A room nobody has marked keeps the two-choice dialog.
  const { dispatch, rejections } = useWardFlowSelect("dispatch", "rejections");
  const { run: runStep, offer: offerStep } = useUndoableStep({ dispatch, rejections, now, routeRole: role });
  const markRoom = (unit: Unit, from: SeclusionRoomStatus) => {
    const to: SeclusionRoomStatus = from === "available" ? "out_of_service" : "available";
    const mark = (status: SeclusionRoomStatus, at: number) =>
      ({ type: "SET_SECLUSION_ROOM_STATUS", role, now: at, ...acting(unit), status }) as const;
    runStep(mark(to, now), {
      success: `${unit.name} seclusion room marked ${ROOM_STATE[to].label.toLowerCase()}`,
      undo: (at) => mark(from, at),
      undone: `${unit.name} seclusion room marked ${ROOM_STATE[from].label.toLowerCase()} again`,
    });
  };

  // Clinical sitting 26 Dec 2026, Q8: an end recorded in error comes back for five minutes.
  const undoEnd = (row: SeclusionLiveRow, at: number) =>
    ({
      type: "UNDO_BED_STEP",
      role,
      now: at,
      stayStep: "seclusion-end",
      episodeId: row.episode.id,
      ...(role === "ward" ? { actingUnitId: row.unit.id } : {}),
    }) as const;

  const startable = startFor ? admissions.find((stay) => stay.id === startFor && stay.state === "occupied") : undefined;
  const [startOpen, setStartOpen] = useState(startable !== undefined && mayRecord);
  const [ending, setEnding] = useState<SeclusionLiveRow | null>(null);
  const [roomFor, setRoomFor] = useState<Unit | null>(null);
  const [incidentOpen, setIncidentOpen] = useState(false);
  // Clinical sitting 26 Dec 2026, Q11: the desk that recorded an entry, or the coordinator, corrects it.
  const [correcting, setCorrecting] = useState<SeclusionLiveRow | null>(null);
  const [correctingIncident, setCorrectingIncident] = useState<{ unit: Unit; incident: WardIncident } | null>(null);
  const desk = correctingDeskFor(role, access);
  const mayCorrect = (row: SeclusionLiveRow) =>
    [{ start: true, end: false }, ...(row.episode.endedAt === undefined ? [] : [{ start: false, end: true }])].some(
      (changed) => episodeCorrectionRefusal(desk, row.episode, row.unit.id, changed) === null,
    );
  const mayCorrectIncident = (unit: Unit, incident: WardIncident) =>
    correctionDeskRefusal(desk, { by: roleOfLabel(incident.recordedBy), placeId: unit.id }) === null;
  const roomsRef = useRef<HTMLElement>(null);
  // Page tops (Josh, 9 Nov 2026): Start, Record incident and Room status sit in the page's top. A
  // new ask opens its dialog here (adjusted while rendering, React's pattern for state that follows a prop).
  // An ask made while this view was still loading counts, so start below any ask; the page drops an ask
  // once it is seen, so remounting this view never reopens an old one.
  const [askSeen, setAskSeen] = useState(0);
  if (ask && ask.n !== askSeen) {
    setAskSeen(ask.n);
    if (ask.kind === "start" && mayRecord) setStartOpen(true);
    if (ask.kind === "incident" && mayRecordIncident) setIncidentOpen(true);
    if (ask.kind === "room" && rooms.length === 1) setRoomFor(rooms[0]!.unit);
  }
  // Room status with several rooms: take the reader to the rooms list and its first Change.
  useEffect(() => {
    if (ask) onAskSeen?.();
    if (ask?.kind !== "room" || rooms.length === 1) return;
    const list = roomsRef.current;
    list?.scrollIntoView?.({ block: "start", behavior: wardScrollBehavior() });
    list?.querySelector<HTMLButtonElement>("button")?.focus({ preventScroll: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- Only a new ask (`ask.n`) moves focus; the rooms list or `onAskSeen` changing under it does not.
  }, [ask?.n]);
  // Ward desks cannot open Governance, so the last day's incidents stay readable here.
  const seesGovernance = ROLE_SCREENS[access.role].governance !== undefined;
  const incidentUnits = visible;

  return (
    <div className={styles.view} data-testid="seclusion-forms-view">
      {live.length === 0 ? (
        // Nothing in use: the page top says so ("None recorded as in use") and holds Start.
        <p className={styles.srOnly} data-testid="seclusion-live-empty">
          {mayRecord
            ? "No seclusion or restraint is recorded as in use."
            : "No seclusion or restraint is recorded as in use. The ward records it."}
        </p>
      ) : (
        <Card data-testid="seclusion-live">
          <CardHead title="In use now" meta={plural(live.length, "episode", "episodes")} level={2} />
          <ul className={styles.rows}>
            {live.map((row) => (
              <li key={row.episode.id} className={styles.row} data-testid="seclusion-live-row">
                <span className={styles.rowMain}>
                  <span className={styles.name}>{row.name}</span>
                  <span className={styles.detail}>
                    {row.unit.name}
                    {row.onWard ? "" : " · left the ward, end not recorded"}
                  </span>
                </span>
                <span className={styles.rowWhat}>
                  <span className={styles.tag}>
                    <StatusGlyph tone="warning" size={8} /> {restrictivePracticeLabel(row.episode.practice)}
                  </span>
                  <span className={styles.detail}>
                    Started {formatInstantWithDay(row.episode.startedAt, now)} · {row.episode.recordedBy}
                  </span>
                  <EarlierEpisodes episode={row.episode} now={now} />
                </span>
                {mayCorrect(row) ? (
                  <Button variant="ghost" size="sm" onClick={() => setCorrecting(row)} data-testid="seclusion-correct">
                    Correct
                  </Button>
                ) : null}
                {mayRecord ? (
                  <Button variant="sec" size="sm" onClick={() => setEnding(row)} data-testid="seclusion-end-open">
                    Record end
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        </Card>
      )}

      <SeclusionEndedToday
        rows={endedToday}
        now={now}
        mayRecord={mayRecord}
        mayCorrect={mayCorrect}
        onCorrect={setCorrecting}
        onUndo={(row) =>
          runStep(undoEnd(row, now), {
            success: `${restrictivePracticeLabel(row.episode.practice)} end undone for ${row.name}`,
            who: row.name,
          })
        }
      />

      <div className={styles.pair}>
        {/* V4-32 (13 Dec 2026 audit): Ward incidents runs full width first, and the rooms follow as a
            two-column grid, so neither leaves half the page empty. */}
        <Card data-testid="seclusion-incidents-card">
          {/* Record incident is the page top's chip. */}
          <CardHead
            title="Ward incidents"
            meta={`${lastDay.length} in the last day`}
            level={2}
            action={
              seesGovernance ? (
                <Link
                  href={SECLUSION_GOVERNANCE_HREF}
                  className={buttonClass({ variant: "ghost", size: "sm" })}
                  aria-label="Older ones in Governance"
                >
                  Older ones <span className={styles.wide}>in Governance</span>
                </Link>
              ) : undefined
            }
          />
          {lastDay.length > 0 ? (
            <ul className={styles.rows} data-testid="seclusion-incidents">
              {lastDay.map(({ unit, incident }) => (
                <li key={incident.id} className={styles.row}>
                  <span className={styles.rowMain}>
                    <span className={styles.name}>{wardIncidentLabel(incident.category)}</span>
                    <span className={styles.detail}>
                      {unit.name} · Recorded by {incident.recordedBy}
                    </span>
                    <EarlierIncidents incident={incident} now={now} />
                  </span>
                  <span className={styles.detail}>{formatInstantWithDay(incident.at, now)}</span>
                  {mayCorrectIncident(unit, incident) ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setCorrectingIncident({ unit, incident })}
                      data-testid="seclusion-incident-correct"
                    >
                      Correct
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : null}
        </Card>
        {/* The available count is the page top's figure ("6 / 7 rooms available"). */}
        <Card data-testid="seclusion-rooms" ref={roomsRef}>
          <CardHead title="Seclusion rooms" level={2} />
          {rooms.length === 0 ? (
            <CardBody>
              <p className={styles.note}>No secure ward is in this desk&apos;s view.</p>
            </CardBody>
          ) : (
            <ul className={styles.rows}>
              {rooms.map((row) => (
                <li key={row.unit.id} className={styles.row} data-testid={`seclusion-room-${row.unit.id}`}>
                  <span className={styles.rowMain}>
                    <span className={styles.name}>{row.unit.name}</span>
                    <span className={styles.detail}>
                      {row.recorded
                        ? `Marked ${formatInstantWithDay(row.recorded.at, now)} · ${splitDuration(Math.max(0, now - row.recorded.at))} ago · ${markedBy(row.recorded.by)}`
                        : "Nobody has marked it yet"}
                    </span>
                  </span>
                  <span className={styles.tag} data-state={row.state}>
                    <StatusGlyph tone={ROOM_STATE[row.state].tone} size={8} /> {ROOM_STATE[row.state].label}
                  </span>
                  {(() => {
                    const marked = row.unit.restrictivePractice?.seclusionRoom?.status;
                    if (marked === undefined)
                      return (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setRoomFor(row.unit)}
                          aria-label={`Mark room: ${row.unit.name} seclusion room`}
                        >
                          Mark room
                        </Button>
                      );
                    const other = marked === "available" ? "out_of_service" : "available";
                    return (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => markRoom(row.unit, marked)}
                        aria-label={`Mark ${ROOM_STATE[other].label.toLowerCase()}: ${row.unit.name} seclusion room`}
                        data-testid={`seclusion-room-toggle-${row.unit.id}`}
                      >
                        {`Mark ${ROOM_STATE[other].label.toLowerCase()}`}
                      </Button>
                    );
                  })()}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {startOpen ? (
        <StartDialog
          units={visible}
          now={now}
          initialStay={startable?.id}
          onClose={() => setStartOpen(false)}
          onStart={(unit, admissionId, practice, startedAt, lateEntryReason, who) => {
            const completion = raise("RECORD_RESTRICTIVE_PRACTICE_START", {
              ...acting(unit),
              admissionId,
              practice,
              startedAt,
              lateEntryReason,
            });
            // Bug-hunt card 4 (Josh, 7 Dec 2026): a start recorded in error comes back from its toast.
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
                  ...(role === "ward" ? { actingUnitId: unit.id } : {}),
                }),
                undone: `${restrictivePracticeLabel(practice)} start undone for ${who}`,
              },
              { completion },
            );
            return completion;
          }}
        />
      ) : null}
      {ending ? (
        <EndDialog
          row={ending}
          now={now}
          onClose={() => setEnding(null)}
          onEnd={(endedAt, lateEntryReason) => {
            const completion = raise("RECORD_RESTRICTIVE_PRACTICE_END", {
              ...acting(ending.unit),
              episodeId: ending.episode.id,
              endedAt,
              lateEntryReason,
            });
            offerStep(
              {
                success: `${restrictivePracticeLabel(ending.episode.practice)} ended`,
                who: ending.name,
                undo: (at) => undoEnd(ending, at),
                undone: `${restrictivePracticeLabel(ending.episode.practice)} end undone for ${ending.name}`,
              },
              { completion },
            );
            return completion;
          }}
        />
      ) : null}
      {correcting ? (
        <CorrectEpisodeDialog
          key={correcting.episode.id}
          unit={correcting.unit}
          episode={correcting.episode}
          role={role}
          who={`${correcting.name} · ${correcting.unit.name}`}
          onClose={() => setCorrecting(null)}
        />
      ) : null}
      {correctingIncident ? (
        <CorrectIncidentDialog
          key={correctingIncident.incident.id}
          unit={correctingIncident.unit}
          incident={correctingIncident.incident}
          role={role}
          onClose={() => setCorrectingIncident(null)}
        />
      ) : null}
      {roomFor ? (
        <RoomDialog
          unit={roomFor}
          onClose={() => setRoomFor(null)}
          onMark={(status) => raise("SET_SECLUSION_ROOM_STATUS", { ...acting(roomFor), status })}
        />
      ) : null}
      {incidentOpen ? (
        <IncidentDialog
          units={incidentUnits}
          now={now}
          onClose={() => setIncidentOpen(false)}
          onRecord={(unit, category, at) => raise("RECORD_WARD_INCIDENT", { ...acting(unit), category, at })}
        />
      ) : null}
    </div>
  );
}

type Raised = ReturnType<ReturnType<typeof useWardRaise>>;

function StartDialog({
  units,
  now,
  initialStay,
  onClose,
  onStart,
}: {
  units: readonly Unit[];
  now: Instant;
  initialStay?: string;
  onClose: () => void;
  onStart: (
    unit: Unit,
    admissionId: string,
    practice: RestrictivePractice,
    startedAt: Instant,
    lateEntryReason: RestrictivePracticeLateEntryReason | undefined,
    who: string,
  ) => Raised;
}) {
  const { admissions } = useWardFlowSelect("admissions");
  const check = useSeclusionStartCheck(now);
  const patientOf = usePatientOf();
  const [query, setQuery] = useState("");
  const [admissionId, setAdmissionId] = useState(initialStay ?? "");
  const [practice, setPractice] = useState<RestrictivePractice | "">("");
  const time = useRestrictivePracticeTime(now, undefined, true);
  const save = useWardFormSave("seclusion-start");
  const unitIds = new Set(units.map((unit) => unit.id));
  const stays = admissions
    .filter((stay) => stay.state === "occupied" && stay.unitId !== undefined && unitIds.has(stay.unitId))
    .map((stay) => {
      const who = patientOf(stay);
      return { stay, name: who.formalName, umrn: who.umrn, unit: units.find((unit) => unit.id === stay.unitId)! };
    });
  const chosen = stays.find((entry) => entry.stay.id === admissionId);
  // Search audit, 8 Nov 2026: every word in any order, and the UMRN too, as other patient pickers do.
  const needle = query.trim();
  const allMatches =
    needle === ""
      ? []
      : stays.filter((entry) => fieldsMatchEveryWord(needle, [entry.name, entry.umrn, entry.unit.name]));
  const matches = allMatches.slice(0, MATCHES_SHOWN);
  const refusal = !chosen
    ? "Choose the patient first."
    : practice === ""
      ? "Choose what is in use."
      : (time.refusal ?? check.refusal(chosen.unit, chosen.stay.id, practice, time.at));
  const placeLine = (entry: (typeof stays)[number]) =>
    [entry.unit.name, check.awayWords(entry.stay.id)].filter(Boolean).join(" · ");
  return (
    <Dialog
      open
      onClose={onClose}
      title="Start seclusion or restraint"
      description="Record the time it started."
      size="md"
      secondary={[{ label: "Cancel", onAction: onClose }]}
      primary={{
        label: "Record start",
        loading: save.pending,
        disabledReason: refusal ?? undefined,
        onAction: () => {
          if (!chosen || practice === "" || time.at === undefined || refusal) return;
          const startedAt = time.at;
          save.submit(
            () => onStart(chosen.unit, chosen.stay.id, practice, startedAt, time.lateEntryReason, chosen.name),
            onClose,
          );
        },
      }}
      data-testid="seclusion-start-dialog"
    >
      <fieldset
        className={styles.form}
        disabled={save.pending}
        style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}
      >
        {chosen ? (
          <div className={styles.picked} data-testid="seclusion-start-chosen">
            <span className={styles.rowMain}>
              <span className={styles.name}>{chosen.name}</span>
              <span className={styles.detail}>{placeLine(chosen)}</span>
            </span>
            <Button variant="ghost" size="sm" onClick={() => setAdmissionId("")}>
              Change
            </Button>
          </div>
        ) : (
          <div className={styles.choice}>
            <SearchField
              label="Find the patient"
              placeholder="Surname or ward"
              value={query}
              onValueChange={setQuery}
              data-sheet-autofocus
            />
            {matches.length > 0 ? (
              <ul className={styles.matches} data-testid="seclusion-start-matches">
                {matches.map((entry) => (
                  <li key={entry.stay.id}>
                    <button type="button" className={styles.match} onClick={() => setAdmissionId(entry.stay.id)}>
                      <span className={styles.name}>{entry.name}</span>
                      <span className={styles.detail}>{placeLine(entry)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
            {allMatches.length > matches.length ? (
              <p className={styles.note} role="status" aria-atomic="true" data-testid="seclusion-start-more">
                Showing {matches.length} of {allMatches.length}
                <SrOnly>, sample data</SrOnly>, type more of the name.
              </p>
            ) : null}
            {matches.length === 0 && needle !== "" ? (
              <p className={styles.note}>No patient on these wards matches.</p>
            ) : null}
          </div>
        )}
        <ChoiceChips
          label="What is in use"
          items={RESTRICTIVE_PRACTICES}
          value={practice}
          onChange={setPractice}
          testId="seclusion-start-practice"
        />
        <TimeBox label="Started at" time={time} now={now} testId="seclusion-start-time" />
        <RestrictivePracticeDateFields label="Started at" time={time} />
        <SaveLine save={save} testId="seclusion-start-failure" />
      </fieldset>
    </Dialog>
  );
}

function EndDialog({
  row,
  now,
  onClose,
  onEnd,
}: {
  row: SeclusionLiveRow;
  now: Instant;
  onClose: () => void;
  onEnd: (endedAt: Instant, lateEntryReason?: RestrictivePracticeLateEntryReason) => Raised;
}) {
  const time = useRestrictivePracticeTime(now, row.episode.startedAt, true);
  const save = useWardFormSave(row.episode.id);
  const refusal =
    time.refusal ??
    (time.at === undefined
      ? undefined
      : overlapRefusal(
          row.unit.restrictivePractice?.episodes ?? [],
          row.episode.admissionId,
          { ...row.episode, endedAt: time.at },
          now,
          row.episode,
        ));
  return (
    <Dialog
      open
      onClose={onClose}
      title={`Record end of ${restrictivePracticeLabel(row.episode.practice).toLowerCase()}`}
      description={`${row.name} · ${row.unit.name} · started ${formatInstantWithDay(row.episode.startedAt, now)}`}
      size="sm"
      secondary={[{ label: "Cancel", onAction: onClose }]}
      primary={{
        label: "Save end time",
        loading: save.pending,
        disabledReason: refusal ?? undefined,
        onAction: () => {
          const endedAt = time.at;
          if (refusal || endedAt === undefined) return;
          save.submit(() => onEnd(endedAt, time.lateEntryReason), onClose);
        },
      }}
      data-testid="seclusion-end-dialog"
    >
      <fieldset
        className={styles.form}
        disabled={save.pending}
        style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}
      >
        <TimeBox label="Ended at" time={time} now={now} testId="seclusion-end-time" />
        <RestrictivePracticeDateFields label="Ended at" time={time} />
        <p className={styles.note}>Once ended, it shows under Ended today and is kept in Governance, Registers.</p>
        <SaveLine save={save} testId="seclusion-end-failure" />
      </fieldset>
    </Dialog>
  );
}

const ROOM_CHOICES: readonly { id: SeclusionRoomStatus; label: string }[] = [
  { id: "available", label: "Available" },
  { id: "out_of_service", label: "Out of service" },
];

function RoomDialog({
  unit,
  onClose,
  onMark,
}: {
  unit: Unit;
  onClose: () => void;
  onMark: (status: SeclusionRoomStatus) => Raised;
}) {
  const current = unit.restrictivePractice?.seclusionRoom?.status;
  const [status, setStatus] = useState<SeclusionRoomStatus | "">("");
  const save = useWardFormSave(`${unit.id}-room`);
  const refusal =
    status === "" ? "Choose the room's state." : status === current ? "The room is already marked this way." : null;
  return (
    <Dialog
      open
      onClose={onClose}
      title={`${unit.name} seclusion room`}
      description="Everyone sees the new state at once, until it is changed again."
      size="sm"
      secondary={[{ label: "Cancel", onAction: onClose }]}
      primary={{
        label: "Save",
        loading: save.pending,
        disabledReason: refusal ?? undefined,
        onAction: () => {
          if (refusal || status === "") return;
          save.submit(() => onMark(status), onClose);
        },
      }}
      data-testid="seclusion-room-dialog"
    >
      <fieldset
        className={styles.form}
        disabled={save.pending}
        style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}
      >
        <ChoiceChips
          label="Mark the room"
          items={ROOM_CHOICES}
          value={status}
          onChange={setStatus}
          testId="seclusion-room-choice"
        />
        <SaveLine save={save} testId="seclusion-room-failure" />
      </fieldset>
    </Dialog>
  );
}

/** Up to this many wards the incident dialog draws each as a chip; more are a search-and-pick row. */
const WARD_CHIPS_UP_TO = 8;

function IncidentDialog({
  units,
  now,
  onClose,
  onRecord,
}: {
  units: readonly Unit[];
  now: Instant;
  onClose: () => void;
  onRecord: (unit: Unit, category: WardIncidentCategory, at: Instant) => Raised;
}) {
  const [unitId, setUnitId] = useState(units.length === 1 ? units[0]!.id : "");
  const [category, setCategory] = useState<WardIncidentCategory | "">("");
  const time = useRestrictivePracticeTime(now);
  const save = useWardFormSave("incident");
  const unit = units.find((entry) => entry.id === unitId);
  const refusal = !unit
    ? "Choose the ward first."
    : category === ""
      ? "Choose the kind of incident first."
      : time.refusal;
  return (
    <Dialog
      open
      onClose={onClose}
      title="Record a ward incident"
      description="Names no patient. The incident report itself stays in the health service's own system."
      size="md"
      secondary={[{ label: "Cancel", onAction: onClose }]}
      primary={{
        label: "Record incident",
        loading: save.pending,
        disabledReason: refusal ?? undefined,
        onAction: () => {
          const at = time.at;
          if (!unit || category === "" || at === undefined || refusal) return;
          save.submit(() => onRecord(unit, category, at), onClose);
        },
      }}
      data-testid="seclusion-incident-dialog"
    >
      <fieldset
        className={styles.form}
        disabled={save.pending}
        style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}
      >
        {units.length > WARD_CHIPS_UP_TO ? (
          // D3 (friction challenge): past about eight wards the chips pushed the incident kinds half a
          // screen down, so the ward is one search-and-pick row, in alphabetical order.
          <ListPicker
            label="Ward"
            value={unitId === "" ? null : unitId}
            onChange={(value) => setUnitId(value ?? "")}
            options={[...units]
              .sort((a, b) => a.name.localeCompare(b.name))
              .map((entry) => ({ value: entry.id, label: entry.name }))}
            placeholder="Search for a ward"
            required
            testId="seclusion-incident-ward"
          />
        ) : units.length > 1 ? (
          <ChoiceChips
            label="Ward"
            items={units.map((entry) => ({ id: entry.id, label: entry.name }))}
            value={unitId}
            onChange={setUnitId}
            testId="seclusion-incident-ward"
          />
        ) : null}
        <ChoiceChips
          label="Incident"
          items={WARD_INCIDENT_CATEGORIES}
          value={category}
          onChange={setCategory}
          testId="seclusion-incident-category"
        />
        <TimeBox label="Happened at" time={time} now={now} testId="seclusion-incident-time" />
        <RestrictivePracticeDateFields label="Happened at" time={time} />
        <SaveLine save={save} testId="seclusion-incident-failure" />
      </fieldset>
    </Dialog>
  );
}
