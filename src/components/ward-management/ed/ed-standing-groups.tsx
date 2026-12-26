import type { ReactNode } from "react";
import { SAME_NAME_WORDS } from "@/components/ward-management/ward-same-name";
import { ED_STANDING_GROUPS, edStanding } from "@/components/ward-management/ward-still-listed";
import { Badge } from "@/components/wf";
import type { Movement } from "@/components/ward-management/ward-model";

/**
 * Clinical sitting 26 Dec 2026, Q13: everybody waiting comes first, in the chosen order; then the
 * people whose search ended but who are still here; then, always at the foot, "Left, on the way".
 */
export function edBoardGroups(patients: readonly Movement[]): {
  waiting: Movement[];
  groups: { id: string; title: string; people: Movement[] }[];
} {
  return {
    waiting: patients.filter((movement) => edStanding(movement) === undefined),
    groups: ED_STANDING_GROUPS.map((group) => ({
      ...group,
      people: patients.filter((movement) => edStanding(movement) === group.id),
    })).filter((group) => group.people.length > 0),
  };
}

/** The board's rows in that order, with a head before each group after the waiting people. */
export function edBoardRowsInGroups(
  patients: readonly Movement[],
  row: (movement: Movement) => ReactNode,
  head: (group: { id: string; title: string; count: number }) => ReactNode,
): ReactNode[] {
  const { waiting, groups } = edBoardGroups(patients);
  return [
    ...waiting.map(row),
    ...groups.flatMap(({ id, title, people }) => [head({ id, title, count: people.length }), ...people.map(row)]),
  ];
}

/** DA-055: the small tag beside a name whose surname somebody else on this list shares. */
export function SameNameTag({ show, testId }: { show: boolean; testId?: string }) {
  if (!show) return null;
  return (
    <span data-testid={testId}>
      <Badge tone="neutral" size="sm">
        {SAME_NAME_WORDS}
      </Badge>
    </span>
  );
}
