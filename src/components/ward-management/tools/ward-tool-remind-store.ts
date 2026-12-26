"use client";

/**
 * Tools mock-up (Q323): the person's own reminders, kept on this device only. Every field is picked
 * from a list (a ward, a bed number, a movement's record number, a fixed reason), so nothing a
 * person types is ever stored. Emptied at sign-out. Prototype only: synthetic data.
 */
import { useMemo } from "react";

import { createBrowserStore } from "@/lib/client-store-factory";
import { onWardDemoReset, onWardSessionEnd } from "@/components/ward-management/ward-browser-data";
import type { Instant } from "@/components/ward-management/ward-clock";
import { useOptionalWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import type { Referral } from "@/components/ward-management/ward-model";
import { siteByCode } from "@/components/ward-management/ward-sites";
import { encodeRecordAddress } from "@/components/ward-management/shell/ward-record-address";

/**
 * Root cause 5.2 (Josh approved, 13 Nov 2026, Q8): reminders and the call log are kept in this
 * browser only, in demo and signed-in modes alike, and are not part of the shared record. Every
 * place they are shown or made says so in these words. Moving them into the shared record comes later.
 */
export const DEVICE_ONLY_LABEL = "On this device only";

export const REMIND_REASONS = ["Check the bed", "Call back", "Chase a form", "Review transport"] as const;
export type RemindReason = (typeof REMIND_REASONS)[number];
export type RemindKind = "ward" | "bed" | "movement" | "referral";

export type Reminder = {
  id: string;
  kind: RemindKind;
  /** A ward id, `<wardId>:<bed>`, a movement id or a referral's reference. */
  targetId: string;
  /** Built from list values only: "Ward 3B", "Bed 04, Ward 3B", "Referral 0m6te3". */
  targetLabel: string;
  reason: RemindReason;
  /** Board clock time it is due. */
  dueAt: Instant;
  /** The demo's day 0 (epoch ms) that `dueAt` counts from (time audit C4). */
  dayZero: number;
};

const KEY = "wf-mock-tools-reminders";
const EMPTY: readonly Reminder[] = [];
let reminders: readonly Reminder[] = EMPTY;
let loaded = false;
const listeners = new Set<() => void>();

function isReminder(value: unknown): value is Reminder {
  if (typeof value !== "object" || value === null) return false;
  const r = value as Record<string, unknown>;
  return (
    typeof r.id === "string" &&
    (r.kind === "ward" || r.kind === "bed" || r.kind === "movement" || r.kind === "referral") &&
    typeof r.targetId === "string" &&
    typeof r.targetLabel === "string" &&
    typeof r.dueAt === "number" &&
    typeof r.dayZero === "number" &&
    (REMIND_REASONS as readonly unknown[]).includes(r.reason)
  );
}

function load() {
  if (loaded) return;
  loaded = true;
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    reminders = Array.isArray(parsed) ? parsed.filter(isReminder) : EMPTY;
  } catch {
    reminders = EMPTY;
  }
}

function set(next: readonly Reminder[]) {
  reminders = next;
  try {
    if (next.length === 0) window.localStorage.removeItem(KEY);
    else window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Storage blocked or full: the reminders still hold for this visit.
  }
  for (const listener of listeners) listener();
}

onWardSessionEnd(() => {
  if (typeof window !== "undefined") set(EMPTY);
});

// D-197 item 2: Reset demo clears the demo day's reminders too. The day 0 is the calendar day and a
// reset keeps it (D-197 item 3), so the day filter alone would show them again after a reset.
onWardDemoReset(() => {
  if (typeof window === "undefined") return;
  load();
  set(EMPTY);
});

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  return () => listeners.delete(onChange);
}

const useStoredReminders = createBrowserStore(
  subscribe,
  () => {
    load();
    return reminders;
  },
  EMPTY,
);

/**
 * Time audit C4 (13 Nov 2026): the demo's day 0 in epoch ms, or `undefined` outside a provider.
 * Board instants count from it, so an entry kept from another day 0 is from another demo day.
 */
export function useDemoDayZero(): number | undefined {
  return useOptionalWardFlowSelect("dayZero")?.dayZero.getTime();
}

/** Only the entries taken under this day 0; outside a provider (some tests) every entry. */
export function onDemoDay<T extends { dayZero: number }>(entries: readonly T[], dayZero: number | undefined) {
  return dayZero === undefined ? entries : entries.filter((entry) => entry.dayZero === dayZero);
}

/** This demo day's reminders. An earlier day's stay hidden, and go when the next one is saved. */
export function useReminders(): readonly Reminder[] {
  const stored = useStoredReminders();
  const dayZero = useDemoDayZero();
  return useMemo(() => onDemoDay(stored, dayZero), [stored, dayZero]);
}

/**
 * A referral's reference (D-767). D-39 keeps the RF record number off screens and out of storage, so
 * this is the code the app's own links already carry for the record.
 */
export const referralReference = (id: string) => encodeRecordAddress(id);

/** Where a referral came from: a place, never the person. */
export function referralOrigin(referral: Pick<Referral, "originSiteCode" | "sendingTeamName">): string {
  const site = siteByCode(referral.originSiteCode);
  if (site) return `From ${site.name}`;
  return referral.sendingTeamName ? "From a community team" : "Sending place not recorded";
}

/**
 * Where a referral reminder's referral came from, looked up as it is shown and never stored. Undefined
 * for the other kinds, and for a referral this desk can no longer see.
 */
export function useReminderPlace(): (reminder: Reminder) => string | undefined {
  const referrals = useOptionalWardFlowSelect("referrals")?.referrals;
  return (reminder) => {
    if (reminder.kind !== "referral") return undefined;
    const referral = referrals?.find((item) => referralReference(item.id) === reminder.targetId);
    return referral && referralOrigin(referral);
  };
}

export function addReminder(input: Omit<Reminder, "id">): void {
  load();
  const id = `r-${Date.now().toString(36)}-${reminders.length}`;
  set([...onDemoDay(reminders, input.dayZero), { ...input, id }].sort((left, right) => left.dueAt - right.dueAt));
}

export function removeReminder(id: string): void {
  load();
  set(reminders.filter((reminder) => reminder.id !== id));
}

/** Each ward's name, with its site code added only where two wards share a name. */
export function wardNames(units: readonly { id: string; name: string; siteCode: string }[]): Map<string, string> {
  const seen = new Map<string, number>();
  for (const unit of units) seen.set(unit.name, (seen.get(unit.name) ?? 0) + 1);
  return new Map(
    units.map((unit) => [unit.id, seen.get(unit.name)! > 1 ? `${unit.name}, ${unit.siteCode}` : unit.name]),
  );
}
