import { useEffect, type Dispatch, type SetStateAction } from "react";
import { flushSync } from "react-dom";
import type { BedRelease } from "@/components/ward-management/ward-model";
import { durMinutes } from "@/components/wf";
import { HELD_UP_ANY_DATE_LABEL } from "@/components/ward-management/ward-held-up";
import { BLOCKER_CATEGORIES, barrierCategory, barrierLabel, type GroupKey } from "./discharge-board-model";

/**
 * The one action a bed release row offers, named for what it needs next (approved 31 Oct 2026). Chase
 * opens the release's panel on its barriers and Open on its milestones. Confirm date (mechanism review,
 * 1 Dec 2026, item 10) confirms the date the row shows (`CONFIRM_BED_RELEASE`) and offers Undo from
 * the board; it no longer opens the date control.
 *
 * `canChangeDate`: only the ward or the coordinator can change an expected date (`canChange` in
 * discharge-dependencies-panel.tsx). The site bed manager cannot, so there an expected release offers
 * Open, on its milestones, rather than a Confirm date that would open no date control (Josh, 30 Oct).
 */
export function releaseActionLabel(
  release: Pick<BedRelease, "state" | "blocker" | "expectedAt">,
  canChangeDate = true,
  onRow = false,
  now?: number,
): string {
  // FLOW-19 (13 Dec 2026 audit): the button says what it chases.
  if (release.blocker !== null) return "Chase blocker";
  // WORDS-36: a confirmed release is waiting only for the person to leave, so its list row says
  // "Record discharge"; it opens the same milestones, where that is recorded.
  if (onRow && release.state === "confirmed" && canChangeDate) return "Record discharge";
  // FLOW-19: a date already past cannot be confirmed (it would read as a record that the person
  // left), so that row asks for a new date and opens the date control instead.
  if (release.state === "expected" && canChangeDate && releaseDatePast(release, now)) return "Set new date";
  if (release.state === "expected" && canChangeDate) return "Confirm date";
  return "Open";
}

/** FLOW-19: an expected release whose date is already behind the board clock. */
export function releaseDatePast(release: Pick<BedRelease, "expectedAt">, now: number | undefined): boolean {
  return now !== undefined && release.expectedAt < now;
}

/** The part of the release panel a row's action opens on. */
export type ReleasePanelPart = "milestones" | "barriers" | "date";

export function releaseActionPart(
  release: Pick<BedRelease, "state" | "blocker">,
  canChangeDate = true,
): ReleasePanelPart {
  if (release.blocker !== null) return "barriers";
  if (release.state === "expected" && canChangeDate) return "date";
  return "milestones";
}

/**
 * Josh, 30 Oct: one word for a release with a recorded blocker, "Held up" (WT-17's word, and
 * Capacity's). The model keeps `blocked` as its own key; only the words on screen change.
 */
export const HELD_UP = "Held up";

/** Group headings on this page: "Held up" for the model's `blocked` group. */
/** D-191 item 5 (Josh, 13 Nov 2026): this board's held-up group is every date, and says so; held
 *  up elsewhere means due by tomorrow (`ward-held-up.ts`). */
export const GROUP_TITLES: Record<GroupKey, string> = {
  blocked: HELD_UP_ANY_DATE_LABEL,
  confirmed: "Confirmed",
  expected: "Expected",
  "discharged-today": "Discharged in last 24 hours",
};

/** Phone group headings: as above, with the 24 hours said short. */
export const PHONE_GROUP_TITLES: Record<GroupKey, string> = {
  ...GROUP_TITLES,
  "discharged-today": "Discharged · 24h",
};

/** Josh, 30 Oct: the held-up and discharged groups lose their sentence; the other two keep theirs. */
export const GROUP_NOTES: Partial<Record<GroupKey, string>> = {
  confirmed: "Waiting only on the clock, not held up.",
  expected: "Not yet confirmed by the ward, and not held up.",
};

/** Rows a group shows before its Show more row, on every width (Josh, 30 Oct: as the phone does). */
export const GROUP_CAP = 6;

/** "2d past", not "2d 0h past": a zero unit is dropped (Josh, 30 Oct). */
export function pastWords(minutes: number): string {
  return `${durMinutes(minutes).replace(/ 0h$/, "")} past`;
}

/**
 * The held-up figure, by reason. THE reference derivation for this page and Capacity (Josh, 30 Oct):
 * the releases in scope with a recorded blocker, whatever their date and stage, that have not been
 * discharged. That set is exactly `groupDischarges(scopedReleases, now, { heldUpAnyDate: true }).blocked`
 * (`discharge-board-model.ts`), which the hero chip counts, so the panel total and the chip can never
 * differ. PJ-11 (D-764): Discharges hands `reasonOf`, so a release held up by its stay's long-stay or
 * ready-delay reason counts once, under its first reason. Reasons are named by `barrierCategory` and `barrierLabel` from the same model.
 */
export function heldUpByReason(
  heldUp: readonly BedRelease[],
  reasonOf: (release: BedRelease) => string | null = (release) => release.blocker,
): { id: string; label: string; count: number }[] {
  return [...BLOCKER_CATEGORIES.map((category) => category.id), "other"]
    .map((id) => ({
      id,
      label: barrierLabel(id),
      count: heldUp.filter((release) => {
        const reason = reasonOf(release);
        return reason !== null && barrierCategory(reason) === id;
      }).length,
    }))
    .sort((a, b) => b.count - a.count);
}

/**
 * Printing shows every release, whatever the screen shows: each group on screen stops at its
 * first rows behind Show more, so the print opens every group first and puts the screen back after.
 * Covers the Print list button and the browser's own print command alike.
 */
export function useOpenGroupsForPrint(
  setGroupsOpen: Dispatch<SetStateAction<Partial<Record<GroupKey, boolean>>>>,
  keys: readonly GroupKey[],
) {
  useEffect(() => {
    let onScreen: Partial<Record<GroupKey, boolean>> | null = null;
    const openAll = () =>
      flushSync(() =>
        setGroupsOpen((open) => {
          onScreen = open;
          return Object.fromEntries(keys.map((key) => [key, true]));
        }),
      );
    const putBack = () => {
      if (onScreen) setGroupsOpen(onScreen);
      onScreen = null;
    };
    window.addEventListener("beforeprint", openAll);
    window.addEventListener("afterprint", putBack);
    return () => {
      window.removeEventListener("beforeprint", openAll);
      window.removeEventListener("afterprint", putBack);
    };
  }, [setGroupsOpen, keys]);
}
