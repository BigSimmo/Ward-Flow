"use client";
// Clinical sitting 26 Dec 2026, Q26: where each community team's opening hours and closed days are
// entered. No team's real hours are held, so nothing is filled in: every day starts unanswered, and
// a team's reply clock keeps running day and night until its hours are saved.

import { useMemo, useState } from "react";
import { Button, DateField, Field, ListPicker, Segmented, TimeField } from "@/components/wf";
import {
  WEEK_DAYS,
  type CommunityTeamHours,
  type CommunityTeamHoursByTeam,
  type OpenSpan,
} from "@/components/ward-management/community-team-hours";
import { communityTeamOptions } from "@/components/ward-management/referrals/referral-destination-options";
import { useWardFormSave } from "@/components/ward-management/use-ward-form-save";
import { formatDateOfBirth } from "@/components/ward-management/ward-patients";
import type { WardConfiguration } from "@/components/ward-management/ward-configuration";
import type { WardRaise } from "@/components/ward-management/ward-flow-raise";
import { SaveFailedLine } from "@/components/ward-management/ward-save-failed-line";
import styles from "./settings-community-hours.module.css";

type DayDraft = { answer: "" | "open" | "closed"; open: string; close: string };
type Draft = { days: DayDraft[]; holidays: "" | "closed" | "open"; dates: string[] };

const EMPTY_DAY: DayDraft = { answer: "", open: "", close: "" };
const EMPTY: Draft = { days: WEEK_DAYS.map(() => EMPTY_DAY), holidays: "", dates: [] };

