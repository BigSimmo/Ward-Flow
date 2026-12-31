// What each ward carries for a desk that is not sent all of its records: the Ready counts and the bed
// times, never a stay or a person. Split out of `ward-access-scope.ts` unchanged (27 December 2026).
import type { Admission } from "@/components/ward-management/ward-admissions";
import type { ReadyCounts, Unit } from "@/components/ward-management/ward-model";
import { seatReplayOrder, seatStart } from "@/components/ward-management/ward/ward-bed-layout";
import { readyPartition } from "@/components/ward-management/ward-shared-ready";
import type { ScopableWorkspace } from "./ward-access-scope";

/**
 * Josh, 14 Nov 2026 ("all screens align"; Demo-Rules-RV2-17): "Beds ready now" read 24 on the ED,
 * community and Transport desks and 23 on the coordinator's, because those desks are not sent the
 * bed being made ready (a released stay's record) or other desks' named holds and pulls, so the
 * one rule (`readyPartition`) ran on less. Each ward whose records the desk is not sent now carries
 * its partition, worked out here from the whole workspace: seven counts, nothing about a person or
 * a record. The desk's own wards are left to its own records, so its own changes show at once.
 */
export function withReadyOutOfView(
  units: readonly Unit[],
  whole: ScopableWorkspace,
  wholeRecordsSent: (unitId: string) => boolean,
): readonly Unit[] {
  const releases = whole.bedReleases;
  if (releases === undefined) return units;
  const holds = [...whole.movements, ...whole.referrals];
  return units.map((unit) => {
    if (wholeRecordsSent(unit.id)) return unit;
    const counts = readyPartition(unit, whole.admissions, releases, holds);
    const staysOnly = readyPartition(unit, whole.admissions, releases, []);
    // The same object while the counts hold, so a desk's steady lists do not redraw every ward.
    const before = readyOutOfViewCopies.get(unit);
    if (
      before?.readyOutOfView &&
      before.readyOutOfViewStaysOnly &&
      sameReadyCounts(before.readyOutOfView, counts) &&
      sameReadyCounts(before.readyOutOfViewStaysOnly, staysOnly)
    )
      return before;
    const copy = { ...unit, readyOutOfView: counts, readyOutOfViewStaysOnly: staysOnly };
    readyOutOfViewCopies.set(unit, copy);
    return copy;
  });
}

const readyOutOfViewCopies = new WeakMap<Unit, Unit>();

function sameReadyCounts(a: ReadyCounts, b: ReadyCounts): boolean {
  return (Object.keys(a) as (keyof ReadyCounts)[]).every((key) => a[key] === b[key]);
}

/**
 * F-150 (audit G FS-4): a ward's bed numbers come from replaying all its stays (`wardStaySeats`).
 * A desk not sent some of an own ward's stays (a ward desk drops a departed stay after its hand-off
 * window) replayed fewer stays, so Dabakarn's beds 10, 11 and 12 read 12, 10 and 11 on the ward
 * desk. Each own ward now carries those stays as seat history: bed times only, under a stand-in id,
 * so nothing names the stay or the person. The replay breaks a tie on time by id, so each stand-in
 * is the id of the stay it follows in the replay order (or none), then a NUL and its rank: it sorts
 * exactly where the real id would among everything the desk replays.
 */
export function withSeatHistory(
  units: readonly Unit[],
  whole: readonly Admission[],
  sent: readonly Admission[],
  unitIn: (unitId: string) => boolean,
): readonly Unit[] {
  const sentIds = new Set(sent.map((admission) => admission.id));
  return units.map((unit) => {
    const stays = whole.filter((stay) => stay.unitId === unit.id && stay.state !== "waitlisted");
    if (!unitIn(unit.id) || stays.every((stay) => sentIds.has(stay.id))) return unit;
    // The released pull spans replay as `released:<id>` on every desk (`wardStaySeats`).
    const order: { start: number; id: string; stay?: Admission }[] = [
      ...stays.map((stay) => ({ start: seatStart(stay), id: stay.id, stay: sentIds.has(stay.id) ? undefined : stay })),
      ...(unit.releasedPullSpans ?? []).map((span) => ({ start: span.pulledAt, id: `released:${span.admissionId}` })),
    ].sort(seatReplayOrder);
    let before = "";
    const seatHistoryStays = order.flatMap(({ start, id, stay }, rank) => {
      if (rank > 0 && order[rank - 1].start !== start) before = "";
      if (stay === undefined) {
        before = id;
        return [];
      }
      const { state, pulledAt, arrivedAt, leftAt, bedKind, bedNumber } = stay;
      return [
        {
          id: `${before}\u0000${String(rank).padStart(6, "0")}`,
          state,
          pulledAt,
          arrivedAt,
          leftAt,
          // No key for an absent value: the shared state check refuses one set to undefined.
          ...(bedKind !== undefined && { bedKind }),
          ...(bedNumber !== undefined && { bedNumber }),
        },
      ];
    });
    return { ...unit, seatHistoryStays };
  });
}
