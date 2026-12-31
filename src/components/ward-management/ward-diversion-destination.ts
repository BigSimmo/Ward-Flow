/**
 * FE-02 (Josh, 26 Dec 2026; OA-29): where a diverted patient is going now. A person chooses it from
 * the network's own hospitals, emergency departments and wards, so it can never hold typed text or a
 * patient's name. It is optional and says "Destination not recorded" until someone chooses one.
 */
import { siteDirectory, allEmergencyDepartments, allUnits } from "@/components/ward-management/ward-sites";
import { finiteInstant } from "@/components/ward-management/ward-audit";
import type { Instant } from "@/components/ward-management/ward-clock";
import type { Movement, TransportJob } from "@/components/ward-management/ward-model";

export const DESTINATION_NOT_RECORDED = "Destination not recorded";

export type DiversionDestinationOption = { value: string; label: string; group: string };

function wardDestination(unit: { name: string; siteCode: string }): string {
  const site = siteDirectory.find((entry) => entry.code === unit.siteCode);
  return `${unit.name}, ${site?.name ?? unit.siteCode}`;
}

/** Every place a diversion can go to, without the ward the patient is no longer going to. */
export function diversionDestinationOptions(originalUnitId?: string): DiversionDestinationOption[] {
  return [
    ...siteDirectory.map((site) => ({ value: site.name, label: site.name, group: "Hospitals" })),
    ...allEmergencyDepartments().map((ed) => ({ value: ed.name, label: ed.name, group: "Emergency departments" })),
    ...allUnits()
      .filter((unit) => unit.id !== originalUnitId)
      .map((unit) => ({ value: wardDestination(unit), label: wardDestination(unit), group: "Wards" })),
  ];
}

export function isDiversionDestination(value: unknown, originalUnitId?: string): value is string {
  return (
    typeof value === "string" && diversionDestinationOptions(originalUnitId).some((option) => option.value === value)
  );
}

type Diversion = NonNullable<TransportJob["diversion"]>;

/** The new destination in words, or that nobody has recorded it. */
export function diversionDestinationWords(diversion: Pick<Diversion, "newDestination">): string {
  return diversion.newDestination ?? DESTINATION_NOT_RECORDED;
}

/** "New destination: Rockingham General Hospital", or "Destination not recorded". */
export function newDestinationLine(diversion: Pick<Diversion, "newDestination">): string {
  return diversion.newDestination === undefined
    ? DESTINATION_NOT_RECORDED
    : `New destination: ${diversion.newDestination}`;
}

/** A live diverted journey's diversion: the job has left for somewhere else and is not yet closed. */
export function liveDiversion(movement: Pick<Movement, "transport" | "closure">): Diversion | undefined {
  const job = movement.transport;
  if (movement.closure !== undefined || job?.cancelledAt !== undefined) return undefined;
  return job?.diversion;
}

/** The diversion and each later change of destination, oldest first, for a journey's own history. */
export function diversionHistory(
  job: Pick<TransportJob, "diversion"> | undefined,
): { key: string; at: Instant; text: string }[] {
  const diversion = job?.diversion;
  if (!diversion || finiteInstant(diversion.at) === null) return [];
  const changes = diversion.destinationChanges ?? [];
  const first = changes.length > 0 ? changes[0]!.previous : diversion.newDestination;
  return [
    {
      key: "diverted",
      at: diversion.at,
      text: `Diverted, ${diversion.reason.toLowerCase()}. ${newDestinationLine({ newDestination: first })}`,
    },
    ...changes.map((change, index) => ({
      key: `destination-${index}`,
      at: change.at,
      text:
        change.newDestination === undefined
          ? "New destination cleared"
          : `New destination ${change.previous === undefined ? "added" : "changed"}: ${change.newDestination}`,
    })),
  ];
}
