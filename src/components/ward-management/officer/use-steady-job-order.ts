"use client";

import { useState } from "react";

/**
 * REG-265: while a job's panel is open its place in the list ("2 of 13") holds, even as recording a
 * step moves it down the priority order. The order is taken when a panel opens and let go when it
 * closes; jobs that leave drop out, and new ones join at the end.
 */
export function useSteadyJobOrder<T extends { id: string }>(sorted: readonly T[], open: boolean): readonly T[] {
  const [held, setHeld] = useState<readonly string[] | null>(null);
  if (open && held === null) setHeld(sorted.map((job) => job.id));
  if (!open && held !== null) setHeld(null);
  if (!open || held === null) return sorted;
  const byId = new Map(sorted.map((job) => [job.id, job]));
  const kept = held.flatMap((id) => byId.get(id) ?? []);
  const known = new Set(held);
  return [...kept, ...sorted.filter((job) => !known.has(job.id))];
}
