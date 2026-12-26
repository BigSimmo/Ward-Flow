import type { WardFlowState } from "./ward-flow-reducer";

/** Any ward-resource update invalidates a capacity draft, including protected departures. */
export function advanceResourceRevisions(before: WardFlowState, after: WardFlowState): WardFlowState {
  if (after.units === before.units) return after;
  return {
    ...after,
    units: after.units.map((unit) => {
      const previous = before.units.find((candidate) => candidate.id === unit.id);
      if (!previous || previous === unit || (unit.allocatable.revision ?? 0) !== (previous.allocatable.revision ?? 0))
        return unit;
      return { ...unit, allocatable: { ...unit.allocatable, revision: (previous.allocatable.revision ?? 0) + 1 } };
    }),
  };
}
