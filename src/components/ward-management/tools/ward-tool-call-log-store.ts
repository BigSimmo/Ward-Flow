"use client";

/**
 * Call and log (Josh, 8 Nov 2026): what a ward told the coordinator on the phone, kept on this
 * device only, like Remind me. Every field is picked from a list (a ward, a fixed outcome, a time),
 * so nothing a person types is ever stored. Emptied at sign-out. It never changes a ward's bed
 * figures: only the ward confirms its own beds. Prototype only: synthetic data.
 */
import { useMemo } from "react";

import type { Instant } from "@/components/ward-management/ward-clock";
import { createDeviceList } from "./ward-tool-device-list";
import { onDemoDay, useDemoDayZero } from "./ward-tool-remind-store";

const CALL_OUTCOMES = ["as-shown", "later", "none", "no-answer"] as const;
export type CallOutcome = (typeof CALL_OUTCOMES)[number];

export type CallLogEntry = {
  id: string;
  wardId: string;
  /** Built from list values only: the ward's name. */
  wardLabel: string;
  outcome: CallOutcome;
  /** "A bed later today": about when, on the board clock. */
  bedAt?: Instant;
  /** Board clock time the call was logged. */
  at: Instant;
  /** The demo's day 0 (epoch ms) that `at` and `bedAt` count from (time audit C4). */
  dayZero: number;
};

const KEY = "wf-mock-tools-call-log";
const KEEP = 30;

function isEntry(value: unknown): value is CallLogEntry {
  if (typeof value !== "object" || value === null) return false;
  const e = value as Record<string, unknown>;
  return (
    typeof e.id === "string" &&
    typeof e.wardId === "string" &&
    typeof e.wardLabel === "string" &&
    typeof e.at === "number" &&
    typeof e.dayZero === "number" &&
    (e.bedAt === undefined || typeof e.bedAt === "number") &&
    (CALL_OUTCOMES as readonly unknown[]).includes(e.outcome)
  );
}

const list = createDeviceList(KEY, isEntry);

/** This demo day's calls. An earlier day's stay hidden, and go when the next call is logged. */
export function useCallLog(): readonly CallLogEntry[] {
  const stored = list.useList();
  const dayZero = useDemoDayZero();
  return useMemo(() => onDemoDay(stored, dayZero), [stored, dayZero]);
}

/** Newest first; the oldest drop off past the last thirty. */
export function addCallLog(input: Omit<CallLogEntry, "id">): void {
  list.change((entries) => {
    const id = `c-${Date.now().toString(36)}-${entries.length}`;
    return [{ ...input, id }, ...onDemoDay(entries, input.dayZero)].slice(0, KEEP);
  });
}

export function removeCallLog(id: string): void {
  list.change((entries) => entries.filter((entry) => entry.id !== id));
}
