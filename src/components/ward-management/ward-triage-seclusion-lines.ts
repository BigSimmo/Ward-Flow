// General audit 2 Jan 2027, fault 18 (Josh): a signed triage and each seclusion or restraint are one
// line each in Recent changes and History, never their detail. Each desk reads its own scoped copy, so
// a desk not sent the record gets no line.
import type { WardRestrictivePractice } from "@/components/ward-management/restrictive-practice/ward-restrictive-practice";
import { triagesFor, type TriageSignedRecord } from "@/components/ward-management/triage/triage-record";
import type { Instant } from "@/components/ward-management/ward-clock";

export type TriageSeclusionSource = {
  triages?: readonly TriageSignedRecord[];
  units: readonly { restrictivePractice?: WardRestrictivePractice }[];
};

/** At its end once it has ended, else at its start, so an open one never reads as finished. */
export function triageSeclusionLines(
  source: TriageSeclusionSource | null | undefined,
  patientId: string | undefined,
  admissionIds: readonly string[],
): { key: string; at: Instant; text: string }[] {
  if (!source) return [];
  return [
    ...triagesFor(source.triages, patientId).map((triage) => ({
      key: `triage-${triage.at}`,
      at: triage.at,
      text: "Triage signed",
    })),
    ...source.units
      .flatMap((unit) => unit.restrictivePractice?.episodes ?? [])
      .filter((episode) => admissionIds.includes(episode.admissionId))
      .map((episode) => ({
        key: episode.id,
        at: episode.endedAt ?? episode.startedAt,
        text: `${episode.practice === "seclusion" ? "Seclusion" : "Restraint"} ${episode.endedAt === undefined ? "started" : "ended"}`,
      })),
  ];
}
