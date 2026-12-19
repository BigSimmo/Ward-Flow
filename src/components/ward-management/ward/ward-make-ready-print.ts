"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import type { MakeReadyRow } from "./ward-make-ready-model";
import { useOptionalSearchParams } from "./ward-screen-helpers";

/*
 * "Beds to make ready" on paper (item 123): while Every bed's "Being made ready" filter is on, the
 * Ward home tab shares its rows here and the printed bed list (`WardBedListPrint`) switches to those
 * beds, longest waiting first. Kept out of the Ward screen itself so its reviewed source stays as is.
 * Nothing is stored: the rows are cleared when the filter goes off or the tab closes. A link with
 * `?beds=making` opens the home tab on the filter, so the list is one link away, on a phone too (the
 * phone has no highlight row).
 */

let shared: readonly MakeReadyRow[] | undefined;
let sharedKey: string | undefined;
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const keyOf = (rows: readonly MakeReadyRow[] | undefined) =>
  rows?.map((row) => `${row.bedNumber}:${row.minutes}:${row.note ?? ""}`).join("|");

/** The home tab's rows while the filter is on; `undefined` when it is off. Same rows, no re-render. */
function shareMakeReadyPrintRows(rows: readonly MakeReadyRow[] | undefined) {
  const key = keyOf(rows);
  if (key === sharedKey) return;
  shared = rows;
  sharedKey = key;
  for (const listener of listeners) listener();
}

export function useMakeReadyPrintRows(): readonly MakeReadyRow[] | undefined {
  return useSyncExternalStore(
    subscribe,
    () => shared,
    () => undefined,
  );
}

/** The home tab's side: opens on the filter for `?beds=making`, and shares the rows while it is on. */
export function useMakeReadyFilter(rows: readonly MakeReadyRow[] | undefined, setBedFilter: (next: "making") => void) {
  // Outside the app router (a part rendered alone) there are no search params, so no filter is asked for.
  const requested = useOptionalSearchParams()?.get("beds") === "making";
  const applied = useRef(false);
  useEffect(() => {
    if (!requested || applied.current) return;
    applied.current = true;
    setBedFilter("making");
  }, [requested, setBedFilter]);
  useEffect(() => shareMakeReadyPrintRows(rows), [rows]);
  useEffect(() => () => shareMakeReadyPrintRows(undefined), []);
}
