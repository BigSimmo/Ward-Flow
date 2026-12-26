"use client";

import { CorrectedEntry } from "../corrections/corrected-entry";
import { formatInstantWithDay, type Instant } from "../ward-clock";
import { restrictivePracticeLabel, wardIncidentLabel } from "./restrictive-practice-view";
import type { RestrictivePracticeEpisode, WardIncident } from "./ward-restrictive-practice";

/** Q11 (clinical sitting 26 Dec 2026): what a corrected seclusion or restraint entry said before. */
export function EarlierEpisodes({ episode, now }: { episode: RestrictivePracticeEpisode; now: Instant }) {
  return (episode.corrections ?? []).map(({ at, by, reason, previous }, index) => {
    const from = formatInstantWithDay(previous.startedAt, now);
    const times =
      previous.endedAt === undefined ? `started ${from}` : `${from} to ${formatInstantWithDay(previous.endedAt, now)}`;
    return (
      <CorrectedEntry
        key={`${at}-${index}`}
        entry={{ text: `${restrictivePracticeLabel(previous.practice)}, ${times}`, at, by, reason }}
        now={now}
      />
    );
  });
}

export function EarlierIncidents({ incident, now }: { incident: WardIncident; now: Instant }) {
  return (incident.corrections ?? []).map(({ at, by, reason, previous }, index) => (
    <CorrectedEntry
      key={`${at}-${index}`}
      entry={{
        text: `${wardIncidentLabel(previous.category)}, ${formatInstantWithDay(previous.at, now)}`,
        at,
        by,
        reason,
      }}
      now={now}
    />
  ));
}
