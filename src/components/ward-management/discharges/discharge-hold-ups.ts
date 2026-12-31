import { isDelayedDischargeReason, isDischargeBarrier } from "@/components/ward-management/ward-admissions";
import { BED_RELEASE_BLOCKERS } from "@/components/ward-management/ward-change-reasons";
import type { DischargeRecord } from "@/components/ward-management/ward-discharge-records";
import type { BedRelease } from "@/components/ward-management/ward-model-bed-release";
import { whyNotLeavingWord } from "@/components/ward-management/ward-why-not-leaving";

/**
 * PJ-11 (D-764, Josh, 26 Dec 2026): Discharges shows every kind of recorded hold-up reason: the
 * hold-up, the long-stay reason and the clinically ready record's delay reason. The listed word only.
 * A stored value on no closed list is never shown: it reads "Other hold-up". No typed note, owner
 * or chase-by day comes through here.
 *
 * This page only. Held up by tomorrow, Capacity, the bed meeting and the stranded prompts keep their
 * own rule (a recorded blocker, D-191 item 5).
 */
export type HoldUpSource = {
  blocker?: unknown;
  dischargeBarrier?: unknown;
  delayedDischargeReason?: unknown;
};

/** The words for a value that is recorded but is on no closed list. */
const UNLISTED_HOLD_UP = "Other hold-up";

const isBlocker = (value: unknown) => (BED_RELEASE_BLOCKERS as readonly unknown[]).includes(value);

/** Each recorded reason once, hold-up first. Two words the one picker treats as one are said once. */
export function listedHoldUps(source: HoldUpSource): string[] {
  const words = new Map<string, string>();
  const add = (value: unknown, listed: (value: unknown) => boolean) => {
    if (value === null || value === undefined || value === "") return;
    const word = listed(value) ? (value as string) : UNLISTED_HOLD_UP;
    const kept = whyNotLeavingWord(word);
    if (!words.has(kept)) words.set(kept, word);
  };
  add(source.blocker, isBlocker);
  add(source.dischargeBarrier, isDischargeBarrier);
  add(source.delayedDischargeReason, isDelayedDischargeReason);
  return [...words.values()];
}

/** A bed release's reasons: its own blocker, with the stay's two reasons from the guarded record. */
export function releaseHoldUps(
  release: Pick<BedRelease, "state" | "blocker">,
  record: Pick<DischargeRecord, "dischargeBarrier" | "delayedDischargeReason"> | null | undefined,
): string[] {
  if (release.state === "discharged") return [];
  return listedHoldUps({
    blocker: release.blocker,
    dischargeBarrier: record?.dischargeBarrier,
    delayedDischargeReason: record?.delayedDischargeReason,
  });
}

/** An admission record's reasons. Someone who has left is waiting on nothing but what was held then. */
export function recordHoldUps(
  record: Pick<DischargeRecord, "admissionState" | "blockReason" | "dischargeBarrier" | "delayedDischargeReason">,
): string[] {
  if (record.admissionState === "departed") return listedHoldUps({ blocker: record.blockReason });
  return listedHoldUps({
    blocker: record.blockReason,
    dischargeBarrier: record.dischargeBarrier,
    delayedDischargeReason: record.delayedDischargeReason,
  });
}

/** How a screen joins them on one line. */
export const holdUpLine = (holdUps: readonly string[]): string => holdUps.join(" · ");
