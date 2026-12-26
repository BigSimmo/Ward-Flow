"use client";

import dynamic from "next/dynamic";
import { useRef, useState, type ReactNode } from "react";

import { withLoadRetry } from "@/components/ward-management/load-retry";
import type { NotClearedPullReason } from "@/components/ward-management/ward-clinical-reasons";
import {
  recordedNotMedicallyCleared,
  type ClearanceReferral,
} from "@/components/ward-management/ward-medical-clearance";
import type { Movement } from "@/components/ward-management/ward-model";

const NotClearedPullDialog = dynamic(
  withLoadRetry(() => import("./not-cleared-pull-dialog").then((m) => m.NotClearedPullDialog)),
  { ssr: false },
);

type PullAsk = {
  /** The movement, or the referral when the pull starts the movement. */
  id: string;
  name: string;
  /** `recordedNotMedicallyCleared` for this person. False pulls at once. */
  notCleared: boolean;
  pull: (reason: NotClearedPullReason | undefined) => void;
  onCancel?: () => void;
};

/**
 * One gate for every Pull the bed (clinical sitting 26 Dec 2026, Q27a): with "Not medically cleared"
 * recorded it asks for a reason first, otherwise it pulls straight away. The engine holds the same
 * rule. `reasonFor` gives the reason already chosen, for a pull sent again with an override.
 */
export function useNotClearedPull(): {
  start: (ask: PullAsk) => void;
  /** `start` for a movement on the board, reading its own clearance record. */
  startFor: (
    movement: Movement | undefined,
    name: string,
    referrals: readonly ClearanceReferral[],
    pull: PullAsk["pull"],
    onCancel?: () => void,
  ) => void;
  reasonFor: (id: string) => NotClearedPullReason | undefined;
  dialog: ReactNode;
} {
  const [asking, setAsking] = useState<PullAsk | null>(null);
  const chosen = useRef(new Map<string, NotClearedPullReason>());
  const start = (ask: PullAsk) => {
    if (ask.notCleared) setAsking(ask);
    else ask.pull(undefined);
  };
  return {
    start,
    startFor: (movement, name, referrals, pull, onCancel) =>
      start({
        id: movement?.id ?? "",
        name,
        notCleared: movement !== undefined && recordedNotMedicallyCleared(movement, referrals),
        pull,
        onCancel,
      }),
    reasonFor: (id) => chosen.current.get(id),
    dialog: asking ? (
      <NotClearedPullDialog
        key={asking.id}
        name={asking.name}
        onCancel={() => {
          setAsking(null);
          asking.onCancel?.();
        }}
        onPull={(reason) => {
          chosen.current.set(asking.id, reason);
          setAsking(null);
          asking.pull(reason);
        }}
      />
    ) : null,
  };
}
