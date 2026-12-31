"use client";

import { useState } from "react";
import { ListPicker } from "@/components/wf";
import {
  RESTRICTIVE_PRACTICES,
  restrictivePracticeLabel,
  WARD_INCIDENT_CATEGORIES,
  wardIncidentLabel,
} from "../restrictive-practice/restrictive-practice-view";
import type { RestrictivePracticeEpisode, WardIncident } from "../restrictive-practice/ward-restrictive-practice";
import { formatInstantWithDay } from "../ward-clock";
import { useRealTimeField } from "../ward-entered-late-field";
import { useWardFlowClock } from "../ward-flow-provider";
import { useWardRaise } from "../ward-flow-raise";
import type { WardFlowRole } from "../ward-flow-roles";
import type { Unit } from "../ward-model";
import { CorrectEntryDialog } from "./correct-entry-dialog";

const acting = (unit: Pick<Unit, "id">, role: WardFlowRole) => ({
  unitId: unit.id,
  ...(role === "ward" ? { actingUnitId: unit.id } : {}),
});

/** Q11: corrects a seclusion or restraint entry. An end that is recorded can move, never go. */
export function CorrectEpisodeDialog({
  unit,
  episode,
  role,
  who,
  onClose,
}: {
  unit: Pick<Unit, "id" | "name">;
  episode: RestrictivePracticeEpisode;
  role: WardFlowRole;
  who?: string;
  onClose: () => void;
}) {
  const now = useWardFlowClock(0);
  const raise = useWardRaise(role);
  const [opened] = useState(episode);
  const [practice, setPractice] = useState(opened.practice);
  const testId = "ward-correct-episode";
  const started = useRealTimeField({
    testId: `${testId}-started`,
    label: "Started at",
    initial: opened.startedAt,
    required: true,
    asksReason: false,
  });
  const finished = opened.endedAt !== undefined;
  const ended = useRealTimeField({
    testId: `${testId}-ended`,
    label: "Ended at",
    initial: opened.endedAt,
    required: finished,
    asksReason: false,
  });
  const same = practice === opened.practice && started.at === opened.startedAt && ended.at === opened.endedAt;
  const backwards = started.at !== undefined && ended.at !== undefined && ended.at < started.at;
  const block =
    started.block ??
    (finished ? ended.block : undefined) ??
    (backwards ? "The end time cannot be before the start time" : same ? "Change something first" : undefined);
  const times =
    opened.endedAt === undefined
      ? `started ${formatInstantWithDay(opened.startedAt, now)}`
      : `${formatInstantWithDay(opened.startedAt, now)} to ${formatInstantWithDay(opened.endedAt, now)}`;
  return (
    <CorrectEntryDialog
      testId={testId}
      saveKey={`${opened.id}-correct`}
      who={who}
      recordedNow={`${restrictivePracticeLabel(opened.practice)}, ${times}`}
      block={block}
      onClose={onClose}
      onSave={(reason) =>
        raise("CORRECT_RESTRICTIVE_PRACTICE", {
          ...acting(unit, role),
          episodeId: opened.id,
          expectedStartedAt: opened.startedAt,
          expectedEndedAt: opened.endedAt ?? null,
          practice,
          startedAt: started.at ?? opened.startedAt,
          ...(finished ? { endedAt: ended.at ?? opened.endedAt } : {}),
          reason,
        })
      }
    >
      <ListPicker
        label="What was in use"
        value={practice}
        onChange={(next) => setPractice(RESTRICTIVE_PRACTICES.find((item) => item.id === next)?.id ?? opened.practice)}
        options={RESTRICTIVE_PRACTICES.map((item) => ({ value: item.id, label: item.label }))}
        required
        testId={`${testId}-practice`}
      />
      {started.field}
      {finished ? ended.field : null}
    </CorrectEntryDialog>
  );
}

/** Q11: corrects a ward incident's kind or time. Names no patient, as the entry itself. */
export function CorrectIncidentDialog({
  unit,
  incident,
  role,
  onClose,
}: {
  unit: Pick<Unit, "id" | "name">;
  incident: WardIncident;
  role: WardFlowRole;
  onClose: () => void;
}) {
  const now = useWardFlowClock(0);
  const raise = useWardRaise(role);
  const [opened] = useState(incident);
  const [category, setCategory] = useState(opened.category);
  const testId = "ward-correct-incident";
  const happened = useRealTimeField({
    testId: `${testId}-happened`,
    label: "Real time",
    initial: opened.at,
    required: true,
    asksReason: false,
  });
  const same = category === opened.category && happened.at === opened.at;
  return (
    <CorrectEntryDialog
      testId={testId}
      saveKey={`${opened.id}-correct`}
      who={unit.name}
      recordedNow={`${wardIncidentLabel(opened.category)}, ${formatInstantWithDay(opened.at, now)}`}
      block={happened.block ?? (same ? "Change something first" : undefined)}
      onClose={onClose}
      onSave={(reason) =>
        raise("CORRECT_WARD_INCIDENT", {
          ...acting(unit, role),
          incidentId: opened.id,
          expectedAt: opened.at,
          category,
          at: happened.at ?? opened.at,
          reason,
        })
      }
    >
      <ListPicker
        label="Incident"
        value={category}
        onChange={(next) =>
          setCategory(WARD_INCIDENT_CATEGORIES.find((item) => item.id === next)?.id ?? opened.category)
        }
        options={WARD_INCIDENT_CATEGORIES.map((item) => ({ value: item.id, label: item.label }))}
        required
        testId={`${testId}-category`}
      />
      {happened.field}
    </CorrectEntryDialog>
  );
}