const toClock = (minutes: number) =>
  `${String(Math.floor(minutes / 60) % 24).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
const toMinutes = (clock: string) => {
  const [hour, minute] = clock.split(":").map(Number);
  return clock === "" ? Number.NaN : hour! * 60 + minute!;
};

function draftOf(hours: CommunityTeamHours | undefined): Draft {
  if (!hours) return EMPTY;
  return {
    days: hours.week.map((span) =>
      span
        ? { answer: "open", open: toClock(span.open), close: toClock(span.close) }
        : { answer: "closed", open: "", close: "" },
    ),
    holidays: hours.closedPublicHolidays ? "closed" : "open",
    dates: [...hours.closedDates],
  };
}

/** The day's span, or why it cannot be saved. Midnight as a closing time is the end of the day. */
function spanOf(day: DayDraft): OpenSpan | null | string {
  if (day.answer === "") return "Choose open or closed";
  if (day.answer === "closed") return null;
  const open = toMinutes(day.open);
  const close = toMinutes(day.close) === 0 ? 24 * 60 : toMinutes(day.close);
  if (Number.isNaN(open) || Number.isNaN(close)) return "Enter both times";
  if (open % 15 !== 0 || close % 15 !== 0) return "Use quarter hours";
  return close > open ? { open, close } : "Closing must be after opening";
}

export function SettingsCommunityHours({
  configuration,
  raise,
  blockReason,
}: {
  configuration: WardConfiguration;
  raise: WardRaise;
  blockReason?: string;
}) {
  const teams = useMemo(() => communityTeamOptions(), []);
  const saved: CommunityTeamHoursByTeam = configuration.communityTeamHours ?? {};
  const [baseline, setBaseline] = useState<CommunityTeamHours>();
  const [team, setTeam] = useState("");
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [date, setDate] = useState("");
  const [showErrors, setShowErrors] = useState(false);
  const [note, setNote] = useState("");
  const save = useWardFormSave("settings-community-hours");
  const entered = Object.keys(saved).length;

  const change = (next: Draft) => {
    setDraft(next);
    setNote("");
  };
  const choose = (next: string) => {
    setTeam(next);
    setBaseline(saved[next]);
    change(draftOf(saved[next]));
    setDate("");
    setShowErrors(false);
  };
  const setDay = (index: number, patch: Partial<DayDraft>) =>
    change({ ...draft, days: draft.days.map((day, i) => (i === index ? { ...day, ...patch } : day)) });

  const spans = draft.days.map(spanOf);
  const allClosed = spans.every((span) => span === null);
  const ready = spans.every((span) => typeof span !== "string") && !allClosed && draft.holidays !== "";

  const write = (hours: CommunityTeamHours | undefined, words: string) => {
    const base = { ...saved };
    if (baseline) base[team] = baseline;
    else delete base[team];
    const next: Record<string, CommunityTeamHours> = { ...base };
    if (hours) next[team] = hours;
    else delete next[team];
    save.submit(
      () =>
        raise("SET_CONFIGURATION", {
          payload: { ...configuration, communityTeamHours: next },
          baseConfiguration: { ...configuration, communityTeamHours: base },
        }),
      () => {
        setBaseline(hours);
        setNote(words);
        setShowErrors(false);
        if (!hours) setDraft(EMPTY);
      },
    );
  };
  const submit = () => {
    if (!ready) return setShowErrors(true);
    write(
      {
        week: spans as (OpenSpan | null)[],
        closedPublicHolidays: draft.holidays === "closed",
        closedDates: [...draft.dates].sort(),
      },
      `Hours saved for ${team}.`,
    );
  };

  return (
    <div className={styles.card} data-testid="ward-settings-community-hours">
      <p className={styles.note}>
        The reply clock for a community team counts its open hours only, once its hours are entered here. Until then it
        runs day and night.{" "}
        {entered === 0 ? "No team has hours entered." : `${entered} of ${teams.length} teams entered.`}
      </p>
      <ListPicker
        label="Community team"
        placeholder="Choose a team"
        value={team === "" ? null : team}
        onChange={(next) => choose(next ?? "")}
        options={teams.map((name) => ({ value: name, label: saved[name] ? `${name}, entered` : name }))}
        testId="ward-settings-community-hours-team"
      />
      {team === "" ? null : (
        <>
          <ul className={styles.days}>
            {WEEK_DAYS.map((name, index) => {
              const day = draft.days[index]!;
              const problem = spans[index];
              return (
                <li key={`${team}-${name}`} className={styles.day}>
                  <span className={styles.dayName}>{name}</span>
                  <Segmented<DayDraft["answer"]>
                    label={`${name} open or closed`}
                    size="sm"
                    value={day.answer}
                    onChange={(answer) => setDay(index, { answer })}
                    items={[
                      { id: "open", label: "Open" },
                      { id: "closed", label: "Closed" },
                    ]}
                  />
                  {day.answer === "open" ? (
                    <span className={styles.times}>
                      <TimeField
                        aria-label={`${name} opens`}
                        value={day.open}
                        onValueChange={(open) => setDay(index, { open })}
                      />
                      <span>to</span>
                      <TimeField
                        aria-label={`${name} closes`}
                        value={day.close}
                        onValueChange={(close) => setDay(index, { close })}
                      />
                    </span>
                  ) : null}
                  {showErrors && typeof problem === "string" ? <span className={styles.error}>{problem}</span> : null}
                </li>
              );
            })}
          </ul>
          <Field
            label="WA public holidays"
            error={showErrors && draft.holidays === "" ? "Choose closed or open as usual" : undefined}
          >
            <Segmented<Draft["holidays"]>
              label="WA public holidays"
              size="sm"
              value={draft.holidays}
              onChange={(holidays) => change({ ...draft, holidays })}
              items={[
                { id: "closed", label: "Closed" },
                { id: "open", label: "Open as usual" },
              ]}
            />
          </Field>
          <div className={styles.dates}>
            <Field label="Other closed days (optional)">
              <DateField value={date} onValueChange={setDate} />
            </Field>
            <Button
              size="sm"
              disabledReason={date === "" ? "Enter a date first." : undefined}
              onClick={() => {
                if (!draft.dates.includes(date)) change({ ...draft, dates: [...draft.dates, date].sort() });
                setDate("");
              }}
            >
              Add closed day
            </Button>
          </div>
          {draft.dates.length > 0 ? (
            <ul className={styles.days}>
              {draft.dates.map((closed) => (
                <li key={closed} className={styles.day}>
                  <span className={styles.dayName}>{formatDateOfBirth(closed)}</span>
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Remove ${formatDateOfBirth(closed)}`}
                    onClick={() => change({ ...draft, dates: draft.dates.filter((entry) => entry !== closed) })}
                  >
                    Remove
                  </Button>
                </li>
              ))}
            </ul>
          ) : null}
          {showErrors && allClosed ? <p className={styles.error}>Enter at least one open day.</p> : null}
          <SaveFailedLine save={save} />
          <div className={styles.actions}>
            {saved[team] ? (
              <Button
                variant="ghost"
                disabledReason={blockReason ?? (save.pending ? "Saving." : undefined)}
                onClick={() => write(undefined, `Hours removed for ${team}. Its reply clock runs day and night.`)}
              >
                Remove hours
              </Button>
            ) : null}
            <Button
              variant="pri"
              disabledReason={blockReason ?? (save.pending ? "Saving." : undefined)}
              onClick={submit}
              data-testid="ward-settings-community-hours-save"
            >
              Save hours
            </Button>
          </div>
        </>
      )}
      {note ? (
        <p role="status" className={styles.note}>
          {note}
        </p>
      ) : null}
    </div>
  );
}
