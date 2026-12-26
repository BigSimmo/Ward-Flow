"use client";

import { formatSheetMoment, type Instant } from "@/components/ward-management/ward-clock";
import { useClockZoneLabel } from "@/components/ward-management/use-clock-zone-label";
import { useEffectiveWardAccess } from "@/components/ward-management/shell/ward-access-store";
import type { BedRelease, Unit } from "@/components/ward-management/ward-model";
import type { DischargeRecord } from "@/components/ward-management/ward-discharge-records";
import { recordedByLabel } from "@/components/ward-management/ward-flow-departure";
import { useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import {
  heldStayExportRow,
  heldUpStaysWithoutRelease,
  type HeldUpStay,
  recordName,
  unitLabel,
} from "./discharge-board-model";
import { DischargeHeldUpNetwork, heldUpNetworkNamesShown, type HeldUpPerson } from "./discharge-held-up-network";

/** Item 122: whether this desk gets the network card (coordinator and bed manager desks only). */
export function useHeldUpNetworkShown(): boolean {
  return heldUpNetworkNamesShown(useEffectiveWardAccess().role);
}

/**
 * Item 122: the network held-up card as the Discharges page mounts it on the coordinator and bed
 * manager desks, with names and UMRNs read from the stays' records and the page's own CSV export.
 * Kept out of `discharge-board.tsx` so that file stays under its line cap.
 */
export function DischargeHeldUpNetworkOnBoard({
  releases,
  units,
  records,
  now,
  dayZero,
  onOpen,
  onOpenStay,
  onExportFailed,
}: {
  releases: readonly BedRelease[];
  units: readonly Unit[];
  records: readonly DischargeRecord[];
  now: Instant;
  dayZero: Date;
  onOpen: (releaseId: string, opener: HTMLElement) => void;
  /** A held-up stay with no release opens its own record (N-07). */
  onOpenStay: (stay: HeldUpStay, opener: HTMLElement) => void;
  /** Shows the page's copy note when the export cannot run. */
  onExportFailed: (note: string) => void;
}) {
  const zone = useClockZoneLabel();
  const recordOf = (release: HeldUpPerson) =>
    records.find((candidate) => candidate.admissionId === release.admissionId);
  const umrnOf = (release: HeldUpPerson) => {
    const record = recordOf(release);
    return record?.identity.kind === "linked" ? record.identity.patient.umrn : null;
  };
  const { admissions } = useWardFlowSelect("admissions");
  const stays = heldUpStaysWithoutRelease(records, releases).map((stay): HeldUpPerson => {
    const entry = admissions
      .find((admission) => admission.id === stay.admissionId)
      ?.stayBlockRecords?.findLast((record) => record.blocker === stay.blockReason);
    const ward = units.find((unit) => unit.id === stay.unitId)?.name ?? stay.unitId;
    return { ...heldStayExportRow(stay), blockedBy: entry ? recordedByLabel(entry.by, ward) : null, stay };
  });
  return (
    <DischargeHeldUpNetwork
      releases={releases}
      stays={stays}
      units={units}
      showNames
      nameFor={(release) => {
        const record = recordOf(release);
        return record ? recordName(record) : null;
      }}
      umrnFor={umrnOf}
      now={now}
      dayZero={dayZero}
      onOpen={(person, opener) => (person.stay ? onOpenStay(person.stay, opener) : onOpen(person.id, opener))}
      onExport={(shown) => {
        void import("./discharge-export")
          .then(({ downloadDischargeReleases }) =>
            downloadDischargeReleases(
              shown.map((release) => ({ ...release, statusWord: "Held up" })),
              {
                umrnOf: (release) => umrnOf(release) ?? "UMRN not recorded",
                wardName: (unitId) =>
                  unitLabel(
                    units.find((unit) => unit.id === unitId),
                    unitId,
                  ),
                statusOf: (release) => release.statusWord,
                at: (instant) => formatSheetMoment(instant, dayZero),
              },
              {
                asAt: formatSheetMoment(now, dayZero, { includeYearAndZone: true, zone }),
                scope: "Held up across the network, everyone with a recorded hold-up",
              },
            ),
          )
          .catch(() => onExportFailed("Export is not available in this browser."));
      }}
    />
  );
}

/**
 * The "Held up by reason" band's cells (the hero band on the Discharges page): one per reason. A
 * reason's cell highlights its rows, and pressing the highlighted one clears it. Moved out of
 * `discharge-board.tsx` unchanged.
 */
export function heldUpReasonCells(
  reasons: readonly { id: string; label: string; count: number }[],
  highlight: { kind: string; id?: unknown } | null | undefined,
  clear: () => void,
  highlightOn: (next: { kind: "barrier"; id: string }) => void,
) {
  return reasons.map((barrier) => {
    const pressed = highlight?.kind === "barrier" && highlight.id === barrier.id;
    return {
      id: barrier.id,
      label: barrier.label,
      value: barrier.count,
      pressed,
      ariaLabel: `${barrier.label}: ${barrier.count} held up`,
      onClick: () => (pressed ? clear() : highlightOn({ kind: "barrier", id: barrier.id })),
    };
  });
}
