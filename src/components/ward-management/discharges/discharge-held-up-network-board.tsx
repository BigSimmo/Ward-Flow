"use client";

import { Download } from "lucide-react";

import { formatSheetMoment, type Instant } from "@/components/ward-management/ward-clock";
import { heldUpAnyDate } from "@/components/ward-management/ward-bed-availability";
import type { useClockZoneLabel } from "@/components/ward-management/use-clock-zone-label";
import { useEffectiveWardAccess } from "@/components/ward-management/shell/ward-access-store";
import type { BedRelease, Unit } from "@/components/ward-management/ward-model";
import type { DischargeRecord } from "@/components/ward-management/ward-discharge-records";
import { recordName, unitLabel } from "./discharge-board-model";
import { DischargeHeldUpNetwork, heldUpNetworkNamesShown } from "./discharge-held-up-network";

/** Item 122: whether this desk gets the network card (coordinator and bed manager desks only). */
export function useHeldUpNetworkShown(): boolean {
  return heldUpNetworkNamesShown(useEffectiveWardAccess().role);
}

type NetworkPeople = {
  releases: readonly BedRelease[];
  units: readonly Unit[];
  records: readonly DischargeRecord[];
};

export function peopleOf(records: readonly DischargeRecord[]) {
  const recordOf = (release: BedRelease) => records.find((candidate) => candidate.admissionId === release.admissionId);
  return {
    nameOf: (release: BedRelease) => {
      const record = recordOf(release);
      return record ? recordName(record) : null;
    },
    umrnOf: (release: BedRelease) => {
      const record = recordOf(release);
      return record?.identity.kind === "linked" ? record.identity.patient.umrn : null;
    },
  };
}

type NetworkExport = NetworkPeople & { now: Instant; dayZero: Date; zone: ReturnType<typeof useClockZoneLabel> };

/** "Export held up" in the page's Share menu, while the network row is on the page. */
export function heldUpExportItems(
  { releases, ...rest }: Omit<NetworkExport, "releases"> & { releases: NetworkExport["releases"] | false },
  onExportFailed: (note: string) => void,
) {
  if (!releases) return [];
  return [
    {
      id: "export-held-up",
      label: <span data-testid="ward-discharge-network-export">Export held up</span>,
      icon: Download,
      disabled: heldUpAnyDate(releases).length === 0,
      onSelect: () => exportHeldUpNetwork({ releases, ...rest }, onExportFailed),
    },
  ];
}

/** The network's held-up people through the page's own CSV builder, from the page's Share menu. */
function exportHeldUpNetwork(
  { releases, units, records, now, dayZero, zone }: NetworkExport,
  onExportFailed: (note: string) => void,
) {
  const { umrnOf } = peopleOf(records);
  void import("./discharge-export")
    .then(({ downloadDischargeReleases }) =>
      downloadDischargeReleases(
        heldUpAnyDate(releases).map((release) => ({ ...release, statusWord: "Held up" })),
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
          scope: "Held up across the network, every open discharge with a recorded hold-up",
        },
      ),
    )
    .catch(() => onExportFailed("Export is not available in this browser."));
}

/**
 * Item 122: the network held-up row as the Discharges page mounts it on the coordinator and bed
 * manager desks, with names and UMRNs read from the stays' records. Kept out of
 * `discharge-board.tsx` so that file stays under its line cap.
 */
export function DischargeHeldUpNetworkOnBoard({
  releases,
  units,
  records,
  dayZero,
  foldable,
  onOpen,
}: NetworkPeople & {
  dayZero: Date;
  /** Phone: the row folds, and its reasons open under it. */
  foldable: boolean;
  onOpen: (releaseId: string, opener: HTMLElement) => void;
}) {
  const { nameOf, umrnOf } = peopleOf(records);
  return (
    <DischargeHeldUpNetwork
      releases={releases}
      units={units}
      showNames
      nameFor={nameOf}
      umrnFor={umrnOf}
      dayZero={dayZero}
      foldable={foldable}
      onOpen={onOpen}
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
