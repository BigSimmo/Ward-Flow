"use client";

import { StatusGlyph } from "@/components/wf";
import { stageGroupOf, type HandoverRow } from "@/components/ward-management/handover/handover-model";
import type { WardAccess } from "@/components/ward-management/ward-role-access";
import { useEffectiveWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { useWardFlowClock, useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import type { Unit } from "@/components/ward-management/ward-model";
import { edById, edShortName } from "@/components/ward-management/ward-sites";
import styles from "./handover-refined.module.css";

/**
 * Role branches of the one Handover page (approved redesign, Josh, 31 Oct 2026). A ward desk with
 * one ward (the nurse in charge) sees that ward's sheet with no scope picker; an ED desk (the ED
 * clinician) sees its own department, holds no ward and never signs off. Everyone else sees the
 * coordinator's sheet.
 */
export type HandoverDesk = {
  /** The desk's one ward, when the desk is a ward desk with exactly one. */
  ownWard: Unit | undefined;
  /** An ED desk: no Beds tab, no bed counts and no sign-off. */
  edDesk: boolean;
  /** The ED desk's own department ("Peel ED"), named in place of "All records you can access". */
  edName: string | undefined;
};

export function handoverDeskOf(access: WardAccess, units: readonly Unit[]): HandoverDesk {
  const ids = access.role === "ward" && access.scope.kind === "ward" ? access.scope.unitIds : [];
  const ownWard = ids.length === 1 ? units.find((unit) => unit.id === ids[0]) : undefined;
  const edDesk = access.role === "ed";
  const edName = edDesk && access.scope.kind === "ed" ? edShortName(edById(access.scope.edId)) || undefined : undefined;
  return { ownWard, edDesk, edName };
}

const EMPTY_WORDS: Record<string, string> = {
  act: "nobody on act now",
  urg: "nobody flagged urgent",
  rel: "no stopped transport, no beds to release",
  bed: "nobody finding a ward",
  acc: "nobody awaiting a move",
  mov: "nobody moving",
};

/** The empty groups as one plain sentence ("No stopped transport, nobody awaiting a move"). */
function emptyGroupsSentence(groups: readonly { id: string; title: string }[]): string {
  const text = groups
    .map((group) => EMPTY_WORDS[group.id] ?? `nothing ${group.title.replace(/^Due/u, "due")}`)
    .join(", ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}
/** REG-292: read by the page with the rest of the desk's helpers. */
export { acceptedAtSameWard } from "@/components/ward-management/ward-ready-bed-promises";

/** The groups with nobody in them, named on one line instead of one empty row each. */
export function WardDeskEmptyGroups({
  groups,
  wardDesk = true,
}: {
  groups: readonly { id: string; title: string; rows: readonly HandoverRow[] }[];
  /** V2-25 (13 Dec 2026 audit): every desk names its empty groups on this one line, not as header rows. */
  wardDesk?: boolean;
}) {
  // Finding a ward is the coordinator's group (WARD_DESK_PILLS drops it), so the ward's line leaves it out.
  const empty = groups.filter((group) => group.rows.length === 0 && (!wardDesk || group.title !== "Finding a ward"));
  if (empty.length === 0) return null;
  // REG-108: a group's people can all be higher up (Act now takes them first), so it is never called
  // empty while someone at that stage is on the sheet: it says how many and where they are listed.
  const lifted = empty.map((group) => ({
    id: group.id,
    title: group.title,
    from: groups
      .filter((other) => other.id !== group.id)
      .map((other) => ({ title: other.title, n: other.rows.filter((row) => stageGroupOf(row) === group.id).length }))
      .filter((other) => other.n > 0),
  }));
  const nobody = lifted.filter((group) => group.from.length === 0);
  const elsewhere = lifted.filter((group) => group.from.length > 0);
  return (
    <div className={styles.tableFoot} data-testid="ward-handover-empty-groups">
      <StatusGlyph tone="success" size={8} />
      <span>
        {[
          ...(nobody.length > 0 ? [emptyGroupsSentence(nobody)] : []),
          ...elsewhere.map(
            (group) =>
              `${group.title}: ${group.from.map((other) => `${other.n} listed under ${other.title}`).join(", ")}`,
          ),
        ].join(". ")}
      </span>
    </div>
  );
}

/** The page title at every width: "0 moves to hand over" on a ward, "21 of 53 moves to hand over" elsewhere. */
export function movesToHandOver(n: number, total?: number): string {
  return `${n}${total === undefined ? "" : ` of ${total}`} ${(total ?? n) === 1 ? "move" : "moves"} to hand over`;
}

/** A one-ward desk's own figures under the title, by the rules its Discharges and Leave pages use. */
export function useWardFigures(): { pastDate: number; onLeave: number } | undefined {
  const { units, bedReleases, leaveBeds } = useWardFlowSelect("units", "bedReleases", "leaveBeds");
  const now = useWardFlowClock();
  const id = handoverDeskOf(useEffectiveWardAccess(), units).ownWard?.id;
  if (id === undefined) return undefined;
  return {
    pastDate: bedReleases.filter((r) => r.unitId === id && r.state !== "discharged" && r.expectedAt < now).length,
    onLeave: leaveBeds.filter((leave) => leave.unitId === id && !leave.absentWithoutLeave).length,
  };
}

/**
 * Highlight chips on a ward desk: Declined and Escalated are the coordinator's bed search, and a
 * ward does not learn another ward's refusal (FD-23), so they are left out here.
 */
export function deskChips<T extends { id: string }>(chips: readonly T[], wardDesk: boolean): readonly T[] {
  return wardDesk ? chips.filter((chip) => chip.id !== "dec" && chip.id !== "esc") : chips;
}
