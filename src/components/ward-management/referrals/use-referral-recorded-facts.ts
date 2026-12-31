import { useState } from "react";

import type { HomeRegion, Movement } from "../ward-model";
import type { Patient } from "../ward-patients";
import {
  catchmentFromRecord,
  recordedHomeRegion,
  recordedReferringSite,
  type RecordedRegion,
  type RegionRecordState,
} from "./referral-record-prefill";

type LiveMovement = Pick<Movement, "homeRegion"> | undefined;

/**
 * PJ-24 (Josh, 26 Dec 2026): the home region New referral starts with, from any retained record of
 * the person, and its "Check it" note. A kept draft holds its own answers, so it draws no note.
 */
export function useRecordedRegion(
  kept: boolean,
  patientId: string | undefined,
  liveMovement: LiveMovement,
  state: RegionRecordState,
) {
  const [fact, setFact] = useState<RecordedRegion>(() => {
    const opening = recordedHomeRegion(patientId, liveMovement, state);
    return kept ? { ...opening, note: undefined } : opening;
  });
  return {
    fact,
    /** Reads the next person's records when the patient is changed. */
    readRegion(nextId: string | undefined, nextMovement: LiveMovement): RecordedRegion {
      const next = recordedHomeRegion(nextId, nextMovement, state);
      setFact(next);
      return next;
    },
    /** The note, only while the field still holds the recorded value. */
    regionNoteFor: (shown: HomeRegion | "") => (fact.note && shown === fact.region ? fact.note : null),
  };
}

/** The region the field starts with. Records that disagree leave it blank, whatever the address says. */
export function startingRegion(fact: RecordedRegion, addressRegion: HomeRegion | undefined): HomeRegion | "" {
  return fact.region ?? (fact.disagree ? undefined : addressRegion) ?? "";
}

/** A region that says "Check it" never confirms the catchment by itself. */
export function recordConfirmsCatchment(
  fact: RecordedRegion,
  patient: Pick<Patient, "catchmentCommunityTeam"> | undefined,
  team: string,
): boolean {
  return !fact.note && catchmentFromRecord(patient, team, fact.region);
}

/**
 * PJ-24: "Referring service location". `known` (the opener, the kept draft, the desk or the live
 * journey) always wins; with none, a community service that is not the sender's own team gets its
 * location from its earlier referrals of this person, with the note. Changing the patient never replaces a typed answer.
 */
export function useReferringSite({
  known,
  kept,
  community,
  patientId,
  sendingTeam,
  state,
}: {
  known: string | undefined;
  kept: boolean;
  community: boolean;
  patientId: string | undefined;
  sendingTeam: string;
  state: RegionRecordState;
}) {
  const [fact, setFact] = useState(() =>
    kept || !community ? undefined : recordedReferringSite(patientId, sendingTeam, state),
  );
  const [originSiteCode, setOriginSiteCode] = useState(known ?? fact?.site ?? "");
  return {
    originSiteCode,
    setOriginSiteCode,
    readReferringSite(nextId: string | undefined) {
      if (!community || (originSiteCode && originSiteCode !== fact?.site)) return;
      const next = recordedReferringSite(nextId, sendingTeam, state);
      setFact(next);
      setOriginSiteCode(next?.site ?? "");
    },
    siteNote: community && fact?.site === originSiteCode ? fact.note : null,
  };
}
