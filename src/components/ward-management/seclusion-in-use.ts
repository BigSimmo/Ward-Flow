import type { Instant } from "./ward-clock";
import type { LeaveBed } from "./ward-model-leave";
import {
  openEpisodes,
  type RestrictivePracticeEpisode,
  type WardRestrictivePractice,
} from "./restrictive-practice/ward-restrictive-practice";

/**
 * SECLUSION OR RESTRAINT IN USE, FOR ONE STAY (clinical sitting 26 Dec 2026, Q8). The one read the
 * bed, the bed panel, the patient page, Handover and the prints share, so none of them disagree. The
 * start is the time staff typed; nothing here works out a length, a review time or a legal limit
 * (D-72, D-93). Seclusion is named first when both are open, as the leaving refusal does.
 */
export type RestrictivePracticeInUse = {
  what: "Seclusion" | "Restraint";
  /** "Seclusion in use" */
  title: string;
  startedAt: Instant;
  recordedBy: string;
};

const isSeclusion = (episode: RestrictivePracticeEpisode) => episode.practice === "seclusion";

export function restrictivePracticeInUse(
  record: WardRestrictivePractice | undefined,
  admissionId: string,
): RestrictivePracticeInUse | undefined {
  const open = openEpisodes(record).filter((episode) => episode.admissionId === admissionId);
  const first = open.find(isSeclusion) ?? open[0];
  if (!first) return undefined;
  const what = isSeclusion(first) ? "Seclusion" : "Restraint";
  return { what, title: `${what} in use`, startedAt: first.startedAt, recordedBy: first.recordedBy };
}

/** The same read from the list of wards, for a screen that holds the stay and not its ward. */
export function stayRestrictivePracticeInUse(
  units: readonly { id: string; restrictivePractice?: WardRestrictivePractice }[],
  stay: { id: string; unitId: string } | undefined,
): RestrictivePracticeInUse | undefined {
  if (!stay) return undefined;
  return restrictivePracticeInUse(units.find((unit) => unit.id === stay.unitId)?.restrictivePractice, stay.id);
}

/** Q27g: why leave cannot start now. The engine's refusal and the page's own line are the same words. */
export function leaveStoppedByRestrictivePractice(inUse: RestrictivePracticeInUse | undefined): string | undefined {
  return inUse ? `Leave cannot start while ${inUse.what.toLowerCase()} is in use. Record the end first.` : undefined;
}

/**
 * Whether an episode put back in use by Undo contradicts what was recorded after it ended: the person
 * has left the ward, is on leave or absent, or the same kind is open again (Q8 and Q27g).
 */
export function restoredEpisodeConflicts(
  state: {
    units: readonly { id: string; restrictivePractice?: WardRestrictivePractice }[];
    admissions: readonly { id: string; unitId: string; state: string }[];
    leaveBeds: readonly Pick<
      LeaveBed,
      "admissionId" | "alreadyLeftReason" | "confirmedAt" | "recordedAt" | "absentWithoutLeave"
    >[];
  },
  episodeId: string | undefined,
): boolean {
  const unit = state.units.find((candidate) =>
    candidate.restrictivePractice?.episodes.some((episode) => episode.id === episodeId),
  );
  const episode = unit?.restrictivePractice?.episodes.find((candidate) => candidate.id === episodeId);
  if (!unit || !episode) return true;
  const stay = state.admissions.find((candidate) => candidate.id === episode.admissionId);
  if (!stay || stay.state !== "occupied" || stay.unitId !== unit.id) return true;
  // A leave recorded with a reason while the episode was in use stood beside it before, so it still may,
  // and so may one that was already open when a late start was entered.
  if (
    state.leaveBeds.some(
      (leave) =>
        leave.admissionId === stay.id &&
        leave.alreadyLeftReason === undefined &&
        episode.recordedAt <= (leave.recordedAt ?? leave.absentWithoutLeave?.recordedAt ?? leave.confirmedAt),
    )
  )
    return true;
  return (
    openEpisodes(unit.restrictivePractice).filter(
      (candidate) => candidate.admissionId === stay.id && candidate.practice === episode.practice,
    ).length > 1
  );
}
